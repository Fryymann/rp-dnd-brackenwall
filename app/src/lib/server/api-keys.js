// Keys for the versioned API (/api/v1), for programs that are not signed in, such as a player's own
// character sheet. They come from BW_API_KEYS: "ryan:<key>,josh:<key>". A key opens /api/v1 and
// nothing else. Remove an entry and restart to turn that key off.
import { createHash, timingSafeEqual } from 'node:crypto';

export const MIN_KEY = 32;
const digest = (s) => createHash('sha256').update(s).digest();

// Returns { holderOf, problems }. A bad entry is left out and named by its position, never by its text.
export function openApiKeys(setting = '') {
  const keys = [];
  const problems = [];
  String(setting).split(',').map((s) => s.trim()).forEach((entry, i) => {
    if (!entry) return;
    const at = entry.indexOf(':');
    const name = entry.slice(0, Math.max(at, 0)).trim();
    const key = entry.slice(at + 1).trim();
    if (!name) problems.push(`BW_API_KEYS entry ${i + 1} is not name:key.`);
    else if (!/^[\w-]+$/.test(key) || key.length < MIN_KEY) problems.push(`BW_API_KEYS entry ${i + 1} needs a key of at least ${MIN_KEY} letters, numbers, - or _.`);
    else keys.push({ name, hash: digest(key) });
  });
  return {
    problems,
    // The key holder's name for an Authorization header, or null.
    holderOf(header) {
      const given = /^Bearer +(\S+)$/i.exec(header ?? '')?.[1];
      if (!given) return null;
      const hash = digest(given);
      return keys.find((k) => timingSafeEqual(k.hash, hash))?.name ?? null;
    },
  };
}
