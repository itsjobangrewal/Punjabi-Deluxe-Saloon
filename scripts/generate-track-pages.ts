/**
 * Per-track share-card pages, generated at build time.
 *
 * Writes dist/track/<id>/index.html for every track. Each page carries
 * Open Graph / Twitter card metadata for that song (title, artist, cover)
 * so links shared to WhatsApp/X/etc. unfurl with the right artwork, then
 * immediately redirects human visitors to the player deep link
 * <base>?track=<id>. Crawlers read the meta tags and do not follow the
 * meta-refresh, which is exactly what we want.
 *
 * Run automatically by `npm run build` after `vite build` (dist/ must
 * already exist). Standalone: `npm run generate:track-pages`.
 *
 * Env:
 *   BASE_PATH   Site base path. Default "/Punjabi-Deluxe-Saloon/"
 *               (the GitHub Pages project site). Keep in sync with the
 *               `base` in vite.config.ts, which reads the same env var.
 *   SITE_ORIGIN Absolute origin for canonical/og:url.
 *               Default "https://itsjobangrewal.github.io".
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { PUNJABI_RETRO_TRACKS } from '../src/data/playlist';
import type { Track } from '../src/data/meta';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(repoRoot, 'dist');
const trackDir = path.join(distDir, 'track');

function normalizeBase(raw: string | undefined): string {
  let base = (raw ?? '/Punjabi-Deluxe-Saloon/').trim();
  if (!base.startsWith('/')) base = `/${base}`;
  if (!base.endsWith('/')) base = `${base}/`;
  return base;
}

const base = normalizeBase(process.env.BASE_PATH);
const origin = (process.env.SITE_ORIGIN ?? 'https://itsjobangrewal.github.io').replace(/\/$/, '');

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDuration(durationSec: number): string {
  const minutes = Math.floor(durationSec / 60);
  const seconds = Math.floor(durationSec % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function renderTrackPage(track: Track): string {
  const title = `${track.title} — ${track.artist}`;
  const description =
    `Listen to "${track.title}" by ${track.artist} (${formatDuration(track.durationSec)}) ` +
    'on Deluxe Saloon — Punjabi Retro, 2000s Punjabi bangers at a Punjab roadside saloon.';
  const canonical = `${origin}${base}track/${encodeURIComponent(track.id)}/`;
  const redirect = `${base}?track=${encodeURIComponent(track.id)}`;
  const cover = track.cover;

  const e = escapeHtml;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${e(title)} · Deluxe Saloon — Punjabi Retro</title>
    <meta name="description" content="${e(description)}" />
    <link rel="canonical" href="${e(canonical)}" />
    <meta property="og:type" content="music.song" />
    <meta property="og:site_name" content="Deluxe Saloon — Punjabi Retro" />
    <meta property="og:title" content="${e(title)}" />
    <meta property="og:description" content="${e(description)}" />
    <meta property="og:url" content="${e(canonical)}" />
    <meta property="og:image" content="${e(cover)}" />
    <meta property="og:image:alt" content="${e(`Cover art for ${title}`)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${e(title)}" />
    <meta name="twitter:description" content="${e(description)}" />
    <meta name="twitter:image" content="${e(cover)}" />
    <meta name="theme-color" content="#0a0a0a" />
    <meta http-equiv="refresh" content="0; url=${e(redirect)}" />
    <script>
      window.location.replace(${JSON.stringify(redirect)});
    </script>
  </head>
  <body>
    <p>
      Redirecting to
      <a href="${e(redirect)}">${e(title)} on Deluxe Saloon — Punjabi Retro</a>…
    </p>
  </body>
</html>
`;
}

if (!fs.existsSync(distDir)) {
  console.error(
    'generate-track-pages: dist/ does not exist — run `vite build` first (npm run build does both).',
  );
  process.exit(1);
}

// Start clean so pages for removed/renamed tracks never linger.
fs.rmSync(trackDir, { recursive: true, force: true });
fs.mkdirSync(trackDir, { recursive: true });

let written = 0;
let skipped = 0;
for (const track of PUNJABI_RETRO_TRACKS) {
  // Track ids become directory names; refuse anything path-unsafe.
  if (!/^[A-Za-z0-9_-]+$/.test(track.id)) {
    console.warn(`WARN  skipping track with unsafe id: ${JSON.stringify(track.id)} (${track.title})`);
    skipped += 1;
    continue;
  }
  const dir = path.join(trackDir, track.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), renderTrackPage(track));
  written += 1;
}

console.log(
  `generate-track-pages: wrote ${written} track share pages to dist/track/<id>/index.html` +
    (skipped > 0 ? ` (${skipped} skipped)` : '') +
    ` [base=${base}]`,
);
