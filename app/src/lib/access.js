// Who may open which path. Deny by default: a path is DM only unless it is listed here as open.
// AGENTS.md contract 7: the table display and the players' view are open on the home network;
// everything else needs the DM login.

const ALWAYS_OPEN = [
  /^\/login\/?$/,
  /^\/logout\/?$/,
  /^\/play(\/.*)?$/,
  /^\/api\/play(\/.*)?$/,
  /^\/api\/health\/?$/,
];
const DISPLAY = [/^\/display(\/.*)?$/];

// SvelteKit's own client files (built JavaScript and CSS) and the web manifest carry no campaign data.
const ASSETS = [/^\/_app\//, /^\/manifest\.webmanifest$/, /^\/favicon\.(ico|png|svg)$/];

// The old player window moved to /display.
export function moved(pathname) {
  if (pathname === '/player') return '/display';
  if (pathname === '/player/map.png') return '/display/map.png';
  return null;
}

// 'open', 'dm', or 'display' (open unless BW_OPEN_DISPLAY=0, then DM only).
export function levelFor(pathname) {
  if (ASSETS.some((r) => r.test(pathname)) || ALWAYS_OPEN.some((r) => r.test(pathname))) return 'open';
  if (DISPLAY.some((r) => r.test(pathname))) return 'display';
  return 'dm';
}

export function allowed(pathname, user, { openDisplay = true } = {}) {
  const level = levelFor(pathname);
  if (level === 'open') return true;
  if (level === 'display' && openDisplay) return true;
  return user?.role === 'dm';
}
