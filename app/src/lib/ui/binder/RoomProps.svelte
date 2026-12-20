<script>
  // What is in a room, drawn in its cells: furniture, debris, water, holes. `room` has shape and
  // props (cells relative to the shape's top-left); `cell` is the map's cell size in SVG units.
  let { room, cell, labels = true } = $props();
  const AREA = new Set(['water', 'rubble', 'pit', 'circle', 'turntable', 'niches']);
  const ROUND = new Set(['pillar', 'barrel', 'brazier', 'bucket', 'stone', 'hole']);
  const items = $derived((room.props ?? []).map((p, i) => {
    const w = p.w ?? 1, h = p.h ?? 1;
    const x = (room.shape.x + p.at[0]) * cell, y = (room.shape.y + p.at[1]) * cell;
    const big = w * h >= 4 && w >= 2;
    const last = p.at[1] + h >= room.shape.rows.length;
    // Labels sit inside a big prop, else below it, else (on the room's bottom row) above it.
    const ly = big ? y + (h * cell) / 2 + 3 : last ? y - 3 : y + h * cell + 8;
    return { ...p, i, x, y, W: w * cell, H: h * cell, cx: x + (w * cell) / 2, cy: y + (h * cell) / 2, w, h, ly };
  }));
  const short = (t) => (t && t.length > 26 ? `${t.slice(0, 25)}…` : t);
</script>

<g class="props" pointer-events="none">
  {#each items as p (p.i)}
    <g class="p p-{p.kind}">
      <title>{p.label ?? p.kind}</title>
      {#if p.kind === 'water'}
        <rect x={p.x + 1} y={p.y + 1} width={p.W - 2} height={p.H - 2} rx="3" class="fill" />
        {#each Array.from({ length: p.h * 2 }, (_, j) => j) as j (j)}
          <path d="M{p.x + 6},{p.y + cell * 0.25 + j * cell * 0.5} q{cell * 0.25},-4 {cell * 0.5},0 t{cell * 0.5},0" class="wave" style="stroke-dasharray: {cell * 0.6} {cell * 0.9}" />
        {/each}
      {:else if p.kind === 'rubble'}
        {#each Array.from({ length: p.w * p.h * 4 }, (_, j) => j) as j (j)}
          {@const sx = p.x + (j % (p.w * 2)) * (cell / 2) + 3 + ((j * 7) % 5)}
          {@const sy = p.y + Math.floor(j / (p.w * 2)) * (cell / 2) + 3 + ((j * 3) % 4)}
          <polygon points="{sx},{sy + 6} {sx + 5},{sy} {sx + 9},{sy + 7}" class="stone" />
        {/each}
      {:else if p.kind === 'pit'}
        <rect x={p.x + 3} y={p.y + 3} width={p.W - 6} height={p.H - 6} rx="6" class="fill" />
      {:else if p.kind === 'circle' || p.kind === 'turntable'}
        <ellipse cx={p.cx} cy={p.cy} rx={p.W / 2 - 3} ry={p.H / 2 - 3} class="fill" />
        {#if p.kind === 'turntable'}<ellipse cx={p.cx} cy={p.cy} rx={p.W / 2 - 10} ry={p.H / 2 - 10} class="inner" /><line x1={p.x + 6} y1={p.cy} x2={p.x + p.W - 6} y2={p.cy} class="inner" />{/if}
      {:else if p.kind === 'niches'}
        {#each Array.from({ length: Math.max(p.w, p.h) }, (_, j) => j) as j (j)}
          <rect x={p.w >= p.h ? p.x + j * cell + 5 : p.x + 5} y={p.w >= p.h ? p.y + 5 : p.y + j * cell + 5} width={cell - 10} height={cell - 10} rx="7" class="fill" />
        {/each}
      {:else if p.kind === 'hole'}
        <circle cx={p.cx} cy={p.cy} r={Math.min(p.W, p.H) / 2 - 6} class="fill" /><circle cx={p.cx} cy={p.cy} r={Math.min(p.W, p.H) / 2 - 11} class="inner" />
      {:else if p.kind === 'stairs' || p.kind === 'ladder' || p.kind === 'grate'}
        <rect x={p.x + 3} y={p.y + 3} width={p.W - 6} height={p.H - 6} rx="2" class="fill" />
        {#each Array.from({ length: Math.max(2, Math.round((p.kind === 'grate' ? p.H : p.W) / 7)) }, (_, j) => j) as j (j)}
          {#if p.kind === 'grate'}<line x1={p.x + 6} y1={p.y + 6 + j * 7} x2={p.x + p.W - 6} y2={p.y + 6 + j * 7} class="inner" />
          {:else}<line x1={p.x + 6 + j * 7} y1={p.y + 5} x2={p.x + 6 + j * 7} y2={p.y + p.H - 5} class="inner" />{/if}
        {/each}
      {:else if p.kind === 'stone'}
        <ellipse cx={p.cx} cy={p.cy} rx={p.W / 2 - 8} ry={p.H / 2 - 4} class="fill" /><line x1={p.cx - 5} y1={p.cy - 6} x2={p.cx + 5} y2={p.cy + 6} class="inner" />
      {:else if ROUND.has(p.kind)}
        <circle cx={p.cx} cy={p.cy} r={p.kind === 'bucket' ? 6 : p.kind === 'pillar' ? 9 : 8} class="fill" />
        {#if p.kind === 'brazier'}<circle cx={p.cx} cy={p.cy} r="3.5" class="ember" />{/if}
      {:else if p.kind === 'chain'}
        {#each [0, 1, 2] as j (j)}<ellipse cx={p.x + 8 + j * 6} cy={p.cy} rx="4" ry="2.6" class="inner" />{/each}
      {:else if p.kind === 'bones'}
        <path d="M{p.x + 7},{p.y + 9} l14,10 M{p.x + 21},{p.y + 9} l-14,10" class="bone" />
      {:else if p.kind === 'carving'}
        <rect x={p.x + 3} y={p.y + 3} width={p.W - 6} height={p.H - 6} rx="2" class="carve" />
      {:else if p.kind === 'shackles'}
        <rect x={p.x + p.W - 7} y={p.y + 3} width="4" height={p.H - 6} class="fill" />
        {#each Array.from({ length: p.h }, (_, j) => j) as j (j)}<circle cx={p.x + p.W - 12} cy={p.y + j * cell + cell / 2} r="3.5" class="inner" />{/each}
      {:else}
        <!-- crate, sack, table, shelf, rack, bed, altar, grave, cart, lectern: a block in its cells -->
        <rect x={p.x + 4} y={p.y + 4} width={p.W - 8} height={p.H - 8} rx={p.kind === 'sack' || p.kind === 'bed' ? 6 : 2} class="fill" />
        {#if p.kind === 'crate' || p.kind === 'cart'}<path d="M{p.x + 4},{p.y + 4} L{p.x + p.W - 4},{p.y + p.H - 4} M{p.x + p.W - 4},{p.y + 4} L{p.x + 4},{p.y + p.H - 4}" class="inner" />{/if}
        {#if p.kind === 'shelf' || p.kind === 'rack'}{#each Array.from({ length: Math.max(p.w, p.h) - 1 }, (_, j) => j) as j (j)}{#if p.h >= p.w}<line x1={p.x + 4} y1={p.y + (j + 1) * cell} x2={p.x + p.W - 4} y2={p.y + (j + 1) * cell} class="inner" />{:else}<line x1={p.x + (j + 1) * cell} y1={p.y + 4} x2={p.x + (j + 1) * cell} y2={p.y + p.H - 4} class="inner" />{/if}{/each}{/if}
      {/if}
      {#if labels && p.label}<text x={p.cx} y={p.ly} text-anchor="middle" class="lab">{short(p.label)}</text>{/if}
    </g>
  {/each}
</g>

<style>
  .fill { fill: #3a3127; stroke: #7a6a52; stroke-width: 1.2; }
  .inner { fill: none; stroke: #8f7d60; stroke-width: 1; }
  .ember { fill: #e0874a; }
  .stone { fill: #4a4034; stroke: #7a6a52; stroke-width: 0.8; }
  .bone { stroke: #cfc4b0; stroke-width: 2.4; stroke-linecap: round; }
  .carve { fill: none; stroke: #b394e0; stroke-width: 1.2; stroke-dasharray: 3 2; }
  .p-water .fill { fill: #16263a; stroke: #2f5272; }
  .p-water .wave { fill: none; stroke: #4f7fa8; stroke-width: 1.2; }
  .p-pit .fill { fill: #0c0a09; stroke: #5a4c3c; }
  .p-hole .fill { fill: #0c0a09; stroke: #6a5a46; }
  .p-hole .inner { stroke: #2a231c; }
  .p-circle .fill { fill: #3a1816; stroke: #a8473b; stroke-dasharray: 4 3; }
  .p-turntable .fill { fill: #2e2a26; stroke: #8f8475; }
  .p-stone .fill { fill: #4c4a52; stroke: #b394e0; stroke-width: 1.6; }
  .p-stone .inner { stroke: #d8c7f5; }
  .p-grave .fill { fill: #0f0c0a; stroke: #6a5a46; }
  .p-altar .fill { fill: #4a4034; stroke: #d4a650; }
  .p-brazier .fill { fill: #2a1c14; stroke: #e0874a; }
  .p-pillar .fill { fill: #4a4034; stroke: #8f7d60; }
  .p-stairs .fill, .p-ladder .fill { fill: #1f2a33; stroke: #7fb0e0; }
  .p-stairs .inner, .p-ladder .inner { stroke: #7fb0e0; }
  .p-grate .fill { fill: #1f2a33; stroke: #9aa8b4; }
  .p-shackles .fill { fill: #5a5a5a; stroke: none; }
  .p-shackles .inner { stroke: #b8b8b8; }
  .p-chain .inner { stroke: #a8a8a8; stroke-width: 1.4; }
  .p-sack .fill { fill: #5a5548; stroke: #9a9280; }
  .p-bed .fill { fill: #4a3a2e; stroke: #8f7d60; }
  .lab { font: italic 500 8.5px Inter, system-ui, sans-serif; fill: #b8ad9a; paint-order: stroke; stroke: #14110f; stroke-width: 2.5px; }
</style>
