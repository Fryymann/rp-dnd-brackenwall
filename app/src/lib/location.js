// Where the party is on the player map, as a point on the picture: x and y are fractions
// (0 to 1) of its width and height, so it does not depend on the picture's pixel size.
// Pure: no files, no server.
const round = (n) => Math.round(n * 10000) / 10000;
const finite = (n) => typeof n === 'number' && Number.isFinite(n);

export class BadLocation extends Error {}

// Returns a clean { x, y, label } or null when the input is not a usable point.
export function cleanLocation(input) {
  if (!input || typeof input !== 'object') return null;
  const { x, y } = input;
  if (!finite(x) || !finite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
  const label = typeof input.label === 'string' ? input.label.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  return { x: round(x), y: round(y), label };
}

// What a player screen may receive: the point and the label Ian chose to show. Nothing else.
export function playerView(location) {
  const point = cleanLocation(location);
  return { party: point ? { x: point.x, y: point.y, label: point.label } : null };
}

// Atlas data → the places Ian can jump to from the DM page. The player map is an illustration,
// not the atlas, so atlas pixels are converted to its pixels first (`fit`), then to 0..1.
// FIT is C-Two's best fit from landmarks (2026-12-05): the bridges, gates and wall corners land
// within 11 to 26 px on a 1536 x 1024 picture, so a jump is close, never exact.
export const FIT = { width: 1536, height: 1024, ax: 1.363576, bx: -189.324729, ay: 1.296917, by: -185.94953 };

export function placesFrom(atlas, fit = null) {
  const width = atlas?.canvas?.width_px;
  const height = atlas?.canvas?.height_px;
  if (!finite(width) || !finite(height) || width <= 0 || height <= 0) return [];
  const clamp = (n) => Math.min(1, Math.max(0, n));
  const at = (px, py) => {
    if (!finite(px) || !finite(py)) return null;
    if (!fit) return { x: round(px / width), y: round(py / height) };
    return { x: round(clamp((fit.ax * px + fit.bx) / fit.width)), y: round(clamp((fit.ay * py + fit.by) / fit.height)) };
  };
  const places = [];
  for (const a of atlas.anchors ?? []) {
    const p = at(a.x, a.y);
    if (p && a.id) places.push({ id: a.id, name: a.name || 'Landmark', ...p });
  }
  for (const b of atlas.buildings ?? []) {
    const p = Array.isArray(b.entrance_px) ? at(b.entrance_px[0], b.entrance_px[1]) : null;
    if (p && b.id) places.push({ id: b.id, name: b.name || 'Unnamed address', ...p });
  }
  return places.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
