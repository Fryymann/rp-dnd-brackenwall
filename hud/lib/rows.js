// Read Notion database rows into plain values keyed by property name.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./blocks.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (B) {
  'use strict';
  function propValue(p) {
    if (!p) return null;
    switch (p.type) {
      case 'title': case 'rich_text': return (p[p.type] || []).map((r) => r.plain_text).join('');
      case 'number': return p.number === undefined ? null : p.number;
      case 'select': case 'status': return p[p.type] ? p[p.type].name : null;
      case 'multi_select': return (p.multi_select || []).map((o) => o.name);
      case 'checkbox': return !!p.checkbox;
      case 'relation': return (p.relation || []).map((r) => String(r.id).replace(/-/g, ''));
      case 'formula': { const f = p.formula || {}; return f[f.type] === undefined ? null : f[f.type]; }
      case 'last_edited_time': case 'created_time': return p[p.type];
      case 'url': case 'email': case 'phone_number': return p[p.type] || null;
      default: return null;
    }
  }
  function readRow(page) {
    const f = {};
    for (const [k, v] of Object.entries(page.properties || {})) f[k] = propValue(v);
    const id = String(page.id).replace(/-/g, '');
    return { id, url: B.pageUrl(id), lastEdited: page.last_edited_time, f };
  }
  return { propValue, readRow };
});
