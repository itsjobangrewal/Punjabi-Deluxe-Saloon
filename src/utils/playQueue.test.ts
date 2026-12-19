import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueEnd,
  enqueueNext,
  insertAfterCurrent,
  moveQueueEntry,
  removeQueueEntry,
  resolveTrackEnd,
  shiftQueue,
} from './playQueue';

const entry = (key: string, trackId = key) => ({ key, trackId });

test('play next jumps the queue, add to queue appends', () => {
  let queue = enqueueEnd([], entry('a'));
  queue = enqueueEnd(queue, entry('b'));
  queue = enqueueNext(queue, entry('c'));
  assert.deepEqual(queue.map((e) => e.key), ['c', 'a', 'b']);
  // Play Next twice: most recent request plays first.
  queue = enqueueNext(queue, entry('d'));
  assert.deepEqual(queue.map((e) => e.key), ['d', 'c', 'a', 'b']);
});

test('same track can be queued twice and entries move/remove by key', () => {
  let queue = [entry('1', 'x'), entry('2', 'x'), entry('3', 'y')];
  queue = moveQueueEntry(queue, '3', -1);
  assert.deepEqual(queue.map((e) => e.key), ['1', '3', '2']);
  queue = moveQueueEntry(queue, '1', -1); // already first: no-op
  assert.deepEqual(queue.map((e) => e.key), ['1', '3', '2']);
  queue = moveQueueEntry(queue, '2', 1); // already last: no-op
  assert.deepEqual(queue.map((e) => e.key), ['1', '3', '2']);
  queue = removeQueueEntry(queue, '3');
  assert.deepEqual(queue.map((e) => e.key), ['1', '2']);
  assert.deepEqual(removeQueueEntry(queue, 'nope').map((e) => e.key), ['1', '2']);
});

test('shiftQueue returns head and rest', () => {
  assert.deepEqual(shiftQueue([]), { next: null, rest: [] });
  const { next, rest } = shiftQueue([entry('a'), entry('b')]);
  assert.equal(next?.key, 'a');
  assert.deepEqual(rest.map((e) => e.key), ['b']);
});

test('insertAfterCurrent resumes normal order after the queued track', () => {
  // Playing index 5 (pos 5); queue track 2 (already passed): it plays next,
  // then 6 — the track that would have followed 5.
  const passed = insertAfterCurrent([0, 1, 2, 3, 4, 5, 6, 7], 5, 2);
  assert.deepEqual(passed.order, [0, 1, 3, 4, 5, 2, 6, 7]);
  assert.equal(passed.order[passed.orderPos], 2);
  assert.equal(passed.order[passed.orderPos + 1], 6);

  // Queue a future track: removed from later, order stays a permutation.
  const future = insertAfterCurrent([0, 1, 2, 3, 4, 5, 6, 7], 1, 6);
  assert.deepEqual(future.order, [0, 1, 6, 2, 3, 4, 5, 7]);
  assert.equal(future.order[future.orderPos + 1], 2);

  // Queueing the current track replays it in place.
  const current = insertAfterCurrent([0, 1, 2], 1, 1);
  assert.deepEqual(current, { order: [0, 1, 2], orderPos: 1 });
});

test('resolveTrackEnd precedence: sleep > queue > repeat-one > advance/stop', () => {
  const base = { sleepStopAtTrackEnd: false, queueLength: 0, orderPos: 0, total: 10 };
  assert.deepEqual(
    resolveTrackEnd({ ...base, sleepStopAtTrackEnd: true, queueLength: 2, repeatMode: 'one' }),
    { action: 'sleep-stop' },
  );
  assert.deepEqual(
    resolveTrackEnd({ ...base, queueLength: 1, repeatMode: 'one' }),
    { action: 'queue' },
  );
  assert.deepEqual(resolveTrackEnd({ ...base, repeatMode: 'one' }), {
    action: 'replay',
  });
  assert.deepEqual(resolveTrackEnd({ ...base, repeatMode: 'off' }), {
    action: 'advance',
    nextOrderPos: 1,
  });
  assert.deepEqual(
    resolveTrackEnd({ ...base, repeatMode: 'all', orderPos: 9 }),
    { action: 'advance', nextOrderPos: 0 },
  );
  assert.deepEqual(
    resolveTrackEnd({ ...base, repeatMode: 'off', orderPos: 9 }),
    { action: 'stop' },
  );
});
