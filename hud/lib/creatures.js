'use strict';
// Creature stat blocks for the DM atlas. The Notion Open5e Bestiary decides WHICH creatures exist
// (names, CR, type) and links to Open5e for traits and actions; this turns the Open5e JSON into a
// compact stat block. Pure functions only, so tests need no network.

const ABILITIES = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
const SHORT = { strength: 'STR', dexterity: 'DEX', constitution: 'CON', intelligence: 'INT', wisdom: 'WIS', charisma: 'CHA' };

// What the atlas offers in the city. Names must exist in the Bestiary; the build fails if one does not.
// These are suggestions Ian can change, not canon.
const CITY_PRESETS = [
  { id: 'ruffians', label: 'Ruffians & thugs', names: ['Tough', 'Tough Boss', 'Bandit', 'Bandit Captain'] },
  { id: 'watch', label: 'City watch', names: ['Guard', 'Guard Captain', 'Scout', 'Knight'] },
  { id: 'docks', label: 'Docks & smugglers', names: ['Pirate', 'Pirate Captain', 'Spy', 'Scout'] },
  { id: 'cultists', label: 'Cultists', names: ['Cultist', 'Cultist Fanatic', 'Priest Acolyte', 'Priest'] },
  { id: 'dangerous', label: 'Hired killers', names: ['Assassin', 'Spy', 'Gladiator', 'Berserker'] },
  { id: 'folk', label: 'Townsfolk', names: ['Commoner', 'Noble', 'Priest Acolyte', 'Guard'] },
];
// "Wilderness" is a set of creature types, because the Bestiary has almost no habitat data.
const WILD_TYPES = ['Beast', 'Plant', 'Fey', 'Monstrosity', 'Giant'];

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);
const feet = (n) => `${n} ft.`;
const label = (v) => (v && typeof v === 'object' ? v.name : v) || '';

// {walk:40, unit:'feet', fly:80} -> "40 ft., Fly 80 ft."
function speedText(speed) {
  if (!speed || typeof speed !== 'object') return '';
  const parts = [];
  for (const [k, v] of Object.entries(speed)) {
    if (k === 'unit' || k === 'hover' || num(v) === null) continue;
    parts.push(k === 'walk' ? feet(v) : `${k[0].toUpperCase()}${k.slice(1)} ${feet(v)}`);
  }
  if (speed.hover) parts.push('(hover)');
  return parts.join(', ');
}

function sensesText(c) {
  const parts = [];
  for (const [k, name] of [['blindsight_range', 'Blindsight'], ['darkvision_range', 'Darkvision'], ['tremorsense_range', 'Tremorsense'], ['truesight_range', 'Truesight']]) {
    if (num(c[k])) parts.push(`${name} ${feet(c[k])}`);
  }
  if (num(c.passive_perception) !== null) parts.push(`Passive Perception ${c.passive_perception}`);
  return parts.join(', ');
}

// Saving throws shown the way a stat block shows them: only the ones that differ from the plain modifier.
function savesText(c) {
  const out = [];
  for (const a of ABILITIES) {
    const score = num(c.ability_scores && c.ability_scores[a]);
    const save = num(c.saving_throws && c.saving_throws[a]);
    if (score === null || save === null) continue;
    if (save !== Math.floor((score - 10) / 2)) out.push(`${SHORT[a]} ${signed(save)}`);
  }
  return out.join(', ');
}

function skillsText(c) {
  const s = c.skill_bonuses || {};
  return Object.keys(s).filter((k) => num(s[k]) !== null).map((k) => `${k[0].toUpperCase()}${k.slice(1).replace(/_/g, ' ')} ${signed(s[k])}`).join(', ');
}

const crText = (cr) => ({ 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' }[cr] || String(cr));

// The Open5e link inside a Notion bestiary entry's text, or null.
function open5eUrl(entry) {
  const body = typeof entry.body === 'string' ? JSON.parse(entry.body) : entry.body || [];
  const text = body.map((b) => (b.rich || []).map((r) => r.text).join('')).join(' ');
  const m = text.match(/https:\/\/api\.open5e\.com\/v2\/creatures\/[\w.-]+\//);
  return m ? m[0] : null;
}

// Notion bestiary entry + its Open5e JSON -> one stat block.
function statBlock(entry, c) {
  const acts = (c.actions || []).slice().sort((a, b) => (a.order_in_statblock || 0) - (b.order_in_statblock || 0));
  const when = (a) => (a.action_type === 'BONUS_ACTION' ? 'Bonus action' : a.action_type === 'REACTION' ? 'Reaction' : 'Action');
  const move = (a) => ({ name: a.name, desc: a.desc || '' });
  const cr = num(c.challenge_rating);
  const out = {
    name: entry.name,
    notionUrl: entry.url,
    open5eUrl: open5eUrl(entry),
    type: label(c.type),
    size: label(c.size),
    alignment: c.alignment || '',
    cr: cr === null ? null : cr,
    crText: cr === null ? '' : crText(cr),
    xp: num(c.experience_points),
    ac: num(c.armor_class),
    acNote: c.armor_detail || '',
    hp: num(c.hit_points),
    hd: c.hit_dice || '',
    speed: speedText(c.speed),
    abilities: ABILITIES.map((a) => ({ k: SHORT[a], v: num(c.ability_scores && c.ability_scores[a]) })),
    saves: savesText(c),
    skills: skillsText(c),
    senses: sensesText(c),
    languages: (c.languages && c.languages.as_string) || '',
    resistances: (c.resistances_and_immunities && c.resistances_and_immunities.damage_resistances_display) || '',
    immunities: [c.resistances_and_immunities && c.resistances_and_immunities.damage_immunities_display, c.resistances_and_immunities && c.resistances_and_immunities.condition_immunities_display].filter(Boolean).join('; '),
    vulnerabilities: (c.resistances_and_immunities && c.resistances_and_immunities.damage_vulnerabilities_display) || '',
    environments: (c.environments || []).map(label).filter(Boolean),
    traits: (c.traits || []).map(move),
    actions: acts.filter((a) => !a.action_type || ['ACTION', 'BONUS_ACTION', 'REACTION'].includes(a.action_type)).map((a) => ({ ...move(a), when: when(a) })),
    legendary: acts.filter((a) => a.action_type === 'LEGENDARY_ACTION').map(move),
  };
  return out;
}

// Presets resolved against the real list. Anything that does not resolve is returned as `problems`.
function resolvePresets(names) {
  const have = new Set(names);
  const problems = [];
  const city = CITY_PRESETS.map((p) => {
    for (const n of p.names) if (!have.has(n)) problems.push(`city preset "${p.label}": no creature named ${n}`);
    return { id: p.id, label: p.label, names: p.names.filter((n) => have.has(n)) };
  });
  return { presets: { city, wild: { label: 'Wilderness', types: WILD_TYPES } }, problems };
}

module.exports = { CITY_PRESETS, WILD_TYPES, open5eUrl, statBlock, resolvePresets, speedText, sensesText, savesText, skillsText, crText };
