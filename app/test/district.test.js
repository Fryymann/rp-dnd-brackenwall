// Milestone 8: the East Ward district map, drawn from the atlas, and the player-safe copy of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadContent } from '../src/lib/content/load.js';
import { districtGeometry, districtRecords, parseAtlasSvg } from '../src/lib/server/district.js';
import { openEvents } from '../src/lib/server/events.js';
import { playerView, secretStrings, shownDistrict } from '../src/lib/server/projection.js';
import { binderRoll } from '../src/lib/server/binder.js';
import { clockOf } from '../src/lib/clock.js';

const root = join(import.meta.dirname, '../..');
const content = loadContent(join(root, 'content'), { samples: true });
const atlas = JSON.parse(readFileSync(join(root, 'assets/DM-Only/A-v4-street-atlas.coords.json'), 'utf8'));
const svg = parseAtlasSvg(readFileSync(join(root, 'assets/Working/A-v4-street-atlas.svg'), 'utf8'));
const recs = districtRecords(content, 'EW');
const geo = districtGeometry(atlas, svg, { blocks: recs.district.shape.atlasBlocks, streets: recs.streets.map((s) => s.shape.atlasStreet) });
const districtMap = (id) => (id === 'EW' ? { geo, recs } : null);
const PLAYER = { role: 'player', name: 'Josh', character: 'Barklar' };

test('footprints land on their doors: the SVG transform is read, not guessed', () => {
  assert.equal(svg.footprints.size, atlas.buildings.length);
  const hall = atlas.buildings.find((b) => b.id === 'BW-N40-02');
  const pts = svg.footprints.get('BW-N40-02');
  const near = Math.min(...pts.map(([x, y]) => Math.hypot(x - hall.entrance_px[0], y - hall.entrance_px[1])));
  assert.ok(near < 12, `Carters' Hall footprint is ${near.toFixed(1)} px from its door`);
});

test('the ward: 21 blocks, every prepared door drawn, ten streets named and labelled', () => {
  assert.equal(recs.district.shape.atlasBlocks.length, 21);
  assert.ok(geo.buildings.length > 150 && geo.buildings.length < 230, `${geo.buildings.length} buildings`);
  const drawn = new Set(geo.buildings.map((b) => b.id));
  for (const p of recs.places) assert.ok(drawn.has(p.shape.atlas), `${p.name} (${p.id}) is drawn`);
  assert.equal(recs.places.filter((p) => p.kind === 'building').length, 23, 'the 22 venues of the ward plan and The Honest Hem');
  assert.equal(recs.streets.length, 10);
  for (const s of geo.streets) {
    assert.ok(s.segs.length >= 3, `${s.id} has a line`);
    const { x, y } = s.label;
    assert.ok(x > geo.view.x && x < geo.view.x + geo.view.w && y > geo.view.y && y < geo.view.y + geo.view.h, `${s.id} label inside the view`);
    assert.ok(Math.abs(s.label.angle) <= 90, 'never upside down');
  }
  const days = recs.district.days.map((d) => d.left);
  assert.deepEqual(days, [5, 4, 3, 2, 1, 0]);
});

test('the table display shows the city until the DM switches it, and only to a known district', () => {
  const events = openEvents(new DatabaseSync(':memory:'));
  const ctx = { known: (id) => content.index.has(id), name: (id) => id };
  assert.deepEqual(events.state().display, { view: 'city' });
  events.append('display.set', { view: 'district', district: 'EW' }, { ctx });
  assert.deepEqual(events.state().display, { view: 'district', district: 'EW' });
  assert.throws(() => events.append('display.set', { view: 'district', district: 'NOPE' }, { ctx }), /Unknown district/);
  assert.throws(() => events.append('display.set', { view: 'map' }, { ctx }), /view is/);
  events.undo();
  assert.deepEqual(events.state().display, { view: 'city' });
});

test('players see footprints and streets, but no names until walked or seen', () => {
  const state = { fog: {}, clock: clockOf(0), display: { view: 'district', district: 'EW' }, party: null };
  const view = playerView({ state, content, account: PLAYER, districtMap });
  assert.equal(view.display, 'district');
  const d = view.district;
  assert.equal(d.name, 'East Ward');
  assert.deepEqual(d.marks, []);
  assert.ok(d.streets.every((s) => !('name' in s)), 'no street names yet');
  const json = JSON.stringify(d);
  for (const p of [...recs.places, ...recs.streets]) assert.ok(!json.includes(p.name), `${p.name} is not on the blank map`);
  for (const b of d.buildings) assert.deepEqual(Object.keys(b).sort(), ['c', 'id', 'pts']);
});

test('walking a street writes its name; seeing a door names it; the party shows where it is', () => {
  const state = { fog: { 'EW-ST-EASTGATE': 'entered', 'BW-N39-L01': 'peeked' }, clock: clockOf(0), display: { view: 'city' }, party: { scale: 'district', place: 'EW-ST-EASTGATE' } };
  const view = playerView({ state, content, account: PLAYER, districtMap });
  assert.equal(view.display, 'city', 'the table display still shows the city');
  assert.equal(view.district?.id, 'EW', 'but phones get the district the party is in');
  const named = view.district.streets.filter((s) => s.name).map((s) => s.name);
  assert.deepEqual(named, ['Eastgate Street']);
  assert.equal(view.district.marks.length, 1);
  const nail = geo.buildings.findIndex((b) => b.id === 'BW-N39-L01');
  assert.deepEqual({ ...view.district.marks[0], what: undefined }, { at: `b${nail}`, fog: 'peeked', kind: 'building', use: 'food', name: 'The Bent Nail', what: undefined });
  assert.ok(!/BW-N\d/.test(JSON.stringify(view)), 'no atlas addresses reach players');
  const label = geo.streets.find((s) => s.id === 'NR5').label;
  assert.deepEqual(view.district.party, { x: label.x, y: label.y });
});

test('leak test: the whole ward seen, on the table display, no DM-only text reaches players', () => {
  const fog = Object.fromEntries(content.byType.place.map((p) => [p.id, 'entered']));
  const state = { fog, clock: clockOf(0), display: { view: 'district', district: 'EW' }, party: { scale: 'district', place: 'BW-N40-02' } };
  const json = JSON.stringify(playerView({ state, content, account: PLAYER, districtMap }));
  const secrets = secretStrings(content);
  assert.deepEqual(secrets.filter((s) => json.includes(s)), []);
  for (const s of recs.streets) { assert.ok(!json.includes(s.what), `${s.name}: feel is DM-only`); for (const p of s.prompts) assert.ok(!json.includes(p)); }
  for (const p of recs.places) if (p.notes) assert.ok(!json.includes(p.notes), `${p.name}: notes are DM-only`);
  for (const b of atlas.buildings.filter((x) => x.name && recs.district.shape.atlasBlocks.includes(x.block_id))) {
    const known = recs.places.find((p) => p.id === b.id);
    if (!known) assert.ok(!json.includes(b.name), `atlas name ${b.name} stays DM-only`);
  }
});

test('which district a phone shows', () => {
  assert.equal(shownDistrict({ display: { view: 'district', district: 'EW' } }, content), 'EW');
  assert.equal(shownDistrict({ display: { view: 'city' }, party: { scale: 'district', place: 'BW-N56-06' } }, content), 'EW');
  assert.equal(shownDistrict({ display: { view: 'city' }, party: { scale: 'crawl', place: 'CH-F1-R01' } }, content), null);
  assert.equal(shownDistrict({ display: { view: 'city' }, party: null }, content), null);
});

test('knock: who answers a door with no card', () => {
  const r = binderRoll(content, 'knock', { district: 'EW' }, () => 0.5);
  assert.equal(r.table, 'T-EW-KNOCK');
  assert.deepEqual(r.dice, [11]);
  assert.equal(r.total, 11);
  assert.match(r.text, /drains sing/);
  assert.throws(() => binderRoll(content, 'knock', {}), /No table/);
  const t = content.index.get('T-EW-KNOCK').record;
  assert.equal(t.rows.length, 20);
});

test('every building has a type for the map colours; homes are homes on the players\u2019 map', () => {
  const uses = new Set(['shop', 'food', 'watch', 'healing', 'faith', 'travel', 'other']);
  for (const p of recs.places.filter((x) => x.kind === 'building')) assert.ok(uses.has(p.use), `${p.name} has a use`);
  const fog = Object.fromEntries(recs.places.map((p) => [p.id, 'peeked']));
  const view = playerView({ state: { fog, clock: clockOf(0), display: { view: 'district', district: 'EW' } }, content, account: PLAYER, districtMap });
  assert.equal(view.district.marks.length, recs.places.length, 'every building can be shown');
  assert.equal(view.district.marks.filter((m) => m.use === 'home').length, 2);
  assert.equal(view.district.marks.find((m) => m.name === 'Central Watch House').use, 'watch');
});

test('show or hide every building in one event, and one undo puts it back', () => {
  const events = openEvents(new DatabaseSync(':memory:'));
  const ctx = { known: (id) => content.index.has(id), name: (id) => id };
  const ids = recs.places.map((p) => p.id);
  events.append('fog.set', { place: 'BW-N39-L01', state: 'entered' }, { ctx });
  events.append('fog.bulk', { places: ids.filter((id) => id !== 'BW-N39-L01'), state: 'peeked' }, { ctx });
  assert.equal(Object.keys(events.state().fog).length, ids.length);
  assert.equal(events.state().fog['BW-N39-L01'], 'entered', 'what they have been inside stays entered');
  events.append('fog.bulk', { places: ids, state: 'unseen' }, { ctx });
  assert.deepEqual(events.state().fog, {});
  events.undo();
  assert.equal(Object.keys(events.state().fog).length, ids.length);
  assert.throws(() => events.append('fog.bulk', { places: ['NOPE'], state: 'peeked' }, { ctx }), /Unknown place/);
  assert.throws(() => events.append('fog.bulk', { places: [], state: 'peeked' }, { ctx }), /places is a list/);
});
