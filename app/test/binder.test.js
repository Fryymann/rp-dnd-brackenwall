// Milestone 5: the binder's crawl bundle, level checklist, rolls and the mat window.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { loadContent } from '../src/lib/content/load.js';
import { binderRoll, crawlBundle, crawlList, subIds } from '../src/lib/server/binder.js';
import { openEvents, BadEvent } from '../src/lib/server/events.js';
import { MAT, matAround, matPlacements } from '../src/lib/binder.js';

const content = loadContent(join(import.meta.dirname, '../../content'), { samples: true });
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('crawl list and bundle: floors in order, rooms on each, the crawl\'s records', () => {
  assert.deepEqual(crawlList(content).map((c) => c.id).sort(), ['CH', 'SM']);
  const b = crawlBundle(content, 'SM', { size: 2, level: 6 });
  assert.deepEqual(b.floors.map((f) => f.id), ['SM-F1', 'SM-F2']);
  assert.equal(b.floors[0].rooms.length, 5);
  assert.deepEqual(b.floors[0].box, { x: 0, y: 0, w: 13, h: 7 });
  assert.deepEqual(b.encounters.map((e) => e.id).sort(), ['EN-SM-01', 'EN-SM-02', 'EN-SM-03', 'EN-SM-W1']);
  assert.equal(b.encounters.find((e) => e.id === 'EN-SM-01').floor, 'SM-F1');
  assert.ok(b.encounters.find((e) => e.id === 'EN-SM-01').xp > 0);
  assert.ok(b.people['P-SM-MILLER'] && b.people['P-EDGE'], 'people in rooms and the guide');
  assert.ok(b.items['IT-SM-KEY'] && b.facts['LF-SM-01']);
  assert.equal(b.guide.name, 'Edge');
  assert.equal(crawlBundle(content, 'SM-F1'), null, 'a floor is not a crawl');
  assert.equal(crawlBundle(content, 'NOPE'), null);
});

test('level checklist: facts, items, secret ways, the keepsake; each can be ticked found', () => {
  const b = crawlBundle(content, 'SM', { size: 2, level: 6 });
  const groups = Object.groupBy(b.checklist, (c) => c.group);
  assert.deepEqual(Object.keys(groups).sort(), ['Facts', 'Items', 'Keepsake', 'Secrets']);
  assert.ok(groups.Secrets.some((c) => c.id === 'SM-F1-D05'), 'the secret door is listed once');
  assert.equal(groups.Secrets.filter((c) => c.id === 'SM-F1-D05').length, 1);
  assert.ok(b.checklist.every((c) => c.id), 'every entry can be ticked');
  const e = openEvents(new DatabaseSync(':memory:'));
  const subs = subIds(content);
  const ctx = { known: (id) => content.index.has(id) || subs.has(id), name: (id) => id };
  for (const c of b.checklist) e.append('tick.set', { record: c.id, tick: 'found', on: true }, { ctx });
  assert.equal(Object.keys(e.state().ticks).length, b.checklist.length);
  assert.throws(() => e.append('tick.set', { record: 'SM-NOPE', tick: 'found', on: true }, { ctx }), BadEvent);
});

test('binder rolls: reaction on T-REACTION, search falls back to the curios; logged as events', () => {
  const r = binderRoll(content, 'reaction', {}, seq(0.99, 0.99)); // 6 + 6
  assert.deepEqual([r.table, r.total], ['T-REACTION', 12]);
  const s = binderRoll(content, 'search', { floor: 'SM-F1', crawl: 'SM' }, seq(0));
  assert.deepEqual([s.table, s.total], ['T-CURIO', 1]);
  assert.throws(() => binderRoll(content, 'nope'), /No table/);
  const e = openEvents(new DatabaseSync(':memory:'));
  for (let i = 0; i < 7; i++) e.append('roll.made', { result: { ...s, total: i + 1 } });
  assert.deepEqual(e.state().rolls.map((x) => x.total), [7, 6, 5, 4, 3], 'the last five, newest first');
  assert.throws(() => e.append('roll.made', { result: { kind: 'wander', total: 3 } }), BadEvent);
});

test('mat window: column and row of each room, counted from 1; rooms off the drawable area flagged', () => {
  const rooms = [
    { r: { id: 'A', name: 'A' }, cells: [[5, 5], [6, 5]], x0: 5, y0: 5 },
    { r: { id: 'B', name: 'B' }, cells: [[25, 4], [26, 4]], x0: 25, y0: 4 },
    { r: { id: 'C', name: 'C' }, cells: [[60, 60]], x0: 60, y0: 60 },
  ];
  const p = matPlacements(rooms, { x: 0, y: 0 });
  assert.deepEqual(p.map((x) => [x.id, x.col, x.row, x.cut]), [['A', 6, 6, false]]);
  const q = matPlacements(rooms, { x: 2, y: 0 });
  assert.equal(q.find((x) => x.id === 'B'), undefined, 'columns 24 and 25 are the clear margin');
  const r = matPlacements(rooms, { x: 3, y: 0 });
  assert.deepEqual(r.find((x) => x.id === 'B'), { id: 'B', name: 'B', col: 23, row: 5, cut: true }, 'half in the margin');
  assert.deepEqual(matAround({ x: 0, y: 0, w: 13, h: 7 }), { x: Math.round(6.5 - MAT.size / 2), y: Math.round(3.5 - MAT.size / 2) });
});
