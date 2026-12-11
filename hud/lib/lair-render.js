// Draws a lair layout for the DM: an SVG on a 5 ft grid and a plain-words key for copying onto a
// graph mat. No scripts, no outside files: a page made here opens from a folder.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./lair.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (Lair) {
  'use strict';

  const WALL_WORD = { N: 'north', E: 'east', S: 'south', W: 'west' };
  const SHAPE_WORD = { L: 'L-shaped', T: 'T-shaped', cross: 'cross-shaped', round: 'round', clipped: 'corners cut off' };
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
    lines.push('Odd-shaped rooms come with a picture: # is floor, . is rock. Doors are counted along the edges of the box around the room, and only ever sit where the room has floor.');
    for (const r of lay.rooms) {
      const tags = [];
      if (r.entrance) tags.push('Entrance');
      if (r.deepest) tags.push('Deepest room');
      if (r.deadEnd) tags.push('Dead end');
      lines.push('');
      const tagText = tags.length ? '. ' + tags.join('. ') : '';
      if (r.shape === 'rect') lines.push(`Room ${r.n} — ${r.w} × ${r.h} squares (${r.ft.w} × ${r.ft.h} ft)${tagText}`);
      else {
        lines.push(`Room ${r.n} — ${SHAPE_WORD[r.shape]}, in a ${r.w} × ${r.h} box (${r.ft.w} × ${r.ft.h} ft), ${r.area} squares of floor${tagText}`);
        for (const row of r.rows) lines.push(`    ${row}`);
      }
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
  // view: { rooms: [room numbers], corridors: [{ id, cells, rest, toRoom, toSheet }], dx, dy (shift in
  // squares), cols, rows (size of the drawing in squares), mat: { size, margin } | null, label }
  function draw(lay, view, opts) {
    const cell = (opts && opts.cell) || 24, pad = view.mat ? 30 : 24;
    const W = view.cols * cell + pad * 2, H = view.rows * cell + pad * 2;
    const px = (x) => pad + (x + view.dx) * cell, py = (y) => pad + (y + view.dy) * cell;
    const roomAt = new Map(), corAt = new Set();
    const mine = lay.rooms.filter((r) => view.rooms.includes(r.n));
    for (const r of mine) for (const c of r.cells) roomAt.set(`${c.x},${c.y}`, r.n);
    for (const c of view.corridors) for (const s of c.cells) corAt.add(`${s.x},${s.y}`);
    const occupied = (x, y) => roomAt.has(`${x},${y}`) || corAt.has(`${x},${y}`);

    // Where a corridor is cut off because the rest is on another sheet: no wall there, an arrow instead.
    const open = new Map();   // "x,y" -> { dir, text }
    for (const c of view.corridors) if (c.toRoom) {
      const full = lay.corridors.find((k) => k.id === c.id);
      const own = view.rooms.includes(full.a.room) ? full.a : full.b;
      const near = own === full.a ? c.cells[0] : c.cells[c.cells.length - 1];
      const far = own === full.a ? c.cells[c.cells.length - 1] : c.cells[0];
      open.set(`${far.x},${far.y}`, {
        dir: own.wall,
        text: `${c.rest ? `${c.rest} more sq, then ` : ''}Room ${c.toRoom}, sheet ${c.toSheet}`,
      });
      void near;
    }

    const out = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Georgia, serif">`);
    out.push(`<rect width="${W}" height="${H}" fill="#fbf8f1"/>`);
    if (view.mat) {
      const m = view.mat;
      // the mat: shaded margin kept clear for notes and the compass, numbered columns and rows
      out.push(`<rect x="${pad}" y="${pad}" width="${m.size * cell}" height="${m.size * cell}" fill="#e9e4d6"/>`);
      out.push(`<rect x="${pad + m.margin * cell}" y="${pad + m.margin * cell}" width="${(m.size - 2 * m.margin) * cell}" height="${(m.size - 2 * m.margin) * cell}" fill="#fbf8f1"/>`);
      for (let i = 0; i < m.size; i++) {
        out.push(`<text x="${pad + i * cell + cell / 2}" y="${pad - 8}" text-anchor="middle" font-size="9" fill="#6a6358">${i + 1}</text>`);
        out.push(`<text x="${pad - 8}" y="${pad + i * cell + cell / 2 + 3}" text-anchor="middle" font-size="9" fill="#6a6358">${i + 1}</text>`);
      }
    }
    // floors
    for (const [k] of roomAt) { const [x, y] = k.split(',').map(Number); out.push(`<rect x="${px(x)}" y="${py(y)}" width="${cell}" height="${cell}" fill="#ffffff"/>`); }
    for (const k of corAt) { const [x, y] = k.split(',').map(Number); out.push(`<rect x="${px(x)}" y="${py(y)}" width="${cell}" height="${cell}" fill="#ece6d6"/>`); }
    // grid
    const gx0 = pad, gy0 = pad;
    out.push('<g stroke="#c9c2b0" stroke-width="0.6">');
    for (let x = 0; x <= view.cols; x++) out.push(`<line x1="${gx0 + x * cell}" y1="${gy0}" x2="${gx0 + x * cell}" y2="${gy0 + view.rows * cell}"/>`);
    for (let y = 0; y <= view.rows; y++) out.push(`<line x1="${gx0}" y1="${gy0 + y * cell}" x2="${gx0 + view.cols * cell}" y2="${gy0 + y * cell}"/>`);
    out.push('</g>');
    // walls: any side of an occupied square that faces rock (not the cut end of a corridor)
    out.push('<g stroke="#1f1b16" stroke-width="3" stroke-linecap="square">');
    const seen = [...roomAt.keys(), ...corAt].map((k) => k.split(',').map(Number));
    for (const [x, y] of seen) {
      const o = open.get(`${x},${y}`);
      const skip = (side) => o && o.dir === side;
      if (!occupied(x, y - 1) && !skip('N')) out.push(`<line x1="${px(x)}" y1="${py(y)}" x2="${px(x + 1)}" y2="${py(y)}"/>`);
      if (!occupied(x, y + 1) && !skip('S')) out.push(`<line x1="${px(x)}" y1="${py(y + 1)}" x2="${px(x + 1)}" y2="${py(y + 1)}"/>`);
      if (!occupied(x - 1, y) && !skip('W')) out.push(`<line x1="${px(x)}" y1="${py(y)}" x2="${px(x)}" y2="${py(y + 1)}"/>`);
      if (!occupied(x + 1, y) && !skip('E')) out.push(`<line x1="${px(x + 1)}" y1="${py(y)}" x2="${px(x + 1)}" y2="${py(y + 1)}"/>`);
    }
    out.push('</g>');
    // doors, drawn on the edge between a room square and its corridor square
    out.push('<g fill="#fbf8f1" stroke="#1f1b16" stroke-width="1.5">');
    for (const r of mine) for (const d of r.doors) {
      const s = Lair.insideSquare(r, d.wall, d.k);
      const [dx, dy] = DIRS[d.wall];
      const ex = px(s.x) + cell / 2 + (dx * cell) / 2, ey = py(s.y) + cell / 2 + (dy * cell) / 2;   // edge midpoint
      const long = cell * 0.7, short = cell * 0.22;
      const w = dx ? short : long, h = dx ? long : short;
      out.push(`<rect x="${ex - w / 2}" y="${ey - h / 2}" width="${w}" height="${h}"/>`);
    }
    out.push('</g>');
    // arrows and notes where a corridor carries on to another sheet
    for (const [k, o] of open) {
      const [x, y] = k.split(',').map(Number);
      const [dx, dy] = DIRS[o.dir];
      const cx = px(x) + cell / 2, cy = py(y) + cell / 2;
      const tipx = cx + dx * cell * 0.9, tipy = cy + dy * cell * 0.9;
      out.push(`<polygon points="${tipx},${tipy} ${cx + dx * cell * 0.25 - dy * cell * 0.3},${cy + dy * cell * 0.25 + dx * cell * 0.3} ${cx + dx * cell * 0.25 + dy * cell * 0.3},${cy + dy * cell * 0.25 - dx * cell * 0.3}" fill="#7a1f1f"/>`);
      // The note sits beyond the arrow. If that would run off the drawing, slide it inward and lift it
      // a line above the arrow so it never covers the corridor.
      const textW = o.text.length * 4.8;
      let anchor = dx > 0 ? 'start' : dx < 0 ? 'end' : 'middle';
      let tx = tipx + dx * 4, ty = tipy + dy * 12 + (dy ? 0 : 3);
      const left = anchor === 'end' ? tx - textW : anchor === 'middle' ? tx - textW / 2 : tx;
      const minLeft = pad + 2;                      // keep clear of the row numbers down the left edge
      if (left < minLeft || left + textW > W - 4) {
        anchor = 'start';
        tx = Math.max(minLeft, Math.min(left, W - 4 - textW));
        ty = cy - cell * 0.75;
      }
      out.push(`<text x="${tx}" y="${ty}" text-anchor="${anchor}" font-size="9" fill="#7a1f1f">${esc(o.text)}</text>`);
    }
    // stairs up in room 1
    for (const r of mine) if (r.stairs) {
      out.push('<g stroke="#1f1b16" stroke-width="1.2">');
      for (let i = 1; i <= 4; i++) out.push(`<line x1="${px(r.stairs.x) + 3}" y1="${py(r.stairs.y) + (cell * i) / 5}" x2="${px(r.stairs.x + 1) - 3}" y2="${py(r.stairs.y) + (cell * i) / 5}"/>`);
      out.push('</g>');
    }
    // numbers and sizes
    for (const r of mine) {
      let cx = px(r.x) + (r.w * cell) / 2, cy = py(r.y) + (r.h * cell) / 2, showSize = true;
      if (r.shape !== 'rect') {
        // the floor square nearest the middle of the box; the size line only if there is floor below it
        const mx = r.x + r.w / 2, my = r.y + r.h / 2;
        const best = r.cells.slice().sort((p, q) => Math.hypot(p.x + 0.5 - mx, p.y + 0.5 - my) - Math.hypot(q.x + 0.5 - mx, q.y + 0.5 - my))[0];
        cx = px(best.x) + cell / 2; cy = py(best.y) + cell / 2;
        showSize = r.cells.some((c) => c.x === best.x && c.y === best.y + 1);
      }
      out.push(`<text class="room-number" x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="${Math.round(cell * 0.85)}" font-weight="bold" fill="#7a1f1f">${r.n}</text>`);
      if (showSize) out.push(`<text x="${cx}" y="${cy + 3 + cell * 0.65}" text-anchor="middle" font-size="${Math.round(cell * 0.42)}" fill="#6a6358">${r.w}×${r.h}</text>`);
    }
    if (view.label) out.push(`<text x="${pad + 4}" y="${H - 8}" font-size="11" fill="#6a6358">${esc(view.label)}</text>`);
    out.push('</svg>');
    return out.join('\n');
  }

  // The whole lair on one drawing: for reading, not for the mat.
  function renderSVG(lay, opts) {
    return draw(lay, {
      rooms: lay.rooms.map((r) => r.n),
      corridors: lay.corridors.map((c) => ({ id: c.id, cells: c.cells, rest: 0, toRoom: null, toSheet: null })),
      dx: 0, dy: 0, cols: lay.width, rows: lay.height, mat: null,
    }, opts);
  }

  // One sheet, placed on the graph mat exactly as it should be drawn.
  function renderSheetSVG(lay, sheet, total, opts) {
    return draw(lay, {
      rooms: sheet.rooms, corridors: sheet.corridors,
      dx: sheet.col - 1 - sheet.box.x, dy: sheet.row - 1 - sheet.box.y,
      cols: sheet.mat, rows: sheet.mat, mat: { size: sheet.mat, margin: sheet.margin },
      label: `Sheet ${sheet.n} of ${total}. Shaded squares are kept clear for notes and the compass.`,
    }, opts);
  }

  const rangeWords = (ns) => ns.join(', ');
  function describeSheets(lay, sheets) {
    const lines = [];
    const m = sheets[0].mat, g = sheets[0].margin;
    lines.push(`Drawing in portions: the mat is ${m} × ${m} squares and the outer ${g} squares stay clear, so each sheet gets ${m - 2 * g} × ${m - 2 * g}. `
      + `This lair takes ${sheets.length} ${sheets.length === 1 ? 'sheet' : 'sheets'}. Columns and rows are counted from the west and north edges of the mat, starting at 1.`);
    for (const s of sheets) {
      lines.push('');
      lines.push(`Sheet ${s.n} of ${sheets.length} — Room${s.rooms.length === 1 ? '' : 's'} ${rangeWords(s.rooms)}. The drawing is ${s.box.w} × ${s.box.h} squares; its top-left square goes on column ${s.col}, row ${s.row}.`);
      for (const n of s.rooms) {
        const r = lay.rooms[n - 1];
        lines.push(`  Room ${n}: top-left corner on column ${s.col + r.x - s.box.x}, row ${s.row + r.y - s.box.y}.`);
      }
      for (const c of s.corridors) if (c.toRoom) {
        lines.push(`  Corridor ${c.id} leaves this sheet: draw ${squares(c.cells.length)}${c.rest ? `, then ${squares(c.rest)} more` : ''}; it reaches Room ${c.toRoom} on sheet ${c.toSheet}.`);
      }
    }
    return lines;
  }

  function renderPage(lay, opts) {
    const o = opts || {};
    const title = esc(o.title || `Lair ${lay.seed}`);
    const sheets = Lair.planSheets(lay, { matSize: o.matSize || 25, margin: o.margin === undefined ? 2 : o.margin });
    const sheetKey = describeSheets(lay, sheets).map((l) => esc(l)).join('\n');
    const key = describeLayout(lay).map((l) => esc(l)).join('\n');
    const sheetSvgs = sheets.map((s) => `<h2>Sheet ${s.n} of ${sheets.length}</h2>\n${renderSheetSVG(lay, s, sheets.length)}`).join('\n');
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>
  body { font-family: Georgia, serif; margin: 1.2rem; color: #1f1b16; }
  h1 { font-size: 1.3rem; margin: 0 0 .2rem; }
  h2 { font-size: 1.05rem; margin: 1.4rem 0 .3rem; page-break-before: always; }
  .note { color: #6a6358; font-size: .85rem; margin-bottom: .8rem; }
  svg { max-width: 100%; height: auto; border: 1px solid #c9c2b0; }
  pre { font-family: Consolas, 'Courier New', monospace; font-size: .85rem; line-height: 1.35; white-space: pre-wrap; }
  @media print { pre { page-break-before: always; } }
</style></head><body>
<h1>${title}</h1>
<div class="note">Stage 1 layout only: no monsters, traps or treasure yet. 1 square = 5 ft. Numbers are rooms; small text is width × height in squares; the pale boxes on the walls are doors; the striped square in room 1 is the stairs up. This first drawing is the whole lair for reading. The sheets after it are for the mat.</div>
${renderSVG(lay, { cell: 14 })}
<pre>${sheetKey}</pre>
${sheetSvgs}
<pre>${key}</pre>
</body></html>
`;
  }

  return { describeLayout, describeSheets, renderSVG, renderSheetSVG, renderPage };
});
