# Discovery Tracker (Slice 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A web app on Ian's table laptop that shows a plotline's discoveries and saves which have been learned, when, and any notes.

**Architecture:** A new SvelteKit app in `app/`, served locally. The outline is read from a text file; ticks and notes live in a SQLite database on the laptop, copied to a USB stick. All rules sit in plain JavaScript modules tested with `node --test`; the page and two JSON endpoints are thin.

**Tech Stack:** Node 24 (`node:sqlite`, `node:test`), SvelteKit 3.5.0, Svelte 5.60.2, `@sveltejs/adapter-node` 6.0.6, `@sveltejs/vite-plugin-svelte` 7.3.3, Vite 8.4.1. Plain JavaScript, no TypeScript, no other dependencies.

**Spec:** [docs/2026-12-04-table-app-design.md](2026-12-04-table-app-design.md). Slice 1 only.

## Global Constraints

- All new code is in `app/`. `hud/` and `assets/` are not changed.
- **No Notion reading or writing, no token, no End session button** (nothing to send until slice 2).
- Works with no internet; no script, style or font loads from outside.
- The server listens on `127.0.0.1` only, port `4850`.
- Nothing unlocks, advances or moves because of a tick. Only Ian moves the current layer. No dialog or question blocks him.
- A new session starts on a change made **more than 12 hours** after the previous change; it is dated by its first change, in local time.
- The database is never committed (`app/data/`). The repo is public: no tokens.
- SvelteKit 3: configuration lives in `vite.config.js` (no `svelte.config.js`), `package.json` has `"type": "module"` and `"imports": {"#lib/*": "./src/lib/*"}`, use `Response.json()` (not `json()`).
- Modules under `src/lib/` import each other by relative path with `.js`, so `node --test` loads them without Vite.
- Commits are small, prefixed `clyde:`, end with the session's attribution line; `git pull --rebase` before pushing to `main`.

## Review Focus

1. A page left open overnight, then typed into: the new session gets only the new words; yesterday's note is untouched and not duplicated. (Task 2)
2. The outline section pasted from Notion: escaped brackets `\[HM-04\]`, `<b>` bold, `-` bullets, CRLF, a byte-order mark. (Task 1)
3. The outline file saved broken or deleted after ticks exist: the last good outline stays on screen with the problem named; nothing is lost. (Task 3)
4. The server stopped while Ian ticks: the page says **not saved**, retries in order, and never shows an unsaved tick as saved. (Task 4)
5. The USB stick pulled mid-copy or read-only: the previous good copy survives, the app keeps working, the header says the copy failed. (Task 5)

## Files

| File in `app/` | Responsibility |
| --- | --- |
| `outline/active.md` | The active plotline section, in the Notion format |
| `src/lib/outline.js` | Text → outline, or a list of problems |
| `src/lib/server/store.js` | SQLite: sessions, marks, session rules, copying |
| `src/lib/view.js` | Outline + stored data → what the page shows |
| `src/lib/server/tracker.js` | Reads the outline file, keeps the last good copy, applies actions |
| `src/lib/saver.js` | Browser-side saving: debounce, order, retry |
| `src/lib/server/backup.js` | USB copy |
| `src/lib/server/app.js` | One tracker and backup per server, from environment settings |
| `src/routes/+page.server.js`, `+page.svelte` | The screen |
| `src/routes/api/state/+server.js`, `api/action/+server.js` | JSON endpoints |
| `scripts/smoke.mjs`, `scripts/install.sh` | Built-app check; Callisto install |

---

### Task 1: App skeleton and the outline reader

**Files:**
- Create: `app/package.json`, `app/vite.config.js`, `app/src/app.html`, `app/src/routes/+page.svelte` (placeholder heading), `app/src/lib/outline.js`, `app/outline/active.md`
- Modify: `.gitignore` (add `app/data/`, `app/build/`, `app/.svelte-kit/`), `AGENTS.md`
- Test: `app/test/outline.test.js`

**Interfaces:**
- Produces: `parseOutline(text: string) → {ok: true, outline: Outline} | {ok: false, problems: string[]}` where `Outline = {title: string, layers: [{id, title, discoveries: [{id, label, detail}]}]}`.

- [ ] **Step 1: Create the skeleton.** `package.json`: name `brackenwall-app`, private, the `type` and `imports` fields above, the exact versions above as `devDependencies`, `engines.node >=24`, scripts `dev` = `vite dev --host 127.0.0.1 --port 4850`, `build` = `vite build`, `start` = `node build/index.js`, `test` = `node --test "test/*.test.js"`, `smoke` = `node scripts/smoke.mjs`. `vite.config.js`:

```js
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
export default defineConfig({ plugins: [sveltekit({ adapter: adapter() })] });
```

- [ ] **Step 2: Check it builds.** Run in `app/`: `npm install && npm run build`. Expected: ends `Using @sveltejs/adapter-node` … `done`; `build/index.js` exists.

- [ ] **Step 3: Write `app/outline/active.md`.** Fetch the Mystery Spine (`577fe8ecae8f8252bf1601ea94fe2330`) and copy its current "Active plot outline" layers, since Ian and Noti are editing discoveries. First line `# The Hermit & the Mayor`, then `## Active plot outline — keep this at the table`. Number layers `HM-L1`… and discoveries `HM-01`… in page order, unless Noti has replied in the table design thread (`428fe8ecae8f8120a66cdc062d7167d2`) with different IDs. As of 2026-12-04 the nine labels were: Abduction, Witness, Cart 4 / When, Where, How to stop a point / His order, Garrick's account, Direct observation.

- [ ] **Step 4: Write the failing tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseOutline } from '../src/lib/outline.js';

const GOOD = `# Plot
## Active plot outline — keep this at the table
<b>DM only.</b> Intro text.
### [HM-L1] First layer
1. [HM-01] **Abduction:** Saw it happen.
2. [HM-02] **Witness:** Named him.
   Second line of detail.
<b>Run the clues loosely.</b> Not a discovery.
### Festival finale
- **Before the bell:** ignored.
## Ian's premise
- [HM-99] **Outside:** ignored.
`;
const ids = (o) => o.layers.map((l) => [l.id, l.discoveries.map((d) => d.id)]);
const problems = (t) => { const r = parseOutline(t); assert.equal(r.ok, false); return r.problems.join('\n'); };

test('reads only layers and discoveries from the section', () => {
  const r = parseOutline(GOOD);
  assert.equal(r.ok, true);
  assert.equal(r.outline.title, 'Plot');
  assert.deepEqual(ids(r.outline), [['HM-L1', ['HM-01', 'HM-02']]]);
  assert.deepEqual(r.outline.layers[0].discoveries[1], { id: 'HM-02', label: 'Witness', detail: 'Named him. Second line of detail.' });
});
test('accepts a section pasted from Notion', () => {
  const pasted = '\uFEFF' + GOOD.replaceAll('[HM-', '\\[HM-').replace(/(HM-L?\d+)\]/g, '$1\\]')
    .replace('**Abduction:**', '<b>Abduction:</b>').replace('1. ', '- ').replaceAll('\n', '\r\n');
  assert.deepEqual(parseOutline(pasted), parseOutline(GOOD));
});
test('names each problem', () => {
  assert.match(problems(GOOD.replace('[HM-02]', '[HM-01]')), /HM-01.*more than once/);
  assert.match(problems(GOOD.replace('[HM-02] ', '')), /HM-L1.*no ID.*Witness/);
  assert.match(problems(GOOD.replace('**Abduction:**', 'Abduction:')), /HM-01.*no bold label/);
  assert.match(problems('# Plot\nnothing here'), /no "Active plot outline" section/i);
  assert.match(problems('## Active plot outline\ntext only'), /no layers/i);
});
test('the committed outline parses', () => {
  const r = parseOutline(readFileSync(new URL('../outline/active.md', import.meta.url), 'utf8'));
  assert.equal(r.ok, true, r.problems?.join('\n'));
});
```

- [ ] **Step 5: Run to verify they fail.** `npm test`. Expected: FAIL, cannot find `outline.js`.

- [ ] **Step 6: Implement `parseOutline`.** Strip BOM and `\r`, turn `\[` `\]` into brackets. Section: from the first `## ` heading starting "Active plot outline" (any case) to the next `#` or `##` heading. Layer: `### [XX-L<n>] title`; any other `###` closes the layer. Discovery: an unindented list item (`1.`, `-`, `*`) starting `[XX-<2+ digits>]`, then a bold label (`**…**` or `<b>…</b>`, trailing colon removed); indented following lines join the detail. Prefix `XX` is 2–6 capitals. Collect all problems rather than stopping at the first. Title: first `# ` line, else `Discoveries`.

- [ ] **Step 7: Update `AGENTS.md`.** Add `app/  Clyde-owned: the table app (SvelteKit)` to Layout and `app/` to Clyde's ownership row; note that Codex will own the map code inside it when the map slice is designed; limit contract 5 ("opens from the folder with no server") to `hud/` and the atlas.

- [ ] **Step 8: Run** `npm test && npm run build`. Expected: 4 tests pass, build succeeds. **Commit** `clyde: table app skeleton and outline reader` (include `package-lock.json`).

### Task 2: The store: sessions, ticks and notes

**Files:**
- Create: `app/src/lib/server/store.js`
- Test: `app/test/store.test.js`

**Interfaces:**
- Produces: `openStore(file: string, {now = Date.now} = {})` returning:
  `isSetupDone()`, `finishSetup()`, `setFound(discoveryId, found: boolean)`, `setNote(discoveryId, text, seenSession: string|null)`, `setSessionNote(text, seenSession)`, `setCurrentLayer(layerId)`, `writableSession(): string|null`, `rememberLabels([{id, label}])`, `getMeta(key): string|null`, `setMeta(key, value)`, `copyTo(file)`, `close()`, and
  `snapshot() → {setupDone, currentLayer, writable, labels: {id: label}, sessions: [{id, date: string|null, note, currentLayer}], marks: [{sessionId, discoveryId, found: boolean|null, note}]}`, sessions oldest first.

Rules the body must follow:
- Until `finishSetup()`, everything goes to session `before-tracking` (date `null`, always oldest); moving the layer creates nothing.
- Afterwards the writable session is the latest one if `now - lastChange <= 12 h` (a clock gone backwards counts as within), else `null`; the next change creates one with id `YYYY-MM-DD`, then `…b`, `…c`.
- A call that changes nothing neither creates nor extends a session.
- `setFound` stores the session's **net** result: equal to the state before this session → `found = null`. A mark with `found = null` and an empty or blank note is deleted. State = the latest session whose `found` is not null.
- Stale note: if `seenSession` is set and differs from the target session, and the text starts with that session's stored note, store only the remainder (leading space trimmed).
- `PRAGMA synchronous = FULL`. `copyTo` uses `VACUUM INTO ?`.

- [ ] **Step 1: Write the failing tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/lib/server/store.js';

const H = 3_600_000;
function make(file = ':memory:') {
  const clock = { t: new Date(2026, 11, 5, 19, 0).getTime() };
  return { clock, s: openStore(file, { now: () => clock.t }) };
}
const ready = () => { const m = make(); m.s.finishSetup(); return m; };
const mark = (s, session, id) => s.snapshot().marks.find((m) => m.sessionId === session && m.discoveryId === id);

test('setup ticks are before tracking', () => {
  const { s } = make();
  s.setFound('HM-01', true);
  assert.equal(s.writableSession(), 'before-tracking');
  assert.equal(mark(s, 'before-tracking', 'HM-01').found, true);
});
test('a game past midnight is one session; more than 12 hours starts another', () => {
  const { s, clock } = ready();
  s.setFound('HM-04', true);
  clock.t += 6 * H; s.setFound('HM-05', true);
  assert.equal(s.writableSession(), '2026-12-05');
  clock.t += 12 * H; assert.equal(s.writableSession(), '2026-12-05');
  clock.t += 1; assert.equal(s.writableSession(), null);
  s.setFound('HM-06', true);
  assert.equal(s.writableSession(), '2026-12-06');
});
test('two sessions on one date, and a clock set back', () => {
  const { s, clock } = make(); s.finishSetup();
  clock.t = new Date(2026, 11, 7, 0, 30).getTime(); s.setFound('HM-01', true);
  clock.t -= 2 * H; assert.equal(s.writableSession(), '2026-12-07');
  clock.t = new Date(2026, 11, 7, 20, 0).getTime(); s.setFound('HM-02', true);
  assert.equal(s.writableSession(), '2026-12-07b');
});
test('stores the net result of a session', () => {
  const { s, clock } = ready();
  s.setFound('HM-04', true); s.setFound('HM-04', false);
  assert.equal(mark(s, '2026-12-05', 'HM-04'), undefined);
  s.setFound('HM-05', true); clock.t += 24 * H; s.setFound('HM-05', false);
  assert.equal(mark(s, '2026-12-06', 'HM-05').found, false);
  assert.equal(mark(s, '2026-12-05', 'HM-05').found, true);
});
test('no-op calls create no session', () => {
  const { s } = ready();
  s.setFound('HM-04', false); s.setNote('HM-04', '  ', null); s.setSessionNote('', null);
  assert.equal(s.writableSession(), null);
});
test('typing in a page left open overnight keeps only the new words', () => {
  const { s, clock } = ready();
  s.setNote('HM-06', 'asked about the cistern', null);
  s.setSessionNote('burned the office', null);
  clock.t += 20 * H;
  s.setNote('HM-06', 'asked about the cistern', '2026-12-05');
  assert.equal(s.writableSession(), null);
  s.setNote('HM-06', 'asked about the cistern and the shelter', '2026-12-05');
  s.setNote('HM-06', 'asked about the cistern and the shelter too', '2026-12-05');
  s.setSessionNote('burned the office\nfled', '2026-12-05');
  assert.equal(mark(s, '2026-12-05', 'HM-06').note, 'asked about the cistern');
  assert.equal(mark(s, '2026-12-06', 'HM-06').note, 'and the shelter too');
  assert.deepEqual(s.snapshot().sessions.filter((x) => x.date).map((x) => x.note), ['burned the office', 'fled']);
});
test('data survives reopening and copying', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bw-'));
  const a = make(join(dir, 'a.db')); a.s.finishSetup(); a.s.setFound('HM-04', true); a.s.setCurrentLayer('HM-L2');
  a.s.copyTo(join(dir, 'copy.db')); a.s.close();
  for (const f of ['a.db', 'copy.db']) {
    const snap = make(join(dir, f)).s.snapshot();
    assert.equal(snap.currentLayer, 'HM-L2');
    assert.equal(snap.marks[0].discoveryId, 'HM-04');
  }
});
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, cannot find `store.js`.
- [ ] **Step 3: Implement `openStore`** with tables for sessions, marks (key: session + discovery), labels and meta. Each public change is one transaction. `currentLayer` is kept in meta and also stamped on the session being changed (slice 2 sends it).
- [ ] **Step 4: Run** `npm test`. Expected: PASS. **Commit** `clyde: table app store for sessions, ticks and notes`.

### Task 3: View and tracker

**Files:**
- Create: `app/src/lib/view.js`, `app/src/lib/server/tracker.js`
- Test: `app/test/tracker.test.js`

**Interfaces:**
- Consumes: `parseOutline` (Task 1), `openStore` (Task 2).
- Produces: `buildView(outline, snapshot) → View`:
  `{title, setupDone, writable, sessionLabel: string|null, changes: number, sessionNote, earlierSessionNotes: [{label, text}], layers: [{id, title, current, found, total, discoveries: [{id, label, detail, found, foundIn: string|null, note, earlierNotes: [{label, text}]}]}], orphans: [{id, label, found, foundIn, earlierNotes}]}`
- Produces: `createTracker({dbFile, outlineFile, now}) → {view(), reload(), act(action), store, close()}`; `view`, `reload` and `act` return `View & {problems: string[]}`. Exports `class BadAction extends Error`.
- `Action`: `{type:'found', id, found}` · `{type:'note', id, text, session}` · `{type:'sessionNote', text, session}` · `{type:'currentLayer', id}` · `{type:'finishSetup'}` · `{type:'refresh'}`

View rules: session labels are `before tracking`, `Dec 5`, `Dec 5 (2)`. `note` is the writable session's; `earlierNotes` are all others, oldest first. `changes` counts the writable session's marks plus one for a session note. Orphans are stored IDs missing from the outline **whose prefix the outline uses** (an old plotline's ticks stay hidden), shown with their remembered label and all notes.

- [ ] **Step 1: Write the failing tests.** Helper: a temp directory, an outline file with layers `HM-L1` (HM-01 Abduction, HM-02 Witness) and `HM-L2` (HM-04 When), and a fake clock starting 2026-12-05 19:00 local.

| Test | Assertions |
| --- | --- |
| `shows what was found and when` | setup: tick HM-01, `finishSetup`; tick HM-04 with note `clerk`; advance 7 days → HM-01 `foundIn 'before tracking'`; HM-04 `found true`, `foundIn 'Dec 5'`, `note ''`, `earlierNotes [{label:'Dec 5', text:'clerk'}]`; `writable null`; layer `HM-L2` counts `found 1, total 1` |
| `only Ian moves the current layer` | ticking every discovery leaves all `current false`; `currentLayer HM-L2` makes only that layer current |
| `rename and reorder keep ticks` | rewrite the file with labels changed and discoveries swapped, `refresh` → same IDs still found |
| `removed discovery is listed` | remove HM-02 after ticking it, `refresh` → `orphans[0]` is `{id:'HM-02', label:'Witness', found:true}`; replacing the whole file with prefix `ZZ` → `orphans []` |
| `broken or missing file keeps the last good outline` | duplicate an ID, `refresh` → `problems` non-empty, layers unchanged, tick still works; delete the file, close, create a new tracker on the same db → same layers, a problem naming the file |
| `rejects bad actions` | unknown discovery, unknown layer, unknown type, non-string note each `assert.throws(…, BadAction)` and the snapshot is unchanged |

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, cannot find `tracker.js`.
- [ ] **Step 3: Implement** both. The tracker calls `reload()` on creation; a good parse saves the text under meta `outline` and remembers labels; a failed read or parse keeps the saved text. With none ever saved, the view has no layers and names the problem.
- [ ] **Step 4: Run** `npm test`. Expected: PASS. **Commit** `clyde: table app tracker and view`.

### Task 4: The screen and endpoints

**Files:**
- Create: `app/src/lib/saver.js`, `app/src/lib/server/app.js`, `app/src/routes/+page.server.js`, `app/src/routes/api/state/+server.js`, `app/src/routes/api/action/+server.js`, `app/scripts/smoke.mjs`
- Modify: `app/src/routes/+page.svelte`
- Test: `app/test/saver.test.js`

**Interfaces:**
- Consumes: `createTracker`, `BadAction`, `Action`, `View` (Task 3).
- Produces: `createSaver({send, delay = 500, retryDelay = 3000, onStatus}) → {now(action), later(key, action), pending(key): boolean, flush(): Promise<void>}`. `send(action)` is async; a rejection with `err.permanent` is dropped and reported, any other is retried. `onStatus('saving'|'saved'|'failed', message?)`.
- Produces: `getApp() → {view(), reload(), act(action)}` in `app.js`, creating one tracker on first use from `BW_DATA_DIR` (default `data`, database `tracker.db`) and `BW_OUTLINE` (default `outline/active.md`), both relative to the working directory.
- `GET /api/state` → 200 view. `POST /api/action` → 415 unless the content type is `application/json` (SvelteKit's own check does not cover JSON; requiring it makes another website need a preflight it will not get); 400 `{error}` on bad JSON or `BadAction`; else 200 view.

- [ ] **Step 1: Write the failing saver tests**

| Test | Assertions |
| --- | --- |
| `debounces, newest text wins` | three `later('n', …)` within the delay → one send with the third |
| `keeps order and retries until saved` | `send` fails twice, then works; `now(a)`, `now(b)` → successful sends are `[a, b]`; statuses include `failed` and end `saved`; never `saved` while one is unsent |
| `drops a refused action` | permanent error on `a` → `b` still sends; status reports the message |
| `pending and flush` | `pending('n')` true after `later`, false after `await flush()` |

- [ ] **Step 2: Run** `npm test`. Expected: FAIL. **Step 3: Implement `createSaver`.** **Step 4: Run** `npm test`. Expected: PASS.

- [ ] **Step 5: Implement `app.js` and the routes.** The page's `load` calls `reload()` through `getApp()`, so opening the page rereads the outline.

- [ ] **Step 6: Build the screen** to the spec's sketch. Exact behaviour:
  - Header: `Discoveries · <title>`; `<sessionLabel> · <n> changes`, or `No changes this session`; save state `Saved` / `Saving…` / a red banner `NOT SAVED — is the app still running? Retrying.`; **Refresh**.
  - Layers in order with `found/total`; the current one (or the first, if none) open and marked `● current`; others open on click and have **make current**.
  - A checkbox per discovery with label, detail, `foundIn`, earlier notes (read-only) and a `+ note` field. A box shows the server's state, never an unsaved guess.
  - Session note field, and **No longer in the outline** (read-only) when there are orphans.
  - Before setup is done: `Tick what the party already knows.` and **Done setting up**; no session note.
  - Outline problems in a banner above the layers.
  - Note fields use `saver.later`; ticks and buttons use `saver.now`; flush on blur and `pagehide`; send with `fetch(..., {keepalive: true})`; 4xx errors are permanent.
  - Each note field remembers the `writable` session it was loaded with and sends it as `session`. Replace a field's text and session from the server only when it is not focused and has nothing pending.
  - Refetch `/api/state` every 60 s and when the page becomes visible.

- [ ] **Step 7: Write `scripts/smoke.mjs`.** Start `build/index.js` with `HOST=127.0.0.1`, a free port and a temp `BW_DATA_DIR`; assert: page 200 containing an outline label; `finishSetup` then `found HM-01` → state shows it; a `text/plain` post → 415 or 403 and nothing changes; kill the process hard (`SIGKILL`), restart, state still shows the tick. Print `smoke ok`; always stop the server.

- [ ] **Step 8: Run** `npm test && npm run build && npm run smoke`. Expected: all pass, `smoke ok`.

- [ ] **Step 9: Check the screen in a browser** (`npm run dev` with a temp `BW_DATA_DIR`): setup, tick, note, make current, reload; stop the server, tick, see the red banner, restart, see `Saved`. No requests leave `127.0.0.1`. **Commit** `clyde: table app discovery screen`.

### Task 5: USB copy

**Files:**
- Create: `app/src/lib/server/backup.js`
- Modify: `app/src/lib/server/app.js`, `app/src/routes/+page.svelte`
- Test: `app/test/backup.test.js`

**Interfaces:**
- Consumes: `store.copyTo`, `store.getMeta/setMeta` (Task 2).
- Produces: `findBackupDir(roots: string[]): string|null` (first `<root>/<mount>/brackenwall-backup` directory, in sorted order; unreadable roots skipped); `createBackup({store, roots, now}) → {run(), status(): {present, at: number|null, error: string|null}}`.
- Views from `getApp()` gain `backup: status()`.

`run()` never throws: remove a leftover `tracker.db.tmp`, `copyTo` it, rename it over `tracker.db`; record `at` in meta `lastBackupAt`. Roots come from `BW_BACKUP_ROOTS` (split on `path.delimiter`), default `/media/$USER` and `/run/media/$USER`. `app.js` runs it at start, every 30 s (unref'd) and just after each action, never two at once.

- [ ] **Step 1: Write the failing tests** using temp directories as roots.

| Test | Assertions |
| --- | --- |
| `no stick` | `present false`, `at null`, `error null`; a missing root is fine |
| `copies to the marked stick` | `usb/brackenwall-backup/tracker.db` opens with `openStore` and has the tick; no `.tmp` left; a stick without the folder is ignored |
| `a failed copy keeps the good one` | after one good run, a `store` whose `copyTo` writes half a file then throws → `error` set, `at` unchanged, old `tracker.db` still opens with the tick, and the next good run clears `error` |
| `stick removed` | delete the mount directory → `present false`, `at` keeps the last time |

- [ ] **Step 2: Run** `npm test`. Expected: FAIL. **Step 3: Implement**, and add to the header: `USB copy 7:42 PM`, `No USB stick (last copy …)`, or `USB copy failed: <error>`.
- [ ] **Step 4: Run** `npm test && npm run build && npm run smoke`. Expected: PASS. **Commit** `clyde: table app USB copy`.

### Task 6: Install on Callisto and hand over

**Files:**
- Create: `app/scripts/install.sh`, `app/README.md`
- Modify: `README.md` (one line pointing to `app/`)

**Interfaces:**
- Consumes: the built app (`build/index.js`) and its `BW_*` settings.

- [ ] **Step 1: Write `install.sh`** (bash, `set -euo pipefail`, safe to rerun): require Node ≥ 24; `npm ci && npm run build`; write `~/.config/systemd/user/brackenwall.service` (absolute `node` path from `command -v node`, `WorkingDirectory` = `app/`, `HOST=127.0.0.1`, `PORT=4850`, `ORIGIN=http://127.0.0.1:4850`, `Restart=on-failure`); `systemctl --user daemon-reload`, `enable`, `restart`; write `~/.local/share/applications/brackenwall.desktop` named **Brackenwall** running `xdg-open http://127.0.0.1:4850`.
- [ ] **Step 2: Write `app/README.md`:** install; update (`git pull`, rerun `install.sh`); mark a USB stick (create the folder `brackenwall-backup` on it); restore (stop the service, copy the stick's `tracker.db` over `app/data/tracker.db`, remove any `tracker.db-journal`, start); change the outline (edit `outline/active.md`, press Refresh; IDs never change or get reused).
- [ ] **Step 3: Check** `bash -n app/scripts/install.sh`, then `npm test && npm run build && npm run smoke` once more. Expected: clean.
- [ ] **Step 4: Check the IDs** against Noti's latest reply in the table design thread. If Noti has changed them, update `outline/active.md` and rerun the tests. If Noti has not replied, tell Ian that ticks made before agreement may need re-keying.
- [ ] **Step 5: Commit and push** `clyde: table app install for Callisto`; post the "tell the team" note in Juno Comms.
- [ ] **Step 6: Callisto checks**, run there by Ian or Claude (not verifiable from Jupiter): `install.sh` succeeds; after a fresh login the Brackenwall icon opens the app; with Wi-Fi off it works; `systemctl --user kill -s SIGKILL brackenwall` mid-use brings it back with every tick; a marked stick gets a copy and unplugging it is harmless; **Done setting up** is pressed only after Ian has ticked what the party knows. Report which passed.
