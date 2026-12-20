<script>
  import { getContext } from 'svelte';
  import { isOpen, hoursLabel } from '#lib/clock.js';
  import DistrictMap from '#lib/ui/map/DistrictMap.svelte';
  import MapKey from '#lib/ui/map/MapKey.svelte';
  import { useOf } from '#lib/map-key.js';

  // The district map for the DM: every door and street, open or shut by the clock. Tap one for its
  // card; put the party there, mark what the players have seen, roll who answers an unprepared door,
  // and choose whether the table display shows this map.
  let { data } = $props();
  const live = getContext('dm');
  const st = $derived(live.dm?.state);
  const minute = $derived(st?.clock?.minute ?? 0);
  let sel = $state(null); // { kind: 'building' | 'street', id: atlas ID }
  let labels = $state(true);
  let message = $state('');
  let busy = $state(false);

  const byAtlas = $derived(new Map(data.places.filter((p) => p.shape?.atlas).map((p) => [p.shape.atlas, p])));
  const byStreet = $derived(new Map(data.streets.map((s) => [s.shape.atlasStreet, s])));
  const crawlOf = (p) => (p.links ?? []).find((l) => data.crawls[l]);

  const marks = $derived.by(() => {
    const out = {};
    for (const [id, p] of byAtlas) {
      const use = p.kind === 'home' ? 'home' : p.use ?? 'other';
      const cls = [`use-${use}`, p.hours && !isOpen(p.hours, minute) ? 'shut' : '', crawlOf(p) ? 'crawl' : '', st?.fog?.[p.id] ? 'known' : ''].join(' ');
      out[id] = { cls, label: labels ? p.name : '' };
    }
    return out;
  });
  const streetNames = $derived(Object.fromEntries(data.streets.map((s) => [s.shape.atlasStreet, s.name])));

  function spot(placeId) {
    const p = data.places.find((x) => x.id === placeId);
    if (p?.shape?.atlas) { const b = data.geo?.buildings.find((x) => x.id === p.shape.atlas); if (b) return { x: b.c[0], y: b.c[1] }; }
    const s = data.streets.find((x) => x.id === placeId);
    if (s) { const g = data.geo?.streets.find((x) => x.id === s.shape.atlasStreet); if (g?.label) return { x: g.label.x, y: g.label.y }; }
    return null;
  }
  const party = $derived(st?.party?.scale === 'district' ? spot(st.party.place) : null);
  const partyName = $derived(st?.party?.scale === 'district' ? (data.places.find((p) => p.id === st.party.place) ?? data.streets.find((p) => p.id === st.party.place))?.name : null);

  // The card for what is selected.
  const record = $derived(!sel ? null : sel.kind === 'street' ? byStreet.get(sel.id) ?? null : byAtlas.get(sel.id) ?? null);
  const bare = $derived(sel?.kind === 'building' && !record ? data.geo?.buildings.find((b) => b.id === sel.id) : null);
  const keepers = $derived(record ? data.people.filter((p) => p.place === record.id || (record.people ?? []).includes(p.id)) : []);
  const fog = $derived(record ? st?.fog?.[record.id] ?? 'unseen' : null);
  const open = $derived(record?.hours ? isOpen(record.hours, minute) : null);
  const today = $derived(st?.clock?.daysToBell == null ? null : (data.district.days ?? []).find((d) => d.left === st.clock.daysToBell));
  const shown = $derived(st?.display?.view === 'district' && st.display.district === data.district.id);
  const lastKnock = $derived(st?.rolls?.[0]?.kind === 'knock' ? st.rolls[0] : null);
  const FOG = [['unseen', 'Unseen'], ['peeked', 'Glimpsed'], ['entered', 'Entered']];

  async function call(url, body) {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    const answer = await res.json();
    if (!res.ok) throw new Error(answer.error ?? `The app answered ${res.status}`);
    live.dm = answer;
  }
  async function act(steps, done = '') {
    busy = true;
    message = '';
    try { for (const [url, body] of steps) await call(url, body); message = done; } catch (e) { message = `NOT SAVED: ${e.message}`; } finally { busy = false; }
  }
  const ev = (type, d) => ['/api/events', { type, data: d }];
  function partyHere() {
    const steps = [];
    if (fog !== 'entered') steps.push(ev('fog.set', { place: record.id, state: 'entered' }));
    steps.push(ev('party.move', { scale: 'district', place: record.id }));
    act(steps, `Party at ${record.name}.`);
  }
  const setFog = (state) => act([ev('fog.set', { place: record.id, state })]);
  const toggleShown = () => act([ev('display.set', shown ? { view: 'city' } : { view: 'district', district: data.district.id })], shown ? 'The table display shows the city picture.' : 'The table display shows this map.');
  const knock = () => act([['/api/binder/roll', { kind: 'knock', district: data.district.id }]]);
  const stop = () => act([ev('clock.advance', { minutes: 10, why: `A stop in ${data.district.name}` })], '10 minutes passed.');
  // Names on the players' map: every street and every public building (and the party's homes) at
  // once, as glimpsed; what they have been inside stays entered. One event each way, so one undo.
  const buildingIds = $derived(data.places.map((p) => p.id));
  const streetIds = $derived(data.streets.map((s) => s.id));
  const nameIds = $derived([...streetIds, ...buildingIds]);
  const shownCount = $derived(buildingIds.filter((id) => st?.fog?.[id]).length);
  const streetCount = $derived(streetIds.filter((id) => st?.fog?.[id]).length);
  const allShown = $derived(nameIds.every((id) => st?.fog?.[id]));
  const showAll = () => {
    const ids = nameIds.filter((id) => !st?.fog?.[id]);
    if (ids.length) act([ev('fog.bulk', { places: ids, state: 'peeked' })], 'Every street name and building name is on the players’ map. Undo on Home takes them off.');
  };
  const hideAll = () => {
    const ids = nameIds.filter((id) => st?.fog?.[id]);
    if (ids.length) act([ev('fog.bulk', { places: ids, state: 'unseen' })], 'All names taken off the players’ map. Undo on Home puts them back.');
  };
  const choose = (kind, id) => { sel = sel?.kind === kind && sel.id === id ? null : { kind, id }; message = ''; };
</script>

<svelte:head><title>{data.district.name} · Map</title></svelte:head>

<div class="page">
  <div class="tools">
    <h1>{data.district.name}</h1>
    {#if data.district.status !== 'approved'}<span class="tag draft">{data.district.status ?? 'draft'}</span>{/if}
    <nav class="maps" aria-label="Maps">
      <a href="/map">City picture</a>
      {#each data.districts as d (d.id)}<a href="/map/{d.id}" aria-current={d.id === data.district.id ? 'page' : undefined}>{d.name}</a>{/each}
    </nav>
    <span class="grow"></span>
    <label class="check"><input type="checkbox" bind:checked={labels} /> Names</label>
    <button type="button" onclick={showAll} disabled={busy || allShown} title="Every street name, and every building with a card, appears on the players' map with its colour">Show all names to players</button>
    <button type="button" onclick={hideAll} disabled={busy || !(shownCount + streetCount)}>Hide all names</button>
    <button type="button" onclick={stop} disabled={busy}>Stop: +10 min</button>
    <button type="button" class:on={shown} onclick={toggleShown} disabled={busy} aria-pressed={shown}>{shown ? 'On the table display ✓' : 'Show on table display'}</button>
  </div>
  <div class="status">
    {#if partyName}<span>Party: <b>{partyName}</b></span>{:else}<span class="dim">Party not placed in the ward. Tap a door or a street to move them.</span>{/if}
    {#if today}<span class="today"><b>{today.left === 0 ? 'Bell day' : `${today.left} days left`}:</b> {today.text}{#if today.pressure}{' '}<i>{today.pressure}</i>{/if}</span>{/if}
    <span class="dim">Players can see {streetCount} of {streetIds.length} street names and {shownCount} of {buildingIds.length} buildings.</span>
  </div>
  <div class="mkey"><MapKey extra={[{ cls: 'shut', label: 'shut now (faded)' }, { cls: 'known', label: 'players can see it' }, { cls: 'crawl', label: 'ritual site' }]} /></div>
  {#if data.district.prompts?.length}
    <details class="tips">
      <summary>Ready check and walking the ward</summary>
      <ul>{#each data.district.prompts as x, i (i)}<li>{x}</li>{/each}</ul>
    </details>
  {/if}
  {#if message}<p class="banner" class:bad={message.startsWith('NOT SAVED')} role="status">{message}</p>{/if}

  <div class="stage">
    {#if data.geo}
      <DistrictMap geo={data.geo} {marks} {streetNames} {party} selected={sel?.id ?? null} onpick={choose} {labels} />
    {:else}
      <p class="empty">The street atlas is missing (assets/DM-Only/A-v4-street-atlas.coords.json and assets/Working/A-v4-street-atlas.svg), so this district cannot be drawn.</p>
    {/if}

    {#if sel}
      <aside class="card" aria-label="Card">
        <button type="button" class="x" onclick={() => (sel = null)} aria-label="Close card">×</button>
        {#if record}
          <h2>{record.name}</h2>
          <p class="meta">
            <span class="tag">{record.kind === 'building' ? useOf(record.use).label : record.kind}</span>
            {#if record.hours}{' '}<span class="tag" class:shut={!open}>{open ? 'Open now' : 'Closed now'}</span> <span class="dim">{hoursLabel(record.hours)}</span>{/if}
            {#if record.status !== 'approved'}{' '}<span class="tag draft">{record.status ?? 'draft'}</span>{/if}
          </p>
          <div class="top">
            <button type="button" class="primary wide" onclick={partyHere} disabled={busy || st?.party?.place === record.id}>{st?.party?.place === record.id ? 'The party is here' : 'Move the party here'}</button>
            <div class="seg" role="group" aria-label="What the players have seen">
              {#each FOG as [v, label] (v)}<button type="button" aria-pressed={fog === v} class:on={fog === v} onclick={() => setFog(v)} disabled={busy}>{label}</button>{/each}
            </div>
            <p class="dim small">{record.kind === 'street' ? 'Glimpsed or entered writes the street’s name on the players’ map.' : 'Glimpsed or entered puts its name on the players’ map.'}</p>
          </div>
          {#if record.what}<p>{record.what}</p>{/if}
          {#if record.prompts?.length}<ul>{#each record.prompts as x, i (i)}<li>{x}</li>{/each}</ul>{/if}
          {#each keepers as k (k.id)}
            <div class="who">
              <p><b>{k.name}</b>{#if k.step}{' '}<span class="tag">{k.step}</span>{/if}</p>
              {#if k.look}<p>{k.look}</p>{/if}
              {#if k.voice}<p class="dim">{k.voice}</p>{/if}
              {#if k.want}<p><b>Wants:</b> {k.want}</p>{/if}
            </div>
          {/each}
          {#if record.offers?.length}<h3>Offers</h3><ul>{#each record.offers as x, i (i)}<li>{x}</li>{/each}</ul>{/if}
          {#if data.sale.some((i) => i.found.includes(record.id))}
            <h3>For sale</h3>
            <ul>{#each data.sale.filter((i) => i.found.includes(record.id)) as it (it.id)}<li><b>{it.name}</b>{#if it.value != null}{' '}· {it.value} gp{/if}{#if it.rarity}{' '}· {it.rarity}{/if}{#if it.does}: {it.does}{/if}{#if it.notes}<br /><span class="dim">{it.notes}</span>{/if}</li>{/each}</ul>
          {/if}
          {#if record.notes}<h3>DM notes</h3><p class="notes">{record.notes}</p>{/if}
          {#if crawlOf(record)}<p><b>Ritual site:</b> <a href="/crawl/{crawlOf(record)}">{data.crawls[crawlOf(record)]} binder</a> · <a href="/crawl/{crawlOf(record)}/brief">brief</a></p>{/if}
          {#if record.kind !== 'street'}<p><a href="/place/{record.id}">Full card</a></p>{/if}

        {:else if bare}
          <h2>A door with no card</h2>
          <p class="dim">Address {bare.id}{bare.street && byStreet.get(bare.street) ? `, ${byStreet.get(bare.street).name}` : ''}.</p>
          <p>Anyone can knock. Roll who answers, what they are doing and one thing they want.</p>
          <div class="actions">
            {#if data.knock}<button type="button" class="primary" onclick={knock} disabled={busy}>Knock (d20)</button>{/if}
            {#if bare.street && byStreet.get(bare.street)}<button type="button" onclick={() => choose('street', bare.street)}>Open the street</button>{/if}
          </div>
          {#if lastKnock}<p class="roll"><b>{lastKnock.total}</b> {lastKnock.text}</p>{/if}
          <p class="dim small">A result worth keeping goes on this address in content.</p>
        {:else}
          <p>Nothing here.</p>
        {/if}
      </aside>
    {/if}
  </div>
</div>

<style>
  .page { display: flex; flex-direction: column; height: calc(100vh - 3.2rem); }
  .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.8rem; padding: 0.6rem 1rem 0.3rem; }
  h1 { font: 600 1.35rem 'Source Serif 4', Georgia, serif; margin: 0; }
  .grow { flex: 1; }
  .maps { display: flex; gap: 0.25rem; }
  .maps a { color: #c9bfae; text-decoration: none; padding: 0.25rem 0.6rem; border-radius: 6px; border: 1px solid #3a3128; font-size: 0.9rem; }
  .maps a[aria-current='page'] { background: #2a241d; color: #e8dfcf; border-color: #8a7350; }
  .check { display: flex; align-items: center; gap: 0.3rem; color: #c9bfae; font-size: 0.9rem; }
  button { font: inherit; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 7px; padding: 0.35rem 0.75rem; cursor: pointer; min-height: 2.25rem; }
  button:disabled { opacity: 0.5; cursor: default; }
  button.on { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 600; }
  button.primary { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 600; }
  .status { display: flex; flex-wrap: wrap; gap: 0.3rem 1.2rem; padding: 0 1rem 0.4rem; font-size: 0.9rem; color: #c9bfae; }
  .today { color: #e8dfcf; }
  .today i { color: #a89c88; }
  .mkey { padding: 0 1rem 0.4rem; }
  .tips { margin: 0 1rem 0.4rem; font-size: 0.9rem; color: #c9bfae; }
  .tips summary { cursor: pointer; color: #d4a650; }
  .tips ul { margin: 0.3rem 0 0.2rem; padding-left: 1.2rem; max-width: 70rem; }
  .banner { margin: 0 1rem 0.4rem; border: 1px solid #3a3128; border-radius: 6px; padding: 0.4rem 0.8rem; background: #1d1915; }
  .banner.bad { border-color: #e0655a; background: #4a1f1c; font-weight: 700; }
  .stage { position: relative; flex: 1; min-height: 20rem; border-top: 1px solid #2a241d; }
  .empty { padding: 2rem; color: #c9bfae; }
  .card { position: absolute; top: 0.8rem; right: 0.8rem; bottom: 0.8rem; width: min(24rem, calc(100% - 1.6rem)); overflow-y: auto; background: #1c1814f2; border: 1px solid #3a3128; border-radius: 12px; padding: 1rem 1.1rem; box-shadow: 0 8px 30px #000a; box-sizing: border-box; }
  .x { position: absolute; top: 0.4rem; right: 0.4rem; min-height: 0; padding: 0.1rem 0.55rem; font-size: 1.2rem; }
  .card h2 { font: 600 1.3rem 'Source Serif 4', Georgia, serif; margin: 0 2rem 0 0; }
  .card h3 { font: 600 0.75rem Inter, system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.08em; color: #d4a650; margin: 0.9rem 0 0.3rem; }
  .card p { margin: 0.3rem 0; }
  .card ul { margin: 0.3rem 0; padding-left: 1.1rem; }
  .card a { color: #d4a650; }
  .who { border-top: 1px solid #3a3128; margin-top: 0.6rem; padding-top: 0.4rem; }
  .meta { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
  .tag { font-size: 0.75rem; border: 1px solid #3a3128; border-radius: 999px; padding: 0.05rem 0.55rem; color: #a89c88; }
  .tag.shut { color: #c98a7a; border-color: #5a3a30; }
  .tag.draft { color: #d4a650; }
  .dim { color: #a89c88; }
  .small { font-size: 0.82rem; }
  .notes { color: #cfc4b2; font-style: italic; }
  .seg { display: flex; gap: 0.25rem; }
  .seg button { flex: 1; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.8rem; }
  .top { border: 1px solid #3a3128; border-radius: 10px; padding: 0.5rem 0.6rem; margin: 0.6rem 0; background: #14110f; }
  .top .wide { width: 100%; margin-bottom: 0.4rem; }
  .roll { border: 1px solid #8a7350; border-radius: 8px; padding: 0.5rem 0.7rem; background: #2a241d; }
  .roll b { color: #d4a650; margin-right: 0.3rem; }
  @media (max-width: 700px) { .page { height: auto; } .stage { height: 70vh; } .card { top: auto; height: 60%; } }
</style>
