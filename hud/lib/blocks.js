// Normalize Notion blocks and cut pages into sections by heading.
// Works in Node (module.exports) and in the browser (window.BW).
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const HEADINGS = { heading_1: 1, heading_2: 2, heading_3: 3, heading_4: 4 };

  function normRich(list) {
    return (list || []).map((r) => {
      const a = r.annotations || {};
      return { text: r.plain_text || '', b: !!a.bold, i: !!a.italic, s: !!a.strikethrough, u: !!a.underline, c: !!a.code, href: r.href || null };
    });
  }

  function normalizeBlock(raw) {
    const t = raw.type;
    const v = raw[t] || {};
    const n = { id: raw.id, type: t, rich: normRich(v.rich_text), children: [] };
    if (t === 'to_do') n.checked = !!v.checked;
    if (t === 'callout') n.icon = v.icon && v.icon.type === 'emoji' ? v.icon.emoji : '';
    if (t === 'child_page' || t === 'child_database') n.title = v.title || '';
    if (t === 'table') n.header = !!v.has_column_header;
    if (t === 'table_row') n.cells = (v.cells || []).map(normRich);
    return n;
  }

  const richText = (rich) => (rich || []).map((r) => r.text).join('');

  function plainText(n) {
    const parts = [richText(n.rich), n.title || ''];
    if (n.cells) parts.push(n.cells.map(richText).join(' '));
    for (const c of n.children || []) parts.push(plainText(c));
    return parts.filter(Boolean).join(' ');
  }

  const headingLevel = (n) => HEADINGS[n.type] || 0;
  const headingText = (n) => richText(n.rich);

  function textKey(s) {
    return String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
  }

  // Blocks under the first heading whose text starts with `heading`, up to the next heading
  // of the same or higher level. A toggle heading's own children come first. null if absent.
  function sliceSection(blocks, heading) {
    const want = textKey(heading);
    const start = blocks.findIndex((b) => headingLevel(b) && textKey(headingText(b)).startsWith(want));
    if (start < 0) return null;
    const lvl = headingLevel(blocks[start]);
    let end = start + 1;
    while (end < blocks.length && !(headingLevel(blocks[end]) && headingLevel(blocks[end]) <= lvl)) end++;
    return { title: headingText(blocks[start]), blocks: (blocks[start].children || []).concat(blocks.slice(start + 1, end)) };
  }

  // One section per heading at `level`. Content before the first such heading, or under a
  // higher-level heading, is dropped.
  function splitSections(blocks, level) {
    const out = [];
    let cur = null;
    for (const b of blocks) {
      const l = headingLevel(b);
      if (l && l <= level) {
        cur = l === level ? { title: headingText(b), blocks: (b.children || []).slice() } : null;
        if (cur) out.push(cur);
        continue;
      }
      if (cur) cur.blocks.push(b);
    }
    return out;
  }

  const pageUrl = (id) => 'https://app.notion.com/p/' + String(id).replace(/-/g, '');

  return { normalizeBlock, plainText, headingLevel, headingText, textKey, sliceSection, splitSections, pageUrl };
});
