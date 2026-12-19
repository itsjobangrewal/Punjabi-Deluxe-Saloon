import test from 'node:test';
import assert from 'node:assert/strict';
import { eraCounts, eraForTrack, filterByEra } from './eraFilter';

const fixtures = [
  { id: 'a', year: 1995 },
  { id: 'b', year: 1999 },
  { id: 'c', year: 2004 },
  { id: 'd', year: 2013 },
  { id: 'e', year: 2021 },
  { id: 'f' },
  { id: 'g', era: '90s' },
  { id: 'h', era: '2000s' },
  { id: 'i', year: 2008, era: '1990s' }, // year wins over era label
  { id: 'j', era: 'classic' },
];

test('eraForTrack prefers year, parses era labels, else unknown', () => {
  assert.equal(eraForTrack({ year: 1990 }), '1990s');
  assert.equal(eraForTrack({ year: 2009 }), '2000s');
  assert.equal(eraForTrack({ year: 2010 }), '2010s');
  assert.equal(eraForTrack({ year: 2029 }), '2020s');
  assert.equal(eraForTrack({ year: 1985 }), 'unknown');
  assert.equal(eraForTrack({ era: '1990s' }), '1990s');
  assert.equal(eraForTrack({ era: '10s' }), '2010s');
  assert.equal(eraForTrack({ era: 'released 2003' }), '2000s');
  assert.equal(eraForTrack({}), 'unknown');
  assert.equal(eraForTrack({ year: Number.NaN, era: '90s' }), '1990s');
});

test('filterByEra and eraCounts over fixture data', () => {
  assert.deepEqual(
    filterByEra(fixtures, '1990s').map((t) => t.id),
    ['a', 'b', 'g'],
  );
  assert.deepEqual(
    filterByEra(fixtures, 'unknown').map((t) => t.id),
    ['f', 'j'],
  );
  assert.equal(filterByEra(fixtures, null).length, fixtures.length);
  assert.deepEqual(eraCounts(fixtures), {
    '1990s': 3,
    '2000s': 3,
    '2010s': 1,
    '2020s': 1,
    unknown: 2,
  });
});
