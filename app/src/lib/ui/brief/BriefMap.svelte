<script>
  // The brief's map at a glance: every floor small, rooms outlined, the spine filled and threaded in
  // order from the first entrance, with E for an entrance, R for a rest and a star on the climax.
  let { brief } = $props();
  const CELL = 9;
  const SCALE = 1.25; // screen px per SVG unit at most
  const PAD = 1.5;

  const order = $derived(new Map((brief.spines[0]?.path ?? []).map((id, i) => [id, i + 1])));
  const entrances = $derived(new Set(brief.crawl.entrances));

  function cellsOf(r) {
    const out = [];
    r.shape?.rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') out.push([r.shape.x + i, r.shape.y + j]); }));
    return out;
  }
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
  const fill = (cells) => cells.map(([x, y]) => `M${x * CELL},${y * CELL}h${CELL}v${CELL}h${-CELL}z`).join('');

  const floors = $derived(brief.floors.map((f, n) => {
    const rooms = f.rooms.map((r) => {
      const cells = cellsOf(r);
      const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
      const cx = cells.length ? ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * CELL : 0;
      const cy = cells.length ? ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * CELL : 0;
      const tx = cells.length ? Math.min(...xs) * CELL + 5 : 0, ty = cells.length ? Math.min(...ys) * CELL + 6 : 0;
      return { r, cells, cx, cy, tx, ty, step: order.get(r.id) ?? null, rest: (r.features ?? []).some((x) => x.kind === 'rest') };
    });
    const at = new Map(rooms.map((m) => [m.r.id, m]));
    // The spine thread: consecutive steps that are both on this floor.
    const path = brief.spines[0]?.path ?? [];
    const thread = [];
    for (let i = 1; i < path.length; i++) {
      const a = at.get(path[i - 1]), b = at.get(path[i]);
      if (a && b) thread.push(`M${a.cx},${a.cy}L${b.cx},${b.cy}`);
    }
    const { x, y, w, h } = f.box;
    return { f, n: n + 1, rooms, thread: thread.join(''), view: `${(x - PAD) * CELL} ${(y - PAD) * CELL} ${(w + 2 * PAD) * CELL} ${(h + 2 * PAD) * CELL}`, w: (w + 2 * PAD) * CELL };
  }));
</script>

<div class="floors">
  {#each floors as fl (fl.f.id)}
    <figure>
      <figcaption>Floor {fl.n} · {fl.f.name}</figcaption>
      <svg viewBox={fl.view} style="max-width: {fl.w * SCALE}px; --w: {fl.w}" role="img" aria-label="Floor {fl.n}, {fl.f.name}: {fl.rooms.length} rooms">
        {#each fl.rooms as m (m.r.id)}
          <path d={fill(m.cells)} class="floor" class:spine={m.step} />
          <path d={outline(m.cells)} class="wall" />
        {/each}
        <path d={fl.thread} class="thread" />
        {#each fl.rooms as m (m.r.id)}
          {#if m.r.id === brief.crawl.goal}
            <text x={m.cx} y={m.cy} class="mark goal">★</text>
          {:else if m.step}
            <circle cx={m.cx} cy={m.cy} r="6.5" class="dot" /><text x={m.cx} y={m.cy} class="mark n">{m.step}</text>
          {/if}
          {#if entrances.has(m.r.id)}<text x={m.tx} y={m.ty} class="mark tag">E</text>{/if}
          {#if m.rest}<text x={m.cx} y={m.cy + (m.step ? 13 : 0)} class="mark tag">R</text>{/if}
        {/each}
      </svg>
    </figure>
  {/each}
</div>

<style>
  .floors { display: flex; flex-direction: column; gap: 0.35rem; }
  figure { margin: 0; }
  figcaption { font: 600 0.72rem Inter, system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.06em; color: #6b5f50; }
  svg { display: block; width: 100%; height: auto; }
  /* Print: every floor at one scale, small. */
  @media print { svg { width: calc(var(--w) * 0.78px); max-width: 100%; } }
  .floor { fill: #ece5d8; }
  .floor.spine { fill: #e3cfa2; }
  .wall { stroke: #3d342b; stroke-width: 1.2; fill: none; stroke-linecap: square; }
  .thread { stroke: #9a6b12; stroke-width: 2; fill: none; stroke-dasharray: 4 3; }
  .dot { fill: #fbf8f2; stroke: #9a6b12; stroke-width: 1.2; }
  .mark { text-anchor: middle; dominant-baseline: central; font: 700 8px Inter, system-ui, sans-serif; fill: #1d1915; }
  .mark.goal { font-size: 15px; fill: #8a2c1c; }
  .mark.tag { font-size: 8px; fill: #6b5f50; }
</style>
