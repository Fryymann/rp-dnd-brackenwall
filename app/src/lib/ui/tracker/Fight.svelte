<script>
  import { CONDITIONS, fightView, nextTurn, bodies, lootRoll, lootText } from '#lib/tracker.js';
  import { PRESETS, applyMultipliers } from '#lib/content/statline.js';
  import StatBlock from './StatBlock.svelte';

  // The Fight tab. `dm` is the live DM state; `act(url, body, done)` posts and reports.
  let { dm, act, busy } = $props();

  const view = $derived(fightView(dm.state.fight, { party: dm.budgetParty }));
  let selected = $state(null); // { key, member }
  let typing = $state(false);
  let amount = $state('');
  let showConds = $state(false);
  let confirmEnd = $state(false);
  const sel = $derived(view && selected ? view.rows.find((r) => r.key === selected.key) : null);
  // Body loot: each downed foe can be searched once; the roll is stored with the fight.
  const loot = $derived(view ? bodies(view) : null);
  const search = (b) => ev('fight.search', { key: b.key, member: b.member, name: b.name, result: lootRoll(b.loot) }, `Searched ${b.name}.`);
  async function searchAll() { for (const b of loot.unsearched) if (!(await search(b))) break; }
  const coinText = (c) => ['gp', 'sp', 'cp'].filter((u) => c[u]).map((u) => `${c[u]} ${u}`).join(', ');
  const selBody = $derived(sel && selMember && sel.side === 'npc' && selMember.hp === 0 ? loot?.list.find((b) => b.key === sel.key && b.member === (selected.member ?? 0)) : null);
  // The stat block shown: the row picked, else the foe whose turn it is.
  const blockRow = $derived(sel?.side === 'npc' && sel.line ? sel : view?.acting?.side === 'npc' && view.acting.line ? view.acting : null);
  const block = $derived(blockRow ? applyMultipliers(blockRow.line, view.preset) : null);
  const selMember = $derived(sel ? (sel.members[selected.member ?? 0] ?? sel.members[0]) : null);

  $effect(() => { if (!view) { selected = null; confirmEnd = false; } });

  const ev = (type, data, done) => act('/api/events', { type, data }, done);
  function pick(key, member = 0) {
    selected = { key, member };
    typing = false;
    showConds = false;
  }
  function hit(n) {
    if (!sel) return;
    ev('fight.damage', { key: sel.key, member: selected.member ?? 0, amount: n, name: sel.members.length > 1 ? `${sel.name} ${selMember.label}` : sel.name });
  }
  function typed(sign) {
    const n = Math.abs(Math.round(Number(amount)));
    if (!n) return;
    hit(sign * n);
    amount = '';
    typing = false;
  }
  function next() {
    const t = nextTurn(view);
    if (!t) return;
    const r = view.rows.find((x) => x.key === t.key);
    ev('fight.turn', { ...t, name: r.name });
    selected = { key: t.key, member: 0 };
  }
  async function end() {
    const answer = await act('/api/tracker/end', { loot: true }, 'Fight over.');
    if (answer) confirmEnd = false;
  }
  let inits = $state({});
  function setInit(r) {
    const n = Math.round(Number(inits[r.key]));
    if (!Number.isFinite(n) || inits[r.key] === '' || inits[r.key] === undefined) return;
    ev('fight.init', { key: r.key, init: n, name: r.name });
    inits[r.key] = '';
  }

  // Starting a fight
  let lib = $state(null);
  let libError = $state('');
  async function loadLibrary() {
    try {
      const res = await fetch('/api/tracker/library', { cache: 'no-store' });
      if (!res.ok) throw new Error(`The app answered ${res.status}.`);
      lib = await res.json();
    } catch (e) { libError = e.message; }
  }
  $effect(() => { if (!view && !lib) loadLibrary(); });
  let build = $state([{ statline: '', count: 1 }]);
  let buildName = $state('');
  let buildPreset = $state('standard');
  const start = (body) => act('/api/tracker/start', body, 'Fight started. Players: enter initiative.');
  function startBuilt(e) {
    e.preventDefault();
    const groups = build.filter((g) => g.statline);
    if (!groups.length) return;
    start({ name: buildName || groups.map((g) => lib.statlines.find((s) => s.id === g.statline)?.name).join(' and '), groups, preset: buildPreset });
  }

  // Party numbers
  let editing = $state(null);
  let editAc = $state('');
  let editHp = $state('');
  function openEdit(m) { editing = m.id; editAc = String(m.ac ?? ''); editHp = String(m.maxHp ?? ''); }
  async function saveEdit(m) {
    if (await ev('pc.set', { id: m.id, name: m.name, ac: Number(editAc) || null, maxHp: Number(editHp) || null }, `${m.name} saved.`)) editing = null;
  }
  const FROM = { export: 'D&D Beyond', estimate: 'estimate', content: 'content', 'set at the table': 'set here', missing: 'missing' };
  let budgetEdit = $state(false);
  let bSize = $state('');
  let bLevel = $state('');
</script>

{#if view}
  <section class="fight" aria-label="Fight">
    <header class="head">
      <div class="title">
        <h2>{view.name}</h2>
        <span class="round">Round {view.round}</span>
      </div>
      <div class="presets">
        <div role="radiogroup" aria-label="Difficulty preset" class="seg">
          {#each Object.entries(PRESETS) as [id, p] (id)}
            <button role="radio" aria-checked={view.preset === id} disabled={busy} onclick={() => view.preset !== id && ev('fight.preset', { preset: id })}>{p.label}</button>
          {/each}
        </div>
        <button type="button" class="show" class:on={view.shown !== false} aria-pressed={view.shown !== false} disabled={busy}
          title="The turn order and how hurt each foe looks, in words, on the table display and players' phones"
          onclick={() => ev('fight.show', { on: view.shown === false }, view.shown === false ? 'Players can see the turn order.' : 'Turn order hidden from players.')}>{view.shown !== false ? 'Players see it ✓' : 'Show players'}</button>
        {#if view.readout}<span class="xp">{view.readout.xp} XP · <b>{view.readout.band}</b></span>{/if}
      </div>
    </header>

    {#if view.missing.length}
      <div class="inits">
        <p>Initiative from the players:</p>
        {#each view.missing as r (r.key)}
          <form class="init" onsubmit={(e) => { e.preventDefault(); setInit(r); }}>
            <label for="init-{r.key}">{r.name}</label>
            <input id="init-{r.key}" inputmode="numeric" pattern="-?[0-9]*" bind:value={inits[r.key]} placeholder="d20 +{r.initiative ?? ''}" />
            <button disabled={busy}>Set</button>
          </form>
        {/each}
      </div>
    {/if}

    {#if loot?.list.length}
      <div class="loot" aria-label="Body loot">
        <p><b>Body loot so far:</b> {coinText(loot.coins) || 'no coins'}{#if loot.items.length}{' '}+ {loot.items.length} item{loot.items.length === 1 ? '' : 's'}{/if}{#if loot.gp}{' '}<span class="dim">(about {Math.round(loot.gp)} gp)</span>{/if}</p>
        {#if loot.items.length}<ul>{#each loot.items as it, i (i)}<li>{it}</li>{/each}</ul>{/if}
        {#if loot.unsearched.length}<button class="good" disabled={busy} onclick={searchAll}>Search {loot.unsearched.length === 1 ? 'the body' : `all ${loot.unsearched.length} bodies`}</button>{/if}
      </div>
    {/if}

    <ol class="rows">
      {#each view.rows as r (r.key)}
        <li class:acting={view.turn === r.key} class:picked={selected?.key === r.key} class:down={r.down && r.side !== 'pc'}>
          <button class="row" onclick={() => pick(r.key)} aria-label="{r.name}, {r.members.length > 1 ? `${r.up} of ${r.members.length} up` : `${r.hp} of ${r.maxHp} HP`}">
            <span class="init-n">{r.init ?? '–'}</span>
            <span class="who">
              <span><b>{r.name}</b>{#if r.members.length > 1}{' '}× {r.members.length}{/if}
                {#if view.turn === r.key}<span class="tag gold">acting</span>{/if}
              </span>
              <span class="sub">{[r.side === 'pc' ? r.sub : '', `AC ${r.ac}`, r.side === 'npc' ? r.sub : ''].filter(Boolean).join(' · ')}{#each r.conds as c (c)}{' · '}<span class="cond">{c}</span>{/each}</span>
            </span>
            {#if r.members.length === 1}
              <span class="hp" class:zero={r.hp === 0}>{r.hp} / {r.maxHp}</span>
            {:else}
              <span class="up">{r.up} up</span>
            {/if}
          </button>
          {#if r.members.length > 1}
            <span class="chips">
              {#each r.members as m, j (j)}
                <button class="chip" class:out={m.hp === 0} class:on={selected?.key === r.key && (selected.member ?? 0) === j} onclick={() => pick(r.key, j)} aria-label="{r.name} {m.label}: {m.hp} HP">{m.label} {m.hp}</button>
              {/each}
            </span>
          {/if}
        </li>
      {/each}
    </ol>

    {#if block}<div class="block"><StatBlock line={block} preset={view.preset} /></div>{/if}

    <section class="panel" aria-label="Change hit points">
      {#if sel}
        <div class="panel-head">
          <span>{sel.name}{sel.members.length > 1 ? ` ${selMember.label}` : ''} · HP {selMember.hp} of {sel.maxHp}</span>
          <button class="link" onclick={() => (showConds = !showConds)} aria-expanded={showConds}>Conditions</button>
        </div>
        {#if selBody}
          <div class="corpse">
            {#if selBody.found}<span><b>Body:</b> {lootText(selBody.found)}</span>
            {:else}<button class="good" disabled={busy} onclick={() => search(selBody)}>Search the body</button>{/if}
          </div>
        {/if}
        {#if showConds}
          <div class="conds">
            {#each CONDITIONS as c (c)}
              <button class:on={sel.conds.includes(c)} aria-pressed={sel.conds.includes(c)} disabled={busy} onclick={() => ev('fight.cond', { key: sel.key, cond: c, on: !sel.conds.includes(c), name: sel.name })}>{c}</button>
            {/each}
          </div>
        {/if}
        {#if typing}
          <form class="type" onsubmit={(e) => { e.preventDefault(); typed(1); }}>
            <!-- svelte-ignore a11y_autofocus -->
            <input inputmode="numeric" pattern="[0-9]*" bind:value={amount} aria-label="Amount" autofocus />
            <button class="dmg" disabled={busy}>Damage</button>
            <button type="button" class="heal" disabled={busy} onclick={() => typed(-1)}>Heal</button>
            <button type="button" onclick={() => (typing = false)}>Cancel</button>
          </form>
        {:else}
          <div class="hits">
            <button class="dmg" disabled={busy} onclick={() => hit(1)}>−1</button>
            <button class="dmg" disabled={busy} onclick={() => hit(5)}>−5</button>
            <button class="dmg" disabled={busy} onclick={() => hit(10)}>−10</button>
            <button disabled={busy} onclick={() => (typing = true)}>Type</button>
            <button class="heal" disabled={busy} onclick={() => hit(-5)}>+5</button>
          </div>
        {/if}
      {:else}
        <p class="hint">Tap a row to change its hit points or conditions.</p>
      {/if}
      {#if confirmEnd}
        <div class="end">
          <span>{view.encounter ? 'End the fight, roll its loot once and mark the room cleared?' : 'End the fight?'}</span>
          <div class="pair"><button class="primary" disabled={busy} onclick={end}>End fight</button><button onclick={() => (confirmEnd = false)}>Keep fighting</button></div>
        </div>
      {:else}
        <div class="pair">
          <button disabled={busy} onclick={() => (confirmEnd = true)}>End fight · loot</button>
          <button class="primary" disabled={busy || !nextTurn(view)} onclick={next}>{view.turn ? 'Next turn' : 'Start round 1'}</button>
        </div>
      {/if}
    </section>
  </section>
{:else}
  <section class="idle" aria-label="Start a fight">
    <h2>Start a fight</h2>
    {#if dm.state.lastFight}
      <p class="last">Last: <b>{dm.state.lastFight.name}</b>, {dm.state.lastFight.round} round{dm.state.lastFight.round === 1 ? '' : 's'}{#if dm.state.lastFight.loot}{' · loot: '}{dm.state.lastFight.loot.text}{/if}{#if dm.state.lastFight.bodies}{' · bodies: '}{[coinText(dm.state.lastFight.bodies.coins), ...dm.state.lastFight.bodies.items].filter(Boolean).join(', ') || 'nothing'}{/if}</p>
    {/if}
    {#if libError}<p class="bad">{libError}</p>{/if}
    {#if lib}
      {#if lib.encounters.length}
        <ul class="list">
          {#each lib.encounters as e (e.id)}
            <li>
              <span><b>{e.name}</b>{#if e.random} <span class="tag">wander</span>{/if}<br /><span class="sub">{e.who}{e.placeName ? ` · ${e.placeName}` : ''}{e.xp ? ` · ${e.xp} XP, ${e.band}` : ''}</span></span>
              <button disabled={busy} onclick={() => start({ encounter: e.id })}>Start</button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="sub">No encounters in content yet{dm.samples ? '' : ' (the sample crawl loads with BW_SAMPLES=1)'}. Build one from the stat lines:</p>
      {/if}
      <form class="build" onsubmit={startBuilt}>
        <h3>Build one</h3>
        {#each build as g, i (i)}
          <div class="brow">
            <select bind:value={g.statline} aria-label="Stat line {i + 1}">
              <option value="">Stat line…</option>
              {#each lib.statlines as s (s.id)}<option value={s.id}>{s.name} · AC {s.ac}, HP {s.hp}</option>{/each}
            </select>
            <input type="number" min="1" max="20" bind:value={g.count} aria-label="How many" />
            {#if build.length > 1}<button type="button" aria-label="Remove" onclick={() => build.splice(i, 1)}>×</button>{/if}
          </div>
        {/each}
        <div class="brow">
          {#if build.length < 8}<button type="button" onclick={() => build.push({ statline: '', count: 1 })}>Add a group</button>{/if}
          <input bind:value={buildName} placeholder="Name (optional)" maxlength="120" aria-label="Fight name" />
        </div>
        <div class="brow">
          <div role="radiogroup" aria-label="Preset" class="seg">
            {#each Object.entries(PRESETS) as [id, p] (id)}
              <button type="button" role="radio" aria-checked={buildPreset === id} onclick={() => (buildPreset = id)}>{p.label}</button>
            {/each}
          </div>
          <button class="primary" disabled={busy || !build.some((g) => g.statline)}>Start fight</button>
        </div>
      </form>
    {:else if !libError}
      <p class="sub">Loading…</p>
    {/if}

    <h3>Party</h3>
    <ul class="list">
      {#each dm.members as m (m.id)}
        <li>
          {#if editing === m.id}
            <form class="pcedit" onsubmit={(e) => { e.preventDefault(); saveEdit(m); }}>
              <b>{m.name}</b>
              <label>AC <input inputmode="numeric" bind:value={editAc} size="3" /></label>
              <label>Max HP <input inputmode="numeric" bind:value={editHp} size="4" /></label>
              <button class="primary" disabled={busy}>Save</button>
              <button type="button" onclick={() => (editing = null)}>Cancel</button>
            </form>
          {:else}
            <span><b>{m.name}</b> · {m.className} {m.level}<br /><span class="sub">AC {m.ac ?? '?'} ({FROM[m.from.ac]}) · HP {m.maxHp ?? '?'} ({FROM[m.from.hp]})</span></span>
            <button onclick={() => openEdit(m)}>Edit</button>
          {/if}
        </li>
      {:else}
        <li class="sub">No player characters in content (person records with a pc block).</li>
      {/each}
    </ul>
    <div class="sub">
      Budget for {dm.budgetParty.size} level {dm.budgetParty.level} characters.
      {#if budgetEdit}
        <form class="pcedit" onsubmit={async (e) => { e.preventDefault(); if (await ev('budget.set', { party: { size: Number(bSize), level: Number(bLevel) } }, 'Budget set.')) budgetEdit = false; }}>
          <label>Characters <input inputmode="numeric" bind:value={bSize} size="2" /></label>
          <label>Level <input inputmode="numeric" bind:value={bLevel} size="2" /></label>
          <button class="primary" disabled={busy}>Save</button>
          {#if dm.state.budgetParty}<button type="button" onclick={async () => { if (await ev('budget.set', { party: null }, 'Budget follows the party.')) budgetEdit = false; }}>Follow the party</button>{/if}
          <button type="button" onclick={() => (budgetEdit = false)}>Cancel</button>
        </form>
      {:else}
        <button class="link" onclick={() => { bSize = String(dm.budgetParty.size); bLevel = String(dm.budgetParty.level); budgetEdit = true; }}>Change</button>
      {/if}
    </div>
  </section>
{/if}

<style>
  h2 { margin: 0; font: 600 1.25rem 'Source Serif 4', Georgia, serif; }
  h3 { margin: 0.6rem 0 0.2rem; font-size: 0.8rem; letter-spacing: 0.06em; text-transform: uppercase; color: #a89c88; }
  p { margin: 0; }
  button { font: inherit; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 8px; min-height: 44px; padding: 0 0.8rem; cursor: pointer; }
  button:disabled { opacity: 0.5; cursor: default; }
  input, select { font: inherit; color: #e8dfcf; background: #14110f; border: 1px solid #3a3128; border-radius: 8px; min-height: 44px; padding: 0 0.6rem; box-sizing: border-box; min-width: 0; }
  .primary { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 700; }
  .link { background: none; border: 0; color: #d4a650; min-height: 32px; padding: 0 0.2rem; text-decoration: underline; }
  .sub { font-size: 0.8rem; color: #a89c88; }
  .bad { color: #f4c7bf; }
  .tag { font-size: 0.7rem; padding: 1px 6px; border-radius: 999px; background: #3a3024; color: #c9bfae; vertical-align: 1px; }
  .tag.gold { color: #d4a650; }

  .fight { display: flex; flex-direction: column; min-height: 100%; }
  .head { padding: 0.8rem 1rem 0.6rem; display: flex; flex-direction: column; gap: 0.5rem; border-bottom: 1px solid #2a241d; }
  .title { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
  .round { color: #d4a650; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .show { min-height: 38px; font-size: 0.9rem; }
  .show.on { border-color: #d4a650; color: #d4a650; }
  .presets { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
  .seg { display: flex; border: 1px solid #3a3128; border-radius: 8px; overflow: hidden; }
  .seg button { border: 0; border-radius: 0; background: none; color: #a89c88; min-height: 38px; padding: 0 0.7rem; }
  .seg button[aria-checked='true'] { background: #d4a650; color: #14110f; font-weight: 600; }
  .xp { margin-left: auto; font-size: 0.85rem; color: #c9bfae; font-variant-numeric: tabular-nums; }
  .xp b { color: #e8dfcf; }

  .inits { margin: 0.6rem 0.7rem 0; padding: 0.6rem 0.7rem; border: 1px dashed #6b5b42; border-radius: 10px; display: flex; flex-direction: column; gap: 0.4rem; font-size: 0.9rem; }
  .init { display: grid; grid-template-columns: 1fr 6rem auto; gap: 0.4rem; align-items: center; }

  .rows { list-style: none; margin: 0; padding: 0.5rem 0.6rem; display: flex; flex-direction: column; gap: 0.4rem; flex: 1; }
  .rows li { background: #1d1915; border: 1px solid #3a3128; border-radius: 10px; }
  .rows li.picked { border-color: #8a7350; }
  .rows li.acting { background: #2a2218; border: 2px solid #d4a650; }
  .rows li.down { opacity: 0.55; }
  .row { width: 100%; display: grid; grid-template-columns: 2.2rem 1fr auto; gap: 0.6rem; align-items: center; text-align: left; background: none; border: 0; padding: 0.55rem 0.6rem; min-height: 52px; }
  .init-n { text-align: center; color: #a89c88; font-variant-numeric: tabular-nums; }
  .acting .init-n { color: #d4a650; font-weight: 700; }
  .who { display: flex; flex-direction: column; min-width: 0; }
  .cond { color: #e8a464; }
  .hp { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .hp.zero { color: #f0a89c; }
  .up { font-size: 0.8rem; color: #a89c88; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.3rem; padding: 0 0.6rem 0.55rem 3.4rem; }
  .chip { min-height: 34px; padding: 0 0.5rem; font-size: 0.8rem; background: #3a3024; border: 1px solid transparent; border-radius: 6px; font-variant-numeric: tabular-nums; }
  .chip.on { border-color: #d4a650; }
  .chip.out { background: #2a1714; color: #f0a89c; text-decoration: line-through; }

  .loot { margin: 0.5rem 0.8rem 0; padding: 0.55rem 0.75rem; border: 1px solid #5a4a2a; background: #221d14; border-radius: 10px; font-size: 0.92rem; }
  .loot p { margin: 0 0 0.35rem; }
  .loot ul { margin: 0 0 0.45rem; padding-left: 1.1rem; color: #cfc4b0; }
  .loot .dim { color: #a89c88; }
  .good { background: #2f4a33; border-color: #4b7a52; color: #e6f2e6; font-weight: 600; }
  .corpse { font-size: 0.92rem; }
  .block { padding: 0.3rem 0.8rem 0.8rem; }
  .panel { position: sticky; bottom: var(--tabs-h, 0px); padding: 0.7rem 0.8rem; border-top: 1px solid #3a3128; background: #181512; display: flex; flex-direction: column; gap: 0.55rem; }
  .panel-head { display: flex; justify-content: space-between; align-items: center; font-size: 0.85rem; color: #c9bfae; }
  .hint { font-size: 0.85rem; color: #a89c88; }
  .hits { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.4rem; }
  .hits button { min-height: 48px; font-weight: 600; padding: 0; }
  .dmg { background: #3a1d19; color: #f4c7bf; border-color: #6b2f27; }
  .heal { background: #18261c; color: #cfe8c3; border-color: #3f5c3a; }
  .type { display: grid; grid-template-columns: 1fr auto auto auto; gap: 0.4rem; }
  .conds { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .conds button { min-height: 36px; font-size: 0.8rem; padding: 0 0.55rem; }
  .conds button.on { background: #3a2a14; border-color: #e8a464; color: #f6d2a4; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .pair button { min-height: 48px; }
  .end { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.6rem; border: 1px solid #d4a650; border-radius: 10px; background: #2a2218; font-size: 0.9rem; }

  .idle { padding: 0.9rem 1rem 1.4rem; display: flex; flex-direction: column; gap: 0.6rem; }
  .last { font-size: 0.9rem; color: #c9bfae; }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .list li { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; padding: 0.55rem 0; border-bottom: 1px solid #2a241d; }
  .build { display: flex; flex-direction: column; gap: 0.45rem; }
  .brow { display: flex; gap: 0.4rem; flex-wrap: wrap; align-items: center; }
  .brow select { flex: 1 1 12rem; }
  .brow input[type='number'] { width: 4.5rem; }
  .brow input:not([type]) { flex: 1 1 8rem; }
  .pcedit { display: flex; flex-wrap: wrap; align-items: end; gap: 0.4rem; margin-top: 0.3rem; }
  .pcedit label { display: flex; flex-direction: column; font-size: 0.75rem; color: #a89c88; }
</style>
