// The versioned API: keys, and which characters it hands out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { allowed } from '../src/lib/access.js';
import { openApiKeys } from '../src/lib/server/api-keys.js';
import { characterExport, characterList } from '../src/lib/server/characters.js';
import { readExports } from '../src/lib/server/party.js';
import { loadContent } from '../src/lib/content/load.js';

const KEY = 'k'.repeat(40);

test('api keys: the right key names its holder, anything else is refused', () => {
  const keys = openApiKeys(`ryan:${KEY}, josh:${'j'.repeat(40)}`);
  assert.deepEqual(keys.problems, []);
  assert.equal(keys.holderOf(`Bearer ${KEY}`), 'ryan');
  assert.equal(keys.holderOf(`bearer ${'j'.repeat(40)}`), 'josh');
  for (const bad of [null, '', KEY, `Basic ${KEY}`, 'Bearer ', `Bearer ${KEY}x`, 'Bearer ryan']) assert.equal(keys.holderOf(bad), null, String(bad));
  assert.equal(openApiKeys('').holderOf('Bearer '), null, 'no keys set means nobody gets in');
});

test('api keys: a short or unnamed key is left out, and the warning does not repeat it', () => {
  const keys = openApiKeys(`ryan:hunter2,${KEY}`);
  assert.equal(keys.problems.length, 2);
  assert.ok(!keys.problems.join().includes('hunter2') && !keys.problems.join().includes(KEY));
  assert.equal(keys.holderOf('Bearer hunter2'), null);
  assert.equal(keys.holderOf(`Bearer ${KEY}`), null);
});

test('an api key opens /api/v1 only', () => {
  assert.equal(allowed('/api/v1/characters', null), false);
  assert.equal(allowed('/api/v1/characters', { role: 'player' }), false);
  assert.equal(allowed('/api/v1/characters', null, { apiKey: 'ryan' }), true);
  assert.equal(allowed('/api/v1/characters', { role: 'dm' }), true);
  for (const p of ['/', '/api/core', '/api/v10/characters', '/api/v1x', '/tracker']) assert.equal(allowed(p, null, { apiKey: 'ryan' }), false, p);
});

test('characters: only player characters, and the newest export byte for byte', () => {
  const content = loadContent(join(import.meta.dirname, '../../content'));
  const dir = mkdtempSync(join(tmpdir(), 'bw-api-'));
  try {
    const put = (file, characterId, name, exportedAt) => writeFileSync(join(dir, file), JSON.stringify({ exportedAt, characterId, character: { name } }));
    put('a-old.json', '173864588', 'Old', '2026-11-28T00:00:00Z');
    put('b-new.json', '173864588', 'New', '2026-12-20T00:00:00Z');
    put('c-npc.json', '173870453', 'On-hand', '2026-12-20T00:00:00Z');
    const exports = readExports(dir);
    assert.deepEqual(characterList(content, exports).map((c) => [c.id, c.name, c.player, c.exportedAt]), [['173864588', 'Merriweather', 'Ryan', '2026-12-20T00:00:00Z']]);
    const got = characterExport(content, exports, dir, '173864588');
    assert.deepEqual(got.body, readFileSync(join(dir, 'b-new.json')));
    for (const id of ['173870453', '174113810', 'c-npc.json', '../x']) assert.equal(characterExport(content, exports, dir, id), null, id);
    assert.equal(characterExport(null, exports, dir, '173864588'), null, 'no content loaded means nothing is served');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
