/**
 * Share-link encoding.
 *
 * Favourites are encoded as versioned base36 playlist indices
 * ("1.3-k-2a"), which keeps URLs short for a 250-track catalogue
 * (~3 chars per favourite vs ~23 for raw Spotify ids). Trade-off: indices
 * assume the playlist order is stable; the version prefix leaves room to
 * switch schemes later, and decoding also accepts raw track ids so
 * hand-built links keep working.
 */

const FAVS_VERSION = '1';

export function encodeFavouriteIds(
  favouriteIds: readonly string[],
  allTrackIds: readonly string[],
): string {
  const indexById = new Map(allTrackIds.map((id, i) => [id, i]));
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const id of favouriteIds) {
    const index = indexById.get(id);
    if (index === undefined || seen.has(id)) continue;
    seen.add(id);
    parts.push(index.toString(36));
  }
  return parts.length > 0 ? `${FAVS_VERSION}.${parts.join('-')}` : '';
}

export function decodeFavouriteIds(
  param: string | null | undefined,
  allTrackIds: readonly string[],
): string[] {
  if (!param) return [];
  const known = new Set(allTrackIds);
  const result: string[] = [];
  const push = (id: string | undefined) => {
    if (id && known.has(id) && !result.includes(id)) result.push(id);
  };

  const trimmed = param.trim();
  if (trimmed.startsWith(`${FAVS_VERSION}.`)) {
    for (const token of trimmed.slice(FAVS_VERSION.length + 1).split('-')) {
      if (!/^[0-9a-z]+$/i.test(token)) continue;
      push(allTrackIds[parseInt(token, 36)]);
    }
    return result;
  }

  // Fallback: comma/space separated raw ids, or bare base36 indices.
  for (const token of trimmed.split(/[,\s]+/).filter(Boolean)) {
    if (known.has(token)) {
      push(token);
    } else if (/^[0-9a-z]+$/i.test(token)) {
      push(allTrackIds[parseInt(token, 36)]);
    }
  }
  return result;
}

function normalizeBase(baseUrl: string): string {
  if (!baseUrl) return '/';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

/**
 * Absolute URL of a track's static share page, e.g.
 * https://host/Punjabi-Deluxe-Saloon/track/<id>/
 * `baseUrl` is import.meta.env.BASE_URL; `origin` is window.location.origin.
 */
export function buildTrackPageUrl(
  trackId: string,
  baseUrl: string,
  origin: string,
): string {
  const base = normalizeBase(baseUrl);
  return `${origin.replace(/\/$/, '')}${base}track/${encodeURIComponent(trackId)}/`;
}

/** Absolute URL of the app with a shared-favourites collection attached. */
export function buildFavouritesShareUrl(
  favouriteIds: readonly string[],
  allTrackIds: readonly string[],
  baseUrl: string,
  origin: string,
): string {
  const encoded = encodeFavouriteIds(favouriteIds, allTrackIds);
  const root = `${origin.replace(/\/$/, '')}${normalizeBase(baseUrl)}`;
  return encoded ? `${root}?favs=${encodeURIComponent(encoded)}` : root;
}
