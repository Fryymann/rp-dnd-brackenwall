// Cards panel (key 9): Noti's custom cards (hazards, homebrew items, NPCs, monsters, situations).
// Writes nothing.
(function () {
  'use strict';
  const BW = window.BW;
  const esc = BW.escapeHtml;
  const st = { kind: '', q: '', showRetired: false };

  function badge(c) {
    const s = c.status ? `<span class="badge${c.status === 'Approved' ? ' ok' : c.status === 'Proposed' ? ' warn' : ''}">${esc(c.status)}</span>` : '';
    return s + (c.tested ? '' : '<span class="badge">untested</span>');
  }

  function cardHtml(c) {
    const stats = c.stats.length ? `<p class="why">${c.stats.map(([l, v]) => `<b>${esc(l)}</b> ${esc(v)}`).join(' · ')}</p>` : '';
    const tags = c.tags.length ? `<p class="why">${c.tags.map((t) => `#${esc(t)}`).join(' ')}</p>` : '';
    const body = c.error
      ? `<p class="missing">Card text could not be loaded (${esc(c.error)}). Open it in Notion.</p>`
      : c.body && c.body.length ? BW.renderBlocks(c.body) : '<p class="why">No card text yet.</p>';
    return `<details class="card"><summary>${esc(c.name)}<span class="kind">${esc(c.kind)}</span> ${badge(c)}</summary>` +
      (c.summary ? `<p><em>${esc(c.summary)}</em></p>` : '') + stats + tags + body +
      `<p><a class="src" href="${esc(c.url)}" target="_blank" rel="noopener">Notion ↗</a></p></details>`;
  }

  function listHtml(cards) {
    const shown = BW.filterCustomCards(cards, st);
    return `<p class="why">${shown.length} card${shown.length === 1 ? '' : 's'}${st.showRetired ? '' : ' (retired hidden)'}.</p>` +
      shown.map(cardHtml).join('');
  }

  function render(ctx) {
    if (!ctx.S.cards || !ctx.S.cards.db) {
      return '<div class="banner warn">Custom cards are not set up yet. Noti is creating the “Brackenwall — Custom Cards” database; once it exists, its id goes in <code>cards.db</code> in <code>hud/sources.js</code>.</div>';
    }
    const data = ctx.snap.cards;
    if (!data) return '<div class="banner">Custom cards not loaded. Press Refresh, or rebuild the snapshot with <code>npm run snapshot</code>.</div>';
    const counts = BW.kindCounts(data.cards, st.showRetired);
    const total = counts.reduce((n, [, k]) => n + k, 0);
    const chips = [['', `All (${total})`]].concat(counts.map(([k, n]) => [k, `${k} (${n})`]))
      .map(([k, l]) => `<button type="button" data-kind="${esc(k)}" class="${st.kind === k ? 'on' : ''}">${esc(l)}</button>`).join('');
    return `<div class="ext" id="cards">` +
      (data.stale ? '<div class="banner warn">Cards are from an older load (stale).</div>' : '') +
      `<div class="actions">${chips}</div>` +
      `<div class="actions"><input id="cards-q" type="search" placeholder="Search cards" value="${esc(st.q)}" autocomplete="off">` +
      `<label class="inline"><input type="checkbox" id="cards-retired"${st.showRetired ? ' checked' : ''}> show retired</label></div>` +
      `<div id="cards-list">${listHtml(data.cards)}</div>` +
      `<p class="why"><a href="${esc(data.url)}" target="_blank" rel="noopener">Custom Cards in Notion ↗</a></p></div>`;
  }

  function after(el, ctx) {
    const root = el.querySelector('#cards');
    if (!root) return;
    const cards = ctx.snap.cards.cards;
    root.addEventListener('click', (e) => {
      const k = e.target.closest('[data-kind]');
      if (k) { st.kind = k.dataset.kind; ctx.redraw(); }
    });
    root.querySelector('#cards-q').addEventListener('input', (e) => {
      st.q = e.target.value;
      root.querySelector('#cards-list').innerHTML = listHtml(cards);
    });
    root.querySelector('#cards-retired').addEventListener('change', (e) => {
      st.showRetired = e.target.checked;
      if (st.kind && !BW.kindCounts(cards, st.showRetired).some(([k]) => k === st.kind)) st.kind = '';
      ctx.redraw();
    });
  }

  BW.extraPanels = (BW.extraPanels || []).concat([{ id: 'cards', label: 'Cards', key: '9', render, after }]);
})();
