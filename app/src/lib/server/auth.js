// Accounts and sign-in, in the app's SQLite file. The DM account comes from BW_DM_PASSWORD; player
// accounts are optional and made from the Home screen. Passwords and session tokens are stored hashed.
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export const SESSION_DAYS = 180;
const DAY = 86_400_000;
const LOCK_AFTER = 5;
const LOCK_WINDOW = 60_000;
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    role TEXT NOT NULL CHECK (role IN ('dm', 'player')), character TEXT, password TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS logins (token TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
`;

export class AuthError extends Error {}

export function hashPassword(password, salt = randomBytes(16)) {
  const key = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export function checkPassword(password, stored) {
  const [kind, salt, key] = String(stored).split('$');
  if (kind !== 'scrypt' || !salt || !key) return false;
  const want = Buffer.from(key, 'base64');
  const got = scryptSync(String(password), Buffer.from(salt, 'base64'), want.length);
  return timingSafeEqual(want, got);
}

const tokenHash = (token) => createHash('sha256').update(token).digest('hex');
const publicAccount = (row) => row && { id: row.id, name: row.name, role: row.role, character: row.character ?? null };

export function openAuth(db, { now = Date.now, minPassword = 4 } = {}) {
  db.exec(SCHEMA);
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const tries = new Map(); // who (an address) -> times of recent wrong passwords

  function lockedFor(who) {
    const recent = (tries.get(who) || []).filter((t) => now() - t < LOCK_WINDOW);
    tries.set(who, recent);
    return recent.length >= LOCK_AFTER ? Math.ceil((recent[0] + LOCK_WINDOW - now()) / 1000) : 0;
  }

  return {
    minPassword,
    // Makes the DM account, or updates its password when BW_DM_PASSWORD has changed.
    ensureDm(password) {
      if (!password) return false;
      const dm = one("SELECT id, password FROM accounts WHERE role = 'dm' ORDER BY id LIMIT 1");
      if (!dm) run("INSERT INTO accounts (name, role, password, created_at) VALUES ('DM', 'dm', ?, ?)", hashPassword(password), now());
      else if (!checkPassword(password, dm.password)) run('UPDATE accounts SET password = ? WHERE id = ?', hashPassword(password), dm.id);
      return true;
    },
    hasDm: () => Boolean(one("SELECT 1 FROM accounts WHERE role = 'dm'")),

    addPlayer({ name, password, character }) {
      const clean = String(name ?? '').trim();
      if (!/^[\p{L}\p{N} '._-]{1,40}$/u.test(clean)) throw new AuthError('A name is 1 to 40 letters, numbers or spaces.');
      if (String(password ?? '').length < minPassword) throw new AuthError(`A password needs at least ${minPassword} characters.`);
      if (one('SELECT 1 FROM accounts WHERE name = ?', clean)) throw new AuthError(`There is already an account called ${clean}.`);
      run("INSERT INTO accounts (name, role, character, password, created_at) VALUES (?, 'player', ?, ?, ?)",
        clean, String(character ?? '').trim() || null, hashPassword(String(password)), now());
      return publicAccount(one('SELECT * FROM accounts WHERE name = ?', clean));
    },
    removePlayer(id) {
      const row = one('SELECT role FROM accounts WHERE id = ?', id);
      if (!row) throw new AuthError('No such account.');
      if (row.role !== 'player') throw new AuthError('The DM account comes from BW_DM_PASSWORD and cannot be removed here.');
      run('DELETE FROM logins WHERE account_id = ?', id);
      run('DELETE FROM accounts WHERE id = ?', id);
    },
    players: () => all("SELECT * FROM accounts WHERE role = 'player' ORDER BY name").map(publicAccount),

    // Returns { token, account } or throws AuthError. `who` keys the lockout (the client address).
    signIn(name, password, who = 'anyone') {
      const wait = lockedFor(who);
      if (wait) throw new AuthError(`Too many wrong tries. Try again in ${wait} seconds.`);
      const row = one('SELECT * FROM accounts WHERE name = ?', String(name ?? '').trim());
      const ok = row ? checkPassword(password ?? '', row.password) : (checkPassword(password ?? '', hashPassword('x')), false);
      if (!ok) {
        tries.get(who).push(now());
        throw new AuthError('That name and password do not match.');
      }
      tries.delete(who);
      const token = randomBytes(32).toString('base64url');
      run('INSERT INTO logins VALUES (?, ?, ?, ?)', tokenHash(token), row.id, now(), now() + SESSION_DAYS * DAY);
      return { token, account: publicAccount(row) };
    },

    accountFor(token) {
      if (!token) return null;
      const row = one(`SELECT a.* , l.expires_at FROM logins l JOIN accounts a ON a.id = l.account_id WHERE l.token = ?`, tokenHash(token));
      if (!row) return null;
      if (row.expires_at < now()) { run('DELETE FROM logins WHERE token = ?', tokenHash(token)); return null; }
      return publicAccount(row);
    },
    signOut(token) { if (token) run('DELETE FROM logins WHERE token = ?', tokenHash(token)); },
    signOutEverywhere() { run('DELETE FROM logins'); },
  };
}
