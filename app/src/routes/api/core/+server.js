import { dmState, json } from '#lib/server/http.js';

export const GET = () => json(dmState());
