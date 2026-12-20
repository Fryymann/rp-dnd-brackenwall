// Event types for shops: a fence's back-room stock (rolled when a boat comes in), items sold from it,
// when the next boat is due, and what the keeper remembers about the party.
export function shopTypes({ need, isInt, isId }) {
  const text = (s, max = 200) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
  const shop = (s, place) => (s.shops[place] ||= { stock: [], boat: null, log: [] });
  const knownPlace = (d, ctx) => need(isId(d.place) && ctx.known(d.place), `Unknown place: ${d.place}`);
  return {
    'shop.stock': {
      check: (d, ctx) => {
        knownPlace(d, ctx);
        need(Array.isArray(d.items) && d.items.length <= 8, 'items is a list of up to 8.');
        for (const it of d.items) {
          need(it && text(it.name, 120), 'Each item has a name.');
          need(typeof it.gp === 'number' && it.gp >= 0 && it.gp <= 1e6, 'Each item has a gp price.');
          need(it.item === undefined || isId(it.item), 'item is an item ID.');
        }
      },
      apply: (s, d, e) => {
        const sh = shop(s, d.place);
        sh.stock = d.items.map((it) => ({ name: it.name.trim(), gp: it.gp, item: it.item ?? null, sold: false }));
        sh.stockedAt = s.minute;
      },
      describe: (d, ctx) => `${ctx.name(d.place)}: new stock (${d.items.length} item${d.items.length === 1 ? '' : 's'})`,
    },
    'shop.sold': {
      check: (d, ctx) => { knownPlace(d, ctx); need(isInt(d.index, 0, 7), 'index is the stock line.'); need(typeof d.on === 'boolean', 'on is true or false.'); },
      apply: (s, d) => {
        const it = s.shops[d.place]?.stock?.[d.index];
        need(it, 'No such stock line.');
        it.sold = d.on;
      },
      describe: (d, ctx) => `${ctx.name(d.place)}: stock line ${d.index + 1} ${d.on ? 'sold' : 'back on the shelf'}`,
    },
    'shop.boat': {
      check: (d, ctx) => { knownPlace(d, ctx); need(d.minute === null || isInt(d.minute, 0, 3650 * 1440), 'minute is when the boat comes, or null.'); },
      apply: (s, d) => { shop(s, d.place).boat = d.minute; },
      describe: (d, ctx) => (d.minute === null ? `${ctx.name(d.place)}: no boat expected` : `${ctx.name(d.place)}: next boat set`),
    },
    // A standard shop's special slot: which special item is out on the counter (null: none).
    'shop.special': {
      check: (d, ctx) => { knownPlace(d, ctx); need(d.index === null || isInt(d.index, 0, 3), 'index is the special item, or null.'); },
      apply: (s, d) => { shop(s, d.place).special = d.index; },
      describe: (d, ctx) => (d.index === null ? `${ctx.name(d.place)}: special item put away` : `${ctx.name(d.place)}: special item out`),
    },
    'shop.remember': {
      check: (d, ctx) => { knownPlace(d, ctx); need(['spend', 'sold', 'favor', 'note'].includes(d.kind), 'kind is spend, sold, favor or note.'); need(text(d.text), 'What happened, in a line.'); },
      apply: (s, d, e) => { shop(s, d.place).log.unshift({ kind: d.kind, text: d.text.trim(), minute: s.minute, seq: e.seq }); },
      describe: (d, ctx) => `${ctx.name(d.place)} remembers: ${d.text}`,
    },
  };
}
