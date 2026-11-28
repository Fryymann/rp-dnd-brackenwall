// Turn sources.js panel config plus a snapshot into renderable sections and cards.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./blocks.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (B) {
  'use strict';
  const GROUP_PANELS = ['resume', 'party', 'places', 'clues', 'history'];
  const metaFor = (sources, key) => sources.pages.find((p) => p.key === key) || null;
  const pageOf = (snap, key) => (snap && snap.pages ? snap.pages[key] : null) || null;

  function resolveSlice(snap, slice, sources) {
    const meta = metaFor(sources, slice.page);
    const label = meta ? meta.title : slice.page;
    const url = meta ? B.pageUrl(meta.id) : null;
    const page = pageOf(snap, slice.page);
    if (!page) return { title: slice.heading || label, blocks: [], url, missing: `Page not loaded: ${label}` };
    const stale = !!page.stale;
    if (slice.whole) return { title: page.title, blocks: page.blocks, url, stale };
    const s = B.sliceSection(page.blocks, slice.heading);
    if (!s) return { title: slice.heading, blocks: [], url, stale, missing: `Section not found in ${label}: “${slice.heading}”. The heading may have been renamed; update hud/sources.js.` };
    return { title: s.title, blocks: s.blocks, url, stale };
  }

  function resolveGroups(snap, groups, sources) {
    return groups.map((g) => Object.assign({}, g, { sections: g.slices.map((s) => resolveSlice(snap, s, sources)) }));
  }

  const cardText = (title, blocks) => B.textKey([title].concat(blocks.map(B.plainText)).join(' '));

  function peopleCards(snap, sources) {
    const cfg = sources.panels.people;
    const meta = metaFor(sources, cfg.page);
    const page = pageOf(snap, cfg.page);
    if (!page) return { cards: [], missing: `Page not loaded: ${meta ? meta.title : cfg.page}` };
    const exclude = cfg.exclude.map(B.textKey);
    const url = B.pageUrl(meta.id);
    const cards = B.splitSections(page.blocks, cfg.level)
      .filter((s) => !exclude.some((e) => B.textKey(s.title).startsWith(e)))
      .map((s) => ({ kind: 'person', title: s.title, blocks: s.blocks, url, stale: !!page.stale, text: cardText(s.title, s.blocks) }));
    return { cards };
  }

  function placeCards(snap, sources) {
    return resolveGroups(snap, sources.panels.places, sources)
      .flatMap((g) => g.sections)
      .map((s) => Object.assign({ kind: 'place', text: cardText(s.title, s.blocks) }, s));
  }

  function filterCards(cards, query) {
    const words = B.textKey(query).split(' ').filter(Boolean);
    return cards.filter((c) => words.every((w) => c.text.includes(w)));
  }

  const conflictsFor = (sources, panel) => (sources.conflicts || []).filter((c) => c.panel === panel);

  function checkSlices(snap, sources) {
    const found = [];
    const missing = [];
    const all = GROUP_PANELS.flatMap((p) => sources.panels[p].flatMap((g) => g.slices.map((slice) => ({ panel: p, slice }))))
      .concat([{ panel: 'time', slice: sources.panels.time }]);
    for (const { panel, slice } of all) {
      const r = resolveSlice(snap, slice, sources);
      (r.missing ? missing : found).push(`${panel}: ${r.missing || r.title}`);
    }
    const people = peopleCards(snap, sources);
    if (people.missing) missing.push(`people: ${people.missing}`); else found.push(`people: ${people.cards.length} cards`);
    return { found, missing };
  }

  return { resolveSlice, resolveGroups, peopleCards, placeCards, filterCards, conflictsFor, checkSlices };
});
