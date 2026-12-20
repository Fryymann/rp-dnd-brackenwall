// The prep brief: one printable page generated from a crawl's content, so nothing is written by hand
// twice. Every line here is read from a record; a section with nothing to say is left out.
import { shortestPath } from '../content/checks.js';
import { crawlBundle } from './binder.js';

const one = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
const firstSentences = (s, n = 3) => (one(s).match(/[^.!?]+[.!?]+["”’]?/g) ?? [one(s)]).slice(0, n).map((x) => x.trim()).join(' ');
// The brief is a page, not the binder: long lines keep their lead clause (before the first colon).
const lead = (s) => one(s).split(/:\s/)[0].replace(/\.$/, '');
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
  // The climax fight is in the goal room, or (when the goal is a vault behind its guardian) in the
  // spine room just before it.
  const beforeGoal = spines[0]?.path?.at(-2);
  const climaxRoom = goalRoom?.encounter ? goalRoom : byId.get(beforeGoal)?.encounter ? byId.get(beforeGoal) : null;
  const climaxEnc = climaxRoom ? b.encounters.find((e) => e.id === climaxRoom.encounter) : null;
  const roomOf = new Map(rooms.flatMap((r) => (r.people ?? []).map((pid) => [pid, r.id])));
  // People in the goal room (the captives) are listed with the climax, not under Who is here.
  const inGoal = (p) => (p.place ?? roomOf.get(p.id)) === b.crawl.goal;
  const floorsOf = (e) => (e.floor ? b.floors.findIndex((f) => f.id === e.floor) + 1 : null);

  const who = [
    ...planned.filter((e) => e !== climaxEnc).map((e) => ({
      name: e.name, where: floorsOf(e) ? `floor ${floorsOf(e)}${e.place ? `, ${name(e.place)}` : ''}` : '',
      line: one(e.doing),
      xp: e.xp, band: e.band,
    })),
    ...Object.values(b.people).filter((p) => p.id !== b.guide?.id && !inGoal(p)).map((p) => ({
      name: p.name, where: (p.place ?? roomOf.get(p.id)) ? name(p.place ?? roomOf.get(p.id)) : '', line: p.want ? `Wants ${one(p.want).replace(/^(To|His|Her|Their|The|A|An) /, (m) => m.toLowerCase()).replace(/\.$/, '')}.` : '', xp: null,
    })),
  ];

  const climax = goalRoom ? {
    room: goalRoom.name, floor: goalRoom.floorN, guardRoom: climaxRoom && climaxRoom !== goalRoom ? climaxRoom.name : null,
    encounter: climaxEnc ? { name: climaxEnc.name, xp: climaxEnc.xp, band: climaxEnc.band, who: climaxEnc.whoText.map((g) => `${g.name}${g.count > 1 ? ` × ${g.count}` : ''}`).join(', ') } : null,
    ways: [...(climaxEnc?.ways ?? []).map(lead), ...(goalRoom.features ?? []).filter((f) => ['puzzle', 'problem'].includes(f.kind)).map((f) => f.name)],
    what: one(goalRoom.what),
    people: Object.values(b.people).filter(inGoal).map((p) => p.name),
  } : null;

  const facts = Object.values(b.facts);
  const learned = facts.filter((f) => f.kind !== 'world' || f.supports?.length).map((f) => ({ id: f.id, text: one(f.text), supports: f.supports ?? [] }));
  const lore = facts.filter((f) => f.kind === 'world' && !f.supports?.length).map((f) => f.name ?? lead(f.text));

  const items = Object.values(b.items);
  const coin = items.filter((i) => i.kind === 'coin').reduce((n, i) => n + (i.value || 0), 0);
  const valuables = items.filter((i) => i.kind === 'gem' || i.kind === 'art').reduce((n, i) => n + (i.value || 0), 0);
  const keepsakes = rooms.flatMap((r) => (r.features ?? []).filter((f) => f.kind === 'keepsake').map((f) => f.name));
  const prizes = {
    coin, valuables, items: items.filter((i) => i.kind === 'magic' || i.kind === 'gear' || i.kind === 'consumable').map((i) => i.name),
    tables: Object.values(b.tables).filter((t) => /loot/i.test(t.id) || /loot/i.test(t.name ?? '')).map((t) => t.name),
    keepsakes,
  };

  const danger = [];
  for (const r of rooms) for (const f of r.features ?? []) if (f.kind === 'trap' || f.kind === 'hazard') {
    const how = [f.save && `DC ${f.save.dc} ${String(f.save.ability ?? '').toUpperCase()}`, f.damage && `${f.damage.dice}${f.damage.bonus ? `+${f.damage.bonus}` : ''} ${f.damage.type ?? ''}`.trimEnd()].filter(Boolean).join(', ');
    // Name, room and numbers only: the tell and the full text are on the room card.
    danger.push(`${f.kind === 'hazard' ? 'Hazard' : 'Trap'}: ${f.name} (${r.name})${how ? `, ${how}` : ''}.`);
  }
  const wander = b.tables[`T-${b.crawl.id}-WANDER`];
  if (wander) danger.push(`Wanderers on 3d6, ${one(wander.when ?? 'every hour and after a loud event').replace(/\.$/, '').replace(/^Every/, 'every')}.`);
  // Each door is listed on both its rooms; name it once, from the side that says the most.
  const locks = new Map();
  for (const r of rooms) for (const x of r.exits ?? []) if (x.lock && x.lock.kind !== 'none') {
    const key = x.id ?? `${[r.id, x.to].sort().join('>')}`;
    const l = x.lock;
    const line = `${l.kind}${l.dc ? ` DC ${l.dc}` : ''} ${name(r.id)}\u2013${name(x.to)}${l.key ? ` (key: ${b.items[l.key]?.name ?? b.names[l.key] ?? l.key})` : ''}`;
    if (!locks.has(key) || (l.dc && !locks.get(key).includes('DC'))) locks.set(key, line);
  }
  if (locks.size) danger.push(`Doors: ${[...locks.values()].join('; ')}.`);

  // Cards (rooms, encounters, people) can each carry spotlight lines, a guide line and a question.
  const cards = [
    ...rooms.map((r) => ({ c: r, at: r.name })),
    ...b.encounters.filter((e) => !e.random).map((e) => ({ c: e, at: e.place ? name(e.place) : e.name })),
    ...Object.values(b.people).filter((p) => p.id !== b.guide?.id && !inGoal(p)).map((p) => ({ c: p, at: p.name })),
  ];
  const spotlights = {};
  for (const { c, at } of cards) for (const [who, line] of Object.entries(c.spotlight ?? {})) (spotlights[who] ||= []).push(`${lead(line)} (${at})`);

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
    who, climax, learned, lore, prizes, danger, spotlights, stalls: stalls.slice(0, 4),
    status: b.crawl.status,
    draft: b.crawl.status !== 'approved',
  };
}
