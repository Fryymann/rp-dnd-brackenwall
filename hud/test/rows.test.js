'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/rows.js');
const { P, rawRow } = require('./helpers.js');

test('propValue reads each property type', () => {
  assert.equal(R.propValue(P.title('Fireball')), 'Fireball');
  assert.equal(R.propValue(P.text('')), '');
  assert.equal(R.propValue(P.num(3)), 3);
  assert.equal(R.propValue(P.num(null)), null);
  assert.equal(R.propValue(P.sel('Evocation')), 'Evocation');
  assert.equal(R.propValue(P.sel(null)), null);
  assert.deepEqual(R.propValue(P.multi(['Wizard', 'Sorcerer'])), ['Wizard', 'Sorcerer']);
  assert.equal(R.propValue(P.check(true)), true);
  assert.deepEqual(R.propValue(P.rel(['426fe8ec-ae8f-8144-935f-000bda43942d'])), ['426fe8ecae8f8144935f000bda43942d']);
  assert.equal(R.propValue(P.formula('string', 'fire')), 'fire');
  assert.equal(R.propValue(P.formula('number', null)), null);
  assert.equal(R.propValue({ type: 'people', people: [] }), null);
  assert.equal(R.propValue(undefined), null);
});

test('readRow strips dashes and keys fields by property name', () => {
  const r = R.readRow(rawRow('aaaa-bbbb', { Name: P.title('Wolf'), CR: P.num(0.25) }));
  assert.deepEqual(r, { id: 'aaaabbbb', url: 'https://app.notion.com/p/aaaabbbb', lastEdited: '2026-11-28T10:00:00.000Z', f: { Name: 'Wolf', CR: 0.25 } });
});
