// Brackenwall DM HUD — browser UI. Data comes from window.BW_SNAPSHOT (baked) or a Refresh.
(function () {
  'use strict';
  const BW = window.BW;
  const S = BW.sources;
  const esc = BW.escapeHtml;
  const $ = (id) => document.getElementById(id);
  const TOKEN_KEY = 'bw.notionToken';
  const CACHE_KEY = 'bw.snapshot';
  const CLOCK_KEY = 'bw.clock';
  const RULES_KEY = 'bw.rules';
  const DAMAGE_KEY = 'bw.damage';
  const PANEL_KEY = 'bw.panel';
  const BASE_PANELS = [
    { id: 'resume', label: 'Resume / Now', key: '1' },
    { id: 'time', label: 'Time', key: '2' },
    { id: 'party', label: 'Party', key: '3' },
    { id: 'people', label: 'People & Places', key: '4' },
    { id: 'clues', label: 'Clues', key: '5' },
    { id: 'history', label: 'History', key: '6' },
  ];
  // Panels registered by ui-*.js files: { id, label, key, render(ctx), after(el, ctx) }.
  const EXTRA = BW.extraPanels || [];
  const PANELS = BASE_PANELS.concat(EXTRA.map((p) => ({ id: p.id, label: p.label, key: p.key })));

  // Browser storage can be blocked; every access is wrapped and the page works without it.
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const readJson = (k) => { try { return JSON.parse(store.get(k) || 'null'); } catch (e) { return null; } };

  let snap = pickSnapshot();

  // Rules: the newer of the committed rules.js and the rows cached by the last Refresh. The cache
  // holds no text; text is reused from rules.js for pages that have not changed since.
  (function pickRules() {
    const cached = readJson(RULES_KEY);
    const baked = window.BW_RULES || null;
    if (!cached || !cached.kinds || (baked && cached.builtAt <= baked.builtAt)) return;
    BW.reuseBodies(Object.values(cached.kinds).flatMap((k) => k.entries), baked);
    window.BW_RULES = cached;
  })();
  let current = PANELS.some((p) => p.id === store.get(PANEL_KEY)) ? store.get(PANEL_KEY) : 'resume';
  let note = '';
  let refreshing = false;
  let clockMode = 'edit';

  // Newest of: baked snapshot, cached refresh. A clock saved later than either wins for the clock.
  function pickSnapshot() {
    const baked = window.BW_SNAPSHOT || null;
    const cached = readJson(CACHE_KEY);
    let s = cached && (!baked || cached.builtAt > baked.builtAt) ? cached : baked;
    if (s && s === cached && baked && !s.party) s.party = baked.party;
    const savedClock = readJson(CLOCK_KEY);
    if (s && savedClock && (!s.clock || savedClock.lastEdited > s.clock.lastEdited)) s.clock = savedClock;
    // Damage saved from this HUD after the snapshot was built is newer than the snapshot's copy.
    const savedDamage = readJson(DAMAGE_KEY);
    if (s && savedDamage && savedDamage.savedAt > s.builtAt) s.damage = savedDamage;
    return s;
  }

  const fmt = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '?');

  // ---------- drawing
  function draw() { drawRail(); drawStatus(); drawPanel(); }

  function drawRail() {
    $('rail').innerHTML = PANELS.map((p) =>
      `<button type="button" data-panel="${p.id}" class="${p.id === current ? 'on' : ''}">${esc(p.label)}<kbd>${p.key}</kbd></button>`).join('');
  }

  function drawStatus() {
    const parts = [snap ? `${snap.source === 'refresh' ? 'Refreshed' : 'Snapshot'} ${fmt(snap.builtAt)}` : 'No data'];
    if (!navigator.onLine) parts.push('Offline');
    if (note) parts.push(note);
    $('status').textContent = parts.join(' · ');
    $('refresh').disabled = refreshing;
  }

  function errorBanner() {
    if (!snap.errors || !snap.errors.length) return '';
    return `<div class="banner">Not loaded from Notion: ${snap.errors.map((e) => esc(`${e.title} (${e.message})`)).join('; ')}. Older data is shown where available and marked stale.</div>`;
  }

  function sectionHtml(sec, cls) {
    const stale = sec.stale ? '<span class="kind">stale</span>' : '';
    const link = sec.url ? `<a class="src" href="${esc(sec.url)}" target="_blank" rel="noopener">Notion ↗</a>` : '';
    const body = sec.missing ? `<p class="missing">${esc(sec.missing)}</p>` : BW.renderBlocks(sec.blocks);
    return `<section class="slice ${cls || ''}"><h2><span>${esc(sec.title)}${stale}</span>${link}</h2>${body}</section>`;
  }

  function groupsHtml(groups) {
    return BW.resolveGroups(snap, groups, S).map((g) =>
      `<h3 class="group-title">${esc(g.group)}</h3>` +
      g.sections.map((s) => sectionHtml(s, g.dmOnly ? 'dm-only' : g.prep ? 'prep' : '')).join('')).join('');
  }

  const conflictBanners = (panel) => BW.conflictsFor(S, panel).map((c) => `<div class="banner warn">${esc(c.note)}</div>`).join('');

  function partyHtml() {
    const party = snap.party || [];
    if (!party.length) return '<div class="banner warn">No D&amp;D Beyond exports in the snapshot. Add them to <code>dnd_beyond_exports/</code>, then rebuild the snapshot and commit.</div>';
    const pcIds = (S.playerCharacterIds || []).map(String);
    const row = (c) => (c.error
      ? `<tr><td colspan="5">Could not read ${esc(c.file)}: ${esc(c.error)}</td></tr>`
      : `<tr><td>${c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a>` : esc(c.name)}</td><td>${esc(c.species)}</td><td>${esc(c.classes)}</td><td>${c.baseHp === null ? '—' : esc(String(c.baseHp))}</td><td>${esc((c.exportedAt || '').slice(0, 10))}</td></tr>`);
    const table = (title, list, empty) => `<h3 class="group-title">${title}</h3><section class="slice">` + (list.length
      ? `<table><tr><th>Name</th><th>Species</th><th>Class</th><th>Base HP*</th><th>Exported</th></tr>${list.map(row).join('')}</table>`
      : `<p class="why">${empty}</p>`) + '</section>';
    const pcs = party.filter((c) => pcIds.includes(c.characterId));
    const onHand = party.filter((c) => !pcIds.includes(c.characterId));
    return table('Player characters (D&amp;D Beyond)', pcs, 'No player-character exports yet. Add their D&amp;D Beyond ID to <code>playerCharacterIds</code> in <code>hud/sources.js</code>.') +
      table('On-hand characters — stand-by NPCs and helpers', onHand, 'None yet.') +
      '<p class="why">*Base hit points from the export, before Constitution and other bonuses. Not max HP; check D&amp;D Beyond for live numbers. These tables update with <code>git pull</code> after a new export is committed.</p>';
  }

  function cardHtml(c, open) {
    const flags = BW.conflictsFor(S, 'people').filter((x) => c.title.includes(x.match)).map((x) => `<div class="banner warn">${esc(x.note)}</div>`).join('');
    const body = c.missing ? `<p class="missing">${esc(c.missing)}</p>` : BW.renderBlocks(c.blocks);
    const link = c.url ? `<p><a class="src" href="${esc(c.url)}" target="_blank" rel="noopener">Notion ↗</a></p>` : '';
    return `<details class="card"${open ? ' open' : ''}><summary>${esc(c.title)}<span class="kind">${c.kind}${c.stale ? ' · stale' : ''}</span></summary>${flags}${body}${link}</details>`;
  }

  function peopleHtml() {
    const q = $('search').value.trim();
    const people = BW.peopleCards(snap, S);
    const all = people.cards.concat(BW.placeCards(snap, S));
    const shown = q ? BW.filterCards(all, q) : all;
    const head = q ? `<p class="why">${shown.length} of ${all.length} cards match “${esc(q)}”. Esc clears.</p>` : `<p class="why">${all.length} cards, A–Z. Press / to search.</p>`;
    const missing = people.missing ? `<p class="missing">${esc(people.missing)}</p>` : '';
    const open = q && shown.length <= 3;
    const group = (title, kind) => {
      const list = shown.filter((c) => c.kind === kind);
      return list.length ? `<h3 class="group-title">${title} (${list.length})</h3>` + list.map((c) => cardHtml(c, open)).join('') : '';
    };
    return head + missing + group('People', 'person') + group('Places', 'place') + group('Place notes', 'place notes');
  }

  function writeBlocker() {
    if (!navigator.onLine) return 'Offline — not saved';
    if (!store.get(TOKEN_KEY)) return 'No token — set it with the Token button';
    if (snap.clock && snap.clock.stale) return 'Clock is stale — Refresh first';
    return '';
  }

  function timeHtml() {
    const c = snap.clock;
    let html = '';
    if (!c) {
      html += '<div class="banner">Campaign clock not loaded. Refresh, or check that the clock table is shared with the integration.</div>';
    } else {
      const fest = c.festival === null ? 'Unknown' : `${c.festival} ${c.festival === 1 ? 'day' : 'days'}`;
      html += `<div class="clock"><div class="stat"><span>Festival in</span><b>${esc(fest)}</b></div>` +
        `<div class="stat"><span>Time of day</span><b>${esc(c.time)}</b></div>` +
        `<div class="stat wide"><span>In-world day</span><div>${esc(c.day || 'Unset')}</div></div></div>` +
        `<p class="why">Last change: ${esc(c.lastChange || '—')} · edited ${esc(fmt(c.lastEdited))}${c.stale ? ' · stale' : ''} · ` +
        `<a href="${esc(S.clockDbUrl)}" target="_blank" rel="noopener">Clock table ↗</a></p>`;
      const why = writeBlocker();
      const dis = why ? ' disabled' : '';
      html += `<div class="actions"><button type="button" id="advance"${dis}>Advance day…</button><button type="button" id="edit-clock"${dis}>Edit…</button>${why ? `<span class="why">${esc(why)}</span>` : ''}</div>`;
    }
    const sec = BW.resolveSlice(snap, S.panels.time, S);
    // The Run Sheet points at the clock row for live state (Noti, 2026-11-28); its countdown
    // sentence is a historical baseline, shown for context only, never compared or flagged.
    html += '<h3 class="group-title">Run Sheet baseline — historical; the clock above is live</h3>';
    if (sec.missing) return html + `<p class="missing">${esc(sec.missing)}</p>`;
    const mentions = BW.festivalMentions(sec.blocks.map(BW.plainText).join(' '));
    if (!mentions.length) return html + '<p class="why">No festival countdown sentence found in the Run Sheet’s current played state.</p>';
    return html + mentions.map((m) => `<section class="slice"><p>${esc(m.sentence)}</p></section>`).join('');
  }

  const RENDER = {
    resume: () => groupsHtml(S.panels.resume),
    time: timeHtml,
    party: () => partyHtml() + groupsHtml(S.panels.party),
    people: peopleHtml,
    clues: () => groupsHtml(S.panels.clues),
    history: () => groupsHtml(S.panels.history),
  };

  function drawPanel() {
    if (!snap) {
      $('panel').innerHTML = '<div class="banner">No data yet. On Jupiter run <code>npm run snapshot</code> in <code>hud/</code>, or set the token and press Refresh.</div>';
      return;
    }
    const ext = EXTRA.find((p) => p.id === current);
    $('panel').innerHTML = errorBanner() + conflictBanners(current) + (ext ? ext.render(ctx()) : RENDER[current]());
    if (ext && ext.after) ext.after($('panel'), ctx());
  }

  function ctx() {
    return {
      snap, S, token: () => store.get(TOKEN_KEY), online: () => navigator.onLine, redraw: drawPanel,
      // Collateral Damage writes: a client limited to that database, a reason not to write, and a
      // way to keep the saved list in memory and in this browser.
      damageClient: () => BW.makeClient({ token: store.get(TOKEN_KEY), damageDb: S.damage && S.damage.db }),
      damageBlocker: () => (!navigator.onLine ? 'Offline — not saved' : !store.get(TOKEN_KEY) ? 'No token — set it with the Token button'
        : snap.damage && snap.damage.stale ? 'Damage list is stale — Refresh first' : ''),
      keepDamage(d) {
        snap.damage = Object.assign({}, d, { stale: false, savedAt: new Date().toISOString() });
        store.set(DAMAGE_KEY, JSON.stringify(snap.damage));
        drawStatus();
      },
      say(msg) { note = msg; drawStatus(); },
    };
  }

  function show(id) {
    current = id;
    store.set(PANEL_KEY, id);
    draw();
    $('panel').focus();
    window.scrollTo(0, 0);
  }

  // ---------- refresh
  // Rules lists and stats come live from Notion on every Refresh. Text is reused from the
  // committed rules.js where a page is unchanged; changed pages load their text when opened.
  async function refreshRules(client) {
    const rules = await BW.loadRules(client, S.rules, window.BW_RULES || null, () => { note = 'Refreshing… rules'; drawStatus(); });
    delete rules.reused;
    window.BW_RULES = rules;
    const rowsOnly = Object.assign({}, rules, { kinds: {} });
    for (const [k, v] of Object.entries(rules.kinds)) rowsOnly.kinds[k] = Object.assign({}, v, { entries: v.entries.map((e) => Object.assign({}, e, { body: null })) });
    store.set(RULES_KEY, JSON.stringify(rowsOnly));
  }

  async function refresh() {
    const token = store.get(TOKEN_KEY);
    if (!token) { openSettings('Paste the Notion token, then press Refresh again.'); return; }
    if (!navigator.onLine) { note = 'Offline — showing last good data'; draw(); return; }
    refreshing = true;
    note = 'Refreshing…';
    drawStatus();
    try {
      const client = BW.makeClient({ token });
      const fresh = await BW.buildSnapshot(client, S, {
        previous: snap,
        onProgress: (p) => { note = `Refreshing… ${p.steps} calls (${p.page})`; drawStatus(); },
      });
      if (S.rules) await refreshRules(client);
      if (!Object.keys(fresh.pages).length && !fresh.clock) throw new Error(fresh.errors.map((e) => e.message).join('; ') || 'nothing loaded');
      const old = snap || { pages: {}, party: [] };
      for (const e of fresh.errors) {
        if (e.key === 'clock') { if (old.clock) fresh.clock = Object.assign({}, old.clock, { stale: true }); }
        else if (e.key === 'encounters') { if (old.encounters) fresh.encounters = Object.assign({}, old.encounters, { stale: true }); }
        else if (e.key === 'damage') { if (old.damage) fresh.damage = Object.assign({}, old.damage, { stale: true }); }
        else if (e.key === 'cards') { if (old.cards) fresh.cards = Object.assign({}, old.cards, { stale: true }); }
        else if (old.pages[e.key]) fresh.pages[e.key] = Object.assign({}, old.pages[e.key], { stale: true });
      }
      fresh.party = old.party || [];
      fresh.source = 'refresh';
      snap = fresh;
      note = store.set(CACHE_KEY, JSON.stringify(snap)) ? '' : 'Could not cache in browser storage';
      if (snap.clock && !snap.clock.stale) store.set(CLOCK_KEY, JSON.stringify(snap.clock));
      store.del(DAMAGE_KEY); // the fresh load is newer than any local copy
      const ruleErrors = window.BW_RULES && window.BW_RULES.errors ? window.BW_RULES.errors.length : 0;
      if (fresh.errors.length + ruleErrors) note = [note, `${fresh.errors.length + ruleErrors} source(s) failed`].filter(Boolean).join('; ');
    } catch (e) {
      note = `Refresh failed — kept last good data (${e.message})`;
    } finally {
      refreshing = false;
      draw();
    }
  }

  // ---------- token
  function openSettings(msg) {
    $('settings-msg').textContent = msg;
    $('token').value = '';
    $('settings').returnValue = '';
    $('settings').showModal();
  }

  // ---------- clock dialog
  function openClock(mode) {
    const c = snap.clock;
    const v = mode === 'advance' ? BW.planAdvance(c) : { day: c.day, time: c.time, festival: c.festival };
    clockMode = mode;
    $('clock-title').textContent = mode === 'advance' ? 'Advance one day' : 'Edit campaign clock';
    $('f-day').value = v.day;
    $('f-time').value = v.time;
    $('f-festival').value = v.festival === null ? '' : String(v.festival);
    $('clock-result').innerHTML = '';
    $('clock-save').disabled = false;
    updateChange();
    $('clock-dialog').showModal();
  }

  function formValues() {
    const f = $('f-festival').value.trim();
    const v = { day: $('f-day').value.trim(), time: $('f-time').value, festival: f === '' ? null : Number(f) };
    v.lastChange = (clockMode === 'advance' ? 'Advanced one day (HUD): ' : 'Set by HUD: ') + BW.describeChange(snap.clock, v);
    return v;
  }

  function updateChange() { $('clock-change').textContent = 'Will record: ' + formValues().lastChange; }

  const clockLine = (c) => esc(`${c.festival === null ? 'festival unknown' : `festival in ${c.festival}`}, ${c.time}, “${c.day}” — last change: ${c.lastChange || '—'}`);

  function keepClock(c, msg) {
    snap.clock = c;
    store.set(CLOCK_KEY, JSON.stringify(c));
    note = msg;
    $('clock-dialog').close();
    draw();
  }

  async function saveClockFromForm() {
    const result = $('clock-result');
    let v;
    try { v = formValues(); BW.toProperties(v); } catch (e) { result.innerHTML = `<p class="missing">${esc(e.message)}</p>`; return; }
    if (BW.describeChange(snap.clock, v) === 'no change') { result.innerHTML = '<p class="missing">Nothing changed — nothing to save.</p>'; return; }
    const why = writeBlocker();
    if (why) { result.innerHTML = `<p class="missing">${esc(why)}</p>`; return; }
    $('clock-save').disabled = true;
    result.innerHTML = '<p class="why">Saving…</p>';
    try {
      const r = await BW.saveClock(BW.makeClient({ token: store.get(TOKEN_KEY) }), snap.clock, v);
      if (r.status === 'saved') { keepClock(r.current, 'Clock saved to Notion ✓'); return; }
      if (r.status === 'conflict') {
        result.innerHTML = `<div class="banner warn">Changed in Notion since your last refresh. Nothing was saved.<br>On screen: ${clockLine(snap.clock)}<br>In Notion now: ${clockLine(r.current)}</div>` +
          '<div class="row"><button type="button" id="use-notion">Use Notion’s values</button></div>';
        $('use-notion').addEventListener('click', () => keepClock(r.current, 'Clock updated from Notion'));
        return;
      }
      result.innerHTML = `<div class="banner">The write was sent, but reading it back did not match. Not marked saved.<br>In Notion now: ${clockLine(r.current)}</div>`;
    } catch (e) {
      result.innerHTML = `<div class="banner">Not saved: ${esc(e.message)}</div>`;
      $('clock-save').disabled = false;
    }
  }

  // ---------- events
  $('rail').addEventListener('click', (e) => { const b = e.target.closest('button[data-panel]'); if (b) show(b.dataset.panel); });
  $('panel').addEventListener('click', (e) => {
    if (e.target.id === 'advance') openClock('advance');
    if (e.target.id === 'edit-clock') openClock('edit');
  });
  $('search').addEventListener('input', () => {
    if (current !== 'people') { current = 'people'; store.set(PANEL_KEY, current); drawRail(); }
    drawPanel();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.activeElement === $('search')) { $('search').value = ''; $('search').blur(); drawPanel(); return; }
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) || document.querySelector('dialog[open]');
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); $('search').focus(); return; }
    const p = PANELS.find((x) => x.key === e.key);
    if (p) show(p.id);
  });
  $('refresh').addEventListener('click', refresh);
  $('settings-btn').addEventListener('click', () => openSettings(''));
  $('settings').addEventListener('close', () => {
    const t = $('token').value.trim();
    $('token').value = '';
    if ($('settings').returnValue === 'save' && t) note = store.set(TOKEN_KEY, t) ? 'Token saved in this browser' : 'Could not save token (browser storage blocked)';
    draw();
  });
  $('token-clear').addEventListener('click', () => { store.del(TOKEN_KEY); note = 'Token forgotten'; $('settings').close('clear'); });
  $('clock-save').addEventListener('click', saveClockFromForm);
  ['f-day', 'f-time', 'f-festival'].forEach((id) => $(id).addEventListener('input', updateChange));
  $('f-time').innerHTML = BW.TIMES.map((t) => `<option>${esc(t)}</option>`).join('');
  window.addEventListener('online', draw);
  window.addEventListener('offline', draw);
  draw();
})();
