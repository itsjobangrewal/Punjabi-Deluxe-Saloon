/**
 * Playlist data validation. Run with `npm run validate`.
 * Fails (exit 1) on structural problems; warns on soft issues.
 */
import process from 'node:process';
import { PUNJABI_RETRO_TRACKS } from '../src/data/playlist';
import { TRACK_COUNT } from '../src/data/meta';

const errors: string[] = [];
const warnings: string[] = [];
const seenIds = new Set<string>();
const seenYoutube = new Map<string, string>();

function isUrl(value: unknown): boolean {
  if (typeof value !== 'string' || !value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

if (PUNJABI_RETRO_TRACKS.length !== TRACK_COUNT) {
  errors.push(
    `TRACK_COUNT in src/data/meta.ts is ${TRACK_COUNT} but playlist has ${PUNJABI_RETRO_TRACKS.length} tracks — update meta.ts`,
  );
}

PUNJABI_RETRO_TRACKS.forEach((track, index) => {
  const label = `#${index + 1} ${track.title || '(untitled)'} (${track.id || 'no id'})`;
  if (!track.id) errors.push(`${label}: missing id`);
  else if (seenIds.has(track.id)) errors.push(`${label}: duplicate id`);
  else seenIds.add(track.id);

  if (!track.title?.trim()) errors.push(`${label}: missing title`);
  if (!track.artist?.trim()) errors.push(`${label}: missing artist`);
  if (!track.youtubeId?.trim()) errors.push(`${label}: missing youtubeId`);
  else if (!/^[A-Za-z0-9_-]{6,}$/.test(track.youtubeId))
    warnings.push(`${label}: youtubeId looks malformed: ${track.youtubeId}`);
  else if (seenYoutube.has(track.youtubeId))
    warnings.push(
      `${label}: youtubeId also used by ${seenYoutube.get(track.youtubeId)}`,
    );
  else seenYoutube.set(track.youtubeId, label);

  if (track.fallbackYoutubeId && !/^[A-Za-z0-9_-]{6,}$/.test(track.fallbackYoutubeId))
    warnings.push(`${label}: fallbackYoutubeId looks malformed`);
  if (!track.cover) warnings.push(`${label}: missing cover (UI gradient fallback will show)`);
  else if (!isUrl(track.cover)) errors.push(`${label}: cover is not a valid URL`);
  if (!isUrl(track.spotifyUrl)) errors.push(`${label}: spotifyUrl is not a valid URL`);
  else if (track.spotifyUrl.includes('spotify:local'))
    warnings.push(`${label}: spotifyUrl is a local-file placeholder, not a real track page`);
  if (track.previewUrl && !isUrl(track.previewUrl))
    errors.push(`${label}: previewUrl is not a valid URL`);
  if (!Number.isFinite(track.durationSec) || track.durationSec < 30 || track.durationSec > 1200)
    errors.push(`${label}: durationSec out of sane range: ${track.durationSec}`);
  if (track.year !== undefined && (track.year < 1950 || track.year > 2100))
    errors.push(`${label}: year out of sane range: ${track.year}`);
});

const withPreview = PUNJABI_RETRO_TRACKS.filter((t) => t.previewUrl).length;
console.log(
  `Playlist: ${PUNJABI_RETRO_TRACKS.length} tracks, ${withPreview} with Spotify preview fallback`,
);
for (const warning of warnings) console.warn(`WARN  ${warning}`);
for (const error of errors) console.error(`ERROR ${error}`);
if (errors.length > 0) {
  console.error(`\nValidation failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log('Playlist validation passed.');
