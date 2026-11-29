'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSnapshot } = require('../lib/snapshot.js');
const N = require('../lib/notion.js');
const { clockPage } = require('./helpers.js');

const sources = { pages: [{ key: 'a', id: 'aaaa', title: 'Page A' }, { key: 'b', id: 'bbbb', title: 'Page B' }] };

function client({ failB = false, failClock = false } = {}) {
  return {
    getPage: async (id) => {
      if (id === N.CLOCK_ROW_ID) { if (failClock) throw new Error('clock gone'); return clockPage(); }
      if (id === 'bbbb' && failB) throw new Error('Notion 404 object_not_found');
      return { id, last_edited_time: '2026-11-28T10:00:00.000Z' };
    },
    fetchTree: async (id, step) => { step(); return [{ id: id + '-1', type: 'paragraph', rich: [], children: [] }]; },
  };
}

test('buildSnapshot loads every page and the clock', async () => {
  const progress = [];
  const s = await buildSnapshot(client(), sources, { now: () => new Date('2026-11-28T12:00:00Z'), onProgress: (p) => progress.push(p.steps) });
  assert.equal(s.builtAt, '2026-11-28T12:00:00.000Z');
  assert.deepEqual(Object.keys(s.pages), ['a', 'b']);
  assert.equal(s.pages.a.url, 'https://app.notion.com/p/aaaa');
  assert.equal(s.pages.a.title, 'Page A');
  assert.equal(s.pages.a.lastEdited, '2026-11-28T10:00:00.000Z');
  assert.equal(s.clock.festival, 6);
  assert.deepEqual(s.errors, []);
  assert.deepEqual(progress, [1, 2, 3, 4, 5]);
});

test('buildSnapshot records a failed page and carries on', async () => {
  const s = await buildSnapshot(client({ failB: true }), sources);
  assert.deepEqual(Object.keys(s.pages), ['a']);
  assert.deepEqual(s.errors, [{ key: 'b', title: 'Page B', message: 'Notion 404 object_not_found' }]);
  assert.equal(s.clock.festival, 6);
});

test('buildSnapshot records a failed clock', async () => {
  const s = await buildSnapshot(client({ failClock: true }), sources);
  assert.equal(s.clock, null);
  assert.deepEqual(s.errors, [{ key: 'clock', title: 'Campaign clock', message: 'clock gone' }]);
});

test('buildSnapshot loads encounters when configured', async () => {
  const c = client();
  c.queryDatabase = async (id, step) => { step(); return []; };
  const s = await buildSnapshot(c, Object.assign({ encounters: { db: 'e'.repeat(32) } }, sources));
  assert.deepEqual(s.encounters, { url: 'https://app.notion.com/p/' + 'e'.repeat(32), cards: [] });
});

test('buildSnapshot records a failed encounters load', async () => {
  const c = client();
  c.queryDatabase = async () => { throw new Error('Notion 404 object_not_found'); };
  const s = await buildSnapshot(c, Object.assign({ encounters: { db: 'e'.repeat(32) } }, sources));
  assert.equal(s.encounters, null);
  assert.deepEqual(s.errors, [{ key: 'encounters', title: 'City encounters', message: 'Notion 404 object_not_found' }]);
});

test('buildSnapshot loads custom cards when a database is configured, reusing previous text', async () => {
  const c = client();
  c.queryDatabase = async (id, step) => { step(); return []; };
  const s = await buildSnapshot(c, Object.assign({ cards: { db: 'f'.repeat(32) } }, sources), { previous: { cards: { cards: [] } } });
  assert.deepEqual(s.cards, { url: 'https://app.notion.com/p/' + 'f'.repeat(32), cards: [], fetched: 0 });
});

test('buildSnapshot skips custom cards while no database is configured', async () => {
  const s = await buildSnapshot(client(), Object.assign({ cards: { db: null } }, sources));
  assert.equal(s.cards, null);
  assert.deepEqual(s.errors, []);
});

test('buildSnapshot loads collateral damage when a database is configured', async () => {
  const c = Object.assign(client(), { queryDatabase: async () => [] });
  const s = await buildSnapshot(c, Object.assign({ damage: { db: 'd'.repeat(32) } }, sources));
  assert.deepEqual(s.damage, { url: 'https://app.notion.com/p/' + 'd'.repeat(32), incidents: [], savedAt: null });
});

test('a collateral damage failure is recorded and the rest still loads', async () => {
  const c = Object.assign(client(), { queryDatabase: async () => { throw new Error('Notion 404 object_not_found'); } });
  const s = await buildSnapshot(c, Object.assign({ damage: { db: 'd'.repeat(32) } }, sources));
  assert.equal(s.damage, null);
  assert.deepEqual(s.errors.map((e) => e.key), ['damage']);
  assert.deepEqual(Object.keys(s.pages), ['a', 'b']);
});
