'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../lib/damage.js');
const R = require('../lib/rows.js');
const { P, rawRow } = require('./helpers.js');

const row = (id, name, extra = {}, edited) => rawRow(id, Object.assign({
  Name: P.title(name), Location: P.sel('J'), 'Cost (gp)': P.num(100), 'Caused by': P.multi(['Party']),
  Severity: P.sel('Moderate'), Status: P.sel('Unresolved'), When: P.text('Night'), Witnesses: P.text(''),
}, extra), edited);
const inc = (id, name, extra, edited) => D.toIncident(R.readRow(row(id, name, extra, edited)));

test('toIncident maps fields; a blank status counts as Unresolved', () => {
  const i = inc('a'.repeat(32), 'Roof burned');
  assert.deepEqual([i.name, i.location, i.cost, i.causedBy, i.severity, i.status, i.when], ['Roof burned', 'J', 100, ['Party'], 'Moderate', 'Unresolved', 'Night']);
  const b = inc('b'.repeat(32), 'Blank', { Status: P.sel(null), 'Cost (gp)': P.num(null), Severity: P.sel(null) });
  assert.equal(b.status, 'Unresolved');
  assert.equal(b.cost, null);
  assert.equal(b.severity, null);
});

test('severityFromCost uses the proposed cut-offs', () => {
  assert.deepEqual([0, 24.99, 25, 200, 200.01, 1000, 1000.01].map(D.severityFromCost),
    ['Minor', 'Minor', 'Moderate', 'Moderate', 'Major', 'Major', 'Catastrophic']);
  assert.equal(D.severityFromCost(NaN), null);
});

test('summarize counts only unresolved incidents for cost and heat', () => {
  const s = D.summarize([
    inc('1', 'A', { Severity: P.sel('Major'), 'Cost (gp)': P.num(300) }),
    inc('2', 'B', { Severity: P.sel('Minor'), 'Cost (gp)': P.num(10) }),
    inc('3', 'C', { Severity: P.sel('Catastrophic'), 'Cost (gp)': P.num(5000), Status: P.sel('Paid') }),
  ]);
  assert.equal(s.unresolvedCost, 310);
  assert.equal(s.totalCost, 5310);
  assert.equal(s.unresolvedCount, 2);
  assert.equal(s.heat, 5);
  assert.equal(s.band, 'Watched');
});

test('heat bands start at 0, 4, 8 and 12', () => {
  const heat = (sev, n) => D.summarize(Array.from({ length: n }, (_, k) => inc(String(k), 'x', { Severity: P.sel(sev) }))).band;
  assert.equal(heat('Minor', 3), 'Quiet');
  assert.equal(heat('Minor', 4), 'Watched');
  assert.equal(heat('Catastrophic', 1), 'Pressured');
  assert.equal(heat('Major', 3), 'Hunted');
});

test('an incident with no severity adds no heat and is counted as unrated', () => {
  const s = D.summarize([inc('1', 'A', { Severity: P.sel(null) })]);
  assert.equal(s.heat, 0);
  assert.equal(s.unrated, 1);
});

test('per-person figures split a shared incident evenly and never double count', () => {
  const s = D.summarize([inc('1', 'A', { 'Caused by': P.multi(['Merriweather', 'Barklar']), 'Cost (gp)': P.num(100) })]);
  assert.deepEqual(s.people.map((p) => [p.name, p.cost, p.unresolved]), [['Barklar', 50, 50], ['Merriweather', 50, 50]]);
  assert.equal(s.people.reduce((n, p) => n + p.cost, 0), 100);
});

test('filterIncidents filters by status and person, newest first', () => {
  const list = [
    inc('1', 'Old', {}, '2026-11-28T10:00:00.000Z'),
    inc('2', 'New', { Status: P.sel('Paid'), 'Caused by': P.multi(['Merriweather']) }, '2026-11-28T12:00:00.000Z'),
  ];
  assert.deepEqual(D.filterIncidents(list, {}).map((i) => i.name), ['New', 'Old']);
  assert.deepEqual(D.filterIncidents(list, { status: 'Paid' }).map((i) => i.name), ['New']);
  assert.deepEqual(D.filterIncidents(list, { person: 'Party' }).map((i) => i.name), ['Old']);
});

test('peopleList adds anyone new found on a row', () => {
  assert.deepEqual(D.peopleList([inc('1', 'A', { 'Caused by': P.multi(['Party', 'Rook']) })]), ['Merriweather', 'Barklar', 'Party', 'NPC ally', 'Rook']);
});

const ok = { name: ' Roof ', location: 'J', cost: 100, causedBy: ['Party'], severity: 'Moderate', status: 'Unresolved', when: 'Night', witnesses: '' };

test('damageProperties builds the Notion payload', () => {
  assert.deepEqual(D.damageProperties(ok), {
    Name: { title: [{ type: 'text', text: { content: 'Roof' } }] },
    'Cost (gp)': { number: 100 },
    'Caused by': { multi_select: [{ name: 'Party' }] },
    Severity: { select: { name: 'Moderate' } },
    Status: { select: { name: 'Unresolved' } },
    When: { rich_text: [{ type: 'text', text: { content: 'Night' } }] },
    Witnesses: { rich_text: [] },
    Location: { select: { name: 'J' } },
  });
  assert.equal(D.damageProperties({ ...ok, cost: null, location: '' })['Cost (gp)'].number, null);
  assert.equal('Location' in D.damageProperties({ ...ok, location: '' }), false);
});

test('damageProperties rejects bad input', () => {
  assert.throws(() => D.damageProperties({ ...ok, name: '  ' }), /name/);
  assert.throws(() => D.damageProperties({ ...ok, causedBy: [] }), /who caused/i);
  assert.throws(() => D.damageProperties({ ...ok, cost: -5 }), /Cost/);
  assert.throws(() => D.damageProperties({ ...ok, cost: NaN }), /Cost/);
  assert.throws(() => D.damageProperties({ ...ok, severity: 'Huge' }), /severity/);
  assert.throws(() => D.damageProperties({ ...ok, status: 'Gone' }), /status/);
  assert.throws(() => D.damageProperties({ ...ok, location: 'Z' }), /location/i);
});

// A fake client: pages live in a map; createDamageRow adds one, updateDamageRow edits Status.
function fakeClient({ editedAfterShown = false, dropWrite = false } = {}) {
  const pages = new Map();
  const calls = [];
  const c = {
    calls, pages,
    async createDamageRow(properties, children) {
      calls.push(['create', properties, children]);
      const id = 'c'.repeat(32);
      pages.set(id, rawRow(id, {
        Name: P.title(properties.Name.title[0].text.content), Location: P.sel(properties.Location && properties.Location.select.name),
        'Cost (gp)': P.num(properties['Cost (gp)'].number), 'Caused by': P.multi(properties['Caused by'].multi_select.map((o) => o.name)),
        Severity: P.sel(properties.Severity.select.name), Status: P.sel(properties.Status.select.name),
        When: P.text(properties.When.rich_text[0] && properties.When.rich_text[0].text.content), Witnesses: P.text(''),
      }));
      return { id };
    },
    async updateDamageRow(id, properties) {
      calls.push(['update', id, properties]);
      if (dropWrite) return {};
      const p = pages.get(id);
      p.properties.Status = P.sel(properties.Status.select.name);
      p.last_edited_time = '2026-11-28T13:00:00.000Z';
      return {};
    },
    async getPage(id) {
      if (editedAfterShown) pages.get(id).last_edited_time = '2026-11-28T12:30:00.000Z';
      return pages.get(id);
    },
  };
  return c;
}

test('addIncident creates the row, reads it back and reports saved', async () => {
  const c = fakeClient();
  const r = await D.addIncident(c, ok, 'Burned by a fire bolt');
  assert.equal(r.status, 'saved');
  assert.equal(r.incident.name, 'Roof');
  assert.equal(r.incident.when, 'Night');
  assert.deepEqual(c.calls[0][2], [{ type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: 'Burned by a fire bolt' } }] } }]);
});

test('addIncident sends nothing when the values are bad', async () => {
  const c = fakeClient();
  await assert.rejects(D.addIncident(c, { ...ok, name: '' }), /name/);
  assert.equal(c.calls.length, 0);
});

test('setStatus changes only Status and reads it back', async () => {
  const c = fakeClient();
  const { incident } = await D.addIncident(c, ok);
  const r = await D.setStatus(c, incident, 'Paid');
  assert.equal(r.status, 'saved');
  assert.equal(r.incident.status, 'Paid');
  assert.deepEqual(c.calls.at(-1), ['update', incident.id, { Status: { select: { name: 'Paid' } } }]);
});

test('setStatus refuses to write when the row changed in Notion', async () => {
  const c = fakeClient();
  const { incident } = await D.addIncident(c, ok);
  c.pages.get(incident.id).last_edited_time = '2026-11-28T18:00:00.000Z';
  const r = await D.setStatus(c, incident, 'Paid');
  assert.equal(r.status, 'conflict');
  assert.equal(c.calls.filter((x) => x[0] === 'update').length, 0);
});

test('setStatus reports a mismatch if the read-back differs', async () => {
  const c = fakeClient({ dropWrite: true });
  const { incident } = await D.addIncident(c, ok);
  assert.equal((await D.setStatus(c, incident, 'Paid')).status, 'mismatch');
});

test('setStatus rejects an unknown status', async () => {
  await assert.rejects(D.setStatus(fakeClient(), { id: 'x' }, 'Gone'), /Unknown status/);
});

test('loadDamage reads every row', async () => {
  const rows = [row('d'.repeat(32), 'A'), row('e'.repeat(32), 'B')];
  const d = await D.loadDamage({ queryDatabase: async () => rows }, { db: 'f'.repeat(32) });
  assert.equal(d.url, 'https://app.notion.com/p/' + 'f'.repeat(32));
  assert.deepEqual(d.incidents.map((i) => i.name), ['A', 'B']);
});
