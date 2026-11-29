// Damage panel (key 0): collateral damage the party has caused. Reads Ian's "Brackenwall —
// Collateral Damage" database. Writes only two things: a new incident row, and a row's Status.
(function () {
  'use strict';
  const BW = window.BW;
  const esc = BW.escapeHtml;
  const st = { status: '', person: '' };
  let msg = ''; // result of the last write, shown at the top of the panel
  let sevTouched = false;

  const gp = (n) => `${Math.round(n * 100) / 100} gp`;
  const SEV_CLASS = { Minor: '', Moderate: ' warn', Major: ' warn', Catastrophic: ' warn' };

  function statsHtml(sum) {
    return `<div class="clock">` +
      `<div class="stat"><span>Unresolved cost</span><b>${esc(gp(sum.unresolvedCost))}</b></div>` +
      `<div class="stat"><span>Open incidents</span><b>${sum.unresolvedCount} of ${sum.count}</b></div>` +
      `<div class="stat"><span>Heat</span><b>${esc(sum.band)} (${sum.heat})</b></div></div>` +
      (sum.unrated ? `<p class="why">${sum.unrated} open incident${sum.unrated === 1 ? ' has' : 's have'} no severity, so ${sum.unrated === 1 ? 'it adds' : 'they add'} no heat.</p>` : '') +
      `<p class="why">Heat counts unresolved incidents: ${BW.DAMAGE_SEVERITIES.map((s) => `${s} ${BW.DAMAGE_HEAT[s]}`).join(', ')}. ` +
      `Bands: ${BW.DAMAGE_BANDS.slice().reverse().map(([n, b]) => `${b} from ${n}`).join(', ')}.</p>`;
  }

  function peopleHtml(sum) {
    if (!sum.people.length) return '';
    return '<h3 class="group-title">Who caused it</h3><section class="slice"><table><tr><th>Who</th><th>Incidents</th><th>Cost caused</th><th>Still unresolved</th></tr>' +
      sum.people.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.incidents}</td><td>${esc(gp(p.cost))}</td><td>${esc(gp(p.unresolved))}</td></tr>`).join('') +
      '</table><p class="why">An incident blamed on several people splits its cost evenly between them.</p></section>';
  }

  function chips(items, key, current) {
    return items.map(([v, l]) => `<button type="button" data-${key}="${esc(v)}" class="${current === v ? 'on' : ''}">${esc(l)}</button>`).join('');
  }

  function incidentHtml(i, blocker) {
    const moves = BW.DAMAGE_STATUSES.filter((s) => s !== i.status)
      .map((s) => `<button type="button" data-act="status" data-id="${esc(i.id)}" data-to="${esc(s)}"${blocker ? ' disabled' : ''}>${s === 'Unresolved' ? 'Reopen' : esc(s)}</button>`).join('');
    const facts = [
      i.location ? `<b>Where</b> ${esc(i.location)}` : '', i.cost !== null ? `<b>Cost</b> ${esc(gp(i.cost))}` : '',
      i.causedBy.length ? `<b>By</b> ${i.causedBy.map(esc).join(', ')}` : '', i.when ? `<b>When</b> ${esc(i.when)}` : '',
      i.witnesses ? `<b>Witnesses</b> ${esc(i.witnesses)}` : '',
    ].filter(Boolean).join(' · ');
    return `<details class="card"><summary>${esc(i.name)}` +
      `<span class="badge${i.status === 'Unresolved' ? ' warn' : ' ok'}">${esc(i.status)}</span>` +
      `<span class="badge${SEV_CLASS[i.severity] || ''}">${esc(i.severity || 'unrated')}</span>` +
      `${i.cost !== null ? `<span class="kind">${esc(gp(i.cost))}</span>` : ''}</summary>` +
      `<p class="why">${facts || 'No details.'}</p>` +
      `<div class="actions">${moves}</div>` +
      `<p><a class="src" href="${esc(i.url)}" target="_blank" rel="noopener">Notion ↗</a></p></details>`;
  }

  function formHtml(data, blocker) {
    const people = BW.peopleList(data.incidents);
    return `<details class="card" id="dmg-new"><summary>Add an incident</summary>` +
      `<label for="dmg-name">What was damaged</label><input id="dmg-name" type="text" autocomplete="off" placeholder="e.g. Warehouse J roof burned">` +
      `<label for="dmg-loc">Where (map ID)</label><select id="dmg-loc"><option value="">—</option>${BW.DAMAGE_LOCATIONS.map((l) => `<option>${esc(l)}</option>`).join('')}</select>` +
      `<label for="dmg-cost">Cost in gp (blank = unknown)</label><input id="dmg-cost" type="number" min="0" step="any">` +
      `<label>Who caused it</label><div class="actions">${people.map((n) => `<label class="inline"><input type="checkbox" name="dmg-by" value="${esc(n)}"${n === 'Party' ? ' checked' : ''}> ${esc(n)}</label>`).join('')}</div>` +
      `<label for="dmg-sev">Severity</label><select id="dmg-sev">${BW.DAMAGE_SEVERITIES.map((s) => `<option>${esc(s)}</option>`).join('')}</select>` +
      `<label for="dmg-status">Status</label><select id="dmg-status">${BW.DAMAGE_STATUSES.map((s) => `<option>${esc(s)}</option>`).join('')}</select>` +
      `<label for="dmg-when">When (in-world, optional)</label><input id="dmg-when" type="text" autocomplete="off">` +
      `<label for="dmg-wit">Witnesses (optional)</label><input id="dmg-wit" type="text" autocomplete="off">` +
      `<label for="dmg-notes">Notes (saved as the page body, optional)</label><textarea id="dmg-notes" rows="3" style="width:100%"></textarea>` +
      `<div id="dmg-result"></div>` +
      `<div class="actions"><button type="button" id="dmg-add"${blocker ? ' disabled' : ''}>Save to Notion</button>${blocker ? `<span class="why">${esc(blocker)}</span>` : ''}</div></details>`;
  }

  function listHtml(data, blocker) {
    const shown = BW.filterIncidents(data.incidents, st);
    return `<p class="why">${shown.length} incident${shown.length === 1 ? '' : 's'}, most recently changed first.</p>` +
      (shown.length ? shown.map((i) => incidentHtml(i, blocker)).join('') : '');
  }

  function render(ctx) {
    if (!ctx.S.damage || !ctx.S.damage.db) return '<div class="banner warn">The Collateral Damage database is not configured. Its id goes in <code>damage.db</code> in <code>hud/sources.js</code>.</div>';
    const data = ctx.snap.damage;
    if (!data) return '<div class="banner">Collateral damage not loaded. Press Refresh, or rebuild the snapshot with <code>npm run snapshot</code>.</div>';
    const sum = BW.summarize(data.incidents);
    const blocker = ctx.damageBlocker();
    const people = [['', 'Everyone']].concat(BW.peopleList(data.incidents).filter((n) => data.incidents.some((i) => i.causedBy.includes(n))).map((n) => [n, n]));
    return `<div class="ext" id="damage">` +
      (data.stale ? '<div class="banner warn">The damage list is from an older load (stale).</div>' : '') +
      (msg || '') + statsHtml(sum) +
      formHtml(data, blocker) +
      `<div class="actions">${chips([['', 'All statuses']].concat(BW.DAMAGE_STATUSES.map((s) => [s, s])), 'status', st.status)}</div>` +
      `<div class="actions">${chips(people, 'person', st.person)}</div>` +
      `<div id="dmg-list">${listHtml(data, blocker)}</div>` + peopleHtml(sum) +
      `<p class="why"><a href="${esc(data.url)}" target="_blank" rel="noopener">Collateral Damage in Notion ↗</a></p></div>`;
  }

  const warn = (html) => `<div class="banner warn">${html}</div>`;
  const bad = (html) => `<div class="banner">${html}</div>`;

  function formValues(root) {
    const cost = root.querySelector('#dmg-cost').value.trim();
    return {
      name: root.querySelector('#dmg-name').value,
      location: root.querySelector('#dmg-loc').value,
      cost: cost === '' ? null : Number(cost),
      causedBy: [...root.querySelectorAll('input[name=dmg-by]:checked')].map((c) => c.value),
      severity: root.querySelector('#dmg-sev').value,
      status: root.querySelector('#dmg-status').value,
      when: root.querySelector('#dmg-when').value.trim(),
      witnesses: root.querySelector('#dmg-wit').value.trim(),
    };
  }

  async function add(root, ctx) {
    const result = root.querySelector('#dmg-result');
    let v;
    try { v = formValues(root); BW.damageProperties(v); } catch (e) { result.innerHTML = bad(esc(e.message)); return; }
    const why = ctx.damageBlocker();
    if (why) { result.innerHTML = bad(esc(why)); return; }
    root.querySelector('#dmg-add').disabled = true;
    result.innerHTML = '<p class="why">Saving…</p>';
    try {
      const r = await BW.addIncident(ctx.damageClient(), v, root.querySelector('#dmg-notes').value.trim());
      const data = ctx.snap.damage;
      ctx.keepDamage({ url: data.url, incidents: [r.incident].concat(data.incidents) });
      msg = r.status === 'saved' ? '<div class="banner ok">Incident saved to Notion ✓</div>'
        : warn(`The incident was created, but reading it back did not match what was sent. Check it in <a href="${esc(r.incident.url)}" target="_blank" rel="noopener">Notion</a>.`);
      ctx.say(r.status === 'saved' ? 'Incident saved to Notion ✓' : 'Incident saved; read-back differed');
      sevTouched = false;
      ctx.redraw();
    } catch (e) {
      result.innerHTML = bad(`Not saved: ${esc(e.message)}`);
      root.querySelector('#dmg-add').disabled = false;
    }
  }

  async function move(btn, ctx) {
    const data = ctx.snap.damage;
    const shown = data.incidents.find((i) => i.id === btn.dataset.id);
    const why = ctx.damageBlocker();
    if (!shown || why) { msg = bad(esc(why || 'That incident is no longer in the list. Refresh.')); ctx.redraw(); return; }
    btn.disabled = true;
    try {
      const r = await BW.setStatus(ctx.damageClient(), shown, btn.dataset.to);
      if (r.status === 'conflict') {
        msg = warn(`“${esc(shown.name)}” changed in Notion since your last refresh, so nothing was saved. In Notion it is now <b>${esc(r.incident.status)}</b>. Refresh to see the latest.`);
      } else {
        ctx.keepDamage({ url: data.url, incidents: data.incidents.map((i) => (i.id === r.incident.id ? r.incident : i)) });
        msg = r.status === 'saved' ? '' : warn('The change was sent, but reading it back did not match. Not marked saved.');
        ctx.say(r.status === 'saved' ? `“${shown.name}” marked ${r.incident.status} ✓` : 'Status change not confirmed');
      }
    } catch (e) {
      msg = bad(`Not saved: ${esc(e.message)}`);
    }
    ctx.redraw();
  }

  function after(el, ctx) {
    const root = el.querySelector('#damage');
    if (!root) return;
    msg = '';
    root.addEventListener('click', (e) => {
      const s = e.target.closest('[data-status]');
      if (s) { st.status = s.dataset.status; ctx.redraw(); return; }
      const p = e.target.closest('[data-person]');
      if (p) { st.person = p.dataset.person; ctx.redraw(); return; }
      const m = e.target.closest('[data-act=status]');
      if (m) { move(m, ctx); return; }
      if (e.target.id === 'dmg-add') add(root, ctx);
    });
    // Suggest a severity from the cost until the severity is chosen by hand.
    root.querySelector('#dmg-cost').addEventListener('input', (e) => {
      const sug = BW.severityFromCost(e.target.value === '' ? NaN : Number(e.target.value));
      if (sug && !sevTouched) root.querySelector('#dmg-sev').value = sug;
    });
    root.querySelector('#dmg-sev').addEventListener('change', () => { sevTouched = true; });
  }

  BW.extraPanels = (BW.extraPanels || []).concat([{ id: 'damage', label: 'Damage', key: '0', render, after }]);
})();
