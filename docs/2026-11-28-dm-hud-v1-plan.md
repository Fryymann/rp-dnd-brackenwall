# Brackenwall DM HUD v1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single offline HTML page in `hud/` that Ian opens by double-click on Callisto. It shows Brackenwall's current state from Notion, refreshes from Notion on one click, and saves the campaign clock back to Notion.

**Architecture:** Plain browser scripts, with no build step and no ES modules, because Chrome blocks module scripts on `file://`. Each `hud/lib/*.js` file uses a small UMD wrapper, so the same code runs under Node (tests and the snapshot script) and in the browser (as `window.BW`). A Node script bakes Notion data into `hud/data/snapshot.js`, which is git-ignored. The page renders panels as slices of Notion pages, cut by heading. Refresh repeats the same fetch from the browser. The only write is to one clock row, and a guard in the HTTP client enforces that.

**Tech Stack:** Node 24 (built-in `fetch` and `node:test`, no npm dependencies), vanilla JS, HTML and CSS, Notion REST API `2022-06-28`.

**Spec:** `docs/2026-11-22-dm-hud-design.md` (approved rev 2).

---

## Facts this plan relies on (checked 2026-11-28 with the `.env` token)

- The token is a bot named "brackenwall". It reads all six source pages and the clock row. A no-op `PATCH` to the clock row succeeded, so it can update.
- **Source pages:**

  | Key | ID | Page |
  | --- | --- | --- |
  | `runSheet` | `b1efe8ecae8f82b3a9ef01ffdbe9c484` | Run Sheet — The Town Beneath the Festival |
  | `npc` | `4adfe8ecae8f83dea8b981bb912bc074` | Brackenwall — NPC Cards |
  | `mystery` | `577fe8ecae8f8252bf1601ea94fe2330` | Mystery Spine — The Hermit & the Mayor |
  | `story` | `40dfe8ecae8f8243b0d08177dfc40b82` | Brackenwall — The Story So Far |
  | `campaign` | `3b5fe8ecae8f824082e881582e5ae422` | Campaign — Brackenwall |
  | `settlement` | `ac2fe8ecae8f835d94ff011e1aa493a7` | Brackenwall — Settlement Data & Map Specification |

- **Clock row:** `426fe8ecae8f81b8a5b1c33e9dcae8eb`, in the database `426fe8ecae8f81bca242f6cb9d6a9a29`.
  - Properties: `Name` (title), `In-world day` (rich_text), `Time of day` (select), `Festival days remaining` (number), `Last change` (rich_text), `Last edited` (last_edited_time).
- Notion's `last_edited_time` only changes once per minute. Conflict checks therefore compare the values as well as the time.
- **Headings the panels slice on** all exist today. Examples: "CURRENT PLAYED STATE — resume at the warehouse", "What happened — Agnes, the stakeout, and the warehouse", "Evidence and knowledge boundary", "Resume checklist — unresolved, not scripted outcomes", "Warehouse and workshop — DM prep, not yet played", "Geography continuity — confirmed while expanding the setting", "Overview", "Ian’s premise — fixed behind the screen", "5 — Existing locations and continuity constraints", "Approved outer sites and Festival Square · November 28, 2026".
- The NPC Cards have one `heading_2` per person, plus three non-person sections: "Cast at a glance", "Shared social numbers & roll guidance" and "Use with Claude". The "Steven — Urban Bandit Leader" card is the known name conflict.
- The Run Sheet holds the countdown sentence: "The festival was six days away on the morning before this stakeout."
- **D&D Beyond exports** are `{exportedAt, source, characterId, character}`. `character` (or `character.data`) has `name`, `race.fullName`, `classes[].definition.name`, `classes[].level` and `baseHitPoints`. `readonlyUrl` is empty and `isAssignedToPlayer` is unreliable, so neither is used.
- Chrome on `file://` cannot `fetch()` local JSON files. That is why the config is `hud/sources.js`, not `sources.json` as the design said. The deviation is recorded in Task 14.

## File structure

```
hud/
  package.json            npm scripts only (test, snapshot); no dependencies
  index.html              page shell, dialogs, script tags in load order
  style.css               dark game-menu styling
  app.js                  browser UI: panels, search, refresh, token, clock dialog
  sources.js              config: source pages, panel slices, known conflicts
  lib/blocks.js           normalize Notion blocks; slice/split by heading; text utils
  lib/render.js           safe HTML renderer for normalized blocks
  lib/notion.js           Notion HTTP client: retries, pagination, tree fetch, write guard
  lib/clock.js            campaign clock: parse, plan advance, payload, guarded save
  lib/panels.js           resolve panel config against a snapshot; people/place cards; search
  lib/snapshot.js         build a snapshot object from a client + sources
  lib/party.js            Node only: summarize D&D Beyond exports
  scripts/build-snapshot.js  Node CLI: writes data/snapshot.js and prints a slice report
  test/helpers.js         block builders, fake fetch, clock page fixture
  test/*.test.js          one test file per lib module, plus sources
```

Browser load order: `data/snapshot.js`, `sources.js`, `lib/blocks.js`, `lib/render.js`, `lib/notion.js`, `lib/clock.js`, `lib/panels.js`, `lib/snapshot.js`, `app.js`.

All commands below run from `hud/` unless they say otherwise.

---

### Task 1: Scaffold `hud/` and the test runner

**Files:**
- Create: `hud/package.json`
- Create: `hud/test/helpers.js`

- [ ] **Step 1: Create `hud/package.json`**

```json
{
  "name": "brackenwall-hud",
  "private": true,
  "description": "Brackenwall DM HUD. No dependencies.",
  "scripts": {
    "test": "node --test \"test/*.test.js\"",
    "snapshot": "node scripts/build-snapshot.js"
  }
}
```

- [ ] **Step 2: Create `hud/test/helpers.js`**

```js
'use strict';
// Shared test fixtures. Normalized block nodes look like lib/blocks.js output.
let n = 0;
function node(type, text = '', children = [], extra = {}) {
  const rich = text ? [{ text, b: false, i: false, s: false, u: false, c: false, href: null }] : [];
  return Object.assign({ id: `b${++n}`, type, rich, children }, extra);
}
const h2 = (t, kids = []) => node('heading_2', t, kids);
const h3 = (t, kids = []) => node('heading_3', t, kids);
const p = (t) => node('paragraph', t);

function fakeResponse({ status = 200, body = {}, headers = {} } = {}) {
  return {
    ok: status < 400,
    status,
    headers: { get: (k) => (k.toLowerCase() in headers ? headers[k.toLowerCase()] : null) },
    json: async () => body,
  };
}

// routes: { 'GET pages/p1': response | [response, response, ...] }
function fakeFetch(routes) {
  const calls = [];
  async function f(url, opts) {
    const key = `${opts.method} ${url.replace('https://api.notion.com/v1/', '')}`;
    calls.push({ key, opts });
    let r = routes[key];
    if (r === undefined) throw new Error(`unexpected request ${key}`);
    if (Array.isArray(r)) r = r.length > 1 ? r.shift() : r[0];
    return fakeResponse(r);
  }
  f.calls = calls;
  return f;
}

function clockPage({ day = 'Night of the stakeout', time = 'Night', festival = 6, change = 'Seeded', edited = '2026-11-28T20:29:00.000Z' } = {}) {
  return {
    id: '426fe8ec-ae8f-81b8-a5b1-c33e9dcae8eb',
    last_edited_time: edited,
    properties: {
      Name: { type: 'title', title: [{ plain_text: 'Brackenwall' }] },
      'In-world day': { type: 'rich_text', rich_text: day ? [{ plain_text: day }] : [] },
      'Time of day': { type: 'select', select: time ? { name: time } : null },
      'Festival days remaining': { type: 'number', number: festival },
      'Last change': { type: 'rich_text', rich_text: change ? [{ plain_text: change }] : [] },
    },
  };
}

module.exports = { node, h2, h3, p, fakeFetch, fakeResponse, clockPage };
```

- [ ] **Step 3: Check that the runner starts**

Run: `cd hud && npm test`
Expected: exits without a crash and reports 0 tests. If Node complains that no files match the glob, that is also fine at this step.

- [ ] **Step 4: Commit**

```bash
git add hud/package.json hud/test/helpers.js
git commit -m "clyde: scaffold hud package and test helpers"
```

---

### Task 2: `lib/blocks.js` — normalize and slice by heading

**Files:**
- Create: `hud/lib/blocks.js`
- Test: `hud/test/blocks.test.js`

- [ ] **Step 1: Write the failing test** at `hud/test/blocks.test.js`

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../lib/blocks.js');
const { node, h2, h3, p } = require('./helpers.js');

test('normalizeBlock keeps text, annotations and links', () => {
  const n = B.normalizeBlock({ id: 'x', type: 'paragraph', has_children: false,
    paragraph: { rich_text: [{ plain_text: 'Voss', annotations: { bold: true }, href: 'https://example.com' }] } });
  assert.equal(n.type, 'paragraph');
  assert.deepEqual(n.rich, [{ text: 'Voss', b: true, i: false, s: false, u: false, c: false, href: 'https://example.com' }]);
  assert.deepEqual(n.children, []);
});

test('normalizeBlock reads table rows, to-dos and sub-page titles', () => {
  const row = B.normalizeBlock({ id: 'r', type: 'table_row', table_row: { cells: [[{ plain_text: 'a' }], [{ plain_text: 'b' }]] } });
  assert.deepEqual(row.cells.map((c) => c[0].text), ['a', 'b']);
  assert.equal(B.normalizeBlock({ id: 't', type: 'to_do', to_do: { rich_text: [], checked: true } }).checked, true);
  assert.equal(B.normalizeBlock({ id: 'c', type: 'child_page', child_page: { title: 'Story' } }).title, 'Story');
});

const page = [
  h2('CURRENT PLAYED STATE — resume'), p('intro'),
  h3('What happened — Agnes'), p('one'),
  h3('Ian’s premise'), p('two'),
  h2('ORIGINAL PREP'), p('old'),
];

test('sliceSection returns blocks up to the next heading of the same or higher level', () => {
  const s = B.sliceSection(page, 'current played state');
  assert.equal(s.title, 'CURRENT PLAYED STATE — resume');
  assert.deepEqual(s.blocks.map(B.plainText), ['intro', 'What happened — Agnes', 'one', 'Ian’s premise', 'two']);
});

test('sliceSection stops a sub-heading at its sibling', () => {
  assert.deepEqual(B.sliceSection(page, 'What happened').blocks.map(B.plainText), ['one']);
});

test('sliceSection treats straight and curly apostrophes alike', () => {
  assert.deepEqual(B.sliceSection(page, "Ian's premise").blocks.map(B.plainText), ['two']);
});

test('sliceSection returns null when the heading is missing', () => {
  assert.equal(B.sliceSection(page, 'Nope'), null);
});

test('sliceSection includes a toggle heading’s own children first', () => {
  const s = B.sliceSection([h2('Cast', [p('inside')]), p('after')], 'Cast');
  assert.deepEqual(s.blocks.map(B.plainText), ['inside', 'after']);
});

test('splitSections makes one section per heading at the level', () => {
  const s = B.splitSections([p('lead'), h2('Aldren Voss'), p('mayor'), h3('Stats'), p('ac'), h2('Osric Fen'), p('hermit')], 2);
  assert.deepEqual(s.map((x) => x.title), ['Aldren Voss', 'Osric Fen']);
  assert.deepEqual(s[0].blocks.map(B.plainText), ['mayor', 'Stats', 'ac']);
});

test('plainText walks children and table cells', () => {
  const t = node('table', '', [node('table_row', '', [], { cells: [[{ text: 'x' }], [{ text: 'y' }]] })]);
  assert.equal(B.plainText(t), 'x y');
});

test('pageUrl strips dashes', () => {
  assert.equal(B.pageUrl('426fe8ec-ae8f-81b8-a5b1-c33e9dcae8eb'), 'https://app.notion.com/p/426fe8ecae8f81b8a5b1c33e9dcae8eb');
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test`
Expected: FAIL with `Cannot find module '../lib/blocks.js'`.

- [ ] **Step 3: Implement `hud/lib/blocks.js`**

```js
// Normalize Notion blocks and cut pages into sections by heading.
// Works in Node (module.exports) and in the browser (window.BW).
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const HEADINGS = { heading_1: 1, heading_2: 2, heading_3: 3, heading_4: 4 };

  function normRich(list) {
    return (list || []).map((r) => {
      const a = r.annotations || {};
      return { text: r.plain_text || '', b: !!a.bold, i: !!a.italic, s: !!a.strikethrough, u: !!a.underline, c: !!a.code, href: r.href || null };
    });
  }

  function normalizeBlock(raw) {
    const t = raw.type;
    const v = raw[t] || {};
    const n = { id: raw.id, type: t, rich: normRich(v.rich_text), children: [] };
    if (t === 'to_do') n.checked = !!v.checked;
    if (t === 'callout') n.icon = v.icon && v.icon.type === 'emoji' ? v.icon.emoji : '';
    if (t === 'child_page' || t === 'child_database') n.title = v.title || '';
    if (t === 'table') n.header = !!v.has_column_header;
    if (t === 'table_row') n.cells = (v.cells || []).map(normRich);
    return n;
  }

  const richText = (rich) => (rich || []).map((r) => r.text).join('');

  function plainText(n) {
    const parts = [richText(n.rich), n.title || ''];
    if (n.cells) parts.push(n.cells.map(richText).join(' '));
    for (const c of n.children || []) parts.push(plainText(c));
    return parts.filter(Boolean).join(' ');
  }

  const headingLevel = (n) => HEADINGS[n.type] || 0;
  const headingText = (n) => richText(n.rich);

  function textKey(s) {
    return String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
  }

  // Blocks under the first heading whose text starts with `heading`, up to the next heading
  // of the same or higher level. A toggle heading's own children come first. null if absent.
  function sliceSection(blocks, heading) {
    const want = textKey(heading);
    const start = blocks.findIndex((b) => headingLevel(b) && textKey(headingText(b)).startsWith(want));
    if (start < 0) return null;
    const lvl = headingLevel(blocks[start]);
    let end = start + 1;
    while (end < blocks.length && !(headingLevel(blocks[end]) && headingLevel(blocks[end]) <= lvl)) end++;
    return { title: headingText(blocks[start]), blocks: (blocks[start].children || []).concat(blocks.slice(start + 1, end)) };
  }

  // One section per heading at `level`. Content before the first such heading, or under a
  // higher-level heading, is dropped.
  function splitSections(blocks, level) {
    const out = [];
    let cur = null;
    for (const b of blocks) {
      const l = headingLevel(b);
      if (l && l <= level) {
        cur = l === level ? { title: headingText(b), blocks: (b.children || []).slice() } : null;
        if (cur) out.push(cur);
        continue;
      }
      if (cur) cur.blocks.push(b);
    }
    return out;
  }

  const pageUrl = (id) => 'https://app.notion.com/p/' + String(id).replace(/-/g, '');

  return { normalizeBlock, plainText, headingLevel, headingText, textKey, sliceSection, splitSections, pageUrl };
});
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 10 tests.

- [ ] **Step 5: Commit**

```bash
git add hud/lib/blocks.js hud/test/blocks.test.js
git commit -m "clyde: hud block normalizer and heading slicer"
```

---

### Task 3: `lib/render.js` — safe HTML renderer

**Files:**
- Create: `hud/lib/render.js`
- Test: `hud/test/render.test.js`

- [ ] **Step 1: Write the failing test** at `hud/test/render.test.js`

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/render.js');
const { node, h2, p } = require('./helpers.js');

test('escapes text', () => {
  assert.equal(R.renderBlocks([p('<script>alert(1)</script> & "x"')]),
    '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;</p>');
});

test('keeps http links and drops other schemes', () => {
  assert.equal(R.renderRich([{ text: 'map', href: 'https://app.notion.com/p/abc' }]),
    '<a href="https://app.notion.com/p/abc" target="_blank" rel="noopener">map</a>');
  assert.equal(R.renderRich([{ text: 'bad', href: 'javascript:alert(1)' }]), 'bad');
});

test('applies bold and italic', () => {
  assert.equal(R.renderRich([{ text: 'Voss', b: true, i: true }]), '<em><strong>Voss</strong></em>');
});

test('groups consecutive list items into one list', () => {
  assert.equal(R.renderBlocks([node('bulleted_list_item', 'a'), node('bulleted_list_item', 'b'), node('numbered_list_item', 'c')]),
    '<ul><li>a</li><li>b</li></ul><ol><li>c</li></ol>');
});

test('renders a table with a header row', () => {
  const t = node('table', '', [
    node('table_row', '', [], { cells: [[{ text: 'Name' }]] }),
    node('table_row', '', [], { cells: [[{ text: 'Voss' }]] }),
  ], { header: true });
  assert.equal(R.renderBlocks([t]), '<table><tr><th>Name</th></tr><tr><td>Voss</td></tr></table>');
});

test('toggle becomes details', () => {
  assert.equal(R.renderBlocks([node('toggle', 'More', [p('x')])]), '<details><summary>More</summary><p>x</p></details>');
});

test('headings shift down two levels inside panels', () => {
  assert.equal(R.renderBlocks([h2('Stats')]), '<h4>Stats</h4>');
});

test('unknown block types show a visible placeholder', () => {
  assert.match(R.renderBlocks([node('synced_block', '')]), /Not shown: synced_block/);
});

test('empty paragraphs render nothing', () => {
  assert.equal(R.renderBlocks([node('paragraph', '')]), '');
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test`
Expected: FAIL with `Cannot find module '../lib/render.js'`.

- [ ] **Step 3: Implement `hud/lib/render.js`**

```js
// Render normalized blocks to an HTML string. Text is always escaped; Notion HTML is never used.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
  const safeHref = (h) => (/^https?:\/\//i.test(h || '') ? h : null);

  function renderRich(rich) {
    return (rich || []).map((r) => {
      let h = escapeHtml(r.text).replace(/\n/g, '<br>');
      if (r.c) h = `<code>${h}</code>`;
      if (r.b) h = `<strong>${h}</strong>`;
      if (r.i) h = `<em>${h}</em>`;
      if (r.s) h = `<s>${h}</s>`;
      if (r.u) h = `<u>${h}</u>`;
      const href = safeHref(r.href);
      if (href) h = `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${h}</a>`;
      return h;
    }).join('');
  }

  function renderTable(b) {
    const rows = (b.children || []).filter((r) => r.type === 'table_row');
    return '<table>' + rows.map((r, i) => {
      const tag = b.header && i === 0 ? 'th' : 'td';
      return '<tr>' + (r.cells || []).map((c) => `<${tag}>${renderRich(c)}</${tag}>`).join('') + '</tr>';
    }).join('') + '</table>';
  }

  function renderOne(b) {
    const kids = renderBlocks(b.children || []);
    const text = renderRich(b.rich);
    switch (b.type) {
      case 'paragraph': return text || kids ? `<p>${text}</p>${kids}` : '';
      case 'heading_1': case 'heading_2': case 'heading_3': case 'heading_4': {
        const n = Math.min(6, Number(b.type.slice(-1)) + 2);
        return `<h${n}>${text}</h${n}>${kids}`;
      }
      case 'to_do': return `<p class="todo">${b.checked ? '☑' : '☐'} ${text}</p>${kids}`;
      case 'toggle': return `<details><summary>${text}</summary>${kids}</details>`;
      case 'callout': return `<aside class="callout">${b.icon ? escapeHtml(b.icon) + ' ' : ''}${text}${kids}</aside>`;
      case 'quote': return `<blockquote>${text}${kids}</blockquote>`;
      case 'divider': return '<hr>';
      case 'code': return `<pre><code>${escapeHtml((b.rich || []).map((r) => r.text).join(''))}</code></pre>`;
      case 'table': return renderTable(b);
      case 'child_page': case 'child_database': return `<p class="subpage">↳ ${escapeHtml(b.title || '')}</p>`;
      default: return `<p class="unsupported">[Not shown: ${escapeHtml(b.type)} block — open the Notion page]</p>`;
    }
  }

  function renderBlocks(blocks) {
    let html = '';
    let i = 0;
    while (i < blocks.length) {
      const b = blocks[i];
      if (b.type === 'bulleted_list_item' || b.type === 'numbered_list_item') {
        const tag = b.type === 'bulleted_list_item' ? 'ul' : 'ol';
        let items = '';
        while (i < blocks.length && blocks[i].type === b.type) {
          items += `<li>${renderRich(blocks[i].rich)}${renderBlocks(blocks[i].children || [])}</li>`;
          i++;
        }
        html += `<${tag}>${items}</${tag}>`;
        continue;
      }
      html += renderOne(b);
      i++;
    }
    return html;
  }

  return { escapeHtml, renderRich, renderBlocks };
});
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 19 tests.

- [ ] **Step 5: Commit**

```bash
git add hud/lib/render.js hud/test/render.test.js
git commit -m "clyde: hud safe block renderer"
```

---

### Task 4: `lib/notion.js` — HTTP client with write guard

**Files:**
- Create: `hud/lib/notion.js`
- Test: `hud/test/notion.test.js`

- [ ] **Step 1: Write the failing test** at `hud/test/notion.test.js`

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../lib/notion.js');
const { fakeFetch } = require('./helpers.js');

const noSleep = async () => {};
const blk = (id, type, has_children = false) => ({ id, type, has_children, [type]: { rich_text: [{ plain_text: id }], title: id } });
const client = (f, sleep = noSleep) => N.makeClient({ token: 't', fetchImpl: f, sleep });

test('requires a token', () => {
  assert.throws(() => N.makeClient({ token: '' }), /token/);
});

test('sends auth and version headers', async () => {
  const f = fakeFetch({ 'GET pages/p1': { body: { id: 'p1' } } });
  await client(f).getPage('p1');
  const h = f.calls[0].opts.headers;
  assert.equal(h.Authorization, 'Bearer t');
  assert.equal(h['Notion-Version'], '2022-06-28');
});

test('listChildren follows pagination', async () => {
  const f = fakeFetch({
    'GET blocks/p1/children?page_size=100': { body: { results: [blk('a', 'paragraph')], has_more: true, next_cursor: 'c2' } },
    'GET blocks/p1/children?page_size=100&start_cursor=c2': { body: { results: [blk('b', 'paragraph')], has_more: false } },
  });
  assert.deepEqual((await client(f).listChildren('p1')).map((b) => b.id), ['a', 'b']);
});

test('fetchTree nests children but does not descend into sub-pages', async () => {
  const f = fakeFetch({
    'GET blocks/p1/children?page_size=100': { body: { results: [blk('t', 'toggle', true), blk('sub', 'child_page', true)], has_more: false } },
    'GET blocks/t/children?page_size=100': { body: { results: [blk('in', 'paragraph')], has_more: false } },
  });
  let ticks = 0;
  const tree = await client(f).fetchTree('p1', () => ticks++);
  assert.equal(tree[0].children[0].id, 'in');
  assert.deepEqual(tree[1].children, []);
  assert.equal(tree[1].title, 'sub');
  assert.equal(ticks, 2);
});

test('retries a 429 after Retry-After seconds', async () => {
  const waits = [];
  const f = fakeFetch({ 'GET pages/p1': [{ status: 429, headers: { 'retry-after': '2' } }, { body: { id: 'p1' } }] });
  const page = await client(f, async (ms) => waits.push(ms)).getPage('p1');
  assert.equal(page.id, 'p1');
  assert.deepEqual(waits, [2000]);
});

test('throws with status and code on an API error', async () => {
  const f = fakeFetch({ 'GET pages/p1': { status: 404, body: { code: 'object_not_found', message: 'Could not find page' } } });
  await assert.rejects(client(f).getPage('p1'), (e) => e.status === 404 && e.code === 'object_not_found');
});

test('refuses writes to anything but the clock row, without sending', async () => {
  const f = fakeFetch({});
  await assert.rejects(client(f).request('PATCH', 'pages/other', {}), /Refusing to write/);
  await assert.rejects(client(f).request('POST', 'pages', {}), /Refusing to write/);
  assert.equal(f.calls.length, 0);
});

test('allows a write to the clock row', async () => {
  const f = fakeFetch({ [`PATCH pages/${N.CLOCK_ROW_ID}`]: { body: { object: 'page' } } });
  await client(f).request('PATCH', `pages/${N.CLOCK_ROW_ID}`, { properties: {} });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].opts.body, '{"properties":{}}');
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test`
Expected: FAIL with `Cannot find module '../lib/notion.js'`.

- [ ] **Step 3: Implement `hud/lib/notion.js`**

```js
// Minimal Notion API client. Sequential requests, 429/5xx retry, pagination, block trees.
// The HUD may write to exactly one row: the campaign clock. Any other write is refused here.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./blocks.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (B) {
  'use strict';
  const API = 'https://api.notion.com/v1/';
  const VERSION = '2022-06-28';
  const CLOCK_ROW_ID = '426fe8ecae8f81b8a5b1c33e9dcae8eb';
  const WRITABLE = ['pages/' + CLOCK_ROW_ID];

  function makeClient({ token, fetchImpl, sleep, maxRetries = 4 } = {}) {
    if (!token) throw new Error('Notion token missing');
    const f = fetchImpl || ((...a) => fetch(...a));
    const wait = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));

    async function request(method, path, body) {
      if (method !== 'GET' && !WRITABLE.includes(path)) {
        throw new Error(`Refusing to write ${method} ${path}: the HUD only writes the campaign clock row`);
      }
      for (let attempt = 0; ; attempt++) {
        const res = await f(API + path, {
          method,
          headers: { Authorization: `Bearer ${token}`, 'Notion-Version': VERSION, 'Content-Type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
          const ra = Number(res.headers.get('retry-after'));
          await wait(ra > 0 ? ra * 1000 : 500 * 2 ** attempt);
          continue;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const e = new Error(`Notion ${res.status} ${data.code || ''}: ${data.message || ''}`.trim());
          e.status = res.status;
          e.code = data.code;
          throw e;
        }
        return data;
      }
    }

    async function listChildren(id) {
      const out = [];
      let cursor = null;
      do {
        const d = await request('GET', `blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
        out.push(...d.results);
        cursor = d.has_more ? d.next_cursor : null;
      } while (cursor);
      return out;
    }

    // Normalized block tree. onStep() is called once per block list fetched (for progress).
    async function fetchTree(id, onStep) {
      const raw = await listChildren(id);
      if (onStep) onStep();
      const nodes = [];
      for (const r of raw) {
        const n = B.normalizeBlock(r);
        if (r.has_children && r.type !== 'child_page' && r.type !== 'child_database') n.children = await fetchTree(r.id, onStep);
        nodes.push(n);
      }
      return nodes;
    }

    return { request, listChildren, fetchTree, getPage: (id) => request('GET', `pages/${id}`) };
  }

  return { makeClient, CLOCK_ROW_ID };
});
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 27 tests.

- [ ] **Step 5: Commit**

```bash
git add hud/lib/notion.js hud/test/notion.test.js
git commit -m "clyde: hud Notion client with clock-only write guard"
```

---

### Task 5: `lib/clock.js` — parse, plan and guarded save

**Files:**
- Create: `hud/lib/clock.js`
- Test: `hud/test/clock.test.js`

- [ ] **Step 1: Write the failing test** at `hud/test/clock.test.js`

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../lib/clock.js');
const { clockPage } = require('./helpers.js');

test('parseClock reads the row', () => {
  assert.deepEqual(C.parseClock(clockPage()), {
    id: '426fe8ecae8f81b8a5b1c33e9dcae8eb', day: 'Night of the stakeout', time: 'Night',
    festival: 6, lastChange: 'Seeded', lastEdited: '2026-11-28T20:29:00.000Z',
  });
});

test('parseClock keeps an empty countdown as unknown, never 0', () => {
  const c = C.parseClock(clockPage({ festival: null, time: null }));
  assert.equal(c.festival, null);
  assert.equal(c.time, 'Unknown');
});

test('planAdvance counts down one day and moves to morning', () => {
  const v = C.planAdvance(C.parseClock(clockPage()));
  assert.deepEqual(v, { day: 'Night of the stakeout', time: 'Morning', festival: 5, lastChange: 'Advanced one day (HUD): festival 6 → 5, Night → Morning' });
});

test('planAdvance leaves an unknown countdown unknown and stops at zero', () => {
  assert.equal(C.planAdvance(C.parseClock(clockPage({ festival: null }))).festival, null);
  assert.equal(C.planAdvance(C.parseClock(clockPage({ festival: 0 }))).festival, 0);
});

test('describeChange names each change', () => {
  const before = C.parseClock(clockPage());
  assert.equal(C.describeChange(before, { day: 'Day 2', time: 'Morning', festival: 5 }),
    'festival 6 → 5, Night → Morning, day “Night of the stakeout” → “Day 2”');
  assert.equal(C.describeChange(before, { day: before.day, time: 'Night', festival: null }), 'festival 6 → unknown');
  assert.equal(C.describeChange(before, before), 'no change');
});

test('toProperties builds the Notion payload', () => {
  assert.deepEqual(C.toProperties({ day: 'Day 2', time: 'Morning', festival: 5, lastChange: 'x' }), {
    'In-world day': { rich_text: [{ type: 'text', text: { content: 'Day 2' } }] },
    'Time of day': { select: { name: 'Morning' } },
    'Festival days remaining': { number: 5 },
    'Last change': { rich_text: [{ type: 'text', text: { content: 'x' } }] },
  });
});

test('toProperties rejects bad values', () => {
  const ok = { day: '', time: 'Night', festival: null, lastChange: '' };
  assert.deepEqual(C.toProperties(ok)['In-world day'], { rich_text: [] });
  assert.throws(() => C.toProperties({ ...ok, time: 'Noon' }), /time of day/);
  assert.throws(() => C.toProperties({ ...ok, festival: -1 }), /whole number/);
  assert.throws(() => C.toProperties({ ...ok, festival: 1.5 }), /whole number/);
  assert.throws(() => C.toProperties({ ...ok, festival: NaN }), /whole number/);
});

test('festivalMentions finds countdown sentences only', () => {
  assert.deepEqual(C.festivalMentions('Intro. The festival was six days away on the morning before this stakeout. No dawn is confirmed.'),
    [{ sentence: 'The festival was six days away on the morning before this stakeout.', days: 6 }]);
  assert.deepEqual(C.festivalMentions('Lanterns for the festival. Two days of rain.'), []);
});

function fakeClient(pages) {
  const calls = [];
  return {
    calls,
    getPage: async () => { calls.push('get'); return pages.shift(); },
    request: async (m, path) => { calls.push(`${m} ${path}`); return {}; },
  };
}
const shown = () => C.parseClock(clockPage());
const next = { day: 'Day 2', time: 'Morning', festival: 5, lastChange: 'Advanced one day (HUD): festival 6 → 5' };

test('saveClock re-reads, writes, reads back and reports saved', async () => {
  const after = clockPage({ day: 'Day 2', time: 'Morning', festival: 5, change: next.lastChange, edited: '2026-11-28T21:00:00.000Z' });
  const client = fakeClient([clockPage(), after]);
  const r = await C.saveClock(client, shown(), next);
  assert.equal(r.status, 'saved');
  assert.equal(r.current.festival, 5);
  assert.deepEqual(client.calls, ['get', `PATCH pages/${C.CLOCK_ROW_ID}`, 'get']);
});

test('saveClock stops on a conflict and writes nothing', async () => {
  const client = fakeClient([clockPage({ festival: 4, edited: '2026-11-28T20:45:00.000Z' })]);
  const r = await C.saveClock(client, shown(), next);
  assert.equal(r.status, 'conflict');
  assert.equal(r.current.festival, 4);
  assert.deepEqual(client.calls, ['get']);
});

test('saveClock catches a same-minute edit by comparing values', async () => {
  const client = fakeClient([clockPage({ festival: 4 })]);
  assert.equal((await C.saveClock(client, shown(), next)).status, 'conflict');
});

test('saveClock reports a read-back mismatch', async () => {
  const client = fakeClient([clockPage(), clockPage()]);
  assert.equal((await C.saveClock(client, shown(), next)).status, 'mismatch');
});

test('saveClock refuses any other row', async () => {
  await assert.rejects(C.saveClock(fakeClient([]), { ...shown(), id: 'other' }, next), /Refusing/);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test`
Expected: FAIL with `Cannot find module '../lib/clock.js'`.

- [ ] **Step 3: Implement `hud/lib/clock.js`**

```js
// The campaign clock: one Notion row shared by the HUD and Noti.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./notion.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (N) {
  'use strict';
  const CLOCK_ROW_ID = N.CLOCK_ROW_ID;
  const TIMES = ['Dawn', 'Morning', 'Afternoon', 'Evening', 'Night', 'Unknown'];
  const P = { day: 'In-world day', time: 'Time of day', festival: 'Festival days remaining', change: 'Last change' };
  const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

  const rt = (prop) => (prop && prop.rich_text ? prop.rich_text.map((r) => r.plain_text).join('') : '');

  function parseClock(page) {
    const pr = page.properties || {};
    const sel = pr[P.time] && pr[P.time].select;
    const num = pr[P.festival] ? pr[P.festival].number : null;
    return {
      id: String(page.id).replace(/-/g, ''),
      day: rt(pr[P.day]),
      time: (sel && sel.name) || 'Unknown',
      festival: num === undefined ? null : num,
      lastChange: rt(pr[P.change]),
      lastEdited: page.last_edited_time,
    };
  }

  const fmtFestival = (n) => (n === null ? 'unknown' : String(n));

  function describeChange(before, after) {
    const parts = [];
    if (before.festival !== after.festival) parts.push(`festival ${fmtFestival(before.festival)} → ${fmtFestival(after.festival)}`);
    if (before.time !== after.time) parts.push(`${before.time} → ${after.time}`);
    if (before.day !== after.day) parts.push(`day “${before.day}” → “${after.day}”`);
    return parts.length ? parts.join(', ') : 'no change';
  }

  // Advancing changes only the countdown and time of day. The day text is free prose, so the
  // dialog lets Ian edit it; nothing else in the world moves.
  function planAdvance(clock) {
    const v = { day: clock.day, time: 'Morning', festival: clock.festival === null ? null : Math.max(0, clock.festival - 1) };
    v.lastChange = 'Advanced one day (HUD): ' + describeChange(clock, v);
    return v;
  }

  function toProperties(v) {
    if (!TIMES.includes(v.time)) throw new Error(`Unknown time of day: ${v.time}`);
    if (v.festival !== null && !(Number.isInteger(v.festival) && v.festival >= 0)) {
      throw new Error('Festival days must be a whole number of 0 or more, or blank for unknown');
    }
    const text = (s) => (s ? [{ type: 'text', text: { content: String(s).slice(0, 2000) } }] : []);
    return {
      [P.day]: { rich_text: text(v.day) },
      [P.time]: { select: { name: v.time } },
      [P.festival]: { number: v.festival },
      [P.change]: { rich_text: text(v.lastChange) },
    };
  }

  const sameValues = (a, b) => a.day === b.day && a.time === b.time && a.festival === b.festival && a.lastChange === b.lastChange;

  // shown: the clock as displayed. Returns {status: 'saved'|'conflict'|'mismatch', current}.
  async function saveClock(client, shown, values) {
    if (shown.id !== CLOCK_ROW_ID) throw new Error('Refusing to write: not the campaign clock row');
    const payload = toProperties(values);
    const current = parseClock(await client.getPage(CLOCK_ROW_ID));
    if (current.lastEdited !== shown.lastEdited || !sameValues(current, shown)) return { status: 'conflict', current };
    await client.request('PATCH', `pages/${CLOCK_ROW_ID}`, { properties: payload });
    const after = parseClock(await client.getPage(CLOCK_ROW_ID));
    return { status: sameValues(after, values) ? 'saved' : 'mismatch', current: after };
  }

  // Sentences that mention the festival and a number of days, e.g. "six days away".
  function festivalMentions(text) {
    const re = new RegExp(`\\b(\\d+|${WORDS.join('|')})\\s+days?\\b`, 'i');
    return String(text).split(/(?<=[.!?])\s+/).filter((s) => /festival/i.test(s)).map((s) => {
      const m = s.match(re);
      if (!m) return null;
      const w = m[1].toLowerCase();
      return { sentence: s.trim(), days: /^\d+$/.test(w) ? Number(w) : WORDS.indexOf(w) };
    }).filter(Boolean);
  }

  return { CLOCK_ROW_ID, TIMES, parseClock, describeChange, planAdvance, toProperties, saveClock, festivalMentions };
});
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 40 tests.

- [ ] **Step 5: Commit**

```bash
git add hud/lib/clock.js hud/test/clock.test.js
git commit -m "clyde: hud campaign clock model and guarded save"
```

---

### Task 6: `sources.js` — panel config

**Files:**
- Create: `hud/sources.js`
- Test: `hud/test/sources.test.js`

- [ ] **Step 1: Write the failing test** at `hud/test/sources.test.js`

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sources } = require('../sources.js');

const GROUP_PANELS = ['resume', 'party', 'places', 'clues', 'history'];

test('page keys are unique and ids are 32 hex characters', () => {
  const keys = sources.pages.map((p) => p.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const p of sources.pages) assert.match(p.id, /^[0-9a-f]{32}$/, p.key);
});

test('every slice points at a listed page and names a heading or the whole page', () => {
  const keys = new Set(sources.pages.map((p) => p.key));
  const slices = GROUP_PANELS.flatMap((k) => sources.panels[k].flatMap((g) => g.slices)).concat([sources.panels.time]);
  for (const s of slices) {
    assert.ok(keys.has(s.page), `unknown page ${s.page}`);
    assert.ok(s.whole === true || (typeof s.heading === 'string' && s.heading.length > 0), JSON.stringify(s));
  }
  assert.ok(keys.has(sources.panels.people.page));
});

test('every group has a label', () => {
  for (const k of GROUP_PANELS) for (const g of sources.panels[k]) assert.ok(g.group, k);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test`
Expected: FAIL with `Cannot find module '../sources.js'`.

- [ ] **Step 3: Implement `hud/sources.js`**

```js
// Which Notion pages the HUD reads, and which heading sections make up each panel.
// Heading matching is case-insensitive and by prefix. Edit here when a page heading is renamed;
// the snapshot script reports any slice it cannot find.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const sources = {
    clockDbUrl: 'https://app.notion.com/p/426fe8ecae8f81bca242f6cb9d6a9a29',
    pages: [
      { key: 'runSheet', id: 'b1efe8ecae8f82b3a9ef01ffdbe9c484', title: 'Run Sheet — The Town Beneath the Festival' },
      { key: 'npc', id: '4adfe8ecae8f83dea8b981bb912bc074', title: 'Brackenwall — NPC Cards' },
      { key: 'mystery', id: '577fe8ecae8f8252bf1601ea94fe2330', title: 'Mystery Spine — The Hermit & the Mayor' },
      { key: 'story', id: '40dfe8ecae8f8243b0d08177dfc40b82', title: 'Brackenwall — The Story So Far' },
      { key: 'campaign', id: '3b5fe8ecae8f824082e881582e5ae422', title: 'Campaign — Brackenwall' },
      { key: 'settlement', id: 'ac2fe8ecae8f835d94ff011e1aa493a7', title: 'Brackenwall — Settlement Data & Map Specification' },
    ],
    panels: {
      resume: [
        { group: 'Where play stopped', slices: [
          { page: 'runSheet', heading: 'What happened' },
          { page: 'runSheet', heading: 'Resume checklist' },
        ] },
      ],
      time: { page: 'runSheet', heading: 'CURRENT PLAYED STATE' },
      party: [
        { group: 'From Notion', slices: [
          { page: 'campaign', heading: 'Overview' },
          { page: 'npc', heading: 'Edrin Hale' },
        ] },
      ],
      people: { page: 'npc', level: 2, exclude: ['Cast at a glance', 'Shared social numbers', 'Use with Claude'] },
      places: [
        { group: 'Places', slices: [
          { page: 'settlement', heading: '5 — Existing locations' },
          { page: 'mystery', heading: 'Approved outer sites' },
          { page: 'runSheet', heading: 'Geography continuity' },
        ] },
      ],
      clues: [
        { group: 'Played: evidence and what the party knows', slices: [
          { page: 'runSheet', heading: 'Evidence and knowledge boundary' },
        ] },
        { group: 'DM-only truth — not proven to the players', dmOnly: true, slices: [
          { page: 'mystery', heading: 'Ian’s premise' },
          { page: 'mystery', heading: 'The mayor’s scheme' },
          { page: 'mystery', heading: 'Optional clue network' },
          { page: 'mystery', heading: 'Discovery rules' },
        ] },
      ],
      history: [
        { group: 'Confirmed — what has happened', slices: [{ page: 'story', whole: true }] },
        { group: 'Prep — not yet played', prep: true, slices: [{ page: 'runSheet', heading: 'Warehouse and workshop' }] },
      ],
    },
    conflicts: [
      { panel: 'people', match: 'Steven', note: 'NPC Cards say “Steven”. Ian’s correction is Stephen (PH). The card fix is with Noti.' },
    ],
  };
  return { sources };
});
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 43 tests.

- [ ] **Step 5: Commit**

```bash
git add hud/sources.js hud/test/sources.test.js
git commit -m "clyde: hud source pages and panel slices"
```

---

### Task 7: `lib/panels.js` — resolve config against a snapshot

**Files:**
- Create: `hud/lib/panels.js`
- Test: `hud/test/panels.test.js`

- [ ] **Step 1: Write the failing test** at `hud/test/panels.test.js`

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../lib/panels.js');
const { h2, p } = require('./helpers.js');

const sources = {
  pages: [{ key: 'run', id: 'r1', title: 'Run Sheet' }, { key: 'npc', id: 'n1', title: 'NPC Cards' }],
  panels: {
    resume: [{ group: 'Now', slices: [{ page: 'run', heading: 'What happened' }] }],
    party: [],
    places: [{ group: 'Places', slices: [{ page: 'run', heading: 'Geography' }] }],
    clues: [],
    history: [{ group: 'All', slices: [{ page: 'run', whole: true }] }],
    time: { page: 'run', heading: 'What happened' },
    people: { page: 'npc', level: 2, exclude: ['Cast at a glance'] },
  },
  conflicts: [{ panel: 'people', match: 'Steven', note: 'n' }],
};
const snap = { pages: {
  run: { title: 'Run Sheet', blocks: [h2('What happened — Agnes'), p('stakeout'), h2('Geography continuity'), p('river')] },
  npc: { title: 'NPC Cards', stale: true, blocks: [h2('Cast at a glance'), p('list'), h2('Aldren Voss — mayor'), p('warm'), h2('Steven — Bandit'), p('enforcer')] },
} };

test('resolveSlice finds a section and links its page', () => {
  const s = P.resolveSlice(snap, { page: 'run', heading: 'What happened' }, sources);
  assert.equal(s.title, 'What happened — Agnes');
  assert.equal(s.url, 'https://app.notion.com/p/r1');
  assert.equal(s.missing, undefined);
  assert.equal(s.blocks.length, 1);
});

test('resolveSlice reports a missing section loudly', () => {
  assert.match(P.resolveSlice(snap, { page: 'run', heading: 'Gone' }, sources).missing, /Section not found in Run Sheet: “Gone”/);
});

test('resolveSlice reports a page that did not load', () => {
  assert.match(P.resolveSlice({ pages: {} }, { page: 'run', heading: 'x' }, sources).missing, /Page not loaded: Run Sheet/);
});

test('resolveSlice can take a whole page', () => {
  assert.equal(P.resolveSlice(snap, { page: 'run', whole: true }, sources).blocks.length, 4);
});

test('peopleCards makes one card per person, skips excluded sections and carries staleness', () => {
  const { cards } = P.peopleCards(snap, sources);
  assert.deepEqual(cards.map((c) => c.title), ['Aldren Voss — mayor', 'Steven — Bandit']);
  assert.equal(cards[0].stale, true);
});

test('filterCards matches every word anywhere in a card', () => {
  const cards = P.peopleCards(snap, sources).cards.concat(P.placeCards(snap, sources));
  assert.deepEqual(P.filterCards(cards, 'warm voss').map((c) => c.title), ['Aldren Voss — mayor']);
  assert.deepEqual(P.filterCards(cards, 'RIVER').map((c) => c.kind), ['place']);
});

test('conflictsFor returns the panel’s notes', () => {
  assert.deepEqual(P.conflictsFor(sources, 'people').map((c) => c.match), ['Steven']);
});

test('checkSlices lists found and missing slices', () => {
  const r = P.checkSlices(snap, sources);
  assert.deepEqual(r.missing, []);
  assert.ok(r.found.includes('people: 2 cards'));
  const r2 = P.checkSlices({ pages: { run: snap.pages.run } }, sources);
  assert.deepEqual(r2.missing, ['people: Page not loaded: NPC Cards']);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test`
Expected: FAIL with `Cannot find module '../lib/panels.js'`.

- [ ] **Step 3: Implement `hud/lib/panels.js`**

```js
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
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 51 tests.

- [ ] **Step 5: Commit**

```bash
git add hud/lib/panels.js hud/test/panels.test.js
git commit -m "clyde: hud panel resolver, people cards and search"
```

---

### Task 8: `lib/party.js` and `lib/snapshot.js`

**Files:**
- Create: `hud/lib/party.js`
- Create: `hud/lib/snapshot.js`
- Test: `hud/test/party.test.js`
- Test: `hud/test/snapshot.test.js`

- [ ] **Step 1: Write the failing tests**

`hud/test/party.test.js`:

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readParty } = require('../lib/party.js');

test('readParty summarises exports and ignores other files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-party-'));
  fs.writeFileSync(path.join(dir, 'a.json'), JSON.stringify({
    exportedAt: '2026-11-28T16:43:02.886Z', characterId: 123,
    character: { data: { name: 'Merriweather', race: { fullName: 'Dwarf' }, classes: [{ level: 5, definition: { name: 'Ranger' } }], baseHitPoints: 34 } },
  }));
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'ignored');
  assert.deepEqual(readParty(dir), [{
    file: 'a.json', name: 'Merriweather', species: 'Dwarf', classes: 'Ranger 5', baseHp: 34,
    exportedAt: '2026-11-28T16:43:02.886Z', url: 'https://www.dndbeyond.com/characters/123',
  }]);
});

test('readParty reads a character without a data wrapper', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-party-'));
  fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ characterId: 9, character: { name: 'Cleric', classes: [] } }));
  assert.equal(readParty(dir)[0].name, 'Cleric');
});

test('readParty reports a broken file instead of crashing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-party-'));
  fs.writeFileSync(path.join(dir, 'bad.json'), '{nope');
  const [c] = readParty(dir);
  assert.equal(c.file, 'bad.json');
  assert.ok(c.error);
});

test('readParty returns [] for a missing folder', () => {
  assert.deepEqual(readParty(path.join(os.tmpdir(), 'bw-no-such-dir-xyz')), []);
});
```

`hud/test/snapshot.test.js`:

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSnapshot } = require('../lib/snapshot.js');
const N = require('../lib/notion.js');
const { clockPage } = require('./helpers.js');

const sources = { pages: [{ key: 'a', id: 'aaaa', title: 'Page A' }, { key: 'b', id: 'bbbb', title: 'Page B' }] };

function client({ failB = false, failClock = false } = {}) {
  return {
    getPage: async (id) => {
      if (id === N.CLOCK_ROW_ID) { if (failClock) throw new Error('clock gone'); return clockPage(); }
      if (id === 'bbbb' && failB) throw new Error('Notion 404 object_not_found');
      return { id, last_edited_time: '2026-11-28T10:00:00.000Z' };
    },
    fetchTree: async (id, step) => { step(); return [{ id: id + '-1', type: 'paragraph', rich: [], children: [] }]; },
  };
}

test('buildSnapshot loads every page and the clock', async () => {
  const progress = [];
  const s = await buildSnapshot(client(), sources, { now: () => new Date('2026-11-28T12:00:00Z'), onProgress: (p) => progress.push(p.steps) });
  assert.equal(s.builtAt, '2026-11-28T12:00:00.000Z');
  assert.deepEqual(Object.keys(s.pages), ['a', 'b']);
  assert.equal(s.pages.a.url, 'https://app.notion.com/p/aaaa');
  assert.equal(s.pages.a.title, 'Page A');
  assert.equal(s.pages.a.lastEdited, '2026-11-28T10:00:00.000Z');
  assert.equal(s.clock.festival, 6);
  assert.deepEqual(s.errors, []);
  assert.deepEqual(progress, [1, 2, 3, 4, 5]);
});

test('buildSnapshot records a failed page and carries on', async () => {
  const s = await buildSnapshot(client({ failB: true }), sources);
  assert.deepEqual(Object.keys(s.pages), ['a']);
  assert.deepEqual(s.errors, [{ key: 'b', title: 'Page B', message: 'Notion 404 object_not_found' }]);
  assert.equal(s.clock.festival, 6);
});

test('buildSnapshot records a failed clock', async () => {
  const s = await buildSnapshot(client({ failClock: true }), sources);
  assert.equal(s.clock, null);
  assert.deepEqual(s.errors, [{ key: 'clock', title: 'Campaign clock', message: 'clock gone' }]);
});
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module '../lib/party.js'` and `'../lib/snapshot.js'`.

- [ ] **Step 3: Implement `hud/lib/party.js`** (Node only)

```js
'use strict';
// Summarise Ian's raw D&D Beyond exports for the Party panel. Reads only; never edits them.
const fs = require('fs');
const path = require('path');

function readParty(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((file) => {
    try {
      const o = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      const c = (o.character && (o.character.data || o.character)) || {};
      return {
        file,
        name: c.name || '(unnamed)',
        species: (c.race && c.race.fullName) || '',
        classes: (c.classes || []).map((k) => `${(k.definition && k.definition.name) || '?'} ${k.level}`).join(' / '),
        baseHp: typeof c.baseHitPoints === 'number' ? c.baseHitPoints : null,
        exportedAt: o.exportedAt || null,
        url: o.characterId ? `https://www.dndbeyond.com/characters/${o.characterId}` : null,
      };
    } catch (e) {
      return { file, name: file, error: e.message };
    }
  });
}

module.exports = { readParty };
```

- [ ] **Step 4: Implement `hud/lib/snapshot.js`**

```js
// Build a snapshot object: every source page's block tree, plus the campaign clock.
// A page that fails is recorded in `errors`; the rest still load.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? Object.assign({}, require('./blocks.js'), require('./clock.js')) : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BW) {
  'use strict';
  async function buildSnapshot(client, sources, { onProgress, now } = {}) {
    const snap = { builtAt: (now ? now() : new Date()).toISOString(), pages: {}, clock: null, errors: [] };
    let steps = 0;
    let current = '';
    const step = () => { steps++; if (onProgress) onProgress({ steps, page: current }); };
    for (const p of sources.pages) {
      current = p.title;
      try {
        const meta = await client.getPage(p.id);
        step();
        const blocks = await client.fetchTree(p.id, step);
        snap.pages[p.key] = { id: p.id, title: p.title, url: BW.pageUrl(p.id), lastEdited: meta.last_edited_time, blocks };
      } catch (e) {
        snap.errors.push({ key: p.key, title: p.title, message: e.message });
      }
    }
    current = 'Campaign clock';
    try {
      snap.clock = BW.parseClock(await client.getPage(BW.CLOCK_ROW_ID));
      step();
    } catch (e) {
      snap.errors.push({ key: 'clock', title: 'Campaign clock', message: e.message });
    }
    return snap;
  }
  return { buildSnapshot };
});
```

- [ ] **Step 5: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 58 tests.

- [ ] **Step 6: Commit**

```bash
git add hud/lib/party.js hud/lib/snapshot.js hud/test/party.test.js hud/test/snapshot.test.js
git commit -m "clyde: hud snapshot builder and D&D Beyond export summary"
```

---

### Task 9: `scripts/build-snapshot.js` — bake real data

**Files:**
- Create: `hud/scripts/build-snapshot.js`

- [ ] **Step 1: Implement the CLI**

```js
#!/usr/bin/env node
'use strict';
// Bake Notion data into hud/data/snapshot.js (git-ignored; holds DM-only text).
// Reads NOTION_TOKEN from the environment or the repo's .env. Never prints the token.
const fs = require('fs');
const path = require('path');
const { makeClient } = require('../lib/notion.js');
const { buildSnapshot } = require('../lib/snapshot.js');
const { checkSlices } = require('../lib/panels.js');
const { readParty } = require('../lib/party.js');
const { sources } = require('../sources.js');

const ROOT = path.resolve(__dirname, '..', '..');

function loadToken() {
  if (process.env.NOTION_TOKEN) return process.env.NOTION_TOKEN.trim();
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return '';
  const line = fs.readFileSync(envFile, 'utf8').split(/\r?\n/).find((l) => /^NOTION_TOKEN=/.test(l));
  return line ? line.slice('NOTION_TOKEN='.length).trim().replace(/^["']|["']$/g, '') : '';
}

async function main() {
  const token = loadToken();
  if (!token) { console.error('No NOTION_TOKEN in the environment or .env'); process.exit(2); }
  const t0 = Date.now();
  const snap = await buildSnapshot(makeClient({ token }), sources, {
    onProgress: ({ steps, page }) => process.stderr.write(`\r${steps} calls · ${page}`.padEnd(70)),
  });
  process.stderr.write('\n');
  snap.party = readParty(path.join(ROOT, 'dnd_beyond_exports'));
  snap.source = 'snapshot';
  const out = path.join(__dirname, '..', 'data', 'snapshot.js');
  fs.writeFileSync(out, 'window.BW_SNAPSHOT = ' + JSON.stringify(snap) + ';\n');

  const report = checkSlices(snap, sources);
  console.log(`Wrote ${path.relative(ROOT, out)} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(`Pages: ${Object.keys(snap.pages).length}/${sources.pages.length}. Clock: ${snap.clock ? `festival ${snap.clock.festival === null ? 'unknown' : snap.clock.festival}, ${snap.clock.time}` : 'NOT LOADED'}. Exports: ${snap.party.length}.`);
  for (const e of snap.errors) console.log(`ERROR ${e.title}: ${e.message}`);
  for (const f of report.found) console.log(`  ok   ${f}`);
  for (const m of report.missing) console.log(`  MISSING ${m}`);
  process.exit(snap.errors.length || report.missing.length ? 1 : 0);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
```

- [ ] **Step 2: Run it against Notion**

Run: `cd hud && npm run snapshot`
Expected: exit 0; `Pages: 6/6`; the clock shows `festival 6, Night`; `Exports: 2`; every line is `ok` (13 slices plus `people: 14 cards` or so); and no `MISSING` lines. Record the elapsed time; the design lists full-refresh time as unverified.
If any line says `MISSING`, fix the heading text in `hud/sources.js` to match the page (do not change Notion), then re-run.

- [ ] **Step 3: Confirm the snapshot is ignored and holds no token**

Run: `cd .. && git status --short hud/ && grep -c "ntn_" hud/data/snapshot.js`
Expected: `hud/data/snapshot.js` is not listed, and grep prints `0`.

- [ ] **Step 4: Commit**

```bash
git add hud/scripts/build-snapshot.js
git commit -m "clyde: hud snapshot build script"
```

---

### Task 10: Static page with Resume, Party and People & Places

**Files:**
- Create: `hud/index.html`
- Create: `hud/style.css`
- Create: `hud/app.js`

The full `app.js` covers all six panels, Refresh and the clock dialog, so later tasks only verify. It is written here in one piece so the UI has one coherent file. Tasks 11–13 test its parts in the order the design's milestone gives.

- [ ] **Step 1: Create `hud/index.html`**

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Brackenwall DM HUD</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<header class="top">
  <h1>Brackenwall</h1>
  <input id="search" type="search" placeholder="Search people &amp; places   /" aria-label="Search people and places" autocomplete="off">
  <span id="status" class="status"></span>
  <button id="refresh" type="button">Refresh</button>
  <button id="settings-btn" type="button">Token</button>
</header>
<div class="shell">
  <nav id="rail" class="rail" aria-label="Panels"></nav>
  <main id="panel" class="panel" tabindex="-1"></main>
</div>

<dialog id="settings">
  <form method="dialog">
    <h2>Notion token</h2>
    <p id="settings-msg" class="why"></p>
    <label for="token">Token for the “brackenwall” integration</label>
    <input id="token" type="password" autocomplete="off" spellcheck="false">
    <p class="why">Kept only in this browser’s storage. Never put it in a file.</p>
    <div class="row">
      <button type="button" id="token-clear">Forget token</button>
      <button value="cancel">Cancel</button>
      <button value="save">Save</button>
    </div>
  </form>
</dialog>

<dialog id="clock-dialog">
  <form method="dialog">
    <h2 id="clock-title">Campaign clock</h2>
    <label for="f-day">In-world day</label>
    <input id="f-day" type="text" autocomplete="off">
    <label for="f-time">Time of day</label>
    <select id="f-time"></select>
    <label for="f-festival">Festival days remaining (blank = unknown)</label>
    <input id="f-festival" type="number" min="0" step="1">
    <p id="clock-change" class="why"></p>
    <div id="clock-result"></div>
    <div class="row">
      <button value="cancel">Cancel</button>
      <button type="button" id="clock-save">Save to Notion</button>
    </div>
  </form>
</dialog>

<script src="data/snapshot.js"></script>
<script src="sources.js"></script>
<script src="lib/blocks.js"></script>
<script src="lib/render.js"></script>
<script src="lib/notion.js"></script>
<script src="lib/clock.js"></script>
<script src="lib/panels.js"></script>
<script src="lib/snapshot.js"></script>
<script src="app.js"></script>
</body>
</html>
```

If `data/snapshot.js` is missing, the browser logs a 404 and carries on. `app.js` then shows the "No data yet" banner.

- [ ] **Step 2: Create `hud/style.css`**

```css
:root {
  --bg: #14110f; --panel: #1d1915; --rail: #181512; --ink: #e8dfcf; --dim: #a89c88;
  --line: #3a3128; --gold: #d4a650; --red: #c8584a; --blue: #7fa9d0;
}
* { box-sizing: border-box; }
html, body { margin: 0; min-height: 100%; background: var(--bg); color: var(--ink); font: 15px/1.5 Georgia, "Iowan Old Style", serif; }
a { color: var(--blue); }
code { font-family: ui-monospace, Consolas, monospace; font-size: 13px; }
.top { position: sticky; top: 0; z-index: 2; display: flex; gap: 12px; align-items: center; padding: 8px 16px; background: var(--rail); border-bottom: 1px solid var(--line); }
.top h1 { margin: 0; font-size: 18px; letter-spacing: .12em; text-transform: uppercase; color: var(--gold); }
#search { flex: 1; max-width: 420px; padding: 6px 10px; background: var(--bg); color: var(--ink); border: 1px solid var(--line); border-radius: 4px; font: inherit; }
.status { flex: 1; text-align: right; color: var(--dim); font-size: 13px; }
button { padding: 6px 12px; background: #2a241d; color: var(--ink); border: 1px solid var(--line); border-radius: 4px; font: inherit; cursor: pointer; }
button:hover:not(:disabled) { border-color: var(--gold); }
button:disabled { opacity: .45; cursor: not-allowed; }
.shell { display: flex; }
.rail { flex: none; width: 200px; padding: 12px 0; background: var(--rail); border-right: 1px solid var(--line); min-height: calc(100vh - 50px); }
.rail button { display: block; width: 100%; padding: 10px 16px; text-align: left; background: none; border: 0; border-left: 3px solid transparent; border-radius: 0; }
.rail button.on { border-left-color: var(--gold); background: #231e19; color: var(--gold); }
.rail kbd { float: right; color: var(--dim); font: 12px ui-monospace, monospace; }
.panel { flex: 1; min-width: 0; max-width: 980px; padding: 16px 24px 64px; outline: none; }
.group-title { margin: 20px 0 8px; font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: var(--dim); }
.slice { margin: 0 0 16px; padding: 4px 16px 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
.slice > h2 { display: flex; justify-content: space-between; gap: 8px; font-size: 16px; color: var(--gold); }
.src { font-size: 12px; font-weight: normal; white-space: nowrap; }
.dm-only { border-color: var(--red); }
.dm-only > h2 { color: var(--red); }
.prep { border-style: dashed; opacity: .85; }
.missing, .banner { margin: 8px 0; padding: 8px 12px; color: #f0c2bb; background: #2a1714; border: 1px solid var(--red); border-radius: 4px; }
.banner.warn { color: #f1dcb0; background: #2a2214; border-color: var(--gold); }
.unsupported, .why { color: var(--dim); font-size: 13px; }
.unsupported { font-style: italic; }
.callout { margin: 8px 0; padding: 8px 12px; background: #241f19; border-left: 3px solid var(--gold); }
table { width: 100%; margin: 8px 0; border-collapse: collapse; font-size: 14px; }
td, th { padding: 4px 8px; text-align: left; vertical-align: top; border: 1px solid var(--line); }
th { color: var(--gold); }
details.card { margin: 0 0 8px; padding: 6px 14px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
details.card > summary { cursor: pointer; font-weight: bold; color: var(--gold); }
.kind { margin-left: 8px; font-size: 11px; font-weight: normal; text-transform: uppercase; color: var(--dim); }
.clock { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 8px; }
.stat { padding: 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
.stat.wide { grid-column: 1 / -1; }
.stat span { color: var(--dim); font-size: 13px; }
.stat b { display: block; font-size: 28px; color: var(--gold); }
.actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 8px 0 16px; }
dialog { width: 90%; max-width: 520px; background: var(--panel); color: var(--ink); border: 1px solid var(--gold); border-radius: 6px; }
dialog::backdrop { background: rgba(0, 0, 0, .6); }
dialog label { display: block; margin: 10px 0 4px; color: var(--dim); }
dialog input, dialog select { width: 100%; padding: 6px; background: var(--bg); color: var(--ink); border: 1px solid var(--line); font: inherit; }
.row { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
@media (max-width: 700px) {
  .top { flex-wrap: wrap; }
  .status { flex-basis: 100%; text-align: left; }
  .shell { flex-direction: column; }
  .rail { display: flex; width: auto; min-height: 0; padding: 0; overflow-x: auto; border-right: 0; border-bottom: 1px solid var(--line); }
  .rail button { white-space: nowrap; border-left: 0; border-bottom: 3px solid transparent; }
  .rail button.on { border-bottom-color: var(--gold); }
  .rail kbd { display: none; }
  .panel { padding: 12px 16px 48px; }
}
```

- [ ] **Step 3: Create `hud/app.js`**

```js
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
  const PANEL_KEY = 'bw.panel';
  const PANELS = [
    { id: 'resume', label: 'Resume / Now', key: '1' },
    { id: 'time', label: 'Time', key: '2' },
    { id: 'party', label: 'Party', key: '3' },
    { id: 'people', label: 'People & Places', key: '4' },
    { id: 'clues', label: 'Clues', key: '5' },
    { id: 'history', label: 'History', key: '6' },
  ];

  // Browser storage can be blocked; every access is wrapped and the page works without it.
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const readJson = (k) => { try { return JSON.parse(store.get(k) || 'null'); } catch (e) { return null; } };

  let snap = pickSnapshot();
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
    if (!party.length) return '<div class="banner warn">No D&amp;D Beyond exports in the snapshot. Add them to <code>dnd_beyond_exports/</code> and rebuild the snapshot.</div>';
    const rows = party.map((c) => c.error
      ? `<tr><td colspan="5">Could not read ${esc(c.file)}: ${esc(c.error)}</td></tr>`
      : `<tr><td>${c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a>` : esc(c.name)}</td><td>${esc(c.species)}</td><td>${esc(c.classes)}</td><td>${c.baseHp === null ? '—' : esc(String(c.baseHp))}</td><td>${esc((c.exportedAt || '').slice(0, 10))}</td></tr>`).join('');
    return '<h3 class="group-title">D&amp;D Beyond exports (PCs and NPCs, as exported)</h3>' +
      `<section class="slice"><table><tr><th>Name</th><th>Species</th><th>Class</th><th>Base HP*</th><th>Exported</th></tr>${rows}</table>` +
      '<p class="why">*Base hit points from the export, before Constitution and other bonuses. Not max HP; check D&amp;D Beyond for live numbers. Refresh does not update this table; rebuild the snapshot after a new export.</p></section>';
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
    const head = q ? `<p class="why">${shown.length} of ${all.length} cards match “${esc(q)}”. Esc clears.</p>` : `<p class="why">${all.length} cards. Press / to search.</p>`;
    const missing = people.missing ? `<p class="missing">${esc(people.missing)}</p>` : '';
    return head + missing + shown.map((c) => cardHtml(c, q && shown.length <= 3)).join('');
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
    html += '<h3 class="group-title">Run Sheet says</h3>';
    if (sec.missing) return html + `<p class="missing">${esc(sec.missing)}</p>`;
    const mentions = BW.festivalMentions(sec.blocks.map(BW.plainText).join(' '));
    if (!mentions.length) return html + '<p class="why">No festival countdown sentence found in the Run Sheet’s current played state.</p>';
    return html + mentions.map((m) => {
      const differs = c && m.days !== c.festival;
      return `<section class="slice"><p>${esc(m.sentence)}</p>` + (differs
        ? `<div class="banner warn">Differs from the clock (${c.festival === null ? 'unknown' : c.festival}). The Run Sheet is prose; once Noti points it at the clock this note goes away.</div>`
        : '<p class="why">Matches the clock.</p>') + '</section>';
    }).join('');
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
    $('panel').innerHTML = errorBanner() + conflictBanners(current) + RENDER[current]();
  }

  function show(id) {
    current = id;
    store.set(PANEL_KEY, id);
    draw();
    $('panel').focus();
    window.scrollTo(0, 0);
  }

  // ---------- refresh
  async function refresh() {
    const token = store.get(TOKEN_KEY);
    if (!token) { openSettings('Paste the Notion token, then press Refresh again.'); return; }
    if (!navigator.onLine) { note = 'Offline — showing last good data'; draw(); return; }
    refreshing = true;
    note = 'Refreshing…';
    drawStatus();
    try {
      const fresh = await BW.buildSnapshot(BW.makeClient({ token }), S, {
        onProgress: (p) => { note = `Refreshing… ${p.steps} calls (${p.page})`; drawStatus(); },
      });
      if (!Object.keys(fresh.pages).length && !fresh.clock) throw new Error(fresh.errors.map((e) => e.message).join('; ') || 'nothing loaded');
      const old = snap || { pages: {}, party: [] };
      for (const e of fresh.errors) {
        if (e.key === 'clock') { if (old.clock) fresh.clock = Object.assign({}, old.clock, { stale: true }); }
        else if (old.pages[e.key]) fresh.pages[e.key] = Object.assign({}, old.pages[e.key], { stale: true });
      }
      fresh.party = old.party || [];
      fresh.source = 'refresh';
      snap = fresh;
      note = store.set(CACHE_KEY, JSON.stringify(snap)) ? '' : 'Could not cache in browser storage';
      if (snap.clock && !snap.clock.stale) store.set(CLOCK_KEY, JSON.stringify(snap.clock));
      if (fresh.errors.length) note = [note, `${fresh.errors.length} source(s) failed`].filter(Boolean).join('; ');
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

  const clockLine = (c) => esc(`${c.festival === null ? 'festival unknown' : `festival in ${c.festival}`}, ${c.time}, “${c.day}”`);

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
```

- [ ] **Step 4: Check the page loads and has no syntax errors**

Run (from the repo root): `node --check hud/app.js && node --check hud/sources.js && npm --prefix hud test`
Expected: no output from `--check`; tests PASS (58).

- [ ] **Step 5: Verify in Chrome on Jupiter**

Open `file:///E:/data/projects/brackenwall/hud/index.html` in Chrome. This can be done with claude-in-chrome; load its tools first, and do not use a tab Ian already has open. Check each of these, and fix any that fail before committing:
1. The status bar reads "Snapshot <date/time>" and the console shows no errors (`read_console_messages`).
2. **Resume:** "What happened — Agnes…" and "Resume checklist…" render with text, lists and tables, and each has a working "Notion ↗" link.
3. **Party:** two rows, Merriweather (Dwarf, Ranger 5, 34) and the cleric (Elf, Cleric 5, 40), plus the Overview and Edrin Hale sections.
4. **People & Places:** about 14 person cards and 3 place cards. Typing `voss` narrows the list. `/` focuses search and Esc clears it. The "Steven" card and the panel top both show the Stephen note.
5. Keys `1`–`6` switch panels.
6. No section shows "Section not found".

- [ ] **Step 6: Commit**

```bash
git add hud/index.html hud/style.css hud/app.js
git commit -m "clyde: hud page with resume, party and people panels"
```

---

### Task 11: Clues and History panels

Both are config plus `groupsHtml`, already written. This task only verifies them.

- [ ] **Step 1: Verify in Chrome** (same page)
  - **Clues** shows two groups. "Played: evidence…" has a gold border. "DM-only truth…" has four red-bordered sections: Ian’s premise, The mayor’s scheme, Optional clue network and Discovery rules.
  - **History** shows the whole Story So Far page under "Confirmed". The "Warehouse and workshop — DM prep" section is dashed under "Prep — not yet played".
  - Nothing shows "Section not found".
- [ ] **Step 2:** If anything is wrong, fix `hud/sources.js` or `hud/app.js`, re-run `npm test`, and commit with `clyde: hud clues and history fixes`. If nothing changed, there is nothing to commit.

---

### Task 12: Token and Refresh in the browser

- [ ] **Step 1: Refresh with no token.** Press Refresh. Expected: the Token dialog opens and says "Paste the Notion token, then press Refresh again."
- [ ] **Step 2: Ian pastes the token.** Ask Ian to paste it into the Token dialog himself. Never type or print the token from `.env`. Expected: the status shows "Token saved in this browser".
- [ ] **Step 3: Refresh.** Expected:
  - The status counts calls up during the refresh, then reads "Refreshed <time>".
  - The panels redraw.
  - Record how long the refresh takes, using a stopwatch or the console: `performance.now()` around a click is fine.
- [ ] **Step 4: Check CORS.** If Refresh fails with a network or CORS error, check `read_network_requests`. The design verified the preflight on 2026-11-22, but not from a `file://` origin with a real token. If it fails, stop and report to Ian; do not add a proxy.
- [ ] **Step 5: Check a failed refresh.** Use DevTools Network → Offline, then press Refresh. Expected: "Offline — showing last good data", and the data is unchanged.
- [ ] **Step 6: Check the cache.** Reload the page. Expected: the status still reads "Refreshed <time>", taken from the cache, not "Snapshot".
- [ ] **Step 7:** Fix any problem in `hud/app.js`, run `npm test`, and commit as `clyde: hud refresh fixes`. If nothing changed, there is nothing to commit.

---

### Task 13: Time panel and live clock write-back

- [ ] **Step 1: Read-only view.** Open Time (key `2`). Expected:
  - The panel shows festival "6 days", time "Night", the in-world day text, and a link to the clock table.
  - Under "Run Sheet says", the panel shows the sentence "The festival was six days away…" with "Matches the clock."
- [ ] **Step 2: Disabled states.**
  - In DevTools, go offline. Expected: both buttons are disabled with "Offline — not saved". Go back online.
  - Forget the token. Expected: the buttons are disabled with "No token…". Ian re-pastes it.
- [ ] **Step 3: Conflict path.**
  1. Before you edit anything, note the original clock values: day text, time and festival.
  2. Press "Advance day…". The dialog should show festival 5 and Morning, with "Will record: Advanced one day (HUD): festival 6 → 5, Night → Morning".
  3. While the dialog is open, change `Last change` on the clock row in Notion, either with the Notion MCP or by asking Ian. For example, append " (conflict test)".
  4. Press Save. Expected: the yellow conflict banner appears, shows both values, and nothing is written. Confirm in Notion that festival is still 6.
  5. Press "Use Notion’s values".
- [ ] **Step 4: Save path.** Press "Advance day…" again, then Save. Expected:
  - The dialog closes and the status says "Clock saved to Notion ✓".
  - The panel shows 5 and Morning.
  - Under "Run Sheet says", a yellow "Differs from the clock (5)" note appears. This is correct; it is the mismatch the design wants flagged.
  - In Notion, the row has the new values and Last change.
- [ ] **Step 5: Restore the real values.** Press "Edit…" and set the original values back, using the values noted in Step 3. Save.
  - Expected: "Saved". In Notion the row reads Night and 6 again, and Last change reads "Set by HUD: festival 5 → 6, Morning → Night".
  - Then, through the Notion MCP, set `Last change` to "HUD write test by Clyde <date>; values restored to the seeded state." This keeps the record honest.
- [ ] **Step 6: Reload survives.** Reload the page. Expected: the Time panel shows the restored values, taken from the saved clock in browser storage.
- [ ] **Step 7:** Fix any problem, run `npm test`, and commit as `clyde: hud clock write-back fixes`. If nothing changed, there is nothing to commit.

---

### Task 14: Docs and handoff

**Files:**
- Modify: `hud/README.md`
- Modify: `docs/2026-11-22-dm-hud-design.md` (the "Verified so far" and "How it works" sections)
- Modify: `.env.example`
- Modify: `README.md` (one link)

- [ ] **Step 1: Replace `hud/README.md`** with the usage text:

```markdown
# Brackenwall DM HUD

DM-only reference for running Brackenwall. Design: [../docs/2026-11-22-dm-hud-design.md](../docs/2026-11-22-dm-hud-design.md).
Build plan: [../docs/2026-11-28-dm-hud-v1-plan.md](../docs/2026-11-28-dm-hud-v1-plan.md).

## Use

- Open `index.html` in Chrome (double-click). No server needed.
- Keys: `1`–`6` panels, `/` search people and places, `Esc` clear search.
- **Refresh** pulls the source pages from Notion. It needs the token, pasted once with **Token**;
  it is stored in this Chrome's local storage, which all `file://` pages in this Chrome share.
- **Time → Advance day / Edit** saves the campaign clock to Notion. It checks for changes made
  in Notion first and shows "Saved" only after reading the row back. It is the HUD's only write.

## Build the snapshot (Jupiter)

    cd hud && npm run snapshot

Writes `data/snapshot.js` (git-ignored, DM-only) from Notion and `../dnd_beyond_exports/`, and
prints every panel slice as `ok` or `MISSING`. A `MISSING` line means a Notion heading changed;
update the heading in `sources.js`.

## Test

    cd hud && npm test

## Where things are

- `sources.js`: source pages, which heading sections make each panel, known conflicts.
- `lib/`: shared by Node and the browser. `notion.js` refuses any write except the clock row.
- `app.js`: the page.
```

- [ ] **Step 2: Update the design doc.**
  - In "How it works", replace "Both read the page list in `hud/sources.json`" with: "Both read the page list in `hud/sources.js` (a script, not JSON, because Chrome cannot fetch local JSON from `file://`)".
  - In "Verified so far", add the dated results from Tasks 9, 12 and 13: snapshot time, refresh time, the Chrome `file://` result, and the write-back result.
  - Change the status line to "Status: APPROVED rev 2. v1 built <date>; Callisto test pending."

- [ ] **Step 3: Update `.env.example`** to:

```
# Copy to .env (git-ignored) and fill in locally. Never commit real values.
# Token for the "brackenwall" Notion integration, used by hud/scripts/build-snapshot.js.
# It has read + update. The HUD's code writes only to the campaign clock row.
NOTION_TOKEN=
```

- [ ] **Step 4:** In `README.md`, change the HUD link label from "DM HUD design (draft)" to "DM HUD: [hud/](hud/) · [design](docs/2026-11-22-dm-hud-design.md)".

- [ ] **Step 5: Final check**

Run: `npm --prefix hud test && git status --short`
Expected: tests PASS, and `hud/data/snapshot.js`, `.env` and Codex's asset files are not staged.

- [ ] **Step 6: Commit and push**

```bash
git add hud/README.md docs/2026-11-22-dm-hud-design.md .env.example README.md
git commit -m "clyde: hud v1 docs and verification results"
git pull --rebase --autostash && git push
```

`--autostash` protects Codex's uncommitted asset files during the rebase. Never stage them.

- [ ] **Step 7: Hand off.** Report to Ian with:
  - what is verified and what is not (the Callisto test is still pending);
  - the refresh time;
  - a draft Comms note to Noti saying the HUD now reads and writes the clock row, and that the Run Sheet countdown sentence will show as "differs" until she points it at the clock.

  Post the Comms note only with Ian's go-ahead.
