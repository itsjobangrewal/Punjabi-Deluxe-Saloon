/**
 * Era/decade filtering. `year` (when populated) wins; otherwise the free
 * text `era` label is parsed ("90s", "1990s", "2000s", ...). Tracks with
 * neither land in 'unknown' so they stay reachable while data is filled in.
 */

export type Era = '1990s' | '2000s' | '2010s' | '2020s' | 'unknown';

export const ERAS: readonly Era[] = [
  '1990s',
  '2000s',
  '2010s',
  '2020s',
  'unknown',
];

export interface EraTrack {
  year?: number;
  era?: string;
}

export function eraForYear(year: number): Era {
  if (!Number.isFinite(year)) return 'unknown';
  if (year >= 1990 && year < 2000) return '1990s';
  if (year >= 2000 && year < 2010) return '2000s';
  if (year >= 2010 && year < 2020) return '2010s';
  if (year >= 2020 && year < 2030) return '2020s';
  return 'unknown';
}

export function eraForTrack(track: EraTrack): Era {
  if (typeof track.year === 'number' && Number.isFinite(track.year)) {
    return eraForYear(track.year);
  }
  const label = (track.era ?? '').trim().toLowerCase();
  if (!label) return 'unknown';
  if (/^(19)?90s$/.test(label) || label === 'nineties') return '1990s';
  if (/^2000s$/.test(label) || label === '00s' || label === 'noughties') {
    return '2000s';
  }
  if (/^2010s$/.test(label) || label === '10s') return '2010s';
  if (/^2020s$/.test(label) || label === '20s') return '2020s';
  const yearMatch = label.match(/\b(19|20)\d{2}\b/);
  if (yearMatch) return eraForYear(Number(yearMatch[0]));
  return 'unknown';
}

export function filterByEra<T extends EraTrack>(
  tracks: readonly T[],
  era: Era | null,
): T[] {
  if (!era) return [...tracks];
  return tracks.filter((track) => eraForTrack(track) === era);
}

export function eraCounts(
  tracks: readonly EraTrack[],
): Record<Era, number> {
  const counts: Record<Era, number> = {
    '1990s': 0,
    '2000s': 0,
    '2010s': 0,
    '2020s': 0,
    unknown: 0,
  };
  for (const track of tracks) counts[eraForTrack(track)] += 1;
  return counts;
}
