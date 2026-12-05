#!/usr/bin/env node
'use strict';
// Bake stat blocks for every creature in the Notion Open5e Bestiary into hud/data/creatures.js,
// for the DM atlas. Notion (via hud/data/rules.js) decides which creatures exist; each entry's
// Open5e link supplies traits and actions (public API, nothing about the campaign is sent).
// Open5e SRD 5.2 is CC-BY-4.0, so the output carries its attribution.
const fs = require('fs');
const path = require('path');
const C = require('../lib/creatures.js');

global.window = {};
require('../data/rules.js');
const entries = window.BW_RULES.kinds.bestiary.entries.map((e) => ({ ...e, body: typeof e.body === 'string' ? JSON.parse(e.body) : e.body }));
const facetsOf = (e) => (typeof e.facets === 'string' ? JSON.parse(e.facets) : e.facets) || {};

async function get(url) {
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url + '?format=json', { signal: AbortSignal.timeout(15000) });
      if (res.ok) return await res.json();
      last = new Error(`HTTP ${res.status}`);
    } catch (err) { last = err; }
    await new Promise((r) => setTimeout(r, 500 * (i + 1)));
  }
  throw last;
}

async function main() {
  const creatures = [];
  const problems = [];
  const queue = entries.slice();
  async function worker() {
    for (let e = queue.shift(); e; e = queue.shift()) {
      const url = C.open5eUrl(e);
      if (!url) { problems.push(`${e.name}: no Open5e link in its bestiary text`); continue; }
      try {
        const block = C.statBlock(e, await get(url));
        // Notion is canon for the list. If Open5e disagrees on CR or type, say so loudly.
        const f = facetsOf(e);
        if (f.cr !== undefined && block.cr !== f.cr) problems.push(`${e.name}: CR ${block.cr} in Open5e, ${f.cr} in Notion`);
        if (f.type && block.type !== f.type) problems.push(`${e.name}: type ${block.type} in Open5e, ${f.type} in Notion`);
        creatures.push(block);
        process.stderr.write(`\r${creatures.length}/${entries.length}`.padEnd(14));
      } catch (err) {
        problems.push(`${e.name}: ${err.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  process.stderr.write('\n');
  creatures.sort((a, b) => a.name.localeCompare(b.name));

  const { presets, problems: presetProblems } = C.resolvePresets(creatures.map((c) => c.name));
  problems.push(...presetProblems);
  const out = {
    builtAt: new Date().toISOString(),
    rulesBuiltAt: window.BW_RULES.builtAt,
    attribution: 'Creature stat blocks: Open5e API, System Reference Document 5.2 (CC-BY-4.0). The list comes from the Notion Open5e Bestiary.',
    presets,
    creatures,
  };
  const file = path.join(__dirname, '..', 'data', 'creatures.js');
  // Never leave a half-built file: write beside it, then replace.
  fs.writeFileSync(file + '.tmp', 'window.BW_CREATURES = ' + JSON.stringify(out) + ';\n');
  if (problems.length) { fs.rmSync(file + '.tmp'); }
  else fs.renameSync(file + '.tmp', file);

  const types = {};
  for (const c of creatures) types[c.type] = (types[c.type] || 0) + 1;
  const noActions = creatures.filter((c) => !c.actions.length).map((c) => c.name);
  console.log(`${problems.length ? 'NOT WRITTEN' : 'Wrote hud/data/creatures.js'}: ${creatures.length} of ${entries.length} creatures.`);
  console.log(`With habitat data: ${creatures.filter((c) => c.environments.length).length}. Without actions: ${noActions.length}${noActions.length ? ` (${noActions.slice(0, 8).join(', ')})` : ''}.`);
  console.log('Types:', Object.entries(types).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  for (const p of problems) console.log(`PROBLEM ${p}`);
  process.exit(problems.length ? 1 : 0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
