'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../lib/notion.js');
const { fakeFetch } = require('./helpers.js');

const noSleep = async () => {};
const blk = (id, type, has_children = false) => ({ id, type, has_children, [type]: { rich_text: [{ plain_text: id }], title: id } });
const client = (f, sleep = noSleep) => N.makeClient({ token: 't', fetchImpl: f, sleep });

test('requires a token', () => {
  assert.throws(() => N.makeClient({ token: '' }), /token/);
});

test('sends auth and version headers', async () => {
  const f = fakeFetch({ 'GET pages/p1': { body: { id: 'p1' } } });
  await client(f).getPage('p1');
  const h = f.calls[0].opts.headers;
  assert.equal(h.Authorization, 'Bearer t');
  assert.equal(h['Notion-Version'], '2022-06-28');
});

test('listChildren follows pagination', async () => {
  const f = fakeFetch({
    'GET blocks/p1/children?page_size=100': { body: { results: [blk('a', 'paragraph')], has_more: true, next_cursor: 'c2' } },
    'GET blocks/p1/children?page_size=100&start_cursor=c2': { body: { results: [blk('b', 'paragraph')], has_more: false } },
  });
  assert.deepEqual((await client(f).listChildren('p1')).map((b) => b.id), ['a', 'b']);
});

test('fetchTree nests children but does not descend into sub-pages', async () => {
  const f = fakeFetch({
    'GET blocks/p1/children?page_size=100': { body: { results: [blk('t', 'toggle', true), blk('sub', 'child_page', true)], has_more: false } },
    'GET blocks/t/children?page_size=100': { body: { results: [blk('in', 'paragraph')], has_more: false } },
  });
  let ticks = 0;
  const tree = await client(f).fetchTree('p1', () => ticks++);
  assert.equal(tree[0].children[0].id, 'in');
  assert.deepEqual(tree[1].children, []);
  assert.equal(tree[1].title, 'sub');
  assert.equal(ticks, 2);
});

test('retries a 429 after Retry-After seconds', async () => {
  const waits = [];
  const f = fakeFetch({ 'GET pages/p1': [{ status: 429, headers: { 'retry-after': '2' } }, { body: { id: 'p1' } }] });
  const page = await client(f, async (ms) => waits.push(ms)).getPage('p1');
  assert.equal(page.id, 'p1');
  assert.deepEqual(waits, [2000]);
});

test('throws with status and code on an API error', async () => {
  const f = fakeFetch({ 'GET pages/p1': { status: 404, body: { code: 'object_not_found', message: 'Could not find page' } } });
  await assert.rejects(client(f).getPage('p1'), (e) => e.status === 404 && e.code === 'object_not_found');
});

test('refuses writes to anything but the clock row, without sending', async () => {
  const f = fakeFetch({});
  await assert.rejects(client(f).request('PATCH', 'pages/other', {}), /Refusing to write/);
  await assert.rejects(client(f).request('POST', 'pages', {}), /Refusing to write/);
  assert.equal(f.calls.length, 0);
});

test('allows a write to the clock row', async () => {
  const f = fakeFetch({ [`PATCH pages/${N.CLOCK_ROW_ID}`]: { body: { object: 'page' } } });
  await client(f).request('PATCH', `pages/${N.CLOCK_ROW_ID}`, { properties: {} });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].opts.body, '{"properties":{}}');
});

test('queryDatabase pages through results with POST', async () => {
  const id = 'a'.repeat(32);
  const f = fakeFetch({ [`POST databases/${id}/query`]: [
    { body: { results: [{ id: 'r1' }], has_more: true, next_cursor: 'c2' } },
    { body: { results: [{ id: 'r2' }], has_more: false } },
  ] });
  let steps = 0;
  const rows = await client(f).queryDatabase(id, () => steps++);
  assert.deepEqual(rows.map((r) => r.id), ['r1', 'r2']);
  assert.equal(steps, 2);
  assert.equal(f.calls[1].opts.body, '{"page_size":100,"start_cursor":"c2"}');
});

test('a database query with a malformed id is refused as a write', async () => {
  await assert.rejects(client(fakeFetch({})).request('POST', 'databases/abc/query', {}), /Refusing to write/);
});

const DB = 'd'.repeat(32);
const damageClient = (f) => N.makeClient({ token: 't', fetchImpl: f, sleep: async () => {}, damageDb: DB });

test('createDamageRow posts a page whose parent is the damage database', async () => {
  const f = fakeFetch({ 'POST pages': { body: { id: 'new' } } });
  await damageClient(f).createDamageRow({ Name: {} }, [{ type: 'paragraph' }]);
  assert.deepEqual(JSON.parse(f.calls[0].opts.body), { parent: { database_id: DB }, properties: { Name: {} }, children: [{ type: 'paragraph' }] });
});

test('damage writes are refused when no damage database is configured', async () => {
  const f = fakeFetch({});
  await assert.rejects(client(f).createDamageRow({}), /no Collateral Damage database/);
  await assert.rejects(client(f).updateDamageRow('a'.repeat(32), {}), /no Collateral Damage database/);
  assert.equal(f.calls.length, 0);
});

test('updateDamageRow patches a row that belongs to the damage database', async () => {
  const id = 'a'.repeat(32);
  const f = fakeFetch({ [`GET pages/${id}`]: { body: { parent: { database_id: DB } } }, [`PATCH pages/${id}`]: { body: {} } });
  await damageClient(f).updateDamageRow(id, { Status: {} });
  assert.deepEqual(f.calls.map((c) => c.key), [`GET pages/${id}`, `PATCH pages/${id}`]);
});

test('updateDamageRow refuses a page from any other database, without patching', async () => {
  const id = 'a'.repeat(32);
  const f = fakeFetch({ [`GET pages/${id}`]: { body: { parent: { database_id: 'e'.repeat(32) } } } });
  await assert.rejects(damageClient(f).updateDamageRow(id, {}), /not in the Collateral Damage database/);
  assert.deepEqual(f.calls.map((c) => c.key), [`GET pages/${id}`]);
});

test('request still refuses writes to damage paths, so only the two methods can write', async () => {
  const f = fakeFetch({});
  await assert.rejects(damageClient(f).request('POST', 'pages', {}), /Refusing to write/);
  assert.equal(f.calls.length, 0);
});
