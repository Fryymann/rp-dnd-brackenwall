// Checks the built app end to end with throwaway data: npm run build && npm run smoke
// It runs scripts/serve.mjs (what the Pi runs), signs in, and checks that DM pages and data stay
// behind the sign-in while the table display and player view stay open and carry no DM text.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { loadContent } from '../src/lib/content/load.js';
import { secretStrings } from '../src/lib/server/projection.js';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'bw-smoke-'));
const probe = createServer().listen(0, '127.0.0.1');
await once(probe, 'listening');
const { port } = probe.address();
probe.close();
const base = `http://127.0.0.1:${port}`;
const PASSWORD = 'smoke-test-password';
const API_KEY = 'smoke-test-api-key-'.padEnd(40, 'x');
let server = null;

async function start(script = 'scripts/serve.mjs', extra = {}) {
  server = spawn(process.execPath, [script], {
    cwd: app,
    env: { ...process.env, PORT: String(port), BW_HOST: '127.0.0.1', BW_DATA_DIR: dir, BW_DM_PASSWORD: PASSWORD, BW_OPEN_DISPLAY: '1', BW_API_KEYS: `ryan:${API_KEY}`, ...extra },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [said] = await once(server.stdout, 'data');
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${base}/api/health`); return String(said); } catch { await sleep(100); }
  }
  throw new Error('the server did not start');
}
async function kill() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const gone = once(server, 'exit');
  server.kill('SIGKILL');
  await gone;
}

let cookie = '';
const get = (path, headers = {}) => fetch(base + path, { headers: { cookie, ...headers }, redirect: 'manual' });
const postJson = (path, body, headers = {}) => fetch(base + path, {
  method: 'POST', redirect: 'manual', headers: { cookie, 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
});
async function signIn(name, password, origin = base) {
  const res = await fetch(`${base}/login`, {
    method: 'POST', redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded', origin, accept: 'text/html' },
    body: new URLSearchParams({ name, password }),
  });
  return { res, cookie: (res.headers.get('set-cookie') ?? '').split(';')[0] };
}

const DM_PATHS = ['/', '/place/BW-N40-02', '/map/EW', '/crawl/CH', '/crawl/CH/brief', '/crawl/CH/print', '/tracker', '/api/tracker/library', '/discoveries', '/map', '/api/core', '/api/state', '/api/stream', '/api/party-location', '/api/v1/characters'];
const OPEN_PATHS = ['/play', '/display', '/display/map.png', '/api/play/state', '/api/health', '/login', '/manifest.webmanifest'];

try {
  const said = await start();
  assert.ok(said.includes(`127.0.0.1:${port}`), `serve says where it listens: ${said}`);

  // Signed out: every DM path is refused, pages point to the sign-in.
  for (const p of DM_PATHS) assert.equal((await get(p)).status, 401, `${p} signed out`);
  const page = await get('/', { accept: 'text/html' });
  assert.match(await page.text(), /\/login\?next=%2F/);
  assert.equal((await postJson('/api/events', { type: 'clock.set', data: { minute: 5 } })).status, 401);
  assert.equal((await get('/player')).status, 308, 'the old player window moved');
  assert.equal((await get('/player')).headers.get('location'), '/display');

  // Open paths answer without a sign-in.
  for (const p of OPEN_PATHS) assert.equal((await get(p)).status, 200, `${p} is open`);
  const health = await (await get('/api/health')).json();
  assert.deepEqual([health.ok, health.hasDm, health.contentErrors], [true, true, 0]);

  // Sign-in: wrong password refused, cross-site form refused, right one sets an httpOnly cookie.
  assert.equal((await signIn('DM', 'nope')).res.status, 400);
  assert.equal((await signIn('DM', PASSWORD, 'http://elsewhere.example')).res.status, 403);
  const dm = await signIn('DM', PASSWORD);
  assert.equal(dm.res.status, 303);
  assert.match(dm.res.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(dm.res.headers.get('set-cookie'), /SameSite=Strict/i);
  cookie = dm.cookie;
  for (const p of DM_PATHS.filter((x) => x !== '/api/stream')) assert.equal((await get(p)).status, 200, `${p} as the DM`);
  assert.equal((await get('/')).headers.get('cache-control'), 'no-store');

  // Events: set the clock, refuse junk, refuse a form post, undo the newest only.
  const set = await postJson('/api/events', { type: 'clock.set', data: { minute: 11 * 1440 + 21 * 60 + 40 } });
  assert.equal(set.status, 200);
  assert.equal((await set.json()).state.clock.label, 'Day 12 · 9:40 pm');
  assert.equal((await postJson('/api/events', { type: 'clock.set', data: { minute: -4 } })).status, 400);
  assert.equal((await postJson('/api/events', '{')).status, 400);
  assert.ok([403, 415].includes((await postJson('/api/events', { type: 'clock.advance', data: { minutes: 60 } }, { 'content-type': 'text/plain' })).status), 'a form-style post is refused');
  const later = await (await postJson('/api/events', { type: 'clock.advance', data: { minutes: 60, why: 'short rest' } })).json();
  assert.equal(later.state.clock.time, '10:40 pm');
  assert.equal((await postJson('/api/events/undo', { seq: later.recent[1].seq })).status, 409, 'only the newest can be undone');
  const undone = await (await postJson('/api/events/undo', { seq: later.recent[0].seq })).json();
  assert.equal(undone.state.clock.time, '9:40 pm');

  // Live updates: the open player stream sends the clock, then the change.
  const ctrl = new AbortController();
  const live = await fetch(`${base}/api/play/stream`, { signal: ctrl.signal });
  assert.equal(live.headers.get('content-type'), 'text/event-stream');
  const reader = live.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  const until = async (re) => { while (!re.test(text)) { const { value, done } = await reader.read(); if (done) break; text += decoder.decode(value); } };
  await until(/"time":"9:40 pm"/);
  await postJson('/api/events', { type: 'clock.advance', data: { minutes: 10 } });
  await until(/"time":"9:50 pm"/);
  ctrl.abort();

  // The party marker reaches the open view; nothing but the point and label does.
  assert.equal((await postJson('/api/party-location', { x: 0.25, y: 0.75, label: 'The quay' })).status, 200);
  const shown = await (await fetch(`${base}/api/play/state`)).json();
  assert.deepEqual(shown, { party: { x: 0.25, y: 0.75, label: 'The quay' }, clock: { day: 12, time: '9:50 pm' }, places: [], risk: null, you: null, display: 'city', district: null, fight: null });

  // A player account: signs in, sees their name, still cannot open DM paths.
  assert.equal((await postJson('/api/accounts', { name: 'Josh', password: 'abcd', character: 'Merriweather' })).status, 200);
  const dmCookie = cookie;
  const josh = await signIn('Josh', 'abcd');
  assert.equal(josh.res.headers.get('location'), '/play');
  cookie = josh.cookie;
  for (const p of DM_PATHS) assert.equal((await get(p)).status, 401, `${p} as a player`);
  assert.deepEqual((await (await get('/api/play/state')).json()).you, { name: 'Josh', character: 'Merriweather' });
  cookie = dmCookie;

  // The versioned API: a key opens it from any site, the newest export comes back as exported, and
  // the key opens nothing else. The DM's on-hand characters are not in it.
  const api = (path, headers = {}) => fetch(base + path, { headers: { authorization: `Bearer ${API_KEY}`, ...headers } });
  assert.equal((await fetch(`${base}/api/v1/characters`, { headers: { authorization: 'Bearer nope' } })).status, 401);
  const { characters } = await (await api('/api/v1/characters')).json();
  assert.deepEqual(characters.map((c) => c.id).sort(), ['173864588', '174113810']);
  const sheet = await api('/api/v1/characters/173864588');
  assert.equal(sheet.status, 200);
  assert.equal(sheet.headers.get('access-control-allow-origin'), '*');
  assert.equal((await sheet.json()).characterId, '173864588');
  assert.equal((await api('/api/v1/characters/173864588', { 'if-none-match': sheet.headers.get('etag') })).status, 304);
  for (const id of ['173870453', '1', '..%2F..%2FAGENTS.md']) assert.equal((await api(`/api/v1/characters/${id}`)).status, 404, `${id} is not served`);
  assert.equal((await api('/api/core')).status, 401, 'an API key does not open DM data');
  const preflight = await fetch(`${base}/api/v1/characters`, { method: 'OPTIONS', headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/);

  // The tracker: a fight from the stat lines, a hit, the next turn, the end; an hour of rounds and a roll.
  assert.equal((await get('/tracker')).status, 200);
  const lib = await (await get('/api/tracker/library')).json();
  assert.ok(lib.statlines.some((l) => l.id === 'SL-VALE-CREWHAND'));
  let dmNow = await (await postJson('/api/tracker/start', { name: 'Crew', groups: [{ statline: 'SL-VALE-CREWHAND', count: 3 }] })).json();
  assert.equal(dmNow.state.fight.name, 'Crew');
  assert.ok(dmNow.members.length >= 2 && dmNow.state.fight.combatants.some((c) => c.key === 'P-MERRIWEATHER'), 'the party is in the fight');
  assert.equal((await postJson('/api/tracker/start', { name: 'Again', groups: [{ statline: 'SL-VALE-CREWHAND', count: 1 }] })).status, 409);
  const ev = (type, data) => postJson('/api/events', { type, data });
  assert.equal((await ev('fight.damage', { key: 'SL-VALE-CREWHAND', member: 2, amount: 7 })).status, 200);
  assert.equal((await ev('fight.damage', { key: 'SL-NOBODY', amount: 7 })).status, 400);
  assert.equal((await ev('fight.init', { key: 'P-BARKLAR', init: 17 })).status, 200);
  dmNow = await (await ev('fight.turn', { key: 'P-BARKLAR', round: 1 })).json();
  assert.equal(dmNow.state.fight.turn, 'P-BARKLAR');
  assert.equal(dmNow.state.fight.combatants.find((c) => c.key === 'SL-VALE-CREWHAND').members[2].damage, 7);
  dmNow = await (await postJson('/api/tracker/end', { loot: true })).json();
  assert.equal(dmNow.state.fight, null);
  assert.equal(dmNow.state.lastFight.name, 'Crew');
  for (let i = 0; i < 6; i++) dmNow = await (await ev('rounds.spend', { action: 'study' })).json();
  assert.equal(dmNow.state.rounds.prompt.why, 'hour');
  assert.deepEqual((await (await fetch(`${base}/api/play/state`)).json()).risk, { pool: 6, at: 6 }, 'the players see the risk pool');
  dmNow = await (await postJson('/api/tracker/wander', {})).json();
  assert.ok(dmNow.state.rounds.lastRoll.total >= 3 && dmNow.state.rounds.prompt === null);
  const lastText = dmNow.recent[0].text;
  dmNow = await (await postJson('/api/events/undo', { seq: dmNow.recent[0].seq })).json();
  assert.equal(dmNow.state.rounds.prompt.why, 'hour', `undo of "${lastText}" brings the prompt back`);
  await ev('rounds.dismiss', {});
  await ev('rounds.reset', {});
  // The binder: Carters' Hall is the only crawl, so the binder opens it; its brief renders; an
  // unknown crawl is a 404; rolls are logged and search uses the floor's table.
  const toCrawl = await get('/binder');
  assert.ok([302, 303, 307].includes(toCrawl.status) && toCrawl.headers.get('location') === '/crawl/CH', `binder opens the only crawl (${toCrawl.status})`);
  assert.match(await (await get('/crawl/CH')).text(), /Turntable vault/);
  assert.match(await (await get('/crawl/CH/brief')).text(), /Ansel at the Waystone/);
  assert.match(await (await get('/place/BW-N39-L01')).text(), /Mara Venn/);
  assert.match(await (await get('/place/BW-N37-09')).text(), /Hearthstitch Cloak/);

  // The district map: the DM page draws the ward; the table display switches to it on the DM's
  // word; players get footprints and only the names they have earned; a knock is rolled and logged.
  assert.match(await (await get('/map/EW')).text(), /Show on table display/);
  assert.match(await (await get('/')).text(), /Table display shows/, 'Home has the display switch');
  assert.equal((await get('/map/NOPE', { accept: 'text/html' })).status, 404);
  assert.equal((await ev('display.set', { view: 'district', district: 'EW' })).status, 200);
  await ev('fog.set', { place: 'EW-ST-QUAY', state: 'entered' });
  await ev('party.move', { scale: 'district', place: 'EW-ST-QUAY' });
  const ward = await (await fetch(`${base}/api/play/state`)).json();
  assert.equal(ward.display, 'district');
  assert.ok(ward.district.buildings.length > 150);
  assert.deepEqual(ward.district.streets.filter((s) => s.name).map((s) => s.name), ['Quay Street']);
  assert.ok(ward.district.party && !JSON.stringify(ward).includes('Bent Nail'), 'party shown, unseen places unnamed');
  dmNow = await (await postJson('/api/binder/roll', { kind: 'knock', district: 'EW' })).json();
  assert.equal(dmNow.state.rolls[0].table, 'T-EW-KNOCK');
  await ev('display.set', { view: 'city' });
  assert.equal((await get('/place/NOPE', { accept: 'text/html' })).status, 404);
  assert.equal((await get('/place/CH-F1-R01', { accept: 'text/html' })).status, 404, 'a room is not a building card');
  assert.equal((await get('/crawl/NOPE')).status, 404);
  assert.equal((await get('/crawl/NOPE', { accept: 'text/html' })).status, 404);
  assert.equal((await get('/crawl/NOPE/brief', { accept: 'text/html' })).status, 404);
  dmNow = await (await postJson('/api/binder/roll', { kind: 'reaction' })).json();
  assert.equal(dmNow.state.rolls[0].table, 'T-REACTION');
  assert.equal((await postJson('/api/binder/roll', { kind: 'nope' })).status, 400);
  dmNow = await (await postJson('/api/binder/roll', { kind: 'search', floor: 'CH-F2', crawl: 'CH' })).json();
  assert.equal(dmNow.state.rolls[0].table, 'T-CH-F2-SEARCH');
  const playClock = (await (await fetch(`${base}/api/play/state`)).json()).clock.time;

  // Leak scan: no DM-only content text in the open pages, open data, or any built browser file.
  const content = loadContent(join(app, '..', 'content'), { samples: false });
  const secrets = secretStrings(content);
  assert.ok(secrets.length > 20, 'there are DM-only strings to look for');
  const open = [];
  for (const p of ['/play', '/display', '/login', '/api/play/state', '/api/health']) open.push(await (await fetch(base + p)).text());
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  for (const f of walk(join(app, 'build', 'client'))) if (/\.(js|css|html|json)$/.test(f)) open.push(readFileSync(f, 'utf8'));
  const leaked = secrets.filter((s) => open.some((t) => t.includes(s)));
  assert.deepEqual(leaked, [], 'DM-only text reached an open page or browser file');
  assert.ok(!open.some((t) => /Garrick|HM-0\d|BW-N\d/.test(t)), 'no outline or atlas text in open pages');

  // Data survives a hard kill.
  await kill();
  await start();
  assert.equal((await (await fetch(`${base}/api/play/state`)).json()).clock.time, playClock, 'the clock survived a hard kill');
  assert.equal((await get('/')).status, 200, 'the sign-in survived a restart');

  // Sign out everywhere ends every sign-in.
  assert.equal((await postJson('/api/accounts', { signOutEverywhere: true })).status, 200);
  assert.equal((await get('/')).status, 401);
  await kill();

  // The display behind the DM sign-in when asked.
  await start('scripts/serve.mjs', { BW_OPEN_DISPLAY: '0' });
  assert.equal((await fetch(`${base}/display`)).status, 401);
  assert.equal((await fetch(`${base}/play`)).status, 200);
  await kill();

  // Callers from outside come in on a second port, behind an HTTPS proxy: only the sign-in, health and
  // the keyed API answer a stranger there, the cookie is HTTPS only, and one address's wrong tries do
  // not lock out another. The home port stays as it was.
  const probe2 = createServer().listen(0, '127.0.0.1');
  await once(probe2, 'listening');
  const outPort = probe2.address().port;
  probe2.close();
  await start('scripts/serve.mjs', { BW_PUBLIC_PORT: String(outPort) });
  const out = `http://127.0.0.1:${outPort}`;
  for (const p of ['/', '/play', '/display', '/api/play/state', '/api/play/stream', '/api/v1/characters']) assert.equal((await fetch(out + p)).status, 401, `${p} from outside`);
  for (const p of ['/play', '/display']) assert.equal((await fetch(base + p, { headers: { 'x-brackenwall-proto': 'https' } })).status, 200, `${p} at home`);
  assert.equal((await fetch(`${out}/play`, { headers: { 'x-brackenwall-proto': 'http' } })).status, 401, 'a caller cannot claim to be at home');
  assert.equal((await fetch(`${out}/api/health`)).status, 200);
  assert.equal((await fetch(`${out}/api/v1/characters`, { headers: { authorization: `Bearer ${API_KEY}` } })).status, 200);
  const from = (address, password) => fetch(`${out}/login`, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams({ name: 'DM', password }),
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'text/html', origin: out.replace('http:', 'https:'), 'x-forwarded-for': address },
  });
  for (let i = 0; i < 5; i++) assert.equal((await from(`10.0.0.${i}, 203.0.113.9`, 'nope')).status, 400);
  assert.match(await (await from('10.9.9.9, 203.0.113.9', PASSWORD)).text(), /Too many wrong tries/, 'a made-up address does not dodge the lockout');
  const outsideDm = await from('198.51.100.7', PASSWORD);
  assert.equal(outsideDm.status, 303);
  assert.match(outsideDm.headers.get('set-cookie'), /Secure/);
  const homeDm = await signIn('DM', PASSWORD);
  assert.equal(homeDm.res.status, 303, 'the lockout outside does not reach home');
  assert.doesNotMatch(homeDm.res.headers.get('set-cookie'), /Secure/);
  await kill();

  // npm start listens on this machine only, whatever BW_HOST says.
  const startSaid = await start('scripts/start.mjs', { BW_HOST: '0.0.0.0' });
  assert.ok(startSaid.includes(`127.0.0.1:${port}`) && !startSaid.includes('0.0.0.0'), `npm start stays local, it said: ${startSaid}`);
  console.log('smoke ok');
} finally {
  await kill();
  rmSync(dir, { recursive: true, force: true });
}
