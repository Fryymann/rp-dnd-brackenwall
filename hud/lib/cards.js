// Custom cards (hazards, homebrew items, NPCs, monsters, situations) from Noti's
// "Brackenwall — Custom Cards" database. The card text is each row's page body. Read-only.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? Object.assign({}, require('./blocks.js'), require('./rows.js'), require('./rules.js')) : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BW) {
  'use strict';
  // Display order for chips; kinds Noti adds later sort after these, alphabetically.
  const KINDS = ['Hazard', 'Item', 'NPC', 'Monster', 'Situation', 'Spell', 'Other'];
  const has = (v) => v !== null && v !== undefined && v !== '';

  function toCard(row) {
    const f = row.f;
    const stats = [['AC', f.AC], ['HP', f.HP], ['CR', typeof f.CR === 'number' ? BW.crLabel(f.CR) : null], ['DC', f.DC], ['Rarity', f.Rarity]]
      .filter(([, v]) => has(v)).map(([l, v]) => [l, String(v)]);
    return {
      id: row.id, url: row.url, lastEdited: row.lastEdited,
      name: f.Name || '(unnamed)', kind: f.Kind || 'Other', status: f.Status || '',
      tested: f['Tested at table'] === true, summary: f.Summary || '', tags: f.Tags || [], stats, body: null,
    };
  }

  function searchText(c) {
    return BW.textKey([c.name, c.kind, c.status, c.summary].concat(c.tags, c.stats.map((s) => s[1]), (c.body || []).map(BW.plainText)).join(' '));
  }

  function filterCustomCards(cards, st) {
    st = st || {};
    const words = BW.textKey(st.q || '').split(' ').filter(Boolean);
    return cards.filter((c) => (st.showRetired || c.status !== 'Retired')
      && (!st.kind || c.kind === st.kind)
      && words.every((w) => searchText(c).includes(w)));
  }

  function kindCounts(cards, showRetired) {
    const counts = new Map();
    for (const c of cards) if (showRetired || c.status !== 'Retired') counts.set(c.kind, (counts.get(c.kind) || 0) + 1);
    const rank = (k) => (KINDS.includes(k) ? KINDS.indexOf(k) : KINDS.length);
    return [...counts.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
  }

  // previous: the last load's { cards } (or null). Text is re-fetched only for new or edited cards.
  async function loadCards(client, cfg, previous, step) {
    const rows = (await client.queryDatabase(cfg.db, step)).map(BW.readRow);
    const old = new Map(((previous && previous.cards) || []).map((c) => [c.id, c]));
    const cards = [];
    let fetched = 0;
    for (const r of rows) {
      const c = toCard(r);
      const o = old.get(c.id);
      if (o && o.body && o.lastEdited === c.lastEdited) {
        c.body = o.body;
      } else {
        try {
          c.body = await client.fetchTree(c.id, step);
          fetched++;
        } catch (e) {
          c.error = e.message;
        }
      }
      cards.push(c);
    }
    cards.sort((a, b) => a.name.localeCompare(b.name));
    return { url: BW.pageUrl(cfg.db), cards, fetched };
  }

  return { CARD_KINDS: KINDS, toCard, filterCustomCards, kindCounts, loadCards };
});
