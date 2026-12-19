/**
 * UI strings in English and Punjabi (Gurmukhi). Track titles and artist
 * names are never translated. `{name}` placeholders are filled by
 * formatString. Language choice persists in localStorage (useLanguage).
 */

export type Lang = 'en' | 'pa';

export const LANGUAGE_STORAGE_KEY = 'deluxe-saloon:language';

const en = {
  loading: 'Loading the saloon playlist…',
  library: 'Library',
  songsCount: '{shown} of {total} songs',
  shuffled: 'Shuffled',
  searchPlaceholder: 'Search title or artist…',
  searchLabel: 'Search tracks by title or artist',
  collections: 'Track collections',
  all: 'All',
  favourites: 'Favourites',
  recentlyPlayed: 'Recently played',
  playAgain: 'Play {title} by {artist} again',
  noTracks: 'No tracks match — try another search.',
  upNext: 'Up next',
  queueEmpty: 'Queue is empty — use Play Next or Add to Queue on a song.',
  playNext: 'Play Next',
  addToQueue: 'Add to Queue',
  playNextLabel: 'Play {title} next',
  addToQueueLabel: 'Add {title} to queue',
  removeFromQueue: 'Remove {title} from queue',
  moveUp: 'Move {title} up in queue',
  moveDown: 'Move {title} down in queue',
  thenUpNext: 'Then',
  sleepTimer: 'Sleep timer',
  sleepOff: 'Off',
  sleepMinutes: '{minutes} min',
  sleepEndOfTrack: 'End of track',
  sleepRemaining: 'Sleep in {time}',
  sleepAtTrackEnd: 'Stops at end of track',
  sleepCancelled: 'Sleep timer cancelled',
  sleepFired: 'Sleep timer — playback paused',
  cancel: 'Cancel',
  songOfDay: 'Song of the day',
  share: 'Share',
  shareTrack: 'Share this track',
  shareFavourites: 'Share favourites',
  sharedFavourites: 'Shared favourites',
  sharedFavouritesCount: '{count} songs shared with you',
  saveToFavourites: 'Save to my favourites',
  savedToFavourites: 'Saved to your favourites',
  dismiss: 'Dismiss',
  pictureInPicture: 'Picture in picture',
  pipUnavailable:
    'Picture in picture is not available for this player on this device.',
  eraFilter: 'Filter by era',
  eraUnknown: 'Unknown',
  play: 'Play',
  pause: 'Pause',
  playTrack: 'Play {title} by {artist}',
  nextTrack: 'Next track',
  previousTrack: 'Previous track',
  enableShuffle: 'Enable shuffle',
  disableShuffle: 'Disable shuffle',
  repeatLabel: 'Repeat: {mode}. Activate to change repeat mode',
  mute: 'Mute',
  unmute: 'Unmute',
  volume: 'Volume',
  seek: 'Seek',
  toggleLibrary: 'Toggle track library',
  addFavourite: 'Add to favourites',
  removeFavourite: 'Remove from favourites',
  addFavouriteLabel: 'Add {title} to favourites',
  removeFavouriteLabel: 'Remove {title} from favourites',
  linkCopied: 'Link copied',
  copyUrlToShare: 'Copy the URL to share',
  requestSong: 'Request a song',
  requestSongLabel: 'Request a song on GitHub',
  openSpotify: 'Open on Spotify',
  language: 'Language',
} as const;

export type StringKey = keyof typeof en;

const pa: Record<StringKey, string> = {
  loading: 'ਪਲੇਲਿਸਟ ਲੋਡ ਹੋ ਰਹੀ ਹੈ…',
  library: 'ਲਾਇਬ੍ਰੇਰੀ',
  songsCount: '{total} ਵਿੱਚੋਂ {shown} ਗੀਤ',
  shuffled: 'ਸ਼ਫਲ',
  searchPlaceholder: 'ਗੀਤ ਜਾਂ ਕਲਾਕਾਰ ਖੋਜੋ…',
  searchLabel: 'ਗੀਤ ਜਾਂ ਕਲਾਕਾਰ ਨਾਲ ਖੋਜੋ',
  collections: 'ਗੀਤ ਸੰਗ੍ਰਹਿ',
  all: 'ਸਾਰੇ',
  favourites: 'ਪਸੰਦੀਦਾ',
  recentlyPlayed: 'ਹਾਲ ਹੀ ਵਿੱਚ ਚੱਲੇ',
  playAgain: '{title} ({artist}) ਫਿਰ ਚਲਾਓ',
  noTracks: 'ਕੋਈ ਗੀਤ ਨਹੀਂ ਮਿਲਿਆ — ਹੋਰ ਖੋਜ ਕਰੋ।',
  upNext: 'ਅੱਗੇ ਆਉਣ ਵਾਲੇ',
  queueEmpty: 'ਕਤਾਰ ਖਾਲੀ ਹੈ — ਕਿਸੇ ਗੀਤ ’ਤੇ “ਅਗਲਾ ਚਲਾਓ” ਜਾਂ “ਕਤਾਰ ਵਿੱਚ ਪਾਓ” ਵਰਤੋ।',
  playNext: 'ਅਗਲਾ ਚਲਾਓ',
  addToQueue: 'ਕਤਾਰ ਵਿੱਚ ਪਾਓ',
  playNextLabel: '{title} ਅਗਲਾ ਚਲਾਓ',
  addToQueueLabel: '{title} ਕਤਾਰ ਵਿੱਚ ਪਾਓ',
  removeFromQueue: '{title} ਕਤਾਰ ਵਿੱਚੋਂ ਹਟਾਓ',
  moveUp: '{title} ਕਤਾਰ ਵਿੱਚ ਉੱਪਰ ਕਰੋ',
  moveDown: '{title} ਕਤਾਰ ਵਿੱਚ ਹੇਠਾਂ ਕਰੋ',
  thenUpNext: 'ਫਿਰ',
  sleepTimer: 'ਸਲੀਪ ਟਾਈਮਰ',
  sleepOff: 'ਬੰਦ',
  sleepMinutes: '{minutes} ਮਿੰਟ',
  sleepEndOfTrack: 'ਗੀਤ ਦੇ ਅੰਤ ’ਤੇ',
  sleepRemaining: '{time} ਵਿੱਚ ਬੰਦ ਹੋਵੇਗਾ',
  sleepAtTrackEnd: 'ਗੀਤ ਦੇ ਅੰਤ ’ਤੇ ਬੰਦ ਹੋਵੇਗਾ',
  sleepCancelled: 'ਸਲੀਪ ਟਾਈਮਰ ਰੱਦ ਹੋ ਗਿਆ',
  sleepFired: 'ਸਲੀਪ ਟਾਈਮਰ — ਚੱਲਣਾ ਰੁਕ ਗਿਆ',
  cancel: 'ਰੱਦ ਕਰੋ',
  songOfDay: 'ਅੱਜ ਦਾ ਗੀਤ',
  share: 'ਸਾਂਝਾ ਕਰੋ',
  shareTrack: 'ਇਹ ਗੀਤ ਸਾਂਝਾ ਕਰੋ',
  shareFavourites: 'ਪਸੰਦੀਦਾ ਸਾਂਝੇ ਕਰੋ',
  sharedFavourites: 'ਸਾਂਝੇ ਕੀਤੇ ਪਸੰਦੀਦਾ',
  sharedFavouritesCount: 'ਤੁਹਾਡੇ ਨਾਲ {count} ਗੀਤ ਸਾਂਝੇ ਕੀਤੇ ਗਏ',
  saveToFavourites: 'ਮੇਰੇ ਪਸੰਦੀਦਾ ਵਿੱਚ ਸੰਭਾਲੋ',
  savedToFavourites: 'ਤੁਹਾਡੇ ਪਸੰਦੀਦਾ ਵਿੱਚ ਸੰਭਾਲ ਲਿਆ',
  dismiss: 'ਬੰਦ ਕਰੋ',
  pictureInPicture: 'ਪਿਕਚਰ ਇਨ ਪਿਕਚਰ',
  pipUnavailable: 'ਇਸ ਡਿਵਾਈਸ ’ਤੇ ਇਸ ਪਲੇਅਰ ਲਈ ਪਿਕਚਰ ਇਨ ਪਿਕਚਰ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।',
  eraFilter: 'ਦੌਰ ਅਨੁਸਾਰ ਛਾਂਟੋ',
  eraUnknown: 'ਅਣਜਾਣ',
  play: 'ਚਲਾਓ',
  pause: 'ਰੋਕੋ',
  playTrack: '{title} ({artist}) ਚਲਾਓ',
  nextTrack: 'ਅਗਲਾ ਗੀਤ',
  previousTrack: 'ਪਿਛਲਾ ਗੀਤ',
  enableShuffle: 'ਸ਼ਫਲ ਚਾਲੂ ਕਰੋ',
  disableShuffle: 'ਸ਼ਫਲ ਬੰਦ ਕਰੋ',
  repeatLabel: 'ਦੁਹਰਾਓ: {mode}। ਬਦਲਣ ਲਈ ਦਬਾਓ',
  mute: 'ਬੇਆਵਾਜ਼ ਕਰੋ',
  unmute: 'ਆਵਾਜ਼ ਚਾਲੂ ਕਰੋ',
  volume: 'ਆਵਾਜ਼',
  seek: 'ਅੱਗੇ-ਪਿੱਛੇ ਕਰੋ',
  toggleLibrary: 'ਗੀਤ ਲਾਇਬ੍ਰੇਰੀ ਖੋਲ੍ਹੋ/ਬੰਦ ਕਰੋ',
  addFavourite: 'ਪਸੰਦੀਦਾ ਵਿੱਚ ਪਾਓ',
  removeFavourite: 'ਪਸੰਦੀਦਾ ਵਿੱਚੋਂ ਹਟਾਓ',
  addFavouriteLabel: '{title} ਪਸੰਦੀਦਾ ਵਿੱਚ ਪਾਓ',
  removeFavouriteLabel: '{title} ਪਸੰਦੀਦਾ ਵਿੱਚੋਂ ਹਟਾਓ',
  linkCopied: 'ਲਿੰਕ ਕਾਪੀ ਹੋ ਗਿਆ',
  copyUrlToShare: 'ਸਾਂਝਾ ਕਰਨ ਲਈ URL ਕਾਪੀ ਕਰੋ',
  requestSong: 'ਗੀਤ ਦੀ ਮੰਗ ਕਰੋ',
  requestSongLabel: 'GitHub ’ਤੇ ਗੀਤ ਦੀ ਮੰਗ ਕਰੋ',
  openSpotify: 'Spotify ’ਤੇ ਖੋਲ੍ਹੋ',
  language: 'ਭਾਸ਼ਾ',
};

export const STRINGS: Record<Lang, Record<StringKey, string>> = { en, pa };

export function t(lang: Lang, key: StringKey): string {
  return STRINGS[lang][key] ?? STRINGS.en[key];
}

export function formatString(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

export function parseStoredLang(raw: string | null): Lang {
  return raw === 'pa' ? 'pa' : 'en';
}
