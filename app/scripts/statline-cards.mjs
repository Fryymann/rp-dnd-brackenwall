// Writes content/library/statlines.md (review and print cards) from statlines.json.
// node scripts/statline-cards.mjs [--check]   --check fails if the file is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { statlineBook } from '../src/lib/content/cards.js';

const lib = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'content', 'library');
const file = JSON.parse(readFileSync(join(lib, 'statlines.json'), 'utf8'));
const text = statlineBook(file, { party: file.meta.party });
const out = join(lib, 'statlines.md');
if (process.argv.includes('--check')) {
  let current = '';
  try { current = readFileSync(out, 'utf8'); } catch {}
  if (current !== text) { console.log('content/library/statlines.md is out of date: run npm run cards'); process.exitCode = 1; }
  else console.log('statlines.md is up to date');
} else {
  writeFileSync(out, text);
  console.log(`wrote ${out}`);
}
