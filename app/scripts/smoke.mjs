// Checks the built app end to end with throwaway data: node scripts/smoke.mjs (after a build).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), ORIGIN: base, BW_DATA_DIR: dir, BW_BACKUP_ROOTS: join(dir, 'media') },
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
  assert.match(await page.text(), /Abduction/);
  assert.equal((await post({ type: 'finishSetup' })).status, 200);
  assert.equal((await post({ type: 'found', id: 'HM-01', found: true })).status, 200);
  assert.equal(await ticked(), true);
  const untick = JSON.stringify({ type: 'found', id: 'HM-01', found: false });
  assert.equal((await post(untick, { 'content-type': 'text/plain', origin: base })).status, 415);
  assert.ok([403, 415].includes((await post(untick, { 'content-type': 'text/plain', origin: 'http://elsewhere.example' })).status));
  assert.equal((await post('{')).status, 400);
  assert.equal((await post({ type: 'nope' })).status, 400);
  assert.equal(await ticked(), true);
  await kill();
  await start();
  assert.equal(await ticked(), true, 'the tick survived a hard kill');
  const stick = join(dir, 'media', 'usb', 'brackenwall-backup');
  mkdirSync(stick, { recursive: true });
  assert.equal((await post({ type: 'refresh' })).status, 200);
  for (let i = 0; i < 50 && !existsSync(join(stick, 'tracker.db')); i++) await sleep(100);
  assert.ok(existsSync(join(stick, 'tracker.db')), 'a plugged-in stick gets a copy after an action');
  assert.match(await (await fetch(base)).text(), /USB copy/);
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
