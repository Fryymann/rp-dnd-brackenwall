import { getCore } from '#lib/server/core.js';
import { BadEvent } from '#lib/server/events.js';
import { dmState, json, readJson, refuse } from '#lib/server/http.js';

// Appends one event: { type, data }. Answers with the new DM state.
export async function POST({ request, locals }) {
  try {
    const { type, data } = await readJson(request);
    getCore().append(type, data ?? {}, locals.account?.name ?? null);
    return json(dmState());
  } catch (e) {
    if (e instanceof BadEvent || e.status) return refuse(e.status ?? 400, e.message);
    throw e;
  }
}
