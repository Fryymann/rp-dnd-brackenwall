# HUD Encounters and Rules panels — Implementation Plan

> **For agentic workers:** Execute task by task. Steps use checkbox (`- [ ]`) syntax. Transcribe code exactly; do not redesign.

**Goal:** Add an Encounters panel (Noti's City Encounters, plus a local d12 roll) and a Rules panel (Unified Spells, Open5e Items, Open5e Bestiary, with full text baked in and a live fallback) to the existing HUD.

**Architecture:** Same pattern as HUD v1. New pure libraries are UMD files under `hud/lib/`, tested with `node:test`. Encounters join the main snapshot and Refresh. Rules get their own git-ignored data file, built by `npm run rules`, which re-fetches a page body only when that page changed. The UI for both panels lives in separate files that register themselves in `BW.extraPanels`, and `app.js` gains a small hook for them. Nothing new writes to Notion.

**Spec:** `docs/2026-11-28-hud-encounters-rules-design.md` (approved by Ian, 2026-11-28).

**Tech stack:** Node 24, vanilla JS, no dependencies. Notion API `2022-06-28`. Database reads are `POST databases/<id>/query`.

---

## Facts (checked 2026-11-28 with the `.env` token)

- **City Encounters:** DB `57efe8ecae8f83a99efe813a39edecd1`, 24 rows, all text in fields.
  - Fields: `Name` (title), `Card ID`, `Location`, `Style`, `Table Time`, `Hook`, `Situation`, `Approaches`, `Possible Outcomes` (rich_text); `Roaming d12` (number); `Prep Status` (select: Draft, Ready); `Building` (relation to the Building Index).
- **Building Index:** fields `Building ID` (title), `Street`, `Venue Name`, `Public Use` (rich_text); `Use Status` (select). Only the linked pages are read.
- **Spells — Unified Library (Pilot):** DB `448fe8ecae8f82cdb21f81d5168a8f54`, 483 rows.
  - Fields: `Name`, `Level` (number), `School`, `Casting Time`, `Range`, `Components`, `Duration`, `Concentration` (checkbox), `Ritual` (checkbox), `Classes (source)` (multi_select), `Edition`, `Source`, `Preferred Source`, `Match Status`, `Homebrew`.
- **Open5e Items:** DB `425fe8ecae8f81219220e0ae2e363de6`, 203 rows.
  - Fields: `Name`, `Category`, `Magic`, `Rarity`, `Attunement`, `Cost (gp)`, `Weight (lb)`, `Damage`, `Damage Type` (formula), `AC`, `Properties`.
- **Open5e Bestiary:** DB `425fe8ecae8f81939e8ffc2c6ac8171a`, 331 rows.
  - Fields: `Name`, `Size`, `Type`, `Alignment`, `AC`, `HP`, `Speed`, `STR`–`CHA`, `CR` (number; 0.125/0.25/0.5 for fractions), `XP`.
- Reading every row takes about 21 calls. Reading every body takes about 1,017 calls, roughly 6–8 minutes.

## Files

```
hud/lib/rows.js            NEW  typed property reader for database rows
hud/lib/encounters.js      NEW  encounter cards, building join, d12, filter
hud/lib/rules.js           NEW  rule entries (stats, facets, search key), filters, body reuse
hud/lib/notion.js          MOD  queryDatabase(); POST database queries pass the write guard
hud/lib/snapshot.js        MOD  loads encounters
hud/sources.js             MOD  encounters + rules database ids
hud/scripts/env.js         NEW  shared ROOT and loadToken (moved out of build-snapshot.js)
hud/scripts/build-snapshot.js  MOD  uses env.js; prints the encounter count
hud/scripts/build-rules.js NEW  npm run rules [-- --rows-only]
hud/package.json           MOD  "rules" script
.gitignore                 MOD  hud/data/rules.js(.tmp)
hud/test/helpers.js        MOD  P property builders, rawRow
hud/test/{rows,encounters,rules}.test.js  NEW
hud/test/{notion,snapshot,sources}.test.js MOD
hud/ui-encounters.js       NEW  Encounters panel UI (key 7)
hud/ui-rules.js            NEW  Rules panel UI (key 8)
hud/app.js, hud/index.html, hud/style.css  MOD
```

All commands run from `hud/` unless they say otherwise. Commit messages start with `clyde:`.

---

### Task 1: Row reader and database queries

**Files:** create `hud/lib/rows.js` and `hud/test/rows.test.js`; modify `hud/lib/notion.js`, `hud/test/notion.test.js` and `hud/test/helpers.js`.

- [ ] **Step 1: Add the fixture builders to `hud/test/helpers.js`.** Insert this before the `module.exports` line:

```js
// Raw Notion database property builders, for row tests.
const P = {
  title: (s) => ({ type: 'title', title: [{ plain_text: s }] }),
  text: (s) => ({ type: 'rich_text', rich_text: s ? [{ plain_text: s }] : [] }),
  num: (n) => ({ type: 'number', number: n }),
  sel: (s) => ({ type: 'select', select: s ? { name: s } : null }),
  multi: (a) => ({ type: 'multi_select', multi_select: a.map((name) => ({ name })) }),
  check: (b) => ({ type: 'checkbox', checkbox: b }),
  rel: (ids) => ({ type: 'relation', relation: ids.map((id) => ({ id })) }),
  formula: (type, v) => ({ type: 'formula', formula: { type, [type]: v } }),
};
function rawRow(id, properties, edited = '2026-11-28T10:00:00.000Z') {
  return { object: 'page', id, last_edited_time: edited, properties };
}
```

  Then change the export line to:

```js
module.exports = { node, h2, h3, p, fakeFetch, fakeResponse, clockPage, P, rawRow };
```

- [ ] **Step 2: Write the failing tests.**

`hud/test/rows.test.js`:

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/rows.js');
const { P, rawRow } = require('./helpers.js');

test('propValue reads each property type', () => {
  assert.equal(R.propValue(P.title('Fireball')), 'Fireball');
  assert.equal(R.propValue(P.text('')), '');
  assert.equal(R.propValue(P.num(3)), 3);
  assert.equal(R.propValue(P.num(null)), null);
  assert.equal(R.propValue(P.sel('Evocation')), 'Evocation');
  assert.equal(R.propValue(P.sel(null)), null);
  assert.deepEqual(R.propValue(P.multi(['Wizard', 'Sorcerer'])), ['Wizard', 'Sorcerer']);
  assert.equal(R.propValue(P.check(true)), true);
  assert.deepEqual(R.propValue(P.rel(['426fe8ec-ae8f-8144-935f-000bda43942d'])), ['426fe8ecae8f8144935f000bda43942d']);
  assert.equal(R.propValue(P.formula('string', 'fire')), 'fire');
  assert.equal(R.propValue(P.formula('number', null)), null);
  assert.equal(R.propValue({ type: 'people', people: [] }), null);
  assert.equal(R.propValue(undefined), null);
});

test('readRow strips dashes and keys fields by property name', () => {
  const r = R.readRow(rawRow('aaaa-bbbb', { Name: P.title('Wolf'), CR: P.num(0.25) }));
  assert.deepEqual(r, { id: 'aaaabbbb', url: 'https://app.notion.com/p/aaaabbbb', lastEdited: '2026-11-28T10:00:00.000Z', f: { Name: 'Wolf', CR: 0.25 } });
});
```

  Append to `hud/test/notion.test.js`:

```js
test('queryDatabase pages through results with POST', async () => {
  const id = 'a'.repeat(32);
  const f = fakeFetch({ [`POST databases/${id}/query`]: [
    { body: { results: [{ id: 'r1' }], has_more: true, next_cursor: 'c2' } },
    { body: { results: [{ id: 'r2' }], has_more: false } },
  ] });
  let steps = 0;
  const rows = await client(f).queryDatabase(id, () => steps++);
  assert.deepEqual(rows.map((r) => r.id), ['r1', 'r2']);
  assert.equal(steps, 2);
  assert.equal(f.calls[1].opts.body, '{"page_size":100,"start_cursor":"c2"}');
});

test('a database query with a malformed id is refused as a write', async () => {
  await assert.rejects(client(fakeFetch({})).request('POST', 'databases/abc/query', {}), /Refusing to write/);
});
```

- [ ] **Step 3: Run the tests and confirm they fail.** Run `npm test`. Expected: FAIL, because `../lib/rows.js` is missing and `queryDatabase` is not a function.

- [ ] **Step 4: Implement `hud/lib/rows.js`.**

```js
// Read Notion database rows into plain values keyed by property name.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./blocks.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (B) {
  'use strict';
  function propValue(p) {
    if (!p) return null;
    switch (p.type) {
      case 'title': case 'rich_text': return (p[p.type] || []).map((r) => r.plain_text).join('');
      case 'number': return p.number === undefined ? null : p.number;
      case 'select': case 'status': return p[p.type] ? p[p.type].name : null;
      case 'multi_select': return (p.multi_select || []).map((o) => o.name);
      case 'checkbox': return !!p.checkbox;
      case 'relation': return (p.relation || []).map((r) => String(r.id).replace(/-/g, ''));
      case 'formula': { const f = p.formula || {}; return f[f.type] === undefined ? null : f[f.type]; }
      case 'last_edited_time': case 'created_time': return p[p.type];
      case 'url': case 'email': case 'phone_number': return p[p.type] || null;
      default: return null;
    }
  }
  function readRow(page) {
    const f = {};
    for (const [k, v] of Object.entries(page.properties || {})) f[k] = propValue(v);
    const id = String(page.id).replace(/-/g, '');
    return { id, url: B.pageUrl(id), lastEdited: page.last_edited_time, f };
  }
  return { propValue, readRow };
});
```

- [ ] **Step 5: Change `hud/lib/notion.js`.** Replace the guard line:

```js
      if (method !== 'GET' && !WRITABLE.includes(path)) {
```

  with:

```js
      const isQuery = method === 'POST' && /^databases\/[0-9a-f]{32}\/query$/.test(path);
      if (method !== 'GET' && !isQuery && !WRITABLE.includes(path)) {
```

  Then add this function after `listChildren`:

```js
    // All rows of a database (raw pages). onStep() is called once per page of results.
    async function queryDatabase(id, onStep) {
      const out = [];
      let cursor = null;
      do {
        const d = await request('POST', `databases/${id}/query`, cursor ? { page_size: 100, start_cursor: cursor } : { page_size: 100 });
        if (onStep) onStep();
        out.push(...d.results);
        cursor = d.has_more ? d.next_cursor : null;
      } while (cursor);
      return out;
    }
```

  and change the client's return line to:

```js
    return { request, listChildren, fetchTree, queryDatabase, getPage: (id) => request('GET', `pages/${id}`) };
```

- [ ] **Step 6: Run the tests.** Run `npm test`. Expected: PASS, 62 tests.
- [ ] **Step 7: Commit.** Run `git add hud/lib/rows.js hud/lib/notion.js hud/test/rows.test.js hud/test/notion.test.js hud/test/helpers.js`, then commit with message `clyde: hud row reader and database queries`.

---

### Task 2: Encounters library, sources and snapshot

**Files:** create `hud/lib/encounters.js` and `hud/test/encounters.test.js`; modify `hud/sources.js`, `hud/lib/snapshot.js`, `hud/test/snapshot.test.js` and `hud/test/sources.test.js`.

- [ ] **Step 1: Write the failing tests.**

`hud/test/encounters.test.js`:

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../lib/encounters.js');
const R = require('../lib/rows.js');
const { P, rawRow } = require('./helpers.js');

const B1 = 'b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1';
const DB = 'd'.repeat(32);
const encRow = (id, cardId, extra = {}) => rawRow(id, Object.assign({
  Name: P.title(`Card ${cardId}`), 'Card ID': P.text(cardId), Location: P.text('Docks'), Style: P.text('Social'),
  'Table Time': P.text('15 min'), 'Roaming d12': P.num(null), 'Prep Status': P.sel('Draft'), Hook: P.text('A shout'),
  Situation: P.text('Secret'), Approaches: P.text('Talk'), 'Possible Outcomes': P.text('Ally'), Building: P.rel([]),
}, extra));
const building = rawRow(B1, { 'Building ID': P.title('N-03-12'), Street: P.text('Quay Row'), 'Venue Name': P.text('The Bent Nail'), 'Use Status': P.sel('Active'), 'Public Use': P.text('Inn') });

function fakeClient(rows) {
  const calls = [];
  return {
    calls,
    queryDatabase: async (id, step) => { calls.push(`query ${id}`); if (step) step(); return rows; },
    getPage: async (id) => { calls.push(`page ${id}`); if (id === B1) return building; throw new Error('Notion 404 object_not_found'); },
  };
}

test('loadEncounters reads cards, joins each building once and sorts by card id', async () => {
  const rows = [encRow('r10', 'A10'), encRow('r2', 'A2', { Building: P.rel([B1]) }), encRow('r3', 'R1', { 'Roaming d12': P.num(1), Building: P.rel([B1]) })];
  const client = fakeClient(rows);
  let steps = 0;
  const enc = await E.loadEncounters(client, { db: DB }, () => steps++);
  assert.deepEqual(enc.cards.map((c) => c.cardId), ['A2', 'A10', 'R1']);
  assert.equal(enc.url, `https://app.notion.com/p/${DB}`);
  assert.deepEqual(client.calls, [`query ${DB}`, `page ${B1}`]);
  assert.equal(steps, 2);
  assert.deepEqual(enc.cards[0].buildings[0], { id: B1, url: `https://app.notion.com/p/${B1}`, buildingId: 'N-03-12', street: 'Quay Row', venue: 'The Bent Nail', use: 'Active', publicUse: 'Inn' });
  assert.equal(enc.cards[2].roll, 1);
  assert.equal(enc.cards[1].roll, null);
  assert.equal(enc.cards[1].situation, 'Secret');
  assert.equal(enc.cards[1].prep, 'Draft');
});

test('a building that cannot be read is marked missing, not fatal', async () => {
  const enc = await E.loadEncounters(fakeClient([encRow('r1', 'A1', { Building: P.rel(['c'.repeat(32)]) })]), { db: DB });
  assert.deepEqual(enc.cards[0].buildings, [{ id: 'c'.repeat(32), missing: true }]);
});

test('rollD12 covers 1 to 12', () => {
  assert.equal(E.rollD12(() => 0), 1);
  assert.equal(E.rollD12(() => 0.9999), 12);
  const n = E.rollD12();
  assert.ok(n >= 1 && n <= 12 && Number.isInteger(n));
});

test('filterEncounters by mode and words; cardForRoll finds the roaming card', () => {
  const a = E.toEncounterCard(R.readRow(encRow('a', 'A1', { Building: P.rel([B1]), Hook: P.text('Lanterns gutter') })), { [B1]: { id: B1, buildingId: 'N-1' } });
  const r = E.toEncounterCard(R.readRow(encRow('r', 'R4', { 'Roaming d12': P.num(4) })), {});
  assert.deepEqual(E.filterEncounters([a, r], 'roaming', '').map((c) => c.cardId), ['R4']);
  assert.deepEqual(E.filterEncounters([a, r], 'building', '').map((c) => c.cardId), ['A1']);
  assert.deepEqual(E.filterEncounters([a, r], 'all', 'LANTERNS').map((c) => c.cardId), ['A1']);
  assert.deepEqual(E.filterEncounters([a, r], 'all', 'n-1').map((c) => c.cardId), ['A1']);
  assert.equal(E.cardForRoll([a, r], 4), r);
  assert.equal(E.cardForRoll([a, r], 5), null);
});
```

  Append to `hud/test/snapshot.test.js`:

```js
test('buildSnapshot loads encounters when configured', async () => {
  const c = client();
  c.queryDatabase = async (id, step) => { step(); return []; };
  const s = await buildSnapshot(c, Object.assign({ encounters: { db: 'e'.repeat(32) } }, sources));
  assert.deepEqual(s.encounters, { url: 'https://app.notion.com/p/' + 'e'.repeat(32), cards: [] });
});

test('buildSnapshot records a failed encounters load', async () => {
  const c = client();
  c.queryDatabase = async () => { throw new Error('Notion 404 object_not_found'); };
  const s = await buildSnapshot(c, Object.assign({ encounters: { db: 'e'.repeat(32) } }, sources));
  assert.equal(s.encounters, null);
  assert.deepEqual(s.errors, [{ key: 'encounters', title: 'City encounters', message: 'Notion 404 object_not_found' }]);
});
```

  Append to `hud/test/sources.test.js`:

```js
test('encounter and rules databases are 32 hex characters', () => {
  assert.match(sources.encounters.db, /^[0-9a-f]{32}$/);
  assert.deepEqual(Object.keys(sources.rules), ['spells', 'items', 'bestiary']);
  for (const r of Object.values(sources.rules)) assert.match(r.db, /^[0-9a-f]{32}$/);
});
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement `hud/lib/encounters.js`.**

```js
// Noti's City Encounters cards, joined to their buildings. Read-only: rolling records nothing.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? Object.assign({}, require('./blocks.js'), require('./rows.js')) : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BW) {
  'use strict';
  const str = (v) => (v === null || v === undefined ? '' : String(v));

  function toBuilding(row) {
    const f = row.f;
    return { id: row.id, url: row.url, buildingId: str(f['Building ID']), street: str(f.Street), venue: str(f['Venue Name']), use: str(f['Use Status']), publicUse: str(f['Public Use']) };
  }

  function toEncounterCard(row, buildings) {
    const f = row.f;
    return {
      id: row.id, url: row.url, cardId: str(f['Card ID']), name: str(f.Name) || '(unnamed)',
      location: str(f.Location), style: str(f.Style), tableTime: str(f['Table Time']),
      roll: typeof f['Roaming d12'] === 'number' ? f['Roaming d12'] : null, prep: str(f['Prep Status']),
      hook: str(f.Hook), situation: str(f.Situation), approaches: str(f.Approaches), outcomes: str(f['Possible Outcomes']),
      buildings: (f.Building || []).map((id) => buildings[id] || { id, missing: true }),
    };
  }

  const byCardId = (a, b) => a.cardId.localeCompare(b.cardId, undefined, { numeric: true });

  async function loadEncounters(client, cfg, step) {
    const rows = (await client.queryDatabase(cfg.db, step)).map(BW.readRow);
    const buildings = {};
    for (const id of [...new Set(rows.flatMap((r) => r.f.Building || []))]) {
      try { buildings[id] = toBuilding(BW.readRow(await client.getPage(id))); } catch (e) { /* shown as missing on the card */ }
      if (step) step();
    }
    return { url: BW.pageUrl(cfg.db), cards: rows.map((r) => toEncounterCard(r, buildings)).sort(byCardId) };
  }

  function rollD12(rand) { return 1 + Math.floor((rand || Math.random)() * 12); }
  const cardForRoll = (cards, n) => cards.find((c) => c.roll === n) || null;

  function searchText(c) {
    return BW.textKey([c.cardId, c.name, c.location, c.style, c.hook, c.situation, c.approaches, c.outcomes]
      .concat(c.buildings.flatMap((b) => [b.buildingId, b.venue, b.street])).filter(Boolean).join(' '));
  }

  function filterEncounters(cards, mode, q) {
    const words = BW.textKey(q || '').split(' ').filter(Boolean);
    return cards.filter((c) => (mode === 'roaming' ? c.roll !== null : mode === 'building' ? c.buildings.length > 0 : true)
      && words.every((w) => searchText(c).includes(w)));
  }

  return { toBuilding, toEncounterCard, loadEncounters, rollD12, cardForRoll, filterEncounters };
});
```

- [ ] **Step 4: Add to `hud/sources.js`.** Insert after the `clockDbUrl` line:

```js
    encounters: { db: '57efe8ecae8f83a99efe813a39edecd1', title: 'Brackenwall — City Encounters' },
    rules: {
      spells: { db: '448fe8ecae8f82cdb21f81d5168a8f54', title: 'Spells — Unified Library (Pilot)' },
      items: { db: '425fe8ecae8f81219220e0ae2e363de6', title: 'Open5e Items' },
      bestiary: { db: '425fe8ecae8f81939e8ffc2c6ac8171a', title: 'Open5e Bestiary' },
    },
```

- [ ] **Step 5: Change `hud/lib/snapshot.js`.**
  - In the factory call, change `Object.assign({}, require('./blocks.js'), require('./clock.js'))` to `Object.assign({}, require('./blocks.js'), require('./clock.js'), require('./encounters.js'))`.
  - Change the snapshot initializer to:

```js
    const snap = { builtAt: (now ? now() : new Date()).toISOString(), pages: {}, clock: null, encounters: null, errors: [] };
```

  - Insert before `return snap;`:

```js
    if (sources.encounters) {
      current = 'City encounters';
      try {
        snap.encounters = await BW.loadEncounters(client, sources.encounters, step);
      } catch (e) {
        snap.errors.push({ key: 'encounters', title: 'City encounters', message: e.message });
      }
    }
```

- [ ] **Step 6: Run the tests.** Run `npm test`. Expected: PASS, 69 tests.
- [ ] **Step 7: Commit.** Stage the six files and commit with message `clyde: hud encounters library and snapshot loading`.

---

### Task 3: Rules library

**Files:** create `hud/lib/rules.js` and `hud/test/rules.test.js`.

- [ ] **Step 1: Write the failing test** at `hud/test/rules.test.js`:

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lib/rules.js');
const R = require('../lib/rows.js');
const { P, rawRow } = require('./helpers.js');

const spell = (id, name, level, extra = {}) => L.toRuleEntry('spells', R.readRow(rawRow(id, Object.assign({
  Name: P.title(name), Level: P.num(level), School: P.sel('Evocation'), 'Casting Time': P.text('1 action'), Range: P.text('150 feet'),
  Components: P.text('V, S, M'), Duration: P.text('Instantaneous'), Concentration: P.check(false), Ritual: P.check(false),
  'Classes (source)': P.multi(['Wizard']), Edition: P.sel('2024'), Source: P.text(''), 'Preferred Source': P.sel('Open5e'),
  'Match Status': P.sel('Unverified'), Homebrew: P.sel(null),
}, extra))));

test('toRuleEntry builds a spell card and drops empty stats', () => {
  const e = spell('s1', 'Fireball', 3);
  assert.equal(e.kind, 'spells');
  assert.equal(e.name, 'Fireball');
  assert.equal(e.tag, 'Level 3 · Evocation');
  assert.equal(e.body, null);
  assert.deepEqual(e.stats, [['Level', '3'], ['School', 'Evocation'], ['Casting time', '1 action'], ['Range', '150 feet'],
    ['Components', 'V, S, M'], ['Duration', 'Instantaneous'], ['Classes', 'Wizard'], ['Edition', '2024'],
    ['Preferred source', 'Open5e'], ['Match status', 'Unverified']]);
  assert.equal(spell('s2', 'Light', 0).tag, 'Cantrip · Evocation');
});

test('toRuleEntry formats bestiary CR and ability modifiers', () => {
  const e = L.toRuleEntry('bestiary', R.readRow(rawRow('m1', { Name: P.title('Wolf'), Size: P.sel('Medium'), Type: P.sel('Beast'),
    Alignment: P.text('Unaligned'), AC: P.num(12), HP: P.num(11), Speed: P.text('40 ft.'), STR: P.num(12), DEX: P.num(15),
    CON: P.num(12), INT: P.num(3), WIS: P.num(12), CHA: P.num(6), CR: P.num(0.25), XP: P.num(50) })));
  assert.equal(e.tag, 'CR 1/4 · Beast');
  const s = Object.fromEntries(e.stats);
  assert.equal(s.CR, '1/4');
  assert.equal(s.DEX, '15 (+2)');
  assert.equal(s.INT, '3 (-4)');
  assert.equal(s.HP, '11');
  assert.deepEqual(e.facets, { cr: 0.25, type: 'Beast' });
});

test('toRuleEntry formats item cost and weight', () => {
  const e = L.toRuleEntry('items', R.readRow(rawRow('i1', { Name: P.title('Longsword'), Category: P.sel('Weapon'), Magic: P.check(false),
    Rarity: P.sel(null), 'Cost (gp)': P.num(15), 'Weight (lb)': P.num(3), Damage: P.text('1d8'), 'Damage Type': P.formula('string', 'slashing'),
    AC: P.text(''), Properties: P.text('Versatile (1d10)'), Attunement: P.check(false) })));
  assert.equal(e.tag, 'Weapon');
  const s = Object.fromEntries(e.stats);
  assert.equal(s.Cost, '15 gp');
  assert.equal(s.Weight, '3 lb');
  assert.equal(s['Damage type'], 'slashing');
  assert.equal(s.Magic, undefined);
  assert.deepEqual(e.facets, { category: 'Weapon', magic: false, rarity: null });
});

test('filterRules applies search and spell filters', () => {
  const spells = [spell('a', 'Fireball', 3), spell('b', 'Fire Bolt', 0, { 'Classes (source)': P.multi(['Sorcerer']) }), spell('c', 'Light', 0)];
  assert.deepEqual(L.filterRules(spells, 'spells', { q: 'fire' }).map((e) => e.name), ['Fireball', 'Fire Bolt']);
  assert.deepEqual(L.filterRules(spells, 'spells', { level: '0' }).map((e) => e.name), ['Fire Bolt', 'Light']);
  assert.deepEqual(L.filterRules(spells, 'spells', { cls: 'Sorcerer' }).map((e) => e.name), ['Fire Bolt']);
  assert.equal(L.filterRules(spells, 'spells', {}).length, 3);
});

test('filterRules handles the bestiary CR ceiling and type, and items by magic', () => {
  const m = (id, name, cr, type) => L.toRuleEntry('bestiary', R.readRow(rawRow(id, { Name: P.title(name), CR: P.num(cr), Type: P.sel(type) })));
  const mons = [m('1', 'Wolf', 0.25, 'Beast'), m('2', 'Ogre', 2, 'Giant'), m('3', 'Unknown', null, 'Beast')];
  assert.deepEqual(L.filterRules(mons, 'bestiary', { crMax: '1' }).map((e) => e.name), ['Wolf']);
  assert.deepEqual(L.filterRules(mons, 'bestiary', { type: 'Beast' }).map((e) => e.name), ['Wolf', 'Unknown']);
  const it = (id, magic) => L.toRuleEntry('items', R.readRow(rawRow(id, { Name: P.title(id), Magic: P.check(magic) })));
  assert.deepEqual(L.filterRules([it('a', true), it('b', false)], 'items', { magic: 'no' }).map((e) => e.name), ['b']);
});

test('filterOptions flattens, dedupes and sorts', () => {
  const spells = [spell('a', 'A', 1, { 'Classes (source)': P.multi(['Wizard', 'Bard']) }), spell('b', 'B', 2, { 'Classes (source)': P.multi(['Bard']) })];
  assert.deepEqual(L.filterOptions(spells, 'classes'), ['Bard', 'Wizard']);
  const m = (id, cr) => L.toRuleEntry('bestiary', R.readRow(rawRow(id, { Name: P.title(id), CR: P.num(cr) })));
  assert.deepEqual(L.filterOptions([m('a', 2), m('b', 0.5), m('c', 10), m('d', null)], 'cr'), [0.5, 2, 10]);
});

test('reuseBodies keeps text only when the page has not changed', () => {
  const a = spell('a', 'A', 1);
  const b = spell('b', 'B', 1);
  const prev = { kinds: { spells: { entries: [
    Object.assign({}, a, { body: [{ type: 'paragraph' }] }),
    Object.assign({}, b, { lastEdited: 'older', body: [{ type: 'paragraph' }] }),
  ] } } };
  assert.equal(L.reuseBodies([a, b], prev), 1);
  assert.deepEqual(a.body, [{ type: 'paragraph' }]);
  assert.equal(b.body, null);
  assert.equal(L.reuseBodies([a], null), 0);
});
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm test`. Expected: FAIL, `Cannot find module '../lib/rules.js'`.

- [ ] **Step 3: Implement `hud/lib/rules.js`.**

```js
// Rules entries for the Rules panel: stat lines, filter facets, search keys and body reuse.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./blocks.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (B) {
  'use strict';
  const has = (v) => v !== null && v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && v.length === 0);
  const yes = (b) => (b === true ? 'Yes' : null);
  const list = (a) => (Array.isArray(a) && a.length ? a.join(', ') : null);
  const unit = (n, u) => (typeof n === 'number' ? `${n} ${u}` : null);
  const FRACTIONS = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };
  const crLabel = (cr) => (cr === null || cr === undefined ? '?' : FRACTIONS[cr] || String(cr));
  function abilityLabel(score) {
    if (typeof score !== 'number') return null;
    const m = Math.floor((score - 10) / 2);
    return `${score} (${m >= 0 ? '+' : ''}${m})`;
  }
  const levelLabel = (l) => (l === 0 ? 'Cantrip' : typeof l === 'number' ? String(l) : null);

  const KINDS = {
    spells: {
      tag: (f) => [f.Level === 0 ? 'Cantrip' : typeof f.Level === 'number' ? `Level ${f.Level}` : '', f.School].filter(Boolean).join(' · '),
      stats: (f) => [['Level', levelLabel(f.Level)], ['School', f.School], ['Casting time', f['Casting Time']], ['Range', f.Range],
        ['Components', f.Components], ['Duration', f.Duration], ['Concentration', yes(f.Concentration)], ['Ritual', yes(f.Ritual)],
        ['Classes', list(f['Classes (source)'])], ['Edition', f.Edition], ['Source', f.Source], ['Preferred source', f['Preferred Source']],
        ['Match status', f['Match Status']], ['Homebrew', f.Homebrew]],
      facets: (f) => ({ level: typeof f.Level === 'number' ? f.Level : null, classes: f['Classes (source)'] || [] }),
    },
    items: {
      tag: (f) => [f.Category, f.Rarity].filter(Boolean).join(' · '),
      stats: (f) => [['Category', f.Category], ['Magic', yes(f.Magic)], ['Rarity', f.Rarity], ['Attunement', yes(f.Attunement)],
        ['Cost', unit(f['Cost (gp)'], 'gp')], ['Weight', unit(f['Weight (lb)'], 'lb')], ['Damage', f.Damage],
        ['Damage type', f['Damage Type']], ['AC', f.AC], ['Properties', f.Properties]],
      facets: (f) => ({ category: f.Category ?? null, magic: f.Magic === true, rarity: f.Rarity ?? null }),
    },
    bestiary: {
      tag: (f) => [`CR ${crLabel(f.CR)}`, f.Type].filter(Boolean).join(' · '),
      stats: (f) => [['Size', f.Size], ['Type', f.Type], ['Alignment', f.Alignment], ['AC', f.AC], ['HP', f.HP], ['Speed', f.Speed],
        ['STR', abilityLabel(f.STR)], ['DEX', abilityLabel(f.DEX)], ['CON', abilityLabel(f.CON)], ['INT', abilityLabel(f.INT)],
        ['WIS', abilityLabel(f.WIS)], ['CHA', abilityLabel(f.CHA)], ['CR', typeof f.CR === 'number' ? crLabel(f.CR) : null], ['XP', f.XP]],
      facets: (f) => ({ cr: typeof f.CR === 'number' ? f.CR : null, type: f.Type ?? null }),
    },
  };

  function toRuleEntry(kind, row) {
    const k = KINDS[kind];
    if (!k) throw new Error(`Unknown rules kind: ${kind}`);
    const f = row.f;
    const name = f.Name || '(unnamed)';
    const tag = k.tag(f);
    const stats = k.stats(f).filter(([, v]) => has(v)).map(([l, v]) => [l, String(v)]);
    return { id: row.id, url: row.url, kind, name, lastEdited: row.lastEdited, tag, stats, facets: k.facets(f),
      key: B.textKey([name, tag].concat(stats.map((s) => s[1])).join(' ')), body: null };
  }

  const isSet = (v) => v !== undefined && v !== null && v !== '';

  function filterRules(entries, kind, st) {
    st = st || {};
    const words = B.textKey(st.q || '').split(' ').filter(Boolean);
    return entries.filter((e) => {
      if (!words.every((w) => e.key.includes(w))) return false;
      const x = e.facets;
      if (kind === 'spells') {
        if (isSet(st.level) && x.level !== Number(st.level)) return false;
        if (isSet(st.cls) && !x.classes.includes(st.cls)) return false;
      }
      if (kind === 'items') {
        if (isSet(st.category) && x.category !== st.category) return false;
        if (isSet(st.rarity) && x.rarity !== st.rarity) return false;
        if (isSet(st.magic) && x.magic !== (st.magic === 'yes')) return false;
      }
      if (kind === 'bestiary') {
        if (isSet(st.type) && x.type !== st.type) return false;
        if (isSet(st.crMax) && !(x.cr !== null && x.cr <= Number(st.crMax))) return false;
      }
      return true;
    });
  }

  function filterOptions(entries, facet) {
    const vals = new Set();
    for (const e of entries) {
      const v = e.facets[facet];
      for (const x of Array.isArray(v) ? v : [v]) if (isSet(x)) vals.add(x);
    }
    return [...vals].sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))));
  }

  // Copy text from a previous build when the page is unchanged. Returns how many were reused.
  function reuseBodies(entries, previous) {
    if (!previous || !previous.kinds) return 0;
    const old = new Map();
    for (const k of Object.values(previous.kinds)) for (const e of k.entries || []) if (e.body) old.set(e.id, e);
    let n = 0;
    for (const e of entries) {
      const o = old.get(e.id);
      if (o && o.lastEdited === e.lastEdited) { e.body = o.body; n++; }
    }
    return n;
  }

  return { toRuleEntry, filterRules, filterOptions, reuseBodies, crLabel, abilityLabel };
});
```

- [ ] **Step 4: Run the tests.** Run `npm test`. Expected: PASS, 76 tests.
- [ ] **Step 5: Commit.** Stage both files and commit with message `clyde: hud rules library`.

---

### Task 4: Build scripts, run against Notion

**Files:** create `hud/scripts/env.js` and `hud/scripts/build-rules.js`; modify `hud/scripts/build-snapshot.js`, `hud/package.json` and `.gitignore`.

- [ ] **Step 1: Create `hud/scripts/env.js`.**

```js
'use strict';
// Shared by the build scripts. Reads NOTION_TOKEN from the environment or the repo's .env.
// Never prints the token.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

function loadToken() {
  if (process.env.NOTION_TOKEN) return process.env.NOTION_TOKEN.trim();
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return '';
  const line = fs.readFileSync(envFile, 'utf8').split(/\r?\n/).find((l) => /^NOTION_TOKEN=/.test(l));
  return line ? line.slice('NOTION_TOKEN='.length).trim().replace(/^["']|["']$/g, '') : '';
}

module.exports = { ROOT, loadToken };
```

- [ ] **Step 2: Change `hud/scripts/build-snapshot.js`.**
  - Delete the `const ROOT = path.resolve(__dirname, '..', '..');` line and the whole `function loadToken() { ... }`.
  - Add `const { ROOT, loadToken } = require('./env.js');` after the `sources` require.
  - After the `Pages: ...` console line, add:

```js
  if (snap.encounters) console.log(`Encounters: ${snap.encounters.cards.length} cards, ${snap.encounters.cards.filter((c) => c.roll !== null).length} on the roaming d12, ${snap.encounters.cards.filter((c) => c.buildings.some((b) => b.missing)).length} with an unreadable building.`);
```

- [ ] **Step 3: Create `hud/scripts/build-rules.js`.**

```js
#!/usr/bin/env node
'use strict';
// Bake rules data into hud/data/rules.js (git-ignored; holds D&D Beyond text, never public).
// Usage: npm run rules            rows + every page body (slow first run, then only changes)
//        npm run rules -- --rows-only   rows only; keeps unchanged text from the last build
const fs = require('fs');
const path = require('path');
const { makeClient } = require('../lib/notion.js');
const { readRow } = require('../lib/rows.js');
const { pageUrl } = require('../lib/blocks.js');
const { toRuleEntry, reuseBodies } = require('../lib/rules.js');
const { sources } = require('../sources.js');
const { loadToken } = require('./env.js');

const OUT = path.join(__dirname, '..', 'data', 'rules.js');
const PREFIX = 'window.BW_RULES = ';

function readPrevious() {
  try {
    const t = fs.readFileSync(OUT, 'utf8');
    return JSON.parse(t.slice(PREFIX.length).replace(/;\s*$/, ''));
  } catch (e) {
    return null;
  }
}

function write(data) {
  fs.writeFileSync(OUT + '.tmp', PREFIX + JSON.stringify(data) + ';\n');
  fs.renameSync(OUT + '.tmp', OUT);
}

async function main() {
  const rowsOnly = process.argv.includes('--rows-only');
  const token = loadToken();
  if (!token) { console.error('No NOTION_TOKEN in the environment or .env'); process.exit(2); }
  const client = makeClient({ token });
  const t0 = Date.now();
  const data = { builtAt: new Date().toISOString(), rowsOnly, kinds: {}, errors: [] };

  for (const [kind, cfg] of Object.entries(sources.rules)) {
    try {
      const entries = (await client.queryDatabase(cfg.db)).map(readRow).map((r) => toRuleEntry(kind, r))
        .sort((a, b) => a.name.localeCompare(b.name));
      data.kinds[kind] = { title: cfg.title, url: pageUrl(cfg.db), entries };
      console.log(`${kind}: ${entries.length} rows`);
    } catch (e) {
      data.errors.push({ kind, message: e.message });
      console.log(`ERROR ${kind}: ${e.message}`);
    }
  }

  const all = Object.values(data.kinds).flatMap((k) => k.entries);
  const reused = reuseBodies(all, readPrevious());
  let fetched = 0;
  if (!rowsOnly) {
    const todo = all.filter((e) => !e.body);
    let i = 0;
    for (const e of todo) {
      i++;
      try {
        e.body = await client.fetchTree(e.id);
        fetched++;
      } catch (err) {
        data.errors.push({ kind: e.kind, message: `${e.name}: ${err.message}` });
      }
      process.stderr.write(`\rtext ${i}/${todo.length} (fetched ${fetched})`.padEnd(50));
      if (fetched && fetched % 100 === 0) write(data); // checkpoint: an interrupted run keeps its progress
    }
    if (todo.length) process.stderr.write('\n');
  }
  write(data);
  const withText = all.filter((e) => e.body).length;
  console.log(`Wrote hud/data/rules.js in ${((Date.now() - t0) / 1000).toFixed(1)}s. Entries ${all.length}, with text ${withText} (fetched ${fetched}, reused ${reused}). Errors: ${data.errors.length}.`);
  for (const e of data.errors.slice(0, 10)) console.log(`  ERROR ${e.kind}: ${e.message}`);
  process.exit(data.errors.length ? 1 : 0);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
```

- [ ] **Step 4: Add the `rules` script to `hud/package.json`,** after `"snapshot"`: `"rules": "node scripts/build-rules.js"`.

- [ ] **Step 5: Append to `.gitignore`** (repo root):

```
hud/data/rules.js
hud/data/rules.js.tmp
```

- [ ] **Step 6: Run the tests.** Run `npm test`. Expected: PASS, 76 tests.

- [ ] **Step 7: Run both builds live.** Do not print the token or `.env`.
  - `npm run snapshot`. Expected: exit 0, `Pages: 6/6`, `Encounters: 24 cards, 12 on the roaming d12, 0 with an unreadable building.`, and no MISSING lines.
  - `npm run rules -- --rows-only`. Expected: spells 483, items 203, bestiary 331, and it finishes in seconds.
  - `npm run rules`. This is the full text fetch and takes about 6–8 minutes; run it in the foreground with the 10-minute (600000 ms) Bash timeout; if it times out, run it again, since checkpoints keep the progress. Expected: `with text 1017`, Errors: 0. Record the elapsed time.
  - `npm run rules` a second time. Expected: `fetched 0, reused 1017`, done in under 15 s.

- [ ] **Step 8: Check git ignores the data.** From the repo root, run `git status --short`. Expected: neither `hud/data/rules.js` nor `snapshot.js` is listed. Then run `grep -c "ntn_" hud/data/rules.js`; it must print 0.

- [ ] **Step 9: Commit.** Stage the scripts, `hud/package.json` and `.gitignore`, and commit with message `clyde: hud rules build script and encounter count in snapshot`.

---

### Task 5: UI — Encounters and Rules panels (Clyde, inline)

**Files:** create `hud/ui-encounters.js` and `hud/ui-rules.js`; modify `hud/app.js`, `hud/index.html` and `hud/style.css`. Code as written by Clyde in session. It follows the design's panel spec, with these hooks:

- **`app.js`:**
  - `PANELS` = base panels plus `BW.extraPanels`.
  - `drawPanel` calls `ext.render(ctx)` and `ext.after(panelEl, ctx)`, where `ctx = { snap, S, token(), online(), redraw }`.
  - In Refresh, a failed encounters load keeps the old encounters, marked stale.
- **`index.html` script order:** data/snapshot.js, data/rules.js, sources, blocks, render, notion, rows, clock, panels, encounters, rules, snapshot, ui-encounters, ui-rules, app.
- **Chrome checks** (served from localhost as before):
  - **Key 7:** 24 cards; the three filters work; Roll d12 opens the matching card and shows the roll.
  - **Key 8:** tab counts are 483/203/331; search, filters and the "100 of N" cap work; opening a card shows stats and text.
  - **Live fallback:** with a rows-only `rules.js`, opening a card fetches its text.
  - No console errors, and the old panels still work.

### Task 6: Docs and handoff (Clyde)

- Update `hud/README.md` with the `npm run rules` usage and the new keys.
- Add a verification section and mark the design doc built.
- Commit and push.
- Draft a Comms note answering Noti's encounter-access check. Post it only with Ian's go-ahead.
