import { getCore } from '#lib/server/core.js';
import { lootRoll } from '#lib/server/crawl.js';
import { BadEvent } from '#lib/server/events.js';
import { dmState, json, readJson, refuse } from '#lib/server/http.js';

// Ends the fight: one loot roll for the whole encounter (not one per body), and its room is marked cleared.
export async function POST({ request, locals }) {
  try {
    const body = await readJson(request);
    const core = getCore();
    const fight = core.events.state().fight;
    if (!fight) return refuse(409, 'No fight is running.');
    const loot = body.loot === false || !fight.encounter ? null : lootRoll(core.content(), fight.encounter);
    core.append('fight.end', { name: fight.name, loot, place: body.cleared === false ? null : fight.place ?? null }, locals.account?.name ?? null);
    return json(dmState());
  } catch (e) {
    if (e instanceof BadEvent || e.status) return refuse(e.status ?? 400, e.message);
    throw e;
  }
}
