import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import type { Track } from '../data/meta';
import { formatString, t, type Lang } from '../i18n';
import { trackEvent } from '../hooks/useAnalytics';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { RESUME_STORAGE_KEY, useLibraryPrefs } from '../hooks/useLibraryPrefs';
import { configureAudioSession, useMediaSession } from '../hooks/useMediaSession';
import { eraCounts, ERAS, filterByEra, type Era } from '../utils/eraFilter';
import {
  filterTracks,
  parseResumeState,
  parseTrackIdFromSearch,
  topArtists,
} from '../utils/library';
import { clampProgress, formatTime, wrapTrackIndex } from '../utils/player';
import {
  enqueueEnd,
  enqueueNext,
  insertAfterCurrent,
  moveQueueEntry,
  removeQueueEntry,
  resolveTrackEnd,
  shiftQueue,
  type QueueEntry,
} from '../utils/playQueue';
import {
  createSequentialOrder,
  getUpcomingQueueItems,
  type PlaybackOrderState,
} from '../utils/queue';
import {
  buildFavouritesShareUrl,
  buildTrackPageUrl,
  decodeFavouriteIds,
} from '../utils/shareLinks';
import {
  formatSleepCountdown,
  isSleepTimerExpired,
  shouldStopAtTrackEnd,
  sleepTimerRemainingMs,
  startSleepTimer,
  SLEEP_TIMER_MINUTES,
  type SleepTimerOption,
  type SleepTimerState,
} from '../utils/sleepTimer';
import { createShuffleBag, createSmartShuffledOrder } from '../utils/smartShuffle';
import { songOfDay } from '../utils/songOfDay';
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

const heartIcon = (filled: boolean) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  </svg>
);

const repeatIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m17 2 4 4-4 4" />
    <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
    <path d="m7 22-4-4 4-4" />
    <path d="M21 13v1a4 4 0 0 1-4 4H3" />
  </svg>
);

const shareIcon = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="m8.59 13.51 6.83 3.98" />
    <path d="m15.41 6.51-6.82 3.98" />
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

interface MusicPlayerProps {
  lang: Lang;
}

export function MusicPlayer({ lang }: MusicPlayerProps) {
  const tr = useCallback(
    (key: Parameters<typeof t>[1], values?: Record<string, string | number>) =>
      values ? formatString(t(lang, key), values) : t(lang, key),
    [lang],
  );
  const [tracks, setTracks] = useState<Track[]>([]);
  const [orderState, setOrderState] = useState<PlaybackOrderState>({
    order: [],
    orderPos: 0,
    shuffled: false,
  });
  const {
    favouriteIds,
    recentIds,
    repeatMode,
    toggleFavouriteId,
    addFavouriteIds,
    markPlayed,
    cycleRepeat,
  } = useLibraryPrefs();
  const [searchQuery, setSearchQuery] = useState('');
  const [artistFilter, setArtistFilter] = useState<string | null>(null);
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [eraFilter, setEraFilter] = useState<Era | null>(null);
  const [sharedFavIds, setSharedFavIds] = useState<string[] | null>(null);
  const [sharedSaved, setSharedSaved] = useState(false);
  const [playQueue, setPlayQueue] = useState<QueueEntry[]>([]);
  const [sleepTimer, setSleepTimer] = useState<SleepTimerState | null>(null);
  const [sleepNowMs, setSleepNowMs] = useState(() => Date.now());
  const [panelFeedback, setPanelFeedback] = useState('');
  const [shareFeedback, setShareFeedback] = useState('');
  const [queueOpen, setQueueOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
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
  const pendingSeekRef = useRef(0);
  const initialisedRef = useRef(false);
  const repeatModeRef = useRef(repeatMode);
  repeatModeRef.current = repeatMode;
  const playQueueRef = useRef<QueueEntry[]>([]);
  playQueueRef.current = playQueue;
  const sleepTimerRef = useRef<SleepTimerState | null>(null);
  sleepTimerRef.current = sleepTimer;
  const tracksRef = useRef<Track[]>([]);
  tracksRef.current = tracks;
  const queueKeyCounterRef = useRef(0);
  const ytWrapRef = useRef<HTMLDivElement | null>(null);

  orderStateRef.current = orderState;
  playingRef.current = playing;
  usingFallbackAudioRef.current = usingFallbackAudio;

  const currentTrackIndex = orderState.order[orderState.orderPos] ?? 0;
  const track = tracks[currentTrackIndex];

  const upcomingQueue = useMemo(
    () => getUpcomingQueueItems(orderState.order, orderState.orderPos, 3),
    [orderState.order, orderState.orderPos],
  );

  const filteredTracks = useMemo(() => {
    // A shared-favourites link (?favs=) shows that collection instead of
    // the normal collections until dismissed; search/era still apply.
    const base = sharedFavIds
      ? filterTracks(tracks, {
          query: searchQuery,
          favouritesOnly: true,
          favouriteIds: sharedFavIds,
        })
      : filterTracks(tracks, {
          query: searchQuery,
          artist: artistFilter,
          favouritesOnly,
          favouriteIds,
        });
    return filterByEra(base, eraFilter);
  }, [tracks, searchQuery, artistFilter, favouritesOnly, favouriteIds, eraFilter, sharedFavIds]);
  const countsByEra = useMemo(() => eraCounts(tracks), [tracks]);
  const featuredTrack = useMemo(() => songOfDay(tracks, new Date()), [tracks]);
  const queuedTracks = useMemo(
    () =>
      playQueue
        .map((entry) => ({ entry, queued: tracks.find((tk) => tk.id === entry.trackId) }))
        .filter((item): item is { entry: QueueEntry; queued: Track } => Boolean(item.queued)),
    [playQueue, tracks],
  );
  const sleepRemainingMs = sleepTimerRemainingMs(sleepTimer, sleepNowMs);
  const artistChips = useMemo(() => topArtists(tracks, 6), [tracks]);
  const recentTracks = useMemo(
    () =>
      recentIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t))
        .slice(0, 5),
    [recentIds, tracks],
  );
  const isFavourite = track ? favouriteIds.includes(track.id) : false;

  useEffect(() => {
    let cancelled = false;
    import('../data/playlist').then(({ PUNJABI_RETRO_TRACKS }) => {
      if (cancelled || initialisedRef.current) return;
      initialisedRef.current = true;
      const loaded = PUNJABI_RETRO_TRACKS;
      const deepId = parseTrackIdFromSearch(window.location.search);
      let resume = null;
      try {
        resume = parseResumeState(window.localStorage.getItem(RESUME_STORAGE_KEY));
      } catch {
        resume = null;
      }
      const chosenId = deepId ?? resume?.trackId ?? null;
      const chosenIndex = Math.max(
        0,
        loaded.findIndex((t) => t.id === chosenId),
      );
      if (!deepId && resume && loaded[chosenIndex]?.id === resume.trackId) {
        // Cue paused at the saved position; never autoplay with sound.
        pendingSeekRef.current = Math.min(
          resume.positionSec,
          Math.max(0, loaded[chosenIndex].durationSec - 2),
        );
        setCurrentTime(pendingSeekRef.current);
      }
      setTracks(loaded);
      setOrderState({
        order: createSequentialOrder(loaded.length),
        orderPos: chosenIndex,
        shuffled: false,
      });
      setDuration(loaded[chosenIndex]?.durationSec ?? 0);
      // Shared favourites link: show that collection in the library.
      try {
        const favsParam = new URLSearchParams(window.location.search).get('favs');
        const shared = decodeFavouriteIds(favsParam, loaded.map((tk) => tk.id));
        if (shared.length > 0) {
          setSharedFavIds(shared);
          setQueueOpen(true);
        }
      } catch {
        // ignore malformed share links
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setImageFailed(false);
  }, [track?.id]);

  // Deep link: keep ?track=<id> in sync without reloading.
  useEffect(() => {
    if (!track) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('track') !== track.id) {
        url.searchParams.set('track', track.id);
        window.history.replaceState(null, '', url);
      }
    } catch {
      // ignore URL errors
    }
  }, [track?.id]);

  // Persist resume point (track + position) as playback progresses.
  useEffect(() => {
    if (!track || !initialisedRef.current) return;
    try {
      window.localStorage.setItem(
        RESUME_STORAGE_KEY,
        JSON.stringify({ trackId: track.id, positionSec: Math.floor(currentTime) }),
      );
    } catch {
      // ignore storage errors
    }
  }, [track?.id, Math.floor(currentTime / 5)]);

  useEffect(() => {
    if (playing && track) {
      markPlayed(track.id);
      trackEvent('play');
      configureAudioSession();
    }
  }, [playing, track?.id, markPlayed]);

  const handleToggleFavourite = useCallback(
    (id: string) => {
      if (!favouriteIds.includes(id)) trackEvent('favourite');
      toggleFavouriteId(id);
    },
    [favouriteIds, toggleFavouriteId],
  );

  const stopFallbackAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    usingFallbackAudioRef.current = false;
    setUsingFallbackAudio(false);
  }, []);

  const startFallbackAudio = useCallback((previewUrl: string, shouldPlay: boolean, startAtSec = 0) => {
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
    audio.load();
    if (startAtSec > 0) {
      const applyStart = () => {
        try {
          audio.currentTime = Math.min(startAtSec, Math.max(0, (audio.duration || startAtSec) - 1));
        } catch {
          // ignore seek errors
        }
        audio.removeEventListener('loadedmetadata', applyStart);
      };
      audio.addEventListener('loadedmetadata', applyStart);
    } else {
      audio.currentTime = 0;
    }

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

  /** Load a track given a fully-computed next order state. */
  const loadWithOrderState = useCallback(
    (nextState: PlaybackOrderState, autoPlay: boolean) => {
      const nextTrack = tracksRef.current[nextState.order[nextState.orderPos]];
      if (!nextTrack) return;
      stopFallbackAudio();
      triedFallbackRef.current = false;
      pendingSeekRef.current = 0;
      orderStateRef.current = nextState;
      setOrderState(nextState);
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
    [stopFallbackAudio],
  );

  const loadOrderPosition = useCallback(
    (nextOrderPos: number, autoPlay: boolean) => {
      const prev = orderStateRef.current;
      const wrappedPos = wrapTrackIndex(nextOrderPos, prev.order.length);
      loadWithOrderState({ ...prev, orderPos: wrappedPos }, autoPlay);
    },
    [loadWithOrderState],
  );

  const loadOrderPosRef = useRef(loadOrderPosition);
  loadOrderPosRef.current = loadOrderPosition;

  /** Play a queued entry: splice it after the current track (see playQueue). */
  const playQueuedEntry = useCallback(
    (entry: QueueEntry): boolean => {
      const trackIndex = tracksRef.current.findIndex((tk) => tk.id === entry.trackId);
      if (trackIndex < 0) return false;
      const prev = orderStateRef.current;
      const spliced = insertAfterCurrent(prev.order, prev.orderPos, trackIndex);
      loadWithOrderState({ ...prev, ...spliced }, true);
      return true;
    },
    [loadWithOrderState],
  );

  /** Consume the head of the user queue. Returns false when empty/stale. */
  const consumeQueueHead = useCallback((): boolean => {
    let queue = playQueueRef.current;
    while (queue.length > 0) {
      const { next, rest } = shiftQueue(queue);
      playQueueRef.current = rest;
      setPlayQueue(rest);
      if (next && playQueuedEntry(next)) return true;
      queue = rest; // stale entry (track gone): try the next one
    }
    return false;
  }, [playQueuedEntry]);

  /** Manual Next: user queue first, then normal order. Previous ignores queue. */
  const handleNext = useCallback(() => {
    if (consumeQueueHead()) return;
    loadOrderPosition(orderStateRef.current.orderPos + 1, true);
  }, [consumeQueueHead, loadOrderPosition]);

  const handlePrevious = useCallback(() => {
    loadOrderPosition(orderStateRef.current.orderPos - 1, true);
  }, [loadOrderPosition]);

  const playTrackByIndex = useCallback(
    (trackIndex: number) => {
      const prev = orderStateRef.current;
      if (prev.shuffled) {
        // Splice the chosen track in after the current one so the shuffle
        // bag stays intact (no repeats of already-played tracks later).
        const spliced = insertAfterCurrent(prev.order, prev.orderPos, trackIndex);
        loadWithOrderState({ ...prev, ...spliced }, true);
      } else {
        const pos = prev.order.indexOf(trackIndex);
        loadOrderPosition(pos >= 0 ? pos : trackIndex, true);
      }
      setQueueOpen(false);
    },
    [loadOrderPosition, loadWithOrderState],
  );

  const pauseAllPlayback = useCallback(() => {
    pendingPlayRef.current = false;
    try {
      playerRef.current?.pauseVideo?.();
    } catch {
      // ignore player errors
    }
    try {
      audioRef.current?.pause();
    } catch {
      // ignore audio errors
    }
    setPlaying(false);
  }, []);

  const handleEnded = useCallback(() => {
    const { orderPos, order, shuffled } = orderStateRef.current;
    // Precedence: sleep end-of-track > user queue > repeat-one > advance.
    let result = resolveTrackEnd({
      sleepStopAtTrackEnd: shouldStopAtTrackEnd(sleepTimerRef.current),
      queueLength: playQueueRef.current.length,
      repeatMode: repeatModeRef.current,
      orderPos,
      total: order.length,
    });
    if (result.action === 'sleep-stop') {
      setSleepTimer(null);
      pauseAllPlayback();
      setPanelFeedback(tr('sleepFired'));
      setShareFeedback(tr('sleepFired'));
      return;
    }
    if (result.action === 'queue') {
      if (consumeQueueHead()) return;
      // All queued entries were stale: fall through to normal end handling.
      result = resolveTrackEnd({
        sleepStopAtTrackEnd: false,
        queueLength: 0,
        repeatMode: repeatModeRef.current,
        orderPos,
        total: order.length,
      });
    }
    if (result.action === 'replay') {
      if (usingFallbackAudioRef.current) {
        const audio = audioRef.current;
        if (audio) {
          audio.currentTime = 0;
          audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        }
      } else {
        try {
          playerRef.current?.seekTo(0, true);
          playerRef.current?.playVideo();
        } catch {
          // ignore player errors
        }
        setCurrentTime(0);
        setPlaying(true);
      }
      return;
    }
    if (result.action === 'advance') {
      if (shuffled && result.nextOrderPos === 0 && order.length > 1) {
        // Repeat-all past the end of the bag: deal a fresh shuffle-bag that
        // avoids reopening with the track/artist that just finished.
        const finished = tracksRef.current[order[orderPos]];
        const bag = createShuffleBag(tracksRef.current, {
          avoidFirstIndex: order[orderPos],
          avoidFirstArtist: finished?.artist ?? null,
        });
        loadWithOrderState({ order: bag, orderPos: 0, shuffled: true }, true);
        return;
      }
      loadOrderPosition(result.nextOrderPos, true);
      return;
    }
    // Repeat off at the end of the order: stop instead of wrapping.
    pendingPlayRef.current = false;
    setPlaying(false);
  }, [consumeQueueHead, loadOrderPosition, loadWithOrderState, pauseAllPlayback, tr]);

  const handleEndedRef = useRef(handleEnded);
  handleEndedRef.current = handleEnded;

  // Sleep timer countdown: tick while a minute timer is armed, pause both
  // engines (YouTube + fallback audio) when it fires.
  useEffect(() => {
    if (!sleepTimer || sleepTimer.kind !== 'minutes') return;
    setSleepNowMs(Date.now());
    const interval = window.setInterval(() => {
      const now = Date.now();
      setSleepNowMs(now);
      if (isSleepTimerExpired(sleepTimer, now)) {
        window.clearInterval(interval);
        setSleepTimer(null);
        pauseAllPlayback();
        setPanelFeedback(tr('sleepFired'));
        setShareFeedback(tr('sleepFired'));
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [sleepTimer, pauseAllPlayback, tr]);

  const handleSleepOption = useCallback(
    (option: SleepTimerOption | null) => {
      if (option === null) {
        setSleepTimer(null);
        setPanelFeedback(tr('sleepCancelled'));
        return;
      }
      setSleepNowMs(Date.now());
      setSleepTimer(startSleepTimer(option, Date.now()));
      setPanelFeedback('');
    },
    [tr],
  );

  const shareUrl = useCallback(
    async (url: string, title: string, text: string) => {
      trackEvent('share');
      try {
        if (navigator.share) {
          await navigator.share({ title, text, url });
          return;
        }
        throw new Error('Web Share unavailable');
      } catch {
        try {
          await navigator.clipboard.writeText(url);
          setShareFeedback(tr('linkCopied'));
          setPanelFeedback(tr('linkCopied'));
        } catch {
          setShareFeedback(tr('copyUrlToShare'));
          setPanelFeedback(tr('copyUrlToShare'));
        }
        window.setTimeout(() => {
          setShareFeedback('');
          setPanelFeedback('');
        }, 2500);
      }
    },
    [tr],
  );

  const handleShare = useCallback(async () => {
    if (!track) return;
    // Share the static per-track page (rich preview), not ?track=.
    const url = buildTrackPageUrl(
      track.id,
      import.meta.env.BASE_URL,
      window.location.origin,
    );
    await shareUrl(
      url,
      `${track.title} — ${track.artist}`,
      `Listening to ${track.title} by ${track.artist} on Deluxe Saloon`,
    );
  }, [track, shareUrl]);

  const handleShareFavourites = useCallback(async () => {
    if (favouriteIds.length === 0) return;
    const url = buildFavouritesShareUrl(
      favouriteIds,
      tracksRef.current.map((tk) => tk.id),
      import.meta.env.BASE_URL,
      window.location.origin,
    );
    await shareUrl(url, 'Deluxe Saloon favourites', 'My Punjabi retro favourites');
  }, [favouriteIds, shareUrl]);

  const handleToggleShuffle = useCallback(() => {
    const prev = orderStateRef.current;
    const all = tracksRef.current;
    if (all.length === 0) return;
    const activeTrackIndex = prev.order[prev.orderPos] ?? 0;
    const nextState: PlaybackOrderState = prev.shuffled
      ? {
          order: createSequentialOrder(all.length),
          orderPos: activeTrackIndex,
          shuffled: false,
        }
      : {
          // Smart shuffle-bag: current first, no repeat until all played,
          // same artist back-to-back avoided where possible.
          order: createSmartShuffledOrder(all, activeTrackIndex),
          orderPos: 0,
          shuffled: true,
        };
    orderStateRef.current = nextState;
    setOrderState(nextState);
  }, []);

  const updatePlayQueue = useCallback(
    (updater: (prev: QueueEntry[]) => QueueEntry[]) => {
      const next = updater(playQueueRef.current);
      playQueueRef.current = next;
      setPlayQueue(next);
    },
    [],
  );

  const enqueueTrack = useCallback(
    (trackId: string, mode: 'next' | 'end') => {
      queueKeyCounterRef.current += 1;
      const entry: QueueEntry = {
        key: `${Date.now()}-${queueKeyCounterRef.current}`,
        trackId,
      };
      updatePlayQueue((prev) =>
        mode === 'next' ? enqueueNext(prev, entry) : enqueueEnd(prev, entry),
      );
    },
    [updatePlayQueue],
  );

  /**
   * Picture-in-picture attempt. Honest limit: the YouTube player is a
   * cross-origin iframe, so requestPictureInPicture is usually unavailable
   * (notably iOS Safari); we try the iframe/video element if the browser
   * exposes it and otherwise show a graceful message.
   */
  const handlePictureInPicture = useCallback(async () => {
    try {
      const doc = document as Document & {
        pictureInPictureElement?: Element | null;
        exitPictureInPicture?: () => Promise<void>;
      };
      if (doc.pictureInPictureElement && doc.exitPictureInPicture) {
        await doc.exitPictureInPicture();
        return;
      }
      const candidate = ytWrapRef.current?.querySelector('iframe, video') as
        | (Element & { requestPictureInPicture?: () => Promise<unknown> })
        | null;
      if (candidate?.requestPictureInPicture) {
        await candidate.requestPictureInPicture();
        return;
      }
      throw new Error('PiP unavailable');
    } catch {
      setPanelFeedback(tr('pipUnavailable'));
    }
  }, [tr]);

  useEffect(() => {
    if (tracks.length === 0) return;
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
              } else if (pendingSeekRef.current > 0) {
                // Resume: cue paused at the saved position.
                try {
                  playerRef.current?.seekTo(pendingSeekRef.current, true);
                  playerRef.current?.pauseVideo();
                } catch {
                  // ignore seek errors
                }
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
                handleEndedRef.current();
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
                  startFallbackAudio(active.previewUrl, true, pendingSeekRef.current);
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

  const seekToSeconds = useCallback(
    (seconds: number) => {
      if (!Number.isFinite(seconds)) return;
      if (usingFallbackAudioRef.current) {
        const audio = audioRef.current;
        const effective =
          audio && Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : duration;
        const target = Math.min(Math.max(0, seconds), effective || seconds);
        if (audio) audio.currentTime = target;
        setCurrentTime(target);
        return;
      }
      const player = playerRef.current;
      const playerDuration =
        player && typeof player.getDuration === 'function' ? player.getDuration() : 0;
      const effective =
        Number.isFinite(playerDuration) && playerDuration > 0 ? playerDuration : duration;
      const target = Math.min(Math.max(0, seconds), effective || seconds);
      if (player && typeof player.seekTo === 'function') {
        player.seekTo(target, true);
      }
      setCurrentTime(target);
    },
    [duration],
  );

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

  useKeyboardShortcuts({
    queueOpen,
    onCloseQueue: () => setQueueOpen(false),
    onTogglePlay: togglePlay,
    onNext: handleNext,
    onPrevious: handlePrevious,
    onToggleMute: () => setMuted((prev) => !prev),
    onToggleShuffle: handleToggleShuffle,
    onToggleFavourite: () => {
      if (track) handleToggleFavourite(track.id);
    },
    onCycleRepeat: cycleRepeat,
  });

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
    document.title =
      playing && track ? `▶ ${track.title} — Deluxe Saloon` : DEFAULT_TITLE;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [playing, track?.title]);

  useMediaSession({
    title: track?.title ?? DEFAULT_TITLE,
    artist: track?.artist ?? '',
    album: DEFAULT_TITLE,
    cover: track?.cover,
    playing,
    positionSec: currentTime,
    durationSec: duration,
    onPlay: () => {
      configureAudioSession();
      if (!playingRef.current) togglePlay();
    },
    onPause: () => {
      if (playingRef.current) togglePlay();
    },
    onPrevious: handlePrevious,
    onNext: handleNext,
    onSeekTo: seekToSeconds,
  });

  const handleToggleMute = () => {
    if (muted) {
      setMuted(false);
      if (volume === 0) setVolume(80);
    } else {
      setMuted(true);
    }
  };

  const progress = duration > 0 ? clampProgress(currentTime / duration) : 0;

  if (!track) {
    return (
      <div
        className="relative w-full max-w-[38rem] rounded-full bg-white/10 backdrop-blur-2xl border border-white/20 px-6 py-4 text-center text-sm text-white/80"
        data-testid="music-player-loading"
        aria-live="polite"
      >
        {tr('loading')}
      </div>
    );
  }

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
        ref={ytWrapRef}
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
            handleEndedRef.current();
          }
        }}
      />

      {queueOpen && (
        <div
          id="up-next-queue"
          role="region"
          aria-label={tr('library')}
          data-testid="queue-panel"
          className="absolute bottom-full left-0 right-0 z-20 mb-3 flex max-h-[68vh] flex-col rounded-3xl bg-black/55 backdrop-blur-2xl backdrop-saturate-150 border border-white/20 p-4 shadow-[0_12px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.2)]"
        >
          <div className="mb-2.5 flex items-center justify-between px-1.5">
            <span className="text-xs font-semibold text-white/85">{tr('library')}</span>
            <span className="text-xs tabular-nums text-white/55">
              {orderState.shuffled ? `${tr('shuffled')} · ` : ''}
              {tr('songsCount', { shown: filteredTracks.length, total: tracks.length })}
            </span>
          </div>

          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={tr('searchPlaceholder')}
            aria-label={tr('searchLabel')}
            className="mb-2.5 w-full shrink-0 rounded-full bg-white/10 border border-white/15 px-4 py-2 text-sm text-white placeholder:text-white/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          />

          {panelFeedback && (
            <p className="mb-2 px-1.5 text-[11px] text-white/75" role="status">
              {panelFeedback}
            </p>
          )}

          <div className="flex min-h-0 flex-col overflow-y-auto pr-1">
            <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label={tr('collections')}>
              <button
                type="button"
                aria-pressed={!artistFilter && !favouritesOnly && !sharedFavIds}
                onClick={() => {
                  setArtistFilter(null);
                  setFavouritesOnly(false);
                  setSharedFavIds(null);
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-white ${!artistFilter && !favouritesOnly && !sharedFavIds ? 'bg-white text-black' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
              >
                {tr('all')}
              </button>
              <button
                type="button"
                aria-pressed={favouritesOnly && !sharedFavIds}
                onClick={() => {
                  setSharedFavIds(null);
                  setFavouritesOnly((prev) => !prev);
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-white ${favouritesOnly && !sharedFavIds ? 'bg-white text-black' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
              >
                ♥ {tr('favourites')} ({favouriteIds.length})
              </button>
              {artistChips.map(({ artist, count }) => (
                <button
                  key={artist}
                  type="button"
                  aria-pressed={artistFilter === artist && !sharedFavIds}
                  onClick={() => {
                    setSharedFavIds(null);
                    setArtistFilter((prev) => (prev === artist ? null : artist));
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-white ${artistFilter === artist && !sharedFavIds ? 'bg-white text-black' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
                >
                  {artist} ({count})
                </button>
              ))}
            </div>

            <div className="mb-2.5 flex flex-wrap gap-1.5" role="group" aria-label={tr('eraFilter')}>
              {ERAS.map((era) => (
                <button
                  key={era}
                  type="button"
                  aria-pressed={eraFilter === era}
                  onClick={() => setEraFilter((prev) => (prev === era ? null : era))}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-white ${eraFilter === era ? 'bg-amber-300 text-black' : 'bg-white/10 text-white/75 hover:bg-white/20'}`}
                >
                  {era === 'unknown' ? tr('eraUnknown') : era === '1990s' ? '90s' : era} ({countsByEra[era]})
                </button>
              ))}
            </div>

            {sharedFavIds && (
              <div className="mb-2.5 rounded-2xl bg-white/10 border border-white/15 px-3 py-2.5" data-testid="shared-favourites">
                <p className="text-xs font-semibold text-white/90">{tr('sharedFavourites')}</p>
                <p className="pb-2 text-[11px] text-white/60">
                  {tr('sharedFavouritesCount', { count: sharedFavIds.length })}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={sharedSaved}
                    onClick={() => {
                      addFavouriteIds(sharedFavIds);
                      setSharedSaved(true);
                      setPanelFeedback(tr('savedToFavourites'));
                    }}
                    className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-black transition enabled:hover:bg-white/85 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    {sharedSaved ? tr('savedToFavourites') : tr('saveToFavourites')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSharedFavIds(null);
                      try {
                        const url = new URL(window.location.href);
                        url.searchParams.delete('favs');
                        window.history.replaceState(null, '', url);
                      } catch {
                        // ignore URL errors
                      }
                    }}
                    className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/85 transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    {tr('dismiss')}
                  </button>
                </div>
              </div>
            )}

            {featuredTrack && (
              <div className="mb-2.5 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-500/25 to-rose-500/20 border border-white/15 px-3 py-2.5" data-testid="song-of-day">
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-rose-500 via-red-600 to-amber-500 ring-1 ring-white/20">
                  {featuredTrack.cover ? (
                    <img src={featuredTrack.cover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-200/90">
                    {tr('songOfDay')}
                  </p>
                  <p className="truncate text-[13px] font-semibold text-white">{featuredTrack.title}</p>
                  <p className="truncate text-[12px] text-white/65">{featuredTrack.artist}</p>
                </div>
                <button
                  type="button"
                  onClick={() => playTrackByIndex(tracks.indexOf(featuredTrack))}
                  aria-label={tr('playTrack', { title: featuredTrack.title, artist: featuredTrack.artist })}
                  className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full bg-white text-black shadow transition hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {playIcon}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void shareUrl(
                      buildTrackPageUrl(featuredTrack.id, import.meta.env.BASE_URL, window.location.origin),
                      `${featuredTrack.title} — ${featuredTrack.artist}`,
                      `${tr('songOfDay')}: ${featuredTrack.title} by ${featuredTrack.artist} on Deluxe Saloon`,
                    )
                  }
                  aria-label={`${tr('share')}: ${featuredTrack.title}`}
                  className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full bg-white/10 text-white/85 transition hover:bg-white/20 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {shareIcon}
                </button>
              </div>
            )}

            <div className="mb-2.5 rounded-2xl bg-white/[0.07] border border-white/10 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={tr('sleepTimer')}>
                <span className="pr-1 text-[11px] font-semibold uppercase tracking-wide text-white/55">
                  {tr('sleepTimer')}
                </span>
                <button
                  type="button"
                  aria-pressed={sleepTimer === null}
                  onClick={() => handleSleepOption(null)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-white ${sleepTimer === null ? 'bg-white text-black' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
                >
                  {tr('sleepOff')}
                </button>
                {SLEEP_TIMER_MINUTES.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    aria-pressed={sleepTimer?.kind === 'minutes' && sleepTimer.minutes === minutes}
                    onClick={() => handleSleepOption(minutes as SleepTimerOption)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums transition focus-visible:outline-2 focus-visible:outline-white ${sleepTimer?.kind === 'minutes' && sleepTimer.minutes === minutes ? 'bg-white text-black' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
                  >
                    {tr('sleepMinutes', { minutes })}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={sleepTimer?.kind === 'end-of-track'}
                  onClick={() => handleSleepOption('end-of-track')}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-white ${sleepTimer?.kind === 'end-of-track' ? 'bg-white text-black' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
                >
                  {tr('sleepEndOfTrack')}
                </button>
                {sleepTimer && (
                  <>
                    <span className="text-[11px] tabular-nums text-amber-200/90" role="timer" data-testid="sleep-countdown">
                      {sleepRemainingMs !== null
                        ? tr('sleepRemaining', { time: formatSleepCountdown(sleepRemainingMs) })
                        : tr('sleepAtTrackEnd')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSleepOption(null)}
                      className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/85 transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
                    >
                      {tr('cancel')}
                    </button>
                  </>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2">
                <button
                  type="button"
                  disabled={favouriteIds.length === 0}
                  onClick={() => void handleShareFavourites()}
                  className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-white/85 transition enabled:hover:bg-white/20 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white"
                >
                  {tr('shareFavourites')} ({favouriteIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => void handlePictureInPicture()}
                  className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-white/85 transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
                >
                  {tr('pictureInPicture')}
                </button>
              </div>
            </div>

            <div className="mb-2.5" data-testid="play-queue">
              <p className="px-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
                {tr('upNext')} ({queuedTracks.length})
              </p>
              {queuedTracks.length === 0 ? (
                <p className="px-1.5 text-[11px] text-white/45">{tr('queueEmpty')}</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {queuedTracks.map(({ entry, queued }, index) => (
                    <div key={entry.key} className="flex items-center gap-1 rounded-2xl bg-white/[0.07] px-2.5 py-1.5">
                      <span className="w-5 shrink-0 text-[11px] tabular-nums text-white/45">{index + 1}.</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-medium text-white">{queued.title}</p>
                        <p className="truncate text-[11px] text-white/60">{queued.artist}</p>
                      </div>
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => updatePlayQueue((prev) => moveQueueEntry(prev, entry.key, -1))}
                        aria-label={tr('moveUp', { title: queued.title })}
                        className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-white/75 transition enabled:hover:bg-white/15 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-white"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={index === queuedTracks.length - 1}
                        onClick={() => updatePlayQueue((prev) => moveQueueEntry(prev, entry.key, 1))}
                        aria-label={tr('moveDown', { title: queued.title })}
                        className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-white/75 transition enabled:hover:bg-white/15 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-white"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => updatePlayQueue((prev) => removeQueueEntry(prev, entry.key))}
                        aria-label={tr('removeFromQueue', { title: queued.title })}
                        className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-white/75 transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!searchQuery && !artistFilter && !favouritesOnly && !sharedFavIds && recentTracks.length > 0 && (
              <div className="mb-2.5">
                <p className="px-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
                  {tr('recentlyPlayed')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {recentTracks.map((recent) => (
                    <button
                      key={recent.id}
                      type="button"
                      onClick={() => playTrackByIndex(tracks.indexOf(recent))}
                      aria-label={tr('playAgain', { title: recent.title, artist: recent.artist })}
                      className="max-w-full truncate rounded-full bg-white/10 px-3 py-1 text-xs text-white/85 transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
                    >
                      {recent.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1" data-testid="queue-items">
              {filteredTracks.length === 0 && (
                <p className="px-2 py-4 text-center text-sm text-white/60">{tr('noTracks')}</p>
              )}
              {filteredTracks.map((listedTrack) => {
                const listedIndex = tracks.indexOf(listedTrack);
                const isCurrent = listedTrack.id === track.id;
                const listedFavourite = favouriteIds.includes(listedTrack.id);
                return (
                  <div
                    key={listedTrack.id}
                    className={`flex w-full flex-wrap items-center gap-1 rounded-2xl px-2 py-1.5 transition hover:bg-white/10 ${isCurrent ? 'bg-white/15 ring-1 ring-white/25' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => playTrackByIndex(listedIndex)}
                      aria-label={tr('playTrack', { title: listedTrack.title, artist: listedTrack.artist })}
                      aria-current={isCurrent ? 'true' : undefined}
                      className="flex min-w-[9.5rem] flex-1 cursor-pointer items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded-2xl"
                    >
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-rose-500 via-red-600 to-amber-500 ring-1 ring-white/15">
                        {listedTrack.cover ? (
                          <img
                            src={listedTrack.cover}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-white">
                          {isCurrent ? '▶ ' : ''}
                          {listedTrack.title}
                        </p>
                        <p className="truncate text-[12px] text-white/65">{listedTrack.artist}</p>
                      </div>
                      <span className="shrink-0 text-[11px] tabular-nums text-white/50">
                        {formatTime(listedTrack.durationSec)}
                      </span>
                    </button>
                    <div className="ml-auto flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => enqueueTrack(listedTrack.id, 'next')}
                        aria-label={tr('playNextLabel', { title: listedTrack.title })}
                        className="cursor-pointer whitespace-nowrap rounded-full bg-white/10 px-2 py-1 text-[10px] font-medium text-white/85 transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
                      >
                        {tr('playNext')}
                      </button>
                      <button
                        type="button"
                        onClick={() => enqueueTrack(listedTrack.id, 'end')}
                        aria-label={tr('addToQueueLabel', { title: listedTrack.title })}
                        className="cursor-pointer whitespace-nowrap rounded-full bg-white/10 px-2 py-1 text-[10px] font-medium text-white/85 transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
                      >
                        {tr('addToQueue')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFavourite(listedTrack.id)}
                        aria-label={
                          listedFavourite
                            ? tr('removeFavouriteLabel', { title: listedTrack.title })
                            : tr('addFavouriteLabel', { title: listedTrack.title })
                        }
                        aria-pressed={listedFavourite}
                        className={`grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white ${listedFavourite ? 'text-rose-400' : 'text-white/50'}`}
                      >
                        {heartIcon(listedFavourite)}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {upcomingQueue.length > 0 && (
              <p className="px-1.5 pt-2.5 text-[11px] text-white/50">
                {tr('thenUpNext')}:{' '}
                {upcomingQueue
                  .map((item) => tracks[item.trackIndex]?.title)
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="group relative flex flex-wrap items-center gap-x-3 gap-y-2 sm:flex-nowrap sm:gap-4 rounded-[1.75rem] sm:rounded-full p-2.5 pr-3.5 sm:p-3 sm:pr-5 bg-white/10 backdrop-blur-2xl backdrop-saturate-150 border border-white/20 shadow-[0_8px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.25)]">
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
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] sm:text-[15px] font-semibold text-white drop-shadow-sm" data-testid="track-title">
                {track.title}
              </p>
              <p className="truncate text-[12px] sm:text-[13px] text-white/70" data-testid="track-artist">
                {track.artist}
              </p>
            </div>
            <button
              type="button"
              aria-label={isFavourite ? tr('removeFavourite') : tr('addFavourite')}
              aria-pressed={isFavourite}
              onClick={() => handleToggleFavourite(track.id)}
              className={`grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${isFavourite ? 'text-rose-400' : 'text-white/60'}`}
            >
              {heartIcon(isFavourite)}
            </button>
            <button
              type="button"
              aria-label={tr('shareTrack')}
              onClick={handleShare}
              className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full text-white/60 transition hover:bg-white/15 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {shareIcon}
            </button>
          </div>
          {shareFeedback && (
            <p className="text-[11px] text-white/70" role="status">
              {shareFeedback}
            </p>
          )}

          <div className="mt-1.5 sm:mt-2">
            <div
              onClick={handleBarClick}
              onKeyDown={handleBarKeyDown}
              tabIndex={0}
              className="group/bar relative h-2 w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white rounded-full"
              role="slider"
              aria-label={tr('seek')}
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

        <div className="flex w-full items-center justify-between gap-0.5 sm:w-auto sm:justify-start sm:gap-1 shrink-0">
          <button
            type="button"
            aria-label={orderState.shuffled ? tr('disableShuffle') : tr('enableShuffle')}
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
            aria-label={tr('repeatLabel', { mode: repeatMode })}
            aria-pressed={repeatMode !== 'off'}
            onClick={cycleRepeat}
            className={`relative grid h-8 w-8 sm:h-9 sm:w-9 cursor-pointer place-items-center rounded-full transition active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              repeatMode !== 'off'
                ? 'bg-white/25 text-white ring-1 ring-white/35'
                : 'text-white/70 hover:bg-white/15 hover:text-white'
            }`}
          >
            {repeatIcon}
            {repeatMode === 'one' && (
              <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-white text-[9px] font-bold text-black">
                1
              </span>
            )}
          </button>

          <button
            type="button"
            aria-label={tr('previousTrack')}
            onClick={handlePrevious}
            className="grid h-8 w-8 sm:h-9 sm:w-9 cursor-pointer place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {prevIcon}
          </button>

          <button
            type="button"
            aria-label={playing ? tr('pause') : tr('play')}
            aria-pressed={playing}
            onClick={togglePlay}
            className="grid h-10 w-10 sm:h-11 sm:w-11 cursor-pointer place-items-center rounded-full bg-white text-black shadow-lg transition hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {playing ? pauseIcon : playIcon}
          </button>

          <button
            type="button"
            aria-label={tr('nextTrack')}
            onClick={handleNext}
            className="grid h-8 w-8 sm:h-9 sm:w-9 cursor-pointer place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {nextIcon}
          </button>

          <button
            type="button"
            aria-label={tr('toggleLibrary')}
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
              aria-label={muted || volume === 0 ? tr('unmute') : tr('mute')}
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
              aria-label={tr('volume')}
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
