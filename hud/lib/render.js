// Render normalized blocks to an HTML string. Text is always escaped; Notion HTML is never used.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
  const safeHref = (h) => (/^https?:\/\//i.test(h || '') ? h : null);

  function renderRich(rich) {
    return (rich || []).map((r) => {
      let h = escapeHtml(r.text).replace(/\n/g, '<br>');
      if (r.c) h = `<code>${h}</code>`;
      if (r.b) h = `<strong>${h}</strong>`;
      if (r.i) h = `<em>${h}</em>`;
      if (r.s) h = `<s>${h}</s>`;
      if (r.u) h = `<u>${h}</u>`;
      const href = safeHref(r.href);
      if (href) h = `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${h}</a>`;
      return h;
    }).join('');
  }

  function renderTable(b) {
    const rows = (b.children || []).filter((r) => r.type === 'table_row');
    return '<table>' + rows.map((r, i) => {
      const tag = b.header && i === 0 ? 'th' : 'td';
      return '<tr>' + (r.cells || []).map((c) => `<${tag}>${renderRich(c)}</${tag}>`).join('') + '</tr>';
    }).join('') + '</table>';
  }

  function renderOne(b) {
    const kids = renderBlocks(b.children || []);
    const text = renderRich(b.rich);
    switch (b.type) {
      case 'paragraph': return text || kids ? `<p>${text}</p>${kids}` : '';
      case 'heading_1': case 'heading_2': case 'heading_3': case 'heading_4': {
        const n = Math.min(6, Number(b.type.slice(-1)) + 2);
        return `<h${n}>${text}</h${n}>${kids}`;
      }
      case 'to_do': return `<p class="todo">${b.checked ? '☑' : '☐'} ${text}</p>${kids}`;
      case 'toggle': return `<details><summary>${text}</summary>${kids}</details>`;
      case 'callout': return `<aside class="callout">${b.icon ? escapeHtml(b.icon) + ' ' : ''}${text}${kids}</aside>`;
      case 'quote': return `<blockquote>${text}${kids}</blockquote>`;
      case 'divider': return '<hr>';
      case 'code': return `<pre><code>${escapeHtml((b.rich || []).map((r) => r.text).join(''))}</code></pre>`;
      case 'table': return renderTable(b);
      case 'child_page': case 'child_database': return `<p class="subpage">↳ ${escapeHtml(b.title || '')}</p>`;
      default: return `<p class="unsupported">[Not shown: ${escapeHtml(b.type)} block — open the Notion page]</p>`;
    }
  }

  function renderBlocks(blocks) {
    let html = '';
    let i = 0;
    while (i < blocks.length) {
      const b = blocks[i];
      if (b.type === 'bulleted_list_item' || b.type === 'numbered_list_item') {
        const tag = b.type === 'bulleted_list_item' ? 'ul' : 'ol';
        let items = '';
        while (i < blocks.length && blocks[i].type === b.type) {
          items += `<li>${renderRich(blocks[i].rich)}${renderBlocks(blocks[i].children || [])}</li>`;
          i++;
        }
        html += `<${tag}>${items}</${tag}>`;
        continue;
      }
      html += renderOne(b);
      i++;
    }
    return html;
  }

  return { escapeHtml, renderRich, renderBlocks };
});
