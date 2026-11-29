'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readParty } = require('../lib/party.js');

test('readParty summarises exports and ignores other files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-party-'));
  fs.writeFileSync(path.join(dir, 'a.json'), JSON.stringify({
    exportedAt: '2026-11-28T16:43:02.886Z', characterId: 123,
    character: { data: { name: 'Merriweather', race: { fullName: 'Dwarf' }, classes: [{ level: 5, definition: { name: 'Ranger' } }], baseHitPoints: 34 } },
  }));
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'ignored');
  assert.deepEqual(readParty(dir), [{
    file: 'a.json', characterId: '123', name: 'Merriweather', species: 'Dwarf', classes: 'Ranger 5', baseHp: 34,
    exportedAt: '2026-11-28T16:43:02.886Z', url: 'https://www.dndbeyond.com/characters/123',
  }]);
});

test('readParty reads a character without a data wrapper', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-party-'));
  fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ characterId: 9, character: { name: 'Cleric', classes: [] } }));
  assert.equal(readParty(dir)[0].name, 'Cleric');
});

test('readParty reports a broken file instead of crashing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-party-'));
  fs.writeFileSync(path.join(dir, 'bad.json'), '{nope');
  const [c] = readParty(dir);
  assert.equal(c.file, 'bad.json');
  assert.ok(c.error);
});

test('readParty returns [] for a missing folder', () => {
  assert.deepEqual(readParty(path.join(os.tmpdir(), 'bw-no-such-dir-xyz')), []);
});
