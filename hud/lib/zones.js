// Investigation zones: state for running the investigation by zone, in any order.
// Everything here is local and pure. It never calls Notion and never touches the campaign clock:
// switching Day/Night is a view setting, and marking a clue changes only that clue's flag.
// State is saved by ui-investigation.js in this browser's local storage (see
// docs/2026-11-28-hud-investigation-zones-design.md for where persistent notes could go instead).
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VIEWS = ['day', 'night'];
  const FACES = ['surface', 'below'];
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function defaultState(zones) {
    const live = zones.live ? { location: zones.live.location, view: zones.live.view, combat: clone(zones.live.combat) } : null;
    return { v: 1, live, sel: live ? live.location : Object.keys(zones.locations)[0], site: live ? live.location : zones.ring.sites[0], face: 'surface', locs: {} };
  }

  // One location's saved notes, with defaults filled in. Never mutates the state.
  function loc(state, id) {
    const l = (state.locs && state.locs[id]) || {};
    const isLive = state.live && state.live.location === id;
    return {
      view: VIEWS.includes(l.view) ? l.view : (isLive ? state.live.view : 'day'),
      entrance: !!l.entrance,
      clues: l.clues || {},
      beats: l.beats || {},
      checks: l.checks || {},
      cleared: !!l.cleared,
      what: l.what || '',
    };
  }

  // Apply fn to a copy of one location's record and return a new state.
  function edit(state, id, fn) {
    const next = clone(state);
    next.locs = next.locs || {};
    const cur = loc(state, id);
    next.locs[id] = Object.assign({}, cur, clone({ clues: cur.clues, beats: cur.beats, checks: cur.checks }));
    fn(next.locs[id]);
    return next;
  }

  const clue = (l, cid) => (l.clues[cid] = l.clues[cid] || { found: false, understood: false });

  const select = (state, id) => Object.assign(clone(state), { sel: id });

  // Open the pinned live scene: select its location and show its view. Notes, flags, beats and the
  // combat state are untouched, so resuming never resets an encounter.
  function resume(state) {
    if (!state.live) return state;
    const next = select(state, state.live.location);
    next.locs = next.locs || {};
    next.locs[state.live.location] = Object.assign({}, loc(state, state.live.location), { view: state.live.view });
    return next;
  }

  function setView(state, id, view) {
    if (!VIEWS.includes(view)) throw new Error(`Unknown view: ${view}`);
    return edit(state, id, (l) => { l.view = view; });
  }

  function setClueFound(state, id, cid, value) {
    return edit(state, id, (l) => { const c = clue(l, cid); c.found = !!value; if (!value) c.understood = false; });
  }

  // A connection cannot be understood about a clue the party has not found.
  function setClueUnderstood(state, id, cid, value) {
    if (value && !loc(state, id).clues[cid]?.found) return state;
    return edit(state, id, (l) => { clue(l, cid).understood = !!value; });
  }

  // zones is needed so a beat tied to a clue (the slip) marks that clue found and nothing else.
  function setBeat(state, zones, id, beatId, done) {
    const beat = ((zones.locations[id] || {}).beats || []).find((b) => b.id === beatId);
    if (!beat) throw new Error(`Unknown beat: ${beatId}`);
    if (beat.clue) return setClueFound(state, id, beat.clue, done);
    return edit(state, id, (l) => { l.beats[beatId] = !!done; });
  }

  const beatDone = (state, zones, id, beatId) => {
    const beat = ((zones.locations[id] || {}).beats || []).find((b) => b.id === beatId);
    const l = loc(state, id);
    return beat && beat.clue ? !!(l.clues[beat.clue] && l.clues[beat.clue].found) : !!l.beats[beatId];
  };

  const setEntrance = (state, id, v) => edit(state, id, (l) => { l.entrance = !!v; });
  const setWhat = (state, id, text) => edit(state, id, (l) => { l.what = String(text).slice(0, 2000); });

  // Stephen's lead: two checks, then cleared. Cleared is refused until both are done.
  function setCheck(state, id, checkId, v) {
    return edit(state, id, (l) => { l.checks[checkId] = !!v; if (!v) l.cleared = false; });
  }
  function setCleared(state, zones, id, v) {
    const need = ((zones.locations[id] || {}).lead || { verify: [] }).verify.map((x) => x.id);
    const l = loc(state, id);
    if (v && !need.every((c) => l.checks[c])) return state;
    return edit(state, id, (x) => { x.cleared = !!v; });
  }

  function setCombat(state, patch) {
    if (!state.live) return state;
    const next = clone(state);
    next.live.combat = Object.assign({}, next.live.combat, patch);
    return next;
  }
  const unpinLive = (state) => Object.assign(clone(state), { live: null });
  const pinLive = (state, id, view) => Object.assign(clone(state), { live: { location: id, view: VIEWS.includes(view) ? view : 'night', combat: { active: false, pending: '' } } });

  const selectLocation = select;
  const selectSite = (state, id) => Object.assign(clone(state), { site: id });
  function setFace(state, face) {
    if (!FACES.includes(face)) throw new Error(`Unknown card face: ${face}`);
    return Object.assign(clone(state), { face });
  }

  // The three things Ian tracks, kept apart: way down found, clues found, connections understood.
  function tracker(zones, state, id) {
    const def = zones.locations[id] || {};
    const ids = [...new Set(VIEWS.flatMap((v) => (((def.views || {})[v] || {}).clues || [])))];
    const l = loc(state, id);
    const n = (key) => ids.filter((c) => l.clues[c] && l.clues[c][key]).length;
    return { entrance: l.entrance, found: n('found'), understood: n('understood'), total: ids.length };
  }

  const crossLinks = (zones, id) => (((zones.locations[id] || {}).crossLinks) || [])
    .filter((x) => zones.locations[x]).map((x) => ({ id: x, name: zones.locations[x].name, zone: zones.locations[x].zone }));

  // The six ritual sites in ring order, with whatever each has written so far.
  function ritualSites(zones) {
    return zones.ring.sites.map((id) => {
      const built = zones.locations[id];
      const other = (zones.otherSites || {})[id];
      return { id, name: built ? built.name : other.name, position: built ? built.ritual.position : other.position, hasBelow: !!(built && built.below), surface: built ? built.surface : other && { text: other.surface, src: other.src, vis: 'dm-only' }, below: built ? built.below : null };
    });
  }

  // Ring and spoke geometry for the DM-only overlay, scaled to a viewBox of w by h.
  function ringGeometry(zones) {
    const r = zones.ring;
    const pts = r.sites.map((id) => Object.assign({ id }, r.pins[id]));
    return { w: r.canvas.w, h: r.canvas.h, square: r.square, pts, ringPath: pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ') + ' Z' };
  }

  // Check the data against Codex's coords file. Returns a list of problems, empty when clean.
  function validatePins(zones, coords) {
    const out = [];
    const byId = new Map(coords.buildings.map((b) => [b.id, b]));
    for (const [id, l] of Object.entries(zones.locations)) {
      if (l.pin === 'map' || l.pin === null) continue; // a scene map or a place Codex has not pinned yet
      if (!byId.has(id)) out.push(`${id} (${l.name}) is not a building ID in the coords file`);
      if (!zones.zones[l.zone]) out.push(`${id} uses unknown zone ${l.zone}`);
    }
    for (const id of zones.ring.sites) {
      const b = byId.get(id);
      if (!b) { out.push(`ring site ${id} is not in the coords file`); continue; }
      const p = zones.ring.pins[id];
      if (!p || Math.abs(p.x - b.entrance_px[0]) > 0.01 || Math.abs(p.y - b.entrance_px[1]) > 0.01) out.push(`ring pin ${id} differs from the coords file`);
    }
    const sq = coords.anchors.find((a) => a.id === zones.ring.square.id);
    if (!sq || Math.abs(sq.x - zones.ring.square.x) > 0.01 || Math.abs(sq.y - zones.ring.square.y) > 0.01) out.push('square position differs from the coords file');
    if (coords.canvas.width_px !== zones.ring.canvas.w || coords.canvas.height_px !== zones.ring.canvas.h) out.push('ring canvas size differs from the coords file');
    return out;
  }

  // Load saved state, ignoring anything that does not fit the current data.
  function parseState(text, zones) {
    const base = defaultState(zones);
    let s;
    try { s = JSON.parse(text); } catch (e) { return base; }
    if (!s || s.v !== 1 || typeof s !== 'object') return base;
    const out = clone(base);
    if (s.live === null) out.live = null;
    else if (s.live && zones.locations[s.live.location]) out.live = { location: s.live.location, view: VIEWS.includes(s.live.view) ? s.live.view : 'night', combat: { active: !!(s.live.combat && s.live.combat.active), pending: String((s.live.combat && s.live.combat.pending) || '').slice(0, 60) } };
    if (zones.locations[s.sel]) out.sel = s.sel;
    if (zones.ring.sites.includes(s.site)) out.site = s.site;
    if (FACES.includes(s.face)) out.face = s.face;
    for (const [id, l] of Object.entries(s.locs || {})) if (zones.locations[id] && l && typeof l === 'object') out.locs[id] = l;
    return out;
  }

  return {
    ZONE_VIEWS: VIEWS, zoneDefaultState: defaultState, zoneLoc: loc, zoneResume: resume, zoneSetView: setView, zoneSelect: selectLocation,
    zoneSetClueFound: setClueFound, zoneSetClueUnderstood: setClueUnderstood, zoneSetBeat: setBeat, zoneBeatDone: beatDone,
    zoneSetEntrance: setEntrance, zoneSetWhat: setWhat, zoneSetCheck: setCheck, zoneSetCleared: setCleared,
    zoneSetCombat: setCombat, zoneUnpinLive: unpinLive, zonePinLive: pinLive, zoneSelectSite: selectSite, zoneSetFace: setFace,
    zoneTracker: tracker, zoneCrossLinks: crossLinks, ritualSites, ringGeometry, validatePins, parseZoneState: parseState,
  };
});
