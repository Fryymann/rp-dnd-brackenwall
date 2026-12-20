import { json, playerState } from '#lib/server/http.js';

// Open: what any player screen may see. Built from the allowlist in projection.js.
export const GET = ({ locals }) => json(playerState(locals.account));
