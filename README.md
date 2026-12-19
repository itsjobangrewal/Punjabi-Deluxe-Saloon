# Deluxe Saloon — Punjabi Retro

2000s Punjabi retro bangers, presented like a Punjab roadside saloon.

**Live site:** https://itsjobangrewal.github.io/Punjabi-Deluxe-Saloon/

## Features

- Curated collection of old Punjabi Deluxe Saloon-era songs
- Volume and mute controls
- Media Session integration, so playback controls show up in your OS / lock screen
- Live tab title that reflects what is playing
- Responsive retro UI with Gurmukhi display typography, plus a **Gurmukhi
  toggle** to switch the display text between Gurmukhi and Roman script
- Installable PWA (add to home screen) with a service worker (see below)
- Track library panel: search by title/artist, top-artist collection chips,
  favourites filter, recently played
- **Era collections**: browse the library grouped by era (e.g. 2000s vs
  2010s), based on each track's curated `era`/`year` metadata
- **Song of the day**: a deterministic daily pick — everyone who opens the
  saloon on the same day gets the same featured track
- Favourites (♥) and repeat modes (off / all / one), persisted in localStorage
- **Share favourites**: send your favourites list as a link; whoever opens
  it can play through your picks
- **Queue**: add tracks to an up-next queue and see/reorder what plays next,
  instead of jumping straight to a song
- **Smart shuffle**: shuffle that avoids repeating recently played tracks
  and keeps the same artist from playing back-to-back, so it feels like a
  good DJ rather than a random number generator
- **Sleep timer**: set playback to stop after a chosen interval (or at the
  end of the current track) — for falling asleep to the saloon
- Shareable deep links (`?track=<id>`) with a share button (Web Share API,
  clipboard fallback), and **per-track share cards** (see below)
- Resume playback: last track and position are restored (cued paused) on
  your next visit
- Keyboard shortcuts: `Space` play/pause, `N` next, `P` previous, `M` mute,
  `S` shuffle, `F` favourite, `R` repeat, `Esc` close panel
- Playlist data is lazy-loaded as its own chunk; the player shell paints first

### Per-track share cards

Every track has a shareable page at `/track/<id>/` (e.g.
https://itsjobangrewal.github.io/Punjabi-Deluxe-Saloon/track/1HHEVFsKCyl6zu0WdUOXAJ/).
These are generated at build time by `scripts/generate-track-pages.ts`:
each page carries Open Graph / Twitter card metadata (song — artist,
description, cover art) so links unfurl properly in WhatsApp, X, etc.,
then immediately redirects visitors into the player at `?track=<id>`.
The base path defaults to `/Punjabi-Deluxe-Saloon/` and can be overridden
with the `BASE_PATH` env var (the Vite config reads the same variable).

### iOS background playback — the honest version

True screen-locked background play is **not reliably possible** for this
app on iOS: songs play through YouTube embeds, and iOS Safari pauses
embedded YouTube playback when the screen locks or the tab is
backgrounded. No web app can override that. What the player does instead,
best-effort:

- Media Session metadata/controls, so lock-screen and Control Centre
  controls work while playback is alive
- No Picture-in-Picture button: browsers block PiP for cross-origin
  YouTube embeds, so the control was removed rather than left dead
- Audio-session hints so playback is treated as media, not incidental sound

If you need guaranteed screen-off listening, use the Spotify playlist
linked in the app — that's a native app and isn't bound by these limits.

### Service worker & updates

`public/sw.js` is registered in production. HTML/navigation is
**network-first**, so a new deploy is picked up on your next visit (with
the cached app shell as an offline fallback); Vite's hashed `/assets/`
are cache-first; images/fonts are stale-while-revalidate. YouTube and
Spotify responses are never cached. Caches are versioned by the
`VERSION` constant in `sw.js` — bumping it (and the new worker's
`skipWaiting`/`clients.claim`) makes clients drop old caches on
activate, so updates apply without users clearing anything manually.

## Tech stack

- React 19 + TypeScript
- Vite
- Tailwind CSS
- Motion + Lucide icons
- Deployed to GitHub Pages via GitHub Actions

## Run locally

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (port 3000 by default).

## Build

```bash
npm run build     # vite build + per-track share pages into dist/track/
npm run preview
```

Type-check, test, and validate the playlist data with:

```bash
npm run typecheck
npm test          # unit tests (src/utils/*.test.ts)
npm run validate
```

### Mobile layout tests

Playwright tests guard against the phone-width regression where the
track title/artist were squeezed to zero width. They build the site,
serve it with `vite preview` under the GitHub Pages base path, and at
360×740 and 390×844 assert the title/artist are visible with real width
and that nothing overflows horizontally:

```bash
npx playwright install chromium   # first time only
npm run test:e2e
```

CI runs these on every pull request and push to `main`
(`.github/workflows/ci.yml`, `e2e` job).

### Broken-video checker

YouTube videos get deleted, made private, or embedding-disabled. The
checker verifies every track's primary and fallback video IDs against
YouTube's oEmbed endpoint:

```bash
npm run check:videos                     # all videos
CHECK_VIDEOS_LIMIT=10 npm run check:videos   # quick subset
```

Exit codes: `0` all OK, `1` dead videos found, `2` only inconclusive
results (e.g. rate limiting). A scheduled workflow
(`.github/workflows/check-videos.yml`) runs it weekly and opens/updates
a "Broken YouTube videos detected" issue listing any dead IDs.

## Analytics (optional)

No analytics load by default. To enable privacy-friendly
[GoatCounter](https://www.goatcounter.com/) stats, **Joban needs to
supply a GoatCounter site code**: create a site at goatcounter.com, then
set `VITE_GOATCOUNTER_CODE` to that code (the subdomain) at build time —
locally in `.env` (see `.env.example`), and for the live site as a
repository variable/secret consumed by the deploy workflow. Until a code
is supplied, no analytics script is loaded at all.

## Song requests

Missing a banger? Use the **Request a song** link in the app or open a
[song request issue](https://github.com/itsjobangrewal/Punjabi-Deluxe-Saloon/issues/new?template=song-request.yml).

## Future data work

Tracks have optional `year`/`era` fields in the type. Era collections use
them as they are populated; release years are curated rather than
guessed, so tracks without metadata simply won't appear in an era
collection until their year is verified.

## Attribution & takedown

Deluxe Saloon is a fan-made player. Playback streams from YouTube embeds
and Spotify previews; all music, artwork, and trademarks belong to their
respective owners. If you are a rights holder and want a track removed,
please open an issue and it will be taken down promptly.

## License

MIT — see [LICENSE](LICENSE).
