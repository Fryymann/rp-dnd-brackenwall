// Minimal Notion API client. Sequential requests, 429/5xx retry, pagination, block trees.
// The HUD may write the campaign clock row, and add or change rows in the Collateral Damage
// database (createDamageRow / updateDamageRow, which check the database). Any other write is
// refused here.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./blocks.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (B) {
  'use strict';
  const API = 'https://api.notion.com/v1/';
  const VERSION = '2022-06-28';
  const CLOCK_ROW_ID = '426fe8ecae8f81b8a5b1c33e9dcae8eb';
  const WRITABLE = ['pages/' + CLOCK_ROW_ID];

  function makeClient({ token, fetchImpl, sleep, maxRetries = 4, damageDb } = {}) {
    if (!token) throw new Error('Notion token missing');
    const f = fetchImpl || ((...a) => fetch(...a));
    const wait = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));

    async function request(method, path, body) {
      const isQuery = method === 'POST' && /^databases\/[0-9a-f]{32}\/query$/.test(path);
      if (method !== 'GET' && !isQuery && !WRITABLE.includes(path)) {
        throw new Error(`Refusing to write ${method} ${path}: the HUD only writes the campaign clock row and Collateral Damage rows`);
      }
      return send(method, path, body);
    }

    async function send(method, path, body) {
      for (let attempt = 0; ; attempt++) {
        const res = await f(API + path, {
          method,
          headers: { Authorization: `Bearer ${token}`, 'Notion-Version': VERSION, 'Content-Type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
          const ra = Number(res.headers.get('retry-after'));
          await wait(ra > 0 ? ra * 1000 : 500 * 2 ** attempt);
          continue;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const e = new Error(`Notion ${res.status} ${data.code || ''}: ${data.message || ''}`.trim());
          e.status = res.status;
          e.code = data.code;
          throw e;
        }
        return data;
      }
    }

    async function listChildren(id) {
      const out = [];
      let cursor = null;
      do {
        const d = await request('GET', `blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
        out.push(...d.results);
        cursor = d.has_more ? d.next_cursor : null;
      } while (cursor);
      return out;
    }

    // All rows of a database (raw pages). onStep() is called once per page of results.
    async function queryDatabase(id, onStep) {
      const out = [];
      let cursor = null;
      do {
        const d = await request('POST', `databases/${id}/query`, cursor ? { page_size: 100, start_cursor: cursor } : { page_size: 100 });
        if (onStep) onStep();
        out.push(...d.results);
        cursor = d.has_more ? d.next_cursor : null;
      } while (cursor);
      return out;
    }

    // Normalized block tree. onStep() is called once per block list fetched (for progress).
    async function fetchTree(id, onStep) {
      const raw = await listChildren(id);
      if (onStep) onStep();
      const nodes = [];
      for (const r of raw) {
        const n = B.normalizeBlock(r);
        if (r.has_children && r.type !== 'child_page' && r.type !== 'child_database') n.children = await fetchTree(r.id, onStep);
        nodes.push(n);
      }
      return nodes;
    }

    const dbId = String(damageDb || '').replace(/-/g, '');
    const needDb = () => { if (!/^[0-9a-f]{32}$/.test(dbId)) throw new Error('Refusing to write: no Collateral Damage database is configured'); };

    // Adds a row to the Collateral Damage database, and nowhere else.
    async function createDamageRow(properties, children) {
      needDb();
      const body = { parent: { database_id: dbId }, properties };
      if (children && children.length) body.children = children;
      return send('POST', 'pages', body);
    }

    // Changes a row only after checking that it belongs to the Collateral Damage database.
    async function updateDamageRow(pageId, properties) {
      needDb();
      if (!/^[0-9a-f-]{32,36}$/.test(String(pageId))) throw new Error('Refusing to write: bad page id');
      const page = await send('GET', `pages/${pageId}`);
      const parent = page.parent && page.parent.database_id ? String(page.parent.database_id).replace(/-/g, '') : '';
      if (parent !== dbId) throw new Error('Refusing to write: that page is not in the Collateral Damage database');
      return send('PATCH', `pages/${pageId}`, { properties });
    }

    return { request, listChildren, fetchTree, queryDatabase, createDamageRow, updateDamageRow, getPage: (id) => request('GET', `pages/${id}`) };
  }

  return { makeClient, CLOCK_ROW_ID };
});
