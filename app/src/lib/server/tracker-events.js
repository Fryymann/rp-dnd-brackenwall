// Event types for the tracker: the fight, the dungeon rounds, and what is near. Each has check (throws
// BadEvent through `need`), apply (changes state) and describe (one line for "Just happened").
// Fights store everything they need when they start (stat lines included), so a later content edit
// never changes a fight already in the log.
import { PRESETS } from '../content/statline.js';
import { CONDITIONS, ROUND_MINUTES, POOL_AT, SPENDS, NEAR_KINDS } from '../tracker.js';

export function trackerTypes({ need, isInt, isId }) {
  const text = (s, max = 300) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
  const findC = (s, key) => {
    need(s.fight, 'No fight is running.');
    const c = s.fight.combatants.find((x) => x.key === key);
    need(c, `No one called ${key} in this fight.`);
    return c;
  };
  // Checks need the state too: a hit on someone not in the fight is refused, not ignored.
  const checkFight = (d) => need(typeof d.key === 'string', 'key names a combatant.');

  return {
    'fight.start': {
      check: (d) => {
        const f = d.fight;
        need(f && text(f.name, 120), 'A fight needs a name.');
        need(PRESETS[f.preset], 'preset is quick, standard or hard.');
        need(Array.isArray(f.combatants) && f.combatants.length >= 1 && f.combatants.length <= 40, 'A fight has 1 to 40 rows.');
        const keys = new Set();
        for (const c of f.combatants) {
          need(typeof c.key === 'string' && !keys.has(c.key), 'Each row needs its own key.');
          keys.add(c.key);
          need(['pc', 'npc', 'ally'].includes(c.side), 'side is pc, npc or ally.');
          need(text(c.name, 80), 'Each row needs a name.');
          need(isInt(c.ac, 0, 40) && isInt(c.maxHp, 1, 2000), `${c.name}: AC and HP are whole numbers.`);
          need(Array.isArray(c.members) && c.members.length >= 1 && c.members.length <= 20, `${c.name}: 1 to 20 members.`);
          need(c.init === null || isInt(c.init, -10, 50), `${c.name}: initiative is a number or empty.`);
        }
      },
      apply: (s, d, e) => {
        s.fight = structuredClone(d.fight);
        s.fight.seq = e.seq;
        s.fight.round = 1;
        s.fight.turn = null;
        for (const c of s.fight.combatants) { c.conds ||= []; for (const m of c.members) m.damage ||= 0; }
      },
      describe: (d) => `Fight started: ${d.fight.name}`,
    },
    'fight.init': {
      check: (d) => { checkFight(d); need(isInt(d.init, -10, 50), 'Initiative is a whole number.'); },
      apply: (s, d) => { findC(s, d.key).init = d.init; },
      describe: (d) => `Initiative ${d.init} for ${d.name ?? d.key}`,
    },
    'fight.damage': {
      check: (d) => { checkFight(d); need(isInt(d.amount, -2000, 2000) && d.amount !== 0, 'Damage is a whole number; negative heals.'); need(d.member === undefined || isInt(d.member, 0, 19), 'member is a number.'); },
      apply: (s, d) => {
        const c = findC(s, d.key);
        const m = c.members[d.member ?? 0];
        need(m, 'No such member.');
        m.damage = Math.max(0, m.damage + d.amount);
      },
      describe: (d) => (d.amount > 0 ? `${d.name ?? d.key} took ${d.amount}` : `${d.name ?? d.key} healed ${-d.amount}`),
    },
    'fight.cond': {
      check: (d) => { checkFight(d); need(CONDITIONS.includes(d.cond), `Unknown condition: ${d.cond}`); need(typeof d.on === 'boolean', 'on is true or false.'); },
      apply: (s, d) => {
        const c = findC(s, d.key);
        c.conds = c.conds.filter((x) => x !== d.cond);
        if (d.on) c.conds.push(d.cond);
      },
      describe: (d) => `${d.name ?? d.key} ${d.on ? 'is' : 'is no longer'} ${d.cond}`,
    },
    'fight.preset': {
      check: (d) => need(PRESETS[d.preset], 'preset is quick, standard or hard.'),
      apply: (s, d) => { need(s.fight, 'No fight is running.'); s.fight.preset = d.preset; },
      describe: (d) => `Fight set to ${PRESETS[d.preset].label}`,
    },
    // A downed foe's body searched: the roll is made on the DM's screen and stored here, once.
    'fight.search': {
      check: (d) => {
        checkFight(d);
        need(isInt(d.member ?? 0, 0, 19), 'member is a number.');
        const r = d.result;
        need(r && Array.isArray(r.items) && r.items.length <= 4 && r.items.every((t) => text(t, 300)), 'result lists what was found.');
        need(r.coins === null || (isInt(r.coins?.n, 0, 100000) && ['cp', 'sp', 'gp'].includes(r.coins?.unit)), 'coins are a number and cp, sp or gp.');
        need(typeof r.gp === 'number' && r.gp >= 0 && r.gp <= 100000, 'gp is the value found.');
        need(r.none === undefined || text(r.none, 300), 'none is a sentence.');
      },
      apply: (s, d) => {
        const m = findC(s, d.key).members[d.member ?? 0];
        need(m, 'No such member.');
        need(!m.loot, 'That body has been searched.');
        m.loot = structuredClone(d.result);
      },
      describe: (d) => `Searched ${d.name ?? d.key}: ${[d.result.coins ? `${d.result.coins.n} ${d.result.coins.unit}` : '', ...d.result.items].filter(Boolean).join(', ') || 'nothing'}`,
    },
    // Whether the table display and phones show the fight (on by default).
    'fight.show': {
      check: (d) => need(typeof d.on === 'boolean', 'on is true or false.'),
      apply: (s, d) => { need(s.fight, 'No fight is running.'); s.fight.shown = d.on; },
      describe: (d) => (d.on ? 'Fight shown to the players' : 'Fight hidden from the players'),
    },
    // The client works out who acts next (it knows the order); the server only records it.
    'fight.turn': {
      check: (d) => { need(typeof d.key === 'string', 'key names who acts.'); need(isInt(d.round, 1, 999), 'round is a number.'); },
      apply: (s, d) => { findC(s, d.key); s.fight.turn = d.key; s.fight.round = d.round; },
      describe: (d) => `Round ${d.round}: ${d.name ?? d.key} acts`,
    },
    'fight.end': {
      check: (d) => { need(d.place === undefined || d.place === null || isId(d.place), 'place is an ID.'); },
      apply: (s, d, e) => {
        need(s.fight, 'No fight is running.');
        const found = s.fight.combatants.flatMap((c) => c.members.map((m) => m.loot).filter(Boolean));
        const coins = { cp: 0, sp: 0, gp: 0 };
        for (const f of found) if (f.coins) coins[f.coins.unit] += f.coins.n;
        const bodies = found.length ? { coins, items: found.flatMap((f) => f.items), gp: Math.round(found.reduce((a, f) => a + f.gp, 0) * 100) / 100 } : null;
        s.lastFight = { name: s.fight.name, encounter: s.fight.encounter ?? null, at: e.at, round: s.fight.round, loot: d.loot ?? null, bodies };
        if (d.place) (s.ticks[d.place] ||= {}).cleared = { at: e.at, minute: s.minute };
        if (s.fight.encounter) (s.ticks[s.fight.encounter] ||= {}).done = { at: e.at, minute: s.minute };
        s.minute += Math.max(1, Math.ceil(s.fight.round / 10)); // a round is 6 seconds; a fight costs at least a minute
        s.fight = null;
      },
      describe: (d) => `Fight over${d.name ? `: ${d.name}` : ''}${d.loot?.text ? ` · loot: ${d.loot.text}` : ''}`,
    },
    'pc.set': {
      check: (d) => {
        need(isId(d.id), 'id names a party member.');
        need(d.ac === undefined || d.ac === null || isInt(d.ac, 5, 30), 'AC is 5 to 30.');
        need(d.maxHp === undefined || d.maxHp === null || isInt(d.maxHp, 1, 400), 'HP is 1 to 400.');
      },
      apply: (s, d) => {
        const o = (s.pcs[d.id] ||= {});
        for (const k of ['ac', 'maxHp']) { if (d[k] === null) delete o[k]; else if (d[k] !== undefined) o[k] = d[k]; }
      },
      describe: (d) => `${d.name ?? d.id}: ${[d.ac != null && `AC ${d.ac}`, d.maxHp != null && `HP ${d.maxHp}`].filter(Boolean).join(', ') || 'back to the export'}`,
    },
    'budget.set': {
      check: (d) => need(d.party === null || (isInt(d.party?.size, 1, 8) && isInt(d.party?.level, 1, 20)), 'party is { size, level } or null.'),
      apply: (s, d) => { s.budgetParty = d.party; },
      describe: (d) => (d.party ? `Budget for ${d.party.size} level ${d.party.level} characters` : 'Budget from the party'),
    },

    'rounds.spend': {
      check: (d) => { need(SPENDS[d.action], `Unknown action: ${d.action}`); need(d.note === undefined || text(d.note, 120), 'A note is short text.'); },
      apply: (s, d) => {
        const n = SPENDS[d.action].rounds;
        const r = s.rounds;
        r.round += n;
        r.pool += n;
        s.minute += n * ROUND_MINUTES;
        r.log = [{ round: r.round, text: d.note || SPENDS[d.action].done }, ...r.log].slice(0, 8);
        if (r.pool >= POOL_AT && !r.prompt) r.prompt = { why: 'hour', text: `${r.pool} rounds since the last roll.` };
      },
      describe: (d) => `${d.note || SPENDS[d.action].done} (+${SPENDS[d.action].rounds} round${SPENDS[d.action].rounds === 1 ? '' : 's'})`,
    },
    'rounds.loud': {
      check: (d) => need(d.note === undefined || text(d.note, 120), 'A note is short text.'),
      apply: (s, d) => {
        const r = s.rounds;
        r.prompt = { why: 'loud', text: d.note || 'Something loud just happened.' };
        r.log = [{ round: r.round, text: d.note || 'Loud event' }, ...r.log].slice(0, 8);
      },
      describe: (d) => `Loud event${d.note ? `: ${d.note}` : ''}`,
    },
    'rounds.roll': {
      check: (d) => need(d.result && isInt(d.result.total, 1, 100), 'A roll has a total.'),
      apply: (s, d, e) => { s.rounds.prompt = null; s.rounds.pool = 0; s.rounds.lastRoll = { ...d.result, at: e.at, round: s.rounds.round }; },
      describe: (d) => `Wander roll ${d.result.total}: ${d.result.text ?? 'no table'}`,
    },
    'rounds.dismiss': {
      check: () => {},
      apply: (s) => { if (s.rounds.prompt?.why === 'hour') s.rounds.pool = 0; s.rounds.prompt = null; },
      describe: () => 'No wander roll this time',
    },
    'rounds.clear': {
      check: () => {},
      apply: (s) => { s.rounds.lastRoll = null; },
      describe: () => 'Wander result put away',
    },
    'rounds.reset': {
      check: () => {},
      apply: (s) => { s.rounds = { round: 0, pool: 0, prompt: null, log: [], lastRoll: null }; },
      describe: () => 'Left the dungeon: rounds back to 0',
    },

    'roll.made': {
      check: (d) => { need(['reaction', 'search', 'knock'].includes(d.result?.kind), 'A roll has a kind.'); need(isInt(d.result.total, 1, 100), 'A roll has a total.'); },
      apply: (s, d, e) => { s.rolls = [{ ...d.result, at: e.at, minute: s.minute }, ...s.rolls].slice(0, 5); },
      describe: (d) => `${{ reaction: 'Reaction', search: 'Search', knock: 'Knock' }[d.result.kind]} roll ${d.result.total}: ${d.result.text}`,
    },
    'guide.set': {
      check: (d) => need(typeof d.on === 'boolean', 'on is true or false.'),
      apply: (s, d) => { s.guide = d.on; },
      describe: (d) => (d.on ? 'The guide joined the party' : 'The guide left the party'),
    },
    'near.add': {
      check: (d) => { need(NEAR_KINDS[d.kind], `kind is ${Object.keys(NEAR_KINDS).join(', ')}.`); need(text(d.text, 200), 'Say what it is, in under 200 characters.'); },
      apply: (s, d, e) => { s.near.push({ id: e.seq, kind: d.kind, text: d.text.trim(), round: s.rounds.round, minute: s.minute }); },
      describe: (d) => `${NEAR_KINDS[d.kind].label}: ${d.text}`,
    },
    'near.remove': {
      check: (d) => need(isInt(d.id, 1), 'id names an entry.'),
      apply: (s, d) => { s.near = s.near.filter((n) => n.id !== d.id); },
      describe: (d) => `Cleared from Near${d.text ? `: ${d.text}` : ''}`,
    },
  };
}
