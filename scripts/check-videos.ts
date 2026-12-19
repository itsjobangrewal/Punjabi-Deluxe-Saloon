/**
 * Broken-video checker.
 *
 * Checks every track's youtubeId (and fallbackYoutubeId, when present)
 * against YouTube's oEmbed endpoint. A video that is deleted, private, or
 * has embedding disabled returns 401/403/404 from oEmbed and would fail in
 * the player, so those count as dead. Transient failures (429, 5xx,
 * network errors) are retried with backoff and, if they persist, reported
 * as inconclusive rather than dead — a rate-limited run must not page
 * anyone with a false "videos are broken" issue.
 *
 * Usage:
 *   npm run check:videos
 *   CHECK_VIDEOS_LIMIT=10 npm run check:videos   # first N videos only
 *   npm run check:videos -- --limit=10
 *
 * Env:
 *   CHECK_VIDEOS_LIMIT        Only check the first N unique videos.
 *   CHECK_VIDEOS_CONCURRENCY  Parallel requests (default 8).
 *   CHECK_VIDEOS_TIMEOUT_MS   Per-request timeout (default 10000).
 *   CHECK_VIDEOS_REPORT       Optional path to write a Markdown report
 *                             (used by the weekly GitHub Actions workflow
 *                             as the issue body).
 *
 * Exit codes: 0 = all checked videos OK, 1 = dead videos found,
 *             2 = no dead videos, but some checks were inconclusive.
 */
import fs from 'node:fs';
import process from 'node:process';
import { PUNJABI_RETRO_TRACKS } from '../src/data/playlist';

interface VideoRef {
  youtubeId: string;
  /** Human-readable references, e.g. `Hummer — Nishawn Bhullar (primary)`. */
  usedBy: string[];
}

interface CheckResult {
  ref: VideoRef;
  status: 'ok' | 'dead' | 'inconclusive';
  detail: string;
}

function parseLimit(): number | undefined {
  const arg = process.argv.find((a) => a.startsWith('--limit='));
  const raw = arg ? arg.slice('--limit='.length) : process.env.CHECK_VIDEOS_LIMIT;
  if (raw === undefined || raw === '') return undefined;
  const limit = Number.parseInt(raw, 10);
  if (!Number.isFinite(limit) || limit <= 0) {
    console.error(`check-videos: ignoring invalid limit ${JSON.stringify(raw)}`);
    return undefined;
  }
  return limit;
}

const concurrency = Math.max(
  1,
  Number.parseInt(process.env.CHECK_VIDEOS_CONCURRENCY ?? '8', 10) || 8,
);
const timeoutMs = Math.max(
  1000,
  Number.parseInt(process.env.CHECK_VIDEOS_TIMEOUT_MS ?? '10000', 10) || 10000,
);

// Collect unique video ids; a video can serve several tracks / roles.
const byId = new Map<string, VideoRef>();
for (const track of PUNJABI_RETRO_TRACKS) {
  const label = `${track.title} — ${track.artist}`;
  const entries: Array<[string | undefined, string]> = [
    [track.youtubeId, 'primary'],
    [track.fallbackYoutubeId, 'fallback'],
  ];
  for (const [youtubeId, role] of entries) {
    if (!youtubeId) continue;
    let ref = byId.get(youtubeId);
    if (!ref) {
      ref = { youtubeId, usedBy: [] };
      byId.set(youtubeId, ref);
    }
    ref.usedBy.push(`${label} (${role}, track ${track.id})`);
  }
}

const limit = parseLimit();
const refs = [...byId.values()].slice(0, limit);
console.log(
  `check-videos: checking ${refs.length} unique YouTube videos ` +
    `(${PUNJABI_RETRO_TRACKS.length} tracks, primary + fallback` +
    `${limit !== undefined ? `, limit=${limit}` : ''}, concurrency=${concurrency})…`,
);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function checkOne(ref: VideoRef): Promise<CheckResult> {
  const watchUrl = `https://www.youtube.com/watch?v=${ref.youtubeId}`;
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
  let lastDetail = 'no response';

  // Up to 3 attempts; only transient failures are retried.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(oembedUrl, {
        headers: { 'user-agent': 'Punjabi-Deluxe-Saloon check-videos (GitHub Actions)' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) {
        return { ref, status: 'ok', detail: `HTTP ${response.status}` };
      }
      if (response.status === 401 || response.status === 403 || response.status === 404) {
        return {
          ref,
          status: 'dead',
          detail: `HTTP ${response.status} (deleted, private, or embedding disabled)`,
        };
      }
      lastDetail = `HTTP ${response.status}`;
    } catch (error) {
      lastDetail = error instanceof Error ? error.message : String(error);
    }
    if (attempt < 3) await sleep(attempt * 1000);
  }
  return { ref, status: 'inconclusive', detail: lastDetail };
}

async function runPool(items: VideoRef[]): Promise<CheckResult[]> {
  const results: CheckResult[] = new Array(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await checkOne(items[index]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );
  return results;
}

const results = await runPool(refs);
const dead = results.filter((r) => r.status === 'dead');
const inconclusive = results.filter((r) => r.status === 'inconclusive');
const ok = results.length - dead.length - inconclusive.length;

for (const result of dead) {
  console.error(`DEAD  ${result.ref.youtubeId}  ${result.detail}`);
  for (const usedBy of result.ref.usedBy) console.error(`        used by: ${usedBy}`);
}
for (const result of inconclusive) {
  console.warn(`?     ${result.ref.youtubeId}  inconclusive: ${result.detail}`);
  for (const usedBy of result.ref.usedBy) console.warn(`        used by: ${usedBy}`);
}
console.log(
  `\ncheck-videos: ${ok} OK, ${dead.length} dead, ${inconclusive.length} inconclusive ` +
    `of ${results.length} checked.`,
);

const reportPath = process.env.CHECK_VIDEOS_REPORT;
if (reportPath) {
  const lines: string[] = [
    '## Broken YouTube videos',
    '',
    `The weekly checker found **${dead.length} dead video(s)** ` +
      `(${ok} OK, ${inconclusive.length} inconclusive, ${results.length} checked). ` +
      'Dead here means YouTube oEmbed returned 401/403/404: the video is deleted, ' +
      'private, or has embedding disabled, so it will not play in the player.',
    '',
  ];
  for (const result of dead) {
    lines.push(
      `- [\`${result.ref.youtubeId}\`](https://www.youtube.com/watch?v=${result.ref.youtubeId}) — ${result.detail}`,
    );
    for (const usedBy of result.ref.usedBy) lines.push(`  - used by: ${usedBy}`);
  }
  if (inconclusive.length > 0) {
    lines.push('', '### Inconclusive (transient errors, re-check manually)', '');
    for (const result of inconclusive) {
      lines.push(`- \`${result.ref.youtubeId}\` — ${result.detail}`);
    }
  }
  lines.push(
    '',
    'Fix by updating `youtubeId` / `fallbackYoutubeId` in `src/data/playlist.ts`, ' +
      'then run `npm run check:videos` to confirm.',
  );
  fs.writeFileSync(reportPath, `${lines.join('\n')}\n`);
  console.log(`check-videos: report written to ${reportPath}`);
}

if (dead.length > 0) process.exit(1);
if (inconclusive.length > 0) process.exit(2);
process.exit(0);
