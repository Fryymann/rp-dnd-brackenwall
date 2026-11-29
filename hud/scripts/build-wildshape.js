#!/usr/bin/env node
'use strict';
// Bake the actions and traits of Barklar's Wild Shape options into hud/data/wildshape.js.
// The Notion bestiary entries carry no attacks, only a link to Open5e's full stat block, so this
// follows each link (public API, nothing about the campaign is sent) and keeps what the panel shows.
const fs = require('fs');
const path = require('path');
const W = require('../lib/wildshape.js');
const { sources } = require('../sources.js');

global.window = {};
require('../data/rules.js');
const entries = window.BW_RULES.kinds.bestiary.entries;
const extra = (sources.wildShape && sources.wildShape.extraForms) || [];

async function main() {
  const forms = {};
  const problems = [];
  for (const e of W.eligibleForms(entries, extra)) {
    const url = W.open5eUrl(e);
    if (!url) { problems.push(`${e.name}: no Open5e link in its bestiary text`); continue; }
    try {
      const res = await fetch(url + '?format=json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      forms[e.name] = Object.assign({ url }, W.toMoves(await res.json()));
      process.stderr.write(`\r${Object.keys(forms).length} forms`.padEnd(30));
    } catch (err) {
      problems.push(`${e.name}: ${err.message}`);
    }
  }
  process.stderr.write('\n');
  const out = path.join(__dirname, '..', 'data', 'wildshape.js');
  fs.writeFileSync(out, 'window.BW_WILDSHAPE = ' + JSON.stringify({ builtAt: new Date().toISOString(), forms }) + ';\n');
  const noActions = Object.entries(forms).filter(([, f]) => !f.actions.length).map(([n]) => n);
  console.log(`Wrote hud/data/wildshape.js: ${Object.keys(forms).length} forms.`);
  for (const p of problems) console.log(`PROBLEM ${p}`);
  for (const n of noActions) console.log(`NO ACTIONS ${n}`);
  process.exit(problems.length ? 1 : 0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
