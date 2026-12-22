// Milestone 4: the party from exports, fights, dungeon rounds and the Near list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { loadContent } from '../src/lib/content/load.js';
import { openEvents, BadEvent } from '../src/lib/server/events.js';
import { partyFrom, readExports, readExport } from '../src/lib/server/party.js';
import { buildFight, fightFromEncounter, library, lootRoll, nearView, wanderRoll } from '../src/lib/server/crawl.js';
import { fightView, nextTurn, budgetParty, POOL_AT } from '../src/lib/tracker.js';

const root = join(import.meta.dirname, '../..');
const content = loadContent(join(root, 'content'), { samples: true });
const exportsDir = join(root, 'dnd_beyond_exports');
// A fixed sequence of "random" numbers, so rolls are repeatable.
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const log = () => { const t = { now: 1000 }; return openEvents(new DatabaseSync(':memory:'), { now: () => t.now++ }); };

test('party: the PC records filled in from the newest export (level 7, Dec 20)', () => {
  const party = partyFrom(content, readExports(exportsDir));
  assert.deepEqual(party.map((p) => p.name), ['Barklar', 'Merriweather']);
  const m = party.find((p) => p.name === 'Merriweather');
  assert.equal(m.className, 'Ranger');
  assert.equal(m.level, 7);
  assert.equal(m.ac, 16, 'studded leather 12 + Dex 3 + 1');
  assert.equal(m.maxHp, 60, 'the level 7 export: base 46 + (Con 1 + dwarf 1) x 7');
  assert.equal(m.from.hp, 'export', 'the export is at this level');
  const b = party.find((p) => p.name === 'Barklar');
  assert.deepEqual([b.level, b.maxHp, b.from.hp], [7, 56, 'export'], 'Josh set his max HP on D&D Beyond');
  const older = { ...readExports(exportsDir) };
  older.byId = new Map([...older.byId].map(([k, v]) => [k, { ...v, level: 6, maxHp: 52 }]));
  const est = partyFrom(content, older).find((p) => p.name === 'Merriweather');
  assert.deepEqual([est.maxHp, est.from.hp], [60, 'estimate'], 'a level behind: + d10 average 6 + Con 1 + dwarf 1');
  const set = partyFrom(content, readExports(exportsDir), { 'P-MERRIWEATHER': { maxHp: 55 } });
  assert.deepEqual([set[1].maxHp, set[1].from.hp], [55, 'set at the table']);
});

test('party: a hand-set D&D Beyond HP wins, and a broken export is named, not fatal', () => {
  const e = readExport({ characterId: 1, character: { name: 'X', overrideHitPoints: 38, baseHitPoints: 10, classes: [{ level: 5, definition: { name: 'Druid' } }], stats: [{ id: 2, value: 14 }, { id: 3, value: 14 }] } });
  assert.deepEqual([e.maxHp, e.ac, e.level], [38, 12, 5]);
  const r = readExports(join(root, 'nope'));
  assert.equal(r.byId.size, 0);
  assert.equal(r.problems.length, 1);
});

test('fight: built from an encounter, NPCs share one initiative, party waits for theirs', () => {
  const party = partyFrom(content, readExports(exportsDir));
  const f = fightFromEncounter(content, 'EN-SM-01', { party }, seq(0.5));
  assert.equal(f.encounter, 'EN-SM-01');
  assert.equal(f.place, 'SM-F1-R02');
  const npc = f.combatants.find((c) => c.side === 'npc');
  assert.equal(npc.members.length, 3);
  assert.equal(npc.init, 11 + (npc.line.initiative ?? 0), 'd20 rolled 11');
  assert.ok(f.combatants.filter((c) => c.side === 'pc').every((c) => c.init === null));
  assert.throws(() => buildFight(content, { name: 'x', groups: [{ statline: 'SL-NOPE', count: 1 }] }), /No stat line/);
  assert.throws(() => buildFight(content, { name: 'x', groups: [] }), /at least one/);
});

test('fight: damage, presets, turn order and the readout, all through the event log', () => {
  const party = partyFrom(content, readExports(exportsDir));
  const e = log();
  e.append('fight.start', { fight: fightFromEncounter(content, 'EN-SM-01', { party }, seq(0.5)) });
  e.append('fight.init', { key: 'P-BARKLAR', init: 20 });
  e.append('fight.init', { key: 'P-MERRIWEATHER', init: 3 });
  let v = fightView(e.state().fight);
  assert.deepEqual(v.rows.map((r) => r.side), ['pc', 'npc', 'pc']);
  assert.equal(v.missing.length, 0);
  const blades = v.rows[1];
  const std = blades.maxHp;
  e.append('fight.damage', { key: blades.key, member: 1, amount: std + 5 });
  e.append('fight.damage', { key: blades.key, member: 0, amount: 4 });
  e.append('fight.damage', { key: blades.key, member: 0, amount: -10 }); // healing never goes past max
  v = fightView(e.state().fight);
  assert.deepEqual(v.rows[1].members.map((m) => m.hp), [std, 0, std]);
  assert.equal(v.rows[1].up, 2);
  const xpStd = v.readout.xp;
  e.append('fight.preset', { preset: 'hard' });
  v = fightView(e.state().fight);
  assert.equal(v.rows[1].maxHp, Math.round(std * 1.25));
  assert.equal(v.rows[1].members[2].hp, Math.round(std * 1.25), 'an unhurt member is at the new max');
  assert.ok(v.readout.xp > xpStd, 'Hard is worth more');
  assert.equal(v.rows[1].ac, v.rows[1].line.ac + 1);
  // Turns: Barklar, blades, Merriweather, then round 2.
  let t = nextTurn(v);
  assert.deepEqual(t, { key: 'P-BARKLAR', round: 1 });
  for (const want of [[blades.key, 1], ['P-MERRIWEATHER', 1], ['P-BARKLAR', 2]]) {
    e.append('fight.turn', t);
    t = nextTurn(fightView(e.state().fight));
    assert.deepEqual(t, { key: want[0], round: want[1] });
  }
  e.append('fight.cond', { key: 'P-BARKLAR', cond: 'prone', on: true });
  assert.deepEqual(fightView(e.state().fight).rows[0].conds, ['prone']);
  assert.throws(() => e.append('fight.damage', { key: 'SL-NOBODY', amount: 3 }), BadEvent, 'a hit on someone not in the fight is refused');
  assert.throws(() => e.append('fight.cond', { key: 'P-BARKLAR', cond: 'sleepy', on: true }), BadEvent);
  e.append('fight.end', { loot: { text: 'a purse' }, place: 'SM-F1-R02' });
  const s = e.state();
  assert.equal(s.fight, null);
  assert.equal(s.lastFight.loot.text, 'a purse');
  assert.ok(s.ticks['SM-F1-R02'].cleared && s.ticks['EN-SM-01'].done);
  assert.throws(() => e.append('fight.turn', { key: 'P-BARKLAR', round: 1 }), BadEvent, 'no fight running');
  e.undo();
  assert.ok(e.state().fight, 'undo brings the fight back');
});

test('next turn skips NPCs who are all down but not party members at 0 HP', () => {
  const view = { round: 3, turn: 'a', rows: [
    { key: 'a', side: 'pc', init: 20, down: true }, { key: 'b', side: 'npc', init: 15, down: true }, { key: 'c', side: 'pc', init: 2, down: false },
  ] };
  assert.deepEqual(nextTurn(view), { key: 'c', round: 3 });
  assert.deepEqual(nextTurn({ ...view, turn: 'c' }), { key: 'a', round: 4 });
});

test('rounds: each action costs 10 minutes, the pool asks at 6, a loud event asks at once', () => {
  const e = log();
  for (let i = 0; i < POOL_AT - 1; i++) e.append('rounds.spend', { action: 'study' });
  assert.equal(e.state().rounds.prompt, null);
  e.append('rounds.spend', { action: 'move' });
  let s = e.state();
  assert.equal(s.rounds.round, 6);
  assert.equal(s.minute, 60);
  assert.equal(s.rounds.prompt.why, 'hour');
  e.append('rounds.dismiss', {});
  assert.deepEqual([e.state().rounds.pool, e.state().rounds.prompt], [0, null]);
  e.append('rounds.spend', { action: 'rest' });
  assert.equal(e.state().rounds.round, 12);
  e.append('rounds.dismiss', {});
  e.append('rounds.spend', { action: 'scout' });
  e.append('rounds.loud', { note: 'door forced' });
  s = e.state();
  assert.equal(s.rounds.prompt.why, 'loud');
  e.append('rounds.dismiss', {});
  assert.equal(e.state().rounds.pool, 1, 'passing on a loud roll keeps the pool');
  e.append('rounds.roll', { result: { total: 9, dice: [1, 3, 5], text: 'x' } });
  assert.deepEqual([e.state().rounds.pool, e.state().rounds.lastRoll.total], [0, 9]);
  e.append('rounds.reset', {});
  assert.equal(e.state().rounds.round, 0);
  assert.equal(e.state().minute, 130, 'the clock keeps the time spent');
  assert.throws(() => e.append('rounds.spend', { action: 'nap' }), BadEvent);
});

test('wander roll: the crawl table, doubles mean near, rows become a fight', () => {
  const state = { party: { scale: 'crawl', place: 'SM-F1-R01' }, rounds: {} };
  // 3d6 of 4, 4, 5 -> 13: two bone haulers; doubles.
  const r = wanderRoll(content, state, seq(0.5, 0.5, 0.7));
  assert.equal(r.table, 'T-SM-WANDER');
  assert.equal(r.total, 13);
  assert.equal(r.near, true);
  assert.equal(r.who[0].statline, 'SL-BONE-HAULER');
  assert.ok(buildFight(content, { name: r.text, groups: r.who }).combatants.length >= 1);
  const plain = wanderRoll(content, { party: null, rounds: {} }, seq(0.1));
  assert.equal(plain.total, 3, 'without a crawl it still rolls 3d6');
});

test('loot: one roll per encounter, following a link to another table', () => {
  const r = lootRoll(content, 'EN-SM-01', seq(0.6, 0.5)); // 1d6 -> 4: a curio, then the curio table
  assert.equal(r.table, 'T-SM-LOOT');
  assert.ok(r.then && r.text.includes(r.then.text));
  assert.equal(lootRoll(content, 'EN-NOPE'), null);
});

test('near: exits with scouting lines, loot left behind, the guide', () => {
  const state = { party: { scale: 'crawl', place: 'SM-F1-R01' }, fog: { 'SM-F1-R02': 'entered' }, ticks: {} };
  const n = nearView(content, state);
  assert.equal(n.here.name, content.index.get('SM-F1-R01').record.name);
  assert.equal(n.guide.name, 'Edge');
  assert.ok(n.steps.length >= 1);
  assert.ok(!n.steps.some((s) => content.index.get('SM-F1-R01').record.exits.find((x) => x.to === s.to)?.kind === 'secret'), 'unfound secret doors stay off the list');
  assert.deepEqual(n.left.map((l) => l.id), ['SM-F1-R02']);
  assert.deepEqual(nearView(content, { ...state, ticks: { 'SM-F1-R02': { looted: {} } } }).left, []);
});

test('library and budget: encounters carry XP; the budget follows the party unless set', () => {
  const lib = library(content, { size: 2, level: 6 });
  assert.ok(lib.encounters.find((e) => e.id === 'EN-SM-01').xp > 0);
  assert.ok(lib.statlines.length >= 14);
  assert.deepEqual(budgetParty({ budgetParty: null }, [{ level: 6 }, { level: 6 }, { level: 7 }]), { size: 3, level: 7 });
  assert.deepEqual(budgetParty({ budgetParty: { size: 2, level: 6 } }, [{ level: 9 }]), { size: 2, level: 6 });
  assert.deepEqual(budgetParty({ budgetParty: null }, []), { size: 2, level: 7 });
});
