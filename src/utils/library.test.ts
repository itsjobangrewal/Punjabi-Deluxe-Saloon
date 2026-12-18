import test from 'node:test';
import assert from 'node:assert/strict';
import type { Track } from '../data/meta';
import {
  addRecentlyPlayed,
  cycleRepeatMode,
  filterTracks,
  nextEndedAction,
  parseResumeState,
  parseStoredIdList,
  parseTrackIdFromSearch,
  toggleFavourite,
  topArtists,
} from './library';

function track(id: string, title: string, artist: string): Track {
  return {
    id,
    title,
    artist,
    durationSec: 200,
    youtubeId: 'abc123',
    cover: 'https://example.com/c.jpg',
    spotifyUrl: 'https://open.spotify.com/track/x',
  };
}

const tracks = [
  track('1', 'Hai Mera Dil', 'Alfaaz'),
  track('2', 'Hummer', 'Nishawn Bhullar'),
  track('3', 'Dil Diyan Gallan', 'Alfaaz'),
];

test('filterTracks searches title and artist, case-insensitively', () => {
  assert.deepEqual(filterTracks(tracks, { query: 'dil' }).map((t) => t.id), ['1', '3']);
  assert.deepEqual(filterTracks(tracks, { query: 'ALFAAZ dil' }).map((t) => t.id), ['1', '3']);
  assert.deepEqual(filterTracks(tracks, { query: 'hummer bhullar' }).map((t) => t.id), ['2']);
  assert.deepEqual(filterTracks(tracks, { query: 'nope' }), []);
  assert.equal(filterTracks(tracks, {}).length, 3);
});

test('filterTracks applies artist and favourites filters together', () => {
  assert.deepEqual(filterTracks(tracks, { artist: 'Alfaaz' }).map((t) => t.id), ['1', '3']);
  assert.deepEqual(
    filterTracks(tracks, { favouritesOnly: true, favouriteIds: ['2', '3'] }).map((t) => t.id),
    ['2', '3'],
  );
  assert.deepEqual(
    filterTracks(tracks, { artist: 'Alfaaz', favouritesOnly: true, favouriteIds: ['2'] }),
    [],
  );
});

test('topArtists ranks by count then name', () => {
  assert.deepEqual(topArtists(tracks, 2), [
    { artist: 'Alfaaz', count: 2 },
    { artist: 'Nishawn Bhullar', count: 1 },
  ]);
});

test('toggleFavourite adds and removes', () => {
  assert.deepEqual(toggleFavourite([], '1'), ['1']);
  assert.deepEqual(toggleFavourite(['1', '2'], '1'), ['2']);
  assert.deepEqual(toggleFavourite(['1'], '2'), ['1', '2']);
});

test('addRecentlyPlayed dedupes, prepends and caps', () => {
  assert.deepEqual(addRecentlyPlayed(['1', '2'], '2'), ['2', '1']);
  assert.deepEqual(addRecentlyPlayed(['1', '2', '3'], '4', 3), ['4', '1', '2']);
});

test('repeat mode cycles off -> all -> one -> off', () => {
  assert.equal(cycleRepeatMode('off'), 'all');
  assert.equal(cycleRepeatMode('all'), 'one');
  assert.equal(cycleRepeatMode('one'), 'off');
});

test('nextEndedAction honours repeat mode and end of order', () => {
  assert.deepEqual(nextEndedAction('one', 5, 10), { action: 'replay' });
  assert.deepEqual(nextEndedAction('off', 5, 10), { action: 'advance', nextOrderPos: 6 });
  assert.deepEqual(nextEndedAction('all', 9, 10), { action: 'advance', nextOrderPos: 0 });
  assert.deepEqual(nextEndedAction('off', 9, 10), { action: 'stop' });
  assert.deepEqual(nextEndedAction('all', 0, 0), { action: 'stop' });
});

test('parseTrackIdFromSearch extracts a valid track id only', () => {
  assert.equal(parseTrackIdFromSearch('?track=abc_123-XYZ'), 'abc_123-XYZ');
  assert.equal(parseTrackIdFromSearch('?other=1'), null);
  assert.equal(parseTrackIdFromSearch('?track=<script>'), null);
  assert.equal(parseTrackIdFromSearch(''), null);
});

test('parseResumeState validates stored resume data', () => {
  assert.deepEqual(parseResumeState('{"trackId":"1","positionSec":42.5}'), {
    trackId: '1',
    positionSec: 42.5,
  });
  assert.deepEqual(parseResumeState('{"trackId":"1","positionSec":-3}'), {
    trackId: '1',
    positionSec: 0,
  });
  assert.equal(parseResumeState('not json'), null);
  assert.equal(parseResumeState('{"positionSec":10}'), null);
  assert.equal(parseResumeState(null), null);
});

test('parseStoredIdList dedupes and drops junk', () => {
  assert.deepEqual(parseStoredIdList('["1","1","2",3,""]'), ['1', '2']);
  assert.deepEqual(parseStoredIdList('{}'), []);
  assert.deepEqual(parseStoredIdList(null), []);
});
