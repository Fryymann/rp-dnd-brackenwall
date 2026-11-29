// Noti's City Encounters cards, joined to their buildings. Read-only: rolling records nothing.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? Object.assign({}, require('./blocks.js'), require('./rows.js')) : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BW) {
  'use strict';
  const str = (v) => (v === null || v === undefined ? '' : String(v));

  function toBuilding(row) {
    const f = row.f;
    return { id: row.id, url: row.url, buildingId: str(f['Building ID']), street: str(f.Street), venue: str(f['Venue Name']), use: str(f['Use Status']), publicUse: str(f['Public Use']) };
  }

  function toEncounterCard(row, buildings) {
    const f = row.f;
    return {
      id: row.id, url: row.url, cardId: str(f['Card ID']), name: str(f.Name) || '(unnamed)',
      location: str(f.Location), style: str(f.Style), tableTime: str(f['Table Time']),
      roll: typeof f['Roaming d12'] === 'number' ? f['Roaming d12'] : null, prep: str(f['Prep Status']),
      hook: str(f.Hook), situation: str(f.Situation), approaches: str(f.Approaches), outcomes: str(f['Possible Outcomes']),
      buildings: (f.Building || []).map((id) => buildings[id] || { id, missing: true }),
    };
  }

  const byCardId = (a, b) => a.cardId.localeCompare(b.cardId, undefined, { numeric: true });

  async function loadEncounters(client, cfg, step) {
    const rows = (await client.queryDatabase(cfg.db, step)).map(BW.readRow);
    const buildings = {};
    for (const id of [...new Set(rows.flatMap((r) => r.f.Building || []))]) {
      try { buildings[id] = toBuilding(BW.readRow(await client.getPage(id))); } catch (e) { /* shown as missing on the card */ }
      if (step) step();
    }
    return { url: BW.pageUrl(cfg.db), cards: rows.map((r) => toEncounterCard(r, buildings)).sort(byCardId) };
  }

  function rollD12(rand) { return 1 + Math.floor((rand || Math.random)() * 12); }
  const cardForRoll = (cards, n) => cards.find((c) => c.roll === n) || null;

  function searchText(c) {
    return BW.textKey([c.cardId, c.name, c.location, c.style, c.hook, c.situation, c.approaches, c.outcomes]
      .concat(c.buildings.flatMap((b) => [b.buildingId, b.venue, b.street])).filter(Boolean).join(' '));
  }

  function filterEncounters(cards, mode, q) {
    const words = BW.textKey(q || '').split(' ').filter(Boolean);
    return cards.filter((c) => (mode === 'roaming' ? c.roll !== null : mode === 'building' ? c.buildings.length > 0 : true)
      && words.every((w) => searchText(c).includes(w)));
  }

  return { toBuilding, toEncounterCard, loadEncounters, rollD12, cardForRoll, filterEncounters };
});
