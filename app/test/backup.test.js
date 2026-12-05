import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/lib/server/store.js';
import { createBackup } from '../src/lib/server/backup.js';

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'bw-'));
  const root = join(dir, 'media');
  const store = openStore(join(dir, 'tracker.db'));
  store.finishSetup();
  store.setFound('HM-04', true);
  const clock = { t: 1000 };
  const target = join(root, 'usb', 'brackenwall-backup');
  const make = (from = store) => createBackup({ store: from, roots: [join(dir, 'nowhere'), root], now: () => clock.t });
  return { dir, root, store, clock, target, make, plug: () => mkdirSync(target, { recursive: true }) };
}
const ticks = (file) => {
  const copy = openStore(file);
  const ids = copy.snapshot().marks.map((m) => m.discoveryId);
  copy.close();
  return ids;
};

test('no stick', () => {
  const backup = setup().make();
  backup.run();
  assert.deepEqual(backup.status(), { present: false, at: null, error: null });
});

test('copies to the marked stick', () => {
  const { root, target, make, plug } = setup();
  mkdirSync(join(root, 'another'), { recursive: true });
  plug();
  const backup = make();
  backup.run();
  assert.deepEqual(backup.status(), { present: true, at: 1000, error: null });
  assert.deepEqual(ticks(join(target, 'tracker.db')), ['HM-04']);
  assert.equal(existsSync(join(target, 'tracker.db.tmp')), false);
  assert.equal(existsSync(join(root, 'another', 'tracker.db')), false);
});

test('a failed copy keeps the good one', () => {
  const { store, clock, target, make, plug } = setup();
  plug();
  let broken = false;
  const backup = make({
    ...store,
    copyTo: (file) => {
      if (!broken) return store.copyTo(file);
      writeFileSync(file, 'half a fi');
      throw new Error('read-only file system');
    },
  });
  backup.run();
  broken = true;
  clock.t = 2000;
  backup.run();
  assert.equal(backup.status().error, 'read-only file system');
  assert.equal(backup.status().at, 1000);
  assert.deepEqual(ticks(join(target, 'tracker.db')), ['HM-04']);
  broken = false;
  clock.t = 3000;
  backup.run();
  assert.deepEqual(backup.status(), { present: true, at: 3000, error: null });
});

test('stick removed', () => {
  const { root, make, plug } = setup();
  plug();
  const backup = make();
  backup.run();
  rmSync(join(root, 'usb'), { recursive: true });
  backup.run();
  assert.deepEqual(backup.status(), { present: false, at: 1000, error: null });
});
