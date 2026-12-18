import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { PUNJABI_RETRO_TRACKS } from '../data/playlist';
import { clampProgress, formatTime, wrapTrackIndex } from '../utils/player';
import {
  createSequentialOrder,
  getUpcomingQueueItems,
  toggleShuffleOrder,
  type PlaybackOrderState,
} from '../utils/queue';
import {
  loadYouTubeIframeApi,
  resolvePlaybackError,
  type YTPlayerInstance,
} from '../utils/youtube';

const prevIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
  </svg>
);

const nextIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M16 6h2v12h-2zm-2 6L5.5 6v12z" />
  </svg>
);

const playIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M8 5v14l11-7z" />
  </svg>
);

const pauseIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 5h4v14H7zm6 0h4v14h-4z" />
  </svg>
);

const shuffleIcon = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M16 3h5v5" />
    <path d="M4 20L21 3" />
    <path d="M21 16v5h-5" />
    <path d="M15 15l6 6" />
    <path d="M4 4l5 5" />
  </svg>
);

const queueIcon = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 6h14" />
    <path d="M3 12h14" />
    <path d="M3 18h10" />
    <path d="M19 15v6" />
    <path d="M16 18h6" />
  </svg>
);

const musicNoteFallbackIcon = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="white" className="opacity-90" aria-hidden="true">
    <path d="M12 3v10.55A4 4 0 1014 17V7h4V3z" />
  </svg>
);

const volumeIcon = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
  </svg>
);

const mutedIcon = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <line x1="22" y1="9" x2="16" y2="15" />
    <line x1="16" y1="9" x2="22" y2="15" />
  </svg>
);

const DEFAULT_TITLE = 'Deluxe Saloon — Punjabi Retro';
const VOLUME_STORAGE_KEY = 'deluxe-saloon:volume';
const MUTED_STORAGE_KEY = 'deluxe-saloon:muted';

function readStoredVolume(): number {
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) return 80;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.min(100, Math.max(0, Math.round(parsed))) : 80;
  } catch {
    return 80;
  }
}

function readStoredMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function MusicPlayer() {
  const tracks = PUNJABI_RETRO_TRACKS;
  const [orderState, setOrderState] = useState<PlaybackOrderState>(() => ({
    order: createSequentialOrder(tracks.length),
    orderPos: 0,
    shuffled: false,
  }));
  const [queueOpen, setQueueOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(tracks[0]?.durationSec ?? 0);
  const [imageFailed, setImageFailed] = useState(false);
  const [usingFallbackAudio, setUsingFallbackAudio] = useState(false);
  const [volume, setVolume] = useState<number>(readStoredVolume);
  const [muted, setMuted] = useState<boolean>(readStoredMuted);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const orderStateRef = useRef(orderState);
  const playingRef = useRef(false);
  const pendingPlayRef = useRef(false);
  const triedFallbackRef = useRef(false);
  const usingFallbackAudioRef = useRef(false);

  orderStateRef.current = orderState;
  playingRef.current = playing;
  usingFallbackAudioRef.current = usingFallbackAudio;

  const currentTrackIndex = orderState.order[orderState.orderPos] ?? 0;
  const track = tracks[currentTrackIndex];

  const upcomingQueue = useMemo(
    () => getUpcomingQueueItems(orderState.order, orderState.orderPos, 3),
    [orderState.order, orderState.orderPos],
  );

  useEffect(() => {
    setImageFailed(false);
  }, [track.id]);

  const stopFallbackAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    usingFallbackAudioRef.current = false;
    setUsingFallbackAudio(false);
  }, []);

  const startFallbackAudio = useCallback((previewUrl: string, shouldPlay: boolean) => {
    const audio = audioRef.current;
    if (!audio || !previewUrl) return;

    try {
      playerRef.current?.pauseVideo?.();
    } catch {
      // ignore if YouTube player is in error state
    }

    usingFallbackAudioRef.current = true;
    setUsingFallbackAudio(true);
    audio.src = previewUrl;
    audio.currentTime = 0;
    audio.load();

    if (shouldPlay) {
      const p = audio.play();
      if (p) {
        p.then(() => {
          pendingPlayRef.current = false;
          setPlaying(true);
        }).catch(() => {
          setPlaying(false);
        });
      }
    }
  }, []);

  const loadOrderPosition = useCallback(
    (nextOrderPos: number, autoPlay: boolean) => {
      const activeOrder = orderStateRef.current.order;
      const wrappedPos = wrapTrackIndex(nextOrderPos, activeOrder.length);
      const nextTrack = tracks[activeOrder[wrappedPos]];
      if (!nextTrack) return;

      stopFallbackAudio();
      triedFallbackRef.current = false;
      setOrderState((prev) => ({ ...prev, orderPos: wrappedPos }));
      setCurrentTime(0);
      setDuration(nextTrack.durationSec);

      const player = playerRef.current;
      if (player) {
        if (autoPlay) {
          pendingPlayRef.current = true;
          player.loadVideoById(nextTrack.youtubeId);
        } else {
          pendingPlayRef.current = false;
          player.cueVideoById(nextTrack.youtubeId);
        }
      } else if (autoPlay) {
        pendingPlayRef.current = true;
      }
    },
    [stopFallbackAudio, tracks],
  );

  const loadOrderPosRef = useRef(loadOrderPosition);
  loadOrderPosRef.current = loadOrderPosition;

  const handleToggleShuffle = useCallback(() => {
    setOrderState((prev) => toggleShuffleOrder(prev, tracks.length));
  }, [tracks.length]);

  useEffect(() => {
    let cancelled = false;

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !containerRef.current || playerRef.current) return;

        const initialOrder = orderStateRef.current;
        const initialTrack = tracks[initialOrder.order[initialOrder.orderPos] ?? 0];
        playerRef.current = new YT.Player(containerRef.current, {
          videoId: initialTrack.youtubeId,
          width: 200,
          height: 200,
          playerVars: {
            controls: 0,
            disablekb: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              setReady(true);
              const d = playerRef.current?.getDuration?.();
              if (d && Number.isFinite(d) && d > 0) {
                setDuration(d);
              }
              if (pendingPlayRef.current) {
                const st = orderStateRef.current;
                const active = tracks[st.order[st.orderPos] ?? 0];
                playerRef.current?.loadVideoById(active.youtubeId);
              }
            },
            onStateChange: (event) => {
              if (cancelled || usingFallbackAudioRef.current) return;
              const states = window.YT?.PlayerState;
              if (!states) return;

              if (event.data === states.PLAYING) {
                pendingPlayRef.current = false;
                setPlaying(true);
                const d = playerRef.current?.getDuration?.();
                if (d && Number.isFinite(d) && d > 0) {
                  setDuration(d);
                }
              } else if (event.data === states.PAUSED) {
                setPlaying(false);
              } else if (event.data === states.ENDED) {
                setPlaying(false);
                loadOrderPosRef.current(orderStateRef.current.orderPos + 1, true);
              }
            },
            onError: () => {
              if (cancelled) return;
              const st = orderStateRef.current;
              const active = tracks[st.order[st.orderPos] ?? 0];
              const wantsPlayback = playingRef.current || pendingPlayRef.current;
              const resolution = resolvePlaybackError(
                active.fallbackYoutubeId,
                triedFallbackRef.current,
                Boolean(active.previewUrl),
              );

              if (resolution.action === 'try-fallback' && resolution.videoId) {
                triedFallbackRef.current = true;
                if (wantsPlayback) {
                  playerRef.current?.loadVideoById(resolution.videoId);
                } else {
                  playerRef.current?.cueVideoById(resolution.videoId);
                }
                return;
              }

              if (resolution.action === 'fallback-audio' && active.previewUrl) {
                if (wantsPlayback) {
                  startFallbackAudio(active.previewUrl, true);
                }
                return;
              }

              setPlaying(false);
              pendingPlayRef.current = false;
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setReady(true);
        }
      });

    return () => {
      cancelled = true;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore cleanup error
        }
        playerRef.current = null;
      }
    };
  }, [startFallbackAudio, tracks]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (usingFallbackAudioRef.current) return;
      const player = playerRef.current;
      if (!player || typeof player.getCurrentTime !== 'function') return;
      const cur = player.getCurrentTime();
      const dur = player.getDuration();
      if (Number.isFinite(cur) && cur >= 0) {
        setCurrentTime(cur);
      }
      if (Number.isFinite(dur) && dur > 0) {
        setDuration(dur);
      }
    }, 400);

    return () => window.clearInterval(interval);
  }, []);

  const togglePlay = useCallback(() => {
    if (usingFallbackAudioRef.current) {
      const audio = audioRef.current;
      if (!audio) return;
      if (audio.paused) {
        audio
          .play()
          .then(() => setPlaying(true))
          .catch(() => setPlaying(false));
      } else {
        audio.pause();
        setPlaying(false);
      }
      return;
    }

    const player = playerRef.current;
    if (!player || !ready) {
      pendingPlayRef.current = !pendingPlayRef.current;
      return;
    }

    if (playingRef.current) {
      pendingPlayRef.current = false;
      player.pauseVideo();
      setPlaying(false);
    } else {
      pendingPlayRef.current = true;
      player.playVideo();
    }
  }, [ready]);

  const seekToFraction = useCallback(
    (fraction: number) => {
      const clamped = clampProgress(fraction);

      if (usingFallbackAudioRef.current) {
        const audio = audioRef.current;
        const effectiveDuration =
          audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
        if (effectiveDuration <= 0) return;
        const target = effectiveDuration * clamped;
        if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = target;
        }
        setCurrentTime(target);
        return;
      }

      const player = playerRef.current;
      const playerDuration =
        player && typeof player.getDuration === 'function' ? player.getDuration() : 0;
      const effectiveDuration =
        Number.isFinite(playerDuration) && playerDuration > 0 ? playerDuration : duration;
      if (effectiveDuration <= 0) return;

      const targetSeconds = effectiveDuration * clamped;
      if (player && typeof player.seekTo === 'function') {
        player.seekTo(targetSeconds, true);
      }
      setCurrentTime(targetSeconds);
    },
    [duration],
  );

  const handleBarClick = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    seekToFraction((event.clientX - rect.left) / rect.width);
  };

  const handleBarKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = duration > 0 ? 10 / duration : 0.05;
    const currentFraction = duration > 0 ? currentTime / duration : 0;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      seekToFraction(currentFraction + step);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      seekToFraction(currentFraction - step);
    } else if (event.key === 'Home') {
      event.preventDefault();
      seekToFraction(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      seekToFraction(1);
    }
  };

  useEffect(() => {
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && queueOpen) {
        setQueueOpen(false);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'n') {
        loadOrderPosition(orderStateRef.current.orderPos + 1, true);
        return;
      }
      if (key === 'p') {
        loadOrderPosition(orderStateRef.current.orderPos - 1, true);
        return;
      }
      if (key === 'm') {
        setMuted((prev) => !prev);
        return;
      }
      if (key === 's') {
        handleToggleShuffle();
        return;
      }
      if (event.code !== 'Space') return;
      if (tag === 'button' || tag === 'a' || target?.getAttribute('role') === 'slider') {
        return;
      }
      event.preventDefault();
      togglePlay();
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [queueOpen, togglePlay, loadOrderPosition, handleToggleShuffle]);

  useEffect(() => {
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
      window.localStorage.setItem(MUTED_STORAGE_KEY, String(muted));
    } catch {
      // ignore storage errors
    }

    const player = playerRef.current;
    if (player && ready) {
      try {
        player.setVolume?.(volume);
        if (muted || volume === 0) {
          player.mute?.();
        } else {
          player.unMute?.();
        }
      } catch {
        // ignore YouTube volume errors
      }
    }

    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume / 100;
      audio.muted = muted || volume === 0;
    }
  }, [volume, muted, ready]);

  useEffect(() => {
    document.title = playing ? `▶ ${track.title} — Deluxe Saloon` : DEFAULT_TITLE;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [playing, track.title]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }

    const { mediaSession } = navigator;
    if (typeof MediaMetadata !== 'undefined') {
      mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: DEFAULT_TITLE,
        artwork: track.cover
          ? [{ src: track.cover, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
    }
    mediaSession.playbackState = playing ? 'playing' : 'paused';
  }, [track.title, track.artist, track.cover, playing]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }

    const { mediaSession } = navigator;
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      [
        'play',
        () => {
          if (!playingRef.current) togglePlay();
        },
      ],
      [
        'pause',
        () => {
          if (playingRef.current) togglePlay();
        },
      ],
      ['previoustrack', () => loadOrderPosition(orderStateRef.current.orderPos - 1, true)],
      ['nexttrack', () => loadOrderPosition(orderStateRef.current.orderPos + 1, true)],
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
  }, [togglePlay, loadOrderPosition]);

  const handleToggleMute = () => {
    if (muted) {
      setMuted(false);
      if (volume === 0) setVolume(80);
    } else {
      setMuted(true);
    }
  };

  const progress = duration > 0 ? clampProgress(currentTime / duration) : 0;

  return (
    <div
      className="relative w-full max-w-[38rem]"
      data-testid="music-player"
      data-playing={playing ? 'true' : 'false'}
      data-ready={ready ? 'true' : 'false'}
      data-shuffled={orderState.shuffled ? 'true' : 'false'}
      data-total-tracks={tracks.length}
      data-engine={usingFallbackAudio ? 'audio-fallback' : 'youtube'}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] -top-[9999px] -z-10 h-[200px] w-[200px] overflow-hidden opacity-0"
      >
        <div ref={containerRef} />
      </div>

      <audio
        ref={audioRef}
        preload="none"
        onLoadedMetadata={(event) => {
          if (!usingFallbackAudioRef.current) return;
          const d = event.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(event) => {
          if (!usingFallbackAudioRef.current) return;
          setCurrentTime(event.currentTarget.currentTime || 0);
        }}
        onPlay={() => {
          if (usingFallbackAudioRef.current) setPlaying(true);
        }}
        onPause={() => {
          if (usingFallbackAudioRef.current) setPlaying(false);
        }}
        onEnded={() => {
          if (usingFallbackAudioRef.current) {
            loadOrderPosition(orderStateRef.current.orderPos + 1, true);
          }
        }}
      />

      {queueOpen && (
        <div
          id="up-next-queue"
          role="region"
          aria-label="Up next queue"
          data-testid="queue-panel"
          className="absolute bottom-full left-0 right-0 z-20 mb-3 rounded-3xl bg-black/55 backdrop-blur-2xl backdrop-saturate-150 border border-white/20 p-4 shadow-[0_12px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.2)]"
        >
          <div className="mb-2.5 flex items-center justify-between px-1.5">
            <span className="text-xs font-semibold text-white/85">Up next</span>
            <span className="text-xs tabular-nums text-white/55">
              {orderState.shuffled ? 'Shuffled · ' : ''}
              {tracks.length} songs
            </span>
          </div>

          <div className="flex flex-col gap-1" data-testid="queue-items">
            {upcomingQueue.map((item, idx) => {
              const queuedTrack = tracks[item.trackIndex];
              if (!queuedTrack) return null;
              return (
                <button
                  key={`${queuedTrack.id}-${item.orderPos}`}
                  type="button"
                  onClick={() => loadOrderPosition(item.orderPos, true)}
                  aria-label={`Play ${queuedTrack.title} by ${queuedTrack.artist}`}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-2 py-2 text-left transition hover:bg-white/10 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span className="w-4 shrink-0 text-center text-xs tabular-nums text-white/45">
                    {idx + 1}
                  </span>
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-rose-500 via-red-600 to-amber-500 ring-1 ring-white/15">
                    {queuedTrack.cover ? (
                      <img
                        src={queuedTrack.cover}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-white">{queuedTrack.title}</p>
                    <p className="truncate text-[12px] text-white/65">{queuedTrack.artist}</p>
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-white/50">
                    {formatTime(queuedTrack.durationSec)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="group relative flex items-center gap-3 sm:gap-4 rounded-full p-2.5 pr-3.5 sm:p-3 sm:pr-5 bg-white/10 backdrop-blur-2xl backdrop-saturate-150 border border-white/20 shadow-[0_8px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.25)]">
        <div className="relative h-14 w-14 sm:h-20 sm:w-20 shrink-0">
          <div
            className="motion-safe-spin h-full w-full animate-[spin_8s_linear_infinite] overflow-hidden rounded-full shadow-lg ring-1 ring-white/20"
            style={{ animationPlayState: playing ? 'running' : 'paused' }}
          >
            {track.cover && !imageFailed ? (
              <img
                src={track.cover}
                alt={`${track.title} artwork`}
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="grid h-full w-full place-items-center bg-gradient-to-br from-rose-500 via-red-600 to-amber-500"
              >
                {musicNoteFallbackIcon}
              </div>
            )}
          </div>
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-2.5 sm:h-3 sm:w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/70 ring-2 ring-white/40" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] sm:text-[15px] font-semibold text-white drop-shadow-sm" data-testid="track-title">
            {track.title}
          </p>
          <p className="truncate text-[12px] sm:text-[13px] text-white/70" data-testid="track-artist">
            {track.artist}
          </p>

          <div className="mt-1.5 sm:mt-2">
            <div
              onClick={handleBarClick}
              onKeyDown={handleBarKeyDown}
              tabIndex={0}
              className="group/bar relative h-2 w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white rounded-full"
              role="slider"
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
            >
              <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full bg-white/90" style={{ width: `${progress * 100}%` }} />
              </div>
              <div
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0 shadow transition-opacity group-hover/bar:opacity-100 group-focus-visible/bar:opacity-100"
                style={{ left: `${progress * 100}%` }}
              />
            </div>

            <div className="mt-1 sm:mt-1.5 text-left text-[11px] tabular-nums text-white/60" data-testid="track-time">
              {formatTime(currentTime)} / {formatTime(duration)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            aria-label={orderState.shuffled ? 'Disable shuffle' : 'Enable shuffle'}
            aria-pressed={orderState.shuffled}
            onClick={handleToggleShuffle}
            className={`grid h-8 w-8 sm:h-9 sm:w-9 cursor-pointer place-items-center rounded-full transition active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              orderState.shuffled
                ? 'bg-white/25 text-white ring-1 ring-white/35'
                : 'text-white/70 hover:bg-white/15 hover:text-white'
            }`}
          >
            {shuffleIcon}
          </button>

          <button
            type="button"
            aria-label="Previous track"
            onClick={() => loadOrderPosition(orderState.orderPos - 1, true)}
            className="grid h-8 w-8 sm:h-9 sm:w-9 cursor-pointer place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {prevIcon}
          </button>

          <button
            type="button"
            aria-label={playing ? 'Pause' : 'Play'}
            aria-pressed={playing}
            onClick={togglePlay}
            className="grid h-10 w-10 sm:h-11 sm:w-11 cursor-pointer place-items-center rounded-full bg-white text-black shadow-lg transition hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {playing ? pauseIcon : playIcon}
          </button>

          <button
            type="button"
            aria-label="Next track"
            onClick={() => loadOrderPosition(orderState.orderPos + 1, true)}
            className="grid h-8 w-8 sm:h-9 sm:w-9 cursor-pointer place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {nextIcon}
          </button>

          <button
            type="button"
            aria-label="Toggle upcoming queue"
            aria-expanded={queueOpen}
            aria-controls="up-next-queue"
            onClick={() => setQueueOpen((prev) => !prev)}
            className={`grid h-8 w-8 sm:h-9 sm:w-9 cursor-pointer place-items-center rounded-full transition active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              queueOpen
                ? 'bg-white/25 text-white ring-1 ring-white/35'
                : 'text-white/70 hover:bg-white/15 hover:text-white'
            }`}
          >
            {queueIcon}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
              aria-pressed={muted || volume === 0}
              onClick={handleToggleMute}
              className={`grid h-8 w-8 sm:h-9 sm:w-9 cursor-pointer place-items-center rounded-full transition active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                muted || volume === 0
                  ? 'bg-white/25 text-white ring-1 ring-white/35'
                  : 'text-white/70 hover:bg-white/15 hover:text-white'
              }`}
            >
              {muted || volume === 0 ? mutedIcon : volumeIcon}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : volume}
              aria-label="Volume"
              onChange={(event) => {
                const next = Number(event.target.value);
                setVolume(next);
                if (next > 0 && muted) {
                  setMuted(false);
                }
              }}
              className="hidden sm:block h-1 w-14 cursor-pointer accent-white opacity-75 transition hover:opacity-100"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
