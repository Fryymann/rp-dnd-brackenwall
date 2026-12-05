// One tracker per running server, configured from the environment.
import { resolve } from 'node:path';
import { createTracker } from './tracker.js';

let app = null;

export function getApp() {
  if (!app) {
    const tracker = createTracker({
      dbFile: resolve(process.env.BW_DATA_DIR || 'data', 'tracker.db'),
      outlineFile: resolve(process.env.BW_OUTLINE || 'outline/active.md'),
    });
    app = { view: tracker.view, reload: tracker.reload, act: tracker.act };
  }
  return app;
}
