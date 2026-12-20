// Server side of the tracker: building a fight from content, the wander and loot rolls, and the
// Near list. Everything here reads content and state; changes go through events.
import { roll, rollTable } from '../content/dice.js';
import { encounterXp } from '../content/statline.js';
import { memberLabel } from '../tracker.js';

const rec = (content, id) => content?.index.get(id)?.record ?? null;
const typeOf = (content, id) => content?.index.get(id)?.type ?? null;

// The crawl a place belongs to (walking up parents), or null.
export function crawlOf(content, id) {
  for (let r = rec(content, id), n = 0; r && n < 10; r = rec(content, r.parent), n++) if (r.kind === 'crawl') return r;
  return null;
}
// The floor a place is on, or null.
export function floorOf(content, id) {
  for (let r = rec(content, id), n = 0; r && n < 10; r = rec(content, r.parent), n++) if (r.kind === 'floor') return r;
  return null;
}
const crawls = (content) => (content?.byType.place ?? []).filter((e) => e.record.kind === 'crawl').map((e) => e.record);

// The crawl the party is in, else the only crawl loaded, else null.
export function currentCrawl(content, state) {
  return (state.party && crawlOf(content, state.party.place)) || (crawls(content).length === 1 ? crawls(content)[0] : null);
}

// Lists for starting a fight: the encounters in content (with XP at their preset) and every stat line.
export function library(content, party) {
  const lines = new Map((content?.byType.statline ?? []).map((e) => [e.id, e.record]));
  const encounters = (content?.byType.encounter ?? []).map(({ record: e }) => {
    let xp = null;
    try { xp = encounterXp(e, lines, { party }); } catch {}
    return {
      id: e.id, name: e.name, place: e.place ?? null, placeName: rec(content, e.place)?.name ?? null,
      crawl: e.place ? crawlOf(content, e.place)?.name ?? null : null,
      who: e.who.map((g) => `${lines.get(g.statline)?.name ?? g.statline} × ${g.count}`).join(', '),
      preset: e.preset ?? 'standard', random: Boolean(e.random), xp: xp?.xp ?? null, band: xp?.band ?? null,
    };
  });
  const statlines = [...lines.values()].map((l) => ({ id: l.id, name: l.name, hp: l.hp, ac: l.ac, chassis: l.chassis ?? null }));
  return { encounters, statlines };
}

// groups: [{ statline, count }]. Returns the fight object for a fight.start event.
// NPCs share one initiative roll (d20 + the best initiative bonus) unless each group rolls its own.
export function buildFight(content, { name, groups, preset = 'standard', party = [], encounter = null, place = null, ownInitiative = false, guide = null }, rng = Math.random) {
  const combatants = party.map((p) => ({
    key: p.id, side: 'pc', name: p.name, sub: [p.className, p.player].filter(Boolean).join(' · '),
    ac: p.ac ?? 10, maxHp: p.maxHp ?? 1, init: null, members: [{ damage: 0 }],
  }));
  if (guide) {
    combatants.push({ key: guide.id, side: 'ally', name: guide.name, sub: 'guide · not in the budget', ac: guide.ac ?? 14, maxHp: guide.hp ?? 40, init: null, members: [{ damage: 0 }] });
  }
  const shared = roll('1d20', rng).total;
  const used = new Map();
  for (const g of groups) {
    const line = rec(content, g.statline);
    if (!line || typeOf(content, g.statline) !== 'statline') throw Object.assign(new Error(`No stat line ${g.statline}.`), { status: 400 });
    const count = Math.max(1, Math.min(20, typeof g.count === 'string' ? roll(g.count, rng).total : Math.round(g.count)));
    const n = (used.get(line.id) ?? 0) + 1;
    used.set(line.id, n);
    const bonus = line.initiative ?? 0;
    combatants.push({
      key: n === 1 ? line.id : `${line.id}#${n}`, side: 'npc', name: line.name,
      ac: line.ac, maxHp: line.hp, line, note: g.note ?? '',
      init: (ownInitiative ? roll('1d20', rng).total : shared) + bonus,
      members: Array.from({ length: count }, () => ({ damage: 0 })),
    });
  }
  if (!combatants.some((c) => c.side === 'npc')) throw Object.assign(new Error('A fight needs at least one stat line.'), { status: 400 });
  return { name, preset, encounter, place, combatants };
}

export function fightFromEncounter(content, id, opts, rng) {
  const e = rec(content, id);
  if (!e || typeOf(content, id) !== 'encounter') throw Object.assign(new Error(`No encounter ${id}.`), { status: 400 });
  return buildFight(content, { ...opts, name: e.name, groups: e.who, preset: e.preset ?? 'standard', encounter: e.id, place: e.place ?? null, ownInitiative: Boolean(e.ownInitiative) }, rng);
}

// Rolls a table and follows a row's link to another table (once), resolving names for display.
function rollAndName(content, table, rng) {
  const r = rollTable(table, rng);
  const row = r.row ?? {};
  const out = { table: table.id, tableName: table.name, dice: r.dice, total: r.total, text: row.text ?? 'No row for that roll.' };
  if (table.kind === 'overloaded') Object.assign(out, { near: r.near, surprise: r.surprise, reaction: r.reaction?.text ?? null });
  if (row.encounter) { out.encounter = row.encounter; out.encounterName = rec(content, row.encounter)?.name ?? row.encounter; }
  if (row.who) out.who = row.who.map((g) => ({ statline: g.statline, name: rec(content, g.statline)?.name ?? g.statline, count: typeof g.count === 'string' ? roll(g.count, rng).total : g.count }));
  if (row.item) { const it = rec(content, row.item); out.item = row.item; out.text += it ? ` (${it.name})` : ''; }
  if (row.table && rec(content, row.table)) out.then = rollAndName(content, rec(content, row.table), rng);
  return out;
}

// The crawl's wander table is T-<crawl id>-WANDER. Without one, a plain 3d6 so the risk still resolves.
export function wanderRoll(content, state, rng = Math.random) {
  const crawl = currentCrawl(content, state);
  const table = crawl && rec(content, `T-${crawl.id}-WANDER`);
  if (table) return rollAndName(content, table, rng);
  const r = roll('3d6', rng);
  const same = new Set(r.dice).size;
  return { table: null, dice: r.dice, total: r.total, text: crawl ? `No wander table for ${crawl.name} (T-${crawl.id}-WANDER).` : 'No crawl in play: read the 3d6 yourself.', near: same === 2, surprise: same === 1 };
}

// One loot roll for the whole encounter: its first loot table, or its listed items.
export function lootRoll(content, encounterId, rng = Math.random) {
  const e = rec(content, encounterId);
  const refs = e?.loot ?? [];
  const table = refs.map((id) => rec(content, id)).find((r, i) => r && typeOf(content, refs[i]) === 'table');
  if (table) {
    const r = rollAndName(content, table, rng);
    return { ...r, text: r.then ? `${r.text} ${r.then.text}` : r.text };
  }
  const items = refs.filter((id) => typeOf(content, id) === 'item').map((id) => rec(content, id).name);
  return items.length ? { table: null, text: items.join(', ') } : null;
}

// What is near: where the party is, each exit's scouting line, the Near entries, and loot left in
// rooms the party has entered but not looted.
export function nearView(content, state) {
  const here = state.party ? rec(content, state.party.place) : null;
  const floor = state.party ? floorOf(content, state.party.place) : null;
  const crawl = currentCrawl(content, state);
  const guide = crawl?.guide ? rec(content, crawl.guide) : (content?.byType.person ?? []).find((p) => p.record.guide)?.record ?? null;
  const steps = (here?.exits ?? []).filter((x) => x.kind !== 'secret' || state.ticks[x.id]?.found).map((x) => {
    const to = rec(content, x.to);
    const scout = x.scout ? Object.entries(x.scout).map(([k, v]) => `${k}: ${v}`).join(' · ') : '';
    const lock = x.lock && x.lock.kind !== 'none' ? `${x.lock.kind}${x.lock.dc ? ` (DC ${x.lock.dc})` : ''}` : '';
    const seen = state.fog[x.to];
    const peek = to?.encounter && !state.ticks[to.encounter]?.done ? rec(content, to.encounter)?.doing ?? '' : '';
    return { id: x.id ?? x.to, to: x.to, name: to?.name ?? x.to, kind: x.kind ?? 'door', seen: seen ?? 'unseen', line: [scout, lock, seen ? '' : peek].filter(Boolean).join(' · ') || x.note || '' };
  });
  const left = [];
  for (const [id, fog] of Object.entries(state.fog)) {
    const r = rec(content, id);
    if (fog !== 'entered' || !r?.loot?.length || state.ticks[id]?.looted) continue;
    left.push({ id, name: r.name, loot: r.loot.map((x) => rec(content, x)?.name ?? x).join(', ') });
  }
  return {
    here: here ? { id: here.id, name: here.name, floor: floor?.name ?? null, crawl: crawl?.name ?? null } : null,
    guide: guide ? { id: guide.id ?? crawl?.guide, name: guide.player?.name ?? guide.name } : null,
    steps, left,
  };
}

export const groupLabel = memberLabel;
