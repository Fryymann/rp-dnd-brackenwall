import { getCore } from '#lib/server/core.js';
import { json } from '#lib/server/http.js';

// The player characters there is an export for. Needs an API key (hooks.server.js).
export const GET = () => json({ characters: getCore().characters() });
