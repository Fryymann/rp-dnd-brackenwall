'use strict';
// Shared by the build scripts. Reads NOTION_TOKEN from the environment or the repo's .env.
// Never prints the token.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

function loadToken() {
  if (process.env.NOTION_TOKEN) return process.env.NOTION_TOKEN.trim();
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return '';
  const line = fs.readFileSync(envFile, 'utf8').split(/\r?\n/).find((l) => /^NOTION_TOKEN=/.test(l));
  return line ? line.slice('NOTION_TOKEN='.length).trim().replace(/^["']|["']$/g, '') : '';
}

const SNAPSHOT = path.join(ROOT, 'hud', 'data', 'snapshot.js');

// The last written hud/data/snapshot.js as an object, or null.
function readSnapshot() {
  try {
    const t = fs.readFileSync(SNAPSHOT, 'utf8');
    return JSON.parse(t.slice(t.indexOf('=') + 1).replace(/;\s*$/, ''));
  } catch (err) {
    return null;
  }
}

module.exports = { ROOT, SNAPSHOT, loadToken, readSnapshot };
