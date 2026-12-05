import { useEffect, useState } from 'react';
import { formatIstTimeParts, type IstTimeParts } from '../utils/player';

export function Clock() {
  const [time, setTime] = useState<IstTimeParts>(() => formatIstTimeParts(new Date()));

  useEffect(() => {
    const update = () => setTime(formatIstTimeParts(new Date()));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className="fixed left-5 top-5 z-20 text-sm font-medium tabular-nums text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)]"
      aria-label={`Current time in India: ${time.hour}:${time.minute} ${time.period}`}
    >
      {time.hour}
      <span className="animate-[blink_1s_step-end_infinite]" aria-hidden="true">
        :
      </span>
      {time.minute}
      <span className="ml-1.5 text-white/70">{time.period}</span>
    </div>
  );
}
