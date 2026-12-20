// What players may be sent, built on the server from an allowlist (AGENTS.md contract 3). Nothing
// here copies a whole record: only a record's `player` block, the fog state of places the party
// has seen, the party marker and the day and time. Signed-in players also get their own name.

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

// state: the event store's state; content: the loaded content (or null); party: the map marker.
export function playerView({ state, content, party = null, account = null }) {
  const places = [];
  for (const [id, fog] of Object.entries(state?.fog ?? {})) {
    const entry = content?.index.get(id);
    if (entry?.type !== 'place' || !entry.record.player?.name) continue;
    places.push({ id, fog, ...pick(entry.record.player, PLAYER_FIELDS.place) });
  }
  places.sort((a, b) => a.id.localeCompare(b.id));
  return {
    party: party ? { x: party.x, y: party.y, ...(typeof party.label === 'string' && party.label && { label: party.label }) } : null,
    clock: state ? { day: state.clock.day, time: state.clock.time } : null,
    places,
    risk: state?.rounds?.round > 0 ? { pool: Math.min(state.rounds.pool, 6), at: 6 } : null,
    you: account?.role === 'player' ? { name: account.name, character: account.character ?? null } : null,
  };
}

// Strings from content that players must never see: every text outside a player block that is not
// also in one. Used by the leak tests.
export function secretStrings(content, { min = 12 } = {}) {
  const shown = new Set();
  const hidden = new Set();
  const walk = (value, inPlayer) => {
    if (typeof value === 'string') { (inPlayer ? shown : hidden).add(value); return; }
    if (Array.isArray(value)) { value.forEach((v) => walk(v, inPlayer)); return; }
    if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, inPlayer || k === 'player');
  };
  for (const { record } of content.index.values()) walk(record, false);
  return [...hidden].filter((s) => s.length >= min && !shown.has(s) && ![...shown].some((p) => p.includes(s)));
}
