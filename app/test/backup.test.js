import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

test('a new or wiped database never replaces the copy on the stick', () => {
  const { dir, target, make, plug } = setup();
  plug();
  make().run();
  const fresh = openStore(join(dir, 'fresh.db'));
  const backup = make(fresh);
  backup.run();
  assert.match(backup.status().error, /left untouched/);
  fresh.finishSetup();
  fresh.setFound('HM-01', true);
  backup.run();
  assert.match(backup.status().error, /left untouched/);
  assert.deepEqual(ticks(join(target, 'tracker.db')), ['HM-04']);
});

test('an older state of the same data does not replace a newer copy', () => {
  const { dir, store, target, make, plug } = setup();
  plug();
  store.copyTo(join(dir, 'older.db'));
  store.setFound('HM-05', true);
  make().run();
  const backup = make(openStore(join(dir, 'older.db')));
  backup.run();
  assert.match(backup.status().error, /newer.*left untouched/);
  assert.deepEqual(ticks(join(target, 'tracker.db')), ['HM-04', 'HM-05']);
});

test('data restored from the stick carries on being copied to it', () => {
  const { dir, target, make, plug } = setup();
  plug();
  make().run();
  copyFileSync(join(target, 'tracker.db'), join(dir, 'restored.db'));
  const restored = openStore(join(dir, 'restored.db'));
  const backup = make(restored);
  backup.run();
  assert.equal(backup.status().error, null);
  restored.setNote('HM-04', 'after the restore', null);
  restored.setFound('HM-06', true);
  backup.run();
  assert.equal(backup.status().error, null);
  assert.ok(ticks(join(target, 'tracker.db')).includes('HM-06'));
});

test('a file on the stick that cannot be read is left alone', () => {
  const { target, make, plug } = setup();
  plug();
  writeFileSync(join(target, 'tracker.db'), 'something else entirely');
  const backup = make();
  backup.run();
  assert.match(backup.status().error, /cannot be read.*left untouched/);
  assert.equal(readFileSync(join(target, 'tracker.db'), 'utf8'), 'something else entirely');
});
