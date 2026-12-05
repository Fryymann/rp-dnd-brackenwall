// A second copy of the data on a USB stick, in case the laptop dies. The stick opts in by
// having a folder called brackenwall-backup.
import { closeSync, existsSync, fsyncSync, openSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readIdentity } from './store.js';

const FOLDER = 'brackenwall-backup';

export function findBackupDir(roots) {
  for (const root of roots) {
    let mounts;
    try { mounts = readdirSync(root).sort(); } catch { continue; }
    for (const mount of mounts) {
      const dir = join(root, mount, FOLDER);
      try { if (statSync(dir).isDirectory()) return dir; } catch { /* no folder on this one */ }
    }
  }
  return null;
}

// SQLite does not flush a VACUUM INTO copy to the disk, so do it before the old copy is replaced.
function flushToDisk(file) {
  const fd = openSync(file, 'r+');
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

// The stick is the way back after a lost or wiped laptop, which is exactly when this machine's
// data is new and empty. Only a copy of this same data, no further along, may be replaced.
function mustBeReplaceable(file, mine) {
  if (!existsSync(file)) return;
  const theirs = readIdentity(file);
  const kept = 'left untouched (see Restore in app/README.md)';
  if (!theirs) throw new Error(`the copy on the stick cannot be read, ${kept}`);
  if (theirs.id !== mine.id) throw new Error(`the stick holds other data, ${kept}`);
  if (theirs.revision > mine.revision) throw new Error(`the stick holds a newer copy, ${kept}`);
}

export function createBackup({ store, roots, now = Date.now }) {
  let present = false;
  let error = null;

  return {
    run() {
      try {
        const dir = findBackupDir(roots);
        present = dir !== null;
        error = null;
        if (!dir) return;
        const target = join(dir, 'tracker.db');
        mustBeReplaceable(target, store.identity());
        const tmp = join(dir, 'tracker.db.tmp');
        rmSync(tmp, { force: true });
        store.copyTo(tmp);
        flushToDisk(tmp);
        renameSync(tmp, target);
        store.setMeta('lastBackupAt', now());
      } catch (e) {
        error = e.message;
      }
    },
    status() {
      const at = store.getMeta('lastBackupAt');
      return { present, at: at === null ? null : Number(at), error };
    },
  };
}
