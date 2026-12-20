// The binder's view of one crawl: floors with their rooms, the encounters, people, items and facts
// the crawl uses, and the level checklist. DM only: this is the whole record, secrets included.
import { encounterXp } from '../content/statline.js';
import { rollTable } from '../content/dice.js';
import { crawlOf, floorOf } from './crawl.js';
import { layerId, checkId } from '../binder.js';

const rec = (content, id) => content?.index.get(id)?.record ?? null;
const typeOf = (content, id) => content?.index.get(id)?.type ?? null;

// Door and feature IDs (CH-F1-D04, a feature's id) are not records, but fog and ticks can name them.
export function subIds(content) {
  const out = new Map(); // id -> a name for "Just happened"
  for (const { record: r } of content?.byType.place ?? []) {
    for (const x of r.exits ?? []) if (x.id && !out.has(x.id)) out.set(x.id, `${x.kind === 'secret' ? 'Secret way' : 'Way'} from ${r.name} to ${rec(content, x.to)?.name ?? x.to}`);
    for (const f of r.features ?? []) if (f.id) out.set(f.id, f.name);
    // Checks the room panel can mark as passed: <room>-L1.. for layers, <room>-K1.. for checks.
    (r.layers ?? []).forEach((l, i) => out.set(layerId(r, i), `${r.name}: ${l.action ?? l.text.slice(0, 40)}`));
    (r.checks ?? []).forEach((c, i) => out.set(checkId(r, i), `${r.name}: ${c.skill} check`));
  }
  return out;
}

export function crawlList(content) {
  return (content?.byType.place ?? []).filter((e) => e.record.kind === 'crawl')
    .map(({ record: c }) => ({ id: c.id, name: c.name, status: c.status ?? 'draft', what: c.what ?? '' }));
}

// Every room's grid bounds: shape x, y and its rows of '#'.
function bounds(rooms) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rooms) {
    if (!r.shape) continue;
    const w = Math.max(...r.shape.rows.map((row) => row.length));
    x0 = Math.min(x0, r.shape.x); y0 = Math.min(y0, r.shape.y);
    x1 = Math.max(x1, r.shape.x + w); y1 = Math.max(y1, r.shape.y + r.shape.rows.length);
    for (const x of r.exits ?? []) if (x.at) { x0 = Math.min(x0, x.at[0]); y0 = Math.min(y0, x.at[1]); x1 = Math.max(x1, x.at[0] + 1); y1 = Math.max(y1, x.at[1] + 1); }
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 10, h: 10 };
}

export function crawlBundle(content, id, party) {
  const crawl = rec(content, id);
  if (!crawl || crawl.kind !== 'crawl') return null;
  const places = (content.byType.place ?? []).map((e) => e.record);
  const floors = places.filter((p) => p.kind === 'floor' && p.parent === id).sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
  const lines = new Map((content.byType.statline ?? []).map((e) => [e.id, e.record]));
  const used = new Set();
  const floorData = floors.map((f) => {
    const rooms = places.filter((p) => p.parent === f.id && (p.kind === 'room' || p.kind === 'passage'));
    for (const r of rooms) { for (const k of ['encounter', ...(r.people ?? []), ...(r.loot ?? [])]) used.add(k === 'encounter' ? r.encounter : k); }
    return { ...f, rooms, box: bounds(rooms) };
  });
  const roomFloor = Object.fromEntries(floorData.flatMap((f) => f.rooms.map((r) => [r.id, f.id])));
  const encounters = (content.byType.encounter ?? []).map((e) => e.record).filter((e) => e.place && crawlOf(content, e.place)?.id === id || used.has(e.id) || e.id.startsWith(`EN-${id}-`))
    .map((e) => {
      let xp = null;
      try { xp = encounterXp(e, lines, { party }); } catch {}
      return { ...e, floor: e.place ? roomFloor[e.place] ?? null : null, xp: xp?.xp ?? null, band: xp?.band ?? null,
        whoText: e.who.map((g) => ({ name: lines.get(g.statline)?.name ?? g.statline, count: g.count, hp: lines.get(g.statline)?.hp, ac: lines.get(g.statline)?.ac })) };
    });
  const pick = (type, test) => Object.fromEntries((content.byType[type] ?? []).filter((e) => test(e.record)).map((e) => [e.id, e.record]));
  const people = pick('person', (p) => used.has(p.id) || (p.place && crawlOf(content, p.place)?.id === id) || p.id === crawl.guide);
  const items = pick('item', (i) => used.has(i.id) || (i.found ?? []).some((f) => crawlOf(content, f)?.id === id) || i.id.startsWith(`IT-${id}-`));
  const facts = pick('fact', (f) => f.id.startsWith(`LF-${id}-`) || (f.carriers ?? []).some((c) => crawlOf(content, c)?.id === id));
  const tables = pick('table', (t) => t.id.startsWith(`T-${id}-`));

  // The level checklist: every fact, item, secret, shortcut and the keepsake, ticked as found.
  const checklist = [];
  for (const f of Object.values(facts)) checklist.push({ id: f.id, group: 'Facts', text: f.name ?? f.text });
  for (const i of Object.values(items)) checklist.push({ id: i.id, group: 'Items', text: i.name });
  for (const f of floorData) {
    for (const r of f.rooms) {
      for (const x of r.exits ?? []) if (x.kind === 'secret' && x.id && !checklist.some((c) => c.id === x.id)) checklist.push({ id: x.id, group: 'Secrets', text: `Secret way: ${r.name} to ${rec(content, x.to)?.name ?? x.to}` });
      for (const ft of r.features ?? []) {
        const group = { secret: 'Secrets', shortcut: 'Shortcuts', keepsake: 'Keepsake' }[ft.kind];
        // A keepsake without its own ID is ticked on its room (one keepsake per crawl).
        if (group) checklist.push({ id: ft.id ?? (ft.kind === 'keepsake' ? r.id : null), room: r.id, group, text: `${ft.name} (${r.name})` });
      }
    }
  }
  const guide = crawl.guide ? rec(content, crawl.guide) : null;
  return {
    crawl: { id: crawl.id, name: crawl.name, what: crawl.what ?? '', entrances: crawl.entrances ?? [], goal: crawl.goal ?? null, status: crawl.status ?? 'draft' },
    floors: floorData, encounters, people, items, facts, tables, checklist,
    guide: guide ? { id: crawl.guide, name: guide.player?.name ?? guide.name } : null,
    names: Object.fromEntries(places.filter((p) => crawlOf(content, p.id)?.id === id).map((p) => [p.id, p.name])),
  };
}

// The rolls the binder offers. Search uses the floor's table (T-<floor>-SEARCH), then the crawl's
// (T-<crawl>-SEARCH), then the shared curios (T-CURIO). Reaction is T-REACTION.
// Knock (who answers a door with no card) uses the district's T-<district>-KNOCK.
export function binderRoll(content, kind, { floor = null, crawl = null, district = null } = {}, rng = Math.random) {
  const ids = kind === 'reaction' ? ['T-REACTION'] : kind === 'search' ? [floor && `T-${floor}-SEARCH`, crawl && `T-${crawl}-SEARCH`, 'T-CURIO']
    : kind === 'knock' ? [district && `T-${district}-KNOCK`] : [];
  const id = ids.filter(Boolean).find((t) => typeOf(content, t) === 'table');
  if (!id) throw Object.assign(new Error(`No table for a ${kind} roll.`), { status: 400 });
  const table = rec(content, id);
  const r = rollTable(table, rng);
  let text = r.row?.text ?? 'No row for that roll.';
  if (r.row?.item) text += ` (${rec(content, r.row.item)?.name ?? r.row.item})`;
  return { kind, table: id, tableName: table.name, dice: r.dice, total: r.total, text };
}

export { floorOf };
