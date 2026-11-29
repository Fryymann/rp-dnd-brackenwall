'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lib/rules.js');
const R = require('../lib/rows.js');
const { P, rawRow } = require('./helpers.js');

const spell = (id, name, level, extra = {}) => L.toRuleEntry('spells', R.readRow(rawRow(id, Object.assign({
  Name: P.title(name), Level: P.num(level), School: P.sel('Evocation'), 'Casting Time': P.text('1 action'), Range: P.text('150 feet'),
  Components: P.text('V, S, M'), Duration: P.text('Instantaneous'), Concentration: P.check(false), Ritual: P.check(false),
  'Classes (source)': P.multi(['Wizard']), Edition: P.sel('2024'), Source: P.text(''), 'Preferred Source': P.sel('Open5e'),
  'Match Status': P.sel('Unverified'), Homebrew: P.sel(null),
}, extra))));

test('toRuleEntry builds a spell card and drops empty stats', () => {
  const e = spell('s1', 'Fireball', 3);
  assert.equal(e.kind, 'spells');
  assert.equal(e.name, 'Fireball');
  assert.equal(e.tag, 'Level 3 · Evocation · 2024');
  assert.equal(e.body, null);
  assert.deepEqual(e.stats, [['Level', '3'], ['School', 'Evocation'], ['Casting time', '1 action'], ['Range', '150 feet'],
    ['Components', 'V, S, M'], ['Duration', 'Instantaneous'], ['Classes', 'Wizard'], ['Edition', '2024'],
    ['Preferred source', 'Open5e'], ['Match status', 'Unverified']]);
  assert.equal(spell('s2', 'Light', 0).tag, 'Cantrip · Evocation · 2024');
});

test('toRuleEntry formats bestiary CR and ability modifiers', () => {
  const e = L.toRuleEntry('bestiary', R.readRow(rawRow('m1', { Name: P.title('Wolf'), Size: P.sel('Medium'), Type: P.sel('Beast'),
    Alignment: P.text('Unaligned'), AC: P.num(12), HP: P.num(11), Speed: P.text('40 ft.'), STR: P.num(12), DEX: P.num(15),
    CON: P.num(12), INT: P.num(3), WIS: P.num(12), CHA: P.num(6), CR: P.num(0.25), XP: P.num(50) })));
  assert.equal(e.tag, 'CR 1/4 · Beast');
  const s = Object.fromEntries(e.stats);
  assert.equal(s.CR, '1/4');
  assert.equal(s.DEX, '15 (+2)');
  assert.equal(s.INT, '3 (-4)');
  assert.equal(s.HP, '11');
  assert.deepEqual(e.facets, { cr: 0.25, type: 'Beast' });
});

test('toRuleEntry formats item cost and weight', () => {
  const e = L.toRuleEntry('items', R.readRow(rawRow('i1', { Name: P.title('Longsword'), Category: P.sel('Weapon'), Magic: P.check(false),
    Rarity: P.sel(null), 'Cost (gp)': P.num(15), 'Weight (lb)': P.num(3), Damage: P.text('1d8'), 'Damage Type': P.formula('string', 'slashing'),
    AC: P.text(''), Properties: P.text('Versatile (1d10)'), Attunement: P.check(false) })));
  assert.equal(e.tag, 'Weapon');
  const s = Object.fromEntries(e.stats);
  assert.equal(s.Cost, '15 gp');
  assert.equal(s.Weight, '3 lb');
  assert.equal(s['Damage type'], 'slashing');
  assert.equal(s.Magic, undefined);
  assert.deepEqual(e.facets, { category: 'Weapon', magic: false, rarity: null });
});

test('filterRules applies search and spell filters', () => {
  const spells = [spell('a', 'Fireball', 3), spell('b', 'Fire Bolt', 0, { 'Classes (source)': P.multi(['Sorcerer']) }), spell('c', 'Light', 0)];
  assert.deepEqual(L.filterRules(spells, 'spells', { q: 'fire' }).map((e) => e.name), ['Fireball', 'Fire Bolt']);
  assert.deepEqual(L.filterRules(spells, 'spells', { level: '0' }).map((e) => e.name), ['Fire Bolt', 'Light']);
  assert.deepEqual(L.filterRules(spells, 'spells', { cls: 'Sorcerer' }).map((e) => e.name), ['Fire Bolt']);
  assert.equal(L.filterRules(spells, 'spells', {}).length, 3);
});

test('filterRules handles the bestiary CR ceiling and type, and items by magic', () => {
  const m = (id, name, cr, type) => L.toRuleEntry('bestiary', R.readRow(rawRow(id, { Name: P.title(name), CR: P.num(cr), Type: P.sel(type) })));
  const mons = [m('1', 'Wolf', 0.25, 'Beast'), m('2', 'Ogre', 2, 'Giant'), m('3', 'Unknown', null, 'Beast')];
  assert.deepEqual(L.filterRules(mons, 'bestiary', { crMax: '1' }).map((e) => e.name), ['Wolf']);
  assert.deepEqual(L.filterRules(mons, 'bestiary', { type: 'Beast' }).map((e) => e.name), ['Wolf', 'Unknown']);
  const it = (id, magic) => L.toRuleEntry('items', R.readRow(rawRow(id, { Name: P.title(id), Magic: P.check(magic) })));
  assert.deepEqual(L.filterRules([it('a', true), it('b', false)], 'items', { magic: 'no' }).map((e) => e.name), ['b']);
});

test('filterOptions flattens, dedupes and sorts', () => {
  const spells = [spell('a', 'A', 1, { 'Classes (source)': P.multi(['Wizard', 'Bard']) }), spell('b', 'B', 2, { 'Classes (source)': P.multi(['Bard']) })];
  assert.deepEqual(L.filterOptions(spells, 'classes'), ['Bard', 'Wizard']);
  const m = (id, cr) => L.toRuleEntry('bestiary', R.readRow(rawRow(id, { Name: P.title(id), CR: P.num(cr) })));
  assert.deepEqual(L.filterOptions([m('a', 2), m('b', 0.5), m('c', 10), m('d', null)], 'cr'), [0.5, 2, 10]);
});

test('reuseBodies keeps text only when the page has not changed', () => {
  const a = spell('a', 'A', 1);
  const b = spell('b', 'B', 1);
  const prev = { kinds: { spells: { entries: [
    Object.assign({}, a, { body: [{ type: 'paragraph' }] }),
    Object.assign({}, b, { lastEdited: 'older', body: [{ type: 'paragraph' }] }),
  ] } } };
  assert.equal(L.reuseBodies([a, b], prev), 1);
  assert.deepEqual(a.body, [{ type: 'paragraph' }]);
  assert.equal(b.body, null);
  assert.equal(L.reuseBodies([a], null), 0);
});

test('loadRules reads every kind, reuses unchanged text and keeps the previous kind on failure', async () => {
  const row = (id, name) => rawRow(id, { Name: P.title(name), Level: P.num(1) });
  const client = {
    queryDatabase: async (db, step) => {
      if (step) step();
      if (db === 'bad') throw new Error('Notion 404 object_not_found');
      return [row('s1', 'B'), row('s2', 'A')];
    },
  };
  const prevItems = { title: 'Items', url: 'u', entries: [{ id: 'i1', name: 'Rope', body: null }] };
  const previous = { kinds: {
    spells: { entries: [Object.assign(L.toRuleEntry('spells', R.readRow(row('s1', 'B'))), { body: [{ type: 'paragraph' }] })] },
    items: prevItems,
  } };
  let steps = 0;
  const d = await L.loadRules(client, { spells: { db: 'good', title: 'Spells' }, items: { db: 'bad', title: 'Items' } }, previous, () => steps++);
  assert.deepEqual(d.kinds.spells.entries.map((e) => e.name), ['A', 'B']);
  assert.equal(d.kinds.spells.entries[0].body, null);
  assert.deepEqual(d.kinds.spells.entries[1].body, [{ type: 'paragraph' }]);
  assert.equal(d.kinds.items, prevItems);
  assert.deepEqual(d.errors, [{ kind: 'items', message: 'Notion 404 object_not_found' }]);
  assert.equal(d.reused, 1);
  assert.equal(steps, 2);
});
