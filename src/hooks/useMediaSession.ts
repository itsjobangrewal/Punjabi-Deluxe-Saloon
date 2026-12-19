import { useEffect } from 'react';

interface MediaSessionOptions {
  title: string;
  artist: string;
  album: string;
  cover?: string;
  playing: boolean;
  positionSec?: number;
  durationSec?: number;
  onPlay: () => void;
  onPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeekTo?: (seconds: number) => void;
}

/**
 * Best-effort iOS background playback: declaring the audio session type as
 * 'playback' (Safari 16.4+) tells iOS this page is a media player, which
 * helps lock-screen controls appear and audio survive screen lock.
 * Honest limit: playback runs in a cross-origin YouTube iframe, so iOS may
 * still suspend it when the screen locks or the app is backgrounded —
 * this improves the odds, it cannot guarantee background play.
 */
export function configureAudioSession(): void {
  try {
    const session = (
      navigator as Navigator & { audioSession?: { type: string } }
    ).audioSession;
    if (session) session.type = 'playback';
  } catch {
    // unsupported browser: ignore
  }
}

/** Keeps the OS media session (lock screen / headset controls) in sync. */
export function useMediaSession({
  title,
  artist,
  album,
  cover,
  playing,
  positionSec,
  durationSec,
  onPlay,
  onPause,
  onPrevious,
  onNext,
  onSeekTo,
}: MediaSessionOptions) {
  useEffect(() => {
    configureAudioSession();
  }, []);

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
    if (typeof mediaSession.setPositionState !== 'function') return;
    if (
      durationSec === undefined ||
      !Number.isFinite(durationSec) ||
      durationSec <= 0
    ) {
      return;
    }
    try {
      mediaSession.setPositionState({
        duration: durationSec,
        playbackRate: 1,
        position: Math.min(Math.max(0, positionSec ?? 0), durationSec),
      });
    } catch {
      // ignore invalid position state
    }
  }, [positionSec, durationSec]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const { mediaSession } = navigator;
    // NOTE: deliberately do NOT register 'seekforward'/'seekbackward'.
    // On iOS, registering seek handlers replaces the next/previous track
    // buttons on the lock screen with ±10s skip buttons. 'seekto' alone
    // gives scrubbing without losing track navigation.
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', onPlay],
      ['pause', onPause],
      ['previoustrack', onPrevious],
      ['nexttrack', onNext],
    ];
    if (onSeekTo) {
      handlers.push([
        'seekto',
        (details) => {
          if (typeof details.seekTime === 'number') onSeekTo(details.seekTime);
        },
      ]);
    }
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
  }, [onPlay, onPause, onPrevious, onNext, onSeekTo]);
}
