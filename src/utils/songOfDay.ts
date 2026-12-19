/**
 * Song of the day: deterministic pick from the local calendar date, so
 * every visitor in the same timezone sees the same featured track all day
 * and it rotates at local midnight. Pure: same date + same list length
 * always gives the same index.
 */

/** Local YYYY-MM-DD key (not UTC, so the pick flips at local midnight). */
export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** FNV-1a hash of the date key, finished with a xorshift avalanche. */
export function hashDateKey(key: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  return hash >>> 0;
}

export function songOfDayIndex(total: number, date: Date): number {
  if (total <= 0) return -1;
  return hashDateKey(localDateKey(date)) % total;
}

export function songOfDay<T>(tracks: readonly T[], date: Date): T | null {
  const index = songOfDayIndex(tracks.length, date);
  return index >= 0 ? tracks[index] : null;
}
