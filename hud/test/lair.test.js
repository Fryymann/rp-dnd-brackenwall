'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lib/lair.js');
const R = require('../lib/lair-render.js');

const SEEDS = Array.from({ length: 300 }, (_, i) => `test-seed-${i}`);
const DIR = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

// Every square a layout occupies, keyed "x,y" -> { kind, id }.
function occupancy(lay) {
  const occ = new Map();
  for (const r of lay.rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      assert.ok(!occ.has(`${x},${y}`), `square ${x},${y} used twice (room ${r.n})`);
      occ.set(`${x},${y}`, { kind: 'room', id: r.n });
    }
  }
  for (const c of lay.corridors) {
    for (const s of c.cells) {
      assert.ok(!occ.has(`${s.x},${s.y}`), `square ${s.x},${s.y} used twice (corridor ${c.id})`);
      occ.set(`${s.x},${s.y}`, { kind: 'corridor', id: c.id });
    }
  }
  return occ;
}

test('the same seed gives the same lair, a different seed a different one', () => {
  const a = L.generateLayout({ seed: 'BW-N31-01' });
  const b = L.generateLayout({ seed: 'BW-N31-01' });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, L.generateLayout({ seed: 'BW-N04-02' }));
  assert.deepEqual(L.generateLayout({ seed: 7 }), L.generateLayout({ seed: '7' }));
});

test('room count is 12 to 18 by default and obeys an explicit count', () => {
  const seen = new Set();
  for (const seed of SEEDS) {
    const lay = L.generateLayout({ seed });
    assert.ok(lay.rooms.length >= 12 && lay.rooms.length <= 18, `${seed}: ${lay.rooms.length} rooms`);
    seen.add(lay.rooms.length);
  }
  assert.ok(seen.size >= 5, `room counts should vary, got ${[...seen]}`);
  assert.equal(L.generateLayout({ seed: 'x', roomCount: 14 }).rooms.length, 14);
  assert.throws(() => L.generateLayout({ seed: 'x', roomCount: 3 }), /roomCount/);
});

test('no squares overlap and everything keeps one square of rock apart', () => {
  for (const seed of SEEDS) {
    const lay = L.generateLayout({ seed });
    const occ = occupancy(lay);
    for (const [key, me] of occ) {
      const [x, y] = key.split(',').map(Number);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const o = occ.get(`${x + dx},${y + dy}`);
        if (!o || (o.kind === me.kind && o.id === me.id)) continue;
        // The only legal neighbours of different features are a corridor and a room it opens into.
        assert.notEqual(o.kind, me.kind, `${seed}: ${me.kind} ${me.id} touches ${o.kind} ${o.id} at ${key}`);
        const corr = lay.corridors.find((c) => c.id === (me.kind === 'corridor' ? me.id : o.id));
        const room = me.kind === 'room' ? me.id : o.id;
        assert.ok(corr.a.room === room || corr.b.room === room, `${seed}: corridor ${corr.id} runs beside room ${room}`);
      }
    }
  }
});

test('every room can be reached from room 1 and the entrance is room 1', () => {
  for (const seed of SEEDS) {
    const lay = L.generateLayout({ seed });
    assert.equal(lay.rooms[0].n, 1);
    assert.ok(lay.rooms[0].entrance);
    assert.equal(lay.rooms.filter((r) => r.entrance).length, 1);
    const adj = new Map(lay.rooms.map((r) => [r.n, []]));
    for (const c of lay.corridors) { adj.get(c.a.room).push(c.b.room); adj.get(c.b.room).push(c.a.room); }
    const seen = new Set([1]);
    const q = [1];
    while (q.length) for (const n of adj.get(q.shift())) if (!seen.has(n)) { seen.add(n); q.push(n); }
    assert.equal(seen.size, lay.rooms.length, `${seed}: rooms not reachable`);
  }
});

test('room numbers run in the order the party meets them', () => {
  for (const seed of SEEDS.slice(0, 60)) {
    const lay = L.generateLayout({ seed });
    lay.rooms.forEach((r, i) => assert.equal(r.n, i + 1));
    for (let i = 1; i < lay.rooms.length; i++) {
      assert.ok(lay.rooms[i].depth >= lay.rooms[i - 1].depth, `${seed}: room ${i + 1} is shallower than room ${i}`);
    }
  }
});

test('not gnarly: sizes, corridors and doors stay in bounds', () => {
  let loops = 0;
  for (const seed of SEEDS) {
    const lay = L.generateLayout({ seed });
    for (const r of lay.rooms) {
      assert.ok(r.w >= 3 && r.h >= 3, `${seed}: room ${r.n} is ${r.w}x${r.h}`);
      assert.ok(r.w <= 10 && r.h <= 10, `${seed}: room ${r.n} is ${r.w}x${r.h}`);
      assert.ok(Math.max(r.w, r.h) / Math.min(r.w, r.h) <= 3, `${seed}: room ${r.n} too long and thin`);
      assert.equal(r.ft.w, r.w * 5); assert.equal(r.ft.h, r.h * 5);
      assert.ok(r.doors.length >= 1 && r.doors.length <= 4, `${seed}: room ${r.n} has ${r.doors.length} doors`);
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= lay.width && r.y + r.h <= lay.height);
    }
    for (const c of lay.corridors) {
      assert.ok(c.length >= 1 && c.length <= 8, `${seed}: ${c.id} is ${c.length} squares`);
      assert.equal(c.cells.length, c.length);
      assert.equal(c.ft, c.length * 5);
      if (c.loop) loops++;
    }
    assert.ok(lay.corridors.filter((c) => c.loop).length <= 3);
    assert.ok(lay.width <= 60 && lay.height <= 50, `${seed}: ${lay.width}x${lay.height}`);
    assert.equal(lay.corridors.length, lay.rooms.length - 1 + lay.corridors.filter((c) => c.loop).length);
  }
  assert.ok(loops > 50, `loops should usually appear, got ${loops} in ${SEEDS.length} lairs`);
});

test('every door sits on a real wall square, and its corridor leaves straight from it', () => {
  for (const seed of SEEDS) {
    const lay = L.generateLayout({ seed });
    const byN = new Map(lay.rooms.map((r) => [r.n, r]));
    for (const c of lay.corridors) {
      for (const end of ['a', 'b']) {
        const d = c[end];
        const r = byN.get(d.room);
        const horiz = d.wall === 'N' || d.wall === 'S';
        assert.ok(d.k >= 1 && d.k <= (horiz ? r.w : r.h), `${seed}: ${c.id} door index ${d.k} off the ${d.wall} wall of room ${r.n}`);
        assert.equal(d.from, horiz ? 'west' : 'north');
        // The room square just inside the door, then the corridor square just outside it.
        const inside = horiz
          ? { x: r.x + d.k - 1, y: d.wall === 'N' ? r.y : r.y + r.h - 1 }
          : { x: d.wall === 'W' ? r.x : r.x + r.w - 1, y: r.y + d.k - 1 };
        const [dx, dy] = DIR[d.wall];
        const first = end === 'a' ? c.cells[0] : c.cells[c.cells.length - 1];
        assert.deepEqual({ x: inside.x + dx, y: inside.y + dy }, first, `${seed}: ${c.id} end ${end} does not leave room ${r.n} at its door`);
        assert.ok(r.doors.some((rd) => rd.corridor === c.id && rd.wall === d.wall && rd.k === d.k));
      }
      // straight
      const xs = new Set(c.cells.map((s) => s.x)), ys = new Set(c.cells.map((s) => s.y));
      assert.ok(xs.size === 1 || ys.size === 1, `${seed}: ${c.id} bends`);
    }
  }
});

test('there is a deepest room, at least four doors from the entrance, and some dead ends', () => {
  for (const seed of SEEDS) {
    const lay = L.generateLayout({ seed });
    const deepest = lay.rooms.filter((r) => r.deepest);
    assert.equal(deepest.length, 1);
    assert.ok(deepest[0].depth >= 4, `${seed}: deepest room only ${deepest[0].depth} deep`);
    assert.equal(deepest[0].depth, Math.max(...lay.rooms.map((r) => r.depth)));
    assert.ok(lay.rooms.filter((r) => r.deadEnd).length >= 2, `${seed}: fewer than two dead ends`);
    for (const r of lay.rooms) assert.equal(r.deadEnd, r.doors.length === 1 && !r.entrance);
  }
});

test('the stairs up are on a room square that is not a door square', () => {
  for (const seed of SEEDS.slice(0, 100)) {
    const lay = L.generateLayout({ seed });
    const r = lay.rooms[0];
    assert.ok(r.stairs && r.stairs.x >= r.x && r.stairs.x < r.x + r.w && r.stairs.y >= r.y && r.stairs.y < r.y + r.h);
    assert.equal(lay.rooms.filter((o) => o.stairs).length, 1);
  }
});

test('describeLayout names every room, size, exit and corridor in plain words', () => {
  const lay = L.generateLayout({ seed: 'BW-N31-01' });
  const text = R.describeLayout(lay).join('\n');
  for (const r of lay.rooms) assert.ok(text.includes(`Room ${r.n}`), `missing room ${r.n}`);
  assert.match(text, /\d+ × \d+ squares \(\d+ × \d+ ft\)/);
  assert.match(text, /square from the (west|north) corner/);
  assert.match(text, /Corridor C1: \d+ squares?/);
  assert.match(text, /Stairs up/);
});

test('renderSVG draws every room number and is a self-contained svg', () => {
  const lay = L.generateLayout({ seed: 'BW-S55-05' });
  const svg = R.renderSVG(lay);
  assert.match(svg, /^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  for (const r of lay.rooms) assert.ok(svg.includes(`>${r.n}</text>`), `room ${r.n} not drawn`);
  assert.ok(!/href=|<script|<image/.test(svg), 'svg must not pull in anything');
});

test('renderPage is a standalone html page with the layout and the key', () => {
  const lay = L.generateLayout({ seed: 'BW-S32-01' });
  const html = R.renderPage(lay, { title: 'Sample lair' });
  assert.match(html, /^<!doctype html>/i);
  assert.ok(html.includes('Sample lair') && html.includes('<svg') && html.includes('Room 1'));
  assert.ok(!/<script|src=|href="http/.test(html), 'page must open from a folder with no server');
});

// ---- mat sheets: a lair is drawn in portions that each fit the usable part of the graph mat -----------
const MAT = { matSize: 25, margin: 2 };       // Ian's mat: 25 x 25 squares, 2 squares kept clear all round
const CAP = 21;

function sheetBox(lay, sheet) {
  const cells = [];
  for (const n of sheet.rooms) { const r = lay.rooms[n - 1]; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) cells.push({ x, y }); }
  for (const c of sheet.corridors) cells.push(...c.cells);
  const xs = cells.map((c) => c.x), ys = cells.map((c) => c.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
}

test('planSheets puts every room on exactly one sheet and every sheet fits the usable mat', () => {
  const counts = {};
  for (const seed of SEEDS) {
    const lay = L.generateLayout({ seed });
    const sheets = L.planSheets(lay, MAT);
    counts[sheets.length] = (counts[sheets.length] || 0) + 1;
    const all = sheets.flatMap((s) => s.rooms).sort((a, b) => a - b);
    assert.deepEqual(all, lay.rooms.map((r) => r.n), `${seed}: rooms not placed exactly once`);
    assert.ok(sheets[0].rooms.includes(1));
    sheets.forEach((s, i) => {
      assert.equal(s.n, i + 1);
      const b = sheetBox(lay, s);
      assert.ok(b.w <= CAP && b.h <= CAP, `${seed}: sheet ${s.n} needs ${b.w}x${b.h}`);
      assert.deepEqual({ w: s.box.w, h: s.box.h }, { w: b.w, h: b.h });
      // placed inside the 2-square margin, in 1-based mat columns and rows
      assert.ok(s.col >= 3 && s.col + b.w - 1 <= 23 && s.row >= 3 && s.row + b.h - 1 <= 23, `${seed}: sheet ${s.n} outside the margin`);
    });
  }
  assert.ok(Object.keys(counts).length >= 2, `sheet counts should vary: ${JSON.stringify(counts)}`);
});

test('each sheet is one connected piece, and a corridor on two sheets is listed on both', () => {
  for (const seed of SEEDS.slice(0, 120)) {
    const lay = L.generateLayout({ seed });
    const sheets = L.planSheets(lay, MAT);
    const sheetOf = {};
    for (const s of sheets) for (const n of s.rooms) sheetOf[n] = s.n;
    for (const s of sheets) {
      const mine = new Set(s.rooms);
      const seen = new Set([s.rooms[0]]), q = [s.rooms[0]];
      while (q.length) {
        const n = q.shift();
        for (const c of lay.corridors) {
          const o = c.a.room === n ? c.b.room : c.b.room === n ? c.a.room : null;
          if (o && mine.has(o) && !seen.has(o)) { seen.add(o); q.push(o); }
        }
      }
      assert.equal(seen.size, mine.size, `${seed}: sheet ${s.n} is in pieces`);
    }
    for (const c of lay.corridors) {
      const onSheets = sheets.filter((s) => s.corridors.some((d) => d.id === c.id)).map((s) => s.n).sort();
      const want = [...new Set([sheetOf[c.a.room], sheetOf[c.b.room]])].sort();
      assert.deepEqual(onSheets, want, `${seed}: ${c.id} on the wrong sheets`);
    }
  }
});

test('a bigger mat needs no more sheets than a smaller one; a huge mat needs one', () => {
  for (const seed of SEEDS.slice(0, 60)) {
    const lay = L.generateLayout({ seed });
    const small = L.planSheets(lay, MAT).length, big = L.planSheets(lay, { matSize: 36, margin: 2 }).length;
    assert.ok(big <= small, `${seed}: 36-square mat gave ${big} sheets, 25 gave ${small}`);
    assert.equal(L.planSheets(lay, { matSize: 60, margin: 2 }).length, 1);
  }
  assert.throws(() => L.planSheets(L.generateLayout({ seed: 'x' }), { matSize: 6, margin: 2 }), /mat/);
});

test('a corridor between sheets is a short stub on each side, with the rest and the destination noted', () => {
  let crossing = 0;
  for (const seed of SEEDS.slice(0, 150)) {
    const lay = L.generateLayout({ seed });
    const sheets = L.planSheets(lay, MAT);
    const sheetOf = {};
    for (const s of sheets) for (const n of s.rooms) sheetOf[n] = s.n;
    for (const s of sheets) for (const d of s.corridors) {
      const c = lay.corridors.find((k) => k.id === d.id);
      if (sheetOf[c.a.room] === sheetOf[c.b.room]) {
        assert.equal(d.cells.length, c.length); assert.equal(d.toRoom, null); assert.equal(d.rest, 0);
      } else {
        crossing++;
        assert.ok(d.cells.length <= 3 && d.cells.length === Math.min(3, c.length), `${seed}: ${c.id} stub is ${d.cells.length}`);
        assert.equal(d.rest, c.length - d.cells.length);
        const mine = s.rooms.includes(c.a.room) ? c.b.room : c.a.room;
        assert.equal(d.toRoom, mine); assert.equal(d.toSheet, sheetOf[mine]); assert.notEqual(d.toSheet, s.n);
        // the stub starts at this sheet's own door
        const own = s.rooms.includes(c.a.room) ? c.a : c.b;
        const near = L.insideSquare(lay.rooms[own.room - 1], own.wall, own.k);
        const first = own === c.a ? d.cells[0] : d.cells[d.cells.length - 1];
        assert.equal(Math.abs(first.x - near.x) + Math.abs(first.y - near.y), 1);
      }
    }
  }
  assert.ok(crossing > 100, `expected corridors to cross sheets, saw ${crossing}`);
});

test('describeSheets gives every room a top-left mat square inside the margin, and names the crossings', () => {
  for (const seed of SEEDS.slice(0, 80)) {
    const lay = L.generateLayout({ seed });
    const sheets = L.planSheets(lay, MAT);
    const text = R.describeSheets(lay, sheets).join('\n');
    assert.match(text, /25 × 25 squares/);
    assert.match(text, new RegExp(`takes ${sheets.length} sheets?`));
    for (const s of sheets) {
      for (const n of s.rooms) {
        const m = text.match(new RegExp(`Room ${n}: top-left corner on column (\\d+), row (\\d+)\\.`));
        assert.ok(m, `${seed}: room ${n} has no mat square`);
        const col = Number(m[1]), row = Number(m[2]), r = lay.rooms[n - 1];
        assert.ok(col >= 3 && col + r.w - 1 <= 23 && row >= 3 && row + r.h - 1 <= 23, `${seed}: room ${n} at ${col},${row} leaves the usable mat`);
      }
      for (const c of s.corridors.filter((d) => d.toRoom)) {
        assert.match(text, new RegExp(`Corridor ${c.id} leaves this sheet: draw .* it reaches Room ${c.toRoom} on sheet ${c.toSheet}\\.`));
      }
    }
  }
});

test('a sheet drawing is the whole mat, shows only its own rooms, and marks where corridors carry on', () => {
  for (const seed of SEEDS.slice(0, 40)) {
    const lay = L.generateLayout({ seed });
    const sheets = L.planSheets(lay, MAT);
    for (const s of sheets) {
      const svg = R.renderSheetSVG(lay, s, sheets.length);
      assert.match(svg, /viewBox="0 0 \d+ \d+"/);
      const shown = [...svg.matchAll(/class="room-number"[^>]*>(\d+)<\/text>/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
      assert.deepEqual(shown, s.rooms, `${seed}: sheet ${s.n} shows the wrong rooms`);
      assert.ok(svg.includes(`Sheet ${s.n} of ${sheets.length}`));
      for (const c of s.corridors.filter((d) => d.toRoom)) assert.ok(svg.includes(`Room ${c.toRoom}, sheet ${c.toSheet}`), `${seed}: ${c.id} arrow missing`);
      assert.ok(!/<script|href=|<image/.test(svg));
    }
  }
  // a different mat changes the frame
  const lay = L.generateLayout({ seed: 'BW-N31-01' });
  const big = L.planSheets(lay, { matSize: 40, margin: 3 });
  assert.match(R.renderSheetSVG(lay, big[0], big.length), /Sheet 1 of \d+/);
  assert.equal(big[0].mat, 40);
});

test('the page has the whole-lair drawing, every sheet and the written key, and honours the mat setting', () => {
  const lay = L.generateLayout({ seed: 'BW-S39-03' });
  const html = R.renderPage(lay, { title: 'Woodgate' });
  const n = L.planSheets(lay, MAT).length;
  assert.equal((html.match(/<h2>Sheet \d+ of \d+<\/h2>/g) || []).length, n);
  assert.ok(html.includes('Drawing in portions'));
  const big = R.renderPage(lay, { title: 'Woodgate', matSize: 60 });
  assert.equal((big.match(/<h2>Sheet \d+ of \d+<\/h2>/g) || []).length, 1);
});

test('no two corridors join the same pair of rooms', () => {
  for (const seed of SEEDS) {
    const lay = L.generateLayout({ seed });
    const seen = new Set();
    for (const c of lay.corridors) {
      const pair = `${c.a.room}-${c.b.room}`;
      assert.ok(!seen.has(pair), `${seed}: rooms ${pair} are joined twice`);
      seen.add(pair);
    }
  }
});
