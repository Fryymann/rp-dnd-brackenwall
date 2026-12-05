import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createSaver } from '../src/lib/saver.js';
import { afterSave } from '../src/lib/draft.js';
import { openStore } from '../src/lib/server/store.js';

// A saver over a fake server that fails the first `failures` sends.
function make({ failures = 0, refuse } = {}) {
  const sent = [];
  const statuses = [];
  const savedWith = [];
  const saver = createSaver({
    delay: 20,
    retryDelay: 5,
    send: async (action) => {
      if (action === refuse) throw Object.assign(new Error('Unknown discovery'), { permanent: true });
      if (failures > 0) { failures--; throw new Error('offline'); }
      sent.push(action);
    },
    onStatus: (status, message) => { statuses.push([status, message]); if (status === 'saved') savedWith.push(sent.length); },
  });
  return { saver, sent, statuses, savedWith };
}

test('debounces, newest text wins', async () => {
  const { saver, sent } = make();
  for (const text of ['a', 'ab', 'abc']) saver.later('n', text);
  await sleep(80);
  assert.deepEqual(sent, ['abc']);
});

test('keeps order and retries until saved', async () => {
  const { saver, sent, statuses, savedWith } = make({ failures: 2 });
  saver.now('a');
  saver.now('b');
  assert.equal(saver.busy(), true);
  await saver.flush();
  assert.deepEqual(sent, ['a', 'b']);
  assert.ok(statuses.some(([s]) => s === 'failed'));
  assert.equal(statuses.at(-1)[0], 'saved');
  assert.deepEqual(savedWith, [2], 'never reported saved while something was unsent');
  assert.equal(saver.busy(), false);
});

test('typing then ticking keeps the order', async () => {
  const { saver, sent } = make();
  saver.later('n', 'note');
  saver.now('tick');
  await saver.flush();
  assert.deepEqual(sent, ['note', 'tick']);
});

test('drops a refused action', async () => {
  const { saver, sent, statuses } = make({ refuse: 'a' });
  saver.now('a');
  saver.now('b');
  await saver.flush();
  assert.deepEqual(sent, ['b']);
  assert.deepEqual(statuses.at(-1), ['failed', 'Unknown discovery']);
});

test('pending and flush', async () => {
  const { saver, sent } = make();
  saver.later('n', 'x');
  assert.equal(saver.pending('n'), true);
  await saver.flush();
  assert.equal(saver.pending('n'), false);
  assert.deepEqual(sent, ['x']);
});

test('a note field left focused into the next day never duplicates the old note', () => {
  const clock = { t: new Date(2026, 11, 5, 19, 0).getTime() };
  const store = openStore(':memory:', { now: () => clock.t });
  store.finishSetup();
  let draft = { text: '', session: null };
  const type = (text) => {
    draft = { ...draft, text };
    store.setNote('HM-06', text, draft.session);
    const { writable, marks } = store.snapshot();
    const stored = marks.find((m) => m.sessionId === writable && m.discoveryId === 'HM-06')?.note ?? '';
    draft = afterSave(draft, text, stored, writable);
  };
  type('cistern');
  clock.t += 20 * 3_600_000;
  type('cistern, then shelter');
  type('cistern, then shelter too');
  assert.deepEqual(store.snapshot().marks.map((m) => m.note), ['cistern', ', then shelter too']);
});
