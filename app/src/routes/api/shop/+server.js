import { getCore } from '#lib/server/core.js';
import { rollStock, rollBoat } from '#lib/server/shop.js';
import { BadEvent } from '#lib/server/events.js';
import { dmState, json, readJson, refuse } from '#lib/server/http.js';

// A fence's rolls: { place, action: 'stock' } rolls a shipment's stock; { place, action: 'boat' }
// rolls the days to the next boat from the campaign clock.
export async function POST({ request, locals }) {
  try {
    const { place, action } = await readJson(request);
    if (typeof place !== 'string') return refuse(400, 'place is a building ID.');
    const core = getCore();
    const content = core.content();
    const by = locals.account?.name ?? null;
    if (action === 'stock') core.append('shop.stock', { place, items: rollStock(content, place) }, by);
    else if (action === 'boat') core.append('shop.boat', { place, minute: rollBoat(content, place, core.events.state().minute).minute }, by);
    else return refuse(400, 'action is stock or boat.');
    return json(dmState());
  } catch (e) {
    if (e instanceof BadEvent || e.status) return refuse(e.status ?? 400, e.message);
    throw e;
  }
}
