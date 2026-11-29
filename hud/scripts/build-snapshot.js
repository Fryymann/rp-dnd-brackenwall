#!/usr/bin/env node
'use strict';
// Bake Notion data into hud/data/snapshot.js (committed with the repo).
// Reads NOTION_TOKEN from the environment or the repo's .env. Never prints the token.
const fs = require('fs');
const path = require('path');
const { makeClient } = require('../lib/notion.js');
const { buildSnapshot } = require('../lib/snapshot.js');
const { checkSlices } = require('../lib/panels.js');
const { readParty } = require('../lib/party.js');
const { sources } = require('../sources.js');
const { ROOT, loadToken, readSnapshot } = require('./env.js');

async function main() {
  const token = loadToken();
  if (!token) { console.error('No NOTION_TOKEN in the environment or .env'); process.exit(2); }
  const t0 = Date.now();
  const snap = await buildSnapshot(makeClient({ token }), sources, {
    previous: readSnapshot(),
    onProgress: ({ steps, page }) => process.stderr.write(`\r${steps} calls · ${page}`.padEnd(70)),
  });
  process.stderr.write('\n');
  snap.party = readParty(path.join(ROOT, 'dnd_beyond_exports'));
  snap.source = 'snapshot';
  const out = path.join(__dirname, '..', 'data', 'snapshot.js');
  fs.writeFileSync(out, 'window.BW_SNAPSHOT = ' + JSON.stringify(snap) + ';\n');

  const report = checkSlices(snap, sources);
  console.log(`Wrote ${path.relative(ROOT, out)} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(`Pages: ${Object.keys(snap.pages).length}/${sources.pages.length}. Clock: ${snap.clock ? `festival ${snap.clock.festival === null ? 'unknown' : snap.clock.festival}, ${snap.clock.time}` : 'NOT LOADED'}. Exports: ${snap.party.length}.`);
  if (!sources.cards || !sources.cards.db) console.log('Custom cards: no database configured yet (sources.cards.db).');
  else if (snap.cards) console.log(`Custom cards: ${snap.cards.cards.length} cards, text fetched for ${snap.cards.fetched}, ${snap.cards.cards.filter((c) => c.error).length} with unreadable text.`);
  if (snap.damage) console.log(`Collateral damage: ${snap.damage.incidents.length} incidents.`);
  if (snap.encounters) console.log(`Encounters: ${snap.encounters.cards.length} cards, ${snap.encounters.cards.filter((c) => c.roll !== null).length} on the roaming d12, ${snap.encounters.cards.filter((c) => c.buildings.some((b) => b.missing)).length} with an unreadable building.`);
  for (const e of snap.errors) console.log(`ERROR ${e.title}: ${e.message}`);
  for (const f of report.found) console.log(`  ok   ${f}`);
  for (const m of report.missing) console.log(`  MISSING ${m}`);
  process.exit(snap.errors.length || report.missing.length ? 1 : 0);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
