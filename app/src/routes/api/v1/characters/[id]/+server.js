import { getCore } from '#lib/server/core.js';
import { refuse } from '#lib/server/http.js';

// The newest D&D Beyond export of one player character, exactly as exported. Needs an API key.
export function GET({ params, request }) {
  const found = getCore().characterExport(params.id);
  if (!found) return refuse(404, 'No player character with that ID. GET /api/v1/characters lists them.');
  // The file is large (about 800 KB) and changes rarely, so a caller can keep its copy and ask again.
  const headers = { etag: found.etag, 'cache-control': 'private, no-cache' };
  const known = (request.headers.get('if-none-match') ?? '').split(',').map((s) => s.trim().replace(/^W\//, ''));
  if (known.includes(found.etag)) return new Response(null, { status: 304, headers });
  return new Response(found.body, { headers: { ...headers, 'content-type': 'application/json; charset=utf-8' } });
}
