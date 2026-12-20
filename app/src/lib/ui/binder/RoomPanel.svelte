<script>
  // The room panel, docked beside the binder map (Ian's Dec 20 mockup, approved). Read top to bottom
  // as the party walks in: the size to draw and the light; green "Say it now" (anyone notices);
  // gold "Point it out" (a hint to look closer); blue "Only on a check" (keep it until they pass);
  // dangers, obstacles, who is here, exits (click to light the door on the map), loot, and what is
  // the DM's alone. Clicking a door or a trap on the map scrolls here (focus).
  import { tick } from 'svelte';
  import Help from '#lib/ui/Help.svelte';
  import { layerId, checkId, roomBox, wallOf } from '#lib/binder.js';

  let { room, bundle, st, act, busy = false, litExit = null, focus = null, onexit, onparty } = $props();

  const ev = (type, data, done) => act('/api/events', { type, data }, done);
  const fog = $derived(st.fog[room.id] ?? 'unseen');
  const here = $derived(st.party?.place === room.id);
  const ticks = $derived(st.ticks[room.id] ?? {});
  const found = (id) => Boolean(id && st.ticks[id]?.found);
  const name = (id) => bundle.names[id] ?? bundle.items[id]?.name ?? bundle.facts[id]?.name ?? bundle.people[id]?.name ?? id;
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const FOGS = ['unseen', 'peeked', 'entered'];
  const TICKS = [['cleared', 'Cleared'], ['looted', 'Looted'], ['done', 'Done']];

  const box = $derived(roomBox(room));
  const size = $derived(box ? `${box.w * 5} × ${box.h * 5} ft (${box.w} × ${box.h} squares)` : '');
  const restFeature = $derived((room.features ?? []).find((f) => f.kind === 'rest'));
  const rest = $derived(room.rest ?? (restFeature ? `Yes: ${restFeature.text}` : null));
  const enc = $derived(room.encounter ? bundle.encounters.find((e) => e.id === room.encounter) : null);
  const encDone = $derived(enc ? Boolean(st.ticks[enc.id]?.done) : false);
  const people = $derived((room.people ?? []).map((id) => bundle.people[id]).filter(Boolean));

  const say = $derived(room.say ?? room.prompts ?? []);
  const senseLine = $derived(['sound', 'smell', 'air'].filter((k) => room.senses?.[k]).map((k) => ({ k: cap(k), v: room.senses[k] })));
  const dangers = $derived((room.features ?? []).map((f, i) => ({ ...f, i })).filter((f) => f.kind === 'trap' || f.kind === 'hazard'));
  const obstacles = $derived((room.features ?? []).filter((f) => f.kind !== 'trap' && f.kind !== 'hazard' && f.kind !== 'rest'));
  const hints = $derived(room.hints ?? (room.features ?? []).filter((f) => f.tell).map((f) => ({ text: f.tell, leads: `Leads to: ${f.name}` })));

  // Checks: Notice / Study / Find layers, then the room's other checks. Each can be marked passed.
  const STEP = { notice: 'Notice', study: 'Take time', find: 'Search' };
  const checks = $derived([
    ...(room.layers ?? []).map((l, i) => ({
      id: layerId(room, i), what: l.action ?? STEP[l.step],
      roll: l.step === 'notice' && l.passive ? `Passive Perception ${l.passive} spots it` : [l.skill && `${l.skill}${l.dc ? ` DC ${l.dc}` : ''}`, l.minutes ? `${l.minutes} min` : l.step === 'notice' ? 'as they walk in' : ''].filter(Boolean).join(' · '),
      text: l.text, carries: l.carries ?? null,
    })),
    ...(room.checks ?? []).map((c, i) => ({ id: checkId(room, i), what: `${c.skill} check`, roll: `${c.skill} DC ${c.dc}${c.minutes ? ` · ${c.minutes} min` : ''}`, text: c.success, fail: c.fail, carries: null })),
  ]);
  async function pass(c, on) {
    if (await ev('tick.set', { record: c.id, tick: 'found', on }) && c.carries) await ev('tick.set', { record: c.carries, tick: 'found', on });
  }
  // Which check reveals an item, so the loot line can say how it is found.
  const fromCheck = $derived(Object.fromEntries(checks.filter((c) => c.carries).map((c) => [c.carries, c.what])));

  function effectText(f) {
    const save = f.save ? `${f.save.ability?.toUpperCase() ?? ''} save DC ${f.save.dc ?? '?'}` : '';
    const dmg = f.damage ? `${f.damage.dice} ${f.damage.type}` : '';
    return [save && dmg ? `${save}. Fail: ${dmg}.` : save || dmg, f.text].filter(Boolean).join(' ');
  }
  const dangerKey = (f) => f.id ?? room.id;

  const WAY = { door: 'door', opening: 'opening', stairs: 'stairs', passage: 'passage', shaft: 'shaft', secret: 'secret door' };
  const exits = $derived((room.exits ?? []).map((x) => {
    const wall = wallOf(room, x.at);
    const key = x.id ?? `${room.id}-${x.to}`;
    const lock = x.lock && x.lock.kind !== 'none' ? `${x.lock.kind}${x.lock.dc ? ` DC ${x.lock.dc}` : ''}${x.lock.key ? `, key: ${name(x.lock.key)}` : ''}` : '';
    const secret = x.kind === 'secret' ? (found(x.id) ? 'secret, found' : `secret: DC ${x.secret?.dc ?? '?'} to find`) : '';
    const lines = [x.look, !x.look && x.secret?.text, x.lock?.text, x.note, x.scout && Object.entries(x.scout).map(([k, v]) => `${cap(k)}: ${v}`).join(' · ')].filter(Boolean);
    return { key, x, dir: cap(`${wall ? `${wall} ` : ''}${WAY[x.kind] ?? x.kind}`), to: name(x.to), tags: [lock, x.look ? '' : secret, x.oneWay ? 'one way' : ''].filter(Boolean), lines, mapped: Boolean(x.at) };
  }));

  const loot = $derived((room.loot ?? []).map((id) => {
    const it = bundle.items[id];
    if (it) return { id, name: it.name, value: it.value ? `${it.value} gp` : it.kind === 'clue' ? 'clue' : '', does: it.does ?? '', how: fromCheck[id] ? `From the check: ${fromCheck[id]}` : '' };
    const t = bundle.tables[id];
    return { id, name: t ? `Roll ${t.name}` : id, value: t?.dice ?? '', does: '', how: '', table: true };
  }));
  const lootFound = $derived(loot.filter((l) => !l.table && found(l.id)).length);
  const dm = $derived([room.what, ...Object.entries(room.spotlight ?? {}).map(([who, v]) => `${who} spotlight: ${v}`), room.question && `Question: ${room.question}`, ...[].concat(room.notes ?? [])].filter(Boolean));

  let tickOpen = $state(false);
  let body = $state(null);
  // Scroll to what was clicked on the map: an exit or a danger.
  $effect(() => {
    if (!focus || !body) return;
    const id = focus.kind === 'exit' ? `exit-${focus.id}` : `danger-${focus.id}`;
    tick().then(() => {
      const el = body?.querySelector(`[data-anchor="${CSS.escape(id)}"]`);
      if (!el) return;
      // Scroll the panel only (scrollIntoView would also nudge the page).
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const top = el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
      body.scrollTo({ top: Math.max(0, top - body.clientHeight / 2 + el.offsetHeight / 2), behavior: smooth ? 'smooth' : 'auto' });
      el.focus?.({ preventScroll: true });
    });
  });
</script>

<article class="panel" aria-labelledby="panel-{room.id}">
  <header>
    <div class="titlerow">
      <div class="titles">
        <h2 id="panel-{room.id}">{room.name}</h2>
        {#if room.player?.name}<div class="sub">Players see it as “{room.player.name}”</div>{/if}
      </div>
      <Help label="The room panel" text="Read it top to bottom as the party walks in. Green: say it now. Gold: point it out so they look closer. Blue: only once they pass the roll. Grey: yours alone." />
    </div>
    <div class="chips">
      {#if here}<span class="chip here">Party is here</span>{:else}<button class="chip move" disabled={busy} onclick={() => onparty(room.id)}>Move party here</button>{/if}
      <div class="fogs" role="radiogroup" aria-label="Fog">
        {#each FOGS as f (f)}<button role="radio" aria-checked={fog === f} disabled={busy} onclick={() => fog !== f && ev('fog.set', { place: room.id, state: f })}>{cap(f)}</button>{/each}
      </div>
      <span class="chip">{room.status === 'approved' ? 'Approved' : cap(room.status ?? 'draft')}</span>
    </div>
    <dl class="stats">
      {#if size}<div><dt>Size to draw</dt><dd class="strong">{size}</dd></div>{/if}
      {#if room.senses?.light}<div><dt>Light</dt><dd>{room.senses.light}</dd></div>{/if}
      {#if room.footing}<div><dt>Footing</dt><dd>{room.footing}</dd></div>{/if}
      {#if rest}<div><dt>Rest here?</dt><dd>{rest}</dd></div>{/if}
    </dl>
  </header>

  <div class="body" bind:this={body}>
    {#if say.length || senseLine.length}
      <section>
        <div class="head"><span class="lab say">Say it now</span><span class="note">anyone walking in notices</span></div>
        {#if say.length}<ul class="say-list">{#each say as s, i (i)}<li>{s}</li>{/each}</ul>{/if}
        {#if senseLine.length}<dl class="senses">{#each senseLine as s (s.k)}<dt>{s.k}</dt><dd>{s.v}</dd>{/each}</dl>{/if}
      </section>
    {/if}

    {#if hints.length}
      <section>
        <div class="head"><span class="lab hint">Point it out</span><span class="note">say the hint, not the answer</span>
          <Help label="Point it out" text="A detail that should make them look closer. Describe only what is written here; what they find by looking is in the blue section, behind its roll." /></div>
        {#each hints as h, i (i)}<div class="hintbox"><span>{h.text}</span>{#if h.leads}<span class="leads">{h.leads}</span>{/if}</div>{/each}
      </section>
    {/if}

    {#if checks.length}
      <section>
        <div class="head"><span class="lab check">Only on a check</span><span class="note">keep it to yourself until they pass</span>
          <Help label="Checks" text="Each line says what they do, the roll and how long it takes. Mark passed when they make it: anything it gives counts as found and is ticked in Loot." /></div>
        {#each checks as c (c.id)}
          {@const passed = found(c.id)}
          <div class="checkbox" class:passed>
            <div class="checkhead">
              <div class="grow"><div class="what">{c.what}</div><div class="roll">{c.roll}</div></div>
              <button class="passbtn" aria-pressed={passed} disabled={busy} onclick={() => pass(c, !passed)}>{passed ? 'Passed ✓' : 'Mark passed'}</button>
            </div>
            <div class="text">{c.text}</div>
            {#if c.fail}<div class="text dim">Fail: {c.fail}</div>{/if}
            {#if c.carries}<div class="gives">Gives: {name(c.carries)}</div>{/if}
          </div>
        {/each}
      </section>
    {/if}

    {#each dangers as f (f.i)}
      {@const sprung = Boolean(st.ticks[dangerKey(f)]?.sprung)}
      <section class="danger" data-anchor="danger-{f.id ?? `${room.id}-${f.i}`}" tabindex="-1" class:focused={focus?.kind === 'danger' && focus.id === (f.id ?? `${room.id}-${f.i}`)}>
        <div class="head"><span class="lab bad">{f.kind === 'trap' ? 'Trap' : 'Hazard'}</span><span class="dname">{f.name}</span><span class="grow"></span>
          {#if f.kind === 'trap'}<button class="small" aria-pressed={sprung} disabled={busy} onclick={() => ev('tick.set', { record: dangerKey(f), tick: 'sprung', on: !sprung })}>{sprung ? 'Sprung ✓' : 'Mark sprung'}</button>{/if}
        </div>
        <dl class="grid2">
          {#if f.where}<dt>Where</dt><dd>{f.where}</dd>{/if}
          {#if f.trigger}<dt>Trips when</dt><dd>{f.trigger}</dd>{/if}
          <dt>Effect</dt><dd>{effectText(f)}</dd>
          {#if f.tell}<dt>Tell</dt><dd>{f.tell}</dd>{/if}
          {#if f.after}<dt>After</dt><dd>{f.after}</dd>{/if}
        </dl>
      </section>
    {/each}

    {#if obstacles.length}
      <section>
        <h3>In the way, and worth finding</h3>
        {#each obstacles as f, i (i)}
          <div class="ob">
            <div class="obhead"><span class="tag {f.kind}">{f.kind}</span><b>{f.name}</b>{#if f.dc}<span class="dim"> · DC {f.dc}</span>{/if}
              {#if f.id}<label class="carry"><input type="checkbox" checked={found(f.id)} disabled={busy} onchange={(e) => ev('tick.set', { record: f.id, tick: 'found', on: e.currentTarget.checked })} /> found</label>{/if}
            </div>
            <p>{f.text}</p>
            {#if f.fallback}<p class="dim">Way past at a cost: {f.fallback}</p>{/if}
          </div>
        {/each}
      </section>
    {/if}

    {#if enc || people.length}
      <section>
        <h3>Who’s here</h3>
        {#if enc}
          <div class="who" class:done={encDone}>
            <div><b>{#each enc.whoText as g, i}{i ? ' and ' : ''}{g.name}{g.count > 1 ? ` × ${g.count}` : ''}{/each}</b>{#if encDone}<span class="tag">done</span>{/if}</div>
            {#if enc.doing}<p>{enc.doing}</p>{/if}
            {#if enc.reaction}<p class="dim">Reacts: {enc.reaction}</p>{/if}
            {#if enc.xp}<p class="dim">{cap(enc.preset ?? 'standard')} · {enc.xp} XP · {enc.band}</p>{/if}
            {#if enc.ways?.length}<p class="dim">Other ways: {enc.ways.join(' · ')}</p>{/if}
            <button class="primary" disabled={busy || encDone || st.fight} title={st.fight ? 'A fight is already running' : ''}
              onclick={() => act('/api/tracker/start', { encounter: enc.id }, `Fight started: ${enc.name}. It is on the tracker.`)}>Start this fight</button>
          </div>
        {/if}
        {#each people as p (p.id)}
          <div class="who">
            <div class="pname"><b>{p.name}</b>{#if p.look}<span class="dim">{p.look}</span>{/if}</div>
            <dl class="grid2">
              {#if p.manner || p.voice}<dt>Play</dt><dd>{[p.voice, p.manner].filter(Boolean).join(' ')}</dd>{/if}
              {#if p.personalQuestion}<dt>Asks</dt><dd class="quote">“{p.personalQuestion}”</dd>{/if}
              {#if p.want}<dt>Wants</dt><dd>{p.want}</dd>{/if}
              {#if p.offers?.length}<dt>Will tell</dt><dd>{p.offers.join(' ')}</dd>{/if}
              {#if p.knows?.length}<dt>Knows</dt><dd>{p.knows.join(' ')}</dd>{/if}
              {#if p.winsOver}<dt>Won over by</dt><dd>{p.winsOver}</dd>{/if}
              {#if p.notes}<dt>So far</dt><dd class="dim">{[].concat(p.notes).join(' ')}</dd>{/if}
            </dl>
          </div>
        {/each}
      </section>
    {/if}

    {#if exits.length}
      <section>
        <div class="head"><h3>Exits</h3><Help label="Exits" text="Click an exit to light its door on the map. Each says how it looks from inside this room, so a secret door you came through reads as a plain door here. Click a door on the map to jump here." /></div>
        {#each exits as e (e.key)}
          <button class="exit" class:lit={litExit === e.key} aria-pressed={litExit === e.key} data-anchor="exit-{e.key}" onclick={() => onexit?.(litExit === e.key ? null : e.key)}>
            <span class="exithead"><b>{e.dir}</b><span class="to">to {e.to}</span>{#each e.tags as t (t)}<span class="tag">{t}</span>{/each}</span>
            {#each e.lines as l, i (i)}<span class="exitline">{l}</span>{/each}
          </button>
        {/each}
      </section>
    {/if}

    <section>
      <div class="head"><h3>Loot</h3>{#if loot.length}<span class="note">{lootFound} of {loot.filter((l) => !l.table).length} found</span>{/if}</div>
      {#if !loot.length}<p class="dim">Nothing listed to take here.</p>{/if}
      {#each loot as l (l.id)}
        <label class="lootrow">
          {#if !l.table}<input type="checkbox" checked={found(l.id)} disabled={busy} onchange={(e) => ev('tick.set', { record: l.id, tick: 'found', on: e.currentTarget.checked })} />{:else}<span class="nobox"></span>{/if}
          <span class="grow"><b>{l.name}</b>{#if l.value}<span class="dim"> · {l.value}</span>{/if}
            {#if l.does}<span class="lootline">{l.does}</span>{/if}
            {#if l.how}<span class="lootline gold">{l.how}</span>{/if}</span>
          {#if !l.table}<span class="state" class:on={found(l.id)}>{found(l.id) ? 'Found' : 'Not found'}</span>{/if}
        </label>
      {/each}
    </section>

    {#if dm.length}
      <section class="mine">
        <span class="mlab">Yours alone</span>
        {#each dm as m, i (i)}<p>{m}</p>{/each}
      </section>
    {/if}
  </div>

  <footer>
    {#if tickOpen}
      <div class="ticks">
        {#each TICKS as [t, label] (t)}<button aria-pressed={Boolean(ticks[t])} class:on={ticks[t]} disabled={busy} onclick={() => ev('tick.set', { record: room.id, tick: t, on: !ticks[t] })}>{label}</button>{/each}
        <button onclick={() => (tickOpen = false)}>Close</button>
      </div>
    {:else}
      <div class="actions">
        <button disabled={busy} onclick={() => act('/api/binder/roll', { kind: 'reaction' }, '')}>Roll reaction</button>
        <button onclick={() => (tickOpen = true)}>Mark room…</button>
      </div>
    {/if}
  </footer>
</article>

<style>
  .panel { background: #1b1714; border: 1px solid #4a4036; border-radius: 12px; display: flex; flex-direction: column; min-height: 0; height: 100%; }
  header { padding: 0.9rem 1rem 0.8rem; border-bottom: 1px solid #3a322a; display: flex; flex-direction: column; gap: 0.6rem; }
  .titlerow { display: flex; gap: 0.6rem; align-items: flex-start; }
  .titles { flex: 1; min-width: 0; }
  h2 { margin: 0; font: 600 1.4rem 'Source Serif 4', Georgia, serif; }
  .sub { font-size: 0.82rem; color: #b3a792; margin-top: 2px; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .chip { font-size: 0.78rem; padding: 0.2rem 0.55rem; border-radius: 999px; background: #2a241f; color: #e8dfcf; border: 0; min-height: 0; }
  .chip.here { background: #23382a; color: #a6dcb2; font-weight: 600; }
  .chip.move { border: 1px solid #7fb38a; background: none; color: #a6dcb2; font-weight: 600; cursor: pointer; min-height: 30px; }
  .fogs { display: inline-flex; border: 1px solid #3a3128; border-radius: 999px; overflow: hidden; }
  .fogs button { border: 0; border-radius: 0; background: none; color: #a89c88; min-height: 30px; padding: 0 0.6rem; font-size: 0.78rem; }
  .fogs button[aria-checked='true'] { background: #3a3024; color: #e8dfcf; font-weight: 600; }
  .stats { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.45rem 0.9rem; }
  .stats dt { font-size: 0.68rem; letter-spacing: 0.06em; text-transform: uppercase; color: #a89c87; }
  .stats dd { margin: 2px 0 0; font-size: 0.88rem; }
  .strong { font-weight: 600; }
  .body { flex: 1; min-height: 0; overflow: auto; padding: 0.9rem 1rem 1rem; display: flex; flex-direction: column; gap: 1.1rem; }
  section { display: flex; flex-direction: column; gap: 0.45rem; }
  .head { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
  .lab { font-size: 0.68rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 0.2rem 0.5rem; border-radius: 4px; }
  .lab.say { background: #23382a; color: #a6dcb2; }
  .lab.hint { background: #3a2f1d; color: #f0c878; }
  .lab.check { background: #1e2c3c; color: #a9c6ea; }
  .lab.bad { background: #3c1f1a; color: #ffb3a5; }
  .note { font-size: 0.8rem; color: #b3a792; }
  h3 { margin: 0; font-size: 0.75rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #b3a792; }
  .say-list { margin: 0; padding-left: 1.1rem; display: flex; flex-direction: column; gap: 0.3rem; font: 1rem/1.45 'Source Serif 4', Georgia, serif; color: #f1e8d8; }
  .senses { display: grid; grid-template-columns: auto 1fr; gap: 0.15rem 0.6rem; margin: 0.2rem 0 0; font-size: 0.88rem; }
  .senses dt { color: #a89c87; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; padding-top: 0.15rem; }
  .senses dd { margin: 0; color: #d8cfbf; }
  .hintbox { border-radius: 8px; background: #221d18; padding: 0.55rem 0.7rem; display: flex; flex-direction: column; gap: 0.15rem; font-size: 0.9rem; color: #f1e8d8; }
  .leads { font-size: 0.78rem; color: #d4a650; }
  .checkbox { border-radius: 8px; padding: 0.6rem 0.75rem; display: flex; flex-direction: column; gap: 0.35rem; border: 1px solid #2c3a4a; background: #151a20; }
  .checkbox.passed { border-color: #4f7aa8; background: #18232f; }
  .checkhead { display: flex; gap: 0.6rem; align-items: center; }
  .grow { flex: 1; min-width: 0; }
  .what { font-weight: 600; font-size: 0.92rem; }
  .roll { font-size: 0.78rem; color: #a9c6ea; margin-top: 1px; }
  .text { font-size: 0.9rem; line-height: 1.45; color: #cfc4b2; }
  .gives { font-size: 0.78rem; color: #d4a650; }
  .passbtn { flex: none; min-height: 34px; padding: 0 0.7rem; border-radius: 8px; font-size: 0.8rem; font-weight: 600; border: 1px solid #3c4c5e; background: none; color: #a9c6ea; cursor: pointer; }
  .passbtn[aria-pressed='true'] { border-color: #4f7aa8; background: #2a4561; color: #e6f0fb; }
  .danger { border-radius: 10px; padding: 0.6rem 0.7rem; border: 1px solid #4a2a24; background: #1f1513; outline: none; }
  .danger.focused, .danger:focus-visible { border-color: #e0705a; box-shadow: 0 0 0 3px rgba(224, 112, 90, 0.35); }
  .dname { font-weight: 600; color: #f1e8d8; }
  .grid2 { margin: 0; display: grid; grid-template-columns: 5.6rem minmax(0, 1fr); gap: 0.3rem 0.6rem; font-size: 0.88rem; line-height: 1.45; }
  .grid2 dt { color: #a89c87; }
  .grid2 dd { margin: 0; color: #f1e8d8; }
  .quote { font-family: 'Source Serif 4', Georgia, serif; font-style: italic; }
  .small { min-height: 32px; padding: 0 0.6rem; border-radius: 8px; border: 1px solid #a3574a; background: #2a1916; color: #ffb3a5; font-size: 0.8rem; font-weight: 600; cursor: pointer; }
  .small[aria-pressed='true'] { background: #4a231d; }
  .ob, .who { border-radius: 8px; border: 1px solid #3a322a; background: #221d18; padding: 0.6rem 0.7rem; display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.9rem; }
  .ob p, .who p { margin: 0; }
  .obhead { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
  .pname { display: flex; flex-direction: column; gap: 0.1rem; }
  .pname b { font: 600 1.05rem 'Source Serif 4', Georgia, serif; }
  .who.done { opacity: 0.6; }
  .tag { font-size: 0.68rem; padding: 1px 7px; border-radius: 999px; background: #3a3024; color: #c9bfae; text-transform: uppercase; letter-spacing: 0.04em; }
  .tag.secret, .tag.keepsake, .tag.shortcut { background: #2a2218; color: #d4a650; }
  .dim { color: #a89c88; font-size: 0.85rem; }
  .gold { color: #d4a650; }
  .carry { display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.8rem; color: #c9bfae; margin-left: auto; cursor: pointer; }
  input[type='checkbox'] { width: 20px; height: 20px; accent-color: #d4a650; margin: 0; flex: none; }
  .exit { width: 100%; text-align: left; display: flex; flex-direction: column; gap: 0.2rem; min-height: 44px; padding: 0.55rem 0.7rem; border-radius: 8px; cursor: pointer; color: inherit; font: inherit; border: 1px solid #3a322a; background: #221d18; }
  .exit:hover { background: #2a241f; }
  .exit.lit { border-color: #ffd27a; background: #3a2f1d; }
  .exit:focus-visible { outline: 2px solid #f0c878; outline-offset: 2px; }
  .exithead { display: flex; align-items: baseline; gap: 0.45rem; flex-wrap: wrap; font-size: 0.92rem; }
  .to { color: #d4a650; }
  .exitline { font-size: 0.85rem; line-height: 1.4; color: #cfc4b2; }
  .lootrow { display: flex; align-items: flex-start; gap: 0.6rem; min-height: 44px; padding: 0.5rem 0.65rem; border-radius: 8px; background: #221d18; cursor: pointer; font-size: 0.9rem; }
  .lootrow input { margin-top: 1px; }
  .nobox { width: 20px; flex: none; }
  .lootline { display: block; font-size: 0.82rem; color: #cfc4b2; margin-top: 1px; }
  .state { flex: none; font-size: 0.75rem; font-weight: 600; padding: 0.15rem 0.5rem; border-radius: 999px; background: #2a241f; color: #a89c87; }
  .state.on { background: #3a2f1d; color: #f0c878; }
  .mine { border-radius: 8px; background: #161310; border: 1px dashed #4a4036; padding: 0.6rem 0.75rem; gap: 0.35rem; }
  .mlab { font-size: 0.68rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #a89c87; }
  .mine p { margin: 0; font-size: 0.88rem; line-height: 1.45; color: #cfc4b2; }
  footer { border-top: 1px solid #3a322a; padding: 0.6rem 0.8rem; }
  button { font: inherit; }
  .actions, .ticks { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .actions button, .ticks button { flex: 1; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 8px; min-height: 44px; padding: 0 0.6rem; cursor: pointer; font-size: 0.9rem; }
  .ticks button.on { background: #3a3024; border-color: #d4a650; color: #d4a650; }
  .primary { align-self: flex-start; min-height: 40px; padding: 0 0.8rem; border-radius: 8px; background: #d4a650; color: #14110f; border: 1px solid #d4a650; font-weight: 700; cursor: pointer; }
  button:disabled { opacity: 0.45; cursor: default; }
</style>
