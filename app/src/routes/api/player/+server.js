import { playerPayload } from '#lib/server/map.js';

// What the player screen polls. Only the marker: no place list, no outline, no DM data.
export const GET = () => Response.json(playerPayload(), { headers: { 'cache-control': 'no-store' } });
