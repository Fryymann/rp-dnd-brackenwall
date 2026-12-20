<script>
  // One floor of a crawl as an SVG on its grid (one cell = 5 ft). Rooms show their fog, the party
  // marker can be dragged into a room, the rooms one step away carry a peek line, and the optional
  // mat window shows where each room goes on the 25 × 25 battle mat.
  import { MAT, matPlacements, isOpenWay } from '#lib/binder.js';
  import RoomProps from './RoomProps.svelte';

  let { floor, bundle, st, layers, selected = null, onselect, onparty, mat = null, onmat, minCells = { w: 30, h: 18 }, zoom = 1, litDoor = null, ondoor = null, ontrap = null, focusTrap = null } = $props();
  const CELL = 28;
  const PAD = 3;
  // The view: the floor plus a margin, at least 30 × 18 cells so a small floor is not drawn huge,
  // and wide enough to hold the mat window when it is shown.
  const view = $derived.by(() => {
    let x0 = floor.box.x - PAD, y0 = floor.box.y - PAD, x1 = floor.box.x + floor.box.w + PAD, y1 = floor.box.y + floor.box.h + PAD;
    if (mat) { x0 = Math.min(x0, mat.x - 1); y0 = Math.min(y0, mat.y - 1); x1 = Math.max(x1, mat.x + MAT.size + 1); y1 = Math.max(y1, mat.y + MAT.size + 1); }
    const grow = (a, b, min) => { const d = Math.max(0, min - (b - a)); return [a - d / 2, b + d / 2]; };
    [x0, x1] = grow(x0, x1, minCells.w);
    [y0, y1] = grow(y0, y1, minCells.h);
    return { x: x0 * CELL, y: y0 * CELL, w: (x1 - x0) * CELL, h: (y1 - y0) * CELL };
  });
  function cellsOf(r) {
    const out = [];
    if (!r.shape) return out;
    r.shape.rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') out.push([r.shape.x + i, r.shape.y + j]); }));
    return out;
  }
  // Outline: every cell edge with no floor cell of the same room beyond it.
  function outline(cells) {
    const set = new Set(cells.map(([x, y]) => `${x},${y}`));
    let d = '';
    for (const [x, y] of cells) {
      const X = x * CELL, Y = y * CELL;
      if (!set.has(`${x},${y - 1}`)) d += `M${X},${Y}h${CELL}`;
      if (!set.has(`${x},${y + 1}`)) d += `M${X},${Y + CELL}h${CELL}`;
      if (!set.has(`${x - 1},${y}`)) d += `M${X},${Y}v${CELL}`;
      if (!set.has(`${x + 1},${y}`)) d += `M${X + CELL},${Y}v${CELL}`;
    }
    return d;
  }
  const rooms = $derived(floor.rooms.map((r) => {
    const cells = cellsOf(r);
    const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs) + 1, y1 = Math.max(...ys) + 1;
    return { r, cells, path: outline(cells), x0, y0, x1, y1, cx: ((x0 + x1) / 2) * CELL, cy: ((y0 + y1) / 2) * CELL };
  }));

  const partyRoom = $derived(st.party?.place);
  const hereOnFloor = $derived(rooms.find((m) => m.r.id === partyRoom));
  // One step from the party: every room the party's room has an open (or found) exit to.
  const ahead = $derived.by(() => {
    const here = rooms.find((m) => m.r.id === partyRoom)?.r;
    const map = new Map();
    for (const x of here?.exits ?? []) {
      if (x.kind === 'secret' && !st.ticks[x.id]?.found) continue;
      const to = rooms.find((m) => m.r.id === x.to);
      if (!to) continue;
      const enc = to.r.encounter && !st.ticks[to.r.encounter]?.done ? bundle.encounters.find((e) => e.id === to.r.encounter) : null;
      const scout = x.scout ? Object.entries(x.scout).map(([k, v]) => `${k}: ${v}`)[0] : '';
      const lock = x.lock && x.lock.kind !== 'none' ? `${x.lock.kind}${x.lock.dc ? `, DC ${x.lock.dc}` : ''}` : '';
      const line = (st.fog[x.to] ? '' : enc?.doing) || scout || lock || '';
      if (line) map.set(x.to, line);
    }
    return map;
  });

  const fogOf = (id) => st.fog[id] ?? 'unseen';
  const hasUnfoundSecret = (r) => (r.exits ?? []).some((x) => x.kind === 'secret' && !st.ticks[x.id]?.found) || (r.features ?? []).some((f) => f.kind === 'secret' && !(f.id && st.ticks[f.id]?.found));

  // Doors: drawn once per door ID, in the wall cell both rooms list.
  const doors = $derived.by(() => {
    const seen = new Map();
    for (const m of rooms) for (const x of m.r.exits ?? []) if (x.at && !seen.has(x.id ?? `${m.r.id}-${x.to}`)) seen.set(x.id ?? `${m.r.id}-${x.to}`, { ...x, from: m.r.id });
    return [...seen.values()].filter((d) => d.kind !== 'secret' || layers.secrets || st.ticks[d.id]?.found)
      .map((d) => ({ ...d, key: d.id ?? `${d.from}-${d.to}`, open: isOpenWay(d) }));
  });
  // Traps and hazards with a cell: a dashed red zone, clickable to find it in the room panel.
  const traps = $derived(rooms.flatMap((m) => (m.r.features ?? []).map((f, i) => ({ f, i, m }))
    .filter(({ f }) => f.at && (f.kind === 'trap' || f.kind === 'hazard'))
    .map(({ f, i, m }) => ({ key: f.id ?? `${m.r.id}-${i}`, room: m.r.id, name: f.name, kind: f.kind,
      x: (m.r.shape.x + f.at[0]) * CELL, y: (m.r.shape.y + f.at[1]) * CELL, w: (f.w ?? 1) * CELL, h: (f.h ?? 1) * CELL,
      sprung: Boolean(st.ticks[f.id ?? m.r.id]?.sprung) }))));
  function doorKey(e, d) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ondoor?.(d); } }
  function trapKey(e, t) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ontrap?.(t); } }
  // Ways off this floor (stairs, shafts, a secret well): a labelled pill in the room saying up or
  // down and to where. Secret ones show with the Secrets layer or once found.
  const levelOf = $derived(Object.fromEntries(bundle.floors.flatMap((f, i) => f.rooms.map((r) => [r.id, f.level ?? i + 1]))));
  const floorLevel = $derived(floor.level ?? bundle.floors.findIndex((f) => f.id === floor.id) + 1);
  function offFloor(r) {
    return (r.exits ?? []).filter((x) => !x.at && levelOf[x.to] !== undefined && levelOf[x.to] !== floorLevel)
      .filter((x) => x.kind !== 'secret' || layers.secrets || st.ticks[x.id]?.found)
      .map((x) => {
        const up = levelOf[x.to] < floorLevel;
        const what = x.kind === 'shaft' ? (x.oneWay ? 'Chute' : 'Shaft') : x.kind === 'secret' ? 'Secret way' : 'Stairs';
        const lock = x.lock && x.lock.kind !== 'none' ? ` (${x.lock.kind})` : '';
        const to = bundle.names[x.to] ?? x.to;
        return { id: x.id ?? x.to, secret: x.kind === 'secret', up, text: `${up ? '▲' : '▼'} ${what} ${up ? 'up' : 'down'} to ${to}${x.oneWay ? ', one way' : ''}${lock}`, short: `${up ? '▲' : '▼'} ${to}${lock}` };
      });
  }
  const isEntrance = (r) => (bundle.crawl.entrances ?? []).includes(r.id);
  const isGoal = (r) => bundle.crawl.goal === r.id;
  // A pill of text that fits the room: cut with an ellipsis, full text on hover.
  // The long label if it fits the room, else the short one, which may run past a small room's wall.
  const fit = (text, width, short = text) => (text.length * 5.7 + 16 <= width ? text : short);

  // Dragging: the party marker into a room, or the mat window around the floor.
  let svg = $state(null);
  let drag = $state(null); // { kind: 'party' | 'mat', x, y, dx, dy }
  function toGrid(e) {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: p.x / CELL, y: p.y / CELL };
  }
  function down(kind, e) {
    e.preventDefault();
    e.stopPropagation();
    const g = toGrid(e);
    drag = { kind, x: g.x, y: g.y, dx: kind === 'mat' ? g.x - mat.x : 0, dy: kind === 'mat' ? g.y - mat.y : 0 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function move(e) {
    if (!drag) return;
    const g = toGrid(e);
    drag = { ...drag, x: g.x, y: g.y };
    if (drag.kind === 'mat') onmat?.({ x: Math.round(g.x - drag.dx), y: Math.round(g.y - drag.dy) });
  }
  function up(e) {
    if (!drag) return;
    if (drag.kind === 'party') {
      const g = toGrid(e);
      const cx = Math.floor(g.x), cy = Math.floor(g.y);
      const target = rooms.find((m) => m.cells.some(([x, y]) => x === cx && y === cy));
      if (target && target.r.id !== partyRoom) onparty?.(target.r.id);
    }
    drag = null;
  }
  const placements = $derived(mat ? matPlacements(rooms, mat) : []);
  function key(e, id) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onselect?.(id); } }
</script>

<svg bind:this={svg} viewBox="{view.x} {view.y} {view.w} {view.h}" class="map" style={zoom > 1 ? `width: ${zoom * 100}%; height: ${zoom * 100}%` : undefined} role="group" aria-label="Map of {floor.name}"
  onpointermove={move} onpointerup={up} onpointercancel={() => (drag = null)}>
  <defs>
    <!-- Grid lines: dark rooms get light lines so the squares can still be counted (Ian, Dec 20). -->
    <pattern id="grid" width={CELL} height={CELL} patternUnits="userSpaceOnUse"><path d="M{CELL},0V{CELL}H0" fill="none" stroke="#6b5b42" stroke-width="0.8" opacity="0.7" /></pattern>
    <pattern id="gridlit" width={CELL} height={CELL} patternUnits="userSpaceOnUse"><path d="M{CELL},0V{CELL}H0" fill="none" stroke="#e8dfcf" stroke-width="0.8" opacity="0.42" /></pattern>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" /></filter>
  </defs>

  {#each rooms as m (m.r.id)}
    {@const fog = fogOf(m.r.id)}
    <g class="room {fog}" class:entry={isEntrance(m.r)} class:goalroom={isGoal(m.r)} class:here={m.r.id === partyRoom} class:sel={m.r.id === selected} class:spine={m.r.spine}
      role="button" tabindex="0" aria-label="{m.r.name}, {fog}{m.r.id === partyRoom ? ', party here' : ''}"
      onclick={() => onselect?.(m.r.id)} onkeydown={(e) => key(e, m.r.id)}>
      {#if layers.secrets && hasUnfoundSecret(m.r)}
        <rect x={m.x0 * CELL} y={m.y0 * CELL} width={(m.x1 - m.x0) * CELL} height={(m.y1 - m.y0) * CELL} class="glow" filter="url(#glow)" />
      {/if}
      {#each m.cells as [x, y] (`${x},${y}`)}<rect x={x * CELL} y={y * CELL} width={CELL} height={CELL} class="cell" />{/each}
      {#each m.cells as [x, y] (`g${x},${y}`)}<rect x={x * CELL} y={y * CELL} width={CELL} height={CELL} fill={fog === 'unseen' ? 'url(#grid)' : 'url(#gridlit)'} pointer-events="none" />{/each}
      {#if layers.details !== false && m.r.props?.length}<RoomProps room={m.r} cell={CELL} />{/if}
      <path d={m.path} class="wall" />
      <text x={m.x0 * CELL + 7} y={m.y0 * CELL + 16} class="name">{m.r.name}</text>
      {#if isEntrance(m.r) || isGoal(m.r)}
        {@const w = (m.x1 - m.x0) * CELL - 12}
        {@const label = isEntrance(m.r) ? `➜ WAY IN${m.r.wayIn ? `: ${m.r.wayIn}` : ''}` : '★ GOAL: the captives'}
        {@const t = fit(label, w, isEntrance(m.r) ? '➜ WAY IN' : '★ GOAL')}
        <g class="pill {isEntrance(m.r) ? 'in' : 'goal'}" pointer-events="none">
          <rect x={m.x0 * CELL + 6} y={m.y0 * CELL + (ahead.has(m.r.id) ? 46 : 24)} width={t.length * 5.7 + 16} height="18" rx="4" /><title>{label}</title>
          <text x={m.x0 * CELL + 13} y={m.y0 * CELL + (ahead.has(m.r.id) ? 59 : 37)}>{t}</text>
        </g>
      {/if}
      {#if ahead.has(m.r.id)}
        {@const room = Math.floor(((m.x1 - m.x0) * CELL - 26) / 5.6)}
        {@const t = ahead.get(m.r.id).length > room ? `${ahead.get(m.r.id).slice(0, Math.max(4, room - 1))}…` : ahead.get(m.r.id)}
        <g class="peek" pointer-events="none">
          <rect x={m.x0 * CELL + 6} y={m.y0 * CELL + 24} width={Math.min((m.x1 - m.x0) * CELL - 12, t.length * 5.6 + 14)} height="18" rx="9" /><title>{ahead.get(m.r.id)}</title>
          <text x={m.x0 * CELL + 13} y={m.y0 * CELL + 37}>{t}</text>
        </g>
      {/if}
      <g class="marks" pointer-events="none">
        {#each [layers.people && (m.r.encounter && !st.ticks[m.r.encounter]?.done ? '⚔' : m.r.people?.length ? '☺' : ''), layers.traps && (m.r.features ?? []).some((f) => f.kind === 'trap' || f.kind === 'hazard') && !st.ticks[m.r.id]?.sprung ? '⚠' : '', layers.loot && m.r.loot?.length && !st.ticks[m.r.id]?.looted ? '◆' : ''].filter(Boolean) as mark, i (i)}
          <text x={m.x1 * CELL - 10 - i * 16} y={m.y1 * CELL - 8} class="mark mark-{mark === '⚠' ? 'trap' : mark === '◆' ? 'loot' : 'who'}" text-anchor="end">{mark}</text>
        {/each}
        {#each offFloor(m.r) as x, i (x.id)}
          {@const w = (m.x1 - m.x0) * CELL - 44}
          {@const t = fit(x.text, w, x.short)}
          <g class="pill way" class:secret={x.secret}>
            <rect x={m.x0 * CELL + 6} y={m.y1 * CELL - 24 - i * 21} width={t.length * 5.7 + 16} height="18" rx="4" /><title>{x.text}</title>
            <text x={m.x0 * CELL + 13} y={m.y1 * CELL - 11 - i * 21}>{t}</text>
          </g>
        {/each}
      </g>
    </g>
  {/each}

  {#each traps as t (t.key)}
    <g class="trapzone" class:sprung={t.sprung} class:focused={focusTrap === t.key} role="button" tabindex="0" aria-label="{t.kind === 'trap' ? 'Trap' : 'Hazard'}: {t.name}. Show it in the room panel"
      onclick={() => ontrap?.(t)} onkeydown={(e) => trapKey(e, t)}>
      <rect x={t.x + 2} y={t.y + 2} width={t.w - 4} height={t.h - 4} rx="2" />
      <title>{t.name}</title>
    </g>
  {/each}

  {#each doors as d (d.key)}
    {#if d.open}
      <!-- An open way with nothing to open or shut: drawn as a gap in the wall, not a door. -->
      <rect x={d.at[0] * CELL} y={d.at[1] * CELL} width={CELL} height={CELL} class="gap" pointer-events="none"><title>Open passage</title></rect>
    {:else}
      <g class="doorhit" class:lit={litDoor === d.key} role="button" tabindex="0"
        aria-label="{d.kind === 'secret' ? 'Secret door' : d.kind === 'door' ? 'Door' : d.kind}{d.lock && d.lock.kind !== 'none' ? `, ${d.lock.kind}` : ''} between {bundle.names[d.from] ?? d.from} and {bundle.names[d.to] ?? d.to}. Show it in the room panel"
        onclick={() => ondoor?.(d)} onkeydown={(e) => doorKey(e, d)}>
        <rect x={d.at[0] * CELL} y={d.at[1] * CELL} width={CELL} height={CELL} class="hit" />
        <rect x={d.at[0] * CELL + CELL * 0.22} y={d.at[1] * CELL + CELL * 0.22} width={CELL * 0.56} height={CELL * 0.56} rx="3"
          class="door {d.kind}" class:locked={d.lock && d.lock.kind !== 'none'} />
        <title>{d.kind}{d.lock && d.lock.kind !== 'none' ? `, ${d.lock.kind}` : ''}: {bundle.names[d.from] ?? d.from} to {bundle.names[d.to] ?? d.to}</title>
      </g>
    {/if}
  {/each}

  {#if hereOnFloor}
    {@const px = drag?.kind === 'party' ? drag.x * CELL : hereOnFloor.cx}
    {@const py = drag?.kind === 'party' ? drag.y * CELL : hereOnFloor.cy}
    <g class="party" role="button" tabindex="-1" aria-label="The party: drag into a room" onpointerdown={(e) => down('party', e)} style="cursor: grab">
      <circle cx={px} cy={py} r="20" class="ring" />
      <circle cx={px} cy={py} r="9" class="dot" />
    </g>
  {/if}

  {#if mat}
    <g class="mat">
      <rect x={mat.x * CELL} y={mat.y * CELL} width={MAT.size * CELL} height={MAT.size * CELL} class="frame" onpointerdown={(e) => down('mat', e)} role="button" tabindex="-1" aria-label="Mat window: drag to move" />
      <rect x={(mat.x + MAT.margin) * CELL} y={(mat.y + MAT.margin) * CELL} width={(MAT.size - 2 * MAT.margin) * CELL} height={(MAT.size - 2 * MAT.margin) * CELL} class="inner" pointer-events="none" />
      {#each Array.from({ length: MAT.size }, (_, i) => i) as i (i)}
        {#if i % 5 === 4 || i === 0}
          <text x={(mat.x + i + 0.5) * CELL} y={mat.y * CELL - 6} class="ruler" text-anchor="middle">{i + 1}</text>
          <text x={mat.x * CELL - 6} y={(mat.y + i + 0.7) * CELL} class="ruler" text-anchor="end">{i + 1}</text>
        {/if}
      {/each}
    </g>
  {/if}
</svg>
<ul class="key" aria-label="Map key">
  <li><i class="k in"></i>Way in from outside</li>
  <li><i class="k way"></i>▲▼ Stairs or shaft to another floor</li>
  <li><i class="k door"></i>Door: click it</li>
  <li><i class="k gap"></i>Open passage</li>
  <li><i class="k trap"></i>Trap or hazard: click it</li>
  <li><i class="k locked"></i>Locked or barred</li>
  <li><i class="k secret"></i>Secret (Secrets layer)</li>
  {#if bundle.crawl.goal && bundle.floors.some((f) => f.id === floor.id && f.rooms.some((r) => r.id === bundle.crawl.goal))}<li><i class="k goal"></i>Goal</li>{/if}
</ul>
{#if mat}
  <div class="matkey" role="status">
    <b>Mat window</b> · 25 × 25, keep the outer 2 clear.
    {#each placements as p (p.id)}<span>{p.name}: column {p.col}, row {p.row}{p.cut ? ' (runs off the mat)' : ''}</span>{:else}<span>No room inside the window: drag it over the floor.</span>{/each}
  </div>
{/if}

<style>
  .map { width: 100%; height: 100%; display: block; touch-action: none; user-select: none; }
  .room { cursor: pointer; outline: none; }
  .cell { fill: #171412; }
  .room.peeked .cell { fill: #221d17; }
  .room.entered .cell { fill: #2c251c; }
  .wall { fill: none; stroke: #4a3f33; stroke-width: 2; stroke-linecap: square; }
  .room.peeked .wall { stroke: #6b5b42; }
  .room.entered .wall { stroke: #8a7350; }
  .room.here .wall { stroke: #d4a650; stroke-width: 3; }
  .room.sel .wall { stroke: #e8dfcf; stroke-width: 3; }
  .room:focus-visible .wall { stroke: #d4a650; stroke-dasharray: 6 4; }
  .name { font: 600 12px Inter, system-ui, sans-serif; fill: #8f8475; pointer-events: none; }
  .room.entered .name, .room.here .name, .room.sel .name { fill: #e8dfcf; }
  .room.peeked .name { fill: #c9bfae; }
  .glow { fill: #d4a650; opacity: 0.18; }
  .peek rect { fill: #14110f; stroke: #d4a650; stroke-width: 1; }
  .peek text { font: 500 10px Inter, system-ui, sans-serif; fill: #d4a650; }
  .mark { font: 14px system-ui, sans-serif; }
  .mark-who { fill: #e8dfcf; }
  .mark-trap { fill: #e0655a; }
  .mark-loot { fill: #d4a650; }
  .pill rect { stroke-width: 1.2; }
  .pill text { font: 700 10px Inter, system-ui, sans-serif; }
  .pill.way rect { fill: #16222e; stroke: #7fb0e0; }
  .pill.way text { fill: #cfe4f7; }
  .pill.way.secret rect { fill: #2a2218; stroke: #d4a650; stroke-dasharray: 3 2; }
  .pill.way.secret text { fill: #f0d79c; }
  .pill.in rect { fill: #15281c; stroke: #6fcf8f; }
  .pill.in text { fill: #c8f0d4; }
  .pill.goal rect { fill: #2e1614; stroke: #e0655a; }
  .pill.goal text { fill: #fbd5cf; }
  .room.entry .wall { stroke: #6fcf8f; stroke-width: 3; }
  .room.goalroom .wall { stroke: #e0655a; stroke-width: 3; }
  .key { list-style: none; margin: 0; padding: 0.45rem 0.8rem; display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; font-size: 0.82rem; color: #c9bfae; border-top: 1px solid #2a241d; }
  .key li { display: inline-flex; align-items: center; gap: 0.35rem; }
  .k { display: inline-block; width: 0.85rem; height: 0.85rem; border-radius: 3px; box-sizing: border-box; }
  .k.in { background: #15281c; border: 2px solid #6fcf8f; }
  .k.way { background: #16222e; border: 2px solid #7fb0e0; }
  .k.door { background: #14110f; border: 2px solid #8a7350; }
  .k.locked { background: #3a1d19; border: 2px solid #e0655a; }
  .k.secret { background: #2a2218; border: 2px dashed #d4a650; }
  .k.goal { background: #2e1614; border: 2px solid #e0655a; }
  .k.gap { background: #2c251c; border: 1px solid #4a3f33; }
  .k.trap { background: rgba(224, 112, 90, 0.12); border: 2px dashed #e0705a; }
  .door { fill: #14110f; stroke: #8a7350; stroke-width: 1.5; }
  .gap { fill: #2c251c; }
  .doorhit { cursor: pointer; outline: none; }
  .doorhit .hit { fill: transparent; }
  .doorhit:hover .door, .doorhit:focus-visible .door { stroke: #f0c878; stroke-width: 2.5; }
  .doorhit.lit .door { fill: #ffd27a; stroke: #ffd27a; stroke-width: 3; }
  .doorhit.lit .hit { fill: rgba(255, 210, 122, 0.25); stroke: #ffd27a; stroke-width: 2; }
  .trapzone { cursor: pointer; outline: none; }
  .trapzone rect { fill: rgba(224, 112, 90, 0.12); stroke: #e0705a; stroke-width: 2; stroke-dasharray: 5 3; }
  .trapzone:hover rect, .trapzone:focus-visible rect, .trapzone.focused rect { fill: rgba(224, 112, 90, 0.35); stroke-width: 3; }
  .trapzone.sprung rect { fill: none; opacity: 0.45; }
  .door.locked { fill: #3a1d19; stroke: #e0655a; }
  .door.secret { fill: #2a2218; stroke: #d4a650; stroke-dasharray: 2 2; }
  .party .ring { fill: none; stroke: #d4a650; stroke-width: 2; stroke-dasharray: 4 4; }
  .party .dot { fill: #d4a650; stroke: #14110f; stroke-width: 3; }
  .mat .frame { fill: rgba(181, 208, 234, 0.04); stroke: #b5d0ea; stroke-width: 2; cursor: move; }
  .mat .inner { fill: none; stroke: #b5d0ea; stroke-width: 1; stroke-dasharray: 5 5; opacity: 0.7; }
  .ruler { font: 600 10px Inter, system-ui, sans-serif; fill: #b5d0ea; }
  .matkey { display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; font-size: 0.85rem; color: #b5d0ea; padding: 0.5rem 0.8rem; border-top: 1px solid #2a241d; }
</style>
