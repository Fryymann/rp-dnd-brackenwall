'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../lib/clock.js');
const { clockPage } = require('./helpers.js');

test('parseClock reads the row', () => {
  assert.deepEqual(C.parseClock(clockPage()), {
    id: '426fe8ecae8f81b8a5b1c33e9dcae8eb', day: 'Night of the stakeout', time: 'Night',
    festival: 6, lastChange: 'Seeded', lastEdited: '2026-11-28T20:29:00.000Z',
  });
});

test('parseClock keeps an empty countdown as unknown, never 0', () => {
  const c = C.parseClock(clockPage({ festival: null, time: null }));
  assert.equal(c.festival, null);
  assert.equal(c.time, 'Unknown');
});

test('planAdvance counts down one day and moves to morning', () => {
  const v = C.planAdvance(C.parseClock(clockPage()));
  assert.deepEqual(v, { day: 'Night of the stakeout', time: 'Morning', festival: 5, lastChange: 'Advanced one day (HUD): festival 6 → 5, Night → Morning' });
});

test('planAdvance leaves an unknown countdown unknown and stops at zero', () => {
  assert.equal(C.planAdvance(C.parseClock(clockPage({ festival: null }))).festival, null);
  assert.equal(C.planAdvance(C.parseClock(clockPage({ festival: 0 }))).festival, 0);
});

test('describeChange names each change', () => {
  const before = C.parseClock(clockPage());
  assert.equal(C.describeChange(before, { day: 'Day 2', time: 'Morning', festival: 5 }),
    'festival 6 → 5, Night → Morning, day “Night of the stakeout” → “Day 2”');
  assert.equal(C.describeChange(before, { day: before.day, time: 'Night', festival: null }), 'festival 6 → unknown');
  assert.equal(C.describeChange(before, before), 'no change');
});

test('toProperties builds the Notion payload', () => {
  assert.deepEqual(C.toProperties({ day: 'Day 2', time: 'Morning', festival: 5, lastChange: 'x' }), {
    'In-world day': { rich_text: [{ type: 'text', text: { content: 'Day 2' } }] },
    'Time of day': { select: { name: 'Morning' } },
    'Festival days remaining': { number: 5 },
    'Last change': { rich_text: [{ type: 'text', text: { content: 'x' } }] },
  });
});

test('toProperties rejects bad values', () => {
  const ok = { day: '', time: 'Night', festival: null, lastChange: '' };
  assert.deepEqual(C.toProperties(ok)['In-world day'], { rich_text: [] });
  assert.throws(() => C.toProperties({ ...ok, time: 'Noon' }), /time of day/);
  assert.throws(() => C.toProperties({ ...ok, festival: -1 }), /whole number/);
  assert.throws(() => C.toProperties({ ...ok, festival: 1.5 }), /whole number/);
  assert.throws(() => C.toProperties({ ...ok, festival: NaN }), /whole number/);
});

test('festivalMentions finds countdown sentences only', () => {
  assert.deepEqual(C.festivalMentions('Intro. The festival was six days away on the morning before this stakeout. No dawn is confirmed.'),
    [{ sentence: 'The festival was six days away on the morning before this stakeout.', days: 6 }]);
  assert.deepEqual(C.festivalMentions('Lanterns for the festival. Two days of rain.'), []);
});

function fakeClient(pages) {
  const calls = [];
  return {
    calls,
    getPage: async () => { calls.push('get'); return pages.shift(); },
    request: async (m, path) => { calls.push(`${m} ${path}`); return {}; },
  };
}
const shown = () => C.parseClock(clockPage());
const next = { day: 'Day 2', time: 'Morning', festival: 5, lastChange: 'Advanced one day (HUD): festival 6 → 5' };

test('saveClock re-reads, writes, reads back and reports saved', async () => {
  const after = clockPage({ day: 'Day 2', time: 'Morning', festival: 5, change: next.lastChange, edited: '2026-11-28T21:00:00.000Z' });
  const client = fakeClient([clockPage(), after]);
  const r = await C.saveClock(client, shown(), next);
  assert.equal(r.status, 'saved');
  assert.equal(r.current.festival, 5);
  assert.deepEqual(client.calls, ['get', `PATCH pages/${C.CLOCK_ROW_ID}`, 'get']);
});

test('saveClock stops on a conflict and writes nothing', async () => {
  const client = fakeClient([clockPage({ festival: 4, edited: '2026-11-28T20:45:00.000Z' })]);
  const r = await C.saveClock(client, shown(), next);
  assert.equal(r.status, 'conflict');
  assert.equal(r.current.festival, 4);
  assert.deepEqual(client.calls, ['get']);
});

test('saveClock catches a same-minute edit by comparing values', async () => {
  const client = fakeClient([clockPage({ festival: 4 })]);
  assert.equal((await C.saveClock(client, shown(), next)).status, 'conflict');
});

test('saveClock reports a read-back mismatch', async () => {
  const client = fakeClient([clockPage(), clockPage()]);
  assert.equal((await C.saveClock(client, shown(), next)).status, 'mismatch');
});

test('saveClock refuses any other row', async () => {
  await assert.rejects(C.saveClock(fakeClient([]), { ...shown(), id: 'other' }, next), /Refusing/);
});
