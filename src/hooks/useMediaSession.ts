import { useEffect } from 'react';

interface MediaSessionOptions {
  title: string;
  artist: string;
  album: string;
  cover?: string;
  playing: boolean;
  onPlay: () => void;
  onPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
}

/** Keeps the OS media session (lock screen / headset controls) in sync. */
export function useMediaSession({
  title,
  artist,
  album,
  cover,
  playing,
  onPlay,
  onPause,
  onPrevious,
  onNext,
}: MediaSessionOptions) {
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const { mediaSession } = navigator;
    if (typeof MediaMetadata !== 'undefined') {
      mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album,
        artwork: cover ? [{ src: cover, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    }
    mediaSession.playbackState = playing ? 'playing' : 'paused';
  }, [title, artist, album, cover, playing]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const { mediaSession } = navigator;
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', onPlay],
      ['pause', onPause],
      ['previoustrack', onPrevious],
      ['nexttrack', onNext],
    ];
    for (const [action, handler] of handlers) {
      try {
        mediaSession.setActionHandler(action, handler);
      } catch {
        // ignore unsupported media session actions
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          mediaSession.setActionHandler(action, null);
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [onPlay, onPause, onPrevious, onNext]);
}
