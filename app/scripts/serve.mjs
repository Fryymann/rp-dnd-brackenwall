// Runs the built app over plain HTTP on the home network (or this machine only).
//   node scripts/serve.mjs            reads app/.env if there is one
// Settings (app/.env or the environment):
//   BW_HOST         0.0.0.0 to reach it from phones on the home Wi-Fi; default 127.0.0.1 (this machine only)
//   PORT            default 4850
//   BW_DM_PASSWORD  the DM sign-in
//   BW_OPEN_DISPLAY 0 puts the table display behind the DM sign-in
//   BW_PUBLIC       1 only behind an HTTPS proxy on a public address (deploy/gcp): sign-ins are then
//                   HTTPS only, and the caller's address comes from the proxy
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

// The app is reached by whatever name or address the phone used (brackenwall.local, 192.168.x.y),
// always over plain HTTP. SvelteKit needs the real origin to accept the sign-in form, so the scheme
// comes from a header this file sets on every request; anything a client sends in it is replaced.
const PROTO = 'x-brackenwall-proto';
process.env.PROTOCOL_HEADER = PROTO;
// Behind the proxy, the wrong-password lockout needs the caller's own address: the last one in
// X-Forwarded-For, which the proxy writes. Without a proxy anyone could write it, so it is ignored.
const isPublic = process.env.BW_PUBLIC === '1';
delete process.env.ADDRESS_HEADER;
delete process.env.XFF_DEPTH;
if (isPublic) {
  process.env.ADDRESS_HEADER = 'x-forwarded-for';
  if ((process.env.BW_DM_PASSWORD ?? '').length < 12) {
    console.error('On a public address BW_DM_PASSWORD needs at least 12 characters.');
    process.exit(1);
  }
}
delete process.env.ORIGIN;
delete process.env.HOST_HEADER;

if (!existsSync('build/handler.js')) {
  console.error('There is no build yet. Run: npm run build');
  process.exit(1);
}
const { handler } = await import(join(app, 'build/handler.js'));

const server = createServer((req, res) => {
  req.headers[PROTO] = isPublic ? 'https' : 'http';
  handler(req, res);
});
server.requestTimeout = 0; // live updates hold a request open; the app sends a keep-alive every 25 s
server.keepAliveTimeout = 65_000;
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
  server.close(() => process.exit(0));
  server.closeIdleConnections();
  setTimeout(() => server.closeAllConnections(), 2000);
  setTimeout(() => process.exit(0), 5000);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
