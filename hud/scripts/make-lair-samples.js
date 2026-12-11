'use strict';
// Writes sample lair pages so Ian can judge the layouts (Stage 1 of docs/2026-12-10-lair-generator-design.md).
// Usage: node scripts/make-lair-samples.js [seed ...]   (default: three samples, plus show-10, which has every room shape)
const fs = require('node:fs');
const path = require('node:path');
const L = require('../lib/lair.js');
const R = require('../lib/lair-render.js');

const seeds = process.argv.slice(2);
const list = seeds.length ? seeds : ['sample-1', 'sample-2', 'sample-3', 'show-10'];
const dir = path.join(__dirname, '..', 'data', 'lairs', 'samples');
fs.mkdirSync(dir, { recursive: true });
for (const seed of list) {
  const lay = L.generateLayout({ seed });
  const base = path.join(dir, `lair-${seed.replace(/[^A-Za-z0-9_-]/g, '_')}`);
  fs.writeFileSync(`${base}.json`, JSON.stringify(lay, null, 1) + '\n');
  fs.writeFileSync(`${base}.html`, R.renderPage(lay, { title: `Lair layout sample: ${seed}` }));
  console.log(`${seed}: ${lay.rooms.length} rooms, ${lay.corridors.filter((c) => c.loop).length} loops, ${lay.width}×${lay.height} squares -> ${path.relative(process.cwd(), base)}.html`);
}
