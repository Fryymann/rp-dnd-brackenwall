import { getMap, placesList } from '#lib/server/map.js';
import { BadLocation } from '#lib/server/location.js';
import { getCore } from '#lib/server/core.js';

const refuse = (status, error) => Response.json({ error }, { status });

// DM page only: the marker and the places Ian can jump to.
export const GET = () => Response.json({ party: getMap().location.get(), places: placesList() }, { headers: { 'cache-control': 'no-store' } });

export async function POST({ request }) {
  // Same rule as /api/action: JSON only, so another website cannot post a form to this server.
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return refuse(415, 'Send JSON.');
  let body;
  try {
    body = await request.json();
  } catch {
    return refuse(400, 'That is not JSON.');
  }
  try {
    const location = getMap().location;
    const party = body?.clear === true ? location.clear() : location.set(body);
    getCore().changed(); // the table display and phones follow the marker live
    return Response.json({ party });
  } catch (e) {
    if (e instanceof BadLocation) return refuse(400, e.message);
    throw e;
  }
}
