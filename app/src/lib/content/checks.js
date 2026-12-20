// Checks across records: references resolve, doors join two rooms on matching walls, each crawl has a
// spine from every entrance to its goal, tables cover their dice, and stat lines keep to the Toolkit.
// Errors stop the content from loading; warnings are reported (the crawl menu counts are warnings).
import { diceRange } from './dice.js';
import { DEFAULT_PARTY, PRESETS, encounterXp, estimate } from './statline.js';

const PREFIX = { statline: 'SL-', encounter: 'EN-', person: 'P-', table: 'T-', item: 'IT-', quest: 'Q-' };
const RESERVED = /^(SL|EN|P|T|IT|Q|LF|HM)-/;
const SPINE = [6, 8];

// The Carters' Hall targets from the build spec, reported as warnings.
export const MENU = Object.freeze({
  rooms: [16, 20], floors: [3, 3], fights: [3, 5], traps: [3, 4], hazards: [1, 2],
  secrets: [4, 6], shortcuts: [1, 2], talkers: [2, 3], puzzles: [1, 2], problems: [3, 4],
});

export function checkContent(content, { party = DEFAULT_PARTY } = {}) {
  const { index, byType, chassis } = content;
  const errors = [];
  const warnings = [];
  const report = [];
  const where = (e) => `${e.file}: ${e.id}`;

  // References -----------------------------------------------------------------------------------
  function ref(e, field, id, types) {
    if (id === undefined) return;
    const target = index.get(id);
    if (!target) { errors.push(`${where(e)}: ${field} points at ${id}, which does not exist`); return; }
    if (types && !types.includes(target.type)) errors.push(`${where(e)}: ${field} should be a ${types.join(' or ')}, but ${id} is a ${target.type}`);
    if (target.sample && !e.sample) errors.push(`${where(e)}: ${field} points at sample record ${id}`);
  }
  const refs = (e, field, ids, types) => (ids || []).forEach((id, i) => ref(e, `${field}[${i}]`, id, types));

  for (const e of index.values()) {
    const r = e.record;
    if (PREFIX[e.type] && !r.id.startsWith(PREFIX[e.type])) errors.push(`${where(e)}: a ${e.type} ID starts with ${PREFIX[e.type]}`);
    if (e.type === 'place' && RESERVED.test(r.id)) errors.push(`${where(e)}: place IDs cannot start with ${RESERVED.exec(r.id)[0]}`);
    refs(e, 'links', r.links);
    switch (e.type) {
      case 'place':
        ref(e, 'parent', r.parent, ['place']);
        ref(e, 'encounter', r.encounter, ['encounter']);
        ref(e, 'goal', r.goal, ['place']);
        ref(e, 'guide', r.guide, ['person']);
        refs(e, 'entrances', r.entrances, ['place']);
        refs(e, 'people', r.people, ['person']);
        refs(e, 'loot', r.loot, ['item', 'table']);
        (r.layers || []).forEach((l, i) => ref(e, `layers[${i}].carries`, l.carries, ['fact', 'item']));
        (r.exits || []).forEach((x, i) => { ref(e, `exits[${i}].to`, x.to, ['place']); ref(e, `exits[${i}].lock.key`, x.lock?.key, ['item']); });
        break;
      case 'person':
        ref(e, 'place', r.place, ['place']);
        ref(e, 'statline', r.statline, ['statline']);
        break;
      case 'encounter':
        ref(e, 'place', r.place, ['place']);
        r.who.forEach((g, i) => ref(e, `who[${i}].statline`, g.statline, ['statline']));
        refs(e, 'loot', r.loot, ['item', 'table']);
        break;
      case 'fact':
        refs(e, 'supports', r.supports, ['fact']);
        refs(e, 'carriers', r.carriers, ['place', 'person', 'item', 'encounter']);
        for (const s of r.supports || []) if (!s.startsWith('HM-')) errors.push(`${where(e)}: supports ${s}; facts support HM facts`);
        if (r.id.startsWith('LF-') && r.kind === 'plot' && (r.carriers || []).length < 3) {
          warnings.push(`${where(e)}: plot fact has ${(r.carriers || []).length} carrier(s); the three clue rule wants 3`);
        }
        break;
      case 'quest':
        refs(e, 'pins', r.pins, ['place']);
        ref(e, 'giver', r.giver, ['person']);
        refs(e, 'facts', r.facts, ['fact']);
        for (const p of r.player?.pins || []) if (!(r.pins || []).includes(p)) errors.push(`${where(e)}: player pin ${p} is not one of the quest's pins`);
        for (const s of Object.keys(r.player?.steps || {})) if (!(r.steps || []).some((x) => x.id === s)) errors.push(`${where(e)}: player step ${s} is not a step`);
        break;
      case 'table':
        r.rows.forEach((row, i) => {
          (row.who || []).forEach((g, j) => ref(e, `rows[${i}].who[${j}].statline`, g.statline, ['statline']));
          ref(e, `rows[${i}].encounter`, row.encounter, ['encounter']);
          ref(e, `rows[${i}].item`, row.item, ['item']);
          ref(e, `rows[${i}].table`, row.table, ['table']);
        });
        break;
      case 'item':
        refs(e, 'found', r.found, ['place']);
        break;
    }
  }

  // Place structure -------------------------------------------------------------------------------
  const place = (id) => index.get(id)?.type === 'place' ? index.get(id).record : null;
  for (const e of byType.place) {
    const r = e.record;
    const parent = place(r.parent);
    const needs = { room: 'floor', floor: 'crawl', passage: 'floor' }[r.kind];
    if (needs && parent?.kind !== needs) errors.push(`${where(e)}: a ${r.kind} sits in a ${needs}`);
    if ((r.entrances || r.goal || r.guide) && r.kind !== 'crawl') errors.push(`${where(e)}: only a crawl has entrances, a goal or a guide`);
    if (r.kind === 'room' && r.shape && !r.shape.rows) errors.push(`${where(e)}: a room's shape is a grid, not an atlas building`);
    if (r.kind === 'building' && r.shape && !r.shape.atlas) warnings.push(`${where(e)}: a building's shape is usually its atlas ID`);
    for (const l of r.layers || []) {
      if (l.step === 'notice' && l.passive === undefined) errors.push(`${where(e)}: the notice layer needs a passive score`);
      if (l.step !== 'notice' && (l.dc !== undefined) !== (l.skill !== undefined)) errors.push(`${where(e)}: a ${l.step} layer with a DC names its skill, and the other way round`);
    }
  }

  // Doors: both rooms list the door, pointing at each other, at the same wall cell.
  const cells = (r) => {
    const out = new Set();
    r.shape?.rows?.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') out.add(`${r.shape.x + x},${r.shape.y + y}`); }));
    return out;
  };
  const cellCache = new Map();
  const cellsOf = (r) => { if (!cellCache.has(r.id)) cellCache.set(r.id, cells(r)); return cellCache.get(r.id); };
  const touches = (set, [x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => set.has(`${x + dx},${y + dy}`));

  for (const e of byType.place) {
    const r = e.record;
    for (const x of r.exits || []) {
      const other = place(x.to);
      if (!other) continue;
      const back = (other.exits || []).find((b) => b.to === r.id && (x.id ? b.id === x.id : !b.id));
      if (!back && !x.oneWay) errors.push(`${where(e)}: exit ${x.id || ''} to ${x.to} has no matching exit back (mark it oneWay if it is a shortcut)`);
      if (back && x.at && back.at && `${x.at}` !== `${back.at}`) errors.push(`${where(e)}: door ${x.id} is at ${x.at} here but ${back.at} in ${other.id}`);
      if (back && x.kind !== back.kind) errors.push(`${where(e)}: door ${x.id} is a ${x.kind || 'door'} here but a ${back.kind || 'door'} in ${other.id}`);
      const sameFloor = r.parent && r.parent === other.parent;
      if (x.kind === 'stairs' && sameFloor) warnings.push(`${where(e)}: stairs ${x.id} join two rooms on the same floor`);
      if (x.at && sameFloor && r.shape?.rows && other.shape?.rows) {
        const key = `${x.at[0]},${x.at[1]}`;
        if (cellsOf(r).has(key) || cellsOf(other).has(key)) errors.push(`${where(e)}: door ${x.id} at ${x.at} is inside a room, not in a wall`);
        else if (!touches(cellsOf(r), x.at) || !touches(cellsOf(other), x.at)) errors.push(`${where(e)}: door ${x.id} at ${x.at} does not sit on the wall between ${r.id} and ${other.id}`);
      }
    }
  }

  // Props sit on the room's floor: every cell they cover is a floor cell of that room.
  for (const e of byType.place) {
    const r = e.record;
    if (!r.props?.length) continue;
    if (!r.shape?.rows) { errors.push(`${where(e)}: props need a grid shape`); continue; }
    r.props.forEach((p, i) => {
      for (let dy = 0; dy < (p.h ?? 1); dy++) for (let dx = 0; dx < (p.w ?? 1); dx++) {
        const key = `${r.shape.x + p.at[0] + dx},${r.shape.y + p.at[1] + dy}`;
        if (!cellsOf(r).has(key)) { errors.push(`${where(e)}: props[${i}] (${p.kind}) runs off the room's floor at cell ${p.at[0] + dx},${p.at[1] + dy}`); return; }
      }
    });
  }

  // A trap or hazard drawn on the map sits on its room's floor too.
  for (const e of byType.place) {
    const r = e.record;
    (r.features ?? []).forEach((f, i) => {
      if (!f.at) return;
      if (!r.shape?.rows) { errors.push(`${where(e)}: features[${i}] has a cell but the room has no grid shape`); return; }
      for (let dy = 0; dy < (f.h ?? 1); dy++) for (let dx = 0; dx < (f.w ?? 1); dx++) {
        if (!cellsOf(r).has(`${r.shape.x + f.at[0] + dx},${r.shape.y + f.at[1] + dy}`)) { errors.push(`${where(e)}: features[${i}] (${f.name}) runs off the room's floor at cell ${f.at[0] + dx},${f.at[1] + dy}`); return; }
      }
    });
  }

  // Rooms on one floor do not overlap.
  const floors = new Map();
  for (const e of byType.place) if (e.record.kind === 'room' && e.record.shape?.rows) {
    if (!floors.has(e.record.parent)) floors.set(e.record.parent, []);
    floors.get(e.record.parent).push(e);
  }
  for (const rooms of floors.values()) {
    const owner = new Map();
    for (const e of rooms) for (const c of cellsOf(e.record)) {
      if (owner.has(c)) errors.push(`${where(e)}: overlaps ${owner.get(c)} at ${c}`);
      else owner.set(c, e.id);
    }
  }

  // Crawls: spine and the mechanics menu ---------------------------------------------------------
  const crawlOf = (id) => { let p = place(id); while (p && p.kind !== 'crawl') p = place(p.parent); return p; };
  for (const e of byType.place.filter((x) => x.record.kind === 'crawl')) {
    const c = e.record;
    const rooms = byType.place.filter((x) => x.record.kind === 'room' && crawlOf(x.id)?.id === c.id).map((x) => x.record);
    const inCrawl = new Set(rooms.map((r) => r.id));
    if (!c.entrances?.length || !c.goal) errors.push(`${where(e)}: a crawl names its entrances and its goal`);
    for (const id of [...(c.entrances || []), c.goal].filter(Boolean)) if (!inCrawl.has(id)) errors.push(`${where(e)}: ${id} is not a room in this crawl`);
    if (c.goal && inCrawl.has(c.goal)) {
      for (const start of c.entrances || []) {
        const path = shortestPath(start, c.goal, (id) => place(id)?.spine ? (place(id).exits || []).map((x) => x.to).filter((t) => place(t)?.spine) : []);
        if (!path) errors.push(`${where(e)}: no path through spine rooms from ${start} to ${c.goal}`);
        else if (path.length < SPINE[0] || path.length > SPINE[1]) warnings.push(`${where(e)}: the spine from ${start} is ${path.length} rooms; the target is ${SPINE[0]} to ${SPINE[1]}`);
        else report.push(`${c.id}: spine from ${start} is ${path.length} rooms (${path.join(' > ')})`);
      }
    }
    const features = rooms.flatMap((r) => r.features || []);
    const exits = rooms.flatMap((r) => r.exits || []);
    const doors = new Set();
    const counted = (pred) => exits.filter((x) => pred(x) && x.id && !doors.has(x.id) && doors.add(x.id)).length;
    const kind = (k) => features.filter((f) => f.kind === k).length;
    const encounters = byType.encounter.filter((x) => inCrawl.has(x.record.place) && !x.record.random);
    const counts = {
      rooms: rooms.length,
      floors: byType.place.filter((x) => x.record.kind === 'floor' && x.record.parent === c.id).length,
      fights: encounters.length,
      traps: kind('trap'), hazards: kind('hazard'),
      secrets: kind('secret') + kind('cache') + counted((x) => x.secret || x.kind === 'secret'),
      shortcuts: kind('shortcut') + exits.filter((x) => x.oneWay).length,
      talkers: byType.person.filter((x) => inCrawl.has(x.record.place)).length,
      puzzles: kind('puzzle'), problems: kind('problem'),
    };
    report.push(`${c.id} menu: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    const misses = Object.entries(MENU).filter(([k, [lo, hi]]) => counts[k] < lo || counts[k] > hi)
      .map(([k, [lo, hi]]) => `${k} ${counts[k]}, target ${lo === hi ? lo : `${lo} to ${hi}`}`);
    // A sample crawl is deliberately small: its misses are reported, not warned about.
    if (e.sample) { if (misses.length) report.push(`${c.id} (sample) is off the menu targets: ${misses.join('; ')}`); }
    else warnings.push(...misses.map((m) => `${where(e)}: ${m}`));
    if (!features.some((f) => f.kind === 'rest')) warnings.push(`${where(e)}: no safe rest spot`);
    if (c.guide && !index.get(c.guide)?.record.guide) warnings.push(`${where(e)}: guide ${c.guide} is not marked as a guide`);
  }

  // Tables cover their dice -----------------------------------------------------------------------
  for (const e of byType.table) {
    const t = e.record;
    let span;
    try { span = diceRange(t.dice); } catch (err) { errors.push(`${where(e)}: ${err.message}`); continue; }
    coverage(e, 'rows', t.rows, span);
    if (t.kind === 'overloaded') {
      if (t.dice !== '3d6') errors.push(`${where(e)}: an overloaded table rolls 3d6`);
      if (!t.middle) errors.push(`${where(e)}: an overloaded table has middle-die reactions`);
      else coverage(e, 'middle', t.middle, [1, 6]);
    } else if (t.middle) errors.push(`${where(e)}: only overloaded tables have middle-die reactions`);
  }
  function coverage(e, field, rows, [lo, hi]) {
    const hit = new Map();
    rows.forEach((row, i) => {
      if (!row.range) { errors.push(`${where(e)}: ${field}[${i}] has no range`); return; }
      const [a, b] = row.range;
      if (a > b) errors.push(`${where(e)}: ${field}[${i}] range ${a}-${b} runs backwards`);
      for (let n = a; n <= b; n++) {
        if (n < lo || n > hi) { errors.push(`${where(e)}: ${field}[${i}] covers ${n}, which ${e.record.dice} cannot roll`); break; }
        if (hit.has(n)) errors.push(`${where(e)}: ${n} is in both ${field}[${hit.get(n)}] and ${field}[${i}]`);
        hit.set(n, i);
      }
    });
    const missing = [];
    for (let n = lo; n <= hi; n++) if (!hit.has(n)) missing.push(n);
    if (missing.length) errors.push(`${where(e)}: ${field} has no row for ${missing.join(', ')}`);
  }

  // Stat lines keep to the Combat Toolkit ------------------------------------------------------
  for (const e of byType.statline) {
    const s = e.record;
    const base = chassis.get(s.chassis);
    if (!base) errors.push(`${where(e)}: chassis ${s.chassis} is not defined`);
    else {
      const drift = ['ac', 'hp'].filter((k) => s[k] !== base[k]);
      if (drift.length && !s.notes) warnings.push(`${where(e)}: ${drift.join(' and ')} differ from the ${s.chassis} chassis; say why in notes`);
    }
    for (const a of [...s.actions, ...(s.special || [])]) {
      const at = `${where(e)}: ${a.name}`;
      if (a.kind === 'melee' && !a.reach) errors.push(`${at} is melee and needs a reach`);
      if ((a.kind === 'ranged' || a.kind === 'spell') && !a.range) errors.push(`${at} needs a range`);
      if (['melee', 'ranged', 'spell'].includes(a.kind) && (a.toHit === undefined || !a.damage)) errors.push(`${at} is an attack and needs toHit and damage`);
      if (a.kind === 'save' && (!a.save || !a.fail)) errors.push(`${at} is a save and needs the save and what failing does`);
      if (a.kind === 'save' && a.toHit !== undefined) errors.push(`${at}: a save action does not also roll to hit`);
      if (base && a.toHit !== undefined && a.toHit !== base.toHit && !s.notes) warnings.push(`${at}: +${a.toHit} differs from the chassis +${base.toHit}`);
      if (base && a.damage?.bonus !== undefined && a.kind !== 'spell' && a.damage.bonus !== base.damageBonus && !s.notes) {
        warnings.push(`${at}: damage bonus ${a.damage.bonus} differs from the chassis ${base.damageBonus}`);
      }
      if ((a.times || 1) > 1 && s.chassis !== 'solo') errors.push(`${at}: only the solo chassis attacks more than once per action`);
    }
    if (s.lair && s.chassis !== 'solo') errors.push(`${where(e)}: only a solo has lair actions`);
    if (s.xp !== undefined && !s.notes) errors.push(`${where(e)}: a set xp needs the reason in notes`);
    const est = estimate(s);
    report.push(`${s.id}: CR ~${est.crLabel}, ${s.xp ?? est.xp} XP, AC ${s.ac}, HP ${s.hp}, ${est.dpr} damage a round`);
  }

  // Encounters: XP beside each preset --------------------------------------------------------------
  const lines = new Map(byType.statline.map((x) => [x.id, x.record]));
  for (const e of byType.encounter) {
    const r = e.record;
    if (!r.who.every((g) => lines.has(g.statline))) continue;
    const at = Object.keys(PRESETS).map((p) => { const x = encounterXp(r, lines, { multipliers: p, party }); return `${PRESETS[p].label} ${x.xp} (${x.band})`; });
    report.push(`${r.id}: ${at.join(', ')} for ${party.size} level ${party.level}${r.preset ? `; set to ${PRESETS[r.preset].label}` : ''}`);
    if (!r.doing || !r.reaction) warnings.push(`${where(e)}: each pinned group has a "doing" and a reaction`);
  }

  return { errors, warnings, report };
}

export function shortestPath(start, goal, next) {
  const prev = new Map([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const id = queue.shift();
    if (id === goal) {
      const path = [];
      for (let p = id; p !== null; p = prev.get(p)) path.unshift(p);
      return path;
    }
    for (const n of next(id)) if (!prev.has(n)) { prev.set(n, id); queue.push(n); }
  }
  return null;
}
