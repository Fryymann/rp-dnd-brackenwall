import { error } from '@sveltejs/kit';
import { getCore } from '#lib/server/core.js';

// A building or home card: the place, the people there, and any crawl it leads to. DM only.
export function load({ params, depends }) {
  depends('bw:content');
  const content = getCore().content();
  const entry = content?.index.get(params.id);
  if (!entry || entry.type !== 'place' || !['building', 'home', 'district'].includes(entry.record.kind)) error(404, `No building ${params.id} in content.`);
  const place = entry.record;
  const people = (content.byType.person ?? []).map((e) => e.record).filter((p) => p.place === place.id || (place.people ?? []).includes(p.id));
  const links = (place.links ?? []).map((id) => ({ id, name: content.index.get(id)?.record.name ?? id, kind: content.index.get(id)?.record.kind ?? null }));
  const parent = place.parent ? { id: place.parent, name: content.index.get(place.parent)?.record.name ?? place.parent } : null;
  const sale = (content.byType.item ?? []).map((e) => e.record).filter((i) => (i.found ?? []).includes(place.id));
  return { place, people, links, parent, sale };
}
