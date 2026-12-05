import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampProgress,
  computeNextOnlineCount,
  formatIstTimeParts,
  formatTime,
  wrapTrackIndex,
} from './player';
import { resolvePlaybackError } from './youtube';

test('formatTime formats valid and edge-case durations cleanly', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(5), '0:05');
  assert.equal(formatTime(65.9), '1:05');
  assert.equal(formatTime(304), '5:04');
  assert.equal(formatTime(-10), '0:00');
  assert.equal(formatTime(Number.NaN), '0:00');
  assert.equal(formatTime(Number.POSITIVE_INFINITY), '0:00');
});

test('wrapTrackIndex wraps forward and backward indices around playlist length', () => {
  assert.equal(wrapTrackIndex(0, 93), 0);
  assert.equal(wrapTrackIndex(93, 93), 0);
  assert.equal(wrapTrackIndex(-1, 93), 92);
  assert.equal(wrapTrackIndex(-94, 93), 92);
  assert.equal(wrapTrackIndex(5, 0), 0);
});

test('clampProgress constrains seek fractions to [0, 1]', () => {
  assert.equal(clampProgress(-0.5), 0);
  assert.equal(clampProgress(0.42), 0.42);
  assert.equal(clampProgress(1.8), 1);
  assert.equal(clampProgress(Number.NaN), 0);
});

test('computeNextOnlineCount respects min/max bounds [14, 58]', () => {
  assert.equal(computeNextOnlineCount(14, 0.99, 0.9), 14);
  assert.equal(computeNextOnlineCount(58, 0.01, 0.9), 58);
  assert.equal(computeNextOnlineCount(30, 0.1, 0.0), 31);
  assert.equal(computeNextOnlineCount(30, 0.9, 0.5), 28);
});

test('formatIstTimeParts formats UTC date into Asia/Kolkata 12-hour parts', () => {
  // 2026-01-01T07:40:00Z is 1:10 pm IST (UTC+5:30)
  const parts = formatIstTimeParts(new Date('2026-01-01T07:40:00Z'));
  assert.equal(parts.hour, '1');
  assert.equal(parts.minute, '10');
  assert.equal(parts.period.toLowerCase(), 'pm');
});

test('resolvePlaybackError tries fallback video once before falling back to audio or skipping', () => {
  assert.deepEqual(resolvePlaybackError('uQ5HoPN29Ns', false, true), {
    action: 'try-fallback',
    videoId: 'uQ5HoPN29Ns',
  });
  assert.deepEqual(resolvePlaybackError('uQ5HoPN29Ns', true, true), {
    action: 'fallback-audio',
  });
  assert.deepEqual(resolvePlaybackError(undefined, false, true), {
    action: 'fallback-audio',
  });
  assert.deepEqual(resolvePlaybackError(undefined, false, false), {
    action: 'skip-next',
  });
});
