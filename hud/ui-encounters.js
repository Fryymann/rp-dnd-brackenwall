// Encounters panel (key 7). Two views: Investigation (run the investigation by zone; see
// ui-investigation.js) and City cards (Noti's City Encounters, filters, and a local d12 roll).
// A live-scene bar sits above both. Writes nothing to Notion: rolling or opening a card does not
// mark it played or change canon, and the Investigation notes stay in this browser.
(function () {
  'use strict';
  const BW = window.BW;
  const esc = BW.escapeHtml;
  const st = { view: 'investigation', mode: 'all', q: '', rolls: [], openId: null, rollMsg: '' };
  const VIEWS = [['investigation', 'Investigation'], ['cards', 'City cards']];
  const MODES = [['all', 'All'], ['roaming', 'Roaming d12'], ['building', 'Building cards']];

  const para = (s) => esc(s).replace(/\n/g, '<br>');
  const field = (label, text, cls) => (text ? `<div class="field ${cls || ''}"><h4>${esc(label)}</h4><p>${para(text)}</p></div>` : '');

  function buildingHtml(b) {
    if (b.missing) return `<p class="missing">Linked building could not be read (${esc(b.id)}).</p>`;
    const rest = [b.venue, b.street, b.use].filter(Boolean).map(esc).join(' · ');
    return `<p class="why">Building <a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.buildingId || '?')}</a>${rest ? ' · ' + rest : ''}${b.publicUse ? ' — ' + esc(b.publicUse) : ''}</p>`;
  }

  function cardHtml(c) {
    const meta = [c.location, c.style, c.tableTime && `${c.tableTime} at the table`].filter(Boolean).map(esc).join(' · ');
    const badges = (c.prep ? `<span class="badge${c.prep === 'Ready' ? ' ok' : ''}">${esc(c.prep)}</span>` : '') +
      (c.roll !== null ? `<span class="badge">d12: ${c.roll}</span>` : '');
    return `<details class="card" data-id="${esc(c.id)}"${st.openId === c.id ? ' open' : ''}>` +
      `<summary>${esc(c.cardId)} · ${esc(c.name)} ${badges}</summary>` +
      (meta ? `<p class="why">${meta}</p>` : '') + c.buildings.map(buildingHtml).join('') +
      field('Hook', c.hook) + field('Approaches', c.approaches) + field('Possible outcomes', c.outcomes) +
      field('Situation — DM only', c.situation, 'dm') +
      `<p><a class="src" href="${esc(c.url)}" target="_blank" rel="noopener">Notion ↗</a></p></details>`;
  }

  function listHtml(enc) {
    const shown = BW.filterEncounters(enc.cards, st.mode, st.q);
    return `<p class="why">${shown.length} of ${enc.cards.length} cards. Rolling or opening a card records nothing.</p>` + shown.map(cardHtml).join('');
  }

  function cardsHtml(ctx) {
    const enc = ctx.snap.encounters;
    if (!enc) return '<div class="banner">City encounters not loaded. Press Refresh, or rebuild the snapshot with <code>npm run snapshot</code>.</div>';
    const modes = MODES.map(([m, l]) => `<button type="button" data-mode="${m}" class="${st.mode === m ? 'on' : ''}">${l}</button>`).join('');
    const history = st.rolls.length ? `<span class="why">Rolls this session: ${st.rolls.join(', ')}</span>` : '';
    return (enc.stale ? '<div class="banner warn">Encounters are from an older load (stale).</div>' : '') +
      `<div class="actions">${modes}<input id="enc-q" type="search" placeholder="Search encounters" value="${esc(st.q)}" autocomplete="off">` +
      `<button type="button" id="roll">Roll d12</button>${history}</div>${st.rollMsg}` +
      `<div id="enc-list">${listHtml(enc)}</div>` +
      `<p class="why"><a href="${esc(enc.url)}" target="_blank" rel="noopener">City Encounters in Notion ↗</a></p>`;
  }

  function render(ctx) {
    const tabs = VIEWS.map(([v, l]) => `<button type="button" data-view-tab="${v}" class="${st.view === v ? 'on' : ''}">${l}</button>`).join('');
    return `<div class="ext" id="enc">${BW.investigationUI.liveRender()}` +
      `<div class="actions view-tabs">${tabs}</div>` +
      (st.view === 'investigation' ? BW.investigationUI.render(ctx) : cardsHtml(ctx)) + '</div>';
  }

  function after(el, ctx) {
    const root = el.querySelector('#enc');
    if (!root) return;
    const enc = ctx.snap.encounters;
    const withView = Object.assign({}, ctx, { showInvestigation() { st.view = 'investigation'; } });
    BW.investigationUI.liveAfter(root, withView);
    root.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-view-tab]');
      if (tab) { st.view = tab.dataset.viewTab; ctx.redraw(); return; }
      // A City Encounters card named in the Investigation view opens in the City cards view.
      const jump = e.target.closest('[data-enc-card]');
      if (jump) { st.view = 'cards'; st.mode = 'all'; st.q = jump.dataset.encCard; st.rollMsg = ''; ctx.redraw(); return; }
      if (st.view !== 'cards' || !enc) return;
      const m = e.target.closest('[data-mode]');
      if (m) { st.mode = m.dataset.mode; st.rollMsg = ''; ctx.redraw(); return; }
      if (e.target.id !== 'roll') return;
      const n = BW.rollD12();
      const card = BW.cardForRoll(enc.cards, n);
      st.rolls = [n].concat(st.rolls).slice(0, 8);
      st.openId = card ? card.id : null;
      st.mode = 'roaming';
      st.q = '';
      st.rollMsg = card
        ? `<div class="banner warn">d12 → <b>${n}</b>: ${esc(card.cardId)} · ${esc(card.name)}</div>`
        : `<div class="banner">d12 → <b>${n}</b>: no roaming card has that number.</div>`;
      ctx.redraw();
      const open = card && document.querySelector(`#enc details[data-id="${card.id}"]`);
      if (open) open.scrollIntoView({ block: 'center' });
    });
    if (st.view === 'investigation') { BW.investigationUI.after(root, withView); return; }
    const q = root.querySelector('#enc-q');
    if (q && enc) {
      q.addEventListener('input', (e) => {
        st.q = e.target.value;
        root.querySelector('#enc-list').innerHTML = listHtml(enc);
      });
    }
  }

  BW.extraPanels = (BW.extraPanels || []).concat([{ id: 'encounters', label: 'Encounters', key: '7', render, after }]);
})();
