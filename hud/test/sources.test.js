'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sources } = require('../sources.js');

const GROUP_PANELS = ['resume', 'party', 'places', 'clues', 'history'];

test('page keys are unique and ids are 32 hex characters', () => {
  const keys = sources.pages.map((p) => p.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const p of sources.pages) assert.match(p.id, /^[0-9a-f]{32}$/, p.key);
});

test('every slice points at a listed page and names a heading or the whole page', () => {
  const keys = new Set(sources.pages.map((p) => p.key));
  const slices = GROUP_PANELS.flatMap((k) => sources.panels[k].flatMap((g) => g.slices)).concat([sources.panels.time]);
  for (const s of slices) {
    assert.ok(keys.has(s.page), `unknown page ${s.page}`);
    assert.ok(s.whole === true || (typeof s.heading === 'string' && s.heading.length > 0), JSON.stringify(s));
  }
  assert.ok(keys.has(sources.panels.people.page));
});

test('every group has a label', () => {
  for (const k of GROUP_PANELS) for (const g of sources.panels[k]) assert.ok(g.group, k);
});

test('encounter and rules databases are 32 hex characters', () => {
  assert.match(sources.encounters.db, /^[0-9a-f]{32}$/);
  assert.deepEqual(Object.keys(sources.rules), ['spells', 'items', 'bestiary']);
  for (const r of Object.values(sources.rules)) assert.match(r.db, /^[0-9a-f]{32}$/);
});

test('custom cards database is unset or 32 hex characters', () => {
  assert.ok(sources.cards, 'sources.cards exists');
  assert.ok(sources.cards.db === null || /^[0-9a-f]{32}$/.test(sources.cards.db));
});

test('collateral damage database is 32 hex characters', () => {
  const { sources } = require('../sources.js');
  assert.match(sources.damage.db, /^[0-9a-f]{32}$/);
});
