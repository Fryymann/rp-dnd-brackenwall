// Copies the app database to data/backups/brackenwall-<date>.db and keeps the newest 14.
// Safe while the app runs (SQLite's VACUUM INTO makes a consistent copy). The install sets a daily timer.
import { mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(app);
if (existsSync('.env')) process.loadEnvFile('.env');
const data = resolve(process.env.BW_DATA_DIR || 'data');
const file = join(data, 'brackenwall.db');
if (!existsSync(file)) { console.log('Nothing to back up yet.'); process.exit(0); }
const dir = join(data, 'backups');
mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const out = join(dir, `brackenwall-${stamp}.db`);
rmSync(out, { force: true });
const db = new DatabaseSync(file, { readOnly: true });
db.prepare('VACUUM INTO ?').run(out);
db.close();
const old = readdirSync(dir).filter((f) => /^brackenwall-.*\.db$/.test(f)).sort().slice(0, -14);
for (const f of old) rmSync(join(dir, f));
console.log(`Backed up to ${out}`);
