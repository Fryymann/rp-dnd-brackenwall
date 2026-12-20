// District maps drawn from the street atlas: building footprints from the atlas SVG, streets from
// the atlas street graph, both in atlas pixels (the coords file's canvas). No new map art: a
// district record names its atlas blocks, street records name their atlas streets.
//   BW_ATLAS_COORDS  assets/DM-Only/A-v4-street-atlas.coords.json
//   BW_ATLAS_SVG     assets/Working/A-v4-street-atlas.svg (footprint polygons by building ID)
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const r1 = (n) => Math.round(n * 10) / 10;

// The SVG draws footprints inside one transformed group; atlas pixels = inner * scale + translate.
export function parseAtlasSvg(svg) {
  const t = svg.match(/<g transform="translate\((-?[\d.]+)[ ,](-?[\d.]+)\) scale\(([\d.]+)\)">/);
  const [dx, dy, k] = t ? [Number(t[1]), Number(t[2]), Number(t[3])] : [0, 0, 1];
  const at = (pts) => pts.trim().split(/\s+/).map((p) => p.split(',').map(Number)).map(([x, y]) => [r1(x * k + dx), r1(y * k + dy)]);
  const footprints = new Map();
  for (const m of svg.matchAll(/<polygon id="(BW-[^"]+)"[^>]*? points="([^"]+)"/g)) footprints.set(m[1], at(m[2]));
  // The two banks are clip paths in the same inner space: land, drawn under everything.
  const land = [...svg.matchAll(/<clipPath id="bank-\d+"><polygon points="([^"]+)"/g)].map((m) => at(m[1]));
  return { footprints, land };
}

const centroid = (pts) => [r1(pts.reduce((s, p) => s + p[0], 0) / pts.length), r1(pts.reduce((s, p) => s + p[1], 0) / pts.length)];

// One district's static geometry. Names are left out on purpose: callers add what each viewer may
// see (every name for the DM, only fog-revealed names for players).
//   atlas: the coords JSON; svg: parseAtlasSvg's result; blocks: atlas block IDs;
//   streets: atlas street IDs the district names (they are drawn bright, the rest faint).
export function districtGeometry(atlas, svg, { blocks, streets = [] }) {
  const inBlocks = new Set(blocks);
  const buildings = [];
  for (const b of atlas.buildings ?? []) {
    if (!inBlocks.has(b.block_id)) continue;
    const pts = svg.footprints.get(b.id);
    if (!pts) continue;
    buildings.push({ id: b.id, pts, c: centroid(pts), door: Array.isArray(b.entrance_px) ? b.entrance_px.map(r1) : null, street: b.street_id ?? null });
  }
  if (!buildings.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of buildings) for (const [x, y] of b.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const pad = 22;
  const view = { x: r1(x0 - pad), y: r1(y0 - pad), w: r1(x1 - x0 + 2 * pad), h: r1(y1 - y0 + 2 * pad) };
  const inside = ([x, y]) => x >= view.x - 40 && x <= view.x + view.w + 40 && y >= view.y - 40 && y <= view.y + view.h + 40;

  const nodes = atlas.street_nodes_px ?? {};
  const named = new Set(streets);
  const lines = new Map(); // street id -> [[x1, y1, x2, y2]]
  const context = [];
  for (const s of atlas.street_segments ?? []) {
    const a = nodes[s.from], b = nodes[s.to];
    if (!a || !b || !(inside(a) || inside(b))) continue;
    const seg = [r1(a[0]), r1(a[1]), r1(b[0]), r1(b[1])];
    if (named.has(s.street_id)) { if (!lines.has(s.street_id)) lines.set(s.street_id, []); lines.get(s.street_id).push(seg); }
    else context.push({ seg, main: s.type === 'main' || s.type === 'bridge' });
  }
  const streetList = [...lines.entries()].map(([id, segs]) => ({ id, segs, label: labelSpot(segs, view) }));
  return { view, land: svg.land, buildings, streets: streetList, context };
}

// Where a street's name goes: on a long stretch near the middle of the street's part inside the
// view, turned to run along it and never upside down.
function labelSpot(segs, view) {
  const inView = (x, y) => x > view.x + 10 && x < view.x + view.w - 10 && y > view.y + 10 && y < view.y + view.h - 10;
  const cand = segs.map(([x1, y1, x2, y2]) => ({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, len: Math.hypot(x2 - x1, y2 - y1), angle: Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI }))
    .filter((c) => inView(c.x, c.y));
  if (!cand.length) return null;
  const mx = cand.reduce((s, c) => s + c.x, 0) / cand.length, my = cand.reduce((s, c) => s + c.y, 0) / cand.length;
  const longest = Math.max(...cand.map((c) => c.len));
  const best = cand.filter((c) => c.len >= longest * 0.6).sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))[0];
  let a = best.angle;
  if (a > 90) a -= 180;
  if (a < -90) a += 180;
  return { x: r1(best.x), y: r1(best.y), angle: Math.round(a) };
}

let cache = null;
// The atlas, read once per server. Null if either file is missing (the map page then says so).
export function atlasFiles() {
  if (cache) return cache.value;
  const coords = resolve(process.env.BW_ATLAS_COORDS || '../assets/DM-Only/A-v4-street-atlas.coords.json');
  const svgPath = resolve(process.env.BW_ATLAS_SVG || '../assets/Working/A-v4-street-atlas.svg');
  let value = null;
  try {
    if (existsSync(coords) && existsSync(svgPath)) value = { atlas: JSON.parse(readFileSync(coords, 'utf8')), svg: parseAtlasSvg(readFileSync(svgPath, 'utf8')) };
  } catch { value = null; }
  cache = { value };
  return value;
}

// Every district and street record of one district, from the loaded content.
export function districtRecords(content, id) {
  const entry = content?.index.get(id);
  if (entry?.type !== 'place' || entry.record.kind !== 'district') return null;
  const places = (content.byType.place ?? []).map((e) => e.record).filter((p) => p.parent === id);
  return {
    district: entry.record,
    streets: places.filter((p) => p.kind === 'street' && p.shape?.atlasStreet),
    places: places.filter((p) => ['building', 'home'].includes(p.kind)),
  };
}

const geoCache = new Map();
// The geometry of a district in the loaded content, cached until the content reloads.
export function geometryFor(content, id, files = atlasFiles()) {
  const recs = districtRecords(content, id);
  if (!recs || !files || !recs.district.shape?.atlasBlocks) return null;
  const key = `${id}|${recs.district.shape.atlasBlocks.join(',')}|${recs.streets.map((s) => s.shape.atlasStreet).join(',')}`;
  if (!geoCache.has(key)) geoCache.set(key, districtGeometry(files.atlas, files.svg, { blocks: recs.district.shape.atlasBlocks, streets: recs.streets.map((s) => s.shape.atlasStreet) }));
  return geoCache.get(key);
}

export function districtList(content) {
  return (content?.byType.place ?? []).filter((e) => e.record.kind === 'district').map((e) => ({ id: e.id, name: e.record.name }));
}

// Where a place sits on its district map: a building at its footprint's middle, a street at its label.
export function spotOf(geo, recs, placeId) {
  if (!geo || !placeId) return null;
  const place = recs.places.find((p) => p.id === placeId);
  if (place?.shape?.atlas) { const b = geo.buildings.find((x) => x.id === place.shape.atlas); if (b) return { x: b.c[0], y: b.c[1] }; }
  const street = recs.streets.find((s) => s.id === placeId);
  if (street) { const s = geo.streets.find((x) => x.id === street.shape.atlasStreet); if (s?.label) return { x: s.label.x, y: s.label.y }; }
  return null;
}
