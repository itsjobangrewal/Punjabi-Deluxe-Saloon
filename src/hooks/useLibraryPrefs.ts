import { useCallback, useEffect, useState } from 'react';
import {
  addRecentlyPlayed,
  cycleRepeatMode,
  parseStoredIdList,
  toggleFavourite,
  type RepeatMode,
} from '../utils/library';

export const FAVOURITES_STORAGE_KEY = 'deluxe-saloon:favourites';
export const RECENT_STORAGE_KEY = 'deluxe-saloon:recently-played';
export const REPEAT_STORAGE_KEY = 'deluxe-saloon:repeat';
export const RESUME_STORAGE_KEY = 'deluxe-saloon:resume';

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage errors (private mode, quota)
  }
}

/** Favourites, recently-played and repeat mode, persisted in localStorage. */
export function useLibraryPrefs() {
  const [favouriteIds, setFavouriteIds] = useState<string[]>(() =>
    parseStoredIdList(readStored(FAVOURITES_STORAGE_KEY)),
  );
  const [recentIds, setRecentIds] = useState<string[]>(() =>
    parseStoredIdList(readStored(RECENT_STORAGE_KEY)),
  );
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(() => {
    const raw = readStored(REPEAT_STORAGE_KEY);
    return raw === 'all' || raw === 'one' ? raw : 'off';
  });

  useEffect(() => {
    writeStored(FAVOURITES_STORAGE_KEY, JSON.stringify(favouriteIds));
  }, [favouriteIds]);
  useEffect(() => {
    writeStored(RECENT_STORAGE_KEY, JSON.stringify(recentIds));
  }, [recentIds]);
  useEffect(() => {
    writeStored(REPEAT_STORAGE_KEY, repeatMode);
  }, [repeatMode]);

  const toggleFavouriteId = useCallback((id: string) => {
    setFavouriteIds((prev) => toggleFavourite(prev, id));
  }, []);

  /** Merge ids into favourites (e.g. saving a shared collection). */
  const addFavouriteIds = useCallback((ids: readonly string[]) => {
    setFavouriteIds((prev) => [...prev, ...ids.filter((id) => !prev.includes(id))]);
  }, []);

  const markPlayed = useCallback((id: string) => {
    setRecentIds((prev) => (prev[0] === id ? prev : addRecentlyPlayed(prev, id)));
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => cycleRepeatMode(prev));
  }, []);

  return {
    favouriteIds,
    recentIds,
    repeatMode,
    toggleFavouriteId,
    addFavouriteIds,
    markPlayed,
    cycleRepeat,
  };
}
