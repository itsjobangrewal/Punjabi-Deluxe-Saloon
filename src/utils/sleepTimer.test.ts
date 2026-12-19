import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSleepCountdown,
  isSleepTimerExpired,
  shouldStopAtTrackEnd,
  sleepTimerRemainingMs,
  startSleepTimer,
} from './sleepTimer';

test('minute timer counts down and expires at its deadline', () => {
  const state = startSleepTimer(15, 1_000_000);
  assert.equal(sleepTimerRemainingMs(state, 1_000_000), 15 * 60_000);
  assert.equal(sleepTimerRemainingMs(state, 1_060_000), 14 * 60_000);
  assert.equal(isSleepTimerExpired(state, 1_000_000 + 15 * 60_000 - 1), false);
  assert.equal(isSleepTimerExpired(state, 1_000_000 + 15 * 60_000), true);
  // Remaining never goes negative after expiry.
  assert.equal(sleepTimerRemainingMs(state, 9_999_999_999), 0);
});

test('end-of-track timer has no countdown and stops at track end', () => {
  const state = startSleepTimer('end-of-track', 0);
  assert.equal(sleepTimerRemainingMs(state, 123_456), null);
  assert.equal(isSleepTimerExpired(state, 9_999_999), false);
  assert.equal(shouldStopAtTrackEnd(state), true);
  assert.equal(shouldStopAtTrackEnd(startSleepTimer(30, 0)), false);
  assert.equal(shouldStopAtTrackEnd(null), false);
});

test('formatSleepCountdown rounds up and handles hours', () => {
  assert.equal(formatSleepCountdown(15 * 60_000), '15:00');
  assert.equal(formatSleepCountdown(14 * 60_000 + 59_200), '15:00');
  assert.equal(formatSleepCountdown(61_000), '1:01');
  assert.equal(formatSleepCountdown(60 * 60_000), '1:00:00');
  assert.equal(formatSleepCountdown(0), '0:00');
  assert.equal(formatSleepCountdown(-5), '0:00');
});
