// The server's shared state: the app database (accounts, sign-ins, events), the content, and the
// live-update hub. One per running server, configured from the environment:
//   BW_DATA_DIR     where brackenwall.db lives (default data/)
//   BW_CONTENT_DIR  the content folder (default ../content)
//   BW_DM_PASSWORD  the DM login (the DM account is made or updated from it on start)
//   BW_OPEN_DISPLAY 0 puts the table display behind the DM login (default: open)
//   BW_EXPORTS_DIR  the D&D Beyond exports (default ../dnd_beyond_exports)
//   BW_OPEN_PLAY    0 puts the players' view behind a sign-in, a player's or the DM's (default: open)
//   BW_PUBLIC       1 when the app is on a public address behind HTTPS: the display and the players'
//                   view need a sign-in unless set open, and player passwords need 8 characters
//   BW_API_KEYS     keys for /api/v1, as name:key,name:key (default: none, so only the DM can use it)
//   BW_SAMPLES      1 also loads content/samples/, to try the tools on the sample crawl
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkContent } from '../content/checks.js';
import { loadContent } from '../content/load.js';
import { openApiKeys } from './api-keys.js';
import { openAuth } from './auth.js';
import { characterExport, characterList } from './characters.js';
import { openEvents } from './events.js';
import { partyFrom, readExports } from './party.js';
import { subIds } from './binder.js';

export function createCore({ dataDir, contentDir, exportsDir = null, dmPassword, openDisplay = true, openPlay = true, minPassword = 4, apiKeys = '', samples = false, now = Date.now }) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(resolve(dataDir, 'brackenwall.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
  const auth = openAuth(db, { now, minPassword });
  const events = openEvents(db, { now });
  auth.ensureDm(dmPassword);
  const keys = openApiKeys(apiKeys);
  for (const p of keys.problems) console.warn(p);

  // Content: the last copy that passed check-content keeps serving if a later edit breaks it.
  let content = null;
  let subs = new Map();
  let contentReport = { errors: [], warnings: [], loadedAt: null };
  function reloadContent() {
    const loaded = loadContent(contentDir, { samples });
    const checked = loaded.errors.length ? { errors: [], warnings: [] } : checkContent(loaded);
    const errors = [...loaded.errors, ...checked.errors];
    if (!errors.length) { content = loaded; subs = subIds(loaded); }
    contentReport = { errors, warnings: checked.warnings, loadedAt: errors.length ? contentReport.loadedAt : now(),
      files: loaded.files.length, records: loaded.index.size, keptOld: Boolean(errors.length && content) };
    return contentReport;
  }
  // The party: PC records in content, numbers from the newest D&D Beyond export of each.
  let exports = { byId: new Map(), problems: [] };
  const reloadExports = () => { exports = exportsDir ? readExports(exportsDir) : exports; };
  try { reloadExports(); } catch (e) { exports = { byId: new Map(), problems: [e.message] }; }

  try { reloadContent(); } catch (e) { contentReport = { errors: [`Cannot read ${contentDir}: ${e.message}`], warnings: [], loadedAt: null }; }

  const ctx = () => ({
    known: (id) => !content || content.index.has(id) || subs.has(id),
    name: (id) => { const r = content?.index.get(id)?.record; return r?.name ?? r?.title ?? subs.get(id) ?? id; },
  });

  // Live updates: each listener is called with the new sequence number after any change.
  const listeners = new Set();
  const changed = () => { const seq = events.seq(); for (const fn of listeners) { try { fn(seq); } catch {} } };

  return {
    auth, events, openDisplay, openPlay,
    content: () => content,
    contentReport: () => contentReport,
    samples,
    reloadContent() { const r = reloadContent(); try { reloadExports(); } catch {} changed(); return r; },
    party: () => partyFrom(content, exports, events.state().pcs),
    characters: () => characterList(content, exports),
    characterExport: (id) => characterExport(content, exports, exportsDir, id),
    apiKeyHolder: (header) => keys.holderOf(header),
    exportProblems: () => exports.problems,
    append(type, data, by) { const seq = events.append(type, data, { by, ctx: ctx() }); changed(); return seq; },
    undo(by) { const e = events.undo({ by }); if (e) changed(); return e; },
    recent: (n) => events.recent(n, ctx()),
    nameOf: (id) => ctx().name(id),
    listen(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    changed,
    close: () => db.close(),
  };
}

let core = null;
export function getCore() {
  const isPublic = process.env.BW_PUBLIC === '1';
  const open = (setting) => (setting ? setting !== '0' : !isPublic);
  core ||= createCore({
    dataDir: resolve(process.env.BW_DATA_DIR || 'data'),
    contentDir: resolve(process.env.BW_CONTENT_DIR || '../content'),
    exportsDir: resolve(process.env.BW_EXPORTS_DIR || '../dnd_beyond_exports'),
    samples: process.env.BW_SAMPLES === '1',
    dmPassword: process.env.BW_DM_PASSWORD || '',
    apiKeys: process.env.BW_API_KEYS || '',
    openDisplay: open(process.env.BW_OPEN_DISPLAY),
    openPlay: open(process.env.BW_OPEN_PLAY),
    minPassword: isPublic ? 8 : 4,
  });
  return core;
}
