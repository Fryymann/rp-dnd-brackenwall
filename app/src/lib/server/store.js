// The table app's own data, in SQLite on this machine: play sessions, what was found, notes.
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const GAP = 12 * 3_600_000;
const BASELINE = 'before-tracking';
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, date TEXT, last_change_at INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '', current_layer TEXT);
  CREATE TABLE IF NOT EXISTS marks (session_id TEXT NOT NULL, discovery_id TEXT NOT NULL, found INTEGER,
    note TEXT NOT NULL DEFAULT '', PRIMARY KEY (session_id, discovery_id));
  CREATE TABLE IF NOT EXISTS labels (id TEXT PRIMARY KEY, label TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;
// "before tracking" is always oldest; real sessions keep the order they were made in, whatever the clock says.
const ORDER = 'ORDER BY (date IS NOT NULL), rowid';

const pad = (n) => String(n).padStart(2, '0');
const localDate = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const blankToEmpty = (text) => (text.trim() ? text : '');
// A page left open into a new session still holds the old session's note: keep only what was added.
const added = (text, old) => (old && text.startsWith(old) ? text.slice(old.length).trimStart() : text);

// Which data a database file holds, and how many changes it has seen. null if it cannot be read.
export function readIdentity(file) {
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const read = (key) => db.prepare('SELECT value FROM meta WHERE key = ?').get(key)?.value;
    const id = read('db_id');
    return id ? { id, revision: Number(read('revision') ?? 0) } : null;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export function openStore(file, { now = Date.now } = {}) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA synchronous = FULL');
  db.exec(SCHEMA);
  db.prepare("INSERT OR IGNORE INTO meta VALUES ('db_id', ?)").run(randomUUID());

  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const getMeta = (key) => one('SELECT value FROM meta WHERE key = ?', key)?.value ?? null;
  const setMeta = (key, value) => run('INSERT INTO meta VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, String(value));
  const isSetupDone = () => getMeta('setup_done') === '1';
  const revision = () => Number(getMeta('revision') ?? 0);
  const countChange = () => setMeta('revision', revision() + 1);

  function atomically(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  function writableSession() {
    if (!isSetupDone()) return BASELINE;
    const last = one('SELECT id, last_change_at FROM sessions WHERE date IS NOT NULL ORDER BY rowid DESC LIMIT 1');
    return last && now() - last.last_change_at <= GAP ? last.id : null;
  }

  // The session a real change goes into, made if need be, and stamped as changed now.
  function claim(sessionId) {
    let id = sessionId;
    let date = null;
    if (id === null) {
      date = localDate(now());
      id = date;
      for (let n = 1; one('SELECT 1 FROM sessions WHERE id = ?', id); n++) id = date + String.fromCharCode(97 + n);
    }
    run('INSERT OR IGNORE INTO sessions (id, date, last_change_at) VALUES (?, ?, ?)', id, date, now());
    run('UPDATE sessions SET last_change_at = ?, current_layer = ? WHERE id = ?', now(), getMeta('current_layer'), id);
    countChange();
    return id;
  }

  const markOf = (sessionId, discoveryId) => one('SELECT found, note FROM marks WHERE session_id = ? AND discovery_id = ?', sessionId, discoveryId);

  // Found state from every session older than `sessionId` (all sessions when it is null).
  function foundBefore(sessionId, discoveryId) {
    let state = false;
    for (const s of all(`SELECT id FROM sessions ${ORDER}`)) {
      if (s.id === sessionId) break;
      const m = markOf(s.id, discoveryId);
      if (m && m.found !== null) state = m.found === 1;
    }
    return state;
  }

  function saveMark(sessionId, discoveryId, found, note) {
    if (found === null && !note) run('DELETE FROM marks WHERE session_id = ? AND discovery_id = ?', sessionId, discoveryId);
    else {
      run(`INSERT INTO marks VALUES (?, ?, ?, ?) ON CONFLICT(session_id, discovery_id)
        DO UPDATE SET found = excluded.found, note = excluded.note`, sessionId, discoveryId, found === null ? null : Number(found), note);
    }
  }

  return {
    isSetupDone,
    finishSetup() {
      atomically(() => {
        if (isSetupDone()) return;
        setMeta('setup_done', '1');
        countChange();
      });
    },
    identity: () => ({ id: getMeta('db_id'), revision: revision() }),
    writableSession,
    getMeta,
    setMeta,

    setFound(discoveryId, found) {
      atomically(() => {
        const open = writableSession();
        const before = open === BASELINE ? false : foundBefore(open, discoveryId);
        const row = open === null ? undefined : markOf(open, discoveryId);
        const current = row && row.found !== null ? row.found === 1 : before;
        if (found === current) return;
        // A session records its net result: back where it started means no change.
        saveMark(claim(open), discoveryId, found === before ? null : found, row?.note ?? '');
      });
    },

    setNote(discoveryId, text, seenSession) {
      atomically(() => {
        const open = writableSession();
        const stale = seenSession && seenSession !== open;
        const note = blankToEmpty(stale ? added(text, markOf(seenSession, discoveryId)?.note) : text);
        const row = open === null ? undefined : markOf(open, discoveryId);
        if (note === (row?.note ?? '')) return;
        const found = row && row.found !== null ? row.found === 1 : null;
        saveMark(claim(open), discoveryId, found, note);
      });
    },

    setSessionNote(text, seenSession) {
      atomically(() => {
        const open = writableSession();
        const noteOf = (id) => one('SELECT note FROM sessions WHERE id = ?', id)?.note;
        const stale = seenSession && seenSession !== open;
        const note = blankToEmpty(stale ? added(text, noteOf(seenSession)) : text);
        if (note === ((open && noteOf(open)) || '')) return;
        const id = claim(open);
        run('UPDATE sessions SET note = ? WHERE id = ?', note, id);
      });
    },

    setCurrentLayer(layerId) {
      atomically(() => {
        if (getMeta('current_layer') === layerId) return;
        setMeta('current_layer', layerId);
        if (isSetupDone()) claim(writableSession());
        else countChange();
      });
    },

    rememberLabels(entries) {
      atomically(() => {
        for (const { id, label } of entries) run('INSERT INTO labels VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET label = excluded.label', id, label);
      });
    },

    snapshot() {
      return {
        setupDone: isSetupDone(),
        currentLayer: getMeta('current_layer'),
        writable: writableSession(),
        labels: Object.fromEntries(all('SELECT id, label FROM labels').map((r) => [r.id, r.label])),
        sessions: all(`SELECT id, date, note, current_layer FROM sessions ${ORDER}`)
          .map((r) => ({ id: r.id, date: r.date, note: r.note, currentLayer: r.current_layer })),
        marks: all('SELECT session_id, discovery_id, found, note FROM marks ORDER BY rowid')
          .map((r) => ({ sessionId: r.session_id, discoveryId: r.discovery_id, found: r.found === null ? null : r.found === 1, note: r.note })),
      };
    },

    // A complete, consistent copy of the database. The target must not exist yet.
    copyTo: (target) => { run('VACUUM INTO ?', target); },
    close: () => db.close(),
  };
}
