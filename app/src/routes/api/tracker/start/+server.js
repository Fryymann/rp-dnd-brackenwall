import { getCore } from '#lib/server/core.js';
import { buildFight, fightFromEncounter } from '#lib/server/crawl.js';
import { BadEvent } from '#lib/server/events.js';
import { dmState, json, readJson, refuse } from '#lib/server/http.js';

// Starts a fight: { encounter }, { wander: true } (the last wander roll), or { name, groups, preset }.
// The party comes in from content and the exports; NPC initiative is rolled here.
export async function POST({ request, locals }) {
  try {
    const body = await readJson(request);
    const core = getCore();
    const content = core.content();
    const state = core.events.state();
    if (state.fight) return refuse(409, `A fight is already running: ${state.fight.name}. End it first.`);
    const party = core.party();
    let fight;
    if (typeof body.encounter === 'string') {
      fight = fightFromEncounter(content, body.encounter, { party }, Math.random);
    } else if (body.wander === true) {
      const r = state.rounds.lastRoll;
      if (!r) return refuse(400, 'There is no wander roll to fight.');
      if (r.encounter) fight = fightFromEncounter(content, r.encounter, { party });
      else if (r.who?.length) fight = buildFight(content, { name: r.text.replace(/\.$/, ''), groups: r.who, party });
      else return refuse(400, 'That roll has no one to fight.');
    } else {
      if (!Array.isArray(body.groups) || !body.groups.length || body.groups.length > 8) return refuse(400, 'Pick 1 to 8 stat lines.');
      const groups = body.groups.map((g) => ({ statline: String(g.statline), count: Math.max(1, Math.min(20, Number(g.count) || 1)) }));
      const name = String(body.name ?? '').trim().slice(0, 120) || 'A fight';
      fight = buildFight(content, { name, groups, preset: body.preset ?? 'standard', party });
    }
    core.append('fight.start', { fight }, locals.account?.name ?? null);
    return json(dmState());
  } catch (e) {
    if (e instanceof BadEvent || e.status) return refuse(e.status ?? 400, e.message);
    throw e;
  }
}
