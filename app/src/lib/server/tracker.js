// The tracker: reads the outline file, keeps the last good copy, and applies Ian's actions.
import { readFileSync } from 'node:fs';
import { parseOutline } from '../outline.js';
import { buildView } from '../view.js';
import { openStore } from './store.js';

export class BadAction extends Error {}

const need = (ok, message) => { if (!ok) throw new BadAction(message); };
const isSession = (s) => s === null || s === undefined || typeof s === 'string';

export function createTracker({ dbFile, outlineFile, now }) {
  const store = openStore(dbFile, { now });
  let outline = null;
  let problems = [];

  function reload() {
    let text = null;
    try {
      text = readFileSync(outlineFile, 'utf8');
    } catch (e) {
      problems = [`Cannot read the outline file ${outlineFile} (${e.code ?? e.message}).`];
    }
    if (text !== null) {
      const parsed = parseOutline(text);
      if (parsed.ok) {
        outline = parsed.outline;
        problems = [];
        if (store.getMeta('outline') !== text) store.setMeta('outline', text);
        store.rememberLabels(outline.layers.flatMap((l) => l.discoveries));
      } else {
        problems = parsed.problems;
      }
    }
    if (!outline) {
      const saved = store.getMeta('outline');
      if (saved) outline = parseOutline(saved).outline ?? null;
    }
    return view();
  }

  function view() {
    return { ...buildView(outline ?? { title: 'Discoveries', layers: [] }, store.snapshot()), problems };
  }

  const knownDiscovery = (id) => need(outline?.layers.some((l) => l.discoveries.some((d) => d.id === id)), `Unknown discovery: ${id}`);

  function act(action) {
    need(action && typeof action === 'object', 'No action.');
    const { type, id, found, text, session } = action;
    if (type === 'found') {
      knownDiscovery(id);
      need(typeof found === 'boolean', '"found" must be true or false.');
      store.setFound(id, found);
    } else if (type === 'note' || type === 'sessionNote') {
      if (type === 'note') knownDiscovery(id);
      need(typeof text === 'string' && isSession(session), 'A note needs text.');
      if (type === 'note') store.setNote(id, text, session ?? null);
      else store.setSessionNote(text, session ?? null);
    } else if (type === 'currentLayer') {
      need(outline?.layers.some((l) => l.id === id), `Unknown layer: ${id}`);
      store.setCurrentLayer(id);
    } else if (type === 'finishSetup') {
      store.finishSetup();
    } else if (type === 'refresh') {
      return reload();
    } else {
      throw new BadAction(`Unknown action: ${type}`);
    }
    return view();
  }

  reload();
  return { view, reload, act, store, close: () => store.close() };
}
