// Lair layout generator for the six necromantic lairs. Stage 1: layout only (no monsters, traps or
// treasure yet). Design: docs/2026-12-10-lair-generator-design.md (approved by Ian 2026-12-10).
//
// Everything is on a grid of 5 ft squares, drawn by hand on a graph mat. Rooms are a rectangular box
// with a floor mask inside it (plain rectangles, L, T, cross, round and clipped-corner rooms; every
// part at least two squares wide so a mini fits). Doors are counted along the edges of the box and
// only sit where the room has floor. Corridors are straight and one square wide, and every feature keeps at least one square of rock
// between it and its neighbours so the drawing never runs together. The same seed always gives
// the same lair: this file uses its own random generator, never Math.random.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SQUARE_FT = 5;
  const DEFAULTS = { minRooms: 12, maxRooms: 18, maxW: 50, maxH: 40 };
  const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const OPP = { N: 'S', E: 'W', S: 'N', W: 'E' };
  const CORRIDOR_MAX = 8;

  // ---- seeded random numbers -------------------------------------------------------------
  function hashSeed(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function makeRng(seedStr) {
    let a = hashSeed(seedStr);
    const next = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      next,
      int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),          // inclusive
      pick: (arr) => arr[Math.floor(next() * arr.length)],
      weighted(pairs) {                                                   // [[value, weight], ...]
        const total = pairs.reduce((s, p) => s + p[1], 0);
        let r = next() * total;
        for (const [v, w] of pairs) { r -= w; if (r < 0) return v; }
        return pairs[pairs.length - 1][0];
      },
    };
  }

  const ROOM_SIDE = [[3, 5], [4, 5], [5, 3], [6, 1]];
  function rollRoomSize(rng) {
    for (let i = 0; i < 20; i++) {
      const big = rng.next() < 0.05;
      const w = big ? rng.int(7, 8) : rng.weighted(ROOM_SIDE);
      const h = big ? rng.int(6, 7) : rng.weighted(ROOM_SIDE);
      if (Math.max(w, h) / Math.min(w, h) <= 3) return { w, h };
    }
    return { w: 5, h: 4 };
  }

  // ---- room shapes ----------------------------------------------------------------------------------
  // A mask is h rows of w booleans (true = floor). Every shape touches all four sides of its box and
  // is at least two squares wide everywhere.
  const SHAPE_WEIGHTS = [['rect', 40], ['L', 18], ['T', 9], ['cross', 7], ['round', 12], ['clipped', 14]];
  const grid = (w, h, v) => Array.from({ length: h }, () => Array(w).fill(v));
  const transpose = (m) => m[0].map((_, x) => m.map((row) => row[x]));
  const flipV = (m) => m.slice().reverse();
  const flipH = (m) => m.map((row) => row.slice().reverse());

  function buildMask(kind, w, h, rng) {
    if (kind === 'rect') return grid(w, h, true);
    if (kind === 'L') {                       // a rectangle with one corner cut out, arms at least 2 wide
      const m = grid(w, h, true);
      const nw = rng.int(2, w - 2), nh = rng.int(2, h - 2);
      const left = rng.next() < 0.5, top = rng.next() < 0.5;
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) m[top ? y : h - 1 - y][left ? x : w - 1 - x] = false;
      return m;
    }
    if (kind === 'T') {                       // a bar along the longer side with a stem
      if (w < h) return transpose(buildMask('T', h, w, rng));
      const bt = rng.int(2, Math.min(3, h - 2)), sw = rng.int(2, Math.min(3, w - 2)), so = Math.floor((w - sw) / 2);
      const m = grid(w, h, false);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y][x] = y < bt || (x >= so && x < so + sw);
      return rng.next() < 0.5 ? m : flipV(m);
    }
    if (kind === 'cross') {                   // two arms crossing near the middle
      const at = rng.int(2, Math.min(3, h - 2)), av = rng.int(2, Math.min(3, w - 2));
      const ay = Math.floor((h - at) / 2), ax = Math.floor((w - av) / 2);
      const m = grid(w, h, false);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y][x] = (y >= ay && y < ay + at) || (x >= ax && x < ax + av);
      return m;
    }
    if (kind === 'round') {                   // an ellipse
      const m = grid(w, h, false);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = (x + 0.5 - w / 2) / (w / 2), v = (y + 0.5 - h / 2) / (h / 2);
        m[y][x] = u * u + v * v <= 1.0001;
      }
      return m;
    }
    // clipped: a rectangle with its four corners cut off
    const c = Math.min(w, h) >= 7 ? 2 : 1;
    const m = grid(w, h, true);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y) < c) m[y][x] = false;
    return m;
  }
  const SHAPE_SIZE = {          // [min, max] for width and height of the box
    L: [[4, 6], [4, 6]], T: [[5, 6], [4, 5]], cross: [[5, 6], [5, 6]], round: [[6, 6], [6, 6]], clipped: [[4, 6], [4, 6]],
  };
  function rollRoom(rng) {
    const kind = rng.weighted(SHAPE_WEIGHTS);
    let w, h;
    if (kind === 'rect') ({ w, h } = rollRoomSize(rng));
    else {
      const [[w0, w1], [h0, h1]] = SHAPE_SIZE[kind];
      for (let i = 0; i < 20; i++) {
        w = rng.int(w0, w1); h = rng.int(h0, h1);
        if (Math.max(w, h) / Math.min(w, h) <= 3) break;
      }
    }
    return { kind, w, h, mask: buildMask(kind, w, h, rng) };
  }
  // 1-based squares along a wall of the box where the room has floor on the box edge: where a door may go.
  function edgeKs(room, wall) {
    const m = room.mask, out = [];
    const n = wall === 'N' || wall === 'S' ? room.w : room.h;
    for (let i = 0; i < n; i++) {
      const on = wall === 'N' ? m[0][i] : wall === 'S' ? m[room.h - 1][i] : wall === 'W' ? m[i][0] : m[i][room.w - 1];
      if (on) out.push(i + 1);
    }
    return out;
  }
  function maskCells(x, y, mask) {
    const out = [];
    mask.forEach((row, j) => row.forEach((on, i) => { if (on) out.push({ x: x + i, y: y + j }); }));
    return out;
  }

  // ---- grid bookkeeping --------------------------------------------------------------------
  const key = (x, y) => `${x},${y}`;
  function rectCells(x, y, w, h) {
    const out = [];
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) out.push({ x: i, y: j });
    return out;
  }
  // New squares must be free and must sit one square of rock away from everything else, except
  // the rooms named in `allowed` (the rooms the new corridor opens into).
  function canPlace(occ, cells, allowed, maxW, maxH) {
    for (const c of cells) {
      if (c.x < 0 || c.y < 0 || c.x >= maxW || c.y >= maxH) return false;
      if (occ.has(key(c.x, c.y))) return false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const o = occ.get(key(c.x + dx, c.y + dy));
        if (o && !(o.kind === 'room' && allowed.includes(o.id))) return false;
      }
    }
    return true;
  }
  function claim(occ, cells, kind, id) { for (const c of cells) occ.set(key(c.x, c.y), { kind, id }); }

  // The room square just inside a door, from a wall name and the 1-based square along that wall.
  function insideSquare(room, wall, k) {
    if (wall === 'N') return { x: room.x + k - 1, y: room.y };
    if (wall === 'S') return { x: room.x + k - 1, y: room.y + room.h - 1 };
    if (wall === 'W') return { x: room.x, y: room.y + k - 1 };
    return { x: room.x + room.w - 1, y: room.y + k - 1 };
  }
  const wallLen = (room, wall) => (wall === 'N' || wall === 'S' ? room.w : room.h);

  // ---- one attempt at a lair -----------------------------------------------------------------
  function attempt(rng, target, maxW, maxH) {
    const occ = new Map();
    const rooms = [];      // working rooms: { id, x, y, w, h }
    const corridors = [];  // { a:{room,wall,k}, b:{room,wall,k}, cells, loop }

    function addRoom(x, y, w, h, kind, mask) {
      const room = { id: rooms.length, x, y, w, h, kind, mask };
      rooms.push(room);
      claim(occ, maskCells(x, y, mask), 'room', room.id);
      return room;
    }
    const doorsOf = (room) => corridors.reduce((n, c) => n + (c.a.room === room.id) + (c.b.room === room.id), 0);

    const s0 = rollRoom(rng);
    addRoom(Math.floor((maxW - s0.w) / 2) + rng.int(-4, 4), Math.floor((maxH - s0.h) / 2) + rng.int(-3, 3), s0.w, s0.h, s0.kind, s0.mask);

    // Grow a tree of rooms joined by straight corridors. Each step looks at several possible
    // placements and keeps the one that spreads the whole lair out the least, so lairs stay compact
    // (a compact lair needs fewer sheets of the graph mat) while still branching.
    function propose() {
      const recent = rooms.slice(-3);
      const parent = rng.next() < 0.6 ? rng.pick(recent) : rng.pick(rooms);
      if (doorsOf(parent) >= 4) return null;
      const wall = rng.pick(['N', 'E', 'S', 'W']);
      const [dx, dy] = DIRS[wall];
      const k = rng.pick(edgeKs(parent, wall));
      const inside = insideSquare(parent, wall, k);
      const len = rng.weighted([[1, 4], [2, 4], [3, 2]]);
      const { kind, w, h, mask } = rollRoom(rng);
      const e = { x: inside.x + dx * (len + 1), y: inside.y + dy * (len + 1) };   // child's door square
      const kb = rng.pick(edgeKs({ w, h, mask }, OPP[wall]));
      let cx, cy;
      if (wall === 'N') { cx = e.x - (kb - 1); cy = e.y - (h - 1); }
      else if (wall === 'S') { cx = e.x - (kb - 1); cy = e.y; }
      else if (wall === 'W') { cx = e.x - (w - 1); cy = e.y - (kb - 1); }
      else { cx = e.x; cy = e.y - (kb - 1); }
      const cells = [];
      for (let i = 1; i <= len; i++) cells.push({ x: inside.x + dx * i, y: inside.y + dy * i });
      const roomCells = maskCells(cx, cy, mask);
      if (!canPlace(occ, cells.concat(roomCells), [parent.id], maxW, maxH)) return null;
      return { parent, wall, k, kb, cells, cx, cy, w, h, kind, mask };
    }
    function spread(c) {                      // how spread out the box around everything gets, with this placement added
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const r of rooms) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
      x0 = Math.min(x0, c.cx); y0 = Math.min(y0, c.cy); x1 = Math.max(x1, c.cx + c.w); y1 = Math.max(y1, c.cy + c.h);
      return ((x1 - x0) + (y1 - y0)) * 1000 + (x1 - x0) * (y1 - y0);   // short outline first, then small area
    }
    for (let tries = 0; rooms.length < target && tries < 900; tries++) {
      let best = null, found = 0;
      for (let t = 0; t < 40 && tries < 900; t++, tries++) {
        const c = propose();
        if (!c) continue;
        c.cost = spread(c);
        if (!best || c.cost < best.cost) best = c;
        if (++found >= 6) break;
      }
      if (!best) continue;
      const child = addRoom(best.cx, best.cy, best.w, best.h, best.kind, best.mask);
      claim(occ, best.cells, 'corridor', `t${corridors.length}`);
      corridors.push({ a: { room: best.parent.id, wall: best.wall, k: best.k }, b: { room: child.id, wall: OPP[best.wall], k: best.kb }, cells: best.cells, loop: false });
    }
    if (rooms.length < target) return null;

    // Add a few loops: straight corridors between rooms that face each other.
    function loopCandidates() {
      const linked = new Set(corridors.map((c) => [c.a.room, c.b.room].sort((p, q) => p - q).join('-')));
      const out = [];
      for (const A of rooms) for (const B of rooms) {
        if (A.id >= B.id || linked.has(`${A.id}-${B.id}`)) continue;
        if (doorsOf(A) >= 4 || doorsOf(B) >= 4) continue;
        const pairs = [];
        const gapX = B.x - (A.x + A.w), gapX2 = A.x - (B.x + B.w), gapY = B.y - (A.y + A.h), gapY2 = A.y - (B.y + B.h);
        if (gapX >= 1 && gapX <= CORRIDOR_MAX) pairs.push(['E', A, B, gapX]);
        if (gapX2 >= 1 && gapX2 <= CORRIDOR_MAX) pairs.push(['W', A, B, gapX2]);
        if (gapY >= 1 && gapY <= CORRIDOR_MAX) pairs.push(['S', A, B, gapY]);
        if (gapY2 >= 1 && gapY2 <= CORRIDOR_MAX) pairs.push(['N', A, B, gapY2]);
        for (const [wall, a, b, len] of pairs) {
          const horiz = wall === 'E' || wall === 'W';
          const lo = horiz ? Math.max(a.y, b.y) : Math.max(a.x, b.x);
          const hi = horiz ? Math.min(a.y + a.h, b.y + b.h) : Math.min(a.x + a.w, b.x + b.w);
          for (let lane = lo; lane < hi; lane++) {
            const k = lane - (horiz ? a.y : a.x) + 1;
            const kb = lane - (horiz ? b.y : b.x) + 1;
            if (!edgeKs(a, wall).includes(k) || !edgeKs(b, OPP[wall]).includes(kb)) continue;
            const inside = insideSquare(a, wall, k);
            const [dx, dy] = DIRS[wall];
            const cells = [];
            for (let i = 1; i <= len; i++) cells.push({ x: inside.x + dx * i, y: inside.y + dy * i });
            if (canPlace(occ, cells, [a.id, b.id], maxW, maxH)) {
              out.push({ a: { room: a.id, wall, k }, b: { room: b.id, wall: OPP[wall], k: kb }, cells, loop: true });
            }
          }
        }
      }
      return out;
    }
    const wanted = rng.weighted([[0, 1], [1, 3], [2, 3], [3, 1]]);
    for (let n = 0; n < wanted; n++) {
      const cands = loopCandidates();
      if (!cands.length) break;
      const pick = rng.pick(cands);
      claim(occ, pick.cells, 'corridor', `l${n}`);
      corridors.push(pick);
    }
    return { rooms, corridors };
  }

  // ---- turn a raw attempt into the finished record -------------------------------------------
  function finish(raw, rng, seed, params) {
    const { rooms, corridors } = raw;
    // Number rooms by breadth-first order from the entrance, so numbers follow how far in they are.
    const adj = rooms.map(() => []);
    corridors.forEach((c, i) => { adj[c.a.room].push([c.b.room, i]); adj[c.b.room].push([c.a.room, i]); });
    const order = [0], depthOf = { 0: 0 };
    for (let i = 0; i < order.length; i++) {
      for (const [nb] of adj[order[i]]) if (!(nb in depthOf)) { depthOf[nb] = depthOf[order[i]] + 1; order.push(nb); }
    }
    if (order.length !== rooms.length) return null;
    const num = {}; order.forEach((id, i) => { num[id] = i + 1; });

    const minX = Math.min(...rooms.map((r) => r.x)), minY = Math.min(...rooms.map((r) => r.y));
    const out = order.map((id) => {
      const r = rooms[id];
      const cells = maskCells(r.x - minX, r.y - minY, r.mask);
      return {
        n: num[id], x: r.x - minX, y: r.y - minY, w: r.w, h: r.h, ft: { w: r.w * SQUARE_FT, h: r.h * SQUARE_FT },
        shape: r.kind, rows: r.mask.map((row) => row.map((on) => (on ? '#' : '.')).join('')), cells, area: cells.length,
        depth: depthOf[id], entrance: id === 0, deepest: false, deadEnd: false, doors: [], stairs: null,
      };
    });
    const byN = new Map(out.map((r) => [r.n, r]));

    const cors = corridors.map((c) => {
      let a = { room: num[c.a.room], wall: c.a.wall, k: c.a.k }, b = { room: num[c.b.room], wall: c.b.wall, k: c.b.k };
      let cells = c.cells.map((s) => ({ x: s.x - minX, y: s.y - minY }));
      if (a.room > b.room) { [a, b] = [b, a]; cells = cells.reverse(); }
      const from = (d) => (d.wall === 'N' || d.wall === 'S' ? 'west' : 'north');
      a.from = from(a); b.from = from(b);
      return { a, b, cells, length: cells.length, ft: cells.length * SQUARE_FT, loop: c.loop };
    }).sort((p, q) => p.a.room - q.a.room || p.b.room - q.b.room);
    cors.forEach((c, i) => { c.id = `C${i + 1}`; });

    for (const c of cors) for (const end of [c.a, c.b]) {
      byN.get(end.room).doors.push({ wall: end.wall, k: end.k, from: end.from, corridor: c.id });
    }
    const wallOrder = { N: 0, E: 1, S: 2, W: 3 };
    for (const r of out) {
      r.doors.sort((p, q) => wallOrder[p.wall] - wallOrder[q.wall] || p.k - q.k);
      r.deadEnd = r.doors.length === 1 && !r.entrance;
    }

    const maxDepth = Math.max(...out.map((r) => r.depth));
    const deepest = out.filter((r) => r.depth === maxDepth).sort((p, q) => q.area - p.area || p.n - q.n)[0];
    deepest.deepest = true;
    if (maxDepth < 4 || out.filter((r) => r.deadEnd).length < 2 || deepest.area < 20) return null;

    // Stairs up: a floor square against a wall of room 1 that is not a door square.
    const first = out[0];
    const doorSquares = new Set(first.doors.map((d) => { const s = insideSquare(first, d.wall, d.k); return key(s.x, s.y); }));
    const floor = new Set(first.cells.map((c) => key(c.x, c.y)));
    const edge = first.cells.filter((c) =>
      [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !floor.has(key(c.x + dx, c.y + dy))) && !doorSquares.has(key(c.x, c.y)));
    first.stairs = rng.pick(edge);

    return {
      version: 1, seed, params, gridFt: SQUARE_FT,
      width: Math.max(...out.map((r) => r.x + r.w)), height: Math.max(...out.map((r) => r.y + r.h)),
      rooms: out, corridors: cors,
    };
  }

  // ---- public ------------------------------------------------------------------------------------
  function generateLayout(opts) {
    const o = opts || {};
    if (o.seed === undefined || o.seed === null || o.seed === '') throw new Error('generateLayout needs a seed');
    const seed = String(o.seed);
    const maxW = o.maxW || DEFAULTS.maxW, maxH = o.maxH || DEFAULTS.maxH;
    if (o.roomCount !== undefined && !(Number.isInteger(o.roomCount) && o.roomCount >= 6 && o.roomCount <= 30)) {
      throw new Error('roomCount must be a whole number from 6 to 30');
    }
    const target = o.roomCount || makeRng(`${seed}#count`).int(DEFAULTS.minRooms, DEFAULTS.maxRooms);
    for (let n = 0; n < 200; n++) {
      const rng = makeRng(`${seed}#${n}`);
      const raw = attempt(rng, target, maxW, maxH);
      const done = raw && finish(raw, rng, seed, { roomCount: target, maxW, maxH, attempts: n + 1 });
      if (done) return done;
    }
    throw new Error(`could not build a ${target}-room lair for seed "${seed}"`);
  }

  // ---- drawing in portions ----------------------------------------------------------------------
  // Ian draws on a graph mat (25 x 25 squares, 2 squares kept clear all round), and a lair is bigger
  // than that, so it is cut into sheets. A sheet is a connected group of rooms that fits the usable
  // part of the mat. A corridor between two rooms on the same sheet is drawn in full. A corridor that
  // crosses to another sheet is drawn only STUB squares past its door on each side, with a note of
  // how many squares are left and where it goes, so one big room can never overflow a sheet.
  // Several packing strategies are tried and the one with the fewest sheets wins; the winner never
  // has more sheets on a bigger mat, because every smaller usable area is tried too.
  const STUB = 3;

  function planSheets(lay, opts) {
    const o = opts || {};
    const mat = o.matSize === undefined ? 25 : o.matSize;
    const margin = o.margin === undefined ? 2 : o.margin;
    const cap = mat - margin * 2;
    if (!Number.isInteger(mat) || !Number.isInteger(margin) || margin < 0 || cap < 12) {
      throw new Error('mat must leave at least 12 usable squares after the margin');
    }
    const roomOf = new Map(lay.rooms.map((r) => [r.n, r]));
    const corOf = new Map(lay.rooms.map((r) => [r.n, []]));
    for (const c of lay.corridors) { corOf.get(c.a.room).push(c); corOf.get(c.b.room).push(c); }

    // The squares of corridor c that are drawn on a sheet holding the rooms in `set`.
    function drawn(c, set) {
      const inA = set.includes(c.a.room), inB = set.includes(c.b.room);
      if (inA && inB) return { cells: c.cells, rest: 0, toRoom: null };
      const keep = Math.min(c.length, STUB);
      return inA
        ? { cells: c.cells.slice(0, keep), rest: c.length - keep, toRoom: c.b.room }
        : { cells: c.cells.slice(c.length - keep), rest: c.length - keep, toRoom: c.a.room };
    }
    function box(set) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const take = (x, y) => { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); };
      const seen = new Set();
      for (const n of set) {
        const r = roomOf.get(n);
        take(r.x, r.y); take(r.x + r.w - 1, r.y + r.h - 1);
        for (const c of corOf.get(n)) if (!seen.has(c.id)) { seen.add(c.id); for (const s of drawn(c, set).cells) take(s.x, s.y); }
      }
      return { minX, minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    }

    function split(limit, strategy) {
      const fits = (set) => { const b = box(set); return b.w <= limit && b.h <= limit; };
      const placed = new Set(), groups = [];
      while (placed.size < lay.rooms.length) {
        const set = [lay.rooms.find((r) => !placed.has(r.n)).n];
        for (let grew = true; grew;) {
          grew = false;
          const near = new Set();
          for (const n of set) for (const c of corOf.get(n)) for (const e of [c.a.room, c.b.room]) if (!placed.has(e) && !set.includes(e)) near.add(e);
          let cands = [...near].sort((p, q) => p - q).map((n) => ({ n, b: box(set.concat(n)) })).filter((c) => c.b.w <= limit && c.b.h <= limit);
          if (strategy === 'compact') cands.sort((p, q) => p.b.w * p.b.h - q.b.w * q.b.h || p.n - q.n);
          if (cands.length) { set.push(cands[0].n); grew = true; }
        }
        if (!fits(set)) return null;
        set.sort((p, q) => p - q);
        set.forEach((n) => placed.add(n));
        groups.push(set);
      }
      return groups;
    }

    let best = null;
    for (let limit = cap; limit >= 12; limit--) {
      for (const strategy of ['lowest', 'compact']) {
        const g = split(limit, strategy);
        if (g && (!best || g.length < best.length)) best = g;
      }
    }
    if (!best) throw new Error('could not fit the lair on this mat');

    const sheetOf = {};
    best.forEach((set, i) => set.forEach((n) => { sheetOf[n] = i + 1; }));
    return best.map((set, i) => {
      const b = box(set);
      const ids = new Set();
      for (const n of set) for (const c of corOf.get(n)) ids.add(c.id);
      const corridors = [...ids].sort((p, q) => Number(p.slice(1)) - Number(q.slice(1))).map((id) => {
        const c = lay.corridors.find((x) => x.id === id);
        const d = drawn(c, set);
        return { id, cells: d.cells, rest: d.rest, toRoom: d.toRoom, toSheet: d.toRoom ? sheetOf[d.toRoom] : null };
      });
      return {
        n: i + 1, rooms: set, corridors, box: { x: b.minX, y: b.minY, w: b.w, h: b.h },
        // Where the sheet's top-left square goes on the mat, counting squares from the west and north edges (1 is the first).
        col: margin + Math.floor((cap - b.w) / 2) + 1, row: margin + Math.floor((cap - b.h) / 2) + 1,
        mat, margin,
      };
    });
  }

  return { generateLayout, planSheets, SQUARE_FT, DIRS, OPP, insideSquare };
});
