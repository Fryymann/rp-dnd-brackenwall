// One tracker per running server, configured from the environment.
import { userInfo } from 'node:os';
import { delimiter, resolve } from 'node:path';
import { createBackup } from './backup.js';
import { createTracker } from './tracker.js';

let app = null;

function backupRoots() {
  if (process.env.BW_BACKUP_ROOTS) return process.env.BW_BACKUP_ROOTS.split(delimiter).filter(Boolean);
  const user = process.env.USER || userInfo().username;
  return [`/media/${user}`, `/run/media/${user}`];
}

export function getApp() {
  if (!app) {
    const tracker = createTracker({
      dbFile: resolve(process.env.BW_DATA_DIR || 'data', 'tracker.db'),
      outlineFile: resolve(process.env.BW_OUTLINE || 'outline/active.md'),
    });
    const backup = createBackup({ store: tracker.store, roots: backupRoots() });
    backup.run();
    setInterval(backup.run, 30_000).unref();

    let queued = false;
    const copySoon = () => {
      if (queued) return;
      queued = true;
      setImmediate(() => { queued = false; backup.run(); });
    };
    const withBackup = (view) => ({ ...view, backup: backup.status() });

    app = {
      view: () => withBackup(tracker.view()),
      reload: () => withBackup(tracker.reload()),
      act(action) {
        const view = tracker.act(action);
        copySoon();
        return withBackup(view);
      },
    };
  }
  return app;
}
