import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/lib/server/store.js';

const H = 3_600_000;
function make(file = ':memory:') {
  const clock = { t: new Date(2026, 11, 5, 19, 0).getTime() };
  return { clock, s: openStore(file, { now: () => clock.t }) };
}
const ready = () => { const m = make(); m.s.finishSetup(); return m; };
const mark = (s, session, id) => s.snapshot().marks.find((m) => m.sessionId === session && m.discoveryId === id);

test('setup ticks are before tracking', () => {
  const { s } = make();
  s.setFound('HM-01', true);
  assert.equal(s.writableSession(), 'before-tracking');
  assert.equal(mark(s, 'before-tracking', 'HM-01').found, true);
});

test('a game past midnight is one session; more than 12 hours starts another', () => {
  const { s, clock } = ready();
  s.setFound('HM-04', true);
  clock.t += 6 * H; s.setFound('HM-05', true);
  assert.equal(s.writableSession(), '2026-12-05');
  clock.t += 12 * H; assert.equal(s.writableSession(), '2026-12-05');
  clock.t += 1; assert.equal(s.writableSession(), null);
  s.setFound('HM-06', true);
  assert.equal(s.writableSession(), '2026-12-06');
});

test('two sessions on one date, and a clock set back', () => {
  const { s, clock } = make(); s.finishSetup();
  clock.t = new Date(2026, 11, 7, 0, 30).getTime(); s.setFound('HM-01', true);
  clock.t -= 2 * H; assert.equal(s.writableSession(), '2026-12-07');
  clock.t = new Date(2026, 11, 7, 20, 0).getTime(); s.setFound('HM-02', true);
  assert.equal(s.writableSession(), '2026-12-07b');
});

test('stores the net result of a session', () => {
  const { s, clock } = ready();
  s.setFound('HM-04', true); s.setFound('HM-04', false);
  assert.equal(mark(s, '2026-12-05', 'HM-04'), undefined);
  s.setFound('HM-05', true); clock.t += 24 * H; s.setFound('HM-05', false);
  assert.equal(mark(s, '2026-12-06', 'HM-05').found, false);
  assert.equal(mark(s, '2026-12-05', 'HM-05').found, true);
});

test('no-op calls create no session', () => {
  const { s } = ready();
  s.setFound('HM-04', false); s.setNote('HM-04', '  ', null); s.setSessionNote('', null);
  assert.equal(s.writableSession(), null);
});

test('typing in a page left open overnight keeps only the new words', () => {
  const { s, clock } = ready();
  s.setNote('HM-06', 'asked about the cistern', null);
  s.setSessionNote('burned the office', null);
  clock.t += 20 * H;
  s.setNote('HM-06', 'asked about the cistern', '2026-12-05');
  assert.equal(s.writableSession(), null);
  s.setNote('HM-06', 'asked about the cistern and the shelter', '2026-12-05');
  s.setNote('HM-06', 'asked about the cistern and the shelter too', '2026-12-05');
  s.setSessionNote('burned the office\nfled', '2026-12-05');
  assert.equal(mark(s, '2026-12-05', 'HM-06').note, 'asked about the cistern');
  assert.equal(mark(s, '2026-12-06', 'HM-06').note, 'and the shelter too');
  assert.deepEqual(s.snapshot().sessions.filter((x) => x.date).map((x) => x.note), ['burned the office', 'fled']);
});

test('data survives reopening and copying', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bw-'));
  const a = make(join(dir, 'a.db')); a.s.finishSetup(); a.s.setFound('HM-04', true); a.s.setCurrentLayer('HM-L2');
  a.s.copyTo(join(dir, 'copy.db')); a.s.close();
  for (const f of ['a.db', 'copy.db']) {
    const { s } = make(join(dir, f));
    const snap = s.snapshot();
    assert.equal(snap.currentLayer, 'HM-L2');
    assert.equal(snap.marks[0].discoveryId, 'HM-04');
    s.close();
  }
});
