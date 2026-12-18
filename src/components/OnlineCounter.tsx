import { PUNJABI_RETRO_TRACKS } from '../data/playlist';

/**
 * Playlist size pill. (Previously a simulated "online" counter; replaced
 * with a real, useful number so nothing on the page is fabricated.)
 */
export function OnlineCounter() {
  const count = PUNJABI_RETRO_TRACKS.length;
  return (
    <div
      className="fixed left-1/2 top-5 z-20 -translate-x-1/2 inline-flex items-center gap-2 rounded-full py-1.5 pl-3 pr-4 text-sm font-medium text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)]"
      aria-label={`${count} tracks in the playlist`}
    >
      <span aria-hidden="true">♪</span>
      <span className="tabular-nums">{count}</span>
      <span className="text-white/70">tracks</span>
    </div>
  );
}
