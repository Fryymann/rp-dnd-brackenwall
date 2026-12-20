import { getCore } from '#lib/server/core.js';
import { library } from '#lib/server/crawl.js';
import { json } from '#lib/server/http.js';
import { budgetParty } from '#lib/tracker.js';

// The encounters and stat lines a fight can start from.
export function GET() {
  const core = getCore();
  return json(library(core.content(), budgetParty(core.events.state(), core.party())));
}
