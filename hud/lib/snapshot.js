// Build a snapshot object: every source page's block tree, plus the campaign clock.
// A page that fails is recorded in `errors`; the rest still load.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? Object.assign({}, require('./blocks.js'), require('./clock.js'), require('./encounters.js'), require('./cards.js'), require('./damage.js')) : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BW) {
  'use strict';
  async function buildSnapshot(client, sources, { onProgress, now, previous } = {}) {
    const snap = { builtAt: (now ? now() : new Date()).toISOString(), pages: {}, clock: null, encounters: null, cards: null, damage: null, errors: [] };
    let steps = 0;
    let current = '';
    const step = () => { steps++; if (onProgress) onProgress({ steps, page: current }); };
    for (const p of sources.pages) {
      current = p.title;
      try {
        const meta = await client.getPage(p.id);
        step();
        const blocks = await client.fetchTree(p.id, step);
        snap.pages[p.key] = { id: p.id, title: p.title, url: BW.pageUrl(p.id), lastEdited: meta.last_edited_time, blocks };
      } catch (e) {
        snap.errors.push({ key: p.key, title: p.title, message: e.message });
      }
    }
    current = 'Campaign clock';
    try {
      snap.clock = BW.parseClock(await client.getPage(BW.CLOCK_ROW_ID));
      step();
    } catch (e) {
      snap.errors.push({ key: 'clock', title: 'Campaign clock', message: e.message });
    }
    if (sources.encounters) {
      current = 'City encounters';
      try {
        snap.encounters = await BW.loadEncounters(client, sources.encounters, step);
      } catch (e) {
        snap.errors.push({ key: 'encounters', title: 'City encounters', message: e.message });
      }
    }
    if (sources.cards && sources.cards.db) {
      current = 'Custom cards';
      try {
        snap.cards = await BW.loadCards(client, sources.cards, previous && previous.cards, step);
      } catch (e) {
        snap.errors.push({ key: 'cards', title: 'Custom cards', message: e.message });
      }
    }
    if (sources.damage && sources.damage.db) {
      current = 'Collateral damage';
      try {
        snap.damage = await BW.loadDamage(client, sources.damage, step);
      } catch (e) {
        snap.errors.push({ key: 'damage', title: 'Collateral damage', message: e.message });
      }
    }
    return snap;
  }
  return { buildSnapshot };
});
