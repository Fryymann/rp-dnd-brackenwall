// One append-only log of what happened at the table. Current state is replayed from it, so every
// change has a time, the newest can be undone, and a session summary comes for free.
import { clockOf } from '../clock.js';
import { trackerTypes } from './tracker-events.js';
import { shopTypes } from './shop-events.js';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL,
    by TEXT, type TEXT NOT NULL, data TEXT NOT NULL);
`;

export class BadEvent extends Error {}
const need = (ok, message) => { if (!ok) throw new BadEvent(message); };
const isInt = (n, lo = -Infinity, hi = Infinity) => Number.isInteger(n) && n >= lo && n <= hi;
const isId = (s) => typeof s === 'string' && /^[A-Z][A-Z0-9]*(-[A-Z0-9]+)*$/.test(s);

export const FOG = ['unseen', 'peeked', 'entered'];
export const TICKS = ['cleared', 'looted', 'sprung', 'found', 'done'];
export const SCALES = ['city', 'district', 'crawl'];
const MAX_MINUTE = 3650 * 1440;

// Each event type: check(data, ctx) throws BadEvent if it is wrong; apply(state, data, event) changes state.
// ctx.known(id) says whether an ID is in the loaded content (always true if no content is loaded).
const TYPES = {
  'clock.set': {
    check: (d) => need(isInt(d.minute, 0, MAX_MINUTE), 'The clock needs a minute.'),
    apply: (s, d) => { s.minute = d.minute; },
    describe: (d) => `Clock set to ${clockOf(d.minute).label}`,
  },
  'clock.advance': {
    check: (d) => { need(isInt(d.minutes, 1, 10 * 1440), 'Advance by 1 minute to 10 days.'); need(d.why === undefined || typeof d.why === 'string', 'why is text.'); },
    apply: (s, d) => { s.minute = Math.min(MAX_MINUTE, s.minute + d.minutes); },
    describe: (d) => `${d.minutes} min passed${d.why ? `: ${d.why}` : ''}`,
  },
  'bell.set': {
    check: (d) => need(d.minute === null || isInt(d.minute, 0, MAX_MINUTE), 'The bell needs a minute, or null.'),
    apply: (s, d) => { s.bell = d.minute; },
    describe: (d) => (d.minute === null ? 'Bell cleared' : `Bell set to ${clockOf(d.minute).label}`),
  },
  'party.move': {
    check: (d, ctx) => {
      need(SCALES.includes(d.scale), `scale is ${SCALES.join(', ')}.`);
      need(isId(d.place) && ctx.known(d.place), `Unknown place: ${d.place}`);
      need(d.floor === undefined || isId(d.floor), 'floor is a place ID.');
    },
    apply: (s, d) => { s.party = { scale: d.scale, place: d.place, ...(d.floor && { floor: d.floor }) }; },
    describe: (d, ctx) => `Party moved to ${ctx.name(d.place)}`,
  },
  'fog.set': {
    check: (d, ctx) => { need(isId(d.place) && ctx.known(d.place), `Unknown place: ${d.place}`); need(FOG.includes(d.state), `fog is ${FOG.join(', ')}.`); },
    apply: (s, d) => { if (d.state === 'unseen') delete s.fog[d.place]; else s.fog[d.place] = d.state; },
    describe: (d, ctx) => `${ctx.name(d.place)}: ${d.state}`,
  },
  // Many places at once (show every building in a district to the players, or hide them again):
  // one event, so one undo puts them all back.
  'fog.bulk': {
    check: (d, ctx) => {
      need(Array.isArray(d.places) && d.places.length >= 1 && d.places.length <= 500, 'places is a list of 1 to 500 IDs.');
      for (const id of d.places) need(isId(id) && ctx.known(id), `Unknown place: ${id}`);
      need(FOG.includes(d.state), `fog is ${FOG.join(', ')}.`);
    },
    apply: (s, d) => { for (const id of d.places) { if (d.state === 'unseen') delete s.fog[id]; else s.fog[id] = d.state; } },
    describe: (d) => `${d.places.length} place${d.places.length === 1 ? '' : 's'}: ${d.state}`,
  },
  'tick.set': {
    check: (d, ctx) => {
      need(isId(d.record) && ctx.known(d.record), `Unknown record: ${d.record}`);
      need(TICKS.includes(d.tick), `tick is ${TICKS.join(', ')}.`);
      need(typeof d.on === 'boolean', 'on is true or false.');
    },
    apply: (s, d, e) => {
      const ticks = (s.ticks[d.record] ||= {});
      if (d.on) ticks[d.tick] = { at: e.at, minute: s.minute }; else delete ticks[d.tick];
      if (!Object.keys(ticks).length) delete s.ticks[d.record];
    },
    describe: (d, ctx) => `${ctx.name(d.record)} ${d.on ? '' : 'not '}${d.tick}`,
  },
  // What the table display shows: the city picture, or one district's map.
  'display.set': {
    check: (d, ctx) => {
      need(['city', 'district'].includes(d.view), 'view is city or district.');
      if (d.view === 'district') need(isId(d.district) && ctx.known(d.district), `Unknown district: ${d.district}`);
    },
    apply: (s, d) => { s.display = d.view === 'district' ? { view: 'district', district: d.district } : { view: 'city' }; },
    describe: (d, ctx) => (d.view === 'district' ? `Table display: ${ctx.name(d.district)} map` : 'Table display: city map'),
  },
  ...trackerTypes({ need, isInt, isId }),
  ...shopTypes({ need, isInt, isId }),
};

export const EVENT_TYPES = Object.keys(TYPES);

const blank = () => ({
  minute: 0, bell: null, party: null, fog: {}, ticks: {},
  fight: null, lastFight: null, pcs: {}, budgetParty: null,
  rounds: { round: 0, pool: 0, prompt: null, log: [], lastRoll: null },
  guide: false, near: [], rolls: [], display: { view: 'city' }, shops: {},
});

export function openEvents(db, { now = Date.now } = {}) {
  db.exec(SCHEMA);
  const insert = db.prepare('INSERT INTO events (at, by, type, data) VALUES (?, ?, ?, ?)');
  const rows = () => db.prepare('SELECT seq, at, by, type, data FROM events ORDER BY seq').all()
    .map((r) => ({ seq: r.seq, at: r.at, by: r.by, type: r.type, data: JSON.parse(r.data) }));
  let cache = null;

  // Replays the log: undo events cancel their target, the rest apply in order.
  function replay() {
    const all = rows();
    const undone = new Set(all.filter((e) => e.type === 'undo').map((e) => e.data.target));
    const state = blank();
    const live = [];
    for (const e of all) {
      if (e.type === 'undo' || undone.has(e.seq)) continue;
      const type = TYPES[e.type];
      if (!type) continue; // a type from a newer version of the app: kept in the log, not applied
      const before = structuredClone(state);
      try { type.apply(state, e.data, e); } catch { Object.assign(state, before); continue; } // never stop the replay
      live.push(e);
    }
    return { state, live, last: all.at(-1)?.seq ?? 0 };
  }
  const current = () => (cache ||= replay());

  return {
    append(type, data = {}, { by = null, ctx = { known: () => true } } = {}) {
      const t = TYPES[type];
      need(t, `Unknown event: ${type}`);
      need(data && typeof data === 'object' && !Array.isArray(data), 'Event data is an object.');
      t.check(data, ctx);
      // Try it on a copy of the current state first: an event that does not fit (a hit on someone
      // not in the fight) is refused here rather than skipped silently on replay.
      const { state, last } = current();
      t.apply(structuredClone(state), structuredClone(data), { seq: last + 1, at: now(), by, type, data });
      insert.run(now(), by, type, JSON.stringify(data));
      cache = null;
      return current().last;
    },
    // Undoes the newest event that still counts. Returns the undone event, or null if none.
    undo({ by = null } = {}) {
      const target = current().live.at(-1);
      if (!target) return null;
      insert.run(now(), by, 'undo', JSON.stringify({ target: target.seq }));
      cache = null;
      return target;
    },
    state() {
      const { state, last } = current();
      return { ...structuredClone(state), clock: clockOf(state.minute, state.bell), seq: last };
    },
    recent(n = 5, ctx = { name: (id) => id }) {
      return current().live.slice(-n).reverse().map((e) => ({ seq: e.seq, at: e.at, by: e.by, type: e.type, text: TYPES[e.type].describe(e.data, ctx) }));
    },
    seq: () => current().last,
  };
}
