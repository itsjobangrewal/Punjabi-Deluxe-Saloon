export interface IstTimeParts {
  hour: string;
  minute: string;
  period: string;
}

const istFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function formatIstTimeParts(date: Date): IstTimeParts {
  const parts = istFormatter.formatToParts(date);
  return {
    hour: parts.find((part) => part.type === 'hour')?.value ?? '12',
    minute: parts.find((part) => part.type === 'minute')?.value ?? '00',
    period: parts.find((part) => part.type === 'dayPeriod')?.value ?? 'pm',
  };
}

export function formatTime(seconds: number): string {
  const safe = !Number.isFinite(seconds) || seconds < 0 ? 0 : seconds;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function wrapTrackIndex(nextIndex: number, total: number): number {
  if (total <= 0) return 0;
  return ((nextIndex % total) + total) % total;
}

export function clampProgress(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0;
  return Math.min(1, Math.max(0, fraction));
}

export function computeNextOnlineCount(
  current: number,
  randDirection: number,
  randStep: number,
): number {
  const direction = randDirection < (current < 36 ? 0.58 : 0.42) ? 1 : -1;
  const step = 1 + Math.floor(3 * Math.min(0.9999, Math.max(0, randStep)));
  return Math.max(14, Math.min(58, current + direction * step));
}
