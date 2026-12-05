import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSequentialOrder,
  createShuffledOrder,
  getUpcomingQueueItems,
  toggleShuffleOrder,
} from './queue';

test('createShuffledOrder keeps current track at index 0 and contains every track once', () => {
  const order = createShuffledOrder(10, 4, () => 0.37);
  assert.equal(order.length, 10);
  assert.equal(order[0], 4);
  assert.deepEqual([...order].sort((a, b) => a - b), createSequentialOrder(10));
});

test('toggleShuffleOrder preserves active track when turning shuffle on and off', () => {
  const initial = { order: createSequentialOrder(8), orderPos: 3, shuffled: false };
  const shuffled = toggleShuffleOrder(initial, 8, () => 0.2);

  assert.equal(shuffled.shuffled, true);
  assert.equal(shuffled.orderPos, 0);
  assert.equal(shuffled.order[shuffled.orderPos], 3);

  // Move to position 2 in shuffled order, then disable shuffle
  const moved = { ...shuffled, orderPos: 2 };
  const activeTrack = moved.order[2];
  const unshuffled = toggleShuffleOrder(moved, 8);

  assert.equal(unshuffled.shuffled, false);
  assert.equal(unshuffled.orderPos, activeTrack);
  assert.equal(unshuffled.order[unshuffled.orderPos], activeTrack);
});

test('getUpcomingQueueItems returns at most 3 upcoming items and wraps cleanly', () => {
  const order = [0, 1, 2, 3, 4];
  assert.deepEqual(getUpcomingQueueItems(order, 0, 3), [
    { orderPos: 1, trackIndex: 1 },
    { orderPos: 2, trackIndex: 2 },
    { orderPos: 3, trackIndex: 3 },
  ]);

  // Wrap around from last item
  assert.deepEqual(getUpcomingQueueItems(order, 4, 3), [
    { orderPos: 0, trackIndex: 0 },
    { orderPos: 1, trackIndex: 1 },
    { orderPos: 2, trackIndex: 2 },
  ]);

  // Playlist shorter than 4 tracks returns total - 1
  assert.deepEqual(getUpcomingQueueItems([10, 20], 0, 3), [
    { orderPos: 1, trackIndex: 20 },
  ]);
  assert.deepEqual(getUpcomingQueueItems([10], 0, 3), []);
});
