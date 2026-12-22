// Milestone 3: who may open what, sign-ins, the event log, the clock, and the player-safe view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { allowed, levelFor, moved } from '../src/lib/access.js';
import { clockOf, minuteOf } from '../src/lib/clock.js';
import { openAuth, AuthError, checkPassword, hashPassword } from '../src/lib/server/auth.js';
import { openEvents, BadEvent } from '../src/lib/server/events.js';
import { playerView, secretStrings } from '../src/lib/server/projection.js';
import { loadContent } from '../src/lib/content/load.js';

const DM = { role: 'dm', name: 'DM' };
const PLAYER = { role: 'player', name: 'Josh' };

test('deny by default: unknown paths are DM only', () => {
  for (const p of ['/', '/discoveries', '/map', '/api/core', '/api/events', '/api/stream', '/api/state', '/api/party-location', '/binder/anything', '/playground', '/api/player']) {
    assert.equal(levelFor(p), 'dm', p);
    assert.equal(allowed(p, null), false, `${p} signed out`);
    assert.equal(allowed(p, PLAYER), false, `${p} as a player`);
    assert.equal(allowed(p, DM), true, `${p} as the DM`);
  }
});

test('open paths: sign-in, the player view, health, built assets', () => {
  for (const p of ['/login', '/logout', '/play', '/play/x', '/api/play/state', '/api/play/stream', '/api/health', '/_app/immutable/x.js', '/manifest.webmanifest', '/favicon.svg']) {
    assert.equal(allowed(p, null), true, p);
  }
});

test('the table display is open unless BW_OPEN_DISPLAY=0', () => {
  assert.equal(allowed('/display', null), true);
  assert.equal(allowed('/display/map.png', null, { openDisplay: false }), false);
  assert.equal(allowed('/display', PLAYER, { openDisplay: false }), false);
  assert.equal(allowed('/display', DM, { openDisplay: false }), true);
  assert.equal(moved('/player'), '/display');
  assert.equal(moved('/display'), null);
});

test('on a public address the player view needs a sign-in too', () => {
  for (const p of ['/play', '/api/play/state', '/api/play/stream']) {
    assert.equal(allowed(p, null, { openPlay: false }), false, p);
    assert.equal(allowed(p, PLAYER, { openPlay: false }), true, p);
    assert.equal(allowed(p, DM, { openPlay: false }), true, p);
  }
  assert.equal(allowed('/tracker', PLAYER, { openPlay: false }), false);
  assert.equal(allowed('/login', null, { openPlay: false }), true);
});

test('clock: labels, days to the bell, reading typed times', () => {
  assert.equal(clockOf(minuteOf(12, '9:40 pm')).label, 'Day 12 · 9:40 pm');
  assert.equal(minuteOf(1, '12:00 am'), 0);
  assert.equal(minuteOf(1, '12:30 pm'), 750);
  assert.equal(minuteOf(2, '21:40'), 1440 + 21 * 60 + 40);
  for (const bad of ['13:00 pm', '9:61', 'soon', '']) assert.equal(minuteOf(1, bad), null, bad);
  assert.equal(minuteOf(0, '1:00'), null);
  const bell = minuteOf(16, '12:00 am');
  assert.equal(clockOf(minuteOf(12, '9:40 pm'), bell).bellLabel, '4 days to the bell');
  assert.equal(clockOf(minuteOf(15, '1:00 am'), bell).bellLabel, '1 day to the bell');
  assert.equal(clockOf(bell, bell).bellLabel, 'the bell has rung');
});

test('player passwords can be required to be longer', () => {
  const a = openAuth(new DatabaseSync(':memory:'), { minPassword: 8 });
  assert.throws(() => a.addPlayer({ name: 'Ryan', password: 'abcdefg' }), /at least 8/);
  a.addPlayer({ name: 'Ryan', password: 'abcdefgh' });
});

function auth(t = { now: 1_000_000 }) {
  return { t, a: openAuth(new DatabaseSync(':memory:'), { now: () => t.now }) };
}

test('passwords are stored hashed and checked', () => {
  const h = hashPassword('lamplight');
  assert.ok(!h.includes('lamplight'));
  assert.equal(checkPassword('lamplight', h), true);
  assert.equal(checkPassword('lamplighT', h), false);
});

test('sign-in: the DM from the password setting, tokens, sign-out everywhere', () => {
  const { a } = auth();
  assert.equal(a.hasDm(), false);
  a.ensureDm('first');
  const { token, account } = a.signIn('DM', 'first');
  assert.equal(account.role, 'dm');
  assert.equal(a.accountFor(token).role, 'dm');
  assert.equal(a.accountFor('made-up'), null);
  a.ensureDm('second'); // a changed setting changes the password
  assert.throws(() => a.signIn('DM', 'first', 'b'), AuthError);
  a.signIn('DM', 'second', 'b');
  a.signOutEverywhere();
  assert.equal(a.accountFor(token), null);
});

test('sign-in: five wrong tries a minute lock that address out', () => {
  const { t, a } = auth();
  a.ensureDm('right');
  for (let i = 0; i < 5; i++) assert.throws(() => a.signIn('DM', 'wrong', 'phone'), /do not match/);
  assert.throws(() => a.signIn('DM', 'right', 'phone'), /Too many/);
  a.signIn('DM', 'right', 'laptop'); // another address is not locked
  t.now += 61_000;
  a.signIn('DM', 'right', 'phone');
});

test('sign-ins expire and players are optional extras', () => {
  const { t, a } = auth();
  a.ensureDm('x1234');
  a.addPlayer({ name: 'Josh', password: 'abcd', character: 'Merriweather' });
  assert.throws(() => a.addPlayer({ name: 'Josh', password: 'abcd' }), AuthError);
  assert.throws(() => a.addPlayer({ name: 'Ryan', password: 'ab' }), AuthError);
  const { token, account } = a.signIn('Josh', 'abcd');
  assert.deepEqual([account.role, account.character], ['player', 'Merriweather']);
  t.now += 181 * 86_400_000;
  assert.equal(a.accountFor(token), null);
  a.removePlayer(account.id);
  assert.equal(a.players().length, 0);
});

function log(t = { now: 5 }) {
  return openEvents(new DatabaseSync(':memory:'), { now: () => t.now });
}
const ctx = { known: (id) => id.startsWith('X-'), name: (id) => `name of ${id}` };

test('events: state is replayed from an append-only log', () => {
  const e = log();
  e.append('clock.set', { minute: minuteOf(12, '9:40 pm') });
  e.append('clock.advance', { minutes: 60, why: 'short rest' });
  e.append('bell.set', { minute: minuteOf(16, '12:00 am') });
  e.append('party.move', { scale: 'crawl', place: 'X-ROOM' }, { ctx });
  e.append('fog.set', { place: 'X-ROOM', state: 'entered' }, { ctx });
  e.append('tick.set', { record: 'X-ROOM', tick: 'looted', on: true }, { ctx });
  const s = e.state();
  assert.equal(s.clock.label, 'Day 12 · 10:40 pm');
  assert.equal(s.clock.bellLabel, '4 days to the bell');
  assert.deepEqual(s.party, { scale: 'crawl', place: 'X-ROOM' });
  assert.equal(s.fog['X-ROOM'], 'entered');
  assert.ok(s.ticks['X-ROOM'].looted);
  assert.equal(e.recent(2, ctx)[0].text, 'name of X-ROOM looted');
});

test('events: bad events are refused and change nothing', () => {
  const e = log();
  for (const [type, data] of [['nope', {}], ['clock.set', { minute: -1 }], ['clock.advance', { minutes: 0 }], ['party.move', { scale: 'crawl', place: 'Y-GONE' }], ['fog.set', { place: 'X-A', state: 'lit' }], ['tick.set', { record: 'X-A', tick: 'done' }]]) {
    assert.throws(() => e.append(type, data, { ctx }), BadEvent, type);
  }
  assert.equal(e.seq(), 0);
});

test('events: undo cancels the newest live event, one at a time, and is itself logged', () => {
  const e = log();
  e.append('clock.set', { minute: 100 });
  e.append('clock.advance', { minutes: 10 });
  e.append('clock.advance', { minutes: 20 });
  assert.equal(e.undo().data.minutes, 20);
  assert.equal(e.state().minute, 110);
  assert.equal(e.undo().data.minutes, 10);
  assert.equal(e.state().minute, 100);
  assert.equal(e.seq(), 5, 'undos are appended, nothing is deleted');
  assert.equal(e.undo().type, 'clock.set');
  assert.equal(e.undo(), null);
});

test('events survive a restart (the log is in the database file)', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'bw-ev-'));
  const file = join(dir, 'x.db');
  const a = new DatabaseSync(file);
  openEvents(a).append('clock.set', { minute: 777 });
  a.close();
  const b = new DatabaseSync(file);
  assert.equal(openEvents(b).state().minute, 777);
  b.close();
  rmSync(dir, { recursive: true });
});

test('player view: allowlisted fields only, fogged places only', () => {
  const content = loadContent(join(import.meta.dirname, '../../content'), { samples: true });
  const seen = content.index.get('SM-F1-R01');
  const bare = content.index.get('SM-F1-R02');
  assert.ok(seen.record.player?.name && !bare.record.player, 'one room with a player block, one without');
  const view = playerView({
    state: { fog: { 'SM-F1-R01': 'entered', 'SM-F1-R02': 'entered' }, clock: clockOf(100) },
    content, party: { x: 0.5, y: 0.25, label: 'The quay', secret: 'x' }, account: DM,
  });
  assert.deepEqual(Object.keys(view).sort(), ['clock', 'display', 'district', 'fight', 'party', 'places', 'risk', 'you']);
  assert.equal(view.display, 'city');
  assert.equal(view.district, null);
  assert.deepEqual(view.party, { x: 0.5, y: 0.25, label: 'The quay' });
  assert.equal(view.you, null, 'the DM account is never named to players');
  assert.deepEqual(view.places, [{ id: 'SM-F1-R01', fog: 'entered', name: 'Burned mill', what: 'The open, burned ground floor.' }], 'a room with no player block is not shown, even when entered');
  assert.ok(!JSON.stringify(view).includes(bare.record.name));
  for (const p of view.places) for (const k of Object.keys(p)) assert.ok(['id', 'fog', 'name', 'what'].includes(k), k);
});

test('leak test: with every place seen, no DM-only text reaches the player view', () => {
  const content = loadContent(join(import.meta.dirname, '../../content'), { samples: true });
  const fog = Object.fromEntries(content.byType.place.map((p) => [p.id, 'entered']));
  const view = JSON.stringify(playerView({ state: { fog, clock: clockOf(0) }, content, party: { x: 0, y: 0 }, account: PLAYER }));
  const secrets = secretStrings(content);
  assert.ok(secrets.length > 20, `found ${secrets.length} DM-only strings to look for`);
  const leaked = secrets.filter((s) => view.includes(s));
  assert.deepEqual(leaked, []);
});
