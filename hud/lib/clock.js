// The campaign clock: one Notion row shared by the HUD and Noti.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./notion.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (N) {
  'use strict';
  const CLOCK_ROW_ID = N.CLOCK_ROW_ID;
  const TIMES = ['Dawn', 'Morning', 'Afternoon', 'Evening', 'Night', 'Unknown'];
  const P = { day: 'In-world day', time: 'Time of day', festival: 'Festival days remaining', change: 'Last change' };
  const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

  const rt = (prop) => (prop && prop.rich_text ? prop.rich_text.map((r) => r.plain_text).join('') : '');

  function parseClock(page) {
    const pr = page.properties || {};
    const sel = pr[P.time] && pr[P.time].select;
    const num = pr[P.festival] ? pr[P.festival].number : null;
    return {
      id: String(page.id).replace(/-/g, ''),
      day: rt(pr[P.day]),
      time: (sel && sel.name) || 'Unknown',
      festival: num === undefined ? null : num,
      lastChange: rt(pr[P.change]),
      lastEdited: page.last_edited_time,
    };
  }

  const fmtFestival = (n) => (n === null ? 'unknown' : String(n));

  function describeChange(before, after) {
    const parts = [];
    if (before.festival !== after.festival) parts.push(`festival ${fmtFestival(before.festival)} → ${fmtFestival(after.festival)}`);
    if (before.time !== after.time) parts.push(`${before.time} → ${after.time}`);
    if (before.day !== after.day) parts.push(`day “${before.day}” → “${after.day}”`);
    return parts.length ? parts.join(', ') : 'no change';
  }

  // Advancing changes only the countdown and time of day. The day text is free prose, so the
  // dialog lets Ian edit it; nothing else in the world moves.
  function planAdvance(clock) {
    const v = { day: clock.day, time: 'Morning', festival: clock.festival === null ? null : Math.max(0, clock.festival - 1) };
    v.lastChange = 'Advanced one day (HUD): ' + describeChange(clock, v);
    return v;
  }

  function toProperties(v) {
    if (!TIMES.includes(v.time)) throw new Error(`Unknown time of day: ${v.time}`);
    if (v.festival !== null && !(Number.isInteger(v.festival) && v.festival >= 0)) {
      throw new Error('Festival days must be a whole number of 0 or more, or blank for unknown');
    }
    const text = (s) => (s ? [{ type: 'text', text: { content: String(s).slice(0, 2000) } }] : []);
    return {
      [P.day]: { rich_text: text(v.day) },
      [P.time]: { select: { name: v.time } },
      [P.festival]: { number: v.festival },
      [P.change]: { rich_text: text(v.lastChange) },
    };
  }

  const sameValues = (a, b) => a.day === b.day && a.time === b.time && a.festival === b.festival && a.lastChange === b.lastChange;

  // shown: the clock as displayed. Returns {status: 'saved'|'conflict'|'mismatch', current}.
  async function saveClock(client, shown, values) {
    if (shown.id !== CLOCK_ROW_ID) throw new Error('Refusing to write: not the campaign clock row');
    const payload = toProperties(values);
    const current = parseClock(await client.getPage(CLOCK_ROW_ID));
    if (current.lastEdited !== shown.lastEdited || !sameValues(current, shown)) return { status: 'conflict', current };
    await client.request('PATCH', `pages/${CLOCK_ROW_ID}`, { properties: payload });
    const after = parseClock(await client.getPage(CLOCK_ROW_ID));
    return { status: sameValues(after, values) ? 'saved' : 'mismatch', current: after };
  }

  // Sentences that mention the festival and a number of days, e.g. "six days away".
  function festivalMentions(text) {
    const re = new RegExp(`\\b(\\d+|${WORDS.join('|')})\\s+days?\\b`, 'i');
    return String(text).split(/(?<=[.!?])\s+/).filter((s) => /festival/i.test(s)).map((s) => {
      const m = s.match(re);
      if (!m) return null;
      const w = m[1].toLowerCase();
      return { sentence: s.trim(), days: /^\d+$/.test(w) ? Number(w) : WORDS.indexOf(w) };
    }).filter(Boolean);
  }

  return { CLOCK_ROW_ID, TIMES, parseClock, describeChange, planAdvance, toProperties, saveClock, festivalMentions };
});
