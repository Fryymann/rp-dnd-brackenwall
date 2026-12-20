'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../lib/wildshape.js');
const { crLabel } = require('../lib/rules.js');

const beast = (name, cr, speed, type = 'Beast') => ({ name, facets: { cr, type }, stats: [['AC', '13'], ['HP', '11'], ['Speed', speed]] });
const entries = [
  beast('Wolf', 0.25, '40 ft.'), beast('Ape', 0.5, '30 ft., Climb 30 ft.'), beast('Badger', 0, '20 ft., Burrow 5 ft.'),
  beast('Bat', 0, '5 ft., Fly 30 ft.'), beast('Crab', 0, '20 ft., Swim 20 ft.'), beast('Giant Eagle', 1, '10 ft., Fly 80 ft.'),
  beast('Brown Bear', 1, '40 ft., Climb 30 ft.'), beast('Elk', 2, '50 ft.'), beast('Wolf Spirit', 0.25, '40 ft.', 'Fey'), beast('Mystery', null, '30 ft.'),
  beast('Flier', 0.25, '30 ft., fly 60 ft. (hover)'),
];

test('eligible forms are beasts of CR 1 or lower with no fly or swim speed', () => {
  assert.deepEqual(W.eligibleForms(entries).map((e) => e.name), ['Brown Bear', 'Ape', 'Wolf', 'Badger']);
});

test('climbing and burrowing speeds do not disqualify a form', () => {
  assert.ok(W.isEligible(entries[1]));
  assert.ok(W.isEligible(entries[2]));
});

test('a seventh form is refused and the list is unchanged', () => {
  const six = ['a', 'b', 'c', 'd', 'e', 'f'];
  const r = W.toggleForm(six, 'g');
  assert.deepEqual(r.names, six);
  assert.match(r.error, /6 forms/);
  assert.deepEqual(W.toggleForm(six, 'c').names, ['a', 'b', 'd', 'e', 'f']);
  assert.deepEqual(W.toggleForm(['a'], 'b'), { names: ['a', 'b'], error: '' });
});

test('knownForms keeps saved order and drops forms that are gone or no longer eligible', () => {
  assert.deepEqual(W.knownForms(entries, ['Wolf', 'Bat', 'Nope', 'Ape']).map((e) => e.name), ['Wolf', 'Ape']);
});

test('summaryLine gives the numbers needed at a glance', () => {
  assert.equal(W.summaryLine(entries[0], crLabel), 'Wolf · CR 1/4 · AC 13 · HP 11 · 40 ft.');
});

test('the real bestiary yields only beasts that meet the rule', () => {
  global.window = {};
  delete require.cache[require.resolve('../data/rules.js')];
  require('../data/rules.js');
  const list = W.eligibleForms(window.BW_RULES.kinds.bestiary.entries);
  assert.ok(list.length > 20);
  for (const e of list) {
    assert.equal(e.facets.type, 'Beast');
    assert.ok(e.facets.cr <= 1);
    assert.doesNotMatch(W.statOf(e, 'Speed'), /fly|swim/i);
  }
  delete global.window;
});

test('an exception is allowed by name, but only if it is a beast', () => {
  const bear = beast('Black Bear', 0.5, '30 ft., Climb 30 ft., Swim 30 ft.');
  const devil = beast('Bearded Devil', 3, '30 ft.', 'Fiend');
  const list = [bear, devil, ...entries];
  assert.equal(W.eligibleForms(list).some((e) => e.name === 'Black Bear'), false);
  assert.deepEqual(W.eligibleForms(list, ['Black Bear', 'Bearded Devil']).map((e) => e.name), ['Brown Bear', 'Ape', 'Black Bear', 'Wolf', 'Badger']);
  assert.equal(W.meetsRule(bear), false);
  assert.equal(W.isException(bear, ['Black Bear']), true);
  assert.equal(W.isException(entries[0], ['Wolf']), false, 'a form that already meets the rule is not an exception');
  assert.deepEqual(W.knownForms(list, ['Black Bear', 'Wolf'], ['Black Bear']).map((e) => e.name), ['Black Bear', 'Wolf']);
  assert.deepEqual(W.knownForms(list, ['Black Bear', 'Wolf']).map((e) => e.name), ['Wolf']);
});

test('attackLine reads melee and ranged attacks and skips everything else', () => {
  assert.equal(W.attackLine({ name: 'Bite', desc: 'Melee Attack Roll: +4, reach 5 ft. 5 (1d6 + 2) Piercing damage. If the target is Medium or smaller, it has the Prone condition.' }), 'Bite +4, 1d6 + 2 piercing');
  assert.equal(W.attackLine({ name: 'Rock', desc: 'Ranged Attack Roll: +5, range 25/50 ft. 6 (1d6 + 3) Bludgeoning damage.' }), 'Rock +5, 1d6 + 3 bludgeoning');
  assert.equal(W.attackLine({ name: 'Bite', desc: 'Melee Attack Roll: +2, reach 5 ft. 1 Piercing damage.' }), 'Bite +2, 1 piercing');
  assert.equal(W.attackLine({ name: 'Sting', desc: 'Melee Attack Roll: +2, reach 5 ft. 1 Piercing damage plus 3 (1d6) Poison damage.' }), 'Sting +2, 1 piercing + 1d6 poison');
  assert.equal(W.attackLine({ name: 'Bites', desc: 'Melee Attack Roll: +2, reach 5 ft. 5 (2d4) Piercing damage, or 2 (1d4) Piercing damage if the swarm is Bloodied.' }), 'Bites +2, 2d4 piercing');
  assert.equal(W.attackLine({ name: 'Multiattack', desc: 'The bear makes two Rend attacks.' }), null);
  assert.equal(W.attackLine({ name: 'Nimble Escape', desc: 'The panther takes the Disengage or Hide action.' }), null);
});

test('summaryLine appends the attacks when moves are known', () => {
  const moves = { actions: [{ name: 'Multiattack', desc: 'Two Rend attacks.' }, { name: 'Rend', desc: 'Melee Attack Roll: +4, reach 5 ft. 5 (1d6 + 2) Slashing damage.' }], traits: [] };
  assert.equal(W.summaryLine(entries[0], crLabel, moves), 'Wolf · CR 1/4 · AC 13 · HP 11 · 40 ft. · Rend +4, 1d6 + 2 slashing');
});

test('open5eUrl finds the stat block link in a bestiary entry', () => {
  const e = { body: [{ rich: [{ text: 'Full stat block (traits, actions): https://api.open5e.com/v2/creatures/srd-2024_wolf/' }] }] };
  assert.equal(W.open5eUrl(e), 'https://api.open5e.com/v2/creatures/srd-2024_wolf/');
  assert.equal(W.open5eUrl({ body: [] }), null);
});

test('toMoves keeps actions in statblock order and drops legendary actions', () => {
  const m = W.toMoves({
    actions: [
      { name: 'Rock', desc: 'r', action_type: 'ACTION', order_in_statblock: 2 },
      { name: 'Multiattack', desc: 'm', action_type: 'ACTION', order_in_statblock: 0 },
      { name: 'Roar', desc: 'x', action_type: 'LEGENDARY_ACTION', order_in_statblock: 1 },
      { name: 'Slip', desc: 's', action_type: 'BONUS_ACTION', order_in_statblock: 3 },
    ],
    traits: [{ name: 'Pack Tactics', desc: 'p' }],
  });
  assert.deepEqual(m.actions.map((a) => [a.name, a.when]), [['Multiattack', 'Action'], ['Rock', 'Action'], ['Slip', 'Bonus action']]);
  assert.deepEqual(m.traits, [{ name: 'Pack Tactics', desc: 'p' }]);
});

test('every eligible form, with the configured exceptions, has baked attacks', () => {
  global.window = {};
  for (const f of ['rules', 'wildshape']) delete require.cache[require.resolve(`../data/${f}.js`)];
  require('../data/rules.js');
  require('../data/wildshape.js');
  const { sources } = require('../sources.js');
  const forms = W.eligibleForms(window.BW_RULES.kinds.bestiary.entries, sources.wildShape.extraForms);
  assert.ok(forms.some((e) => e.name === 'Black Bear'));
  for (const e of forms) {
    const f = window.BW_WILDSHAPE.forms[e.name];
    assert.ok(f && f.actions.length, `${e.name} has no baked actions; run npm run wildshape`);
  }
  delete global.window;
});
