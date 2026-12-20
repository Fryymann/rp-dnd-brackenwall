import { getCore } from '#lib/server/core.js';
import { dmState, json } from '#lib/server/http.js';

// Rereads content/ (after a git pull). A broken file leaves the last good copy serving.
export function POST() {
  getCore().reloadContent();
  return json(dmState());
}
