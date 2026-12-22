import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMultipliers, band, budget, encounterXp, estimate, fixedDamage, resolveMultipliers, xpOf } from '../src/lib/content/statline.js';

const blade = {
  id: 'SL-A', name: 'Blade', chassis: 'fodder', ac: 13, hp: 16,
  actions: [{ name: 'Sword', kind: 'melee', toHit: 5, reach: 5, damage: { dice: '1d6', bonus: 3, type: 'slashing' } }],
};
const boss = {
  id: 'SL-B', name: 'Boss', chassis: 'solo', ac: 16, hp: 160,
  actions: [{ name: 'Goad', kind: 'melee', toHit: 7, reach: 10, times: 2, damage: { dice: '1d10', bonus: 4, type: 'bludgeoning' } }],
  lair: { actions: [{ name: 'Hum', text: 'cold', damage: { dice: '2d6', type: 'cold' } }, { name: 'Push', text: 'push' }] },
};

test('fixed damage is the average rounded down, as the Toolkit prints it', () => {
  assert.equal(fixedDamage({ dice: '1d6', bonus: 2 }), 5);
  assert.equal(fixedDamage({ dice: '1d8', bonus: 2 }), 6);
  assert.equal(fixedDamage({ dice: '1d4', bonus: -3 }), 1);
});

test('2024 budget for two level 6 characters is 1200 / 2000 / 2800 (Ian, Dec 19); level 7 by default', () => {
  const L6 = { size: 2, level: 6 };
  assert.deepEqual(budget(L6), { low: 1200, moderate: 2000, high: 2800 });
  assert.deepEqual(budget(), { low: 1500, moderate: 2600, high: 3400 }, 'the party reached level 7 on Dec 20');
  assert.deepEqual(budget({ size: 4, level: 5 }), { low: 2000, moderate: 3000, high: 4400 });
  assert.equal(band(1199, L6), 'under Low');
  assert.equal(band(1200, L6), 'Low');
  assert.equal(band(2000, L6), 'Moderate');
  assert.equal(band(2800, L6), 'High');
  assert.equal(band(2801, L6), 'over High');
  assert.throws(() => budget({ size: 2, level: 21 }), /No 2024 budget/);
});

test('XP estimate: damage per round counts multiple attacks and the best lair action', () => {
  const e = estimate(boss);
  assert.equal(e.dpr, 2 * 9.5 + 7);
  assert.equal(e.crLabel, '6');
  assert.equal(e.xp, 2050);
  assert.equal(estimate(blade).xp, 50);
});

test('a once-per-encounter move is spread over three rounds', () => {
  const nova = { ...blade, special: [{ name: 'Big', uses: 'once per encounter', damage: { dice: '6d6', type: 'fire' }, text: 'boom' }] };
  assert.equal(estimate(nova).dpr, Math.round(((21 + 2 * 6.5) / 3) * 10) / 10);
});

test('multipliers: HP and damage scale, to-hit, DCs and AC shift', () => {
  const hard = applyMultipliers({ ...blade, actions: [...blade.actions, { name: 'Shove', kind: 'save', save: { ability: 'str', dc: 13 }, fail: 'prone' }] }, 'hard');
  assert.equal(hard.hp, 20);
  assert.equal(hard.ac, 14);
  assert.equal(hard.actions[0].toHit, 6);
  assert.deepEqual(hard.actions[0].damage, { dice: '1d6', bonus: 5, type: 'slashing' });
  assert.equal(hard.actions[1].save.dc, 14);
  assert.equal(blade.hp, 16, 'the original is not changed');
  const custom = resolveMultipliers({ hp: 2, toHit: 9 });
  assert.equal(custom.hp, 2);
  assert.equal(custom.toHit, 5, 'the slider is clamped');
  assert.throws(() => resolveMultipliers('brutal'), /Unknown preset/);
});

test('a set xp is used at Standard only', () => {
  const set = { ...blade, xp: 450, notes: 'why' };
  assert.equal(xpOf(set), 450);
  assert.equal(xpOf(set, 'hard'), estimate(applyMultipliers(blade, 'hard')).xp);
});

test('encounter XP and difficulty', () => {
  const lines = new Map([[blade.id, blade], [boss.id, boss]]);
  const x = encounterXp({ id: 'EN-1', who: [{ statline: 'SL-A', count: 3 }, { statline: 'SL-B', count: 1 }] }, lines, { party: { size: 2, level: 6 } });
  assert.equal(x.xp, 3 * 50 + 2050);
  assert.equal(x.band, 'Moderate');
  const doubled = encounterXp({ id: 'EN-1', who: [{ statline: 'SL-A', count: 3 }] }, lines, { multipliers: { count: 2 } });
  assert.equal(doubled.groups[0].count, 6);
  assert.throws(() => encounterXp({ id: 'EN-2', who: [{ statline: 'SL-Z', count: 1 }] }, lines), /SL-Z not found/);
});

test('XP is read between rows, so more HP or damage never lowers it', () => {
  let last = 0;
  for (const hp of [10, 20, 40, 80, 120, 160, 200]) {
    const xp = estimate({ ...blade, hp }).xp;
    assert.ok(xp >= last, `hp ${hp}: ${xp} < ${last}`);
    last = xp;
  }
  assert.ok(xpOf(boss, 'hard') > xpOf(boss) && xpOf(boss) > xpOf(boss, 'quick'));
});
