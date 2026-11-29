'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../lib/encounters.js');
const R = require('../lib/rows.js');
const { P, rawRow } = require('./helpers.js');

const B1 = 'b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1';
const DB = 'd'.repeat(32);
const encRow = (id, cardId, extra = {}) => rawRow(id, Object.assign({
  Name: P.title(`Card ${cardId}`), 'Card ID': P.text(cardId), Location: P.text('Docks'), Style: P.text('Social'),
  'Table Time': P.text('15 min'), 'Roaming d12': P.num(null), 'Prep Status': P.sel('Draft'), Hook: P.text('A shout'),
  Situation: P.text('Secret'), Approaches: P.text('Talk'), 'Possible Outcomes': P.text('Ally'), Building: P.rel([]),
}, extra));
const building = rawRow(B1, { 'Building ID': P.title('N-03-12'), Street: P.text('Quay Row'), 'Venue Name': P.text('The Bent Nail'), 'Use Status': P.sel('Active'), 'Public Use': P.text('Inn') });

function fakeClient(rows) {
  const calls = [];
  return {
    calls,
    queryDatabase: async (id, step) => { calls.push(`query ${id}`); if (step) step(); return rows; },
    getPage: async (id) => { calls.push(`page ${id}`); if (id === B1) return building; throw new Error('Notion 404 object_not_found'); },
  };
}

test('loadEncounters reads cards, joins each building once and sorts by card id', async () => {
  const rows = [encRow('r10', 'A10'), encRow('r2', 'A2', { Building: P.rel([B1]) }), encRow('r3', 'R1', { 'Roaming d12': P.num(1), Building: P.rel([B1]) })];
  const client = fakeClient(rows);
  let steps = 0;
  const enc = await E.loadEncounters(client, { db: DB }, () => steps++);
  assert.deepEqual(enc.cards.map((c) => c.cardId), ['A2', 'A10', 'R1']);
  assert.equal(enc.url, `https://app.notion.com/p/${DB}`);
  assert.deepEqual(client.calls, [`query ${DB}`, `page ${B1}`]);
  assert.equal(steps, 2);
  assert.deepEqual(enc.cards[0].buildings[0], { id: B1, url: `https://app.notion.com/p/${B1}`, buildingId: 'N-03-12', street: 'Quay Row', venue: 'The Bent Nail', use: 'Active', publicUse: 'Inn' });
  assert.equal(enc.cards[2].roll, 1);
  assert.equal(enc.cards[1].roll, null);
  assert.equal(enc.cards[1].situation, 'Secret');
  assert.equal(enc.cards[1].prep, 'Draft');
});

test('a building that cannot be read is marked missing, not fatal', async () => {
  const enc = await E.loadEncounters(fakeClient([encRow('r1', 'A1', { Building: P.rel(['c'.repeat(32)]) })]), { db: DB });
  assert.deepEqual(enc.cards[0].buildings, [{ id: 'c'.repeat(32), missing: true }]);
});

test('rollD12 covers 1 to 12', () => {
  assert.equal(E.rollD12(() => 0), 1);
  assert.equal(E.rollD12(() => 0.9999), 12);
  const n = E.rollD12();
  assert.ok(n >= 1 && n <= 12 && Number.isInteger(n));
});

test('filterEncounters by mode and words; cardForRoll finds the roaming card', () => {
  const a = E.toEncounterCard(R.readRow(encRow('a', 'A1', { Building: P.rel([B1]), Hook: P.text('Lanterns gutter') })), { [B1]: { id: B1, buildingId: 'N-1' } });
  const r = E.toEncounterCard(R.readRow(encRow('r', 'R4', { 'Roaming d12': P.num(4) })), {});
  assert.deepEqual(E.filterEncounters([a, r], 'roaming', '').map((c) => c.cardId), ['R4']);
  assert.deepEqual(E.filterEncounters([a, r], 'building', '').map((c) => c.cardId), ['A1']);
  assert.deepEqual(E.filterEncounters([a, r], 'all', 'LANTERNS').map((c) => c.cardId), ['A1']);
  assert.deepEqual(E.filterEncounters([a, r], 'all', 'n-1').map((c) => c.cardId), ['A1']);
  assert.equal(E.cardForRoll([a, r], 4), r);
  assert.equal(E.cardForRoll([a, r], 5), null);
});
