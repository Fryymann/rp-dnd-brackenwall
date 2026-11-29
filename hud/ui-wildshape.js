// Wild Shape panel (key w): Barklar's forms. Shows the beasts he can become (CR 1/2 or lower, no
// fly or swim speed) from the rules data, and the up-to-six he knows, with full stat blocks.
// The six are kept in this browser only. Writes nothing to Notion.
(function () {
  'use strict';
  const BW = window.BW;
  const esc = BW.escapeHtml;
  const KEY = 'bw.wildshape';
  const st = { q: '', error: '' };

  const extras = () => (BW.sources.wildShape && BW.sources.wildShape.extraForms) || [];
  const movesFor = (e) => { const w = window.BW_WILDSHAPE; return (w && w.forms && w.forms[e.name]) || null; };
  const readNames = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch (e) { return []; } };
  const saveNames = (n) => { try { localStorage.setItem(KEY, JSON.stringify(n)); return true; } catch (e) { return false; } };

  function movesHtml(m) {
    if (!m) return '<p class="why">Attacks not downloaded. Run <code>npm run wildshape</code> in <code>hud/</code>, then commit <code>data/wildshape.js</code>.</p>';
    const list = (items) => items.map((x) => `<p><b>${esc(x.name)}${x.when && x.when !== 'Action' ? ` (${esc(x.when.toLowerCase())})` : ''}.</b> ${esc(x.desc)}</p>`).join('');
    return (m.traits.length ? '<h4>Traits</h4>' + list(m.traits) : '') + (m.actions.length ? '<h4>Actions</h4>' + list(m.actions) : '');
  }

  function statBlock(e) {
    const stats = `<table class="stats">${e.stats.map(([l, v]) => `<tr><th>${esc(l)}</th><td>${esc(v)}</td></tr>`).join('')}</table>`;
    const body = e.body && e.body.length ? BW.renderBlocks(e.body) : '<p class="why">Full text not downloaded. Run <code>npm run rules</code>, or open it in Notion.</p>';
    return stats + movesHtml(movesFor(e)) + body + `<p><a class="src" href="${esc(e.url)}" target="_blank" rel="noopener">Notion ↗</a></p>`;
  }

  function cardHtml(e, known, openIt) {
    const btn = `<button type="button" data-form="${esc(e.name)}">${known ? 'Drop' : 'Learn'}</button>`;
    return `<details class="card"${openIt ? ' open' : ''}><summary>${esc(BW.summaryLine(e, BW.crLabel, movesFor(e)))}${BW.meetsRule(e) ? '' : '<span class="badge warn">exception</span>'}</summary>` +
      `<div class="actions">${btn}</div>${statBlock(e)}</details>`;
  }

  function render() {
    const d = window.BW_RULES;
    const best = d && d.kinds && d.kinds.bestiary;
    if (!best) return '<div class="banner">The bestiary is not built on this machine. In <code>hud/</code> run <code>npm run rules</code>, then reload.</div>';
    const names = readNames();
    const eligible = BW.eligibleForms(best.entries, extras());
    const known = BW.knownForms(best.entries, names, extras());
    const lost = names.filter((n) => !known.some((e) => e.name === n));
    const words = BW.textKey(st.q).split(' ').filter(Boolean);
    const rest = eligible.filter((e) => !known.includes(e) && words.every((w) => BW.textKey(e.name).includes(w)));
    return `<div class="ext" id="wild">` +
      (st.error ? `<div class="banner warn">${esc(st.error)}</div>` : '') +
      `<h3 class="group-title">Barklar knows ${known.length} of ${BW.WS_MAX_FORMS} forms</h3>` +
      (known.length ? known.map((e) => cardHtml(e, true, false)).join('') : '<p class="why">None chosen yet. Press Learn on a beast below.</p>') +
      (lost.length ? `<p class="why">No longer in the bestiary or no longer eligible: ${lost.map(esc).join(', ')}. <button type="button" data-clean="1">Forget them</button></p>` : '') +
      `<h3 class="group-title">Beasts he can become — CR ½ or lower, no fly or swim speed, plus exceptions (${eligible.length})</h3>` +
      `<div class="actions"><input id="wild-q" type="search" placeholder="Search forms" value="${esc(st.q)}" autocomplete="off"></div>` +
      `<div id="wild-list">${rest.map((e) => cardHtml(e, false, false)).join('') || '<p class="why">No match.</p>'}</div>` +
      `<p class="why">Climbing and burrowing speeds are allowed. Exceptions to the rule: ${extras().map(esc).join(', ') || 'none'}. The chosen forms are saved in this browser only.</p></div>`;
  }

  function after(el, ctx) {
    const root = el.querySelector('#wild');
    if (!root) return;
    root.addEventListener('click', (e) => {
      const f = e.target.closest('[data-form]');
      if (f) {
        const r = BW.toggleForm(readNames(), f.dataset.form);
        st.error = r.error || (saveNames(r.names) ? '' : 'Could not save: browser storage is blocked.');
        ctx.redraw();
      }
      if (e.target.closest('[data-clean]')) {
        const best = window.BW_RULES.kinds.bestiary.entries;
        saveNames(BW.knownForms(best, readNames(), extras()).map((x) => x.name));
        ctx.redraw();
      }
    });
    root.querySelector('#wild-q').addEventListener('input', (e) => {
      st.q = e.target.value;
      ctx.redraw();
      const q = document.getElementById('wild-q');
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
    });
  }

  BW.extraPanels = (BW.extraPanels || []).concat([{ id: 'wild', label: 'Wild Shape', key: 'w', render, after }]);
})();
