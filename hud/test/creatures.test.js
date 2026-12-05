'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../lib/creatures.js');

const bandit = {
  name: 'Bandit', type: { name: 'Humanoid' }, size: { name: 'Small' }, alignment: 'neutral', challenge_rating: 0.125, experience_points: 25,
  armor_class: 12, armor_detail: 'natural armor', hit_points: 11, hit_dice: '2d8 + 2', speed: { walk: 30, unit: 'feet' },
  ability_scores: { strength: 11, dexterity: 12, constitution: 12, intelligence: 10, wisdom: 10, charisma: 10 },
  saving_throws: { strength: 0, dexterity: 1, constitution: 1, intelligence: 0, wisdom: 0, charisma: 0 },
  skill_bonuses: {}, passive_perception: 10, darkvision_range: null, languages: { as_string: "Common, Thieves' cant" },
  resistances_and_immunities: { damage_resistances_display: '', damage_immunities_display: '', damage_vulnerabilities_display: '', condition_immunities_display: '' },
  environments: [], traits: [],
  actions: [
    { name: 'Scimitar', desc: 'Melee Attack Roll: +3, reach 5 ft. 4 (1d6 + 1) Slashing damage.', action_type: 'ACTION', order_in_statblock: 1 },
    { name: 'Light Crossbow', desc: 'Ranged Attack Roll: +3.', action_type: 'ACTION', order_in_statblock: 0 },
  ],
};
const entry = { name: 'Bandit', url: 'https://app.notion.com/p/x', body: [{ rich: [{ text: 'Full stat block (traits, actions): https://api.open5e.com/v2/creatures/srd-2024_bandit/' }] }] };

test('a stat block keeps the numbers, orders actions as printed and renders text only', () => {
  const b = C.statBlock(entry, bandit);
  assert.deepEqual([b.name, b.type, b.size, b.cr, b.crText, b.ac, b.hp, b.hd, b.speed], ['Bandit', 'Humanoid', 'Small', 0.125, '1/8', 12, 11, '2d8 + 2', '30 ft.']);
  assert.deepEqual(b.actions.map((a) => a.name), ['Light Crossbow', 'Scimitar']);
  assert.equal(b.abilities.length, 6);
  assert.deepEqual(b.abilities[0], { k: 'STR', v: 11 });
  assert.equal(b.senses, 'Passive Perception 10');
  assert.equal(b.open5eUrl, 'https://api.open5e.com/v2/creatures/srd-2024_bandit/');
  assert.equal(b.saves, '', 'saves equal to the plain modifier are not listed');
  const trained = C.statBlock(entry, { ...bandit, saving_throws: { ...bandit.saving_throws, dexterity: 5, wisdom: 2 } });
  assert.equal(trained.saves, 'DEX +5, WIS +2', 'only saves that differ from the plain modifier are shown');
});

test('speeds, senses and challenge ratings read like a stat block', () => {
  assert.equal(C.speedText({ walk: 40, unit: 'feet', fly: 80, climb: 40 }), '40 ft., Fly 80 ft., Climb 40 ft.');
  assert.equal(C.speedText({ walk: 0, unit: 'feet', swim: 30 }), '0 ft., Swim 30 ft.');
  assert.equal(C.speedText(null), '');
  assert.equal(C.sensesText({ darkvision_range: 60, blindsight_range: 10, passive_perception: 15 }), 'Blindsight 10 ft., Darkvision 60 ft., Passive Perception 15');
  assert.deepEqual([0.125, 0.25, 0.5, 1, 10].map(C.crText), ['1/8', '1/4', '1/2', '1', '10']);
});

test('legendary actions are kept apart from ordinary actions', () => {
  const dragon = { ...bandit, actions: [{ name: 'Bite', desc: 'x', action_type: 'ACTION' }, { name: 'Tail Swipe', desc: 'y', action_type: 'LEGENDARY_ACTION' }, { name: 'Parry', desc: 'z', action_type: 'REACTION' }] };
  const b = C.statBlock(entry, dragon);
  assert.deepEqual(b.actions.map((a) => [a.name, a.when]), [['Bite', 'Action'], ['Parry', 'Reaction']]);
  assert.deepEqual(b.legendary.map((a) => a.name), ['Tail Swipe']);
});

test('a preset that names a creature the Bestiary does not have is reported, not hidden', () => {
  const { presets, problems } = C.resolvePresets(['Tough', 'Tough Boss', 'Bandit']);
  assert.ok(problems.some((p) => /Bandit Captain/.test(p)));
  assert.deepEqual(presets.city.find((p) => p.id === 'ruffians').names, ['Tough', 'Tough Boss', 'Bandit']);
  assert.deepEqual(presets.wild.types, ['Beast', 'Plant', 'Fey', 'Monstrosity', 'Giant']);
});

const dataFile = path.join(__dirname, '..', 'data', 'creatures.js');
test('the shipped creature data matches the Bestiary list and every preset resolves', { skip: !fs.existsSync(dataFile) }, () => {
  global.window = {};
  delete require.cache[require.resolve('../data/rules.js')];
  delete require.cache[require.resolve('../data/creatures.js')];
  require('../data/rules.js');
  require('../data/creatures.js');
  const notion = window.BW_RULES.kinds.bestiary.entries.map((e) => e.name).sort();
  const data = window.BW_CREATURES;
  assert.deepEqual(data.creatures.map((c) => c.name).sort(), notion, 'every Bestiary creature has a stat block, and no extras');
  assert.equal(new Set(data.creatures.map((c) => c.name)).size, data.creatures.length, 'no duplicates');
  assert.ok(data.creatures.every((c) => c.hp !== null && c.ac !== null && c.cr !== null && c.abilities.length === 6), 'core numbers present');
  assert.ok(data.creatures.filter((c) => !c.actions.length).length < 15, 'almost every creature has actions');
  assert.equal(C.resolvePresets(notion).problems.length, 0);
  assert.ok(/CC-BY-4\.0/.test(data.attribution));
  const names = new Set(notion);
  assert.ok(data.presets.city.every((p) => p.names.length && p.names.every((n) => names.has(n))));
});
