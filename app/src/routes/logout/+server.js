import { getCore } from '#lib/server/core.js';
import { COOKIE } from '#lib/server/session.js';

// Signs this device out. (Signing out every device is on the Home screen.)
export function POST({ cookies, locals }) {
  getCore().auth.signOut(locals.token);
  cookies.delete(COOKIE, { path: '/' });
  return new Response(null, { status: 303, headers: { location: '/login' } });
}
