// Small helpers shared by the API routes.
import { getCore } from './core.js';
import { getMap } from './map.js';
import { playerView } from './projection.js';
import { nearView } from './crawl.js';
import { budgetParty } from '../tracker.js';
import { districtList, districtRecords, geometryFor } from './district.js';

export const refuse = (status, error) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });
export const json = (body) => Response.json(body, { headers: { 'cache-control': 'no-store' } });

// JSON only, so another website cannot post a form here without a preflight this server never grants.
export async function readJson(request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) throw Object.assign(new Error('Send JSON.'), { status: 415 });
  try { return await request.json(); } catch { throw Object.assign(new Error('That is not JSON.'), { status: 400 }); }
}

// The district's buildings and homes, for Home: name, kind, hours and who keeps the place.
function wardList(content) {
  const places = content?.byType.place ?? [];
  const districts = new Set(places.filter((e) => e.record.kind === 'district').map((e) => e.id));
  const keeper = (id) => (content.byType.person ?? []).find((e) => e.record.place === id)?.record.name ?? null;
  return places.filter((e) => districts.has(e.record.parent) && ['building', 'home'].includes(e.record.kind))
    .map(({ record: r }) => ({ id: r.id, name: r.name, kind: r.kind, hours: r.hours ?? null, keeper: keeper(r.id), crawl: (r.links ?? []).find((l) => content.index.get(l)?.record.kind === 'crawl') ?? null }));
}

// Buildings outside any district (The Lantern & Quill by the Freight Bridge), for Home.
function elsewhereList(content) {
  const places = content?.byType.place ?? [];
  const districts = new Set(places.filter((e) => e.record.kind === 'district').map((e) => e.id));
  const keeper = (id) => (content.byType.person ?? []).find((e) => e.record.place === id)?.record.name ?? null;
  return places.filter((e) => e.record.kind === 'building' && !districts.has(e.record.parent))
    .map(({ record: r }) => ({ id: r.id, name: r.name, kind: r.kind, hours: r.hours ?? null, keeper: keeper(r.id) }));
}

// Everything the DM screens need.
export function dmState() {
  const core = getCore();
  const state = core.events.state();
  return {
    state,
    party: state.party && { ...state.party, name: core.nameOf(state.party.place) },
    recent: core.recent(5),
    content: core.contentReport(),
    crawls: (core.content()?.byType.place ?? []).filter((e) => e.record.kind === 'crawl').map((e) => ({ id: e.id, name: e.record.name, status: e.record.status ?? 'draft' })),
    ward: wardList(core.content()),
    elsewhere: elsewhereList(core.content()),
    districts: districtList(core.content()),
    players: core.auth.players(),
    members: core.party(),
    budgetParty: budgetParty(state, core.party()),
    near: nearView(core.content(), state),
    samples: core.samples,
    marker: getMap().location.get(),
    openDisplay: core.openDisplay,
    openPlay: core.openPlay,
    minPassword: core.auth.minPassword,
  };
}

// Everything a player screen may see (see projection.js).
export function districtMapOf(content, id) {
  const geo = geometryFor(content, id);
  return geo ? { geo, recs: districtRecords(content, id) } : null;
}
export function playerState(account) {
  const content = getCore().content();
  return playerView({ state: getCore().events.state(), content, party: getMap().location.get(), account, districtMap: (id) => districtMapOf(content, id) });
}

// Server-Sent Events: sends `payload()` now and after every change, with a keep-alive comment so
// phones and proxies do not drop a quiet connection.
export function stream(payload, signal) {
  const core = getCore();
  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream({
    start(controller) {
      const send = () => { try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload())}\n\n`)); } catch { stop(); } };
      const unlisten = core.listen(send);
      const ping = setInterval(() => { try { controller.enqueue(encoder.encode(': keep-alive\n\n')); } catch { stop(); } }, 25_000);
      stop = () => { unlisten(); clearInterval(ping); try { controller.close(); } catch {} };
      signal?.addEventListener('abort', stop);
      controller.enqueue(encoder.encode('retry: 2000\n\n'));
      send();
    },
    cancel() { stop(); },
  });
  return new Response(body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' } });
}
