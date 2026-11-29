#!/usr/bin/env node
'use strict';
// Run after dropping new or re-exported D&D Beyond characters into dnd_beyond_exports/.
// Rebuilds the HUD snapshot (Notion + exports) and reports what changed in the party tables.
// It does not touch git; commit and push afterwards (see .claude/skills/brackenwall-sync).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT } = require('./env.js');
const { readParty } = require('../lib/party.js');
const { sources } = require('../sources.js');

const SNAP = path.join(__dirname, '..', 'data', 'snapshot.js');

function previousParty() {
  try {
    const t = fs.readFileSync(SNAP, 'utf8');
    return JSON.parse(t.slice(t.indexOf('=') + 1).replace(/;\s*$/, '')).party || [];
  } catch (e) {
    return [];
  }
}

const before = new Map(previousParty().filter((c) => c.characterId).map((c) => [String(c.characterId), c]));
const build = spawnSync(process.execPath, [path.join(__dirname, 'build-snapshot.js')], { stdio: 'inherit' });
const after = readParty(path.join(ROOT, 'dnd_beyond_exports'));
const pcIds = (sources.playerCharacterIds || []).map(String);

console.log('\nD&D Beyond exports (newest export of each character):');
for (const c of after) {
  if (c.error) { console.log(`  ERROR     ${c.file}: ${c.error}`); continue; }
  const b = before.get(c.characterId);
  const status = !b ? 'NEW' : b.exportedAt !== c.exportedAt ? 'UPDATED' : 'unchanged';
  const role = pcIds.includes(c.characterId) ? 'player character' : 'on-hand';
  const versions = c.versions > 1 ? `, newest of ${c.versions} export files` : '';
  console.log(`  ${status.padEnd(9)} ${c.name} — ${c.classes || 'no class'} — id ${c.characterId} — ${role}${versions}`);
}
if (after.some((c) => !c.error && !before.has(c.characterId))) {
  console.log('\nNew characters show as on-hand. If one is a player character, add its id to');
  console.log('playerCharacterIds in hud/sources.js and run `npm run sync` again.');
}
process.exit(build.status || (after.some((c) => c.error) ? 1 : 0));
