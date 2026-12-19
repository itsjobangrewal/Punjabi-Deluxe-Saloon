import test from 'node:test';
import assert from 'node:assert/strict';
import { createShuffleBag, createSmartShuffledOrder } from './smartShuffle';

/** Deterministic rng for tests. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const catalogue = [
  ...Array.from({ length: 10 }, () => ({ artist: 'A' })),
  ...Array.from({ length: 10 }, () => ({ artist: 'B' })),
  ...Array.from({ length: 10 }, () => ({ artist: 'C' })),
];

test('smart shuffle is a bag: every track once, current first', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const order = createSmartShuffledOrder(catalogue, 7, seeded(seed));
    assert.equal(order.length, catalogue.length);
    assert.equal(order[0], 7);
    assert.deepEqual(
      [...order].sort((a, b) => a - b),
      catalogue.map((_, i) => i),
    );
  }
});

test('smart shuffle avoids same artist back-to-back where possible', () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const order = createSmartShuffledOrder(catalogue, 0, seeded(seed));
    for (let i = 1; i < order.length; i += 1) {
      assert.notEqual(
        catalogue[order[i]].artist,
        catalogue[order[i - 1]].artist,
        `seed ${seed} clash at ${i}`,
      );
    }
  }
});

test('smart shuffle degrades gracefully when one artist dominates', () => {
  const skewed = [
    { artist: 'A' },
    { artist: 'A' },
    { artist: 'A' },
    { artist: 'B' },
  ];
  const order = createSmartShuffledOrder(skewed, 3, seeded(4));
  assert.deepEqual([...order].sort(), [0, 1, 2, 3]);
  assert.equal(order[0], 3);
  assert.deepEqual(createSmartShuffledOrder([], 0), []);
  assert.deepEqual(createSmartShuffledOrder([{ artist: 'A' }], 0), [0]);
});

test('reshuffle bag avoids reopening with the finished track or artist', () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const lastIndex = 5; // artist A
    const bag = createShuffleBag(catalogue, {
      avoidFirstIndex: lastIndex,
      avoidFirstArtist: 'A',
      rng: seeded(seed),
    });
    assert.equal(bag.length, catalogue.length);
    assert.deepEqual(
      [...bag].sort((a, b) => a - b),
      catalogue.map((_, i) => i),
    );
    assert.notEqual(bag[0], lastIndex);
    assert.notEqual(catalogue[bag[0]].artist, 'A');
    for (let i = 1; i < bag.length; i += 1) {
      assert.notEqual(catalogue[bag[i]].artist, catalogue[bag[i - 1]].artist);
    }
  }
});
