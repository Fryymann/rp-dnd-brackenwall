import { AuthError } from '#lib/server/auth.js';
import { getCore } from '#lib/server/core.js';
import { dmState, json, readJson, refuse } from '#lib/server/http.js';

// Player accounts (optional): add { name, password, character }, remove { remove: id },
// or { signOutEverywhere: true } to end every sign-in on every device, this one included.
export async function POST({ request, cookies }) {
  try {
    const body = await readJson(request);
    const auth = getCore().auth;
    if (body.signOutEverywhere === true) {
      auth.signOutEverywhere();
      cookies.delete('bw_session', { path: '/' });
      return json({ signedOut: true });
    }
    if (body.remove !== undefined) auth.removePlayer(Number(body.remove));
    else auth.addPlayer(body);
    return json(dmState());
  } catch (e) {
    if (e instanceof AuthError || e.status) return refuse(e.status ?? 400, e.message);
    throw e;
  }
}
