<script>
  // One district as an SVG in atlas pixels: land, streets, building footprints and the party. The
  // caller decides what each viewer sees: `marks` colours and names buildings (atlas ID -> { cls,
  // label }), `streetNames` names streets (atlas street ID -> name). With `onpick`, buildings and
  // streets can be tapped (the DM map); without it the map is for looking at (players).
  let { geo, marks = {}, streetNames = {}, party = null, selected = null, onpick = null, labels = true, big = false } = $props();

  const pts = (p) => p.map(([x, y]) => `${x},${y}`).join(' ');
  const pick = (kind, id) => (e) => { e.stopPropagation(); onpick?.(kind, id); };
  const key = (kind, id) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onpick?.(kind, id); } };
  // Building names placed greedily so they do not sit on each other: above the footprint, then
  // below, right, left; a name with no free spot is left off (its card still has it). The
  // selected one goes first so it always shows.
  const named = $derived.by(() => {
    const fs = big ? 5.8 : 4.6;
    const boxes = [];
    for (const s of geo.streets) {
      if (!streetNames[s.id] || !s.label) continue;
      const w = streetNames[s.id].length * 6.2 * 0.5;
      if (Math.abs(s.label.angle) <= 25) boxes.push([s.label.x - w / 2, s.label.y - 3.5, s.label.x + w / 2, s.label.y + 3.5]);
      else if (Math.abs(s.label.angle) >= 65) boxes.push([s.label.x - 3.5, s.label.y - w / 2, s.label.x + 3.5, s.label.y + w / 2]);
    }
    const hit = (b) => boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const list = geo.buildings.filter((b) => marks[b.id]?.label).sort((a, b) => (b.id === selected) - (a.id === selected));
    const out = [];
    for (const b of list) {
      const label = marks[b.id].label;
      const w = label.length * fs * 0.52, h = fs;
      const ys = b.pts.map((p) => p[1]), xs = b.pts.map((p) => p[0]);
      const top = Math.min(...ys), bottom = Math.max(...ys), left = Math.min(...xs), right = Math.max(...xs);
      const spots = [
        { x: b.c[0], y: top - 1.5, anchor: 'middle' },
        { x: b.c[0], y: bottom + h, anchor: 'middle' },
        { x: right + 1.5, y: b.c[1] + h / 3, anchor: 'start' },
        { x: left - 1.5, y: b.c[1] + h / 3, anchor: 'end' },
      ];
      for (const sp of spots) {
        const x0 = sp.anchor === 'middle' ? sp.x - w / 2 : sp.anchor === 'start' ? sp.x : sp.x - w;
        const box = [x0, sp.y - h, x0 + w, sp.y + 1];
        if (!hit(box) || b.id === selected) { boxes.push(box); out.push({ id: b.id, label, ...sp }); break; }
      }
    }
    return out;
  });
</script>

<svg class="dmap" class:big viewBox="{geo.view.x} {geo.view.y} {geo.view.w} {geo.view.h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="District map">
  <rect x={geo.view.x - 50} y={geo.view.y - 50} width={geo.view.w + 100} height={geo.view.h + 100} class="water" />
  {#each geo.land as l, i (i)}<polygon points={pts(l)} class="land" />{/each}

  {#each geo.context as c, i (i)}
    <line x1={c.seg[0]} y1={c.seg[1]} x2={c.seg[2]} y2={c.seg[3]} class="ctx" class:main={c.main} />
  {/each}

  {#each geo.streets as s (s.id)}
    <g class="street" class:known={!!streetNames[s.id]} class:sel={selected === s.id}>
      {#each s.segs as g, i (i)}<line x1={g[0]} y1={g[1]} x2={g[2]} y2={g[3]} class="road" />{/each}
      {#if onpick}
        <!-- A wide, invisible line to tap. -->
        <g role="button" tabindex="0" aria-label="Street {streetNames[s.id] ?? s.id}" onclick={pick('street', s.id)} onkeydown={key('street', s.id)} class="hit">
          {#each s.segs as g, i (i)}<line x1={g[0]} y1={g[1]} x2={g[2]} y2={g[3]} />{/each}
        </g>
      {/if}
    </g>
  {/each}

  {#each geo.buildings as b (b.id)}
    {@const m = marks[b.id]}
    {#if onpick}
      <polygon points={pts(b.pts)} class="bldg {m?.cls ?? ''}" class:sel={selected === b.id} role="button" tabindex={m ? 0 : -1}
        aria-label={m?.label ?? `Address ${b.id}`} onclick={pick('building', b.id)} onkeydown={key('building', b.id)} />
    {:else}
      <polygon points={pts(b.pts)} class="bldg {m?.cls ?? ''}" />
    {/if}
  {/each}

  {#if labels}
    {#each geo.streets as s (s.id)}
      {#if streetNames[s.id] && s.label}
        <text class="sname" x={s.label.x} y={s.label.y} transform="rotate({s.label.angle} {s.label.x} {s.label.y})" text-anchor="middle" dominant-baseline="central">{streetNames[s.id]}</text>
      {/if}
    {/each}
    {#each named as n (n.id)}
      <text class="bname {marks[n.id].cls ?? ''}" x={n.x} y={n.y} text-anchor={n.anchor}>{n.label}</text>
    {/each}
  {/if}

  {#if party}
    <g class="party" pointer-events="none">
      <circle cx={party.x} cy={party.y} r="9" class="ring" />
      <circle cx={party.x} cy={party.y} r="3.6" class="dot" />
    </g>
  {/if}
</svg>

<style>
  .dmap { width: 100%; height: 100%; display: block; user-select: none; }
  .water { fill: #101418; }
  .land { fill: #1b1814; }
  .ctx { stroke: #2c261f; stroke-width: 2.2; stroke-linecap: round; }
  .ctx.main { stroke-width: 3.4; }
  .road { stroke: #4a3f33; stroke-width: 3.4; stroke-linecap: round; }
  .street.known .road { stroke: #8a7350; }
  .street.sel .road { stroke: #e8dfcf; }
  .hit line { stroke: transparent; stroke-width: 9; stroke-linecap: round; cursor: pointer; }
  .hit:focus-visible line { stroke: rgba(212, 166, 80, 0.35); }
  .hit:hover line { stroke: rgba(232, 223, 207, 0.12); }
  .bldg { fill: #2e2820; stroke: #14110f; stroke-width: 0.5; }
  .bldg[role='button'] { cursor: pointer; outline: none; }
  .bldg[role='button']:hover { filter: brightness(1.4); }
  .bldg.use-shop { fill: #d4a650; }
  .bldg.use-food { fill: #e0874a; }
  .bldg.use-watch { fill: #6f9fd8; }
  .bldg.use-healing { fill: #e07a8a; }
  .bldg.use-faith { fill: #b394e0; }
  .bldg.use-travel { fill: #b98a5a; }
  .bldg.use-other { fill: #a8a290; }
  .bldg.use-home { fill: #7fb3a5; }
  .bldg.shut { fill-opacity: 0.4; }
  .bldg.peeked { fill-opacity: 0.6; }
  .bldg.crawl { stroke: #e0655a; stroke-width: 1.6; }
  .bldg.known { stroke: #f4efe4; stroke-width: 0.9; }
  .bldg.known.crawl { stroke: #e0655a; stroke-width: 1.6; }
  .bldg.sel, .bldg:focus-visible { stroke: #fff; stroke-width: 1.4; }
  text { pointer-events: none; paint-order: stroke; stroke: #14110f; stroke-linejoin: round; }
  .sname { font: italic 600 6.2px 'Source Serif 4', Georgia, serif; fill: #e8dfcf; stroke-width: 1.8px; letter-spacing: 0.2px; }
  .bname { font: 600 4.6px Inter, system-ui, sans-serif; fill: #f3e7c8; stroke-width: 1.5px; }
  .bname.shut { fill: #b9a888; }
  .bname.use-home { fill: #bfe0d7; }
  .big .sname { font-size: 7.4px; }
  .big .bname { font-size: 5.8px; }
  .party .ring { fill: none; stroke: #ffd34d; stroke-width: 1.6; animation: pulse 1.8s ease-out infinite; transform-box: fill-box; transform-origin: center; }
  .party .dot { fill: #ffd34d; stroke: #7a1f12; stroke-width: 1.2; }
  @keyframes pulse { from { transform: scale(0.5); opacity: 1; } to { transform: scale(1.3); opacity: 0; } }
</style>
