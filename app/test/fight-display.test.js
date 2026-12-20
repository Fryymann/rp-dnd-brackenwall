// The players' fight display: turn order and how hurt each foe looks, in words, with no secrets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { loadContent } from '../src/lib/content/load.js';
import { openEvents } from '../src/lib/server/events.js';
import { partyFrom, readExports } from '../src/lib/server/party.js';
import { fightFromEncounter } from '../src/lib/server/crawl.js';
import { playerView, secretStrings, healthWord } from '../src/lib/server/projection.js';

const root = join(import.meta.dirname, '../..');
const content = loadContent(join(root, 'content'), { samples: true });
const party = partyFrom(content, readExports(join(root, 'dnd_beyond_exports')));
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const log = () => { const t = { now: 1000 }; return openEvents(new DatabaseSync(':memory:'), { now: () => t.now++ }); };

test('health words: unhurt, scratched, wounded, bloodied, near death, down', () => {
  assert.deepEqual([40, 39, 30, 21, 20, 11, 10, 1, 0].map((hp) => healthWord(hp, 40)),
    ['Unhurt', 'Scratched', 'Wounded', 'Wounded', 'Bloodied', 'Bloodied', 'Near death', 'Near death', 'Down']);
});

test('fight display: rows with initiative in order, foes as words, no numbers, shown and hidden', () => {
  const e = log();
  assert.equal(playerView({ state: e.state(), content }).fight, null, 'no fight, nothing shown');
  e.append('fight.start', { fight: fightFromEncounter(content, 'EN-SM-01', { party }, seq(0.5)) });
  let f = playerView({ state: e.state(), content }).fight;
  assert.equal(f.started, false);
  assert.equal(f.waiting, 2, 'the two PCs still to roll');
  assert.deepEqual(f.rows.map((r) => r.side), ['npc']);
  e.append('fight.init', { key: 'P-BARKLAR', init: 20 });
  e.append('fight.init', { key: 'P-MERRIWEATHER', init: 3 });
  const npc = e.state().fight.combatants.find((c) => c.side === 'npc');
  e.append('fight.damage', { key: npc.key, member: 0, amount: npc.maxHp - 1 });
  e.append('fight.damage', { key: npc.key, member: 1, amount: npc.maxHp });
  e.append('fight.turn', { key: npc.key, round: 2 });
  f = playerView({ state: e.state(), content }).fight;
  assert.deepEqual(f.rows.map((r) => [r.side, r.name]), [['pc', 'Barklar'], ['npc', npc.line.player?.name ?? npc.line.creatureType], ['pc', 'Merriweather']]);
  assert.deepEqual(f.rows[1].members.map((m) => m.health), ['Near death', 'Down', 'Unhurt']);
  assert.equal(f.rows[1].acting, true);
  assert.equal(f.round, 2);
  assert.equal(f.rows[0].members, undefined, 'players see no health line for themselves');
  const json = JSON.stringify(f);
  assert.doesNotMatch(json, /"(hp|maxHp|ac|init|key|line)"/, 'no numbers or stat lines');
  assert.doesNotMatch(json, /SL-|P-BARKLAR/, 'rows keyed by position');
  e.append('fight.show', { on: false });
  assert.equal(playerView({ state: e.state(), content }).fight, null);
  e.append('fight.show', { on: true });
  assert.ok(playerView({ state: e.state(), content }).fight);
});

test('fight display: the Carters’ Hall guardian goes out by its player name, nothing secret leaks', () => {
  const e = log();
  e.append('fight.start', { fight: fightFromEncounter(content, 'EN-CH-05', { party }, seq(0.5)) });
  const json = JSON.stringify(playerView({ state: e.state(), content }));
  assert.match(json, /Dead drover in harness/);
  assert.doesNotMatch(json, /Ansel|Pike|wagon master/);
  const leaks = secretStrings(content).filter((s) => json.includes(s));
  assert.deepEqual(leaks, []);
});
