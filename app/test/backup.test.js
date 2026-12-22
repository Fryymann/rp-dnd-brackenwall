// The nightly backup copies everything the app keeps, and only the newest 14 of each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('backup: both databases and the party marker, newest 14 of each kept', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bw-backup-'));
  try {
    for (const name of ['brackenwall', 'tracker']) {
      const db = new DatabaseSync(join(dir, `${name}.db`));
      db.exec(`CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('${name}')`);
      db.close();
    }
    writeFileSync(join(dir, 'party-location.json'), '{"x":0.5,"y":0.5}');
    mkdirSync(join(dir, 'backups'));
    for (let i = 10; i < 30; i++) writeFileSync(join(dir, 'backups', `tracker-2025-01-${i}-00-00.db`), '');
    execFileSync(process.execPath, [join(import.meta.dirname, '../scripts/backup.mjs')], { env: { ...process.env, BW_DATA_DIR: dir } });
    const files = readdirSync(join(dir, 'backups')).sort();
    const trackers = files.filter((f) => f.startsWith('tracker-'));
    assert.equal(trackers.length, 14);
    assert.equal(files.filter((f) => /^brackenwall-20.*\.db$/.test(f)).length, 1);
    assert.equal(files.filter((f) => /^party-location-20.*\.json$/.test(f)).length, 1);
    const copy = new DatabaseSync(join(dir, 'backups', trackers.at(-1)), { readOnly: true });
    assert.equal(copy.prepare('SELECT v FROM t').get().v, 'tracker');
    copy.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
