import { getCore } from '#lib/server/core.js';
import { dmState, json, readJson, refuse } from '#lib/server/http.js';

// Undoes the newest event. { seq } must name it, so a stale page cannot undo something newer.
export async function POST({ request, locals }) {
  try {
    const { seq } = await readJson(request);
    const core = getCore();
    if (seq !== core.recent(1)[0]?.seq) return refuse(409, 'Something newer happened since this page loaded; it was not undone.');
    core.undo(locals.account?.name ?? null);
    return json(dmState());
  } catch (e) {
    if (e.status) return refuse(e.status, e.message);
    throw e;
  }
}
