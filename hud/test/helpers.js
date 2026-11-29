'use strict';
// Shared test fixtures. Normalized block nodes look like lib/blocks.js output.
let n = 0;
function node(type, text = '', children = [], extra = {}) {
  const rich = text ? [{ text, b: false, i: false, s: false, u: false, c: false, href: null }] : [];
  return Object.assign({ id: `b${++n}`, type, rich, children }, extra);
}
const h2 = (t, kids = []) => node('heading_2', t, kids);
const h3 = (t, kids = []) => node('heading_3', t, kids);
const p = (t) => node('paragraph', t);

function fakeResponse({ status = 200, body = {}, headers = {} } = {}) {
  return {
    ok: status < 400,
    status,
    headers: { get: (k) => (k.toLowerCase() in headers ? headers[k.toLowerCase()] : null) },
    json: async () => body,
  };
}

// routes: { 'GET pages/p1': response | [response, response, ...] }
function fakeFetch(routes) {
  const calls = [];
  async function f(url, opts) {
    const key = `${opts.method} ${url.replace('https://api.notion.com/v1/', '')}`;
    calls.push({ key, opts });
    let r = routes[key];
    if (r === undefined) throw new Error(`unexpected request ${key}`);
    if (Array.isArray(r)) r = r.length > 1 ? r.shift() : r[0];
    return fakeResponse(r);
  }
  f.calls = calls;
  return f;
}

function clockPage({ day = 'Night of the stakeout', time = 'Night', festival = 6, change = 'Seeded', edited = '2026-11-28T20:29:00.000Z' } = {}) {
  return {
    id: '426fe8ec-ae8f-81b8-a5b1-c33e9dcae8eb',
    last_edited_time: edited,
    properties: {
      Name: { type: 'title', title: [{ plain_text: 'Brackenwall' }] },
      'In-world day': { type: 'rich_text', rich_text: day ? [{ plain_text: day }] : [] },
      'Time of day': { type: 'select', select: time ? { name: time } : null },
      'Festival days remaining': { type: 'number', number: festival },
      'Last change': { type: 'rich_text', rich_text: change ? [{ plain_text: change }] : [] },
    },
  };
}

// Raw Notion database property builders, for row tests.
const P = {
  title: (s) => ({ type: 'title', title: [{ plain_text: s }] }),
  text: (s) => ({ type: 'rich_text', rich_text: s ? [{ plain_text: s }] : [] }),
  num: (n) => ({ type: 'number', number: n }),
  sel: (s) => ({ type: 'select', select: s ? { name: s } : null }),
  multi: (a) => ({ type: 'multi_select', multi_select: a.map((name) => ({ name })) }),
  check: (b) => ({ type: 'checkbox', checkbox: b }),
  rel: (ids) => ({ type: 'relation', relation: ids.map((id) => ({ id })) }),
  formula: (type, v) => ({ type: 'formula', formula: { type, [type]: v } }),
};
function rawRow(id, properties, edited = '2026-11-28T10:00:00.000Z') {
  return { object: 'page', id, last_edited_time: edited, properties };
}

module.exports = { node, h2, h3, p, fakeFetch, fakeResponse, clockPage, P, rawRow };
