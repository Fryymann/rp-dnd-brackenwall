#!/usr/bin/env node
'use strict';
// Bake Notion data into hud/data/snapshot.js (git-ignored; holds DM-only text).
// Reads NOTION_TOKEN from the environment or the repo's .env. Never prints the token.
const fs = require('fs');
const path = require('path');
const { makeClient } = require('../lib/notion.js');
const { buildSnapshot } = require('../lib/snapshot.js');
const { checkSlices } = require('../lib/panels.js');
const { readParty } = require('../lib/party.js');
const { sources } = require('../sources.js');

const ROOT = path.resolve(__dirname, '..', '..');

function loadToken() {
  if (process.env.NOTION_TOKEN) return process.env.NOTION_TOKEN.trim();
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return '';
  const line = fs.readFileSync(envFile, 'utf8').split(/\r?\n/).find((l) => /^NOTION_TOKEN=/.test(l));
  return line ? line.slice('NOTION_TOKEN='.length).trim().replace(/^["']|["']$/g, '') : '';
}

async function main() {
  const token = loadToken();
  if (!token) { console.error('No NOTION_TOKEN in the environment or .env'); process.exit(2); }
  const t0 = Date.now();
  const snap = await buildSnapshot(makeClient({ token }), sources, {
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
  for (const e of snap.errors) console.log(`ERROR ${e.title}: ${e.message}`);
  for (const f of report.found) console.log(`  ok   ${f}`);
  for (const m of report.missing) console.log(`  MISSING ${m}`);
  process.exit(snap.errors.length || report.missing.length ? 1 : 0);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
