import { redirect } from '@sveltejs/kit';
import { getCore } from '#lib/server/core.js';
import { crawlList } from '#lib/server/binder.js';
import { currentCrawl } from '#lib/server/crawl.js';

// The binder opens the crawl the party is in, or the only one; otherwise it lists them.
export function load() {
  const core = getCore();
  const content = core.content();
  const here = currentCrawl(content, core.events.state());
  if (here) redirect(307, `/crawl/${here.id}`);
  return { crawls: crawlList(content), samples: core.samples };
}
