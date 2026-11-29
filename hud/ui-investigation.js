// Investigation view inside the Encounters panel (key 7): run the investigation by zone, in any
// order. Pick a location, switch Day / Night, resume the pinned live scene, mark beats and clues,
// and write a short "What happened".
//
// Writes NOTHING to Notion and never touches the campaign clock. Notes and flags are kept in this
// browser's local storage only. Where persistent notes could go instead is in
// docs/2026-11-28-hud-investigation-zones-design.md; no new write path has been added.
(function () {
  'use strict';
  const BW = window.BW;
  const esc = BW.escapeHtml;
  const KEY = 'bw.investigation';
  const Z = window.BW_ZONES;

  let state = null;
  let saveMsg = '';

  function load() {
    let text = null;
    try { text = localStorage.getItem(KEY); } catch (e) { /* blocked */ }
    state = BW.parseZoneState(text, Z);
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); saveMsg = ''; } catch (e) { saveMsg = 'Not saved: this browser blocks storage, so notes will be lost on reload.'; }
  }

  const SRC = { ian: ['Ian', 'ok'], proposed: ['Proposed', 'warn'], 'notion:runSheet': ['Run Sheet', ''], 'notion:mystery': ['Mystery Spine', ''], 'notion:npc': ['NPC Cards', ''], 'notion:settlement': ['Settlement spec', ''], 'notion:encounters': ['City Encounters', ''] };
  const srcTag = (s) => { const t = SRC[s]; return t ? ` <span class="badge src-tag ${t[1]}" title="${esc(s)}">${esc(t[0])}</span>` : ''; };
  const zoneColor = (id) => (Z.zones[id] && Z.zones[id].color) || '#888';

  // ---------- live bar
  function liveBar() {
    const lv = state.live;
    if (!lv) return '<div class="live-bar off"><span class="why">No live scene is pinned.</span></div>';
    const def = Z.locations[lv.location];
    const c = lv.combat;
    return `<div class="live-bar" style="--zc:${zoneColor(def.zone)}">` +
      `<b class="live-tag">LIVE</b> <span class="live-name">${esc(def.name)}</span> <span class="why">${esc(lv.location)} · ${esc(lv.view)}</span>` +
      `<span class="badge ${c.active ? 'warn' : 'ok'}">${c.active ? 'Combat active' : 'Combat ended'}</span>` +
      `<label class="inline">Pending turn <input type="text" id="live-pending" value="${esc(c.pending)}" size="10" autocomplete="off"></label>` +
      `<button type="button" data-combat="toggle">${c.active ? 'End combat' : 'Combat active'}</button>` +
      `<button type="button" data-resume="1" class="primary">Resume</button>` +
      `<button type="button" data-unpin="1">Unpin</button></div>`;
  }

  // ---------- location picker
  function legendHtml() {
    return '<div class="legend">' + Object.entries(Z.zones).map(([id, z]) =>
      `<span class="legend-item"><i class="swatch${id === 'ritual' ? ' ritual' : ''}" style="--zc:${z.color}"></i>${esc(z.label)}</span>`).join('') + '</div>';
  }

  function pickerHtml() {
    return '<div class="actions picker">' + Object.entries(Z.locations).map(([id, l]) => {
      const planned = l.status === 'planned';
      const cls = ['zone-chip', state.sel === id ? 'on' : '', planned ? 'planned' : '', l.ritual ? 'ritual-site' : ''].filter(Boolean).join(' ');
      const live = state.live && state.live.location === id ? ' <b class="live-tag">LIVE</b>' : '';
      return `<button type="button" class="${cls}" style="--zc:${zoneColor(l.zone)}" data-loc="${esc(id)}" title="${esc(id)}">${l.ritual ? '<span class="down" title="Ritual chamber beneath">⤓</span> ' : ''}${esc(l.name)}${live}</button>`;
    }).join('') + '</div>';
  }

  // ---------- location card
  function npcsHtml(v) {
    if (!v.npcs.length) return '';
    return '<h4>People and what they know</h4><table class="npcs"><tr><th>Who</th><th>What they know</th></tr>' +
      v.npcs.map((n) => `<tr><td>${esc(n.name)}</td><td>${esc(n.knows)}${srcTag(n.src)}</td></tr>`).join('') + '</table>';
  }

  function pointsHtml(c) {
    return c.points.map((p) => (p.to && Z.locations[p.to]
      ? `<button type="button" class="link" data-loc="${esc(p.to)}">${esc(p.label)} →</button>${srcTag(p.src)}`
      : `<span>${esc(p.label)}</span>${srcTag(p.src)}`)).join('<br>');
  }

  function cluesHtml(id, def, v, l) {
    if (!v.clues.length) return '';
    return '<h4>Clues available</h4>' + v.clues.map((cid) => {
      const c = def.clues[cid];
      const st = l.clues[cid] || { found: false, understood: false };
      return `<div class="clue${st.found ? ' found' : ''}"><div class="clue-head"><b>${esc(c.name)}</b>${srcTag(c.src)}</div>` +
        `<p class="why">${esc(c.detail)}</p>` +
        `<label class="inline"><input type="checkbox" data-clue-found="${esc(cid)}"${st.found ? ' checked' : ''}> Found — ${esc(c.found)}</label><br>` +
        `<label class="inline"><input type="checkbox" data-clue-und="${esc(cid)}"${st.understood ? ' checked' : ''}${st.found ? '' : ' disabled'}> ${esc(c.understood)}</label>` +
        `<p class="points"><span class="why">Points to:</span><br>${pointsHtml(c)}</p></div>`;
    }).join('');
  }

  function beatsHtml(id, def, l) {
    if (!def.beats || !def.beats.length) return '';
    const live = state.live && state.live.location === id;
    return `<h4>Beats${live ? ' — live scene' : ''}</h4><p class="why">Every beat starts unresolved. Nothing here has happened until you mark it.</p>` +
      def.beats.map((b) => {
        const done = BW.zoneBeatDone(state, Z, id, b.id);
        return `<label class="beat inline"><input type="checkbox" data-beat="${esc(b.id)}"${done ? ' checked' : ''}> ${esc(b.label)}${b.clue ? ' <span class="why">(finding it marks the clue found only)</span>' : ''}${srcTag(b.src)}</label>`;
      }).join('<br>');
  }

  function trackerHtml(id, def) {
    const t = BW.zoneTracker(Z, state, id);
    const hasBelow = !!def.below;
    return '<div class="tracker">' +
      (hasBelow ? `<label class="chip-check"><input type="checkbox" data-entrance="1"${t.entrance ? ' checked' : ''}> Entrance found</label>` : '') +
      (t.total ? `<span class="chip-n">Clue found <b>${t.found}</b> of ${t.total}</span><span class="chip-n">Connection understood <b>${t.understood}</b> of ${t.total}</span>` : '') +
      '</div>';
  }

  function crossHtml(id) {
    const links = BW.zoneCrossLinks(Z, id);
    if (!links.length) return '';
    return '<p class="cross"><span class="why">Cross-links:</span> ' + links.map((x) =>
      `<button type="button" class="zone-chip" style="--zc:${zoneColor(x.zone)}" data-loc="${esc(x.id)}">${esc(x.name)} →</button>`).join(' ') + '</p>';
  }

  function encounterLinks(id, ctx) {
    const enc = ctx.snap && ctx.snap.encounters;
    if (!enc) return '';
    const cards = enc.cards.filter((c) => c.buildings.some((b) => b.buildingId === id));
    if (!cards.length) return '';
    return '<p class="cross"><span class="why">City Encounters here:</span> ' + cards.map((c) =>
      `<button type="button" class="link" data-enc-card="${esc(c.cardId)}">${esc(c.cardId)} · ${esc(c.name)}</button>`).join(' ') + '</p>';
  }

  function stephenHtml(id, def, l) {
    const lead = def.lead;
    const both = lead.verify.every((v) => l.checks[v.id]);
    const col = (title, items, mk) => `<div class="col"><h4>${esc(title)}</h4>${items.map(mk).join('')}</div>`;
    return `<div class="lead${l.cleared ? ' cleared' : ''}"><h4>${esc(lead.title)}${srcTag(lead.src)}</h4>` +
      `<p class="lead-status ${l.cleared ? 'ok' : 'warn'}">${l.cleared ? 'Cleared — the players checked it.' : esc(lead.status)}</p>` +
      '<div class="cols">' +
      col('Why he looks involved', lead.why, (w) => `<p>${esc(w.text)}${srcTag(w.src)}</p>`) +
      col('How to verify', lead.verify, (v) => `<label class="inline block"><input type="checkbox" data-check="${esc(v.id)}"${l.checks[v.id] ? ' checked' : ''}> ${esc(v.text)}${srcTag(v.src)}</label>` +
        `<button type="button" class="link" data-loc="${esc(v.to)}">Open ${esc(Z.locations[v.to].name)} →</button>`) +
      '</div>' +
      `<p class="why">${esc(lead.caution)}</p>` +
      `<label class="inline"><input type="checkbox" data-cleared="1"${l.cleared ? ' checked' : ''}${both ? '' : ' disabled'}> Mark lead cleared${both ? '' : ' (available once both checks are done)'}</label></div>`;
  }

  function locationHtml(id, ctx) {
    const def = Z.locations[id];
    const l = BW.zoneLoc(state, id);
    const head = `<div class="loc-head"><h3>${esc(def.name)}</h3>` +
      `<span class="why">${esc(def.street)}${def.pin === null || def.pin === 'map' ? '' : ' · ' + esc(id)}</span>` +
      `<span class="badge zone-badge" style="--zc:${zoneColor(def.zone)}">${esc(Z.zones[def.zone].label)}</span>` +
      (def.ritual ? '<span class="badge ritual-badge" title="Ritual chamber beneath the site">⤓ below</span>' : '') +
      (state.live && state.live.location === id ? '<b class="live-tag">LIVE</b>' : `<button type="button" data-pin="${esc(id)}">Pin as live</button>`) + '</div>';
    if (def.status === 'planned') {
      return `<div class="loc" style="--zc:${zoneColor(def.zone)}">${head}<p class="why">Not built yet. It will reuse the West Quay pattern.${def.pin === null ? ' It needs a pin from Codex first; none is assigned, so no ID is shown.' : ''}</p></div>`;
    }
    const v = (def.views || {})[l.view] || { opening: null, npcs: [], clues: [], notes: [] };
    const toggle = '<div class="actions daynight"><span class="why">View</span>' + BW.ZONE_VIEWS.map((x) =>
      `<button type="button" data-view="${x}" class="${l.view === x ? 'on' : ''}">${x === 'day' ? 'Day' : 'Night'}</button>`).join('') +
      '<span class="why">Prep view only. It does not advance the campaign clock or reset the encounter.</span></div>';
    const liveNote = state.live && state.live.location === id && l.view === state.live.view
      ? `<div class="banner warn live-note"><b>Live:</b> ${esc(Z.live.summary)}${srcTag('ian')}</div>` : '';
    return `<div class="loc" style="--zc:${zoneColor(def.zone)}">${head}${toggle}${liveNote}` +
      (v.opening ? `<p class="opening"><span class="why">Opening beat</span><br>${esc(v.opening.text)}${srcTag(v.opening.src)}</p>` : '<p class="why">No opening beat for this view yet.</p>') +
      v.notes.map((n) => `<p class="why">${esc(n.text)}${srcTag(n.src)}</p>`).join('') +
      beatsHtml(id, def, l) + npcsHtml(v) + cluesHtml(id, def, v, l) + (def.lead ? stephenHtml(id, def, l) : '') +
      trackerHtml(id, def) +
      `<label class="what"><span class="why">What happened (this browser only)</span><textarea id="what" rows="3" maxlength="2000" placeholder="One or two lines. The prep above is not changed.">${esc(l.what)}</textarea></label>` +
      encounterLinks(id, ctx) + crossHtml(id) + '</div>';
  }

  // ---------- ritual chamber (DM-only)
  function ringSvg(sites) {
    const g = BW.ringGeometry(Z);
    const sel = state.site;
    const spokes = g.pts.map((p) => `<line x1="${p.x}" y1="${p.y}" x2="${g.square.x}" y2="${g.square.y}" class="spoke"/>`).join('');
    const pins = g.pts.map((p, i) => `<g data-site="${esc(p.id)}" class="site${p.id === sel ? ' sel' : ''}"><circle cx="${p.x}" cy="${p.y}" r="30"/><text x="${p.x}" y="${p.y + 11}" text-anchor="middle">${i + 1}</text></g>`).join('');
    return `<svg class="ring" viewBox="0 0 ${g.w} ${g.h}" role="img" aria-label="Ring and spoke schematic of the six outer sites. DM only.">` +
      `<path d="${g.ringPath}" class="ringpath"/>${spokes}` +
      `<g class="square"><rect x="${g.square.x - 22}" y="${g.square.y - 22}" width="44" height="44"/><text x="${g.square.x}" y="${g.square.y + 60}" text-anchor="middle">Square</text></g>${pins}</svg>`;
  }

  function ritualHtml() {
    const sites = BW.ritualSites(Z);
    const cur = sites.find((s) => s.id === state.site) || sites[0];
    const chips = sites.map((s, i) => `<button type="button" class="zone-chip ritual-site${s.id === cur.id ? ' on' : ''}" style="--zc:${Z.zones.ritual.color}" data-site="${esc(s.id)}">${i + 1} · ${esc(s.name)}${s.hasBelow ? '' : ' <span class="why">(below: not written)</span>'}</button>`).join('');
    const faces = ['surface', 'below'].map((f) => `<button type="button" data-face="${f}" class="${state.face === f ? 'on' : ''}">${f === 'surface' ? 'Surface' : 'Below ⤓'}</button>`).join('');
    let body;
    if (state.face === 'surface') {
      body = `<p>${esc(cur.surface.text)}${srcTag(cur.surface.src)}</p>`;
    } else if (!cur.below) {
      body = '<p class="why">The Below card for this site is not written yet. It will show a different piece of the rite and is not a required step.</p>';
    } else {
      const b = cur.below;
      const l = BW.zoneLoc(state, cur.id);
      body = `<p class="why">${esc(b.position)}. No chamber is a required step.</p>` +
        '<h4>Known</h4><ul>' + b.known.map((k) => `<li>${esc(k.text)}${srcTag(k.src)}</li>`).join('') + '</ul>' +
        `<h4>Way down</h4><p>${esc(b.wayDown.text)}${srcTag(b.wayDown.src)}</p>` +
        `<label class="inline"><input type="checkbox" data-entrance-site="${esc(cur.id)}"${l.entrance ? ' checked' : ''}> Entrance found</label>` +
        `<h4>What this chamber reveals</h4><p>${esc(b.reveals.text)}${srcTag(b.reveals.src)}</p><p class="why">${esc(b.notRequired)}</p>`;
    }
    return `<section class="ritual-card" style="--zc:${Z.zones.ritual.color}"><h3><span class="down">⤓</span> Ritual chambers <span class="badge warn">DM only</span></h3>` +
      `<p class="why">Any order. Each chamber shows a different piece of the rite. ${esc(Z.ring.note)}${srcTag(Z.ring.src)}</p>` +
      `<div class="actions">${chips}</div><div class="ring-row">${ringSvg(sites)}<div class="ring-card"><div class="actions">${faces}</div><h4>${esc(cur.name)}</h4>${body}</div></div></section>`;
  }

  // ---------- panel
  function render(ctx) {
    if (!state) load();
    const id = state.sel;
    return '<div id="inv">' + (saveMsg ? `<div class="banner">${esc(saveMsg)}</div>` : '') + legendHtml() + pickerHtml() + locationHtml(id, ctx) + ritualHtml() +
      '<p class="why">Notes and flags are saved in this browser only. Nothing is written to Notion, and the campaign clock is not touched.</p></div>';
  }

  function apply(next, ctx) { state = next; save(); ctx.redraw(); }

  function after(root, ctx) {
    const inv = root.querySelector('#inv');
    if (!inv) return;
    const id = state.sel;
    inv.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t) {
        const g = e.target.closest('[data-site]');
        if (g) apply(BW.zoneSelectSite(state, g.dataset.site), ctx);
        return;
      }
      const d = t.dataset;
      if (d.loc) {
        let next = BW.zoneSelect(state, d.loc);
        if (Z.locations[d.loc].ritual && Z.ring.sites.includes(d.loc)) next = BW.zoneSelectSite(next, d.loc);
        apply(next, ctx);
      } else if (d.view) apply(BW.zoneSetView(state, id, d.view), ctx);
      else if (d.site) apply(BW.zoneSelectSite(state, d.site), ctx);
      else if (d.face) apply(BW.zoneSetFace(state, d.face), ctx);
      else if (d.pin) apply(BW.zonePinLive(state, d.pin, BW.zoneLoc(state, d.pin).view), ctx);
    });
    inv.addEventListener('change', (e) => {
      const t = e.target;
      const d = t.dataset || {};
      if (d.beat) apply(BW.zoneSetBeat(state, Z, id, d.beat, t.checked), ctx);
      else if (d.clueFound) apply(BW.zoneSetClueFound(state, id, d.clueFound, t.checked), ctx);
      else if (d.clueUnd) apply(BW.zoneSetClueUnderstood(state, id, d.clueUnd, t.checked), ctx);
      else if (d.entrance) apply(BW.zoneSetEntrance(state, id, t.checked), ctx);
      else if (d.entranceSite) apply(BW.zoneSetEntrance(state, d.entranceSite, t.checked), ctx);
      else if (d.check) apply(BW.zoneSetCheck(state, id, d.check, t.checked), ctx);
      else if (d.cleared) apply(BW.zoneSetCleared(state, Z, id, t.checked), ctx);
    });
    // Typing a note must not redraw (it would drop focus), so it saves in place.
    const what = inv.querySelector('#what');
    if (what) what.addEventListener('input', () => { state = BW.zoneSetWhat(state, id, what.value); save(); });
  }

  // The live bar sits above both Encounters views, so it has its own render and handlers.
  function liveRender() { if (!state) load(); return liveBar(); }

  function liveAfter(root, ctx) {
    const bar = root.querySelector('.live-bar');
    if (!bar) return;
    bar.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.resume) { ctx.showInvestigation(); apply(BW.zoneResume(state), ctx); }
      else if (t.dataset.unpin) apply(BW.zoneUnpinLive(state), ctx);
      else if (t.dataset.combat) apply(BW.zoneSetCombat(state, { active: !state.live.combat.active }), ctx);
    });
    const pending = bar.querySelector('#live-pending');
    if (pending) pending.addEventListener('change', () => apply(BW.zoneSetCombat(state, { pending: pending.value.trim().slice(0, 60) }), ctx));
  }

  BW.investigationUI = { render, after, liveRender, liveAfter };
})();
