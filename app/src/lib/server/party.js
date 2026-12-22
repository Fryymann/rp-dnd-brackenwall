// The party for the tracker: person records with a `pc` block, filled in from the newest D&D Beyond
// export of each character. Reads the exports only; never edits them. Numbers that are estimates
// (AC from equipped armour, HP for levels the export has not reached) are flagged so the tracker
// can say so; a record's own ac, hp or initiative replaces the estimate.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const mod = (score) => Math.floor((score - 10) / 2);
// Average hit points a level per class hit die (2024 rules, fixed value).
const HIT_DIE = { Barbarian: 12, Fighter: 10, Paladin: 10, Ranger: 10, Bard: 8, Cleric: 8, Druid: 8, Monk: 8, Rogue: 8, Warlock: 8, Artificer: 8, Sorcerer: 6, Wizard: 6 };

function scores(c) {
  const out = {};
  for (const s of c.stats ?? []) out[s.id] = s.value ?? 10;
  for (const s of c.bonusStats ?? []) if (s.value) out[s.id] += s.value;
  for (const list of Object.values(c.modifiers ?? {})) {
    for (const m of list ?? []) {
      const id = { 'strength-score': 1, 'dexterity-score': 2, 'constitution-score': 3, 'intelligence-score': 4, 'wisdom-score': 5, 'charisma-score': 6 }[m.subType];
      if (id && m.type === 'bonus' && typeof m.value === 'number') out[id] += m.value;
    }
  }
  for (const s of c.overrideStats ?? []) if (s.value) out[s.id] = s.value;
  return out;
}

function perLevelBonus(c) {
  let n = 0;
  for (const list of Object.values(c.modifiers ?? {})) for (const m of list ?? []) if (m.subType === 'hit-points-per-level' && m.type === 'bonus') n += m.value || 0;
  return n;
}

// One export file -> the numbers the tracker needs.
export function readExport(o) {
  const c = o.character?.data ?? o.character ?? {};
  const s = scores(c);
  const level = (c.classes ?? []).reduce((n, k) => n + (k.level || 0), 0) || 1;
  const conMod = mod(s[3] ?? 10);
  const dexMod = mod(s[2] ?? 10);
  const maxHp = c.overrideHitPoints || (c.baseHitPoints ?? 0) + (c.bonusHitPoints ?? 0) + (conMod + perLevelBonus(c)) * level;
  const worn = (c.inventory ?? []).filter((i) => i.equipped && i.definition?.armorClass);
  const armour = worn.find((i) => i.definition.armorTypeId !== 4);
  const shield = worn.some((i) => i.definition.armorTypeId === 4) ? 2 : 0;
  const type = armour?.definition.armorTypeId; // 1 light, 2 medium, 3 heavy
  const ac = (armour ? armour.definition.armorClass + (type === 1 ? dexMod : type === 2 ? Math.min(2, dexMod) : 0) : 10 + dexMod) + shield;
  const mainClass = [...(c.classes ?? [])].sort((a, b) => b.level - a.level)[0]?.definition?.name ?? '';
  return {
    characterId: String(o.characterId ?? c.id ?? ''),
    exportName: c.name ?? '',
    className: mainClass,
    species: c.race?.fullName ?? '',
    level, maxHp, ac, initiative: dexMod, conMod, perLevel: perLevelBonus(c),
    exportedAt: o.exportedAt ?? null,
  };
}

// The newest export per character ID in a folder.
export function readExports(dir) {
  const byId = new Map();
  const problems = [];
  if (!existsSync(dir)) return { byId, problems: [`No exports folder at ${dir}`] };
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    try {
      const e = { ...readExport(JSON.parse(readFileSync(join(dir, file), 'utf8'))), file };
      const prev = byId.get(e.characterId);
      if (!prev || (e.exportedAt ?? e.file) > (prev.exportedAt ?? prev.file)) byId.set(e.characterId, e);
    } catch (err) {
      problems.push(`${file}: ${err.message}`);
    }
  }
  return { byId, problems };
}

// Party members from the content's person records. overrides: id -> { ac, maxHp } set at the table.
export function partyFrom(content, exports, overrides = {}) {
  const people = (content?.byType.person ?? []).filter((e) => e.record.pc);
  return people.map(({ id, record }) => {
    const pc = record.pc;
    const ex = exports.byId.get(pc.dndBeyond) ?? null;
    const level = pc.level ?? ex?.level ?? 1;
    const die = HIT_DIE[ex?.className] ?? 8;
    const missing = ex ? Math.max(0, level - ex.level) : 0;
    const estHp = ex ? ex.maxHp + missing * (die / 2 + 1 + ex.conMod + ex.perLevel) : null;
    const o = overrides[id] ?? {};
    const pick = (table, own, est) => (table !== undefined ? [table, 'set at the table'] : own !== undefined ? [own, 'content'] : est !== null && est !== undefined ? [est, 'estimate'] : [null, 'missing']);
    const [ac, acFrom] = pick(o.ac, pc.ac, ex?.ac);
    const [maxHp, hpPick] = pick(o.maxHp, pc.hp, estHp);
    const hpFrom = hpPick === 'estimate' && !missing ? 'export' : hpPick; // the export is at this level: its own HP
    return {
      id, name: record.name, player: pc.player, className: ex?.className ?? '', level,
      ac, maxHp, initiative: pc.initiative ?? ex?.initiative ?? 0,
      from: { ac: acFrom, hp: hpFrom, export: ex ? `${ex.file} (level ${ex.level})` : 'no export found' },
    };
  });
}
