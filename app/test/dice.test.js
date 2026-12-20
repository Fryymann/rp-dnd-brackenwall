import test from 'node:test';
import assert from 'node:assert/strict';
import { diceRange, parseDice, roll, rollTable } from '../src/lib/content/dice.js';

// Feeds faces in order: seq(3, 5) rolls a 3 then a 5 on whatever die is rolled.
const seq = (...faces) => { let i = 0; return () => { const f = faces[i++ % faces.length]; return (f - 0.5) / 6; }; };

test('parses and bounds dice', () => {
  assert.deepEqual(parseDice('2d6+3'), { count: 2, sides: 6, modifier: 3 });
  assert.deepEqual(diceRange('3d6'), [3, 18]);
  assert.deepEqual(diceRange('1d4-1'), [0, 3]);
  assert.throws(() => parseDice('d6'), /not a dice expression/);
});

test('rolls use the random source', () => {
  assert.deepEqual(roll('2d6+1', seq(2, 5)), { expr: '2d6+1', dice: [2, 5], modifier: 1, total: 8 });
});

const wander = {
  id: 'T-W', kind: 'overloaded', dice: '3d6',
  rows: [{ range: [3, 9], text: 'low' }, { range: [10, 18], text: 'high' }],
  middle: [{ range: [1, 3], text: 'hostile' }, { range: [4, 6], text: 'curious' }],
};

test('the overloaded 3d6 roll: total picks the row, middle die the reaction', () => {
  const r = rollTable(wander, seq(1, 5, 6));
  assert.equal(r.total, 12);
  assert.equal(r.row.text, 'high');
  assert.equal(r.middle, 5);
  assert.equal(r.reaction.text, 'curious');
  assert.equal(r.near, false);
  assert.equal(r.surprise, false);
});

test('doubles mean near, triples mean surprise', () => {
  assert.equal(rollTable(wander, seq(2, 2, 6)).near, true);
  const t = rollTable(wander, seq(3, 3, 3));
  assert.equal(t.surprise, true);
  assert.equal(t.near, false);
  assert.equal(t.reaction.text, 'hostile');
});

test('a plain table returns its row', () => {
  const r = rollTable({ id: 'T-X', dice: '1d6', rows: [{ range: [1, 3], text: 'a' }, { range: [4, 6], text: 'b' }] }, seq(4));
  assert.equal(r.row.text, 'b');
  assert.equal(r.reaction, undefined);
});
