import test from 'node:test';
import assert from 'node:assert/strict';
import { localDateKey, songOfDay, songOfDayIndex } from './songOfDay';

test('song of the day is deterministic within a local day', () => {
  const morning = new Date(2026, 11, 19, 6, 30);
  const night = new Date(2026, 11, 19, 23, 59);
  assert.equal(localDateKey(morning), '2026-12-19');
  assert.equal(songOfDayIndex(250, morning), songOfDayIndex(250, night));
  const tracks = Array.from({ length: 250 }, (_, i) => `t${i}`);
  assert.equal(songOfDay(tracks, morning), songOfDay(tracks, night));
});

test('song of the day rotates across days and stays in range', () => {
  const picks = new Set<number>();
  for (let day = 1; day <= 60; day += 1) {
    const index = songOfDayIndex(250, new Date(2027, 0, day));
    assert.ok(index >= 0 && index < 250);
    picks.add(index);
  }
  // Not stuck on one track: a good spread over two months.
  assert.ok(picks.size > 40, `only ${picks.size} distinct picks`);
  assert.equal(songOfDayIndex(0, new Date()), -1);
  assert.equal(songOfDay([], new Date()), null);
});
