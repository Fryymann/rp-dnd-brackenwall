// Checks the built app end to end with throwaway data: node scripts/smoke.mjs (after a build).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'bw-smoke-'));
const probe = createServer().listen(0, '127.0.0.1');
await once(probe, 'listening');
const { port } = probe.address();
probe.close();
const base = `http://127.0.0.1:${port}`;
let server = null;

async function start() {
  server = spawn(process.execPath, ['build/index.js'], {
    cwd: app,
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), ORIGIN: base, BW_DATA_DIR: dir },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${base}/api/state`); return; } catch { await sleep(100); }
  }
  throw new Error('the server did not start');
}
async function kill() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const gone = once(server, 'exit');
  server.kill('SIGKILL');
  await gone;
}
const post = (body, headers = { 'content-type': 'application/json' }) =>
  fetch(`${base}/api/action`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const state = async () => (await fetch(`${base}/api/state`)).json();
const ticked = async () => (await state()).layers[0].discoveries[0].found;

try {
  await start();
  const page = await fetch(base);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Abduction/);
  // Only the box ticks: a click on a label's text would toggle its checkbox.
  const labels = html.match(/<label[\s\S]*?<\/label>/g) ?? [];
  assert.ok(!labels.some((l) => l.includes('company workers take Darin Moss')), 'the description must not be part of the tick box');
  assert.equal((await post({ type: 'finishSetup' })).status, 200);
  assert.equal((await post({ type: 'found', id: 'HM-01', found: true })).status, 200);
  assert.equal(await ticked(), true);
  const untick = JSON.stringify({ type: 'found', id: 'HM-01', found: false });
  assert.equal((await post(untick, { 'content-type': 'text/plain', origin: base })).status, 415);
  assert.ok([403, 415].includes((await post(untick, { 'content-type': 'text/plain', origin: 'http://elsewhere.example' })).status));
  assert.equal((await post('{')).status, 400);
  assert.equal((await post({ type: 'nope' })).status, 400);
  assert.equal(await ticked(), true);
  // The player map: nothing shown until Ian places the party, then only the point and its label.
  assert.deepEqual(await (await fetch(`${base}/api/player`)).json(), { party: null });
  const image = await fetch(`${base}/player/map.png`);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.ok((await image.arrayBuffer()).byteLength > 100_000, 'the player map picture is served');
  const place = (body, headers = { 'content-type': 'application/json' }) =>
    fetch(`${base}/api/party-location`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
  assert.equal((await place({ x: 0.5, y: 0.5 }, { 'content-type': 'text/plain', origin: base })).status, 415);
  assert.ok([403, 415].includes((await place({ x: 0.5, y: 0.5 }, { 'content-type': 'text/plain', origin: 'http://elsewhere.example' })).status));
  assert.equal((await place({ x: 2, y: 0.5 })).status, 400);
  assert.equal((await place('{')).status, 400);
  assert.deepEqual(await (await fetch(`${base}/api/player`)).json(), { party: null });
  assert.equal((await place({ x: 0.25, y: 0.75, label: 'The quay' })).status, 200);
  const shown = await (await fetch(`${base}/api/player`)).json();
  assert.deepEqual(shown, { party: { x: 0.25, y: 0.75, label: 'The quay' } });
  const dm = await (await fetch(`${base}/api/party-location`)).json();
  assert.ok(dm.places.length > 800 && dm.places.some((p) => p.id === 'BW-N04-02'), 'the DM page can list places');
  assert.ok(!JSON.stringify(shown).includes('BW-'), 'the player payload carries no place IDs');
  await kill();
  await start();
  assert.equal(await ticked(), true, 'the tick survived a hard kill');
  assert.deepEqual((await (await fetch(`${base}/api/player`)).json()).party, { x: 0.25, y: 0.75, label: 'The quay' }, 'the marker survived a hard kill');
  assert.equal((await place({ clear: true })).status, 200);
  assert.deepEqual(await (await fetch(`${base}/api/player`)).json(), { party: null });
  const playerPage = await (await fetch(`${base}/player`)).text();
  assert.ok(!/BW-|Garrick|HM-0/.test(playerPage), 'the player page holds no DM text');
  await kill();
  const [, ...command] = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).scripts.start.split(' ');
  const env = { ...process.env, PORT: String(port), BW_DATA_DIR: dir };
  delete env.HOST;
  server = spawn(process.execPath, command, { cwd: app, env, stdio: ['ignore', 'pipe', 'inherit'] });
  const [said] = await once(server.stdout, 'data');
  assert.ok(String(said).includes(`127.0.0.1:${port}`), `npm start must listen on this machine only, it said: ${said}`);
  console.log('smoke ok');
} finally {
  await kill();
  rmSync(dir, { recursive: true, force: true });
}
