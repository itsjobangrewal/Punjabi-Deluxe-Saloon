export interface QueuePreviewItem {
  orderPos: number;
  trackIndex: number;
}

export interface PlaybackOrderState {
  order: number[];
  orderPos: number;
  shuffled: boolean;
}

export function createSequentialOrder(total: number): number[] {
  if (total <= 0) return [];
  return Array.from({ length: total }, (_, index) => index);
}

export function createShuffledOrder(
  total: number,
  currentTrackIndex: number,
  rng: () => number = Math.random,
): number[] {
  if (total <= 0) return [];
  const safeCurrent = ((currentTrackIndex % total) + total) % total;
  const remaining: number[] = [];
  for (let i = 0; i < total; i += 1) {
    if (i !== safeCurrent) {
      remaining.push(i);
    }
  }

  for (let i = remaining.length - 1; i > 0; i -= 1) {
    const raw = rng();
    const clamped = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
    const j = Math.floor(clamped * (i + 1));
    [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
  }

  return [safeCurrent, ...remaining];
}

export function toggleShuffleOrder(
  state: PlaybackOrderState,
  total: number,
  rng: () => number = Math.random,
): PlaybackOrderState {
  if (total <= 0) {
    return { order: [], orderPos: 0, shuffled: !state.shuffled };
  }
  const activeTrackIndex = state.order[state.orderPos] ?? 0;

  if (!state.shuffled) {
    return {
      order: createShuffledOrder(total, activeTrackIndex, rng),
      orderPos: 0,
      shuffled: true,
    };
  }

  return {
    order: createSequentialOrder(total),
    orderPos: activeTrackIndex,
    shuffled: false,
  };
}

export function getUpcomingQueueItems(
  order: number[],
  currentOrderPos: number,
  maxItems = 3,
): QueuePreviewItem[] {
  const total = order.length;
  if (total <= 1 || maxItems <= 0) return [];

  const count = Math.min(maxItems, total - 1);
  const items: QueuePreviewItem[] = [];
  for (let offset = 1; offset <= count; offset += 1) {
    const orderPos = (currentOrderPos + offset) % total;
    items.push({
      orderPos,
      trackIndex: order[orderPos],
    });
  }
  return items;
}
