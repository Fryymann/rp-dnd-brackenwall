// Who may open which path. Deny by default: a path is DM only unless it is listed here as open.
// AGENTS.md contract 7: the table display and the players' view are open on the home network;
// everything else needs the DM login. Callers from outside the home need a
// sign-in for both (hooks.server.js passes openDisplay and openPlay as false).

const ALWAYS_OPEN = [
  /^\/login\/?$/,
  /^\/logout\/?$/,
  /^\/api\/health\/?$/,
];
// The versioned API for other programs, such as a player's own character sheet: an API key, not a sign-in.
const API = [/^\/api\/v1(\/.*)?$/];
const PLAY = [/^\/play(\/.*)?$/, /^\/api\/play(\/.*)?$/];
const DISPLAY = [/^\/display(\/.*)?$/];

// SvelteKit's own client files (built JavaScript and CSS) and the web manifest carry no campaign data.
const ASSETS = [/^\/_app\//, /^\/manifest\.webmanifest$/, /^\/favicon\.(ico|png|svg)$/];

// The old player window moved to /display.
export function moved(pathname) {
  if (pathname === '/player') return '/display';
  if (pathname === '/player/map.png') return '/display/map.png';
  return null;
}

// 'open', 'dm', 'api' (an API key, or the DM), 'play' (open at home; any sign-in from outside),
// or 'display' (open at home unless BW_OPEN_DISPLAY=0; otherwise DM only).
export function levelFor(pathname) {
  if (ASSETS.some((r) => r.test(pathname)) || ALWAYS_OPEN.some((r) => r.test(pathname))) return 'open';
  if (DISPLAY.some((r) => r.test(pathname))) return 'display';
  if (PLAY.some((r) => r.test(pathname))) return 'play';
  if (API.some((r) => r.test(pathname))) return 'api';
  return 'dm';
}

export function allowed(pathname, user, { openDisplay = true, openPlay = true, apiKey = null } = {}) {
  const level = levelFor(pathname);
  if (level === 'open') return true;
  if (level === 'display' && openDisplay) return true;
  if (level === 'play' && (openPlay || user)) return true;
  if (level === 'api' && apiKey) return true;
  return user?.role === 'dm';
}
