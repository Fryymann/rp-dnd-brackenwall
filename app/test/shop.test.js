// Shop cards (Dec 20): Old Mags' fence prices and stock, standard haggling, the shop events.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadContent } from '../src/lib/content/load.js';
import { fencePrice, moodBand, haggle, roundPrice, gpLabel } from '../src/lib/shop.js';
import { rollStock, rollBoat } from '../src/lib/server/shop.js';
import { openEvents } from '../src/lib/server/events.js';
import { playerView } from '../src/lib/server/projection.js';

const root = join(import.meta.dirname, '../..');
const content = loadContent(join(root, 'content'), { samples: false });
const rec = (id) => content.index.get(id)?.record;
const mags = rec('BW-N36-12');
const lq = rec('BW-S08-01');
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('Mags: fame marks up, the mood roll moves it', () => {
  const mood = mags.shop.mood;
  assert.equal(moodBand(mood, 3).pct, 25);
  assert.equal(moodBand(mood, 10).pct, 0);
  assert.equal(moodBand(mood, 19).pct, -25);
  assert.equal(moodBand(mood, 24).pct, -50);
  assert.deepEqual(fencePrice(400, 0, mood, null), { book: 400, asking: 400, band: null, final: 400 });
  const r = fencePrice(400, 25, mood, 15);
  assert.equal(r.asking, 500);
  assert.equal(r.final, 375);
  assert.equal(fencePrice(50, 50, mood, 2).final, 94, 'rounded to whole gp');
  assert.equal(roundPrice(1.26), 1.3);
  assert.equal(gpLabel(0.5), '5 sp');
  assert.equal(gpLabel(4000), '4,000 gp');
});

test('standard haggle: DC by step, 10% or 20% off, floor 80%, natural 1 offends', () => {
  assert.deepEqual(haggle(100, 'stranger', null), { dc: 15, price: 100, off: 0, result: 'roll' });
  assert.equal(haggle(100, 'stranger', 14).result, 'asking');
  assert.equal(haggle(100, 'stranger', 15).price, 90);
  assert.equal(haggle(100, 'stranger', 20).price, 80);
  assert.equal(haggle(100, 'trusted', 9).price, 90);
  assert.equal(haggle(100, 'known', 25, { natural1: true }).result, 'offended');
  assert.equal(haggle(100, 'regular', 11, { dcs: { regular: 14 } }).result, 'asking', 'card DCs win');
});

test('content: Mags is a fence with a stock table of priced items; Naevys is a standard shop', () => {
  assert.equal(mags.shop.kind, 'fence');
  const table = rec(mags.shop.stock.table);
  assert.ok(table, 'stock table exists');
  for (const row of table.rows) {
    if (!row.item) continue;
    const it = rec(row.item);
    assert.ok(it, row.item);
    assert.ok(it.value > 0, `${row.item} has a book price`);
  }
  assert.equal(lq.shop.kind, 'standard');
  assert.equal(lq.parent, undefined, 'outside the East Ward');
  assert.ok(lq.people.includes('P-NAEVYS'));
  assert.ok(lq.shop.special.length <= 4);
});

test('rolling stock and boats', () => {
  const items = rollStock(content, 'BW-N36-12', seq(0.99, 0.0, 0.5, 0.25, 0.75));
  assert.ok(items.length >= 2 && items.length <= 5, '1d4+1 items');
  for (const it of items) assert.ok(it.gp > 0 && it.item?.startsWith('IT-MAGS-'));
  const b = rollBoat(content, 'BW-N36-12', 600, seq(0.0));
  assert.equal(b.days, 2, '2d6 at the bottom');
  assert.equal(b.minute, 600 + 2 * 1440);
  assert.throws(() => rollStock(content, 'BW-S08-01'), /no stock table/);
  assert.throws(() => rollStock(content, 'BW-N39-L01'), /no shop card/);
});

test('shop events: stock, sold, boat, special, remember; undo; players see none of it', () => {
  const ev = openEvents(new DatabaseSync(':memory:'));
  const ctx = { known: (id) => !!content.index.get(id) };
  ev.append('shop.stock', { place: 'BW-N36-12', items: [{ name: 'Potion of Healing', gp: 50, item: 'IT-MAGS-HEAL' }, { name: 'Bag of Holding', gp: 400 }] }, { ctx });
  ev.append('shop.sold', { place: 'BW-N36-12', index: 1, on: true }, { ctx });
  ev.append('shop.boat', { place: 'BW-N36-12', minute: 5000 }, { ctx });
  ev.append('shop.special', { place: 'BW-S08-01', index: 0 }, { ctx });
  ev.append('shop.remember', { place: 'BW-N36-12', kind: 'spend', text: 'Paid 300 gp cash for the rope' }, { ctx });
  let s = ev.state();
  const m = s.shops['BW-N36-12'];
  assert.equal(m.stock.length, 2);
  assert.equal(m.stock[1].sold, true);
  assert.equal(m.boat, 5000);
  assert.equal(m.log[0].text, 'Paid 300 gp cash for the rope');
  assert.equal(s.shops['BW-S08-01'].special, 0);
  assert.throws(() => ev.append('shop.sold', { place: 'BW-N36-12', index: 9, on: true }, { ctx }));
  assert.throws(() => ev.append('shop.stock', { place: 'BW-NOPE', items: [] }, { ctx }));
  assert.throws(() => ev.append('shop.remember', { place: 'BW-N36-12', kind: 'gossip', text: 'x' }, { ctx }));
  ev.undo();
  assert.equal(ev.state().shops['BW-N36-12'].log.length, 0);
  s = ev.state();
  const json = JSON.stringify(playerView({ state: s, content, account: { role: 'player', name: 'Josh', character: 'Barklar' } }));
  assert.ok(!json.includes('Bag of Holding') && !json.includes('shops'), 'no shop state for players');
});
