// Shop prices. Old Mags (approved by Ian, Dec 20): start from the 2024 book price, mark it up by how
// known and flush the party looks, then the mood roll moves it. Shared by the card and the tests.

// The mood band a roll total falls in: the highest band whose min the total reaches.
export function moodBand(mood, total) {
  if (!Array.isArray(mood) || !mood.length || !Number.isFinite(total)) return null;
  const sorted = [...mood].sort((a, b) => a.min - b.min);
  let band = sorted[0];
  for (const m of sorted) if (total >= m.min) band = m;
  return band;
}

// Round to a price a shopkeeper would say: whole gp from 10 gp up, else to the silver.
export function roundPrice(gp) {
  if (!(gp > 0)) return 0;
  return gp >= 10 ? Math.round(gp) : Math.round(gp * 10) / 10;
}

// book: the item's book price in gp. famePct: the markup (0, 25, 50). total: the mood roll, or null
// before it is rolled. Returns the asking price, the band and the final price.
export function fencePrice(book, famePct, mood, total = null) {
  const asking = roundPrice(book * (1 + (famePct ?? 0) / 100));
  const band = total === null || total === undefined || total === '' ? null : moodBand(mood, Number(total));
  const final = band ? roundPrice(asking * (1 + band.pct / 100)) : asking;
  return { book, asking, band, final };
}

export const gpLabel = (gp) => (gp >= 1 || gp === 0 ? `${gp.toLocaleString('en-US')} gp` : `${Math.round(gp * 10)} sp`);

// Standard shops (approved by Ian, Dec 20): one Persuasion roll against a DC set by the relationship
// step. Meet it: 10% off. Beat it by 5 or more: 20% off (never below the floor, 80% of book).
// Fail: the asking price. A natural 1 offends the keeper.
export const STEPS = ['stranger', 'known', 'regular', 'trusted'];
export const HAGGLE_DC = Object.freeze({ stranger: 15, known: 13, regular: 11, trusted: 9 });
export function haggle(book, step, total, { dcs = {}, natural1 = false } = {}) {
  const dc = dcs[step] ?? HAGGLE_DC[step] ?? HAGGLE_DC.stranger;
  const floor = roundPrice(book * 0.8);
  if (total === null || total === undefined || total === '' || !Number.isFinite(Number(total))) return { dc, price: roundPrice(book), off: 0, result: 'roll' };
  if (natural1) return { dc, price: roundPrice(book), off: 0, result: 'offended' };
  const t = Number(total);
  const off = t >= dc + 5 ? 20 : t >= dc ? 10 : 0;
  return { dc, price: Math.max(floor, roundPrice(book * (1 - off / 100))), off, result: off ? 'down' : 'asking' };
}
