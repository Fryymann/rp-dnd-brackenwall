'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../lib/panels.js');
const { h2, p } = require('./helpers.js');

const sources = {
  pages: [{ key: 'run', id: 'r1', title: 'Run Sheet' }, { key: 'npc', id: 'n1', title: 'NPC Cards' }],
  panels: {
    resume: [{ group: 'Now', slices: [{ page: 'run', heading: 'What happened' }] }],
    party: [],
    places: [{ group: 'Places', slices: [{ page: 'run', heading: 'Geography' }] }],
    clues: [],
    history: [{ group: 'All', slices: [{ page: 'run', whole: true }] }],
    time: { page: 'run', heading: 'What happened' },
    people: { page: 'npc', level: 2, exclude: ['Cast at a glance'] },
  },
  conflicts: [{ panel: 'people', match: 'Steven', note: 'n' }],
};
const snap = { pages: {
  run: { title: 'Run Sheet', blocks: [h2('What happened — Agnes'), p('stakeout'), h2('Geography continuity'), p('river')] },
  npc: { title: 'NPC Cards', stale: true, blocks: [h2('Cast at a glance'), p('list'), h2('Aldren Voss — mayor'), p('warm'), h2('Steven — Bandit'), p('enforcer')] },
} };

test('resolveSlice finds a section and links its page', () => {
  const s = P.resolveSlice(snap, { page: 'run', heading: 'What happened' }, sources);
  assert.equal(s.title, 'What happened — Agnes');
  assert.equal(s.url, 'https://app.notion.com/p/r1');
  assert.equal(s.missing, undefined);
  assert.equal(s.blocks.length, 1);
});

test('resolveSlice reports a missing section loudly', () => {
  assert.match(P.resolveSlice(snap, { page: 'run', heading: 'Gone' }, sources).missing, /Section not found in Run Sheet: “Gone”/);
});

test('resolveSlice reports a page that did not load', () => {
  assert.match(P.resolveSlice({ pages: {} }, { page: 'run', heading: 'x' }, sources).missing, /Page not loaded: Run Sheet/);
});

test('resolveSlice can take a whole page', () => {
  assert.equal(P.resolveSlice(snap, { page: 'run', whole: true }, sources).blocks.length, 4);
});

test('peopleCards makes one card per person, skips excluded sections and carries staleness', () => {
  const { cards } = P.peopleCards(snap, sources);
  assert.deepEqual(cards.map((c) => c.title), ['Aldren Voss — mayor', 'Steven — Bandit']);
  assert.equal(cards[0].stale, true);
});

test('filterCards matches every word anywhere in a card', () => {
  const cards = P.peopleCards(snap, sources).cards.concat(P.placeCards(snap, sources));
  assert.deepEqual(P.filterCards(cards, 'warm voss').map((c) => c.title), ['Aldren Voss — mayor']);
  assert.deepEqual(P.filterCards(cards, 'RIVER').map((c) => c.kind), ['place']);
});

test('conflictsFor returns the panel’s notes', () => {
  assert.deepEqual(P.conflictsFor(sources, 'people').map((c) => c.match), ['Steven']);
});

test('checkSlices lists found and missing slices', () => {
  const r = P.checkSlices(snap, sources);
  assert.deepEqual(r.missing, []);
  assert.ok(r.found.includes('people: 2 cards'));
  const r2 = P.checkSlices({ pages: { run: snap.pages.run } }, sources);
  assert.deepEqual(r2.missing, ['people: Page not loaded: NPC Cards']);
});
