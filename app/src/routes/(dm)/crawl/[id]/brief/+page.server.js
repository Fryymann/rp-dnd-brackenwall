import { error } from '@sveltejs/kit';
import { getCore } from '#lib/server/core.js';
import { briefOf } from '#lib/server/brief.js';
import { budgetParty } from '#lib/tracker.js';

// The prep brief: generated from the crawl's content on every load, so it is never edited by hand.
export function load({ params, depends }) {
  depends('bw:content');
  const core = getCore();
  const party = budgetParty(core.events.state(), core.party());
  const brief = briefOf(core.content(), params.id, party);
  if (!brief) error(404, `No crawl ${params.id} in content.`);
  return { brief, party };
}
