'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../lib/cards.js');
const R = require('../lib/rows.js');
const { P, rawRow, p } = require('./helpers.js');

const cardRow = (id, name, extra = {}, edited) => rawRow(id, Object.assign({
  Name: P.title(name), Kind: P.sel('Hazard'), Status: P.sel('Approved'), 'Tested at table': P.check(false),
  Summary: P.text('A wall of grasping dead'), Tags: P.multi(['ritual']), AC: P.num(null), HP: P.num(null),
  CR: P.num(null), DC: P.num(14), Rarity: P.sel(null),
}, extra), edited);

test('toCard maps fields and builds a stat line from set numbers only', () => {
  const c = K.toCard(R.readRow(cardRow('w1', 'Necrotic Wall')));
  assert.equal(c.name, 'Necrotic Wall');
  assert.equal(c.kind, 'Hazard');
  assert.equal(c.status, 'Approved');
  assert.equal(c.tested, false);
  assert.equal(c.summary, 'A wall of grasping dead');
  assert.deepEqual(c.tags, ['ritual']);
  assert.deepEqual(c.stats, [['DC', '14']]);
  assert.equal(c.body, null);
  const m = K.toCard(R.readRow(cardRow('m1', 'Rat swarm', { Kind: P.sel('Monster'), AC: P.num(10), HP: P.num(24), CR: P.num(0.25), DC: P.num(null) })));
  assert.deepEqual(m.stats, [['AC', '10'], ['HP', '24'], ['CR', '1/4']]);
});

test('toCard keeps a new kind as named and treats a missing kind as Other', () => {
  assert.equal(K.toCard(R.readRow(cardRow('a', 'A', { Kind: P.sel('Vehicle') }))).kind, 'Vehicle');
  assert.equal(K.toCard(R.readRow(cardRow('b', 'B', { Kind: P.sel(null) }))).kind, 'Other');
});

test('filterCustomCards by kind and words, hiding retired cards unless asked', () => {
  const wall = K.toCard(R.readRow(cardRow('w', 'Necrotic Wall')));
  wall.body = [p('Constitution saving throw')];
  const ring = K.toCard(R.readRow(cardRow('r', 'Ring of embers', { Kind: P.sel('Item') })));
  const old = K.toCard(R.readRow(cardRow('o', 'Old trap', { Status: P.sel('Retired') })));
  const all = [wall, ring, old];
  assert.deepEqual(K.filterCustomCards(all, {}).map((c) => c.name), ['Necrotic Wall', 'Ring of embers']);
  assert.deepEqual(K.filterCustomCards(all, { showRetired: true }).map((c) => c.name), ['Necrotic Wall', 'Ring of embers', 'Old trap']);
  assert.deepEqual(K.filterCustomCards(all, { kind: 'Item' }).map((c) => c.name), ['Ring of embers']);
  assert.deepEqual(K.filterCustomCards(all, { q: 'constitution' }).map((c) => c.name), ['Necrotic Wall']);
  assert.deepEqual(K.kindCounts(all, false), [['Hazard', 1], ['Item', 1]]);
  assert.deepEqual(K.kindCounts([ring, K.toCard(R.readRow(cardRow('v', 'Cart', { Kind: P.sel('Vehicle') }))), wall], false),
    [['Hazard', 1], ['Item', 1], ['Vehicle', 1]]);
});

test('loadCards reuses unchanged text, fetches new or changed text, and survives a failed body', async () => {
  const rows = [
    cardRow('same', 'B same', {}, '2026-11-28T10:00:00.000Z'),
    cardRow('changed', 'A changed', {}, '2026-11-29T10:00:00.000Z'),
    cardRow('broken', 'C broken', {}, '2026-11-29T10:00:00.000Z'),
  ];
  const fetched = [];
  const client = {
    queryDatabase: async (db, step) => { if (step) step(); return rows; },
    fetchTree: async (id, step) => {
      if (step) step();
      fetched.push(id);
      if (id === 'broken') throw new Error('Notion 500');
      return [p(`text of ${id}`)];
    },
  };
  const previous = { cards: [
    { id: 'same', lastEdited: '2026-11-28T10:00:00.000Z', body: [p('kept')] },
    { id: 'changed', lastEdited: '2026-11-28T10:00:00.000Z', body: [p('stale')] },
  ] };
  const out = await K.loadCards(client, { db: 'c'.repeat(32) }, previous);
  assert.equal(out.url, 'https://app.notion.com/p/' + 'c'.repeat(32));
  assert.deepEqual(out.cards.map((c) => c.name), ['A changed', 'B same', 'C broken']);
  assert.deepEqual(fetched, ['changed', 'broken']);
  assert.equal(out.cards[1].body[0].rich[0].text, 'kept');
  assert.equal(out.cards[0].body[0].rich[0].text, 'text of changed');
  assert.equal(out.cards[2].body, null);
  assert.match(out.cards[2].error, /Notion 500/);
  assert.equal(out.fetched, 1);
});
