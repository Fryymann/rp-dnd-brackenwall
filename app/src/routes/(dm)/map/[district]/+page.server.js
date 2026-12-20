import { error } from '@sveltejs/kit';
import { getCore } from '#lib/server/core.js';
import { districtList, districtRecords, geometryFor } from '#lib/server/district.js';

// One district's map for the DM: the atlas geometry plus every record in the district, secrets
// included. Players get their own filtered copy through the player view (projection.js).
export function load({ params, depends }) {
  depends('bw:content');
  const content = getCore().content();
  const recs = districtRecords(content, params.district);
  if (!recs) error(404, `No district ${params.district} in content.`);
  const geo = geometryFor(content, params.district);
  const people = (content.byType.person ?? []).map((e) => e.record).filter((p) => recs.places.some((pl) => pl.id === p.place || (pl.people ?? []).includes(p.id)));
  const crawls = Object.fromEntries((content.byType.place ?? []).filter((e) => e.record.kind === 'crawl').map((e) => [e.id, e.record.name]));
  const knock = content.index.get(`T-${params.district}-KNOCK`)?.type === 'table' ? `T-${params.district}-KNOCK` : null;
  const sale = (content.byType.item ?? []).map((e) => e.record).filter((i) => (i.found ?? []).some((f) => recs.places.some((pl) => pl.id === f)));
  return { sale, district: recs.district, streets: recs.streets, places: recs.places, people, crawls, geo, knock, districts: districtList(content) };
}
