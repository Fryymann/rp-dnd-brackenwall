// One dice roller for every table. rng is a function returning [0, 1), so tests can fix the rolls.

const DICE = /^([1-9][0-9]*)d([1-9][0-9]*)([+-][0-9]+)?$/;

export function parseDice(expr) {
  const m = DICE.exec(String(expr).replace(/\s+/g, ''));
  if (!m) throw new Error(`"${expr}" is not a dice expression like 2d6+1.`);
  return { count: Number(m[1]), sides: Number(m[2]), modifier: Number(m[3] || 0) };
}

export const diceRange = (expr) => {
  const d = parseDice(expr);
  return [d.count + d.modifier, d.count * d.sides + d.modifier];
};

export function roll(expr, rng = Math.random) {
  const d = parseDice(expr);
  const dice = Array.from({ length: d.count }, () => 1 + Math.floor(rng() * d.sides));
  return { expr, dice, modifier: d.modifier, total: dice.reduce((a, b) => a + b, 0) + d.modifier };
}

const rowFor = (rows, n) => rows.find((r) => (r.range ? n >= r.range[0] && n <= r.range[1] : false));

// A table roll is a suggestion: it returns what came up; Ian chooses whether to use it.
export function rollTable(table, rng = Math.random) {
  const r = roll(table.dice, rng);
  const result = { table: table.id, dice: r.dice, total: r.total, row: rowFor(table.rows, r.total) || null };
  if (table.kind === 'overloaded') {
    const [low, middle, high] = [...r.dice].sort((a, b) => a - b);
    const same = new Set(r.dice).size;
    result.middle = middle;
    result.reaction = rowFor(table.middle || [], middle) || null;
    result.near = same === 2;
    result.surprise = same === 1;
    result.spread = high - low;
  }
  return result;
}
