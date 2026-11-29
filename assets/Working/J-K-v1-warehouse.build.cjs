#!/usr/bin/env node
'use strict';
// Rough-outline scene maps for the warehouse (J) and the tunnel + workshop (K).
// Drafted by Clyde on 2026-11-28 for that night's session while Codex was unavailable.
// Source: Run Sheet, "Tonight's playable prep — warehouse to workshop" (Noti). Every layout
// here is a PROPOSED working sketch, not surveyed geometry or played fact.
//
// Writes editable SVGs to assets/Working/ and PNG exports (via headless Chrome, when
// available) next to them per the asset-index folder rules. Re-run from the repo root:
//   node assets/Working/J-K-v1-warehouse.build.cjs
// Codex: feel free to replace these with a proper v2; keep the J/K IDs.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const PX = 12; // pixels per foot; 5-ft grid square = 60 px
const INK = '#1b1b1b';
const SOFT = '#9a9a9a';
const DM = '#b3261e'; // DM-only marks are red

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function svgDoc(w, h, body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial, Helvetica, sans-serif">
<rect width="${w}" height="${h}" fill="#ffffff"/>
${body}
</svg>
`;
}

// Helpers take feet relative to an origin (ox, oy) in px.
function makeDraw(ox, oy) {
  const X = (ft) => ox + ft * PX;
  const Y = (ft) => oy + ft * PX;
  return {
    X, Y,
    grid(w, h) {
      let g = '';
      for (let x = 0; x <= w; x += 5) g += `<line x1="${X(x)}" y1="${Y(0)}" x2="${X(x)}" y2="${Y(h)}" stroke="#d9d9d9" stroke-width="1"/>`;
      for (let y = 0; y <= h; y += 5) g += `<line x1="${X(0)}" y1="${Y(y)}" x2="${X(w)}" y2="${Y(y)}" stroke="#d9d9d9" stroke-width="1"/>`;
      return g;
    },
    rect(x, y, w, h, o = {}) {
      return `<rect x="${X(x)}" y="${Y(y)}" width="${w * PX}" height="${h * PX}" fill="${o.fill || 'none'}" stroke="${o.stroke || INK}" stroke-width="${o.sw || 2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`;
    },
    line(x1, y1, x2, y2, o = {}) {
      return `<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="${o.stroke || INK}" stroke-width="${o.sw || 2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`;
    },
    text(x, y, s, o = {}) {
      return `<text x="${X(x)}" y="${Y(y)}" font-size="${o.size || 13}" fill="${o.fill || INK}" text-anchor="${o.anchor || 'middle'}"${o.bold ? ' font-weight="bold"' : ''}${o.italic ? ' font-style="italic"' : ''}>${esc(s)}</text>`;
    },
    dot(x, y, label, color) {
      return `<circle cx="${X(x)}" cy="${Y(y)}" r="${2.2 * PX}" fill="#fff" stroke="${color}" stroke-width="3"/>` +
        `<text x="${X(x)}" y="${Y(y) + 5}" font-size="14" font-weight="bold" fill="${color}" text-anchor="middle">${esc(label)}</text>`;
    },
  };
}

function crates(d, x, y, w, h, label, o = {}) {
  // Freight stack: outlined box with a cross so it reads as cover on a whiteboard.
  return d.rect(x, y, w, h, { fill: o.fill || '#f1ece3', sw: 2 }) +
    d.line(x, y, x + w, y + h, { stroke: SOFT, sw: 1 }) + d.line(x + w, y, x, y + h, { stroke: SOFT, sw: 1 }) +
    (label ? d.text(x + w / 2, y + h / 2 + 0.35, label, { size: 12 }) : '');
}

function header(title, sub, w) {
  return `<text x="24" y="34" font-size="22" font-weight="bold" fill="${INK}">${esc(title)}</text>` +
    `<text x="24" y="56" font-size="13" fill="#444">${esc(sub)}</text>` +
    `<text x="${w - 24}" y="34" font-size="13" font-weight="bold" fill="${DM}" text-anchor="end">DRAFT v1 · rough outline</text>`;
}

function scaleBar(x, y) {
  return `<line x1="${x}" y1="${y}" x2="${x + 10 * PX}" y2="${y}" stroke="${INK}" stroke-width="3"/>` +
    `<line x1="${x}" y1="${y - 6}" x2="${x}" y2="${y + 6}" stroke="${INK}" stroke-width="2"/>` +
    `<line x1="${x + 5 * PX}" y1="${y - 4}" x2="${x + 5 * PX}" y2="${y + 4}" stroke="${INK}" stroke-width="2"/>` +
    `<line x1="${x + 10 * PX}" y1="${y - 6}" x2="${x + 10 * PX}" y2="${y + 6}" stroke="${INK}" stroke-width="2"/>` +
    `<text x="${x + 5 * PX}" y="${y + 22}" font-size="12" text-anchor="middle" fill="${INK}">10 ft · grid squares are 5 ft</text>`;
}

function legend(x, y, items) {
  return items.map((it, i) => `<text x="${x}" y="${y + i * 20}" font-size="13" fill="${it.color || INK}">${esc(it.text)}</text>`).join('');
}

// ---------- J: warehouse (50 × 35 ft). North = street side with the loading doors.
function warehouse(dm) {
  const W = 1180;
  const H = 690;
  const d = makeDraw(70, 150); // warehouse interior origin
  let b = header(
    dm ? 'J · Warehouse — DM reference' : 'J · Warehouse',
    dm ? 'Proposed layout from the Run Sheet prep. Red = DM-only. Positions are suggestions, not established.'
      : 'Player-safe view. Proposed layout; not surveyed. Starting positions are set at the table.',
    W,
  );
  // Street strip and doors
  b += `<rect x="${d.X(-4)}" y="${d.Y(-6)}" width="${58 * PX}" height="${5 * PX}" fill="#eeeeee" stroke="none"/>`;
  b += d.text(8, -2.6, 'STREET', { size: 13, bold: true, fill: '#666' });
  b += d.grid(50, 35);
  // Walls (thick), leaving gaps for the front doors (x 20–30) and side door (east wall, y 15–19)
  b += d.line(0, 0, 20, 0, { sw: 6 }) + d.line(30, 0, 50, 0, { sw: 6 });
  b += d.line(50, 0, 50, 15, { sw: 6 }) + d.line(50, 19, 50, 35, { sw: 6 });
  b += d.line(50, 35, 0, 35, { sw: 6 }) + d.line(0, 35, 0, 0, { sw: 6 });
  // Front loading doors (double, swung open) and side door
  b += d.line(20, 0, 23.5, -3, { sw: 3 }) + d.line(30, 0, 26.5, -3, { sw: 3 });
  b += d.text(25, 1.8, 'front loading doors', { size: 12 });
  b += d.line(50, 15, 53, 17, { sw: 3 });
  b += d.text(53.5, 21.5, 'side door', { size: 12, anchor: 'start' });
  b += d.text(53.5, 23, '(to the street)', { size: 11, anchor: 'start', fill: '#555' });
  // Central aisle (cart width) — just a label and dashed edges
  b += d.line(19, 2, 19, 33, { stroke: SOFT, sw: 1, dash: '6 6' }) + d.line(31, 2, 31, 33, { stroke: SOFT, sw: 1, dash: '6 6' });
  b += `<text x="${d.X(25)}" y="${d.Y(20)}" font-size="13" fill="#777" text-anchor="middle" transform="rotate(-90 ${d.X(25)} ${d.Y(20)})">central aisle · cart width</text>`;
  // Freight and cover
  b += crates(d, 3, 3, 12, 7, 'freight stacks');
  b += crates(d, 34, 3, 13, 7, 'freight stacks');
  b += crates(d, 6, 14, 10, 4, 'low freight');
  b += crates(d, 36, 24, 11, 8, 'stacked crates');
  b += crates(d, 13, 27, 4, 5, '');
  // Movable crate near the back (hatch underneath in the DM version)
  b += crates(d, 6, 27, 5, 5, dm ? 'crate' : '', { fill: dm ? '#f6dede' : '#f1ece3' });
  // Packing desk
  b += d.rect(37, 14, 8, 4, { fill: '#e6eef6' }) + d.text(41, 16.6, 'packing desk', { size: 12 });

  if (dm) {
    b += d.rect(7, 28, 3, 3, { stroke: DM, sw: 3, dash: '5 4' });
    b += d.text(9.6, 34, 'hatch + stairs under the crate', { size: 11, fill: DM, bold: true, anchor: 'start' });
    b += d.text(8.5, 26.2, 'scrape marks · draft', { size: 11, fill: DM });
    b += d.dot(10, 21.5, 'D', DM);
    b += d.dot(14.5, 22, 'H', DM);
    b += d.text(41, 13, 'locked cash drawer: spare key', { size: 11, fill: DM });
    b += `<path d="M ${d.X(8.5)} ${d.Y(32)} L ${d.X(8.5)} ${d.Y(37.6)}" stroke="${DM}" stroke-width="3" marker-end="url(#arr)"/>`;
    b += d.text(10, 39.6, 'service tunnel → map K', { size: 12, fill: DM, bold: true, anchor: 'start' });
    b = `<defs><marker id="arr" markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${DM}"/></marker></defs>` + b;
  }
  // Compass, scale and legend
  b += `<text x="${W - 60}" y="96" font-size="14" font-weight="bold" text-anchor="middle" fill="${INK}">N</text>` +
    `<path d="M ${W - 60} 102 L ${W - 66} 122 L ${W - 60} 117 L ${W - 54} 122 z" fill="${INK}"/>`;
  b += scaleBar(d.X(30), d.Y(35) + 52);
  const items = [
    { text: 'About 50 × 35 ft (Run Sheet working sketch).' },
    { text: 'Boxes with a cross = freight; they give cover.' },
    { text: 'The aisle fits a cart being unloaded.' },
  ];
  if (dm) {
    items.push(
      { text: 'D = Darin, bound to a chair (proposed spot).', color: DM },
      { text: 'H = the remaining handler (proposed).', color: DM },
      { text: 'Hatch: found by scrape marks and a draft,', color: DM },
      { text: '  no mandatory roll.', color: DM },
      { text: 'Handler AC 12, HP 15, club +3, 1d4+1.', color: DM },
    );
  } else {
    items.push({ text: 'Mark the party and anyone inside at the table.' });
  }
  b += legend(d.X(60), d.Y(4), items);
  return svgDoc(W, H, b);
}

// ---------- K: hatch stairs, service tunnel (length unknown), reinforced door, workshop.
function workshop() {
  const W = 980;
  const H = 900;
  const d = makeDraw(110, 120);
  let b = `<defs><marker id="arr" markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${DM}"/></marker></defs>`;
  b += header('K · Service tunnel and workshop — DM reference',
    'Proposed layout from the Run Sheet prep. Tunnel length, alignment and surface address are NOT established.', W);
  // Stairs down from the hatch (5 × 10 ft)
  b += d.rect(0, 0, 5, 10, { fill: '#f6f6f6' });
  for (let y = 1; y < 10; y += 1) b += d.line(0, y, 5, y, { sw: 1 });
  b += d.text(2.5, -1, 'hatch (from J)', { size: 12, fill: DM, bold: true });
  b += d.text(7, 5, 'stairs down · scuffed', { size: 12, anchor: 'start' });
  // Tunnel, 5 ft wide, shown 25 ft with a break symbol (true length unknown)
  b += d.line(0, 10, 0, 22, { sw: 4 }) + d.line(5, 10, 5, 22, { sw: 4 });
  b += `<path d="M ${d.X(-1)} ${d.Y(22)} l 12 -10 l 12 20 l 12 -20 l 12 20 l 12 -10" fill="none" stroke="${INK}" stroke-width="2"/>`;
  b += `<path d="M ${d.X(-1)} ${d.Y(24)} l 12 -10 l 12 20 l 12 -20 l 12 20 l 12 -10" fill="none" stroke="${INK}" stroke-width="2"/>`;
  b += d.text(7, 23.4, 'LENGTH UNKNOWN — heads generally toward the manor;', { size: 12, anchor: 'start', fill: DM, bold: true });
  b += d.text(7, 24.9, 'ends short at the workshop (not the manor undercroft, not the Osric/cave tunnel)', { size: 12, anchor: 'start', fill: DM });
  b += d.line(0, 24, 0, 36, { sw: 4 }) + d.line(5, 24, 5, 36, { sw: 4 });
  b += d.text(7, 14, 'narrow service tunnel · 5 ft wide', { size: 12, anchor: 'start' });
  b += `<circle cx="${d.X(0.6)}" cy="${d.Y(30)}" r="6" fill="#f3c969" stroke="${INK}" stroke-width="1.5"/>`;
  b += d.text(7, 30.4, 'old oil lamp in a wall bracket', { size: 12, anchor: 'start' });
  b += d.text(7, 34.6, 'thin line of lamplight under the door', { size: 12, anchor: 'start', fill: '#7a5b00' });
  // Reinforced door at y = 36
  b += d.rect(-0.5, 36, 6, 1.2, { fill: '#8a6a45' }) + d.line(-0.5, 36.6, 5.5, 36.6, { stroke: '#333', sw: 3 });
  b += d.text(14, 36.9, '← reinforced door: iron band, keyed lock, shut viewing slot; hinges on the workshop side', { size: 12, anchor: 'start', bold: true });
  b += d.text(14, 38.4, 'Keys: the handler’s, or the spare in the desk drawer (J). Pick: DC 14 Dex (thieves’ tools), ~1 min.', { size: 11, anchor: 'start', fill: DM });
  b += d.text(14, 39.8, 'Force: DC 15 Str, ~1 min, noisy. Both are proposed scene DCs.', { size: 11, anchor: 'start', fill: DM });
  // Workroom: proposed 20 × 15 ft, door centered on its north wall
  const wx = -7.5;
  const wy = 37.2;
    b += d.rect(wx, wy, 20, 15, { fill: 'none', sw: 6 });
  b += `<rect x="${d.X(-0.3)}" y="${d.Y(wy) - 3}" width="${5.6 * PX}" height="6" fill="#fff"/>`;
  b += d.rect(wx + 1, wy + 1.5, 9, 3, { fill: '#e6eef6' }) + d.text(wx + 5.5, wy + 3.4, 'workbench', { size: 12 });
  b += d.rect(wx + 1, wy + 6, 3, 7, { fill: '#f1ece3' }) + d.text(wx + 2.5, wy + 5.6, 'covered jars', { size: 11 });
  b += d.rect(wx + 6, wy + 11, 5, 3, { fill: '#f1ece3' }) + d.text(wx + 8.5, wy + 12.9, 'cleaning tools', { size: 10 });
  // Screened alcove with Jory
  b += d.rect(wx + 13, wy + 8, 6.5, 6.5, { fill: '#fbeaea', stroke: DM, sw: 2 });
  b += d.line(wx + 13, wy + 8, wx + 13, wy + 14.5, { stroke: DM, sw: 2, dash: '4 4' });
  b += d.text(wx + 16.25, wy + 7.4, 'screened alcove', { size: 11, fill: DM });
  b += d.dot(wx + 16.25, wy + 11.5, 'J', DM);
  b += d.text(wx + 10, wy + 17, 'small workroom · proposed about 20 × 15 ft', { size: 12, bold: true });
  b += scaleBar(d.X(wx), d.Y(wy + 15) + 60);
  b += legend(d.X(14), d.Y(45.5), [
    { text: 'J = Jory Venn: alive, wrists tied, exhausted.', color: DM },
    { text: 'No guard by default; Garrick need not be here.', color: DM },
    { text: 'Nothing visible proves necromancy or names', color: DM },
    { text: '  the owner. No signed notes by default.', color: DM },
    { text: 'Search finds what is actually present.' },
  ]);
  return svgDoc(W, H, b);
}

const outputs = [
  { svg: 'assets/Working/J-v1-warehouse-player.svg', png: 'assets/Working/J-v1-warehouse-player.png', make: () => warehouse(false), size: [1180, 690] },
  { svg: 'assets/Working/J-v1-warehouse-dm.svg', png: 'assets/DM-Only/J-v1-warehouse-dm.png', make: () => warehouse(true), size: [1180, 690] },
  { svg: 'assets/Working/K-v1-tunnel-workshop-dm.svg', png: 'assets/DM-Only/K-v1-tunnel-workshop-dm.png', make: workshop, size: [980, 900] },
];

function chrome() {
  for (const c of ['google-chrome', 'chromium', 'chromium-browser']) {
    if (spawnSync('which', [c]).status === 0) return c;
  }
  return null;
}

const browser = chrome();
for (const o of outputs) {
  const svgPath = path.join(ROOT, o.svg);
  fs.writeFileSync(svgPath, o.make());
  console.log('wrote', o.svg);
  if (!browser) { console.log('  (no headless Chrome found; PNG not rendered)'); continue; }
  const r = spawnSync(browser, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    `--window-size=${o.size[0]},${o.size[1]}`, `--screenshot=${path.join(ROOT, o.png)}`, 'file://' + svgPath], { encoding: 'utf8' });
  console.log(r.status === 0 ? `  rendered ${o.png}` : `  PNG failed: ${(r.stderr || '').slice(0, 200)}`);
}
