// Rules panel (key 8): spells, items and bestiary from hud/data/rules.js (window.BW_RULES).
// Text not baked yet is fetched live when a card is opened online. Writes nothing.
(function () {
  'use strict';
  const BW = window.BW;
  const esc = BW.escapeHtml;
  const LIMIT = 100;
  const TABS = [['spells', 'Spells'], ['items', 'Items'], ['bestiary', 'Bestiary']];
  const NOTES = {
    spells: 'Unified Library is a pilot: check a card’s Match status before trusting merged details.',
    items: 'Only the 203 Open5e SRD items are imported. Magic items are not yet; items consolidation is paused.',
    bestiary: '',
  };
  const st = {
    tab: 'spells',
    spells: { q: '', level: '', cls: '' },
    items: { q: '', category: '', magic: '', rarity: '' },
    bestiary: { q: '', type: '', crMax: '' },
  };
  const live = {}; // page id -> blocks fetched this session

  const data = () => window.BW_RULES || null;

  function select(name, label, opts, value) {
    const options = opts.map(([v, l]) => `<option value="${esc(String(v))}"${String(v) === value ? ' selected' : ''}>${esc(String(l))}</option>`).join('');
    return `<label class="inline">${esc(label)}<select data-f="${name}"><option value="">Any</option>${options}</select></label>`;
  }

  function filtersHtml(kind, entries) {
    const s = st[kind];
    const opts = (facet) => BW.filterOptions(entries, facet).map((v) => [v, v]);
    if (kind === 'spells') {
      return select('level', 'Level', [[0, 'Cantrip']].concat([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, n])), s.level) +
        select('cls', 'Class', opts('classes'), s.cls);
    }
    if (kind === 'items') {
      return select('category', 'Category', opts('category'), s.category) +
        select('magic', 'Magic', [['yes', 'Magic'], ['no', 'Mundane']], s.magic) +
        select('rarity', 'Rarity', opts('rarity'), s.rarity);
    }
    return select('type', 'Type', opts('type'), s.type) +
      select('crMax', 'CR up to', BW.filterOptions(entries, 'cr').map((v) => [v, BW.crLabel(v)]), s.crMax);
  }

  const entryHtml = (e) => `<details class="card" data-id="${esc(e.id)}"><summary>${esc(e.name)}<span class="kind">${esc(e.tag)}</span></summary><div class="rule-body"></div></details>`;

  function listHtml() {
    const k = data().kinds[st.tab];
    if (!k) return `<div class="banner">${esc(st.tab)} did not load in the last rules build.</div>`;
    const shown = BW.filterRules(k.entries, st.tab, st[st.tab]);
    const head = shown.length > LIMIT ? `Showing ${LIMIT} of ${shown.length} matches — narrow the search.` : `${shown.length} of ${k.entries.length}`;
    return `<p class="why">${head}</p>` + shown.slice(0, LIMIT).map(entryHtml).join('');
  }

  function bodyHtml(e, blocks, note) {
    const stats = `<table class="stats">${e.stats.map(([l, v]) => `<tr><th>${esc(l)}</th><td>${esc(v)}</td></tr>`).join('')}</table>`;
    const text = blocks ? (blocks.length ? BW.renderBlocks(blocks) : '<p class="why">No description in Notion.</p>') : '';
    return stats + text + (note || '') + `<p><a class="src" href="${esc(e.url)}" target="_blank" rel="noopener">Notion ↗</a></p>`;
  }

  async function fill(details, ctx) {
    const k = data().kinds[st.tab];
    const e = k && k.entries.find((x) => x.id === details.dataset.id);
    if (!e) return;
    const box = details.querySelector('.rule-body');
    const blocks = e.body || live[e.id];
    if (blocks) { box.innerHTML = bodyHtml(e, blocks); return; }
    const token = ctx.token();
    if (!token || !ctx.online()) {
      box.innerHTML = bodyHtml(e, null, `<p class="missing">Text not downloaded yet (${token ? 'offline' : 'no token set'}). Run <code>npm run rules</code> on this machine.</p>`);
      return;
    }
    box.innerHTML = bodyHtml(e, null, '<p class="why">Loading text from Notion…</p>');
    try {
      live[e.id] = await BW.makeClient({ token }).fetchTree(e.id);
      box.innerHTML = bodyHtml(e, live[e.id]);
    } catch (err) {
      box.innerHTML = bodyHtml(e, null, `<p class="missing">Could not load text: ${esc(err.message)}</p>`);
    }
  }

  function render() {
    const d = data();
    if (!d) {
      return '<div class="banner">Rules are not built on this machine. In <code>hud/</code> run <code>npm run rules</code> ' +
        '(about 6–8 minutes the first time), or <code>npm run rules -- --rows-only</code> (seconds; text then loads when you open a card online).</div>';
    }
    const all = Object.values(d.kinds).flatMap((k) => k.entries);
    const withText = all.filter((e) => e.body).length;
    const tabs = TABS.map(([id, l]) => `<button type="button" data-tab="${id}" class="${st.tab === id ? 'on' : ''}">${l}${d.kinds[id] ? ` (${d.kinds[id].entries.length})` : ''}</button>`).join('');
    const errs = d.errors && d.errors.length
      ? `<div class="banner warn">The last rules build had ${d.errors.length} problem(s): ${esc(d.errors.slice(0, 3).map((x) => x.message).join('; '))}</div>` : '';
    const k = d.kinds[st.tab];
    return `<div class="ext" id="rules"><div class="actions">${tabs}<span class="why">Built ${esc(new Date(d.builtAt).toLocaleString())} · text for ${withText} of ${all.length}</span></div>${errs}` +
      `<div class="actions"><input id="rules-q" type="search" placeholder="Search ${esc(st.tab)}" value="${esc(st[st.tab].q)}" autocomplete="off">${k ? filtersHtml(st.tab, k.entries) : ''}</div>` +
      (NOTES[st.tab] ? `<p class="why">${esc(NOTES[st.tab])}</p>` : '') +
      `<div id="rules-list">${listHtml()}</div></div>`;
  }

  function after(el, ctx) {
    const root = el.querySelector('#rules');
    if (!root) return;
    const relist = () => { root.querySelector('#rules-list').innerHTML = listHtml(); };
    root.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { st.tab = t.dataset.tab; ctx.redraw(); }
    });
    root.addEventListener('input', (e) => {
      if (e.target.id === 'rules-q') { st[st.tab].q = e.target.value; relist(); }
    });
    root.addEventListener('change', (e) => {
      const f = e.target.dataset && e.target.dataset.f;
      if (f) { st[st.tab][f] = e.target.value; relist(); }
    });
    root.addEventListener('toggle', (e) => {
      if (e.target.matches && e.target.matches('details.card') && e.target.open) fill(e.target, ctx);
    }, true);
  }

  BW.extraPanels = (BW.extraPanels || []).concat([{ id: 'rules', label: 'Rules', key: '8', render, after }]);
})();
