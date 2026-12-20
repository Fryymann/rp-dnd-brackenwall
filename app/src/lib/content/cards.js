// Stat lines as compact text cards in the Combat Toolkit's format, for review and print.
import { DEFAULT_PARTY, PRESETS, applyMultipliers, budget, damageText, estimate, xpOf } from './statline.js';

const sign = (n) => (n >= 0 ? `+${n}` : `${n}`);
const ABIL = { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' };
const SAVE = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };

export function actionLine(a) {
  const head = `**${a.name}${a.uses && a.uses !== 'at will' ? ` (${a.uses})` : ''}.**`;
  const parts = [];
  if (a.kind === 'save') {
    parts.push(`${SAVE[a.save.ability]} save DC ${a.save.dc}${a.area ? `; ${a.area}` : ''}.`);
    if (a.damage) parts.push(`Failure: ${a.damage.dice} ${a.damage.type}${a.fail && a.fail !== 'Full damage.' ? `; ${a.fail}` : '.'}`);
    else if (a.fail) parts.push(`Failure: ${a.fail}`);
    if (a.success) parts.push(`Success: ${a.success}`);
  } else if (a.toHit !== undefined) {
    const kind = { melee: 'Melee', ranged: 'Ranged', spell: 'Ranged spell-like' }[a.kind] || 'Attack';
    const reach = [a.reach && `reach ${a.reach} ft.`, a.range && `range ${a.range.join('/')} ft.`].filter(Boolean).join(', ');
    parts.push(`${kind}, ${sign(a.toHit)} to hit${reach ? `, ${reach}` : ''}, one target${a.times > 1 ? `, ${a.times} attacks per action` : ''}.`);
    if (a.damage) parts.push(`Hit: ${damageText(a.damage)}.`);
  }
  if (a.rider) parts.push(a.rider);
  if (a.text) parts.push(a.text);
  return `${head} ${parts.join(' ')}`.trim();
}

export function statlineCard(s, { party = DEFAULT_PARTY } = {}) {
  const est = estimate(s);
  const saves = Object.entries(s.saves || {}).map(([k, v]) => `${ABIL[k]} ${sign(v)}`).join(', ');
  const hard = applyMultipliers(s, 'hard');
  const quick = applyMultipliers(s, 'quick');
  const out = [
    `### ${s.name} \`${s.id}\``,
    '',
    `*Homebrew reskin${s.reskinOf ? ` (${s.reskinOf})` : ''}, ${s.chassis} chassis, ${s.status}. Not an official stat block.*`,
    '',
    `${s.size} ${s.creatureType} | AC ${s.ac}${s.acNote ? ` (${s.acNote})` : ''} | HP ${s.hp} | Speed ${s.speed ?? 30} ft.${s.speedNote ? `, ${s.speedNote}` : ''} | Initiative ${sign(s.initiative ?? 1)} | Passive Perception ${s.passive ?? 11}`,
    `Checks/saves: +0${saves ? ` except ${saves}` : ''} (homebrew shortcut) | Senses: ${s.senses || 'normal vision'} | Unlisted traits absent`,
  ];
  if (s.look) out.push('', `*${s.look}*`);
  out.push('');
  for (const t of s.traits || []) out.push(`- **${t.name}.** ${t.text}`);
  for (const a of s.actions) out.push(`- ${actionLine(a)}`);
  for (const sp of s.special || []) out.push(`- SPECIAL: ${actionLine(sp)}`);
  if (s.lair) {
    out.push(`- **Lair actions** (initiative ${s.lair.initiative ?? 20}).${s.lair.text ? ` ${s.lair.text}` : ''}`);
    for (const l of s.lair.actions) out.push(`  - **${l.name}.** ${l.text}`);
  }
  out.push(`- **Tactics.** ${s.tactics}`);
  if (s.morale) out.push(`- **Morale.** ${s.morale}`);
  out.push('', `XP ${s.xp ?? est.xp} (estimated CR ${est.crLabel}: defence ${est.defensive}, offence ${est.offensive}, ${est.dpr} damage a round).`
    + ` Quick: HP ${quick.hp}, ${xpOf(s, 'quick')} XP. Hard: HP ${hard.hp}, AC ${hard.ac}, ${sign(hard.actions.find((a) => a.toHit !== undefined)?.toHit ?? 0)} to hit, ${xpOf(s, 'hard')} XP.`);
  if (s.notes) out.push('', `> ${s.notes}`);
  return out.join('\n');
}

export function statlineBook(file, { party = DEFAULT_PARTY } = {}) {
  const b = budget(party);
  const p = (k) => PRESETS[k];
  const chassis = (file.chassis || []).map((c) => `| ${c.name} | ${c.ac} | ${c.hp} | +${c.toHit} | +${c.damageBonus} | ${c.dc} | ${c.notes || ''} |`);
  return [
    `# ${file.meta.title}`,
    '',
    '<!-- Generated from content/library/statlines.json by `npm run cards`. Do not edit by hand. -->',
    '',
    ...(file.meta.notes || []).map((n) => `- ${n}`),
    '',
    `Budget for ${party.size} level ${party.level} characters (2024): Low ${b.low} XP, Moderate ${b.moderate} XP, High ${b.high} XP.`,
    `Presets: Quick HP ×${p('quick').hp}; Standard as written; Hard HP ×${p('hard').hp}, damage ×${p('hard').damage}, +${p('hard').toHit} to hit and DCs, +${p('hard').ac} AC.`,
    '',
    '## Chassis',
    '',
    '| Job | AC | HP | To hit | Damage bonus | DC | Notes |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...chassis,
    '',
    '## Stat lines',
    '',
    ...file.statlines.map((s) => `${statlineCard(s, { party })}\n`),
  ].join('\n');
}
