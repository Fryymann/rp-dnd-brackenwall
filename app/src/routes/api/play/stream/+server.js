import { playerState, stream } from '#lib/server/http.js';

export const GET = ({ request, locals }) => stream(() => playerState(locals.account), request.signal);
