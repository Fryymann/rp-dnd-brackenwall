#!/usr/bin/env node
'use strict';
// Bake rules data into hud/data/rules.js (git-ignored; holds D&D Beyond text, never public).
// Usage: npm run rules            rows + every page body (slow first run, then only changes)
//        npm run rules -- --rows-only   rows only; keeps unchanged text from the last build
const fs = require('fs');
const path = require('path');
const { makeClient } = require('../lib/notion.js');
const { readRow } = require('../lib/rows.js');
const { pageUrl } = require('../lib/blocks.js');
const { toRuleEntry, reuseBodies } = require('../lib/rules.js');
const { sources } = require('../sources.js');
const { loadToken } = require('./env.js');

const OUT = path.join(__dirname, '..', 'data', 'rules.js');
const PREFIX = 'window.BW_RULES = ';

function readPrevious() {
  try {
    const t = fs.readFileSync(OUT, 'utf8');
    return JSON.parse(t.slice(PREFIX.length).replace(/;\s*$/, ''));
  } catch (e) {
    return null;
  }
}

function write(data) {
  fs.writeFileSync(OUT + '.tmp', PREFIX + JSON.stringify(data) + ';\n');
  fs.renameSync(OUT + '.tmp', OUT);
}

async function main() {
  const rowsOnly = process.argv.includes('--rows-only');
  const token = loadToken();
  if (!token) { console.error('No NOTION_TOKEN in the environment or .env'); process.exit(2); }
  const client = makeClient({ token });
  const t0 = Date.now();
  const data = { builtAt: new Date().toISOString(), rowsOnly, kinds: {}, errors: [] };

  for (const [kind, cfg] of Object.entries(sources.rules)) {
    try {
      const entries = (await client.queryDatabase(cfg.db)).map(readRow).map((r) => toRuleEntry(kind, r))
        .sort((a, b) => a.name.localeCompare(b.name));
      data.kinds[kind] = { title: cfg.title, url: pageUrl(cfg.db), entries };
      console.log(`${kind}: ${entries.length} rows`);
    } catch (e) {
      data.errors.push({ kind, message: e.message });
      console.log(`ERROR ${kind}: ${e.message}`);
    }
  }

  const all = Object.values(data.kinds).flatMap((k) => k.entries);
  const reused = reuseBodies(all, readPrevious());
  let fetched = 0;
  if (!rowsOnly) {
    const todo = all.filter((e) => !e.body);
    let i = 0;
    for (const e of todo) {
      i++;
      try {
        e.body = await client.fetchTree(e.id);
        fetched++;
      } catch (err) {
        data.errors.push({ kind: e.kind, message: `${e.name}: ${err.message}` });
      }
      process.stderr.write(`\rtext ${i}/${todo.length} (fetched ${fetched})`.padEnd(50));
      if (fetched && fetched % 100 === 0) write(data); // checkpoint: an interrupted run keeps its progress
    }
    if (todo.length) process.stderr.write('\n');
  }
  write(data);
  const withText = all.filter((e) => e.body).length;
  console.log(`Wrote hud/data/rules.js in ${((Date.now() - t0) / 1000).toFixed(1)}s. Entries ${all.length}, with text ${withText} (fetched ${fetched}, reused ${reused}). Errors: ${data.errors.length}.`);
  for (const e of data.errors.slice(0, 10)) console.log(`  ERROR ${e.kind}: ${e.message}`);
  process.exit(data.errors.length ? 1 : 0);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
