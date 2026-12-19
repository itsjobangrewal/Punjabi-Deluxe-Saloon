/**
 * Era/year enrichment for the playlist.
 *
 * Looks every track up (title + artist) against three free APIs and decides a
 * release year with an explicit confidence level:
 *
 *   - iTunes Search API   https://itunes.apple.com/search
 *                         (Apple documents ~20 calls/minute; we throttle to
 *                         one call per 3.05s)
 *   - Deezer search API   https://api.deezer.com/search
 *                         (throttled; search results carry no date, so the
 *                         best candidate's album is fetched for its
 *                         release_date. If Deezer answers 403 repeatedly —
 *                         Akamai blocks some IPs — a circuit breaker cools it
 *                         down for 25 tracks instead of hammering it,
 *                         and the skip is NOT cached, so a later run retries)
 *   - MusicBrainz         https://musicbrainz.org/ws/2/recording/
 *                         (1 request/second max, descriptive User-Agent, per
 *                         https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting)
 *
 * Matching / confidence:
 *   - Titles and artists are compared as normalized token sets (case,
 *     punctuation and parenthetical "(feat. …)"/"(From …)" suffixes stripped;
 *     small spelling variants tolerated via edit distance).
 *   - A candidate must match the title strongly AND at least one credited
 *     artist in full. Duration closeness is a scoring signal, not a hard
 *     gate (single vs album edits differ), except for one-word generic
 *     titles ("Dil", "Law", …) where a close duration is required for
 *     high confidence because same-title collisions are common.
 *   - Remix/unplugged/sped-up/slowed/live variants are penalized and never
 *     high-confidence on their own; karaoke/instrumental/tribute/mashup
 *     candidates are rejected outright. Placeholder dates (e.g. iTunes'
 *     2000-01-01) are rejected; years outside 1970–2026 are rejected.
 *   - Among equally good candidates the earliest plausible year wins
 *     (reissues and compilations only ever move the date later).
 *   - Cross-source agreement on the same year is high confidence. A single
 *     source can also be high confidence with an exact title+artist match.
 *     Anything weaker is medium/low and is NOT applied to the playlist.
 *
 * Outputs:
 *   - scripts/year-cache.json  raw per-source candidates, keyed by track id.
 *                              Resumable: cached tracks/sources are not
 *                              re-fetched unless --force / --retry-errors.
 *   - scripts/year-data.json   decision per track: appliedYear (high
 *                              confidence only), candidateYear, confidence,
 *                              yearSource provenance and the evidence used.
 *   - with --apply: writes `year` + `era` + `yearSource` into
 *     src/data/playlist.ts for high-confidence tracks (all three fields
 *     exist on Track in src/data/meta.ts).
 *
 * Usage:
 *   npx tsx scripts/enrich-years.ts [--apply] [--offline] [--force]
 *                                   [--retry-errors] [--limit N]
 *                                   [--only <trackId,trackId,…>]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { PUNJABI_RETRO_TRACKS } from '../src/data/playlist';
import type { Track } from '../src/data/meta';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_PATH = join(ROOT, 'scripts', 'year-cache.json');
const DATA_PATH = join(ROOT, 'scripts', 'year-data.json');
const PLAYLIST_PATH = join(ROOT, 'src', 'data', 'playlist.ts');
const USER_AGENT =
  'PunjabiDeluxeSaloon/1.0.0 (https://github.com/itsjobangrewal/Punjabi-Deluxe-Saloon; year enrichment script)';

const MIN_YEAR = 1970;
const MAX_YEAR = 2026;

/* ------------------------------------------------------------------ types */

type SourceName = 'itunes' | 'deezer' | 'musicbrainz';
type Confidence = 'high' | 'medium' | 'low' | 'unknown';

interface Candidate {
  source: SourceName;
  title: string;
  artist: string;
  /** Extra credited names (album artist, release artists) for matching. */
  extraArtists?: string;
  album?: string;
  /** ISO-ish date as returned by the source, when available. */
  date?: string;
  year?: number;
  durationSec?: number;
  url?: string;
  /** Variant markers found in the candidate title, e.g. ["remix"]. */
  variants: string[];
}

interface SourceResult {
  status: 'ok' | 'error';
  fetchedAt: string;
  error?: string;
  resultCount: number;
  candidates: Candidate[];
}

interface CacheEntry {
  title: string;
  artist: string;
  sources: Partial<Record<SourceName, SourceResult>>;
}

interface Cache {
  version: 1;
  entries: Record<string, CacheEntry>;
}

interface ScoredCandidate extends Candidate {
  score: number;
  titleScore: number;
  artistScore: number;
  durationDiffSec?: number;
  placeholderDate: boolean;
  compilation: boolean;
  accepted: boolean;
  rejectReason?: string;
}

interface Decision {
  index: number;
  id: string;
  title: string;
  artist: string;
  confidence: Confidence;
  appliedYear: number | null;
  candidateYear: number | null;
  era: string | null;
  yearSource: string | null;
  evidence: Array<{
    source: SourceName;
    year?: number;
    date?: string;
    matchedTitle: string;
    matchedArtist: string;
    album?: string;
    score: number;
    url?: string;
  }>;
  notes: string[];
}

/* ------------------------------------------------------------- text utils */

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const VARIANT_MARKERS: Array<[RegExp, string]> = [
  [/\bremix\b/, 'remix'],
  [/\bunplugged\b/, 'unplugged'],
  [/\bsped up\b/, 'sped-up'],
  [/\bslowed\b/, 'slowed'],
  [/\breverb\b/, 'reverb'],
  [/\bkaraoke\b/, 'karaoke'],
  [/\binstrumental\b/, 'instrumental'],
  [/\blive\b/, 'live'],
  [/\bacoustic\b/, 'acoustic'],
  [/\blo ?fi\b/, 'lofi'],
  [/\bmashup\b/, 'mashup'],
  [/\btribute\b/, 'tribute'],
  [/\bcover\b/, 'cover'],
  [/\bremake\b/, 'remake'],
  [/\breprise\b/, 'reprise'],
  [/\bbacking track\b/, 'backing-track'],
];
const HARD_REJECT_VARIANTS = new Set([
  'karaoke',
  'instrumental',
  'tribute',
  'mashup',
  'backing-track',
]);

function variantsOf(title: string): string[] {
  const normalized = normalizeText(title);
  return VARIANT_MARKERS.filter(([re]) => re.test(normalized)).map(([, name]) => name);
}

/** Title with parentheticals / feat. / "from …" suffixes removed. */
function coreTitle(title: string): string {
  let value = title.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  value = value.replace(/\s+-\s+.*$/, ' '); // "Song - From …", "Song - Remix"
  value = value.replace(/\b(feat\.?|featuring|ft\.?)\b.*$/i, ' ');
  return normalizeText(value);
}

function tokensOf(value: string): string[] {
  const normalized = normalizeText(value);
  // "&" became "and" in normalizeText; it carries no matching signal
  // ("Look & Lak" vs iTunes' "Look").
  return normalized ? normalized.split(' ').filter((t) => t !== 'and') : [];
}

function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return rows[a.length][b.length];
}

function tokenMatches(a: string, b: string): boolean {
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  if (longest >= 8) return editDistance(a, b) <= 2;
  if (longest >= 5) return editDistance(a, b) <= 1;
  return false;
}

/** How many tokens of `wanted` have a (fuzzy) match in `available`. */
function matchedTokenCount(wanted: string[], available: string[]): number {
  const pool = [...available];
  let matched = 0;
  for (const token of wanted) {
    const at = pool.findIndex((candidate) => tokenMatches(token, candidate));
    if (at >= 0) {
      matched++;
      pool.splice(at, 1);
    }
  }
  return matched;
}

function titleScore(trackTitle: string, candidateTitle: string): number {
  const wanted = tokensOf(coreTitle(trackTitle));
  const got = tokensOf(coreTitle(candidateTitle));
  if (wanted.length === 0 || got.length === 0) return 0;
  if (wanted.join(' ') === got.join(' ')) return 1;
  const matched = matchedTokenCount(wanted, got);
  if (matched === 0) return 0;
  const precision = matched / got.length;
  const recall = matched / wanted.length;
  let score = (2 * precision * recall) / (precision + recall);
  // Containment: "Look" (iTunes) vs "Look & Lak" (playlist) is the same song
  // when the shorter title is at least half of the longer one.
  const shorter = Math.min(wanted.length, got.length);
  const longer = Math.max(wanted.length, got.length);
  if (matched === shorter && shorter / longer >= 0.5) score = Math.max(score, 0.85);
  return score;
}

function splitArtists(artist: string): string[] {
  return artist
    .split(/,|&|\bfeat\.?\b|\bfeaturing\b|\bft\.?\b/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

function artistScore(trackArtist: string, candidate: Candidate): number {
  const credited = splitArtists(trackArtist);
  const candidateTokens = tokensOf(`${candidate.artist} ${candidate.extraArtists ?? ''}`);
  if (credited.length === 0 || candidateTokens.length === 0) return 0;
  let bestCoverage = 0;
  let fullyMatched = 0;
  for (const name of credited) {
    const nameTokens = tokensOf(name).filter((t) => t !== 'the');
    if (nameTokens.length === 0) continue;
    const coverage = matchedTokenCount(nameTokens, candidateTokens) / nameTokens.length;
    bestCoverage = Math.max(bestCoverage, coverage);
    if (coverage === 1) fullyMatched++;
  }
  return 0.7 * bestCoverage + 0.3 * (fullyMatched / credited.length);
}

/* ---------------------------------------------------------------- scoring */

function isPlaceholderDate(date?: string): boolean {
  // iTunes uses 2000-01-01 (and occasionally 1970-01-01) when the real
  // release date is unknown; the year in that case is meaningless.
  return !!date && /^(1970|2000)-01-01/.test(date);
}

function isCompilation(album?: string): boolean {
  if (!album) return false;
  return /\b(greatest hits|best of|essential|top \d+|hits collection|various artists)\b/i.test(album);
}

function scoreCandidate(track: Track, candidate: Candidate): ScoredCandidate {
  const tScore = titleScore(track.title, candidate.title);
  const aScore = artistScore(track.artist, candidate);
  const durationDiffSec =
    candidate.durationSec !== undefined
      ? Math.abs(candidate.durationSec - track.durationSec)
      : undefined;
  const durationScore =
    durationDiffSec === undefined
      ? 0.5
      : durationDiffSec <= 2
        ? 1
        : durationDiffSec <= 5
          ? 0.9
          : durationDiffSec <= 10
            ? 0.75
            : durationDiffSec <= 20
              ? 0.55
              : durationDiffSec <= 40
                ? 0.35
                : 0.15;

  const trackVariants = new Set(variantsOf(track.title));
  const extraVariants = candidate.variants.filter((v) => !trackVariants.has(v));
  let score = 0.45 * tScore + 0.35 * aScore + 0.2 * durationScore;
  if (extraVariants.length > 0) score -= 0.18;
  const compilation = isCompilation(candidate.album);
  if (compilation) score -= 0.05;

  const placeholderDate = isPlaceholderDate(candidate.date);
  let rejectReason: string | undefined;
  if (candidate.year === undefined) rejectReason = 'no release year from source';
  else if (candidate.year < MIN_YEAR || candidate.year > MAX_YEAR)
    rejectReason = `year ${candidate.year} outside ${MIN_YEAR}–${MAX_YEAR}`;
  else if (placeholderDate) rejectReason = `placeholder date ${candidate.date}`;
  else if (extraVariants.some((v) => HARD_REJECT_VARIANTS.has(v)))
    rejectReason = `variant: ${extraVariants.join(', ')}`;
  else if (tScore < 0.8) rejectReason = `title match too weak (${tScore.toFixed(2)})`;
  else if (aScore < 0.7) rejectReason = `artist match too weak (${aScore.toFixed(2)})`;

  return {
    ...candidate,
    score: Math.round(score * 1000) / 1000,
    titleScore: Math.round(tScore * 1000) / 1000,
    artistScore: Math.round(aScore * 1000) / 1000,
    durationDiffSec,
    placeholderDate,
    compilation,
    accepted: rejectReason === undefined,
    rejectReason,
  };
}

/**
 * One source's verdict: among accepted candidates that are nearly as good as
 * the best, prefer the earliest year (reissues/compilations move dates later,
 * never earlier). Variant candidates only win if nothing clean exists.
 */
function sourceVerdict(scored: ScoredCandidate[]): ScoredCandidate | undefined {
  const accepted = scored.filter((c) => c.accepted && c.year !== undefined);
  if (accepted.length === 0) return undefined;
  const clean = accepted.filter((c) => c.variants.length === 0);
  const pool = clean.length > 0 ? clean : accepted;
  const best = Math.max(...pool.map((c) => c.score));
  const nearBest = pool.filter(
    (c) => c.score >= best - 0.12 && c.titleScore >= 0.85 && c.artistScore >= 0.7,
  );
  const contenders = nearBest.length > 0 ? nearBest : pool;
  return [...contenders].sort(
    (a, b) => (a.year ?? 0) - (b.year ?? 0) || b.score - a.score,
  )[0];
}

function decide(
  track: Track,
  index: number,
  perSource: Partial<Record<SourceName, ScoredCandidate[]>>,
): Decision {
  const notes: string[] = [];
  const verdicts = (Object.keys(perSource) as SourceName[])
    .map((source) => ({ source, candidate: sourceVerdict(perSource[source] ?? []) }))
    .filter(
      (v): v is { source: SourceName; candidate: ScoredCandidate } => v.candidate !== undefined,
    );

  const evidence = verdicts.map(({ source, candidate }) => ({
    source,
    year: candidate.year,
    date: candidate.date,
    matchedTitle: candidate.title,
    matchedArtist: candidate.artist,
    album: candidate.album,
    score: candidate.score,
    url: candidate.url,
  }));

  // Same-source date conflict: the identical recording (same core title,
  // artist, album and duration) listed with years 3+ apart means that
  // source's date for it is unreliable — e.g. iTunes dates Falak Shabbir's
  // "Ijazat" on Judah to 2003 but its instrumental twin on the same album
  // to 2013 (a 2003-for-2013 typo). Cap at medium unless another source
  // corroborates the chosen year.
  const dateConflict = verdicts.some(({ source, candidate }) =>
    (perSource[source] ?? []).some(
      (other) =>
        other !== candidate &&
        other.year !== undefined &&
        candidate.year !== undefined &&
        Math.abs(other.year - candidate.year) >= 3 &&
        other.titleScore >= 0.85 &&
        other.artistScore >= 0.7 &&
        normalizeText(other.album ?? '') === normalizeText(candidate.album ?? '') &&
        other.album !== undefined &&
        other.durationSec !== undefined &&
        candidate.durationSec !== undefined &&
        Math.abs(other.durationSec - candidate.durationSec) <= 2,
    ),
  );
  if (dateConflict) {
    notes.push('same source lists this recording on the same album with conflicting years; date treated as unreliable');
  }

  const finish = (
    confidence: Confidence,
    year: number | null,
    yearSource: string | null,
  ): Decision => {
    const corroborated =
      year !== null && verdicts.filter((v) => v.candidate.year === year).length >= 2;
    const finalConfidence: Confidence =
      confidence === 'high' && dateConflict && !corroborated ? 'medium' : confidence;
    return {
      index: index + 1,
      id: track.id,
      title: track.title,
      artist: track.artist,
      confidence: finalConfidence,
      appliedYear: finalConfidence === 'high' ? year : null,
      candidateYear: year,
      era: finalConfidence === 'high' && year ? `${Math.floor(year / 10) * 10}s` : null,
      yearSource,
      evidence,
      notes,
    };
  };

  if (verdicts.length === 0) {
    notes.push('no source returned an accepted title+artist match with a plausible year');
    return finish('unknown', null, null);
  }

  const years = verdicts.map((v) => v.candidate.year as number);
  const earliest = Math.min(...years);
  const latest = Math.max(...years);
  const agreeing = verdicts.filter((v) => v.candidate.year === earliest);
  const sourceLabel = (list: typeof verdicts) =>
    list
      .map((v) => v.source)
      .sort()
      .join('+');
  const genericTitle = tokensOf(coreTitle(track.title)).length <= 1;
  const strong = (c: ScoredCandidate) =>
    c.score >= 0.82 &&
    (c.titleScore >= 0.9 ||
      (c.titleScore >= 0.85 && (c.durationDiffSec ?? 99) <= 3)) &&
    c.artistScore >= 0.85 &&
    c.variants.length === 0;

  if (verdicts.length >= 2 && earliest === latest) {
    if (
      verdicts.every((v) => v.candidate.score >= 0.7) ||
      (verdicts.some((v) => strong(v.candidate)) &&
        verdicts.every((v) => v.candidate.score >= 0.6))
    ) {
      notes.push(`${verdicts.length} sources agree on ${earliest}`);
      return finish('high', earliest, sourceLabel(verdicts));
    }
    notes.push(`sources agree on ${earliest} but match scores are weak`);
    return finish('medium', earliest, sourceLabel(verdicts));
  }

  const byYear = new Map<number, typeof verdicts>();
  for (const verdict of verdicts) {
    const year = verdict.candidate.year as number;
    byYear.set(year, [...(byYear.get(year) ?? []), verdict]);
  }
  const majority = [...byYear.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  if (majority && majority[1].length >= 2 && majority[0] !== earliest && majority[0] - earliest <= 2) {
    // Two sources agreeing beats a lone source a year or two earlier
    // (e.g. a stray MusicBrainz first-release date vs the album year
    // iTunes and Deezer both report).
    if (majority[1].every((v) => v.candidate.score >= 0.65)) {
      notes.push(
        `${majority[1].length} sources agree on ${majority[0]}; lone earlier year ${earliest} ignored`,
      );
      return finish('high', majority[0], sourceLabel(majority[1]));
    }
    notes.push(`sources mostly agree on ${majority[0]} but match scores are weak`);
    return finish('medium', majority[0], sourceLabel(majority[1]));
  }

  if (verdicts.length >= 2 && latest - earliest <= 1) {
    // Single-vs-album release straddling a year boundary; earliest wins.
    if (
      verdicts.every((v) => strong(v.candidate) || v.candidate.score >= 0.85) ||
      (verdicts.some((v) => strong(v.candidate)) &&
        verdicts.every((v) => v.candidate.score >= 0.6))
    ) {
      notes.push(`sources within a year (${years.join(', ')}); earliest taken`);
      return finish('high', earliest, sourceLabel(verdicts));
    }
    notes.push(`sources within a year (${years.join(', ')}) but matches are not strong`);
    return finish('medium', earliest, sourceLabel(verdicts));
  }

  if (verdicts.length >= 2) {
    const mb = verdicts.find((v) => v.source === 'musicbrainz');
    if (mb && mb.candidate.year === earliest && strong(mb.candidate)) {
      // MusicBrainz first-release-date is by definition the earliest release;
      // later years elsewhere are reissues.
      notes.push(
        `MusicBrainz first-release ${earliest} predates other sources (${years.join(', ')}); reissue dates ignored`,
      );
      return finish('high', earliest, sourceLabel(agreeing));
    }
    notes.push(`sources disagree (${verdicts.map((v) => `${v.source}=${v.candidate.year}`).join(', ')}); earliest kept as candidate only`);
    return finish('medium', earliest, sourceLabel(agreeing));
  }

  // Single source.
  const { source, candidate } = verdicts[0];
  if (candidate.variants.length > 0) {
    notes.push(`only a ${candidate.variants.join('/')} variant matched on ${source}`);
    return finish('medium', candidate.year ?? null, source);
  }
  if (candidate.compilation) {
    notes.push(`only match is on a compilation (${candidate.album}); date may be the compilation's`);
    return finish('medium', candidate.year ?? null, source);
  }
  if (genericTitle && (candidate.durationDiffSec === undefined || candidate.durationDiffSec > 6)) {
    notes.push(
      `one-word title with duration off by ${candidate.durationDiffSec ?? '?'}s on ${source}; same-title collision risk`,
    );
    return finish('medium', candidate.year ?? null, source);
  }
  if (strong(candidate)) {
    notes.push(`single-source exact title+artist match on ${source}`);
    return finish('high', candidate.year ?? null, source);
  }
  if (candidate.score >= 0.72 && candidate.titleScore >= 0.85) {
    notes.push(`single-source match on ${source} below the high-confidence bar`);
    return finish('medium', candidate.year ?? null, source);
  }
  notes.push(`weak single-source match on ${source}`);
  return finish('low', candidate.year ?? null, source);
}

/* --------------------------------------------------------------- fetching */

const THROTTLE_MS: Record<SourceName, number> = {
  itunes: 3050, // Apple documents ~20 calls/minute
  deezer: 600,
  musicbrainz: 1100, // MusicBrainz: max 1 request/second
};
const lastRequestAt: Record<SourceName, number> = { itunes: 0, deezer: 0, musicbrainz: 0 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function throttle(source: SourceName): Promise<void> {
  const wait = lastRequestAt[source] + THROTTLE_MS[source] - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt[source] = Date.now();
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function fetchJson(source: SourceName, url: string): Promise<unknown> {
  let lastError: Error | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    await throttle(source);
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
      if (response.ok) return (await response.json()) as unknown;
      await response.text(); // drain; body is usually an HTML error page
      lastError = new HttpError(response.status, `HTTP ${response.status}`);
      // 403 (e.g. Deezer/Akamai IP block) will not heal by retrying.
      if (response.status === 403 || response.status === 404) throw lastError;
      const retryAfter = Number(response.headers.get('retry-after'));
      await sleep(
        Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 60_000)
          : 2000 * (attempt + 1),
      );
    } catch (error) {
      if (error instanceof HttpError && (error.status === 403 || error.status === 404)) throw error;
      lastError = error instanceof Error ? error : new Error(String(error));
      await sleep(2000 * (attempt + 1));
    }
  }
  throw lastError ?? new Error('fetch failed');
}

function yearOf(date?: string): number | undefined {
  if (!date) return undefined;
  const match = /^(\d{4})/.exec(date);
  return match ? Number(match[1]) : undefined;
}

async function fetchItunes(track: Track): Promise<SourceResult> {
  const credited = splitArtists(track.artist);
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  let resultCount = 0;
  // Primary artist first; if that yields no plausible match (e.g. the first
  // credit is the composer, not the singer — "Bhugi" / Jatinder Shah), retry
  // once with the second credited artist.
  for (const artist of credited.slice(0, 2)) {
    const term = `${coreTitle(track.title)} ${artist}`.trim();
    const url =
      'https://itunes.apple.com/search?' +
      new URLSearchParams({ term, entity: 'song', limit: '25', country: 'IN' }).toString();
    const json = (await fetchJson('itunes', url)) as {
      results?: Array<Record<string, unknown>>;
    };
    const results = json.results ?? [];
    resultCount += results.length;
    for (const r of results) {
      if (typeof r.trackName !== 'string') continue;
      const candidate: Candidate = {
        source: 'itunes',
        title: String(r.trackName),
        artist: String(r.artistName ?? ''),
        extraArtists: r.collectionArtistName ? String(r.collectionArtistName) : undefined,
        album: r.collectionName ? String(r.collectionName) : undefined,
        date: r.releaseDate ? String(r.releaseDate) : undefined,
        year: yearOf(r.releaseDate ? String(r.releaseDate) : undefined),
        durationSec:
          typeof r.trackTimeMillis === 'number' ? Math.round(r.trackTimeMillis / 1000) : undefined,
        url: r.trackViewUrl ? String(r.trackViewUrl) : undefined,
        variants: variantsOf(String(r.trackName)),
      };
      const key = candidate.url ?? `${candidate.title}|${candidate.album ?? ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push(candidate);
      }
    }
    const plausible = candidates.some((c) => {
      const scored = scoreCandidate(track, c);
      return scored.titleScore >= 0.8 && scored.artistScore >= 0.7;
    });
    if (plausible) break;
  }
  return { status: 'ok', fetchedAt: new Date().toISOString(), resultCount, candidates };
}

async function fetchDeezer(track: Track): Promise<SourceResult> {
  const primaryArtist = splitArtists(track.artist)[0] ?? track.artist;
  const query = `artist:"${primaryArtist}" track:"${coreTitle(track.title)}"`;
  const url =
    'https://api.deezer.com/search?' +
    new URLSearchParams({ q: query, limit: '10' }).toString();
  const json = (await fetchJson('deezer', url)) as {
    data?: Array<Record<string, unknown>>;
  };
  const results = json.data ?? [];
  const candidates: Candidate[] = results.map((r) => {
    const artist = (r.artist ?? {}) as Record<string, unknown>;
    const album = (r.album ?? {}) as Record<string, unknown>;
    return {
      source: 'deezer' as const,
      title: String(r.title ?? ''),
      artist: String(artist.name ?? ''),
      album: album.title ? String(album.title) : undefined,
      durationSec: typeof r.duration === 'number' ? r.duration : undefined,
      url: r.link ? String(r.link) : undefined,
      variants: variantsOf(String(r.title ?? '')),
      // Stash the album id in `date`'s place until resolved below; cleared after.
      date: album.id !== undefined ? `album:${String(album.id)}` : undefined,
    };
  });
  // Deezer search carries no release date; resolve it from the album of the
  // best title+artist candidate (one extra throttled call per track).
  const scored = candidates
    .map((c) => ({ c, s: scoreCandidate(track, { ...c, year: 2000, date: undefined }) }))
    .filter(({ s }) => s.titleScore >= 0.8 && s.artistScore >= 0.7)
    .sort((a, b) => b.s.score - a.s.score);
  for (const candidate of candidates) {
    if (candidate.date?.startsWith('album:') && candidate !== scored[0]?.c) {
      candidate.date = undefined;
    }
  }
  const best = scored[0]?.c;
  if (best?.date?.startsWith('album:')) {
    const albumId = best.date.slice('album:'.length);
    const album = (await fetchJson('deezer', `https://api.deezer.com/album/${albumId}`)) as {
      release_date?: string;
    };
    best.date = album.release_date;
    best.year = yearOf(album.release_date);
  }
  return { status: 'ok', fetchedAt: new Date().toISOString(), resultCount: results.length, candidates };
}

async function fetchMusicBrainz(track: Track): Promise<SourceResult> {
  const artists = splitArtists(track.artist).slice(0, 3);
  const escape = (value: string) => value.replace(/["\\]/g, ' ');
  const artistClause = artists.map((a) => `artist:"${escape(a)}"`).join(' OR ');
  const query = `recording:"${escape(coreTitle(track.title))}" AND (${artistClause})`;
  const url =
    'https://musicbrainz.org/ws/2/recording/?' +
    new URLSearchParams({ query, fmt: 'json', limit: '10' }).toString();
  const json = (await fetchJson('musicbrainz', url)) as {
    recordings?: Array<Record<string, unknown>>;
  };
  const recordings = json.recordings ?? [];
  const candidates: Candidate[] = recordings.map((r) => {
    const credits = (r['artist-credit'] ?? []) as Array<Record<string, unknown>>;
    const releases = (r.releases ?? []) as Array<Record<string, unknown>>;
    const releaseArtists = releases.flatMap((release) =>
      ((release['artist-credit'] ?? []) as Array<Record<string, unknown>>).map((c) =>
        String(c.name ?? ''),
      ),
    );
    const firstRelease = r['first-release-date'] ? String(r['first-release-date']) : undefined;
    const releaseDates = releases
      .map((release) => (release.date ? String(release.date) : undefined))
      .filter((d): d is string => !!d)
      .sort();
    const date = firstRelease ?? releaseDates[0];
    return {
      source: 'musicbrainz' as const,
      title: String(r.title ?? ''),
      artist: credits.map((c) => String(c.name ?? '')).join(', '),
      extraArtists: releaseArtists.join(', ') || undefined,
      album: releases[0]?.title ? String(releases[0].title) : undefined,
      date,
      year: yearOf(date),
      durationSec: typeof r.length === 'number' ? Math.round(r.length / 1000) : undefined,
      url: r.id ? `https://musicbrainz.org/recording/${String(r.id)}` : undefined,
      variants: variantsOf(String(r.title ?? '')),
    };
  });
  return {
    status: 'ok',
    fetchedAt: new Date().toISOString(),
    resultCount: recordings.length,
    candidates,
  };
}

const FETCHERS: Record<SourceName, (track: Track) => Promise<SourceResult>> = {
  itunes: fetchItunes,
  deezer: fetchDeezer,
  musicbrainz: fetchMusicBrainz,
};

/** Keep the cache bounded: best candidates by score, earliest accepted kept. */
function trimCandidates(track: Track, result: SourceResult): SourceResult {
  if (result.candidates.length <= 12) return result;
  const scored = result.candidates
    .map((c) => ({ c, s: scoreCandidate(track, c) }))
    .sort((a, b) => b.s.score - a.s.score);
  const kept = scored.slice(0, 10).map(({ c }) => c);
  const earliestAccepted = scored
    .filter(({ s }) => s.accepted)
    .sort((a, b) => (a.c.year ?? 0) - (b.c.year ?? 0))
    .slice(0, 2)
    .map(({ c }) => c);
  for (const candidate of earliestAccepted) {
    if (!kept.includes(candidate)) kept.push(candidate);
  }
  return { ...result, candidates: kept };
}

/* ------------------------------------------------------------------- main */

function loadCache(): Cache {
  if (!existsSync(CACHE_PATH)) return { version: 1, entries: {} };
  const parsed = JSON.parse(readFileSync(CACHE_PATH, 'utf8')) as Cache;
  return parsed.version === 1 ? parsed : { version: 1, entries: {} };
}

function saveJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function applyToPlaylist(decisions: Decision[]): number {
  const text = readFileSync(PLAYLIST_PATH, 'utf8');
  const arrayStart = text.indexOf('= [') + 2;
  const arrayEnd = text.lastIndexOf('];');
  const tracks = JSON.parse(text.slice(arrayStart, arrayEnd + 1)) as Array<
    Record<string, unknown>
  >;
  const byId = new Map(decisions.map((d) => [d.id, d]));
  let applied = 0;
  for (const track of tracks) {
    const decision = byId.get(String(track.id));
    if (decision?.appliedYear) {
      track.year = decision.appliedYear;
      track.era = decision.era;
      track.yearSource = decision.yearSource;
      applied++;
    } else {
      delete track.year;
      delete track.era;
      delete track.yearSource;
    }
  }
  writeFileSync(
    PLAYLIST_PATH,
    text.slice(0, arrayStart) + JSON.stringify(tracks, null, 2) + text.slice(arrayEnd + 1),
  );
  return applied;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const has = (flag: string) => args.includes(flag);
  const valueOf = (flag: string) => {
    const at = args.indexOf(flag);
    return at >= 0 ? args[at + 1] : undefined;
  };
  const apply = has('--apply');
  const offline = has('--offline');
  const force = has('--force');
  const retryErrors = has('--retry-errors');
  const limit = valueOf('--limit') ? Number(valueOf('--limit')) : undefined;
  const only = valueOf('--only')?.split(',').filter(Boolean);

  let tracks = PUNJABI_RETRO_TRACKS.map((track, index) => ({ track, index }));
  if (only) tracks = tracks.filter(({ track }) => only.includes(track.id));
  if (limit) tracks = tracks.slice(0, limit);

  const cache = loadCache();
  // Circuit breaker with cooldown: repeated 403s (Deezer/Akamai blocks are
  // intermittent) skip that source for the next 25 tracks, then probe again.
  // Skipped sources stay uncached so a later run retries them.
  const consecutive403: Record<SourceName, number> = { itunes: 0, deezer: 0, musicbrainz: 0 };
  const cooldown: Record<SourceName, number> = { itunes: 0, deezer: 0, musicbrainz: 0 };
  const startedAt = Date.now();
  let fetched = 0;

  for (const [position, { track }] of tracks.entries()) {
    const entry: CacheEntry = cache.entries[track.id] ?? {
      title: track.title,
      artist: track.artist,
      sources: {},
    };
    if (entry.title !== track.title || entry.artist !== track.artist) {
      entry.title = track.title;
      entry.artist = track.artist;
      entry.sources = {};
    }
    cache.entries[track.id] = entry;

    if (!offline) {
      for (const source of Object.keys(FETCHERS) as SourceName[]) {
        const cached = entry.sources[source];
        const needsFetch =
          force || !cached || (retryErrors && cached.status !== 'ok');
        if (!needsFetch || cooldown[source] > 0) continue;
        try {
          entry.sources[source] = trimCandidates(track, await FETCHERS[source](track));
          consecutive403[source] = 0;
        } catch (error) {
          const status = error instanceof HttpError ? error.status : undefined;
          if (status === 403) {
            consecutive403[source]++;
            if (consecutive403[source] >= 3) {
              cooldown[source] = 25;
              consecutive403[source] = 0;
              console.warn(
                `[enrich-years] ${source}: 3 consecutive HTTP 403s — cooling down for 25 tracks (skipped tracks stay uncached; rerun to retry)`,
              );
              delete entry.sources[source];
              continue;
            }
          }
          entry.sources[source] = {
            status: 'error',
            fetchedAt: new Date().toISOString(),
            error: error instanceof Error ? error.message : String(error),
            resultCount: 0,
            candidates: [],
          };
        }
        fetched++;
      }
    }

    for (const source of Object.keys(cooldown) as SourceName[]) {
      if (cooldown[source] > 0) cooldown[source]--;
    }
    if ((position + 1) % 10 === 0 || position === tracks.length - 1) {
      saveJson(CACHE_PATH, cache);
      const elapsed = Math.round((Date.now() - startedAt) / 1000);
      console.log(
        `[enrich-years] ${position + 1}/${tracks.length} tracks processed (${fetched} source fetches, ${elapsed}s elapsed)`,
      );
    }
  }
  saveJson(CACHE_PATH, cache);

  const decisions = tracks.map(({ track, index }) => {
    const entry = cache.entries[track.id];
    const perSource: Partial<Record<SourceName, ScoredCandidate[]>> = {};
    for (const source of Object.keys(FETCHERS) as SourceName[]) {
      const result = entry?.sources[source];
      perSource[source] = (result?.candidates ?? []).map((c) => scoreCandidate(track, c));
      if (!result) {
        // Missing source (circuit breaker / offline with no cache).
      }
    }
    const decision = decide(track, index, perSource);
    for (const source of Object.keys(FETCHERS) as SourceName[]) {
      const result = entry?.sources[source];
      if (!result) decision.notes.push(`${source}: not fetched (skipped or no cache)`);
      else if (result.status === 'error')
        decision.notes.push(`${source}: fetch error (${result.error})`);
    }
    return decision;
  });

  const byConfidence: Record<Confidence, number> = { high: 0, medium: 0, low: 0, unknown: 0 };
  const byDecade: Record<string, number> = {};
  for (const decision of decisions) {
    byConfidence[decision.confidence]++;
    if (decision.appliedYear) {
      const decade = `${Math.floor(decision.appliedYear / 10) * 10}s`;
      byDecade[decade] = (byDecade[decade] ?? 0) + 1;
    }
  }

  saveJson(DATA_PATH, {
    generatedAt: new Date().toISOString(),
    note: 'appliedYear is set only for high-confidence decisions; candidateYear is the best guess for medium/low. yearSource is the provenance also written to playlist.ts on --apply.',
    summary: { total: decisions.length, byConfidence, appliedByDecade: byDecade },
    tracks: decisions,
  });

  console.log(
    `[enrich-years] confidence: high=${byConfidence.high} medium=${byConfidence.medium} low=${byConfidence.low} unknown=${byConfidence.unknown}`,
  );
  console.log(`[enrich-years] applied years by decade: ${JSON.stringify(byDecade)}`);

  if (apply) {
    const applied = applyToPlaylist(decisions);
    console.log(`[enrich-years] wrote year+era+yearSource for ${applied} tracks into src/data/playlist.ts`);
  }
}

await main();
