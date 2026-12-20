import { getCore } from '#lib/server/core.js';
import { binderRoll } from '#lib/server/binder.js';
import { currentCrawl, floorOf } from '#lib/server/crawl.js';
import { BadEvent } from '#lib/server/events.js';
import { dmState, json, readJson, refuse } from '#lib/server/http.js';

// A reaction (2d6), search (d20 on the floor's table) or knock (d20 on the district's table) roll, logged with its result.
export async function POST({ request, locals }) {
  try {
    const { kind, floor, district } = await readJson(request);
    if (!['reaction', 'search', 'knock'].includes(kind)) return refuse(400, 'kind is reaction, search or knock.');
    const core = getCore();
    const content = core.content();
    const state = core.events.state();
    const f = typeof floor === 'string' ? floor : state.party ? floorOf(content, state.party.place)?.id : null;
    const result = binderRoll(content, kind, { floor: f, crawl: currentCrawl(content, state)?.id ?? null, district: typeof district === 'string' ? district : null });
    core.append('roll.made', { result }, locals.account?.name ?? null);
    return json(dmState());
  } catch (e) {
    if (e instanceof BadEvent || e.status) return refuse(e.status ?? 400, e.message);
    throw e;
  }
}
