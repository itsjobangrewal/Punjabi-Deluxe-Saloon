# Deluxe Saloon — Punjabi Retro

2000s Punjabi retro bangers, presented like a Punjab roadside saloon.

**Live site:** https://itsjobangrewal.github.io/Punjabi-Deluxe-Saloon/

## Features

- Curated collection of old Punjabi Deluxe Saloon-era songs
- Volume and mute controls
- Media Session integration, so playback controls show up in your OS / lock screen
- Live tab title that reflects what is playing
- Responsive retro UI with Gurmukhi display typography
- Installable PWA manifest (add to home screen) with social share-card metadata
- Track library panel: search by title/artist, top-artist collection chips, favourites filter, recently played
- Favourites (♥) and repeat modes (off / all / one), persisted in localStorage
- Shareable deep links (`?track=<id>`) with a share button (Web Share API, clipboard fallback)
- Resume playback: last track and position are restored (cued paused) on your next visit
- Keyboard shortcuts: `Space` play/pause, `N` next, `P` previous, `M` mute, `S` shuffle, `F` favourite, `R` repeat, `Esc` close panel
- Playlist data is lazy-loaded as its own chunk; the player shell paints first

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
npm run build
npm run preview
```

Type-check, test, and validate the playlist data with:

```bash
npm run typecheck
npm test
npm run validate
```

## Analytics (optional)

No analytics load by default. To enable privacy-friendly
[GoatCounter](https://www.goatcounter.com/) stats, set
`VITE_GOATCOUNTER_CODE` to your GoatCounter site code at build time
(see `.env.example`).

## Song requests

Missing a banger? Use the **Request a song** link in the app or open a
[song request issue](https://github.com/itsjobangrewal/Punjabi-Deluxe-Saloon/issues/new?template=song-request.yml).

## Future data work

Tracks have optional `year`/`era` fields in the type, but they are not
populated yet — era collections (2000s vs 2010s) will come once real
release years are curated for the playlist rather than guessed.

## Attribution & takedown

Deluxe Saloon is a fan-made player. Playback streams from YouTube embeds
and Spotify previews; all music, artwork, and trademarks belong to their
respective owners. If you are a rights holder and want a track removed,
please open an issue and it will be taken down promptly.

## License

MIT — see [LICENSE](LICENSE).
