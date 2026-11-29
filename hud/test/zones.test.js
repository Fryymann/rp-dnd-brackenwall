'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Z = require('../lib/zones.js');

global.window = {};
require('../data/zones.js');
const zones = window.BW_ZONES;
delete global.window;
const coords = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'DM-Only', 'A-v4-street-atlas.coords.json'), 'utf8'));

const WQ = 'BW-N31-01';
const snap = (o) => JSON.stringify(o);

test('every pin, ring position and the square match Codex’s coords file; no invented IDs', () => {
  assert.deepEqual(Z.validatePins(zones, coords), []);
});

test('the data catches an invented ID or a moved pin', () => {
  const bad = JSON.parse(JSON.stringify(zones));
  bad.locations['BW-X99-99'] = { name: 'Invented', zone: 'red', ritual: null, crossLinks: [] };
  bad.ring.pins[WQ].x += 5;
  const problems = Z.validatePins(bad, coords);
  assert.equal(problems.length, 2);
  assert.match(problems.join(' '), /BW-X99-99/);
  assert.match(problems.join(' '), /ring pin BW-N31-01/);
});

test('zone colors: Drawhouses amber, transfer blue, West Quay red, Stephen gray', () => {
  const z = (id) => zones.locations[id].zone;
  assert.deepEqual(['BW-N17-01', 'BW-S47-10'].map(z), ['amber', 'amber']);
  assert.deepEqual(['J', 'river-landing', 'BW-N40-02'].map(z), ['blue', 'blue', 'blue']);
  assert.equal(z(WQ), 'red');
  assert.equal(z('BW-S42-09'), 'gray');
  assert.ok(zones.zones.ritual);
});

test('river landing has no pin, and the warehouse is a scene map, not a building', () => {
  assert.equal(zones.locations['river-landing'].pin, null);
  assert.equal(zones.locations.J.pin, 'map');
});

test('the initial live scene is West Quay at night, combat active, Ryan pending', () => {
  const s = Z.zoneDefaultState(zones);
  assert.deepEqual(s.live, { location: WQ, view: 'night', combat: { active: true, pending: 'Ryan' } });
  assert.equal(s.sel, WQ);
});

test('nothing starts resolved: no beat done, no clue found, no entrance, no connection', () => {
  const s = Z.zoneDefaultState(zones);
  for (const b of ['search', 'question', 'slip']) assert.equal(Z.zoneBeatDone(s, zones, WQ, b), false);
  assert.deepEqual(Z.zoneTracker(zones, s, WQ), { entrance: false, found: 0, understood: 0, total: 3 });
  assert.equal(Z.zoneLoc(s, WQ).what, '');
});

test('marking the slip found does not mark the necromancy connection understood', () => {
  let s = Z.zoneDefaultState(zones);
  s = Z.zoneSetBeat(s, zones, WQ, 'slip', true);
  assert.equal(Z.zoneBeatDone(s, zones, WQ, 'slip'), true);
  assert.deepEqual(Z.zoneLoc(s, WQ).clues.slip, { found: true, understood: false });
  const t = Z.zoneTracker(zones, s, WQ);
  assert.equal(t.found, 1);
  assert.equal(t.understood, 0);
  assert.equal(t.entrance, false);
});

test('the three tracked things are independent', () => {
  let s = Z.zoneDefaultState(zones);
  s = Z.zoneSetEntrance(s, WQ, true);
  assert.deepEqual(Z.zoneTracker(zones, s, WQ), { entrance: true, found: 0, understood: 0, total: 3 });
  s = Z.zoneSetClueFound(s, WQ, 'slip', true);
  assert.deepEqual(Z.zoneTracker(zones, s, WQ), { entrance: true, found: 1, understood: 0, total: 3 });
  s = Z.zoneSetClueUnderstood(s, WQ, 'slip', true);
  assert.deepEqual(Z.zoneTracker(zones, s, WQ), { entrance: true, found: 1, understood: 1, total: 3 });
});

test('a connection cannot be understood before the clue is found, and un-finding clears it', () => {
  let s = Z.zoneDefaultState(zones);
  assert.equal(snap(Z.zoneSetClueUnderstood(s, WQ, 'slip', true)), snap(s));
  s = Z.zoneSetClueFound(s, WQ, 'slip', true);
  s = Z.zoneSetClueUnderstood(s, WQ, 'slip', true);
  s = Z.zoneSetClueFound(s, WQ, 'slip', false);
  assert.deepEqual(Z.zoneLoc(s, WQ).clues.slip, { found: false, understood: false });
});

test('searching and questioning are separate beats from finding the slip', () => {
  let s = Z.zoneDefaultState(zones);
  s = Z.zoneSetBeat(s, zones, WQ, 'search', true);
  assert.equal(Z.zoneBeatDone(s, zones, WQ, 'search'), true);
  assert.equal(Z.zoneBeatDone(s, zones, WQ, 'question'), false);
  assert.equal(Z.zoneBeatDone(s, zones, WQ, 'slip'), false);
  assert.equal(Z.zoneTracker(zones, s, WQ).found, 0);
});

test('Day / Night is a view only: it keeps beats, flags and combat, and needs no clock', () => {
  let s = Z.zoneDefaultState(zones);
  s = Z.zoneSetBeat(s, zones, WQ, 'slip', true);
  s = Z.zoneSetEntrance(s, WQ, true);
  const before = snap({ ...s, locs: { [WQ]: { ...s.locs[WQ], view: undefined } } });
  const day = Z.zoneSetView(s, WQ, 'day');
  assert.equal(Z.zoneLoc(day, WQ).view, 'day');
  assert.equal(snap({ ...day, locs: { [WQ]: { ...day.locs[WQ], view: undefined } } }), before);
  assert.deepEqual(day.live.combat, { active: true, pending: 'Ryan' });
  assert.throws(() => Z.zoneSetView(s, WQ, 'dusk'), /Unknown view/);
});

test('resume opens the live scene at night without resetting what was recorded', () => {
  let s = Z.zoneDefaultState(zones);
  s = Z.zoneSetBeat(s, zones, WQ, 'search', true);
  s = Z.zoneSetWhat(s, WQ, 'Reached the contact.');
  s = Z.zoneSetView(s, WQ, 'day');
  s = Z.zoneSelect(s, 'BW-N40-02');
  s = Z.zoneResume(s);
  assert.equal(s.sel, WQ);
  assert.equal(Z.zoneLoc(s, WQ).view, 'night');
  assert.equal(Z.zoneBeatDone(s, zones, WQ, 'search'), true);
  assert.equal(Z.zoneLoc(s, WQ).what, 'Reached the contact.');
  assert.deepEqual(s.live.combat, { active: true, pending: 'Ryan' });
});

test('combat state can be changed and the live scene unpinned or re-pinned', () => {
  let s = Z.zoneDefaultState(zones);
  s = Z.zoneSetCombat(s, { pending: 'Josh' });
  assert.deepEqual(s.live.combat, { active: true, pending: 'Josh' });
  s = Z.zoneSetCombat(s, { active: false });
  assert.equal(s.live.combat.active, false);
  s = Z.zoneUnpinLive(s);
  assert.equal(s.live, null);
  assert.equal(Z.zoneResume(s), s);
  assert.equal(Z.zonePinLive(s, 'BW-N40-02', 'day').live.location, 'BW-N40-02');
});

test('Stephen’s lead cannot be cleared until both checks are made, and un-checking reopens it', () => {
  const S = 'BW-S42-09';
  let s = Z.zoneDefaultState(zones);
  assert.equal(Z.zoneLoc(s, S).cleared, false);
  s = Z.zoneSetCheck(s, S, 'booking', true);
  assert.equal(Z.zoneLoc(Z.zoneSetCleared(s, zones, S, true), S).cleared, false);
  s = Z.zoneSetCheck(s, S, 'witness', true);
  s = Z.zoneSetCleared(s, zones, S, true);
  assert.equal(Z.zoneLoc(s, S).cleared, true);
  s = Z.zoneSetCheck(s, S, 'booking', false);
  assert.equal(Z.zoneLoc(s, S).cleared, false);
});

test('cross-links connect West Quay, Carters’ Hall and Stephen both ways', () => {
  const ids = (id) => Z.zoneCrossLinks(zones, id).map((x) => x.id).sort();
  assert.deepEqual(ids(WQ), ['BW-N40-02', 'BW-S42-09']);
  assert.deepEqual(ids('BW-N40-02'), [WQ, 'BW-S42-09']);
  assert.deepEqual(ids('BW-S42-09'), [WQ, 'BW-N40-02']);
  for (const l of Object.values(zones.locations)) for (const c of Object.values(l.clues || {})) for (const p of c.points) if (p.to) assert.ok(zones.locations[p.to], `${p.to} is not a location`);
  for (const v of zones.locations['BW-S42-09'].lead.verify) assert.ok(zones.locations[v.to]);
});

test('Stephen’s card has “why” and “verify” side by side and starts open', () => {
  const lead = zones.locations['BW-S42-09'].lead;
  assert.ok(lead.why.length >= 2 && lead.verify.length === 2);
  assert.match(lead.status, /^Open/);
  assert.match(lead.title, /wagon 4/);
  assert.ok(lead.verify.some((v) => /dated booking/i.test(v.text)) && lead.verify.some((v) => /yard witness/i.test(v.text)));
});

test('the six ritual sites each have a surface card; only West Quay has a below card so far', () => {
  const sites = Z.ritualSites(zones);
  assert.equal(sites.length, 6);
  assert.deepEqual(sites.map((s) => s.position), ['Northwest', 'North', 'Northeast', 'Southeast', 'South', 'Southwest']);
  for (const s of sites) assert.ok(s.surface && s.surface.text, `${s.name} has no surface card`);
  assert.deepEqual(sites.filter((s) => s.hasBelow).map((s) => s.id), [WQ]);
});

test('chamber details and the ring overlay are DM-only', () => {
  assert.equal(zones.ring.vis, 'dm-only');
  for (const s of Z.ritualSites(zones)) {
    assert.equal(s.surface.vis, 'dm-only');
    if (s.below) assert.equal(s.below.vis, 'dm-only');
  }
  assert.equal(zones.locations[WQ].below.vis, 'dm-only');
});

test('chambers are not joined by walkable tunnels', () => {
  assert.match(zones.ring.note, /not joined by walkable tunnels/);
  assert.ok(zones.locations[WQ].below.known.some((k) => /not joined by walkable tunnels/.test(k.text)));
});

test('every content item has a source tag', () => {
  const ok = (s) => s === 'ian' || s === 'proposed' || /^notion:\w+$/.test(s);
  const bad = [];
  (function walk(o, p) {
    if (Array.isArray(o)) return o.forEach((x, i) => walk(x, `${p}[${i}]`));
    if (o && typeof o === 'object') {
      if ('src' in o && !ok(o.src)) bad.push(`${p}.src=${o.src}`);
      if (typeof o.text === 'string' && !('src' in o)) bad.push(`${p} has text but no src`);
      for (const [k, v] of Object.entries(o)) walk(v, `${p}.${k}`);
    }
  })(zones.locations, 'locations');
  assert.deepEqual(bad, []);
});

test('the ring geometry has six points and a closed path', () => {
  const g = Z.ringGeometry(zones);
  assert.equal(g.pts.length, 6);
  assert.match(g.ringPath, /^M.*Z$/);
});

test('saved state is validated: bad JSON, wrong version and unknown ids fall back safely', () => {
  const d = Z.zoneDefaultState(zones);
  assert.deepEqual(Z.parseZoneState('not json', zones), d);
  assert.deepEqual(Z.parseZoneState('{"v":2}', zones), d);
  const s = Z.parseZoneState(JSON.stringify({ v: 1, live: null, sel: 'BW-NOPE', site: 'BW-S55-05', face: 'below', locs: { [WQ]: { what: 'ok' }, 'BW-NOPE': { what: 'x' } } }), zones);
  assert.equal(s.live, null);
  assert.equal(s.sel, WQ);
  assert.equal(s.site, 'BW-S55-05');
  assert.equal(s.face, 'below');
  assert.deepEqual(Object.keys(s.locs), [WQ]);
});

test('these state functions never import the Notion client or the clock', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'zones.js'), 'utf8');
  assert.doesNotMatch(src, /makeClient|saveClock|CLOCK_ROW|fetch\(|localStorage|\.request\(/);
});
