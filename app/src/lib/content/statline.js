// Stat-line math: multipliers, an XP estimate from the numbers, and difficulty against the 2024
// encounter budget. Homebrew stat lines have no official CR, so XP is estimated the classic way:
// a defensive rating from HP and AC, an offensive rating from damage per round and to-hit (or save
// DC), averaged, with XP read between the table's rows. It is a guide for Ian, not a promise of balance.

// [cr, label, expected AC, max HP, expected to-hit, max damage per round, expected save DC, XP]
const ROWS = [
  [0, '0', 13, 6, 3, 1, 13, 10],
  [0.125, '1/8', 13, 35, 3, 3, 13, 25],
  [0.25, '1/4', 13, 49, 3, 5, 13, 50],
  [0.5, '1/2', 13, 70, 3, 8, 13, 100],
  [1, '1', 13, 85, 3, 14, 13, 200],
  [2, '2', 13, 100, 3, 20, 13, 450],
  [3, '3', 13, 115, 4, 26, 13, 700],
  [4, '4', 14, 130, 5, 32, 14, 1100],
  [5, '5', 15, 145, 6, 38, 15, 1800],
  [6, '6', 15, 160, 6, 44, 15, 2300],
  [7, '7', 15, 175, 6, 50, 15, 2900],
  [8, '8', 16, 190, 7, 56, 16, 3900],
  [9, '9', 16, 205, 7, 62, 16, 5000],
  [10, '10', 17, 220, 7, 68, 16, 5900],
  [11, '11', 17, 235, 8, 74, 17, 7200],
  [12, '12', 17, 250, 8, 80, 17, 8400],
  [13, '13', 18, 265, 8, 86, 18, 10000],
  [14, '14', 18, 280, 8, 92, 18, 11500],
  [15, '15', 18, 295, 8, 98, 18, 13000],
  [16, '16', 18, 310, 9, 104, 18, 15000],
  [17, '17', 19, 325, 10, 110, 19, 18000],
  [18, '18', 19, 340, 10, 116, 19, 20000],
  [19, '19', 19, 355, 10, 122, 19, 22000],
  [20, '20', 19, 400, 10, 140, 19, 25000],
].map(([cr, label, ac, hp, toHit, dpr, dc, xp]) => ({ cr, label, ac, hp, toHit, dpr, dc, xp }));

// 2024 encounter budget per character: [Low, Moderate, High] by level.
const BUDGET = [
  null, [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100],
  [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100],
  [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800],
  [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000],
];

export const DEFAULT_PARTY = Object.freeze({ size: 2, level: 7 });

// hp and damage multiply; toHit and ac add; count multiplies the number in each group.
export const PRESETS = Object.freeze({
  quick: Object.freeze({ label: 'Quick', hp: 0.75, damage: 1, toHit: 0, ac: 0, count: 1 }),
  standard: Object.freeze({ label: 'Standard', hp: 1, damage: 1, toHit: 0, ac: 0, count: 1 }),
  hard: Object.freeze({ label: 'Hard', hp: 1.25, damage: 1.25, toHit: 1, ac: 1, count: 1 }),
});

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const dieAverage = (dice) => { const [n, s] = dice.split('d').map(Number); return (n * (s + 1)) / 2; };

export function averageDamage(damage) {
  if (!damage) return 0;
  return dieAverage(damage.dice) + (damage.bonus || 0);
}
// The Combat Toolkit's "fixed" damage: the average, rounded down, never below 1.
export const fixedDamage = (damage) => Math.max(1, Math.floor(averageDamage(damage)));

export function damageText(damage) {
  const b = damage.bonus || 0;
  return `${damage.dice}${b > 0 ? ` + ${b}` : b < 0 ? ` - ${-b}` : ''} ${damage.type} (fixed ${fixedDamage(damage)})`;
}

export function resolveMultipliers(m = 'standard') {
  const base = typeof m === 'string' ? PRESETS[m] : { ...PRESETS.standard, ...m };
  if (!base) throw new Error(`Unknown preset "${m}".`);
  return {
    hp: clamp(Number(base.hp), 0.25, 4), damage: clamp(Number(base.damage), 0.25, 4),
    toHit: clamp(Math.round(base.toHit), -5, 5), ac: clamp(Math.round(base.ac), -5, 5), count: clamp(Number(base.count), 0.25, 4),
  };
}

// Damage multiplier is folded into the bonus so the line can still be rolled at the table.
function scaleDamage(damage, mult) {
  if (!damage || mult === 1) return damage;
  const extra = Math.round(averageDamage(damage) * (mult - 1));
  return { ...damage, bonus: (damage.bonus || 0) + extra };
}

// A copy of the stat line with the multipliers applied (HP and AC changes stay whole numbers).
export function applyMultipliers(line, multipliers = 'standard') {
  const m = resolveMultipliers(multipliers);
  const action = (a) => ({
    ...a,
    ...(a.toHit !== undefined && { toHit: a.toHit + m.toHit }),
    ...(a.save && { save: { ...a.save, dc: a.save.dc + m.toHit } }),
    ...(a.damage && { damage: scaleDamage(a.damage, m.damage) }),
  });
  const out = {
    ...line,
    hp: Math.max(1, Math.round(line.hp * m.hp)),
    ac: line.ac + m.ac,
    actions: line.actions.map(action),
  };
  if (line.special) out.special = line.special.map(action);
  if (line.lair) out.lair = { ...line.lair, actions: line.lair.actions.map(action) };
  return out;
}

// Damage per round: the best at-will action, or a once-per-encounter action spread over three
// rounds, whichever is higher, plus the best lair action. Save effects count as one target failing.
export function offense(line) {
  const all = [...line.actions, ...(line.special || [])];
  const per = (a) => averageDamage(a.damage) * (a.times || 1);
  const limited = (a) => a.uses && a.uses !== 'at will';
  const atWill = all.filter((a) => !limited(a));
  const best = atWill.reduce((b, a) => (per(a) > per(b) ? a : b), atWill[0] || all[0]);
  let dpr = best ? per(best) : 0;
  for (const a of all.filter(limited)) dpr = Math.max(dpr, (per(a) + 2 * (best ? per(best) : 0)) / 3);
  const lair = line.lair ? Math.max(0, ...line.lair.actions.map((a) => averageDamage(a.damage))) : 0;
  const lead = best?.toHit !== undefined ? { toHit: best.toHit } : best?.save ? { dc: best.save.dc } : {};
  return { dpr: dpr + lair, ...lead };
}

// Where a value sits in the table, as a continuous index: 3.5 is halfway through row 4's range.
function position(value, key) {
  for (let i = 0; i < ROWS.length; i++) {
    if (value <= ROWS[i][key]) {
      const low = i === 0 ? 0 : ROWS[i - 1][key];
      return Math.max(0, i - 1 + (value - low) / (ROWS[i][key] - low));
    }
  }
  return ROWS.length - 1;
}
const rowAt = (pos) => ROWS[clamp(Math.round(pos), 0, ROWS.length - 1)];

// Defence from HP (one row per 2 AC off the expected), offence from damage per round (one row per
// 2 points of to-hit or DC off the expected), averaged. XP is read between rows, so every change to
// a stat line, multipliers included, moves it a little.
export function estimate(line) {
  const hp = position(line.hp, 'hp');
  const defensive = clamp(hp + (line.ac - rowAt(hp).ac) / 2, 0, ROWS.length - 1);
  const o = offense(line);
  const dpr = position(o.dpr, 'dpr');
  const lead = o.toHit !== undefined ? o.toHit - rowAt(dpr).toHit : o.dc !== undefined ? o.dc - rowAt(dpr).dc : 0;
  const offensive = clamp(dpr + lead / 2, 0, ROWS.length - 1);
  const at = (defensive + offensive) / 2;
  const lo = Math.floor(at);
  const hi = Math.min(lo + 1, ROWS.length - 1);
  const xp = Math.round((ROWS[lo].xp + (ROWS[hi].xp - ROWS[lo].xp) * (at - lo)) / 10) * 10;
  return { cr: rowAt(at).cr, crLabel: rowAt(at).label, xp, dpr: Math.round(o.dpr * 10) / 10, defensive: rowAt(defensive).label, offensive: rowAt(offensive).label };
}

// XP for one creature: the stat line's own xp if Ian set one (Standard only), else the estimate.
export function xpOf(line, multipliers = 'standard') {
  const m = resolveMultipliers(multipliers);
  const standard = m.hp === 1 && m.damage === 1 && m.toHit === 0 && m.ac === 0;
  if (standard && line.xp !== undefined) return line.xp;
  return estimate(applyMultipliers(line, m)).xp;
}

export function budget(party = DEFAULT_PARTY) {
  const row = BUDGET[party.level];
  if (!row || !(party.size >= 1)) throw new Error(`No 2024 budget for ${party.size} level ${party.level} characters.`);
  const [low, moderate, high] = row.map((x) => x * party.size);
  return { low, moderate, high };
}

export function band(xp, party = DEFAULT_PARTY) {
  const b = budget(party);
  if (xp > b.high) return 'over High';
  if (xp >= b.high) return 'High';
  if (xp >= b.moderate) return 'Moderate';
  if (xp >= b.low) return 'Low';
  return 'under Low';
}

// Encounter with its stat lines looked up: { who: [{ statline, count }] }, lines: id -> stat line.
export function encounterXp(encounter, lines, { multipliers = encounter.preset || 'standard', party = DEFAULT_PARTY } = {}) {
  const m = resolveMultipliers(multipliers);
  const groups = encounter.who.map((g) => {
    const line = lines.get ? lines.get(g.statline) : lines[g.statline];
    if (!line) throw new Error(`${encounter.id}: stat line ${g.statline} not found.`);
    const count = Math.max(1, Math.round(g.count * m.count));
    const each = xpOf(line, m);
    return { statline: line.id, name: line.name, count, each, xp: each * count, hp: applyMultipliers(line, m).hp };
  });
  const xp = groups.reduce((s, g) => s + g.xp, 0);
  return { xp, band: band(xp, party), budget: budget(party), groups, multipliers: m };
}
