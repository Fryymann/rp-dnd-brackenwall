// Shared binder rules. The mat matches the HUD's lair sheets (hud/lib/lair-render.js): a 25 × 25
// square battle mat whose outer 2 squares stay clear, columns and rows counted from 1 at the west
// and north edges.
export const MAT = Object.freeze({ size: 25, margin: 2 });

// Where each room starts on the mat when the window's top-left square sits on grid cell (mat.x, mat.y).
// rooms: [{ r: { id, name }, cells: [[x, y]], x0, y0 }]. A room is listed if any of its squares falls in
// the drawable area; `cut` says part of it falls outside that area.
export function matPlacements(rooms, mat) {
  const lo = MAT.margin, hi = MAT.size - MAT.margin; // drawable columns lo..hi-1 (0-based)
  const out = [];
  for (const m of rooms) {
    const local = m.cells.map(([x, y]) => [x - mat.x, y - mat.y]);
    const inside = local.filter(([x, y]) => x >= lo && x < hi && y >= lo && y < hi);
    if (!inside.length) continue;
    out.push({ id: m.r.id, name: m.r.name, col: m.x0 - mat.x + 1, row: m.y0 - mat.y + 1, cut: inside.length < local.length });
  }
  return out.sort((a, b) => a.row - b.row || a.col - b.col);
}

// A starting place for the window: centred on the room, or the floor's top-left.
export function matAround(box, room = null) {
  const cx = room ? (room.x0 + room.x1) / 2 : box.x + box.w / 2;
  const cy = room ? (room.y0 + room.y1) / 2 : box.y + box.h / 2;
  return { x: Math.round(cx - MAT.size / 2), y: Math.round(cy - MAT.size / 2) };
}

export const LAYERS = Object.freeze([
  { id: 'traps', label: 'Traps' }, { id: 'secrets', label: 'Secrets' }, { id: 'loot', label: 'Loot' }, { id: 'people', label: 'People' }, { id: 'details', label: 'Details' },
]);
