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

// Body loot, borrowed from the Hollow Descent tracker.
import { lootRoll, lootValue, bodies, fightView } from '../src/lib/tracker.js';

test('body loot: coins and items by chance, a line for nothing, no table says improvise', () => {
  const loot = { coins: { chance: 50, dice: '2d6', unit: 'sp' }, items: [{ chance: 25, text: 'A jet chip.', gp: 5 }], none: 'Empty.' };
  // 0.3 → 31 (coins yes), dice 0.5,0.5 → 4+4, item 0.1 → 11 (yes)
  assert.deepEqual(lootRoll(loot, seq(0.3, 0.5, 0.5, 0.1)), { coins: { n: 8, unit: 'sp' }, items: ['A jet chip.'], gp: 5.8 });
  assert.deepEqual(lootRoll(loot, seq(0.9)), { coins: null, items: [], gp: 0, none: 'Empty.' });
  assert.ok(lootRoll(null, seq(0.99)).none, 'no table still rolls the fallback');
  assert.equal(lootValue(loot), 0.5 * 7 * 0.1 + 0.25 * 5);
});

test('body loot: a downed foe is searched once, the fight keeps a running total, the end records it', () => {
  const e = log();
  e.append('fight.start', { fight: fightFromEncounter(content, 'EN-CH-02', { party }, seq(0.5)) });
  const sgt = e.state().fight.combatants.find((c) => c.line?.id === 'SL-SERGEANT');
  assert.equal(bodies(fightView(e.state().fight)).list.length, 0, 'no bodies yet');
  e.append('fight.damage', { key: sgt.key, amount: 500 });
  let b = bodies(fightView(e.state().fight));
  assert.equal(b.unsearched.length, 1);
  const result = lootRoll(sgt.line.loot, seq(0.01));
  assert.ok(result.coins && result.items.length === 2, 'low rolls find everything');
  e.append('fight.search', { key: sgt.key, member: 0, result });
  assert.throws(() => e.append('fight.search', { key: sgt.key, member: 0, result }), /searched/);
  b = bodies(fightView(e.state().fight));
  assert.equal(b.unsearched.length, 0);
  assert.equal(b.coins.sp, result.coins.n);
  assert.equal(b.items.length, 2);
  e.append('fight.end', {});
  assert.deepEqual(e.state().lastFight.bodies.items, result.items);
  assert.ok(e.state().lastFight.bodies.gp > 50, 'the potion counts');
});

test('body loot: a fight started before loot existed still rolls by creature type', async () => {
  const { lootFor } = await import('../src/lib/tracker.js');
  const e = log();
  const fight = fightFromEncounter(content, 'EN-CH-02', { party }, seq(0.5));
  for (const c of fight.combatants) if (c.line) delete c.line.loot; // as stored by an older build
  e.append('fight.start', { fight });
  const npc = e.state().fight.combatants.find((c) => c.side === 'npc');
  e.append('fight.damage', { key: npc.key, amount: 500 });
  const b = bodies(fightView(e.state().fight)).list[0];
  assert.deepEqual(b.loot, lootFor({ creatureType: 'Humanoid' }));
  assert.ok(lootRoll(b.loot, seq(0.01)).coins, 'a humanoid fallback has coins');
  assert.ok(lootFor({}).coins, 'anything else falls back too');
});

test('body loot: Carters’ Hall bodies stay a small share of the 300 gp site budget', () => {
  let total = 0;
  for (const { record: enc } of [...content.index.values()].filter((x) => x.type === 'encounter' && x.record.id.startsWith('EN-CH-'))) {
    for (const w of enc.who) {
      const line = content.index.get(w.statline).record;
      const count = typeof w.count === 'number' ? w.count : 2;
      total += lootValue(line.loot) * count;
    }
  }
  assert.ok(total > 5 && total < 40, `expected body loot about 5–40 gp across the site, got ${total.toFixed(1)}`);
});
