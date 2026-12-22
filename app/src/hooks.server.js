// Every request passes here. Deny by default: anything not listed as open in access.js needs the DM.
import { allowed, levelFor, moved } from '#lib/access.js';
import { getCore } from '#lib/server/core.js';
import { COOKIE } from '#lib/server/session.js';

const loginPage = (next) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Sign in</title><meta http-equiv="refresh" content="0;url=/login?next=${encodeURIComponent(next)}">
<p style="font:16px system-ui;margin:2rem">This page needs a sign-in. <a href="/login?next=${encodeURIComponent(next)}">Sign in</a>.</p>`;

// Any page may call the versioned API from the browser: the key in the Authorization header is what
// opens it, and cookies are never accepted from another site.
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'etag' };
const PREFLIGHT = { ...CORS, 'access-control-allow-methods': 'GET', 'access-control-allow-headers': 'authorization, if-none-match', 'access-control-max-age': '86400' };

export async function handle({ event, resolve }) {
  const { pathname, search } = event.url;
  const to = moved(pathname);
  if (to) return new Response(null, { status: 308, headers: { location: to + search } });

  const forPrograms = levelFor(pathname) === 'api';
  if (forPrograms && event.request.method === 'OPTIONS') return new Response(null, { status: 204, headers: PREFLIGHT });

  // serve.mjs marks what came through the HTTPS front as https; everything at home is plain http.
  const outside = event.url.protocol === 'https:';
  event.locals.outside = outside;
  const core = getCore();
  const token = event.cookies.get(COOKIE);
  event.locals.account = token ? core.auth.accountFor(token) : null;
  event.locals.token = token ?? null;

  const apiKey = forPrograms ? core.apiKeyHolder(event.request.headers.get('authorization')) : null;
  if (!allowed(pathname, event.locals.account, { openDisplay: core.openDisplay && !outside, openPlay: !outside, apiKey })) {
    if (forPrograms) return Response.json({ error: 'Send your API key as "Authorization: Bearer <key>".' }, { status: 401, headers: { ...CORS, 'www-authenticate': 'Bearer', 'cache-control': 'no-store' } });
    const api = pathname.startsWith('/api/') || !(event.request.headers.get('accept') ?? '').includes('text/html');
    if (api) return Response.json({ error: 'Sign in first.' }, { status: 401, headers: { 'cache-control': 'no-store' } });
    return new Response(loginPage(pathname + search), { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }

  const response = await resolve(event);
  try {
    if (!['open', 'api'].includes(levelFor(pathname))) response.headers.set('cache-control', 'no-store');
    if (forPrograms) for (const [k, v] of Object.entries(CORS)) response.headers.set(k, v);
    response.headers.set('x-frame-options', 'DENY');
    response.headers.set('referrer-policy', 'same-origin');
  } catch {
    // Some responses (a redirect from fetch) have fixed headers; they carry no page to protect.
  }
  return response;
}
