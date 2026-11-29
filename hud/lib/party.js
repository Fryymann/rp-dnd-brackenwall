'use strict';
// Summarise Ian's raw D&D Beyond exports for the Party panel. Reads only; never edits them.
const fs = require('fs');
const path = require('path');

function readParty(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((file) => {
    try {
      const o = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      const c = (o.character && (o.character.data || o.character)) || {};
      return {
        file,
        characterId: o.characterId ? String(o.characterId) : null,
        name: c.name || '(unnamed)',
        species: (c.race && c.race.fullName) || '',
        classes: (c.classes || []).map((k) => `${(k.definition && k.definition.name) || '?'} ${k.level}`).join(' / '),
        baseHp: typeof c.baseHitPoints === 'number' ? c.baseHitPoints : null,
        exportedAt: o.exportedAt || null,
        url: o.characterId ? `https://www.dndbeyond.com/characters/${o.characterId}` : null,
      };
    } catch (e) {
      return { file, name: file, error: e.message };
    }
  });
}

module.exports = { readParty };
