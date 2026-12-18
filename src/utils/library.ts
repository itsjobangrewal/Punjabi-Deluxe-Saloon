import type { Track } from '../data/meta';

export type RepeatMode = 'off' | 'all' | 'one';

export interface TrackFilter {
  query?: string;
  artist?: string | null;
  favouritesOnly?: boolean;
  favouriteIds?: readonly string[];
}

export interface ResumeState {
  trackId: string;
  positionSec: number;
}

export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function filterTracks(tracks: readonly Track[], filter: TrackFilter): Track[] {
  const query = normalizeSearchText(filter.query ?? '');
  const terms = query ? query.split(' ') : [];
  const favourites = new Set(filter.favouriteIds ?? []);
  return tracks.filter((track) => {
    if (filter.favouritesOnly && !favourites.has(track.id)) return false;
    if (filter.artist && track.artist !== filter.artist) return false;
    if (terms.length === 0) return true;
    const haystack = normalizeSearchText(`${track.title} ${track.artist}`);
    return terms.every((term) => haystack.includes(term));
  });
}

export function topArtists(
  tracks: readonly Track[],
  limit = 6,
): Array<{ artist: string; count: number }> {
  const counts = new Map<string, number>();
  for (const track of tracks) counts.set(track.artist, (counts.get(track.artist) ?? 0) + 1);
  return [...counts.entries()]
    .map(([artist, count]) => ({ artist, count }))
    .sort((a, b) => b.count - a.count || a.artist.localeCompare(b.artist))
    .slice(0, limit);
}

export function toggleFavourite(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((existing) => existing !== id) : [...ids, id];
}

export function addRecentlyPlayed(
  ids: readonly string[],
  id: string,
  limit = 10,
): string[] {
  return [id, ...ids.filter((existing) => existing !== id)].slice(0, limit);
}

export function cycleRepeatMode(mode: RepeatMode): RepeatMode {
  return mode === 'off' ? 'all' : mode === 'all' ? 'one' : 'off';
}

export type EndedAction =
  | { action: 'replay' }
  | { action: 'advance'; nextOrderPos: number }
  | { action: 'stop' };

/** What to do when the current track finishes playing. */
export function nextEndedAction(
  mode: RepeatMode,
  orderPos: number,
  total: number,
): EndedAction {
  if (total <= 0) return { action: 'stop' };
  if (mode === 'one') return { action: 'replay' };
  if (orderPos + 1 < total) return { action: 'advance', nextOrderPos: orderPos + 1 };
  // At the end of the order.
  return mode === 'all' ? { action: 'advance', nextOrderPos: 0 } : { action: 'stop' };
}

export function parseTrackIdFromSearch(search: string): string | null {
  try {
    const id = new URLSearchParams(search).get('track');
    return id && /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function parseResumeState(raw: string | null): ResumeState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ResumeState>;
    if (typeof parsed.trackId !== 'string' || !parsed.trackId) return null;
    const positionSec = Number(parsed.positionSec);
    return {
      trackId: parsed.trackId,
      positionSec: Number.isFinite(positionSec) && positionSec > 0 ? positionSec : 0,
    };
  } catch {
    return null;
  }
}

export function parseStoredIdList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((v): v is string => typeof v === 'string' && v.length > 0))];
  } catch {
    return [];
  }
}
