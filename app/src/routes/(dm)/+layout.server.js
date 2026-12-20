import { dmState } from '#lib/server/http.js';

// Every DM page gets the shared state (the top bar shows the clock); the page follows changes live.
export const load = ({ locals }) => ({ dm: dmState(), account: locals.account });
