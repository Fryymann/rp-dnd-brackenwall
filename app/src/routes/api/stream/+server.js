import { dmState, stream } from '#lib/server/http.js';

export const GET = ({ request }) => stream(dmState, request.signal);
