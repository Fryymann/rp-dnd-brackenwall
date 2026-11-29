// Wild Shape: which bestiary entries a druid can turn into, and which (up to six) they know.
// House rule from Ian (2026-11-28): beasts of CR 1/2 or lower with no flying or swimming speed.
// Climbing and burrowing are allowed. Read-only: nothing here touches Notion.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MAX_FORMS = 6;
  const MAX_CR = 0.5;

  const stat = (e, label) => { const s = e.stats.find((x) => x[0] === label); return s ? s[1] : ''; };

  // The house rule on its own.
  function meetsRule(e) {
    return String(e.facets.type || '').toLowerCase() === 'beast'
      && typeof e.facets.cr === 'number' && e.facets.cr <= MAX_CR
      && !/\b(fly|flying|swim|swimming)\b/i.test(stat(e, 'Speed'));
  }

  // extra: names allowed as exceptions to the rule (sources.wildShape.extraForms). Exceptions must
  // still be beasts, so a typo or a changed entry cannot let in something else.
  const isException = (e, extra) => !meetsRule(e) && (extra || []).includes(e.name) && String(e.facets.type || '').toLowerCase() === 'beast';
  const isEligible = (e, extra) => meetsRule(e) || isException(e, extra);

  // Eligible beasts, strongest first; ties by name.
  function eligibleForms(entries, extra) {
    return entries.filter((e) => isEligible(e, extra)).sort((a, b) => b.facets.cr - a.facets.cr || a.name.localeCompare(b.name));
  }

  // names: the saved list. Adds or removes name; refuses a seventh. Returns { names, error }.
  function toggleForm(names, name) {
    if (names.includes(name)) return { names: names.filter((n) => n !== name), error: '' };
    if (names.length >= MAX_FORMS) return { names, error: `Barklar already knows ${MAX_FORMS} forms. Drop one first.` };
    return { names: names.concat(name), error: '' };
  }

  // The known forms that still exist and are still eligible, in saved order.
  function knownForms(entries, names, extra) {
    const byName = new Map(eligibleForms(entries, extra).map((e) => [e.name, e]));
    return names.map((n) => byName.get(n)).filter(Boolean);
  }

  // "Bite +4, 1d6 + 2 piercing" from an Open5e action, or null if it is not an attack roll
  // (Multiattack, Nimble Escape and so on). Flat damage ("1 piercing") and rider damage
  // ("1 piercing + 1d4 poison") are handled; only the first damage clause is read.
  function attackLine(a) {
    const d = String(a.desc || '');
    const hit = /(?:Melee|Ranged)(?: or (?:Melee|Ranged))? Attack Roll:\s*([+-]\d+)/i.exec(d);
    if (!hit) return null;
    const dmg = /(\d+)(?:\s*\(([^)]+)\))?\s+([A-Za-z]+) damage(?: plus (\d+)(?:\s*\(([^)]+)\))?\s+([A-Za-z]+) damage)?/.exec(d.slice(hit.index));
    if (!dmg) return `${a.name} ${hit[1]}`;
    const part = (flat, dice, type) => `${(dice || flat).replace(/\s+/g, ' ')} ${type.toLowerCase()}`;
    const text = part(dmg[1], dmg[2], dmg[3]) + (dmg[6] ? ` + ${part(dmg[4], dmg[5], dmg[6])}` : '');
    return `${a.name} ${hit[1]}, ${text}`;
  }

  // One line for a collapsed card: "Wolf · CR 1/4 · AC 12 · HP 11 · 40 ft. · Bite +4, 1d6 + 2 piercing".
  // moves is the form's baked { actions, traits } (optional).
  function summaryLine(e, crLabel, moves) {
    const attacks = ((moves && moves.actions) || []).map(attackLine).filter(Boolean).join('; ');
    return [e.name, `CR ${crLabel(e.facets.cr)}`, `AC ${stat(e, 'AC')}`, `HP ${stat(e, 'HP')}`, stat(e, 'Speed')].concat(attacks ? [attacks] : []).join(' · ');
  }

  // The Open5e stat block link inside a bestiary entry's text, or null.
  function open5eUrl(e) {
    const text = (e.body || []).map((b) => (b.rich || []).map((r) => r.text).join('')).join(' ');
    const m = text.match(/https:\/\/api\.open5e\.com\/v2\/creatures\/[\w.-]+\//);
    return m ? m[0] : null;
  }

  // Open5e creature JSON -> the parts the panel shows. Only actions, bonus actions and reactions
  // that are not legendary; traits as written.
  function toMoves(c) {
    const acts = (c.actions || []).filter((a) => !a.action_type || ['ACTION', 'BONUS_ACTION', 'REACTION'].includes(a.action_type))
      .sort((a, b) => (a.order_in_statblock || 0) - (b.order_in_statblock || 0))
      .map((a) => ({ name: a.name, desc: a.desc || '', when: a.action_type === 'BONUS_ACTION' ? 'Bonus action' : a.action_type === 'REACTION' ? 'Reaction' : 'Action' }));
    const traits = (c.traits || []).map((t) => ({ name: t.name, desc: t.desc || '' }));
    return { actions: acts, traits };
  }

  return { WS_MAX_FORMS: MAX_FORMS, meetsRule, isException, isEligible, eligibleForms, open5eUrl, toMoves, attackLine, toggleForm, knownForms, summaryLine, statOf: stat };
});
