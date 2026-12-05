import { getApp } from '#lib/server/app.js';
import { BadAction } from '#lib/server/tracker.js';

const refuse = (status, error) => Response.json({ error }, { status });

export async function POST({ request }) {
  // SvelteKit's cross-site check covers form posts only. Requiring JSON means another website
  // would need a preflight, which this server never grants.
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return refuse(415, 'Send JSON.');
  let action;
  try {
    action = await request.json();
  } catch {
    return refuse(400, 'That is not JSON.');
  }
  try {
    return Response.json(getApp().act(action));
  } catch (e) {
    if (e instanceof BadAction) return refuse(400, e.message);
    throw e;
  }
}
