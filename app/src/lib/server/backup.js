// A second copy of the data on a USB stick, in case the laptop dies. The stick opts in by
// having a folder called brackenwall-backup.
import { closeSync, fsyncSync, openSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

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
        const tmp = join(dir, 'tracker.db.tmp');
        rmSync(tmp, { force: true });
        store.copyTo(tmp);
        flushToDisk(tmp);
        renameSync(tmp, join(dir, 'tracker.db'));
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
