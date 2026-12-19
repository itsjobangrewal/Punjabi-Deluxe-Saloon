/**
 * Smart shuffle: a shuffle-bag (every track plays once before any repeat)
 * that also avoids the same artist back-to-back where the catalogue allows.
 *
 * The bag is the playback order itself: toggling shuffle on builds a full
 * permutation with the current track first, and when repeat-all wraps past
 * the end of a shuffled order a fresh bag is dealt (createShuffleBag) that
 * avoids opening with the track/artist that just finished where possible.
 */

export interface ShuffleTrack {
  artist: string;
}

function clampRng(rng: () => number): number {
  const raw = rng();
  return Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
}

function shuffledIndices(indices: number[], rng: () => number): number[] {
  const pool = [...indices];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(clampRng(rng) * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

/**
 * Order the given candidate indices so no two neighbours share an artist
 * where possible. At each step pick from the eligible artist (≠ previous)
 * with the most tracks remaining — the classic rearrangement greedy, which
 * guarantees a clash-free order whenever one exists. Ties break randomly
 * and tracks within an artist are pre-shuffled, so bags still vary.
 * A clash is accepted only when every remaining track shares the previous
 * artist (one artist dominates the catalogue).
 */
function arrangeAvoidingArtistClashes(
  tracks: readonly ShuffleTrack[],
  candidates: number[],
  previousArtist: string | null,
  rng: () => number,
): number[] {
  const byArtist = new Map<string, number[]>();
  for (const index of shuffledIndices(candidates, rng)) {
    const artist = tracks[index]?.artist ?? '';
    const bucket = byArtist.get(artist);
    if (bucket) bucket.push(index);
    else byArtist.set(artist, [index]);
  }
  const result: number[] = [];
  let prevArtist = previousArtist;
  let remaining = candidates.length;
  while (remaining > 0) {
    let bestCount = -1;
    let bestArtists: string[] = [];
    for (const [artist, bucket] of byArtist) {
      if (bucket.length === 0 || artist === prevArtist) continue;
      if (bucket.length > bestCount) {
        bestCount = bucket.length;
        bestArtists = [artist];
      } else if (bucket.length === bestCount) {
        bestArtists.push(artist);
      }
    }
    // Only the previous artist remains: clash is unavoidable.
    const artist =
      bestArtists.length > 0
        ? bestArtists[Math.floor(clampRng(rng) * bestArtists.length)]
        : (prevArtist ?? '');
    const bucket = byArtist.get(artist);
    if (!bucket || bucket.length === 0) break;
    result.push(bucket.pop() as number);
    prevArtist = artist;
    remaining -= 1;
  }
  return result;
}

/** Full shuffle-bag order with the current track first. */
export function createSmartShuffledOrder(
  tracks: readonly ShuffleTrack[],
  currentTrackIndex: number,
  rng: () => number = Math.random,
): number[] {
  const total = tracks.length;
  if (total <= 0) return [];
  const current = ((currentTrackIndex % total) + total) % total;
  const rest = tracks.map((_, i) => i).filter((i) => i !== current);
  return [
    current,
    ...arrangeAvoidingArtistClashes(
      tracks,
      rest,
      tracks[current]?.artist ?? null,
      rng,
    ),
  ];
}

/**
 * A fresh bag for repeat-all wrap-around. Avoids opening with
 * `avoidFirstIndex` (the track that just finished) and, where possible,
 * with `avoidFirstArtist`, so the seam between bags has no repeat/clash.
 */
export function createShuffleBag(
  tracks: readonly ShuffleTrack[],
  options: {
    avoidFirstIndex?: number;
    avoidFirstArtist?: string | null;
    rng?: () => number;
  } = {},
): number[] {
  const total = tracks.length;
  if (total <= 0) return [];
  const rng = options.rng ?? Math.random;
  const all = tracks.map((_, i) => i);
  const order = arrangeAvoidingArtistClashes(
    tracks,
    all,
    options.avoidFirstArtist ?? null,
    rng,
  );
  if (
    total > 1 &&
    options.avoidFirstIndex !== undefined &&
    order[0] === options.avoidFirstIndex
  ) {
    // Swap the opener with the first later track that keeps both seams clean.
    const swapAt = order.findIndex(
      (index, pos) =>
        pos > 0 &&
        tracks[index]?.artist !== (options.avoidFirstArtist ?? null) &&
        tracks[order[pos - 1]]?.artist !== tracks[order[0]]?.artist &&
        (pos + 1 >= order.length ||
          tracks[order[pos + 1]]?.artist !== tracks[order[0]]?.artist),
    );
    const target = swapAt > 0 ? swapAt : 1;
    [order[0], order[target]] = [order[target], order[0]];
  }
  return order;
}
