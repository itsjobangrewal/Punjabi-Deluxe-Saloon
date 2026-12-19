/**
 * User "up next" queue (Play Next / Add to Queue) pure operations.
 *
 * Precedence when a track ends (see resolveTrackEnd):
 *   1. Sleep timer set to end-of-track — explicit stop wins over everything.
 *   2. User queue — an explicit Play Next / Add to Queue beats repeat-one,
 *      otherwise a queued track would starve forever under repeat-one.
 *   3. Repeat-one replay.
 *   4. Normal order advance / repeat-all wrap / stop at the end.
 * Manual Next also consumes the queue first; Previous ignores the queue.
 */

import type { RepeatMode } from './library';

export interface QueueEntry {
  /** Unique per enqueue, so the same track can be queued twice. */
  key: string;
  trackId: string;
}

export function enqueueNext(
  queue: readonly QueueEntry[],
  entry: QueueEntry,
): QueueEntry[] {
  return [entry, ...queue];
}

export function enqueueEnd(
  queue: readonly QueueEntry[],
  entry: QueueEntry,
): QueueEntry[] {
  return [...queue, entry];
}

export function removeQueueEntry(
  queue: readonly QueueEntry[],
  key: string,
): QueueEntry[] {
  return queue.filter((entry) => entry.key !== key);
}

/** Move an entry one step up (-1) or down (+1); no-op at the edges. */
export function moveQueueEntry(
  queue: readonly QueueEntry[],
  key: string,
  direction: -1 | 1,
): QueueEntry[] {
  const index = queue.findIndex((entry) => entry.key === key);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= queue.length) return [...queue];
  const next = [...queue];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function shiftQueue(queue: readonly QueueEntry[]): {
  next: QueueEntry | null;
  rest: QueueEntry[];
} {
  if (queue.length === 0) return { next: null, rest: [] };
  return { next: queue[0], rest: queue.slice(1) };
}

/**
 * Splice a track into the playback order immediately after the current
 * position and advance onto it. The track's previous occurrence is removed,
 * so the order stays a permutation: after the queued track, playback resumes
 * with whatever would have followed the current track, and a shuffle bag
 * keeps its no-repeat guarantee. Queueing the current track replays it.
 */
export function insertAfterCurrent(
  order: readonly number[],
  orderPos: number,
  trackIndex: number,
): { order: number[]; orderPos: number } {
  if (order.length === 0) return { order: [], orderPos: 0 };
  const safePos = Math.min(Math.max(0, orderPos), order.length - 1);
  if (order[safePos] === trackIndex) {
    return { order: [...order], orderPos: safePos };
  }
  const without = order.filter((index) => index !== trackIndex);
  // Removing an entry before the current position shifts it left by one.
  const removedBefore = order.indexOf(trackIndex) >= 0 && order.indexOf(trackIndex) < safePos;
  const currentPos = removedBefore ? safePos - 1 : safePos;
  const nextOrder = [
    ...without.slice(0, currentPos + 1),
    trackIndex,
    ...without.slice(currentPos + 1),
  ];
  return { order: nextOrder, orderPos: currentPos + 1 };
}

export type TrackEndResolution =
  | { action: 'sleep-stop' }
  | { action: 'queue' }
  | { action: 'replay' }
  | { action: 'advance'; nextOrderPos: number }
  | { action: 'stop' };

export function resolveTrackEnd(options: {
  sleepStopAtTrackEnd: boolean;
  queueLength: number;
  repeatMode: RepeatMode;
  orderPos: number;
  total: number;
}): TrackEndResolution {
  const { sleepStopAtTrackEnd, queueLength, repeatMode, orderPos, total } =
    options;
  if (sleepStopAtTrackEnd) return { action: 'sleep-stop' };
  if (queueLength > 0 && total > 0) return { action: 'queue' };
  if (total <= 0) return { action: 'stop' };
  if (repeatMode === 'one') return { action: 'replay' };
  if (orderPos + 1 < total) return { action: 'advance', nextOrderPos: orderPos + 1 };
  return repeatMode === 'all'
    ? { action: 'advance', nextOrderPos: 0 }
    : { action: 'stop' };
}
