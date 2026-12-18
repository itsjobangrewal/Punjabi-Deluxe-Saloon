/**
 * Lightweight playlist metadata. Kept separate from playlist.ts (the full
 * ~100 KB track list) so components that only need the Spotify link or the
 * track count do not bundle every track. TRACK_COUNT is verified against
 * the real data by `npm run validate`.
 */
export interface Track {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  youtubeId: string;
  fallbackYoutubeId?: string;
  previewUrl?: string;
  cover: string;
  spotifyUrl: string;
  /** Optional release year. Not populated yet — see README "Future data work". */
  year?: number;
  /** Optional era label (e.g. "2000s"). Not populated yet. */
  era?: string;
}

export const SPOTIFY_PLAYLIST_URL =
  'https://open.spotify.com/playlist/0cwOJQUpimwUcnTtzrFLiE?si=PMb_tO5gQBSGjPM6d-Qn_w';

export const PLAYLIST_TITLE = 'Punjabi Retro';

export const TRACK_COUNT = 250;

export const SONG_REQUEST_URL =
  'https://github.com/itsjobangrewal/Punjabi-Deluxe-Saloon/issues/new?template=song-request.yml';
