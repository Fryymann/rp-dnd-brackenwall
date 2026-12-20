import { getCore } from '#lib/server/core.js';
import { wanderRoll } from '#lib/server/crawl.js';
import { dmState, json } from '#lib/server/http.js';

// Rolls the current crawl's wander table (3d6, overloaded). A suggestion: Ian decides what comes.
export function POST({ locals }) {
  const core = getCore();
  core.append('rounds.roll', { result: wanderRoll(core.content(), core.events.state()) }, locals.account?.name ?? null);
  return json(dmState());
}
