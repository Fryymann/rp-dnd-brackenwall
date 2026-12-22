// Copies everything the app keeps to data/backups/, dated, and keeps the newest 14 of each:
// brackenwall.db (sign-ins and events), tracker.db (discoveries) and party-location.json.
// Safe while the app runs (SQLite's VACUUM INTO makes a consistent copy). The install sets a daily timer.
import { copyFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(app);
if (existsSync('.env')) process.loadEnvFile('.env');
const data = resolve(process.env.BW_DATA_DIR || 'data');
const dir = join(data, 'backups');
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

let copied = 0;
for (const name of ['brackenwall.db', 'tracker.db', 'party-location.json']) {
  const file = join(data, name);
  if (!existsSync(file)) continue;
  mkdirSync(dir, { recursive: true });
  const ext = extname(name);
  const base = name.slice(0, -ext.length);
  const out = join(dir, `${base}-${stamp}${ext}`);
  rmSync(out, { force: true });
  if (ext === '.db') {
    const db = new DatabaseSync(file, { readOnly: true });
    db.prepare('VACUUM INTO ?').run(out);
    db.close();
  } else copyFileSync(file, out);
  const old = readdirSync(dir).filter((f) => f.startsWith(`${base}-2`) && f.endsWith(ext)).sort().slice(0, -14);
  for (const f of old) rmSync(join(dir, f));
  console.log(`Backed up to ${out}`);
  copied += 1;
}
if (!copied) console.log('Nothing to back up yet.');
