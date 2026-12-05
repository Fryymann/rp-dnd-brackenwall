// Outline + stored data → what the screen shows. Pure: no files, no database.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const prefixOf = (id) => id.split('-')[0];

function sessionLabels(sessions) {
  const labels = new Map([['before-tracking', 'before tracking']]);
  const perDate = new Map();
  for (const s of sessions) {
    if (!s.date) continue;
    const n = (perDate.get(s.date) ?? 0) + 1;
    perDate.set(s.date, n);
    const [, month, day] = s.date.split('-').map(Number);
    labels.set(s.id, `${MONTHS[month - 1]} ${day}${n > 1 ? ` (${n})` : ''}`);
  }
  return labels;
}

export function buildView(outline, snapshot) {
  const { sessions, marks, writable } = snapshot;
  const labels = sessionLabels(sessions);
  const order = new Map(sessions.map((s, i) => [s.id, i]));
  const byDiscovery = new Map();
  for (const m of [...marks].sort((a, b) => order.get(a.sessionId) - order.get(b.sessionId))) {
    if (!byDiscovery.has(m.discoveryId)) byDiscovery.set(m.discoveryId, []);
    byDiscovery.get(m.discoveryId).push(m);
  }

  // The latest session that says found or not found wins; notes are listed oldest first.
  function stateOf(id) {
    const state = { found: false, foundIn: null, note: '', earlierNotes: [] };
    for (const m of byDiscovery.get(id) ?? []) {
      if (m.found !== null) { state.found = m.found; state.foundIn = m.found ? labels.get(m.sessionId) : null; }
      if (!m.note) continue;
      if (m.sessionId === writable) state.note = m.note;
      else state.earlierNotes.push({ label: labels.get(m.sessionId), text: m.note });
    }
    return state;
  }

  const layers = outline.layers.map((layer) => {
    const discoveries = layer.discoveries.map((d) => ({ ...d, ...stateOf(d.id) }));
    return {
      id: layer.id, title: layer.title, current: layer.id === snapshot.currentLayer,
      found: discoveries.filter((d) => d.found).length, total: discoveries.length, discoveries,
    };
  });

  // Ticks on discoveries since removed from this plotline. Another plotline's stay out of sight.
  const listed = new Set(layers.flatMap((l) => l.discoveries.map((d) => d.id)));
  const prefixes = new Set([...listed].map(prefixOf));
  const orphans = [...byDiscovery.keys()]
    .filter((id) => !listed.has(id) && prefixes.has(prefixOf(id)))
    .map((id) => {
      const { found, foundIn, note, earlierNotes } = stateOf(id);
      const notes = note ? earlierNotes.concat({ label: labels.get(writable), text: note }) : earlierNotes;
      return { id, label: snapshot.labels[id] ?? id, found, foundIn, earlierNotes: notes };
    });

  const open = sessions.find((s) => s.id === writable);
  return {
    title: outline.title,
    setupDone: snapshot.setupDone,
    writable,
    sessionLabel: writable === null ? null : labels.get(writable),
    changes: marks.filter((m) => m.sessionId === writable).length + (open?.note ? 1 : 0),
    sessionNote: open?.note ?? '',
    earlierSessionNotes: sessions.filter((s) => s.note && s.id !== writable).map((s) => ({ label: labels.get(s.id), text: s.note })),
    layers,
    orphans,
  };
}
