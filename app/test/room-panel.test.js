// The room panel (Ian, Dec 20): Say it now / Point it out / Only on a check, trap cells on the map,
// doors vs open passages, and checks that can be marked passed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadContent } from '../src/lib/content/load.js';
import { checkContent } from '../src/lib/content/checks.js';
import { subIds } from '../src/lib/server/binder.js';
import { openEvents } from '../src/lib/server/events.js';
import { layerId, checkId, roomBox, wallOf, isOpenWay } from '../src/lib/binder.js';

const REPO = new URL('../../content/', import.meta.url).pathname;
const content = loadContent(REPO);
const rooms = (crawl) => content.byType.place.map((e) => e.record).filter((r) => r.kind === 'room' && r.id.startsWith(`${crawl}-`));

test('room box, wall side, and which ways are just open passages', () => {
  const lime = { id: 'X', shape: { x: 9, y: 5, rows: ['########', '########', '########', '########', '########'] } };
  assert.deepEqual(roomBox(lime), { x0: 9, y0: 5, w: 8, h: 5 });
  assert.equal(wallOf(lime, [12, 4]), 'north');
  assert.equal(wallOf(lime, [8, 8]), 'west');
  assert.equal(wallOf(lime, [17, 6]), 'east');
  assert.equal(wallOf(lime, [10, 10]), 'south');
  assert.equal(wallOf(lime, null), null);
  assert.equal(isOpenWay({ kind: 'opening' }), true);
  assert.equal(isOpenWay({ kind: 'opening', lock: { kind: 'barred' } }), false);
  assert.equal(isOpenWay({ kind: 'door' }), false);
  assert.equal(isOpenWay({ kind: 'secret' }), false);
});

test('every Carters’ Hall room says what to tell now and what to point out', () => {
  for (const r of rooms('CH')) {
    assert.ok(r.say?.length >= 2, `${r.id} has Say it now lines`);
    assert.ok(r.hints?.length >= 1, `${r.id} has Point it out hints`);
    for (const l of r.layers ?? []) assert.ok(l.action, `${r.id}: every check says what the players do`);
  }
});

test('Carters’ Hall traps have a spot on the map, a trigger and an ID', () => {
  const traps = rooms('CH').flatMap((r) => (r.features ?? []).filter((f) => f.kind === 'trap').map((f) => ({ r, f })));
  assert.ok(traps.length >= 4);
  for (const { r, f } of traps) {
    assert.ok(f.id && f.at && f.trigger && f.where, `${r.id}: ${f.name} has id, at, where, trigger`);
  }
  const lime = rooms('CH').find((r) => r.id === 'CH-F1-R05').features[0];
  assert.deepEqual([lime.id, lime.at, lime.w, lime.h], ['CH-F1-TRAP-LIME', [3, 2], 2, 2]);
});

test('the strongroom’s shelf door reads as a plain door from inside', () => {
  const x = rooms('CH').find((r) => r.id === 'CH-F1-R04').exits.find((e) => e.id === 'CH-F1-D03');
  assert.match(x.look, /no roll needed/);
});

test('layer and check IDs can be ticked passed; the item they carry can be ticked found', () => {
  const subs = subIds(content);
  const r = rooms('CH').find((x) => x.id === 'CH-F1-R03');
  assert.equal(layerId(r, 0), 'CH-F1-R03-L1');
  assert.equal(checkId(r, 0), 'CH-F1-R03-K1');
  assert.ok(subs.has('CH-F1-R03-L1') && subs.has('CH-F1-R03-L3') && subs.has('CH-F1-R03-K1'));
  assert.ok(!subs.has('CH-F1-R03-L4'));
  const e = openEvents(new DatabaseSync(':memory:'));
  const ctx = { known: (id) => content.index.has(id) || subs.has(id), name: (id) => id };
  e.append('tick.set', { record: 'CH-F1-R03-L2', tick: 'found', on: true }, { ctx });
  e.append('tick.set', { record: 'IT-CH-BLANKS', tick: 'found', on: true }, { ctx });
  e.append('tick.set', { record: 'CH-F1-TRAP-LIME', tick: 'sprung', on: true }, { ctx });
  const st = e.state();
  assert.ok(st.ticks['CH-F1-R03-L2'].found && st.ticks['IT-CH-BLANKS'].found && st.ticks['CH-F1-TRAP-LIME'].sprung);
});

test('a trap drawn off its room’s floor is an error', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bw-panel-'));
  try {
    cpSync(REPO, dir, { recursive: true });
    const path = join(dir, 'crawls/carters-hall.json');
    const data = JSON.parse(readFileSync(path, 'utf8'));
    data.places.find((p) => p.id === 'CH-F1-R05').features[0].at = [7, 4];
    writeFileSync(path, JSON.stringify(data));
    const c = loadContent(dir);
    assert.deepEqual(c.errors, []);
    const { errors } = checkContent(c);
    assert.ok(errors.some((m) => /features\[0\] \(Lime sack tripwire\) runs off the room's floor/.test(m)), errors.join('\n'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
