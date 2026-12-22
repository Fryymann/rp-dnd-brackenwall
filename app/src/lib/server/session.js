// The sign-in cookie. Plain HTTP on the home network, so it cannot be marked Secure there (accepted in
// the build spec); on a public address (BW_PUBLIC=1) the app is behind HTTPS and it is. HttpOnly and SameSite=Strict keep scripts and other sites away from it.
import { SESSION_DAYS } from './auth.js';

export const COOKIE = 'bw_session';
export const cookieOptions = { path: '/', httpOnly: true, sameSite: 'strict', secure: process.env.BW_PUBLIC === '1', maxAge: SESSION_DAYS * 86400 };

// Only same-site paths, so a crafted link cannot send someone elsewhere after signing in.
export const safeNext = (next, fallback = '/') => (typeof next === 'string' && /^\/(?![/\\])/.test(next) ? next : fallback);
