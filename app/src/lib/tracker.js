// The tracker's shared rules, used by the server (events) and the phone page alike.
import { roll, parseDice } from './content/dice.js';
import { applyMultipliers, band, budget, DEFAULT_PARTY, damageText, xpOf } from './content/statline.js';

export const ROUND_MINUTES = 10;
export const POOL_AT = 6; // a wander roll is suggested every 6 rounds (an hour)

export const SPENDS = Object.freeze({
  study: { label: 'Study', rounds: 1, done: 'Studied a room' },
  find: { label: 'Find', rounds: 1, done: 'Searched for something' },
  scout: { label: 'Scout a door', rounds: 1, done: 'Scouted a door' },
  search: { label: 'Search', rounds: 1, done: 'Short search' },
  move: { label: 'Move on', rounds: 1, done: 'Moved on' },
  rest: { label: 'Short rest', rounds: 6, done: 'Short rest' },
});

export const NEAR_KINDS = Object.freeze({
  alarm: { label: 'Alarm' },
  timer: { label: 'Timer' },
  wander: { label: 'Wander' },
  note: { label: 'Note' },
});

// 2024 conditions, plus concentration, which the DM tracks the same way.
export const CONDITIONS = Object.freeze([
  'blinded', 'charmed', 'concentrating', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated',
  'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
]);

export const memberLabel = (i) => String.fromCharCode(65 + i); // A, B, C ...

// A combatant's numbers under the fight's preset. Stat lines scale; party members and allies do not.
export function scaled(c, preset) {
  if (c.side !== 'npc' || !c.line) return { ac: c.ac, maxHp: c.maxHp, sub: c.sub ?? '' };
  const line = applyMultipliers(c.line, preset);
  const a = line.actions[0];
  const attack = a ? `${a.name.toLowerCase()} ${a.toHit !== undefined ? `+${a.toHit}` : a.save ? `DC ${a.save.dc}` : ''}${a.damage ? `, ${damageText(a.damage).replace(/ \(fixed.*\)$/, '')}` : ''}` : '';
  return { ac: line.ac, maxHp: line.hp, sub: [attack, c.note].filter(Boolean).join(' · ') };
}

// The fight as the tracker shows it: rows in initiative order, HP under the preset, who acts, and
// the difficulty readout against the 2024 budget.
export function fightView(fight, { party = DEFAULT_PARTY } = {}) {
  if (!fight) return null;
  const rows = fight.combatants.map((c, i) => {
    const s = scaled(c, fight.preset);
    const members = c.members.map((m, j) => ({ label: memberLabel(j), hp: Math.max(0, s.maxHp - m.damage), damage: m.damage }));
    const up = members.filter((m) => m.hp > 0).length;
    return { ...c, ...s, members, up, down: up === 0, hp: members[0].hp, order: i };
  });
  rows.sort((a, b) => {
    if (a.init === null && b.init === null) return a.order - b.order;
    if (a.init === null) return 1;
    if (b.init === null) return -1;
    return b.init - a.init || (a.side === 'pc' ? -1 : 0) - (b.side === 'pc' ? -1 : 0) || a.order - b.order;
  });
  const missing = rows.filter((r) => r.init === null);
  const npcs = fight.combatants.filter((c) => c.side === 'npc' && c.line);
  const xp = npcs.reduce((sum, c) => sum + xpOf(c.line, fight.preset) * c.members.length, 0);
  let readout = null;
  try { readout = { xp, band: band(xp, party), budget: budget(party), party }; } catch { readout = { xp, band: '', budget: null, party }; }
  return { ...fight, rows, missing, readout, acting: rows.find((r) => r.key === fight.turn) ?? null };
}

// Who acts after the current one: the next row in order that is still up (party members at 0 HP
// still get a turn for death saves). Returns { key, round }, or null if nobody can act.
export function nextTurn(view) {
  const live = view.rows.filter((r) => r.init !== null && (r.side === 'pc' || !r.down));
  if (!live.length) return null;
  if (!view.turn) return { key: live[0].key, round: view.round };
  const at = view.rows.findIndex((r) => r.key === view.turn);
  for (let step = 1; step <= view.rows.length; step++) {
    const r = view.rows[(at + step) % view.rows.length];
    if (live.includes(r)) return { key: r.key, round: view.round + (at + step >= view.rows.length ? 1 : 0) };
  }
  return null;
}

// The party the budget is for: the DM's setting, else the PCs in content, else two level 7s.
export function budgetParty(state, members = []) {
  if (state.budgetParty) return state.budgetParty;
  if (members.length) return { size: members.length, level: Math.max(...members.map((m) => m.level)) };
  return { ...DEFAULT_PARTY };
}

export const hhmm = (rounds) => {
  const m = rounds * ROUND_MINUTES;
  const h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
};

// Body loot (from the Hollow Descent tracker): each downed foe can be searched once. A stat line's
// `loot` gives a chance of coins and a chance for each item; the result is stored on the body.
const GP = { cp: 0.01, sp: 0.1, gp: 1 };
// A body with no loot of its own (a stat line written before loot, a fight started on an older
// build, a hand-made foe) still gets a small roll by what it is. Values stay pocket change.
const KIN_LOOT = {
  Humanoid: { coins: { chance: 60, dice: '2d6', unit: 'sp' }, items: [{ chance: 15, text: 'A small personal thing: a charm, a letter, a lucky coin.', gp: 1 }], none: 'Empty pockets.' },
  Undead: { coins: { chance: 30, dice: '1d6', unit: 'cp' }, items: [{ chance: 10, text: 'A tarnished keepsake from its old life.', gp: 2 }], none: 'Rags and bone.' },
  Beast: { items: [{ chance: 5, text: 'Something it swallowed, shiny and small.', gp: 2 }], none: 'Nothing a beast carries.' },
  Ooze: { items: [{ chance: 10, text: 'An undigested buckle or coin.', gp: 2 }], none: 'Whatever it swallowed has dissolved.' },
};
const ANY_LOOT = { coins: { chance: 40, dice: '1d6', unit: 'sp' }, items: [], none: 'Nothing worth taking.' };
export const lootFor = (line) => line?.loot ?? KIN_LOOT[line?.creatureType] ?? ANY_LOOT;
export function lootRoll(loot, rng = Math.random) {
  loot ??= ANY_LOOT;
  const pct = () => 1 + Math.floor(rng() * 100);
  let coins = null;
  if (loot.coins && pct() <= loot.coins.chance) coins = { n: roll(loot.coins.dice, rng).total, unit: loot.coins.unit };
  const found = (loot.items ?? []).filter((it) => pct() <= it.chance);
  const gp = Math.round(((coins ? coins.n * GP[coins.unit] : 0) + found.reduce((a, it) => a + (it.gp ?? 0), 0)) * 100) / 100;
  const out = { coins, items: found.map((it) => it.text), gp };
  if (!coins && !found.length) out.none = loot.none ?? 'Nothing worth taking.';
  return out;
}
export const lootText = (r) => [r.coins ? `${r.coins.n} ${r.coins.unit}` : '', ...r.items].filter(Boolean).join(' · ') || r.none || 'Nothing';

// What a body is worth on average, in gp, for the treasure budget.
export function lootValue(loot) {
  if (!loot) return 0;
  let v = 0;
  if (loot.coins) { const d = parseDice(loot.coins.dice); v += (loot.coins.chance / 100) * (d.count * (d.sides + 1) / 2 + d.modifier) * GP[loot.coins.unit]; }
  for (const it of loot.items ?? []) v += (it.chance / 100) * (it.gp ?? 0);
  return v;
}

// The bodies in a fight view: each downed foe's member, searched or not, and the running total.
export function bodies(view) {
  const list = [];
  for (const r of view?.rows ?? []) {
    if (r.side !== 'npc') continue;
    r.members.forEach((m, j) => { if (m.hp === 0) list.push({ key: r.key, member: j, name: r.members.length > 1 ? `${r.name} ${m.label}` : r.name, loot: lootFor(r.line), found: fightMember(view, r.key, j)?.loot ?? null }); });
  }
  const searched = list.filter((b) => b.found);
  const coins = { cp: 0, sp: 0, gp: 0 };
  for (const b of searched) if (b.found.coins) coins[b.found.coins.unit] += b.found.coins.n;
  return { list, unsearched: list.filter((b) => !b.found), coins, items: searched.flatMap((b) => b.found.items), gp: Math.round(searched.reduce((a, b) => a + b.found.gp, 0) * 100) / 100 };
}
const fightMember = (view, key, j) => view.combatants?.find((c) => c.key === key)?.members[j];
