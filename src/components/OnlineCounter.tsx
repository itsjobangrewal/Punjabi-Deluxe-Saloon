import { useEffect, useState } from 'react';
import { computeNextOnlineCount } from '../utils/player';

export function OnlineCounter() {
  const [count, setCount] = useState<number>(30);

  useEffect(() => {
    let timerId: number | undefined;

    const scheduleNext = () => {
      const delay = 2500 + 3500 * Math.random();
      timerId = window.setTimeout(() => {
        setCount((prev) => computeNextOnlineCount(prev, Math.random(), Math.random()));
        scheduleNext();
      }, delay);
    };

    scheduleNext();
    return () => {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  return (
    <div
      className="fixed left-1/2 top-5 z-20 -translate-x-1/2 inline-flex items-center gap-2 rounded-full py-1.5 pl-3 pr-4 text-sm font-medium text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)]"
      aria-live="polite"
    >
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.9)]" />
      </span>
      <span className="tabular-nums">{count}</span>
      <span className="text-white/70">online</span>
    </div>
  );
}
