# Playlist data fixes — notes (2026-12-19)

Scope: `src/data/playlist.ts`, `scripts/enrich-years.ts`,
`scripts/year-cache.json`, `scripts/year-data.json`, this file.
No other files were touched by this pass. `src/data/meta.ts` was read but
not edited (see "yearSource" below).

Starting point: `npm run validate` on cf524bf passed with 4 warnings —
2 duplicate-YouTube-ID pairs, 1 missing cover, 1 Spotify local-file
placeholder (all on the tracks below).

## 1. Duplicate YouTube IDs

Every ID below was verified with YouTube oEmbed
(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<id>&format=json`);
the returned titles are quoted as evidence. No ID was invented.

### #195 Bhugi vs #248 Sajjan Raazi — shared `WuHl5dZXuZc`

oEmbed for `WuHl5dZXuZc`: **"New Punjabi Songs | Satinder Sartaaj |
Sajjan Raazi | Jatinder Shah | Latest Punjabi Songs"** (Shemaroo Punjabi) —
correct for #248, wrong for #195. #195's fallback `CEbB9kdu8ng` was also
wrong: oEmbed **"GUZARISH (गुज़ारिश) - SATINDER SARTAAJ"** (T-Series).

Fix for #195 Bhugi (Jatinder Shah, Diljit Dosanjh):

- `youtubeId`: `WuHl5dZXuZc` → **`uzIyI82awsc`**, oEmbed:
  **"Buggi | Jatt & Juliet 2 | Diljit Dosanjh | Full Official Music Video |
  Releasing 28 June 2013"** (Speed Records). "Buggi"/"Bhugi" are spelling
  variants of the same Jatt & Juliet 2 track (music: Jatinder Shah).
- `fallbackYoutubeId` (`CEbB9kdu8ng`, Guzarish) removed — no verified
  second upload was found, and a wrong-song fallback is worse than none
  (the field is optional).
- `durationSec`: 313 → **156**. 313 was Sajjan Raazi's duration copied
  across; Bhugi is 2:35 (iTunes `trackTimeMillis` 155714, MusicBrainz
  length 155724 ms).

#248 Sajjan Raazi unchanged (its primary was the correct one; its fallback
`t6vm8h5BDxo` oEmbeds as "Sajjan Raazi" — Satinder Sartaaj - Topic).

### #139 Look & Lak vs #193 Look Lak — shared `pGe99vE5FpA` (and shared fallback)

These are the **same recording listed twice** (same artist Roshan Prince,
same 245s duration, title variants "Look & Lak"/"Look Lak" from the film
Sirphire, 2012), under two different Spotify track IDs/covers. There is no
second distinct song to point at, so each entry now uses a different
verified upload of the same song:

- `pGe99vE5FpA` oEmbed: **"Look Lak (Full Video) | Roshan Prince | Latest
  Punjabi Song 2017 | Speed Records"** (Speed Records).
- `fBD33u_qWNw` oEmbed: **"Sirphire - Look & Lak - Roshan Prince - Brand
  New Punjabi Songs - Full HD"** (Sirphire Punjabi).

#139 "Look & Lak" now has primary `fBD33u_qWNw` / fallback `pGe99vE5FpA`;
#193 "Look Lak" keeps primary `pGe99vE5FpA` / fallback `fBD33u_qWNw`.
(Older embeds found in web search, `se4AfpBel_Y` and `Md8lWxdmBgk`, return
empty oEmbed responses — deleted/private — so they were not used.)

**Follow-up (not done here):** ideally one of #139/#193 is removed as a
duplicate track. That changes the track count, which requires updating
`TRACK_COUNT` in `src/data/meta.ts` (outside this pass's ownership) and
renumbering expectations elsewhere, so it was left for a deliberate
decision. Same for the other same-song pair spotted while checking:
#69/#191 "Angreji Beat" (Yo Yo Honey Singh, Gippy Grewal; 218s vs 247s;
each entry's primary is the other's fallback: `wSOnIVKh6gU`/`YEf_hnXBbyI`).

### Bonus: shared fallback `49XkP7GWz3w` (#150 Ishq Na Ho Jave / #155 Ishq Tainu)

Not flagged by validate (it only checks primaries), but the same fallback
served two different Amrinder Gill songs. oEmbed `49XkP7GWz3w`:
**"ISHQ (Full Song) | AMRINDER GILL | … | Speed Records"**, matching #150's
primary `CkBFFl_-9aY` ("Ishq ( Full Video ) Amrinder Gill …"), while #155's
primary `oaZp7H1uZmk` is "Ishq Tainu : Amrinder Gill". The fallback was
removed from #155 only.

Other primary↔fallback ID overlaps exist (e.g. #10/#144 Chaska,
#22/#152, #47/#239, #58/#125 Dildarian, #140/#208) — these look like
fuzzy-search fallbacks that landed on a different track. They were **not**
changed in this pass (out of the reported scope; each needs its own
oEmbed check), but they are worth a dedicated fallback audit.

## 2. Missing cover — #239 Khoon Vich Garmi

- `cover`: `""` → **`https://i.ytimg.com/vi/r3kOnYAlZFQ/hqdefault.jpg`**
  (the oEmbed thumbnail of its own video; `r3kOnYAlZFQ` oEmbeds as
  "Khoon Vich Garmi (Official Video) | Gary Hothi Ft. Yo Yo Honey Singh |
  Jatt Soorme | Punjabi Songs", Speed Records; the image URL returns 200).
- `spotifyUrl` placeholder **left as-is**: web search found no verifiable
  Spotify track page for this song (it appears to be a local file in the
  source playlist), so no URL was invented. This remains the one validate
  warning. The `id` is likewise the `spotify:local:…` placeholder; changing
  it would break anything keyed by track id, so it was left alone too.

## 3. Canonical artist names

Normalized in `playlist.ts` (majority/internal-consistency form chosen;
distinct artists were not merged):

| Change | Tracks |
|---|---|
| `A-Kay` → `A Kay` (5 existing `A Kay` credits vs 3 `A-Kay`; both forms exist externally) | #7 The Lost Life, #90 Kuriyan Ya Maape, #237 Girl Ok |
| `Jassi Gill` → `Jassie Gill` (5 other credits) | #97 Goal |
| `Rajveer, Rap: Fateh` → `Rajveer, Fateh` | #13 Mainu Single Rehna |
| `Jazzy B, Feat. Takeover Ent` → `Jazzy B, Takeover Ent` | #153 Romeo |
| `Bilal Saeed, Dr Zeus & Young Fateh, Bilal Saeed, Dr Zeus, Young Fateh` → `Bilal Saeed, Dr Zeus, Young Fateh` (duplicated credit list) | #196 Khair Mangdi |
| `Gary Hothi ft Yo Yo Honey Singh` → `Gary Hothi, Yo Yo Honey Singh` (comma format used everywhere else) | #239 Khoon Vich Garmi |

Deliberately **not** merged: `Manj` (#171 The Pappi) vs `Manj Musik`
(#107, #238) — likely the same person, but it is a credit-name difference,
not an obvious spelling/casing variant, so it needs a human call. Single
occurrences with unusual casing (`DJ ish-N`, `Ayo HeartBeat`, `Priyanka Rj`,
`Bsy`, `ZOH`) were left as credited.

## 4. Era/year enrichment

`scripts/enrich-years.ts` looks every track up against iTunes Search,
Deezer search (+ album lookup for the date) and MusicBrainz, with
throttling (iTunes 1 call/3.05s per Apple's ~20/min guidance, MusicBrainz
1 call/1.1s with a descriptive User-Agent, Deezer 1 call/0.6s with a
403 cooldown — Deezer/Akamai intermittently 403s this IP). Candidates must
match normalized title tokens strongly and at least one credited artist in
full; variant uploads (remix/unplugged/sped-up/…), placeholder dates
(iTunes 2000-01-01) and years outside 1970–2026 are rejected/penalized;
among equally good candidates the earliest plausible year wins;
cross-source agreement (or a single exact title+artist match) is required
for high confidence. Raw candidates are cached in
`scripts/year-cache.json` (resumable; `--retry-errors` refetches failed
sources, `--offline` re-decides from cache), decisions with evidence and
provenance (`yearSource`) are in `scripts/year-data.json`, and
`--apply` writes `year` + `era` into `playlist.ts` for high-confidence
tracks only. Medium/low/unknown tracks get no year in the playlist —
a wrong year is worse than a missing one.

Result of the full run (2026-12-19, ~15.5 min for the first pass, plus a
`--retry-errors` pass that filled the MusicBrainz gaps):

- **189 / 250 high confidence (75.6%)** — `year` + `era` + `yearSource`
  written to `playlist.ts`.
- 45 medium, 1 low, 15 unknown — no year applied; best-guess
  `candidateYear` and the reason are in `scripts/year-data.json`.
- Applied years by decade: **1990s: 1, 2000s: 27, 2010s: 157, 2020s: 4**
  (61 tracks with no applied year).
- Provenance of applied years: `itunes+musicbrainz` 119, `itunes` only 65,
  `musicbrainz` only 5. Deezer contributed no applied year: Akamai
  intermittently 403s this IP, so after cooldown probing only 2/250 Deezer
  lookups succeeded (27 cached 403 errors, 221 skipped-uncached). Rerunning
  `npx tsx scripts/enrich-years.ts --retry-errors --apply` from a
  non-blocked network would fill Deezer in and may promote some mediums.
  iTunes and MusicBrainz both completed for all 250 tracks.
- Spot checks against known releases: Brown Rang 2011, Angreji Beat 2011
  (album year; film fame 2012), Blue Eyes 2013, Lungi Dance 2013,
  Dheere Dheere 2015, Wakhra Swag 2015, Backbone 2017, Prada 2018,
  Look & Lak / Look Lak 2012, Bhugi 2013, Sajjan Raazi 2016 — all as
  expected. Amplifier came out 2008 (MusicBrainz first-release) vs the
  commonly cited 2009 single/album year; same era either way.
- One applied year was caught and demoted by the same-album date-conflict
  guard: Ijazat (Falak Shabbir), which iTunes dates to 2003 on Judah while
  its instrumental twin on the same album is dated 2013 — a typo; it is
  medium-confidence now and has no applied year.
- Unknowns are mostly tracks with no clean iTunes/MusicBrainz match
  (e.g. #239 Khoon Vich Garmi, #90 Kuriyan Ya Maape, several Sharry Mann
  tracks #21/#76/#229/#233); they are listed in `year-data.json`.

### yearSource / meta.ts

At the start of this pass `Track` in `src/data/meta.ts` had
`year?: number` and `era?: string` but no `yearSource`. During the run a
parallel change added `yearSource?: string` to `Track` (not by this pass —
meta.ts was outside its ownership), so `--apply` now writes
`year` + `era` + `yearSource` for high-confidence tracks. **Coupling to
note when integrating:** the `yearSource` fields in `playlist.ts` depend on
that meta.ts addition; if it is dropped, typecheck will flag them.
Provenance for every track (including medium/low) is also in
`scripts/year-data.json`.

## 5. Validation

After all fixes:

- `npm run validate` — **passed**, 250 tracks. Warnings down from 4 to 1:
  only the #239 Spotify local-file placeholder (no verifiable Spotify
  track page exists to replace it with; see §2).
- `npm run typecheck` — **passed** (exit 0), including the new
  `scripts/enrich-years.ts` and the `year`/`era`/`yearSource` fields.
