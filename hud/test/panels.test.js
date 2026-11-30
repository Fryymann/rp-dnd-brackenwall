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
  assert.deepEqual(P.filterCards(cards, 'RIVER').map((c) => c.kind), ['place notes']);
});

test('peopleCards come sorted A–Z by name', () => {
  const s2 = { pages: { npc: { title: 'NPC Cards', blocks: [h2('Pip Brindle'), p('a'), h2('Edrin Hale'), p('b'), h2('aldo'), p('c')] } } };
  assert.deepEqual(P.peopleCards(s2, sources).cards.map((c) => c.title), ['aldo', 'Edrin Hale', 'Pip Brindle']);
});

// A table node shaped like lib/blocks.js output: header row first.
const cell = (t) => [{ text: t, b: false, i: false, s: false, u: false, c: false, href: null }];
const tbl = (rows) => ({ id: 't', type: 'table', rich: [], header: true,
  children: rows.map((r, i) => ({ id: `tr${i}`, type: 'table_row', rich: [], children: [], cells: r.map(cell) })) });
const placeSources = Object.assign({}, sources, { panels: Object.assign({}, sources.panels, {
  places: [{ group: 'Places', slices: [{ page: 'run', heading: 'Sites' }, { page: 'run', heading: 'Geography' }] }],
  placeNameColumns: ['Public site', 'Established location / relationship'],
}) });
const placeSnap = { pages: { run: { title: 'Run Sheet', blocks: [
  h2('Sites'), p('DM only. Six sites.'),
  tbl([['Position', 'Public site', 'Address'], ['North', 'Brackenwall Public Library', 'BW-N04-02'], ['South', 'The Bent Nail; inn, Mara Venn', 'BW-L001']]),
  h2('Geography continuity'), p('river'),
] } } };

test('placeCards makes one card per table row, named from the name column, sorted A–Z ignoring “The”', () => {
  const cards = P.placeCards(placeSnap, placeSources);
  const places = cards.filter((c) => c.kind === 'place');
  assert.deepEqual(places.map((c) => c.title), ['The Bent Nail', 'Brackenwall Public Library']);
  const nail = places[0];
  assert.deepEqual(nail.blocks.map((b) => b.rich.map((r) => r.text).join('')),
    ['Position: South', 'Public site: The Bent Nail; inn, Mara Venn', 'Address: BW-L001']);
  assert.match(nail.text, /mara venn/);
  assert.equal(nail.section, 'Sites');
});

test('placeCards keeps the rest of each section as a place-notes card', () => {
  const notes = P.placeCards(placeSnap, placeSources).filter((c) => c.kind === 'place notes');
  assert.deepEqual(notes.map((c) => c.title), ['Sites', 'Geography continuity']);
  assert.deepEqual(notes[0].blocks.map((b) => b.type), ['paragraph']);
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
