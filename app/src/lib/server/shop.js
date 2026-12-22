// Fence rolls: a shipment's back-room stock and the next boat. Suggestions written as events, so the
// card, undo and every screen agree. Prices are each item's book value (2024 DMG by rarity).
import { roll, rollTable } from '../content/dice.js';
import { MINUTES_A_DAY } from '../clock.js';

const rec = (content, id) => content?.index.get(id)?.record ?? null;

export function shopOf(content, placeId) {
  const p = rec(content, placeId);
  if (!p?.shop) throw Object.assign(new Error(`${placeId} has no shop card.`), { status: 404 });
  return p;
}

// Roll how many items came in, then one table row each; a repeated row is fine (two potions).
export function rollStock(content, placeId, rng = Math.random) {
  const p = shopOf(content, placeId);
  const s = p.shop.stock;
  if (!s) throw Object.assign(new Error(`${p.name} has no stock table.`), { status: 400 });
  const table = rec(content, s.table);
  if (!table) throw Object.assign(new Error(`No table ${s.table}.`), { status: 400 });
  const n = Math.max(1, Math.min(8, roll(s.count, rng).total));
  const items = [];
  for (let i = 0; i < n; i++) {
    const row = rollTable(table, rng).row;
    if (!row) continue;
    const it = row.item ? rec(content, row.item) : null;
    items.push(it ? { name: it.name, gp: it.value ?? 0, item: row.item } : { name: row.text.slice(0, 120), gp: 0 });
  }
  return items;
}

// Days until the next boat, from the card's dice; returns the minute it arrives.
export function rollBoat(content, placeId, minute, rng = Math.random) {
  const p = shopOf(content, placeId);
  if (!p.shop.boats) throw Object.assign(new Error(`${p.name} has no boats.`), { status: 400 });
  const days = Math.max(1, roll(p.shop.boats.dice, rng).total);
  return { days, minute: minute + days * MINUTES_A_DAY };
}
