// What players may be sent, built on the server from an allowlist (AGENTS.md contract 3). Nothing
// here copies a whole record: only a record's `player` block, the fog state of places the party
// has seen, the party marker and the day and time. Signed-in players also get their own name.
import { fightView } from '../tracker.js';

// The fields each record type may show players; anything else in a player block is dropped too.
const PLAYER_FIELDS = {
  place: ['name', 'what'], person: ['name', 'look'], encounter: ['name'], fact: ['text'],
  quest: ['title', 'goal', 'steps', 'pins'], item: ['name', 'does'],
};

function pick(block, fields) {
  const out = {};
  for (const f of fields) if (typeof block?.[f] === 'string') out[f] = block[f];
  return out;
}

// The district map players may see: footprints and street lines (no names), the names of streets
// they have walked, the places they have seen with their player names, and the party.
//   map: { geo, recs } from district.js for that district.
const SEEN = new Set(['peeked', 'entered']);
function playerDistrict(state, map) {
  const { geo, recs } = map;
  const fog = state?.fog ?? {};
  const streetName = new Map(recs.streets.filter((s) => SEEN.has(fog[s.id]) && s.player?.name).map((s) => [s.shape.atlasStreet, s.player.name]));
  // Buildings go out by position only (b0, b1, ...): atlas addresses stay on the DM side.
  const slot = new Map(geo.buildings.map((b, i) => [b.id, `b${i}`]));
  const marks = recs.places.filter((p) => SEEN.has(fog[p.id]) && p.player?.name && slot.has(p.shape?.atlas))
    .map((p) => ({ at: slot.get(p.shape.atlas), fog: fog[p.id], kind: p.kind === 'home' ? 'home' : 'building', use: p.kind === 'home' ? 'home' : p.use ?? 'other', ...pick(p.player, PLAYER_FIELDS.place) }));
  let party = null;
  if (state?.party?.scale === 'district') {
    const place = recs.places.find((p) => p.id === state.party.place) ?? recs.streets.find((p) => p.id === state.party.place);
    if (place?.shape?.atlas) { const b = geo.buildings.find((x) => x.id === place.shape.atlas); if (b) party = { x: b.c[0], y: b.c[1] }; }
    else if (place?.shape?.atlasStreet) { const st = geo.streets.find((x) => x.id === place.shape.atlasStreet); if (st?.label) party = { x: st.label.x, y: st.label.y }; }
  }
  return {
    id: recs.district.id,
    name: recs.district.player?.name ?? null,
    view: geo.view, land: geo.land, context: geo.context,
    buildings: geo.buildings.map((b, i) => ({ id: `b${i}`, pts: b.pts, c: b.c })),
    streets: geo.streets.map((st) => ({ id: st.id, segs: st.segs, label: st.label, ...(streetName.has(st.id) && { name: streetName.get(st.id) }) })),
    marks, party,
  };
}

// How hurt a foe looks, from the share of its hit points left. Players get the word, never numbers.
export const HEALTH = Object.freeze([
  { word: 'Unhurt', above: 1 },
  { word: 'Scratched', above: 0.75 },
  { word: 'Wounded', above: 0.5 },
  { word: 'Bloodied', above: 0.25 },
  { word: 'Near death', above: 0 },
]);
export function healthWord(hp, maxHp) {
  if (hp <= 0) return 'Down';
  if (hp >= maxHp) return 'Unhurt';
  return HEALTH.find((h) => h.above < 1 && hp / maxHp > h.above)?.word ?? 'Near death';
}

// The fight as players may see it: the turn order (rows with initiative), who acts, and how hurt
// each foe and ally looks. Foes go by their stat line's player name, else their creature type;
// rows are keyed by position, so stat line IDs and names never leave the server.
function playerFight(fight) {
  if (!fight || fight.shown === false) return null;
  const view = fightView(fight);
  const rows = view.rows.filter((r) => r.init !== null).map((r, i) => {
    const name = r.side === 'npc' ? r.line?.player?.name ?? r.line?.creatureType ?? 'Foe' : r.name;
    const row = { id: `f${i}`, side: r.side, name, acting: view.turn === r.key };
    if (r.side !== 'pc') row.members = r.members.map((m) => ({ label: m.label, health: healthWord(m.hp, r.maxHp) }));
    return row;
  });
  return { round: view.round, started: Boolean(view.turn), rows, waiting: view.rows.length - rows.length };
}

// Which district a player screen shows: the one on the table display, else the one the party is in.
export function shownDistrict(state, content) {
  if (state?.display?.view === 'district') return state.display.district;
  if (state?.party?.scale !== 'district') return null;
  let id = state.party.place;
  for (let i = 0; i < 4 && id; i++) {
    const r = content?.index.get(id)?.record;
    if (!r) return null;
    if (r.kind === 'district') return r.id;
    id = r.parent;
  }
  return null;
}

// state: the event store's state; content: the loaded content (or null); party: the map marker.
// districtMap(id): { geo, recs } for a district, or null (see district.js).
export function playerView({ state, content, party = null, account = null, districtMap = null }) {
  const places = [];
  for (const [id, fog] of Object.entries(state?.fog ?? {})) {
    const entry = content?.index.get(id);
    if (entry?.type !== 'place' || !entry.record.player?.name) continue;
    places.push({ id, fog, ...pick(entry.record.player, PLAYER_FIELDS.place) });
  }
  places.sort((a, b) => a.id.localeCompare(b.id));
  // Buildings are keyed by their atlas address; players get a plain position instead.
  let n = 0;
  for (const p of places) if (/^BW-/.test(p.id)) p.id = `place-${++n}`;
  const shown = districtMap ? shownDistrict(state, content) : null;
  const district = shown ? districtMap(shown) : null;
  return {
    party: party ? { x: party.x, y: party.y, ...(typeof party.label === 'string' && party.label && { label: party.label }) } : null,
    clock: state ? { day: state.clock.day, time: state.clock.time } : null,
    places,
    risk: state?.rounds?.round > 0 ? { pool: Math.min(state.rounds.pool, 6), at: 6 } : null,
    you: account?.role === 'player' ? { name: account.name, character: account.character ?? null } : null,
    display: state?.display?.view === 'district' ? 'district' : 'city',
    district: district ? playerDistrict(state, district) : null,
    fight: playerFight(state?.fight),
  };
}

// Strings from content that players must never see: every text outside a player block that is not
// also in one, other than record IDs. Used by the leak tests.
export function secretStrings(content, { min = 12 } = {}) {
  const shown = new Set();
  const hidden = new Set();
  const walk = (value, inPlayer) => {
    if (typeof value === 'string') { (inPlayer ? shown : hidden).add(value); return; }
    if (Array.isArray(value)) { value.forEach((v) => walk(v, inPlayer)); return; }
    if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, inPlayer || k === 'player');
  };
  for (const { record } of content.index.values()) walk(record, false);
  // Record IDs are addresses, not secrets: players' screens carry them to tell places apart.
  return [...hidden].filter((s) => s.length >= min && !content.index.has(s) && !shown.has(s) && ![...shown].some((p) => p.includes(s)));
}
