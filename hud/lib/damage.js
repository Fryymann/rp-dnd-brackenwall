// Collateral damage: Ian's "Brackenwall — Collateral Damage" Notion database, one row per incident.
// The HUD reads every row and may add rows and change a row's Status. Design:
// docs/2026-11-28-hud-collateral-damage-design.md. Severity cut-offs, heat weights and band names
// are proposals until Ian changes them; they live in this one file.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? Object.assign({}, require('./blocks.js'), require('./rows.js')) : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BW) {
  'use strict';
  const SEVERITIES = ['Minor', 'Moderate', 'Major', 'Catastrophic'];
  const STATUSES = ['Unresolved', 'Paid', 'Covered up', 'Forgiven'];
  const LOCATIONS = ['A', 'B', 'C', 'D1', 'D2', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'Other'];
  // People offered on the form. Anyone else already on a row is added to the list when it loads.
  const PEOPLE = ['Merriweather', 'Barklar', 'Party', 'NPC ally'];
  const HEAT = { Minor: 1, Moderate: 2, Major: 4, Catastrophic: 8 };
  // Lowest heat of each band, highest first.
  const BANDS = [[12, 'Hunted'], [8, 'Pressured'], [4, 'Watched'], [0, 'Quiet']];
  const P = { name: 'Name', location: 'Location', cost: 'Cost (gp)', by: 'Caused by', severity: 'Severity', status: 'Status', when: 'When', witnesses: 'Witnesses' };

  const has = (v) => v !== null && v !== undefined && v !== '';

  // Under 25 gp Minor, up to 200 Moderate, up to 1,000 Major, above that Catastrophic.
  function severityFromCost(gp) {
    if (!(gp >= 0)) return null;
    if (gp < 25) return 'Minor';
    if (gp <= 200) return 'Moderate';
    if (gp <= 1000) return 'Major';
    return 'Catastrophic';
  }

  function toIncident(row) {
    const f = row.f;
    const cost = typeof f[P.cost] === 'number' ? f[P.cost] : null;
    return {
      id: row.id, url: row.url, lastEdited: row.lastEdited,
      name: f[P.name] || '(unnamed)', location: f[P.location] || '', cost,
      causedBy: f[P.by] || [],
      severity: f[P.severity] || null,
      status: f[P.status] || 'Unresolved', // a row Noti or Ian adds by hand may leave Status blank
      when: f[P.when] || '', witnesses: f[P.witnesses] || '',
    };
  }

  const bandFor = (heat) => BANDS.find(([min]) => heat >= min)[1];

  // Heat and totals count only unresolved incidents. Per-person figures split an incident's cost
  // evenly among the people named, so a total is never counted twice.
  function summarize(incidents) {
    const open = incidents.filter((i) => i.status === 'Unresolved');
    const heat = open.reduce((n, i) => n + (HEAT[i.severity] || 0), 0);
    const people = new Map();
    for (const i of incidents) {
      const names = i.causedBy.length ? i.causedBy : ['(nobody named)'];
      for (const n of names) {
        const p = people.get(n) || { name: n, incidents: 0, cost: 0, unresolved: 0 };
        const share = (i.cost || 0) / names.length;
        p.incidents++;
        p.cost += share;
        if (i.status === 'Unresolved') p.unresolved += share;
        people.set(n, p);
      }
    }
    return {
      count: incidents.length,
      unresolvedCount: open.length,
      unresolvedCost: open.reduce((n, i) => n + (i.cost || 0), 0),
      totalCost: incidents.reduce((n, i) => n + (i.cost || 0), 0),
      unrated: open.filter((i) => !i.severity).length,
      heat, band: bandFor(heat),
      people: [...people.values()].sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name)),
    };
  }

  function filterIncidents(incidents, st) {
    st = st || {};
    return incidents.filter((i) => (!st.status || i.status === st.status) && (!st.person || i.causedBy.includes(st.person)))
      .sort((a, b) => (a.lastEdited < b.lastEdited ? 1 : -1));
  }

  // Everyone who can be offered as a culprit: the fixed list, plus anyone already on a row.
  function peopleList(incidents) {
    const out = PEOPLE.slice();
    for (const i of incidents) for (const n of i.causedBy) if (!out.includes(n)) out.push(n);
    return out;
  }

  const text = (s) => (s ? [{ type: 'text', text: { content: String(s).slice(0, 2000) } }] : []);

  // v: { name, location, cost, causedBy[], severity, status, when, witnesses }. Throws on bad input.
  function toProperties(v) {
    const name = String(v.name || '').trim();
    if (!name) throw new Error('Give the incident a name');
    if (!Array.isArray(v.causedBy) || !v.causedBy.length) throw new Error('Pick who caused it (or Party)');
    if (has(v.cost) && !(typeof v.cost === 'number' && Number.isFinite(v.cost) && v.cost >= 0)) throw new Error('Cost must be 0 gp or more, or blank');
    if (!SEVERITIES.includes(v.severity)) throw new Error('Pick a severity');
    if (!STATUSES.includes(v.status)) throw new Error('Pick a status');
    if (v.location && !LOCATIONS.includes(v.location)) throw new Error(`Unknown location: ${v.location}`);
    const props = {
      [P.name]: { title: text(name) },
      [P.cost]: { number: has(v.cost) ? v.cost : null },
      [P.by]: { multi_select: v.causedBy.map((n) => ({ name: n })) },
      [P.severity]: { select: { name: v.severity } },
      [P.status]: { select: { name: v.status } },
      [P.when]: { rich_text: text(v.when) },
      [P.witnesses]: { rich_text: text(v.witnesses) },
    };
    if (v.location) props[P.location] = { select: { name: v.location } };
    return props;
  }

  const sameIncident = (a, b) => a.name === b.name && (a.location || '') === (b.location || '') && a.cost === b.cost
    && a.severity === b.severity && a.status === b.status && a.when === b.when && a.witnesses === b.witnesses
    && [...a.causedBy].sort().join('\u0000') === [...b.causedBy].sort().join('\u0000');

  // Adds one incident. notes (optional) becomes the row's page body. Reads the row back before
  // reporting success: { status: 'saved'|'mismatch', incident }.
  async function addIncident(client, v, notes) {
    const properties = toProperties(v);
    const page = await client.createDamageRow(properties, notes ? [{ type: 'paragraph', paragraph: { rich_text: text(notes) } }] : []);
    const incident = toIncident(BW.readRow(await client.getPage(page.id)));
    const wanted = Object.assign({}, v, { cost: has(v.cost) ? v.cost : null, location: v.location || '', when: v.when || '', witnesses: v.witnesses || '', name: String(v.name).trim() });
    return { status: sameIncident(incident, Object.assign({ id: incident.id }, wanted)) ? 'saved' : 'mismatch', incident };
  }

  // Changes only Status. shown: the incident as displayed. Returns
  // {status: 'saved'|'conflict'|'mismatch', incident} and writes nothing on a conflict.
  async function setStatus(client, shown, status) {
    if (!STATUSES.includes(status)) throw new Error(`Unknown status: ${status}`);
    const current = toIncident(BW.readRow(await client.getPage(shown.id)));
    if (current.lastEdited !== shown.lastEdited) return { status: 'conflict', incident: current };
    await client.updateDamageRow(shown.id, { [P.status]: { select: { name: status } } });
    const after = toIncident(BW.readRow(await client.getPage(shown.id)));
    return { status: after.status === status ? 'saved' : 'mismatch', incident: after };
  }

  async function loadDamage(client, cfg, step) {
    const rows = (await client.queryDatabase(cfg.db, step)).map(BW.readRow);
    return { url: BW.pageUrl(cfg.db), incidents: rows.map(toIncident), savedAt: null };
  }

  return {
    DAMAGE_SEVERITIES: SEVERITIES, DAMAGE_STATUSES: STATUSES, DAMAGE_LOCATIONS: LOCATIONS, DAMAGE_PEOPLE: PEOPLE,
    DAMAGE_HEAT: HEAT, DAMAGE_BANDS: BANDS,
    severityFromCost, toIncident, summarize, filterIncidents, peopleList, damageProperties: toProperties,
    addIncident, setStatus, loadDamage,
  };
});
