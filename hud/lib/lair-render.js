// Draws a lair layout for the DM: an SVG on a 5 ft grid and a plain-words key for copying onto a
// graph mat. No scripts, no outside files: a page made here opens from a folder.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./lair.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (Lair) {
  'use strict';

  const WALL_WORD = { N: 'north', E: 'east', S: 'south', W: 'west' };
  const OPP = { N: 'S', E: 'W', S: 'N', W: 'E' };
  const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function ordinal(n) {
    const t = n % 100;
    if (t >= 11 && t <= 13) return `${n}th`;
    return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
  }
  const squares = (n) => `${n} square${n === 1 ? '' : 's'}`;
  const doorWords = (d) => `${WALL_WORD[d.wall]} wall, ${ordinal(d.k)} square from the ${d.from} corner`;

  function stairsWords(room) {
    const s = room.stairs;
    const west = s.x === room.x, east = s.x === room.x + room.w - 1, north = s.y === room.y, south = s.y === room.y + room.h - 1;
    if ((north || south) && (west || east)) return `in the ${north ? 'north' : 'south'}-${west ? 'west' : 'east'} corner`;
    if (north || south) return `against the ${north ? 'north' : 'south'} wall, ${ordinal(s.x - room.x + 1)} square from the west corner`;
    return `against the ${west ? 'west' : 'east'} wall, ${ordinal(s.y - room.y + 1)} square from the north corner`;
  }

  // One line of plain words per fact, in room order, for copying onto the mat.
  function describeLayout(lay) {
    const lines = [];
    const cor = new Map(lay.corridors.map((c) => [c.id, c]));
    const loops = lay.corridors.filter((c) => c.loop).length;
    lines.push(`Seed ${lay.seed}: ${lay.rooms.length} rooms, ${lay.corridors.length} corridors (${loops} ${loops === 1 ? 'loop' : 'loops'}). `
      + `The whole lair is ${lay.width} × ${lay.height} squares (${lay.width * lay.gridFt} × ${lay.height * lay.gridFt} ft). One square is ${lay.gridFt} ft.`);
    for (const r of lay.rooms) {
      const tags = [];
      if (r.entrance) tags.push('Entrance');
      if (r.deepest) tags.push('Deepest room');
      if (r.deadEnd) tags.push('Dead end');
      lines.push('');
      lines.push(`Room ${r.n} — ${r.w} × ${r.h} squares (${r.ft.w} × ${r.ft.h} ft)${tags.length ? '. ' + tags.join('. ') : ''}`);
      if (r.stairs) lines.push(`  Stairs up ${stairsWords(r)}.`);
      for (const d of r.doors) {
        const c = cor.get(d.corridor);
        const here = c.a.room === r.n ? c.a : c.b, there = c.a.room === r.n ? c.b : c.a;
        lines.push(`  ${cap(doorWords(here))}: Corridor ${c.id}: ${squares(c.length)} (${c.ft} ft) ${WALL_WORD[here.wall]} to Room ${there.room}, `
          + `entering its ${doorWords(there)}.${c.loop ? ' This is a loop back to a room the party may already know.' : ''}`);
      }
    }
    return lines;
  }

  // ---- SVG ---------------------------------------------------------------------------------------
  function renderSVG(lay, opts) {
    const cell = (opts && opts.cell) || 24, pad = 24;
    const W = lay.width * cell + pad * 2, H = lay.height * cell + pad * 2;
    const px = (x) => pad + x * cell, py = (y) => pad + y * cell;
    const roomAt = new Map(), corAt = new Set();
    for (const r of lay.rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) roomAt.set(`${x},${y}`, r.n);
    for (const c of lay.corridors) for (const s of c.cells) corAt.add(`${s.x},${s.y}`);
    const occupied = (x, y) => roomAt.has(`${x},${y}`) || corAt.has(`${x},${y}`);

    const out = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Georgia, serif">`);
    out.push(`<rect width="${W}" height="${H}" fill="#fbf8f1"/>`);
    // floors
    for (const [k] of roomAt) { const [x, y] = k.split(',').map(Number); out.push(`<rect x="${px(x)}" y="${py(y)}" width="${cell}" height="${cell}" fill="#ffffff"/>`); }
    for (const k of corAt) { const [x, y] = k.split(',').map(Number); out.push(`<rect x="${px(x)}" y="${py(y)}" width="${cell}" height="${cell}" fill="#ece6d6"/>`); }
    // grid
    out.push('<g stroke="#c9c2b0" stroke-width="0.6">');
    for (let x = 0; x <= lay.width; x++) out.push(`<line x1="${px(x)}" y1="${py(0)}" x2="${px(x)}" y2="${py(lay.height)}"/>`);
    for (let y = 0; y <= lay.height; y++) out.push(`<line x1="${px(0)}" y1="${py(y)}" x2="${px(lay.width)}" y2="${py(y)}"/>`);
    out.push('</g>');
    // walls: any side of an occupied square that faces rock
    out.push('<g stroke="#1f1b16" stroke-width="3" stroke-linecap="square">');
    const seen = [...roomAt.keys(), ...corAt].map((k) => k.split(',').map(Number));
    for (const [x, y] of seen) {
      if (!occupied(x, y - 1)) out.push(`<line x1="${px(x)}" y1="${py(y)}" x2="${px(x + 1)}" y2="${py(y)}"/>`);
      if (!occupied(x, y + 1)) out.push(`<line x1="${px(x)}" y1="${py(y + 1)}" x2="${px(x + 1)}" y2="${py(y + 1)}"/>`);
      if (!occupied(x - 1, y)) out.push(`<line x1="${px(x)}" y1="${py(y)}" x2="${px(x)}" y2="${py(y + 1)}"/>`);
      if (!occupied(x + 1, y)) out.push(`<line x1="${px(x + 1)}" y1="${py(y)}" x2="${px(x + 1)}" y2="${py(y + 1)}"/>`);
    }
    out.push('</g>');
    // doors, drawn on the edge between a room square and its corridor square
    out.push('<g fill="#fbf8f1" stroke="#1f1b16" stroke-width="1.5">');
    for (const r of lay.rooms) for (const d of r.doors) {
      const s = Lair.insideSquare(r, d.wall, d.k);
      const [dx, dy] = DIRS[d.wall];
      const ex = px(s.x) + cell / 2 + (dx * cell) / 2, ey = py(s.y) + cell / 2 + (dy * cell) / 2;   // edge midpoint
      const long = cell * 0.7, short = cell * 0.22;
      const w = dx ? short : long, h = dx ? long : short;
      out.push(`<rect x="${ex - w / 2}" y="${ey - h / 2}" width="${w}" height="${h}"/>`);
    }
    out.push('</g>');
    // stairs up in room 1
    for (const r of lay.rooms) if (r.stairs) {
      out.push('<g stroke="#1f1b16" stroke-width="1.2">');
      for (let i = 1; i <= 4; i++) out.push(`<line x1="${px(r.stairs.x) + 3}" y1="${py(r.stairs.y) + (cell * i) / 5}" x2="${px(r.stairs.x + 1) - 3}" y2="${py(r.stairs.y) + (cell * i) / 5}"/>`);
      out.push('</g>');
    }
    // numbers and sizes
    for (const r of lay.rooms) {
      const cx = px(r.x) + (r.w * cell) / 2, cy = py(r.y) + (r.h * cell) / 2;
      out.push(`<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="${Math.round(cell * 0.85)}" font-weight="bold" fill="#7a1f1f">${r.n}</text>`);
      out.push(`<text x="${cx}" y="${cy + 3 + cell * 0.65}" text-anchor="middle" font-size="${Math.round(cell * 0.42)}" fill="#6a6358">${r.w}×${r.h}</text>`);
    }
    out.push('</svg>');
    return out.join('\n');
  }

  function renderPage(lay, opts) {
    const title = esc((opts && opts.title) || `Lair ${lay.seed}`);
    const key = describeLayout(lay).map((l) => esc(l)).join('\n');
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>
  body { font-family: Georgia, serif; margin: 1.2rem; color: #1f1b16; }
  h1 { font-size: 1.3rem; margin: 0 0 .2rem; }
  .note { color: #6a6358; font-size: .85rem; margin-bottom: .8rem; }
  svg { max-width: 100%; height: auto; border: 1px solid #c9c2b0; }
  pre { font-family: Georgia, serif; font-size: .9rem; line-height: 1.35; white-space: pre-wrap; }
  @media print { pre { page-break-before: always; } }
</style></head><body>
<h1>${title}</h1>
<div class="note">Stage 1 layout only: no monsters, traps or treasure yet. 1 square = 5 ft. Numbers are rooms; small text is width × height in squares; the pale boxes on the walls are doors; the striped square in room 1 is the stairs up.</div>
${renderSVG(lay)}
<pre>${key}</pre>
</body></html>
`;
  }

  return { describeLayout, renderSVG, renderPage };
});
