// The prep brief: one printable page generated from a crawl's content, so nothing is written by hand
// twice. Every line here is read from a record; a section with nothing to say is left out.
import { shortestPath } from '../content/checks.js';
import { crawlBundle } from './binder.js';

const one = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
const firstSentences = (s, n = 3) => (one(s).match(/[^.!?]+[.!?]+["”’]?/g) ?? [one(s)]).slice(0, n).map((x) => x.trim()).join(' ');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function briefOf(content, id, party) {
  const b = crawlBundle(content, id, party);
  if (!b) return null;
  const rooms = b.floors.flatMap((f, i) => f.rooms.map((r) => ({ ...r, floorN: i + 1, floorName: f.name })));
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const name = (rid) => byId.get(rid)?.name ?? b.names[rid] ?? rid;

  // The spine from each entrance, as content checks walk it.
  const spineNext = (rid) => (byId.get(rid)?.spine ? (byId.get(rid).exits ?? []).map((x) => x.to).filter((t) => byId.get(t)?.spine) : []);
  const spines = b.crawl.goal ? b.crawl.entrances.map((e) => ({ from: e, path: shortestPath(e, b.crawl.goal, spineNext) })) : [];
  const rests = rooms.filter((r) => (r.features ?? []).some((f) => f.kind === 'rest'));

  const planned = b.encounters.filter((e) => !e.random);
  const goalRoom = byId.get(b.crawl.goal);
  const climaxEnc = goalRoom?.encounter ? b.encounters.find((e) => e.id === goalRoom.encounter) : null;
  const floorsOf = (e) => (e.floor ? b.floors.findIndex((f) => f.id === e.floor) + 1 : null);

  const who = [
    ...planned.filter((e) => e !== climaxEnc).map((e) => ({
      name: e.name, where: floorsOf(e) ? `floor ${floorsOf(e)}${e.place ? `, ${name(e.place)}` : ''}` : '',
      line: [one(e.doing), e.reaction && `Reacts: ${one(e.reaction)}`].filter(Boolean).join(' '),
      xp: e.xp, band: e.band,
    })),
    ...Object.values(b.people).filter((p) => p.id !== b.guide?.id).map((p) => ({
      name: p.name, where: p.place ? name(p.place) : '', line: [p.want && `Wants ${one(p.want).replace(/^To /, 'to ').replace(/\.$/, '')}`, p.offers?.length && `Offers ${plural(p.offers.length, 'lead')}`].filter(Boolean).map((x) => `${x}.`).join(' '), xp: null,
    })),
  ];

  const climax = goalRoom ? {
    room: goalRoom.name, floor: goalRoom.floorN,
    encounter: climaxEnc ? { name: climaxEnc.name, xp: climaxEnc.xp, band: climaxEnc.band, who: climaxEnc.whoText.map((g) => `${g.name}${g.count > 1 ? ` × ${g.count}` : ''}`).join(', ') } : null,
    ways: [...(climaxEnc?.ways ?? []), ...(goalRoom.features ?? []).filter((f) => ['puzzle', 'problem'].includes(f.kind)).map((f) => `${f.name}${f.fallback ? ` (or ${one(f.fallback)})` : ''}`)],
    what: one(goalRoom.what),
  } : null;

  const learned = Object.values(b.facts).map((f) => ({ id: f.id, text: one(f.text), supports: f.supports ?? [] }));

  const items = Object.values(b.items);
  const coin = items.filter((i) => i.kind === 'coin').reduce((n, i) => n + (i.value || 0), 0);
  const keepsakes = rooms.flatMap((r) => (r.features ?? []).filter((f) => f.kind === 'keepsake').map((f) => f.name));
  const prizes = {
    coin, items: items.filter((i) => i.kind !== 'coin').map((i) => `${i.name}${i.value ? ` (${i.value} gp)` : ''}`),
    tables: Object.values(b.tables).filter((t) => /loot/i.test(t.id) || /loot/i.test(t.name ?? '')).map((t) => t.name),
    keepsakes,
  };

  const danger = [];
  for (const r of rooms) for (const f of r.features ?? []) if (f.kind === 'trap' || f.kind === 'hazard') {
    danger.push(`${f.name} (${r.name}, floor ${r.floorN})${f.save ? `: DC ${f.save.dc} ${String(f.save.ability ?? '').toUpperCase()}` : ''}${f.damage ? `, ${f.damage.dice}${f.damage.bonus ? `+${f.damage.bonus}` : ''} ${f.damage.type ?? ''}`.trimEnd() : ''}. ${one(f.text)}`);
  }
  const wander = b.tables[`T-${b.crawl.id}-WANDER`];
  if (wander) danger.push(`Wanderers on 3d6 ${one(wander.when ?? 'every hour and after a loud event').replace(/\.$/, '').replace(/^Every/, 'every')}: ${wander.rows.filter((r) => r.who || r.encounter).map((r) => one(r.text).replace(/\.$/, '').toLowerCase()).join('; ')}.`);
  // Each door is listed on both its rooms; name it once, from the side that says the most.
  const locks = new Map();
  for (const r of rooms) for (const x of r.exits ?? []) if (x.lock && x.lock.kind !== 'none') {
    const key = x.id ?? `${[r.id, x.to].sort().join('>')}`;
    const l = x.lock;
    const line = `${name(r.id)} to ${name(x.to)}: ${l.kind}${l.dc ? ` (DC ${l.dc})` : ''}${l.key ? `, key: ${b.items[l.key]?.name ?? b.names[l.key] ?? l.key}` : ''}${l.text ? `. ${one(l.text)}` : ''}`;
    if (!locks.has(key) || line.length > locks.get(key).length) locks.set(key, line);
  }
  if (locks.size) danger.push(`Doors: ${[...locks.values()].join('; ')}.`.replace(/\.\./g, '.'));

  // Cards (rooms, encounters, people) can each carry spotlight lines, a guide line and a question.
  const cards = [
    ...rooms.map((r) => ({ c: r, at: r.name })),
    ...b.encounters.filter((e) => !e.random).map((e) => ({ c: e, at: e.place ? name(e.place) : e.name })),
    ...Object.values(b.people).filter((p) => p.id !== b.guide?.id).map((p) => ({ c: p, at: p.name })),
  ];
  const spotlights = {};
  for (const { c, at } of cards) for (const [who, line] of Object.entries(c.spotlight ?? {})) (spotlights[who] ||= []).push(`${one(line)} (${at})`);

  const stalls = [];
  for (const { c, at } of cards) {
    if (c.guideLine && b.guide) stalls.push({ at, text: one(c.guideLine) });
    if (c.question) stalls.push({ at, text: one(c.question) });
    if (c.personalQuestion) stalls.push({ at, text: `Ask: ${one(c.personalQuestion)}` });
  }

  return {
    crawl: b.crawl, guide: b.guide, floors: b.floors, rooms: rooms.map((r) => r.id),
    situation: firstSentences(b.crawl.what, 3),
    spines: spines.map((s) => ({ from: name(s.from), path: s.path, rooms: s.path?.length ?? null })),
    rests: rests.map((r) => `${r.name}, floor ${r.floorN}`),
    counts: { rooms: rooms.length, fights: planned.length, floors: b.floors.length },
    who, climax, learned, prizes, danger, spotlights, stalls: stalls.slice(0, 5),
    status: b.crawl.status,
    draft: b.crawl.status !== 'approved',
  };
}
