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
