// The party's place on the player map: one small JSON file, written whole and swapped in.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { BadLocation, cleanLocation } from '../location.js';

export { BadLocation };

export function openLocation(file) {
  // A missing or damaged file means "no marker": the player screen shows no party rather than a guess.
  const read = () => {
    try { return cleanLocation(JSON.parse(readFileSync(file, 'utf8'))); } catch { return null; }
  };
  const write = (value) => {
    mkdirSync(dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    writeFileSync(temp, JSON.stringify(value));
    renameSync(temp, file);
  };
  return {
    get: read,
    set(input) {
      const point = cleanLocation(input);
      if (!point) throw new BadLocation('That is not a point on the map.');
      write(point);
      return point;
    },
    clear() { write(null); return null; },
  };
}
