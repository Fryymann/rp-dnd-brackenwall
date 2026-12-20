import { playerState } from '#lib/server/http.js';

// Open on the home network: the player-safe view only (projection.js).
export const load = ({ locals }) => ({ view: playerState(locals.account) });
