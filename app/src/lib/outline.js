// Plotline text (the "Active plot outline" section as written in Notion) → layers and discoveries.
// Only that section is read, and only lines that carry IDs; everything else is for people.
const SECTION = /^##\s+active plot outline/i;
const LAYER = /^###\s+\[([A-Z]{2,6}-L\d+)\]\s*(.*)$/;
const ITEM = /^(?:\d+\.|[-*])\s+(.*)$/;
const DISCOVERY = /^\[([A-Z]{2,6}-\d{2,})\]\s*(.*)$/;
const LABEL = /^(?:\*\*(.+?)\*\*|<b>(.+?)<\/b>)\s*(.*)$/;

const clip = (s) => (s.length > 60 ? `${s.slice(0, 60)}…` : s);

export function parseOutline(text) {
  const lines = String(text).replace(/^﻿/, '').replace(/\r/g, '').replace(/\\([[\]])/g, '$1').split('\n');
  const title = lines.map((l) => /^#\s+(.+)$/.exec(l)).find(Boolean)?.[1].trim() || 'Discoveries';
  const start = lines.findIndex((l) => SECTION.test(l));
  if (start < 0) return { ok: false, problems: ['There is no "Active plot outline" section.'] };

  const layers = [];
  const problems = [];
  const seen = new Set();
  const claim = (id) => { if (seen.has(id)) problems.push(`${id} is used more than once.`); seen.add(id); };
  let layer = null;
  let discovery = null;

  for (const line of lines.slice(start + 1)) {
    if (/^##?\s/.test(line)) break;
    if (!line.trim()) continue;
    if (/^###/.test(line)) {
      const m = LAYER.exec(line);
      discovery = null;
      layer = null;
      if (m) { claim(m[1]); layer = { id: m[1], title: m[2].trim(), discoveries: [] }; layers.push(layer); }
      continue;
    }
    if (/^\s/.test(line)) {
      const nested = DISCOVERY.exec(ITEM.exec(line.trim())?.[1] ?? '');
      if (nested) {
        problems.push(`${nested[1]} is indented, so it is not read as a discovery. Move it to the start of its line.`);
        discovery = null;
        continue;
      }
      if (discovery) discovery.detail = `${discovery.detail} ${line.trim().replace(ITEM, '$1')}`.trim();
      continue;
    }
    discovery = null;
    const item = ITEM.exec(line);
    if (!item) continue;
    const found = DISCOVERY.exec(item[1]);
    if (!layer) {
      if (found) problems.push(`${found[1]} is not under a layer heading with an ID.`);
      continue;
    }
    if (!found) { problems.push(`${layer.id} has a line with no ID: "${clip(item[1])}"`); continue; }
    claim(found[1]);
    const label = LABEL.exec(found[2]);
    if (!label) { problems.push(`${found[1]} has no bold label.`); continue; }
    discovery = {
      id: found[1],
      label: (label[1] || label[2]).trim().replace(/:$/, ''),
      detail: label[3].replace(/^:/, '').trim(),
    };
    layer.discoveries.push(discovery);
  }

  if (!layers.length) problems.push('The outline section has no layers (a "###" heading starting with a layer ID).');
  return problems.length ? { ok: false, problems } : { ok: true, outline: { title, layers } };
}
