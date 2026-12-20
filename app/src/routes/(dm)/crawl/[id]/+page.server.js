import { error } from '@sveltejs/kit';
import { getCore } from '#lib/server/core.js';
import { crawlBundle } from '#lib/server/binder.js';
import { budgetParty } from '#lib/tracker.js';

// One crawl's binder. The bundle is content (it changes on a content reload); fog, ticks and the
// party come live from the event log through the layout.
export function load({ params, depends }) {
  depends('bw:content');
  const core = getCore();
  const bundle = crawlBundle(core.content(), params.id, budgetParty(core.events.state(), core.party()));
  if (!bundle) error(404, `No crawl ${params.id} in content.`);
  return { bundle };
}
