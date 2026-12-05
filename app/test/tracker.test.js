import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTracker, BadAction } from '../src/lib/server/tracker.js';

const DAY = 24 * 3_600_000;
const OUTLINE = `# Plot
## Active plot outline
### [HM-L1] First
1. [HM-01] **Abduction:** Saw it.
2. [HM-02] **Witness:** Named him.
### [HM-L2] Second
1. [HM-04] **When:** The bell.
`;

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'bw-'));
  const file = join(dir, 'outline.md');
  writeFileSync(file, OUTLINE);
  const clock = { t: new Date(2026, 11, 5, 19, 0).getTime() };
  const open = () => createTracker({ dbFile: join(dir, 'tracker.db'), outlineFile: file, now: () => clock.t });
  return { file, clock, open, t: open(), write: (text) => writeFileSync(file, text) };
}
const found = (t, id, value = true) => t.act({ type: 'found', id, found: value });
const discovery = (view, id) => view.layers.flatMap((l) => l.discoveries).find((d) => d.id === id);
const ready = () => { const m = setup(); m.t.act({ type: 'finishSetup' }); return m; };

test('shows what was found and when', () => {
  const { t, clock } = setup();
  found(t, 'HM-01');
  t.act({ type: 'finishSetup' });
  found(t, 'HM-04');
  let v = t.act({ type: 'note', id: 'HM-04', text: 'clerk', session: '2026-12-05' });
  assert.equal(v.sessionLabel, 'Dec 5');
  assert.equal(v.changes, 1);
  assert.equal(discovery(v, 'HM-04').note, 'clerk');
  v = t.act({ type: 'sessionNote', text: 'burned the office', session: '2026-12-05' });
  assert.equal(v.changes, 2);
  clock.t += 7 * DAY;
  v = t.view();
  assert.equal(v.writable, null);
  assert.equal(v.sessionLabel, null);
  assert.equal(v.changes, 0);
  assert.equal(discovery(v, 'HM-01').foundIn, 'before tracking');
  const when = discovery(v, 'HM-04');
  assert.deepEqual([when.found, when.foundIn, when.note], [true, 'Dec 5', '']);
  assert.deepEqual(when.earlierNotes, [{ label: 'Dec 5', text: 'clerk' }]);
  assert.deepEqual(v.earlierSessionNotes, [{ label: 'Dec 5', text: 'burned the office' }]);
  assert.deepEqual([v.layers[1].found, v.layers[1].total], [1, 1]);
});

test('a second session on one date is told apart', () => {
  const { t, clock } = ready();
  clock.t = new Date(2026, 11, 7, 0, 30).getTime(); found(t, 'HM-01');
  clock.t = new Date(2026, 11, 7, 20, 0).getTime();
  assert.equal(found(t, 'HM-02').sessionLabel, 'Dec 7 (2)');
});

test('only Ian moves the current layer', () => {
  const { t } = ready();
  for (const id of ['HM-01', 'HM-02', 'HM-04']) found(t, id);
  assert.deepEqual(t.view().layers.map((l) => l.current), [false, false]);
  assert.deepEqual(t.act({ type: 'currentLayer', id: 'HM-L2' }).layers.map((l) => l.current), [false, true]);
});

test('rename and reorder keep ticks', () => {
  const { t, write } = ready();
  found(t, 'HM-02');
  write(OUTLINE.replace('1. [HM-01] **Abduction:** Saw it.\n2. [HM-02] **Witness:** Named him.', '1. [HM-02] **The spokesman:** Reworded.\n2. [HM-01] **Taken:** Saw it.'));
  const v = t.act({ type: 'refresh' });
  assert.equal(v.layers[0].discoveries[0].label, 'The spokesman');
  assert.equal(discovery(v, 'HM-02').found, true);
  assert.equal(discovery(v, 'HM-01').found, false);
});

test('removed discovery is listed', () => {
  const { t, write } = ready();
  found(t, 'HM-02');
  write(OUTLINE.replace('2. [HM-02] **Witness:** Named him.\n', ''));
  const [orphan] = t.act({ type: 'refresh' }).orphans;
  assert.deepEqual([orphan.id, orphan.label, orphan.found, orphan.foundIn], ['HM-02', 'Witness', true, 'Dec 5']);
  write(OUTLINE.replaceAll('HM-', 'ZZ-'));
  assert.deepEqual(t.act({ type: 'refresh' }).orphans, []);
});

test('broken or missing file keeps the last good outline', () => {
  const { t, write, file, open } = ready();
  const good = t.view().layers;
  write(OUTLINE.replace('[HM-02]', '[HM-01]'));
  let v = t.act({ type: 'refresh' });
  assert.ok(v.problems.length > 0);
  assert.deepEqual(v.layers, good);
  assert.equal(discovery(found(t, 'HM-04'), 'HM-04').found, true);
  rmSync(file);
  t.close();
  const again = open();
  v = again.view();
  assert.deepEqual(v.layers.map((l) => l.id), ['HM-L1', 'HM-L2']);
  assert.equal(discovery(v, 'HM-04').found, true);
  assert.match(v.problems.join(' '), /outline\.md/);
  again.close();
});

test('with no outline ever read, the problem is shown and no layers', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bw-'));
  const fresh = createTracker({ dbFile: join(dir, 'new.db'), outlineFile: join(dir, 'missing.md') });
  const v = fresh.view();
  assert.deepEqual(v.layers, []);
  assert.match(v.problems.join(' '), /missing\.md/);
  fresh.close();
});

test('rejects bad actions', () => {
  const { t } = ready();
  const before = t.store.snapshot();
  for (const action of [
    { type: 'found', id: 'HM-99', found: true },
    { type: 'found', id: 'HM-01', found: 'yes' },
    { type: 'currentLayer', id: 'HM-L9' },
    { type: 'delete' },
    { type: 'note', id: 'HM-01', text: 5, session: null },
    { type: 'sessionNote', text: 'x', session: 7 },
    null,
  ]) assert.throws(() => t.act(action), BadAction);
  assert.deepEqual(t.store.snapshot(), before);
});
