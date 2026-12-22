import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkContent } from '../src/lib/content/checks.js';
import { loadContent } from '../src/lib/content/load.js';
import { xpOf } from '../src/lib/content/statline.js';

const REPO = new URL('../../content/', import.meta.url).pathname;
const SAMPLE = 'samples/sample-crawl.json';

// Copies content/ to a temp folder, lets the test change one file, and checks it.
function withContent(edit, { file = SAMPLE } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bw-content-'));
  try {
    cpSync(REPO, dir, { recursive: true });
    const path = join(dir, file);
    const data = JSON.parse(readFileSync(path, 'utf8'));
    edit(data);
    writeFileSync(path, JSON.stringify(data));
    const content = loadContent(dir);
    const result = content.errors.length ? { errors: content.errors, warnings: [], report: [] } : checkContent(content);
    return { ...result, all: [...content.errors, ...result.errors].join('\n') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const byId = (data, id) => [...(data.places || []), ...(data.encounters || []), ...(data.tables || []), ...(data.statlines || [])].find((r) => r.id === id);

test('the committed content passes', () => {
  const content = loadContent(REPO);
  assert.deepEqual(content.errors, []);
  const r = checkContent(content);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.ok(r.report.some((l) => /SM: spine from SM-F1-R01 is 8 rooms/.test(l)));
  assert.ok(r.report.some((l) => /EN-SM-03: Quick \d+ .*Standard \d+ .*Hard \d+ \((Low|Moderate)\) for 2 level 7/.test(l)));
  assert.ok(r.report.some((l) => /EN-CH-05: .*Standard \d+ \(Moderate\), .* for 2 level 7/.test(l)), 'Ansel stays Moderate at level 7');
});

test('the app can load content without the samples', () => {
  const content = loadContent(REPO, { samples: false });
  assert.equal(content.files.some((f) => f.sample), false);
  assert.equal(content.index.has('SM'), false);
  assert.ok(content.index.has('SL-ANSEL-PIKE'));
});

test('a schema problem names the file and field', () => {
  const r = withContent((d) => { byId(d, 'SM-F1-R02').prompts.push('one', 'two', 'three'); });
  assert.match(r.all, /samples\/sample-crawl.json: places\[4\]\.prompts: has more than 5/);
});

test('every reference must resolve to the right kind of record', () => {
  assert.match(withContent((d) => { byId(d, 'EN-SM-01').who[0].statline = 'SL-NOPE'; }).all, /EN-SM-01: who\[0\]\.statline points at SL-NOPE, which does not exist/);
  assert.match(withContent((d) => { byId(d, 'SM-F1-R02').encounter = 'SL-SERGEANT'; }).all, /encounter should be a encounter, but SL-SERGEANT is a statline/);
});

test('real content may not point at a sample record', () => {
  const r = withContent((d) => { d.people[0].place = 'SM-F1-R01'; }, { file: 'library/people.json' });
  assert.match(r.all, /P-EDGE: place points at sample record SM-F1-R01/);
});

test('IDs are unique across files', () => {
  assert.match(withContent((d) => { d.people[0].id = 'P-EDGE'; }).all, /P-EDGE is already used in library\/people.json/);
});

test('a door needs a matching door back, at the same wall cell', () => {
  assert.match(withContent((d) => { byId(d, 'SM-F1-R02').exits.shift(); }).all, /SM-F1-R01: exit SM-F1-D01 to SM-F1-R02 has no matching exit back/);
  assert.match(withContent((d) => { byId(d, 'SM-F1-R02').exits[0].at = [4, 2]; }).all, /door SM-F1-D01 is at 4,1 here but 4,2/);
});

test('a door must sit in the wall between its two rooms', () => {
  const moved = withContent((d) => { byId(d, 'SM-F1-R01').exits[0].at = [4, 4]; byId(d, 'SM-F1-R02').exits[0].at = [4, 4]; });
  assert.match(moved.all, /door SM-F1-D01 at 4,4 does not sit on the wall between SM-F1-R01 and SM-F1-R02/);
  const inside = withContent((d) => { byId(d, 'SM-F1-R01').exits[0].at = [3, 1]; byId(d, 'SM-F1-R02').exits[0].at = [3, 1]; });
  assert.match(inside.all, /is inside a room, not in a wall/);
});

test('rooms on a floor do not overlap', () => {
  assert.match(withContent((d) => { byId(d, 'SM-F1-R02').shape.x = 2; }).all, /SM-F1-R02: overlaps SM-F1-R01/);
});

test('each entrance needs a spine path to the goal', () => {
  const r = withContent((d) => { byId(d, 'SM-F2-R08').spine = false; });
  assert.match(r.all, /SM: no path through spine rooms from SM-F1-R01 to SM-F2-R09/);
});

test('the crawl menu is reported for samples and warned about for real crawls', () => {
  const r = withContent((d) => { d.meta.status = 'draft'; for (const x of d.places) x.status = 'draft'; }, {});
  // A non-sample file in samples/ is itself an error; the menu warning shows on a real crawl below.
  assert.match(r.all, /files in samples\/ have status "sample"/);
  const dir = mkdtempSync(join(tmpdir(), 'bw-content-'));
  try {
    cpSync(REPO, dir, { recursive: true });
    const data = JSON.parse(readFileSync(join(dir, SAMPLE), 'utf8'));
    data.meta.status = 'draft';
    writeFileSync(join(dir, 'crawls', 'mill.json'), JSON.stringify(data));
    rmSync(join(dir, SAMPLE));
    const content = loadContent(dir);
    assert.deepEqual(content.errors, []);
    const w = checkContent(content).warnings.join('\n');
    assert.match(w, /crawls\/mill.json: SM: rooms 10, target 16 to 20/);
    assert.match(w, /floors 2, target 3/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tables must cover every roll exactly once', () => {
  assert.match(withContent((d) => { byId(d, 'T-SM-LOOT').rows.pop(); }).all, /T-SM-LOOT: rows has no row for 6/);
  assert.match(withContent((d) => { byId(d, 'T-SM-LOOT').rows[1].range = [3, 5]; }).all, /3 is in both rows\[0\] and rows\[1\]/);
  assert.match(withContent((d) => { byId(d, 'T-SM-WANDER').dice = '2d6'; }).all, /an overloaded table rolls 3d6/);
  assert.match(withContent((d) => { byId(d, 'T-SM-WANDER').middle.pop(); }).all, /middle has no row for 5, 6/);
});

test('every library stat line costs more on Hard than on Quick', () => {
  const content = loadContent(REPO);
  for (const { record } of content.byType.statline) {
    assert.ok(xpOf(record, 'hard') > xpOf(record, 'quick'), record.id);
  }
});

test('stat lines keep to the Toolkit: one attack per action except a solo, at most one special', () => {
  const lib = 'library/statlines.json';
  assert.match(withContent((d) => { byId(d, 'SL-BRUISER').actions[0].times = 2; }, { file: lib }).all, /only the solo chassis attacks more than once/);
  assert.match(withContent((d) => { const s = byId(d, 'SL-BRUISER'); s.special.push({ ...s.special[0] }); }, { file: lib }).all, /special: has more than 1/);
  assert.match(withContent((d) => { delete byId(d, 'SL-BRUISER').actions[0].reach; }, { file: lib }).all, /Maul is melee and needs a reach/);
  assert.match(withContent((d) => { byId(d, 'SL-BRUISER').xp = 900; }, { file: lib }).all, /a set xp needs the reason in notes/);
  const drift = withContent((d) => { byId(d, 'SL-BRUISER').hp = 99; }, { file: lib });
  assert.equal(drift.errors.length, 0);
  assert.match(drift.warnings.join('\n'), /SL-BRUISER: hp differ from the brute chassis; say why in notes/);
});

test('HM facts must support HM facts, and plot facts want three carriers', () => {
  assert.match(withContent((d) => { d.facts[0].supports = ['LF-SM-01']; }).all, /supports LF-SM-01; facts support HM facts/);
  const r = withContent((d) => { d.facts[0].carriers.pop(); });
  assert.match(r.warnings.join('\n'), /LF-SM-01: plot fact has 2 carrier\(s\)/);
});
