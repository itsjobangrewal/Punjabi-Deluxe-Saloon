import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFavouritesShareUrl,
  buildTrackPageUrl,
  decodeFavouriteIds,
  encodeFavouriteIds,
} from './shareLinks';

const allIds = Array.from({ length: 250 }, (_, i) => `track-${i}`);

test('favourites encode compactly as base36 indices and round-trip', () => {
  const favs = ['track-0', 'track-35', 'track-36', 'track-249'];
  const encoded = encodeFavouriteIds(favs, allIds);
  assert.equal(encoded, '1.0-z-10-6x');
  assert.deepEqual(decodeFavouriteIds(encoded, allIds), favs);
});

test('encode drops unknown/duplicate ids; empty stays empty', () => {
  assert.equal(encodeFavouriteIds([], allIds), '');
  assert.equal(
    encodeFavouriteIds(['nope', 'track-1', 'track-1'], allIds),
    '1.1',
  );
});

test('decode is tolerant of junk, out-of-range and raw ids', () => {
  assert.deepEqual(decodeFavouriteIds(null, allIds), []);
  assert.deepEqual(decodeFavouriteIds('', allIds), []);
  assert.deepEqual(decodeFavouriteIds('1.!!-2-zzzz-2', allIds), ['track-2']);
  assert.deepEqual(decodeFavouriteIds('track-3,track-4', allIds), [
    'track-3',
    'track-4',
  ]);
});

test('track page URL uses the base path', () => {
  assert.equal(
    buildTrackPageUrl('abc123', '/Punjabi-Deluxe-Saloon/', 'https://example.github.io'),
    'https://example.github.io/Punjabi-Deluxe-Saloon/track/abc123/',
  );
  assert.equal(
    buildTrackPageUrl('a b', '/', 'http://localhost:3000/'),
    'http://localhost:3000/track/a%20b/',
  );
});

test('favourites share URL attaches ?favs=', () => {
  assert.equal(
    buildFavouritesShareUrl(
      ['track-1', 'track-2'],
      allIds,
      '/Punjabi-Deluxe-Saloon/',
      'https://example.github.io',
    ),
    'https://example.github.io/Punjabi-Deluxe-Saloon/?favs=1.1-2',
  );
});
