/**
 * Sleep timer pure logic. The component owns the interval/clock; these
 * helpers only describe the timer state and answer questions about it.
 */

export type SleepTimerOption = 15 | 30 | 60 | 'end-of-track';

export type SleepTimerState =
  | { kind: 'minutes'; minutes: number; endsAtMs: number }
  | { kind: 'end-of-track' };

export const SLEEP_TIMER_MINUTES: readonly number[] = [15, 30, 60];

export function startSleepTimer(
  option: SleepTimerOption,
  nowMs: number,
): SleepTimerState {
  if (option === 'end-of-track') return { kind: 'end-of-track' };
  const minutes = Number.isFinite(option) && option > 0 ? option : 15;
  return { kind: 'minutes', minutes, endsAtMs: nowMs + minutes * 60_000 };
}

/** Milliseconds left on a timed sleep timer; null for end-of-track / none. */
export function sleepTimerRemainingMs(
  state: SleepTimerState | null,
  nowMs: number,
): number | null {
  if (!state || state.kind !== 'minutes') return null;
  return Math.max(0, state.endsAtMs - nowMs);
}

export function isSleepTimerExpired(
  state: SleepTimerState | null,
  nowMs: number,
): boolean {
  return Boolean(
    state && state.kind === 'minutes' && nowMs >= state.endsAtMs,
  );
}

/** True when playback should stop as soon as the current track ends. */
export function shouldStopAtTrackEnd(state: SleepTimerState | null): boolean {
  return state?.kind === 'end-of-track';
}

/** "14:59" under an hour, "1:00:00" at/above an hour. Rounds up so a
 * freshly started 15-minute timer reads 15:00, not 14:59. */
export function formatSleepCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const ss = secs.toString().padStart(2, '0');
  if (hours > 0) return `${hours}:${mins.toString().padStart(2, '0')}:${ss}`;
  return `${mins}:${ss}`;
}
