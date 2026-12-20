<script>
  import { getContext, onMount, tick } from 'svelte';
  import { createActor } from '#lib/ui/actor.svelte.js';
  import CrawlMap from '#lib/ui/binder/CrawlMap.svelte';
  import RoomPanel from '#lib/ui/binder/RoomPanel.svelte';
  import RoundsBar from '#lib/ui/binder/RoundsBar.svelte';
  import Help from '#lib/ui/Help.svelte';
  import { LAYERS, matAround } from '#lib/binder.js';

  // The binder: the crawl map with floor tabs, layer toggles and the mat window, dungeon time under
  // it, and the room panel docked on the right (it never covers the map). Clicking a room opens it in
  // the panel; clicking a door or a trap scrolls the panel to it. The panel's Floor tab holds the
  // rolls, this floor's encounters and the level checklist. Fog, ticks and the party are events, so the tracker and every screen agree.
  let { data } = $props();
  const live = getContext('dm');
  const dm = $derived(live.dm);
  const st = $derived(dm.state);
  const b = $derived(data.bundle);
  const { status, act } = createActor(live);

  const roomFloor = $derived(Object.fromEntries(b.floors.flatMap((f) => f.rooms.map((r) => [r.id, f.id]))));
  // svelte-ignore state_referenced_locally
  let floorId = $state(roomFloor[st.party?.place] ?? b.floors[0]?.id);
  const floor = $derived(b.floors.find((f) => f.id === floorId) ?? b.floors[0]);
  // svelte-ignore state_referenced_locally
  let selected = $state(st.party?.place ?? null);
  let sideTab = $state('room');
  let litDoor = $state(null); // the door lit on the map (an exit key)
  let focus = $state(null); // { kind: 'exit' | 'danger', id, n }: what the panel scrolls to
  let focusN = 0;
  function pickRoom(id) { selected = id; sideTab = 'room'; litDoor = null; focus = null; }
  // A door on the map: open the room it belongs to (the one already open, else the party's) at that exit.
  function pickDoor(d) {
    const pair = [d.from, d.to];
    selected = pair.includes(selected) ? selected : pair.includes(st.party?.place) ? st.party.place : d.from;
    sideTab = 'room';
    litDoor = d.key;
    focus = { kind: 'exit', id: d.key, n: ++focusN };
  }
  function pickTrap(t) { selected = t.room; sideTab = 'room'; focus = { kind: 'danger', id: t.key, n: ++focusN }; }
  function setFloor(id) { floorId = id; selected = null; litDoor = null; focus = null; }
  const room = $derived(selected ? floor?.rooms.find((r) => r.id === selected) ?? b.floors.flatMap((f) => f.rooms).find((r) => r.id === selected) : null);

  let layers = $state({ traps: false, secrets: false, loot: false, people: true, details: true });
  let mat = $state(null);
  let checklistOpen = $state(false);
  let narrow = $state(false);
  // Zoom: the map grows inside a scroll box; the point in the middle stays in the middle.
  const ZOOMS = [1, 1.5, 2, 3];
  let zoom = $state(1);
  let mapBox = $state(null);
  async function zoomTo(z) {
    const box = mapBox;
    const fx = box && box.scrollWidth ? (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth : 0.5;
    const fy = box && box.scrollHeight ? (box.scrollTop + box.clientHeight / 2) / box.scrollHeight : 0.5;
    zoom = z;
    await tick();
    if (box) { box.scrollLeft = fx * box.scrollWidth - box.clientWidth / 2; box.scrollTop = fy * box.scrollHeight - box.clientHeight / 2; }
  }
  const zoomIn = () => zoomTo(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)]);
  const zoomOut = () => zoomTo(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)]);
  onMount(() => {
    try { Object.assign(layers, JSON.parse(localStorage.getItem('bw-layers') ?? '{}')); } catch {}
    const mq = matchMedia('(max-width: 900px)');
    narrow = mq.matches;
    mq.onchange = (e) => (narrow = e.matches);
    const k = (e) => {
      if (e.target.closest('input, textarea, select')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= b.floors.length) setFloor(b.floors[n - 1].id);
      if (e.key === 'Escape') { selected = null; litDoor = null; }
      if (e.key === '+' || e.key === '=') zoomIn();
      if (e.key === '-') zoomOut();
      if (e.key === '0') zoomTo(1);
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });
  $effect(() => { localStorage.setItem('bw-layers', JSON.stringify(layers)); });

  // Moving the party into a room enters it, at crawl scale.
  async function partyTo(id) {
    const r = await act('/api/events', { type: 'party.move', data: { scale: 'crawl', place: id, floor: roomFloor[id] } }, `Party in ${b.names[id]}.`);
    if (r && (st.fog[id] ?? 'unseen') !== 'entered') await act('/api/events', { type: 'fog.set', data: { place: id, state: 'entered' } });
  }
  function toggleMat() {
    if (mat) { mat = null; return; }
    const sel = selected && floor.rooms.find((r) => r.id === selected);
    const cells = sel?.shape ? { x0: sel.shape.x, y0: sel.shape.y, x1: sel.shape.x + Math.max(...sel.shape.rows.map((r) => r.length)), y1: sel.shape.y + sel.shape.rows.length } : null;
    mat = matAround(floor.box, cells);
  }

  const floorEncounters = $derived(b.encounters.filter((e) => e.floor === floor?.id || (!e.floor && !e.random)));
  const wanderEncs = $derived(b.encounters.filter((e) => e.random));
  const groups = $derived.by(() => {
    const out = {};
    for (const c of b.checklist) {
      const g = (out[c.group] ||= { done: 0, total: 0, items: [] });
      const done = Boolean(c.id && st.ticks[c.id]?.found);
      g.total++; if (done) g.done++;
      g.items.push({ ...c, done });
    }
    return out;
  });
  const doneCount = $derived(Object.values(groups).reduce((n, g) => n + g.done, 0));
  const lastRoll = $derived(st.rolls[0] ?? null);
  const wander = $derived(st.rounds.lastRoll);
  const fogged = $derived(floor ? floor.rooms.filter((r) => st.fog[r.id]).length : 0);
</script>

<svelte:head><title>{b.crawl.name} · Binder</title></svelte:head>

<div class="binder">
  <div class="main">
    <div class="bar">
      <h1>{b.crawl.name}</h1>
      <div class="floors" role="tablist" aria-label="Floors">
        {#each b.floors as f, i (f.id)}
          <button role="tab" aria-selected={f.id === floor.id} onclick={() => { setFloor(f.id); if (mat) mat = matAround(f.box); }}>
            <b>{i + 1}</b> {f.name}{#if roomFloor[st.party?.place] === f.id} <span class="dot" aria-label="party here"></span>{/if}
          </button>
        {/each}
      </div>
      <div class="layers" aria-label="Layers">
        <span class="lab">Layers</span>
        {#each LAYERS as l (l.id)}<button aria-pressed={layers[l.id]} onclick={() => (layers[l.id] = !layers[l.id])}>{l.label}</button>{/each}
        <button aria-pressed={Boolean(mat)} onclick={toggleMat}>Mat window</button>
      </div>
    </div>

    {#if status.message}<p class="banner" class:bad={status.bad} role="status">{status.message}</p>{/if}

    <div class="stage">
      {#if floor}
        <div class="zoom" role="group" aria-label="Zoom">
          <button aria-label="Zoom out" disabled={zoom === ZOOMS[0]} onclick={zoomOut}>−</button>
          <span aria-live="polite">{Math.round(zoom * 100)}%</span>
          <button aria-label="Zoom in" disabled={zoom === ZOOMS[ZOOMS.length - 1]} onclick={zoomIn}>+</button>
        </div>
        <div class="mapwrap" class:zoomed={zoom > 1} bind:this={mapBox}>
          <CrawlMap {floor} bundle={b} st={st} {layers} {selected} {mat} {zoom} {litDoor} focusTrap={focus?.kind === 'danger' ? focus.id : null}
            minCells={narrow ? { w: 14, h: 12 } : { w: 30, h: 18 }}
            onselect={pickRoom} onparty={partyTo} onmat={(m) => (mat = m)} ondoor={pickDoor} ontrap={pickTrap} />
        </div>
      {/if}
      <div class="legend">
        <span><i class="sw entered"></i>Entered</span><span><i class="sw peeked"></i>Peeked</span><span><i class="sw unseen"></i>Unseen</span>
        <span class="hint">{fogged}/{floor?.rooms.length ?? 0} seen · click a room, door or trap · drag the party into a room · keys 1–{b.floors.length} change floor · + and − zoom</span>
        <Help label="The map" text="Click a room to open it in the panel on the right. Click a door or a red trap square to jump to it in the panel; click an exit in the panel to light its door here. Dark rooms are ones the party has seen: their grid lines turn light so you can count squares. Drag the gold party marker into a room to move the party." />
      </div>
    </div>
    <div class="timebar"><RoundsBar {st} {act} busy={status.busy} /></div>
  </div>

  <aside class="side" aria-label="Room panel and floor tools">
    <div class="sidetabs" role="tablist" aria-label="Side panel">
      <button role="tab" aria-selected={sideTab === 'room'} onclick={() => (sideTab = 'room')}>Room{room ? `: ${room.name}` : ''}</button>
      <button role="tab" aria-selected={sideTab === 'floor'} onclick={() => (sideTab = 'floor')}>Rolls and checklist</button>
    </div>
  {#if sideTab === 'room'}
    <div class="roomside">
      {#if room}
        {#key room.id}
          <RoomPanel {room} bundle={b} st={st} {act} busy={status.busy} litExit={litDoor} {focus} onexit={(k) => (litDoor = k)} onparty={partyTo} />
        {/key}
      {:else}
        <p class="empty">Click a room on the map to open it here. The party’s room opens by itself when you come to this page.</p>
      {/if}
    </div>
  {:else}
    <div class="floorside">
      <section>
        <h2>Rolls</h2>
        <div class="rolls">
          <button disabled={status.busy} onclick={() => act('/api/tracker/wander', {}, '')}>Wander</button>
          <button disabled={status.busy} onclick={() => act('/api/binder/roll', { kind: 'search', floor: floor.id }, '')}>Search</button>
          <button disabled={status.busy} onclick={() => act('/api/binder/roll', { kind: 'reaction' }, '')}>Reaction</button>
        </div>
        {#if wander && (!lastRoll || wander.at >= lastRoll.at)}
          <div class="result">
            <div>Wander 3d6 → <b>{wander.dice.join(' · ')}</b> = {wander.total}: {wander.text}{#if wander.surprise}{' '}<b class="gold">surprise</b>{:else if wander.near}{' '}<b class="gold">near</b>{/if}{wander.reaction ? `, ${wander.reaction.toLowerCase()}` : ''}</div>
            <div class="dim">Suggestion only. Fight it from Dungeon time under the map.</div>
          </div>
        {:else if lastRoll}
          <div class="result"><div>{lastRoll.kind === 'reaction' ? 'Reaction' : 'Search'} {lastRoll.dice.length > 1 ? `${lastRoll.dice.join(' + ')} = ` : ''}<b>{lastRoll.total}</b>: {lastRoll.text}</div><div class="dim">{lastRoll.tableName}</div></div>
        {/if}
      </section>

      <section>
        <h2>Encounters on this floor</h2>
        {#each floorEncounters as e (e.id)}
          <div class="enc" class:done={st.ticks[e.id]?.done}>
            <span>{e.name}<br /><span class="dim">{e.preset ? e.preset[0].toUpperCase() + e.preset.slice(1) : 'Standard'}{e.xp ? ` · ${e.xp} XP · ${e.band}` : ''}{st.ticks[e.id]?.done ? ' · done' : ''}</span></span>
            <button disabled={status.busy || st.fight || st.ticks[e.id]?.done} onclick={() => act('/api/tracker/start', { encounter: e.id }, `Sent to the tracker: ${e.name}.`)}>Send</button>
          </div>
        {:else}
          <p class="dim">None planned here.</p>
        {/each}
        {#if wanderEncs.length}<p class="dim">Wanderers: {wanderEncs.map((e) => e.name).join(', ')}</p>{/if}
        {#if st.fight}<p class="dim">Fight running: <a href="/tracker?tab=fight">{st.fight.name}</a></p>{/if}
      </section>

      <section>
        <button class="check-head" aria-expanded={checklistOpen} onclick={() => (checklistOpen = !checklistOpen)}>
          <h2>Level checklist</h2><span>{doneCount} / {b.checklist.length}</span>
        </button>
        <div class="bar2"><span style="width: {b.checklist.length ? (doneCount / b.checklist.length) * 100 : 0}%"></span></div>
        <p class="dim">{Object.entries(groups).map(([g, v]) => `${g} ${v.done}/${v.total}`).join(' · ') || 'Nothing to find listed yet.'}</p>
        {#if checklistOpen}
          {#each Object.entries(groups) as [g, v] (g)}
            <h3>{g}</h3>
            {#each v.items as c, i (c.id ?? `${g}${i}`)}
              <label class="ck"><input type="checkbox" checked={c.done} disabled={!c.id || status.busy} onchange={(e) => act('/api/events', { type: 'tick.set', data: { record: c.id, tick: 'found', on: e.currentTarget.checked } })} /> {c.text}</label>
            {/each}
          {/each}
        {/if}
      </section>

      <div class="foot">
        <a class="button" href="/crawl/{b.crawl.id}/brief">Brief</a>
        <a class="button" href="/crawl/{b.crawl.id}/print" target="_blank" rel="noopener">Print</a>
      </div>
    </div>
  {/if}
  </aside>
</div>

<style>
  .binder { display: grid; grid-template-columns: minmax(0, 1fr) minmax(24rem, 30rem); height: calc(100dvh - 3.3rem); min-height: 32rem; }
  .timebar { padding: 0 1rem 0.8rem; }
  .sidetabs { display: flex; gap: 0.3rem; padding: 0.6rem 0.6rem 0; }
  .sidetabs button { flex: 1; min-width: 0; font: inherit; font-size: 0.85rem; color: #a89c88; background: none; border: 1px solid #3a3128; border-radius: 8px 8px 0 0; border-bottom: 0; min-height: 40px; padding: 0 0.6rem; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sidetabs button[aria-selected='true'] { color: #e8dfcf; background: #1b1714; border-color: #4a4036; font-weight: 600; }
  .roomside { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 0.6rem 0.6rem; }
  .floorside { flex: 1; min-height: 0; overflow: auto; padding: 1rem; display: flex; flex-direction: column; gap: 1.2rem; }
  .empty { color: #a89c88; padding: 1rem; border: 1px dashed #3a3128; border-radius: 10px; }
  .main { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; padding: 0.7rem 1rem; border-bottom: 1px solid #2a241d; }
  h1 { margin: 0; font: 600 1.3rem 'Source Serif 4', Georgia, serif; }
  .floors { display: flex; gap: 0.35rem; flex-wrap: wrap; }
  .floors button, .layers button, .rolls button, .enc button, .foot button, .button { font: inherit; color: #c9bfae; background: none; border: 1px solid #3a3128; border-radius: 8px; min-height: 38px; padding: 0 0.7rem; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 0.3rem; }
  .floors button[aria-selected='true'] { color: #e8dfcf; border-color: #d4a650; background: #2a2218; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #d4a650; display: inline-block; }
  .layers { display: flex; gap: 0.35rem; flex-wrap: wrap; align-items: center; margin-left: auto; }
  .lab { font-size: 0.8rem; color: #a89c88; }
  .layers button { border-radius: 999px; font-size: 0.85rem; min-height: 34px; }
  .layers button[aria-pressed='true'] { background: #3a3024; color: #e8dfcf; border-color: #8a7350; }
  .banner { margin: 0.5rem 1rem 0; border: 1px solid #3a3128; border-radius: 8px; padding: 0.45rem 0.8rem; background: #1d1915; font-size: 0.9rem; }
  .banner.bad { border-color: #e0655a; background: #3a1d19; color: #fde6e1; font-weight: 600; }
  .stage { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .mapwrap { flex: 1; min-height: 0; padding: 0.5rem; display: flex; flex-direction: column; }
  .mapwrap :global(svg) { flex: 1; min-height: 0; }
  .mapwrap.zoomed { display: block; overflow: auto; }
  .mapwrap.zoomed :global(svg) { flex: none; }
  .zoom { position: absolute; left: 1rem; top: 0.9rem; z-index: 2; display: flex; align-items: center; gap: 0.3rem; background: rgba(20, 17, 15, 0.88); border: 1px solid #3a3128; border-radius: 10px; padding: 0.25rem; }
  .zoom button { font: inherit; font-size: 1.2rem; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 8px; width: 40px; height: 40px; cursor: pointer; }
  .zoom button:disabled { opacity: 0.4; cursor: default; }
  .zoom span { min-width: 3.2rem; text-align: center; font-size: 0.85rem; color: #c9bfae; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; align-items: center; margin: 0 1rem 0.8rem; padding: 0.5rem 0.8rem; border: 1px solid #3a3128; border-radius: 8px; font-size: 0.85rem; color: #c9bfae; width: fit-content; }
  .sw { display: inline-block; width: 14px; height: 14px; border-radius: 3px; vertical-align: -2px; margin-right: 0.35rem; border: 1.5px solid #4a3f33; }
  .sw.entered { background: #2c251c; border-color: #8a7350; }
  .sw.peeked { background: #221d17; border-color: #6b5b42; }
  .sw.unseen { background: #171412; }
  .hint { color: #a89c88; }
  .side { border-left: 1px solid #2a241d; display: flex; flex-direction: column; min-height: 0; }
  h2 { margin: 0 0 0.5rem; font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase; color: #a89c88; font-weight: 600; }
  h3 { margin: 0.6rem 0 0.2rem; font-size: 0.8rem; color: #c9bfae; }
  p { margin: 0; }
  .rolls { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.4rem; }
  .rolls button { justify-content: center; min-height: 44px; color: #e8dfcf; background: #2a241d; }
  .result { margin-top: 0.5rem; padding: 0.6rem 0.7rem; border: 1px solid #3a3128; border-radius: 8px; font-size: 0.88rem; display: flex; flex-direction: column; gap: 0.2rem; }
  .gold { color: #d4a650; }
  .dim { color: #a89c88; font-size: 0.82rem; }
  .enc { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; padding: 0.45rem 0; }
  .enc button { color: #d4a650; border-color: #8a7350; min-height: 40px; }
  .enc.done { opacity: 0.55; }
  .check-head { display: flex; justify-content: space-between; align-items: baseline; width: 100%; background: none; border: 0; padding: 0; color: #e8dfcf; cursor: pointer; font: inherit; }
  .check-head h2 { margin: 0; }
  .bar2 { height: 6px; background: #2a241d; border-radius: 999px; overflow: hidden; margin: 0.5rem 0; }
  .bar2 span { display: block; height: 100%; background: #d4a650; }
  .ck { display: flex; gap: 0.5rem; align-items: flex-start; font-size: 0.88rem; padding: 0.2rem 0; }
  .ck input { width: 18px; height: 18px; accent-color: #d4a650; margin-top: 2px; }
  .foot { margin-top: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .foot button, .foot .button { justify-content: center; min-height: 44px; background: #2a241d; color: #e8dfcf; }
  .foot button:disabled { opacity: 0.45; cursor: default; }
  a { color: #d4a650; }
  @media (max-width: 900px) {
    .binder { grid-template-columns: 1fr; height: auto; }
    .main { min-height: 70dvh; }
    .mapwrap { min-height: 55dvh; }
    .roomside { min-height: 70dvh; }
    .side { border-left: 0; border-top: 1px solid #2a241d; }
    .layers { margin-left: 0; }
  }
</style>
