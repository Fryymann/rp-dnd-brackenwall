import { readFileSync } from 'node:fs';
import { getMap } from '#lib/server/map.js';

// The only picture a player screen can fetch: the one configured file, never a path from the request.
export function GET() {
  try {
    return new Response(readFileSync(getMap().playerMap), { headers: { 'content-type': 'image/png', 'cache-control': 'no-cache' } });
  } catch {
    return new Response('The player map picture is missing.', { status: 404 });
  }
}
