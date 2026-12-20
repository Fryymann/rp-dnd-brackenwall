// Every request passes here. Deny by default: anything not listed as open in access.js needs the DM.
import { allowed, levelFor, moved } from '#lib/access.js';
import { getCore } from '#lib/server/core.js';
import { COOKIE } from '#lib/server/session.js';

const loginPage = (next) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Sign in</title><meta http-equiv="refresh" content="0;url=/login?next=${encodeURIComponent(next)}">
<p style="font:16px system-ui;margin:2rem">This page is for the DM. <a href="/login?next=${encodeURIComponent(next)}">Sign in</a>.</p>`;

export async function handle({ event, resolve }) {
  const { pathname, search } = event.url;
  const to = moved(pathname);
  if (to) return new Response(null, { status: 308, headers: { location: to + search } });

  const core = getCore();
  const token = event.cookies.get(COOKIE);
  event.locals.account = token ? core.auth.accountFor(token) : null;
  event.locals.token = token ?? null;

  if (!allowed(pathname, event.locals.account, { openDisplay: core.openDisplay })) {
    const api = pathname.startsWith('/api/') || !(event.request.headers.get('accept') ?? '').includes('text/html');
    if (api) return Response.json({ error: 'Sign in as the DM.' }, { status: 401, headers: { 'cache-control': 'no-store' } });
    return new Response(loginPage(pathname + search), { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }

  const response = await resolve(event);
  try {
    if (levelFor(pathname) === 'dm') response.headers.set('cache-control', 'no-store');
    response.headers.set('x-frame-options', 'DENY');
    response.headers.set('referrer-policy', 'same-origin');
  } catch {
    // Some responses (a redirect from fetch) have fixed headers; they carry no page to protect.
  }
  return response;
}
