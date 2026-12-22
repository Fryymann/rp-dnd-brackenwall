// Runs the built app over plain HTTP on the home network (or this machine only).
//   node scripts/serve.mjs            reads app/.env if there is one
// Settings (app/.env or the environment):
//   BW_HOST         0.0.0.0 to reach it from phones on the home Wi-Fi; default 127.0.0.1 (this machine only)
//   PORT            default 4850
//   BW_DM_PASSWORD  the DM sign-in
//   BW_OPEN_DISPLAY 0 puts the table display behind the DM sign-in
//   BW_PUBLIC_PORT  a second port for an HTTPS proxy that lets in callers from outside (deploy/home).
//                   On it, pages that are open at home need a sign-in. Point the proxy here and never
//                   let the outside reach PORT.
//   BW_DATA_DIR     where the database lives (default app/data)
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(app);
if (existsSync('.env')) process.loadEnvFile('.env');

const host = process.env.BW_HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4850);

const publicPort = Number(process.env.BW_PUBLIC_PORT || 0);

// At home the app is reached by whatever name or address the phone used (brackenwall.local,
// 192.168.x.y), over plain HTTP. SvelteKit needs the real origin to accept the sign-in form, and the
// wrong-password lockout needs the caller's address, so this file sets both as headers on every
// request; anything a client sends in them is replaced.
const PROTO = 'x-brackenwall-proto';
const ADDRESS = 'x-brackenwall-address';
process.env.PROTOCOL_HEADER = PROTO;
process.env.ADDRESS_HEADER = ADDRESS;
delete process.env.XFF_DEPTH;
delete process.env.ORIGIN;
delete process.env.HOST_HEADER;

if (publicPort && (process.env.BW_DM_PASSWORD ?? '').length < 12) {
  console.error('To let in callers from outside, BW_DM_PASSWORD needs at least 12 characters.');
  process.exit(1);
}
if (!existsSync('build/handler.js')) {
  console.error('There is no build yet. Run: npm run build');
  process.exit(1);
}
const { handler } = await import(join(app, 'build/handler.js'));

function listener(proto, addressOf) {
  const server = createServer((req, res) => {
    req.headers[PROTO] = proto;
    req.headers[ADDRESS] = addressOf(req);
    handler(req, res);
  });
  server.requestTimeout = 0; // live updates hold a request open; the app sends a keep-alive every 25 s
  server.keepAliveTimeout = 65_000;
  return server;
}
const direct = (req) => req.socket.remoteAddress ?? 'unknown';
// The proxy writes the caller's address last in X-Forwarded-For; anything before it is the caller's word.
const forwarded = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() || direct(req);

const server = listener('http', direct);
const servers = [server];
if (publicPort) {
  const front = listener('https', forwarded);
  front.listen(publicPort, host);
  servers.push(front);
}
server.listen(port, host, () => {
  const where = [`http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}`];
  if (host === '0.0.0.0') {
    for (const list of Object.values(networkInterfaces())) {
      for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) where.push(`http://${a.address}:${port}`);
    }
  }
  console.log(`Brackenwall is listening on ${where.join('  ')}`);
});

// server.close() alone waits for every open connection, and the live-update streams never end, so a
// restart used to hang until systemd killed the process (90 s). Stop taking requests, drop idle
// connections now, give requests in flight 2 s, then drop the streams (open pages reconnect).
let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  let open = servers.length;
  for (const s of servers) {
    s.close(() => { open -= 1; if (!open) process.exit(0); });
    s.closeIdleConnections();
  }
  setTimeout(() => { for (const s of servers) s.closeAllConnections(); }, 2000);
  setTimeout(() => process.exit(0), 5000);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
