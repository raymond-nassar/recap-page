// Matching for Comic Vine cover addresses (#1862). Pure: no network, no file access, no key.
//
// A comic here is an exact Marvel identity the bundled data already holds, and the only thing this
// decides is whether one Comic Vine issue is that same comic beyond reasonable doubt. Anything less
// leaves the comic blank, because a wrong cover is worse than none: it tells the reader they are
// about to read something they are not.
//
// The owner chose the standard rule on 2026-12-29 ("match_rule=standard"). On the pilot of
// 2026-12-28 it accepted 206 of 209 missing covers across Fantastic Four (1961), Fantastic Four
// (1998) and Ms. Marvel (2006), and agreed on 183 of 184 comics that already had a Marvel cover in
// those volumes. Requiring an exact store date instead accepted 63, because Comic Vine rarely holds
// a store date before about 2005 and Marvel's 1960s dates are cover months, not sale days.

// Only these two addresses per comic are kept, and nothing else Comic Vine returns. That is what the
// owner's request to Comic Vine describes, so the table can say no more than the request did. The
// patterns are the app's own, so the table can hold no row the app would then drop.
import { COMIC_VINE_ORIGIN, IMAGE_TAIL, PAGE_TAIL } from '../../src/js/lib/comicVineCover.js';

export { COMIC_VINE_ORIGIN, IMAGE_TAIL, PAGE_TAIL };

const DAY = 864e5;

const IMAGE_URL = /^https:\/\/comicvine\.gamespot\.com\/a\/uploads\/scale_large\/(.+)$/;
const PAGE_URL = /^https:\/\/comicvine\.gamespot\.com\/(.+)\/$/;

export function imageTailOf(url) {
  const tail = typeof url === 'string' ? IMAGE_URL.exec(url)?.[1] : null;
  return tail && IMAGE_TAIL.test(tail) && !/(?:^|[/_-])(?:blank|default|placeholder)/i.test(tail) ? tail : null;
}

export function pageTailOf(url) {
  const tail = typeof url === 'string' ? PAGE_URL.exec(url)?.[1] : null;
  return tail && PAGE_TAIL.test(tail) ? tail : null;
}

export function calendarDay(value) {
  const day = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})(?=$|[T ])/.exec(value)?.[1] : null;
  return day && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day ? day : null;
}

const monthIndex = (day) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;

// Marvel's date is its on-sale date for modern comics and its cover month for old ones. Comic Vine's
// store date is a sale day when it has one, and its cover date is the printed cover month, which
// runs up to about three months after sale. So the two agree when the store date is within a week,
// or when the cover month falls in the same month or up to three after Marvel's date. A comic with
// no Marvel date never matches, whatever Comic Vine says.
export function datesAgree(marvelDay, storeDate, coverDate) {
  const local = calendarDay(marvelDay);
  if (!local) return false;
  const store = calendarDay(storeDate);
  if (store && Math.abs(Date.parse(store) - Date.parse(local)) <= 7 * DAY) return true;
  const cover = calendarDay(coverDate);
  if (!cover) return false;
  const months = monthIndex(cover) - monthIndex(local);
  return months >= 0 && months <= 3;
}

// "Fantastic Four (1961 - 1998)" names the volume Comic Vine calls "Fantastic Four", started 1961.
export function seriesVolume(seriesName) {
  const m = typeof seriesName === 'string'
    ? /^(.+?)\s*\((\d{4})(?:\s*-\s*(?:\d{4}|present))?\)\s*$/i.exec(seriesName.trim())
    : null;
  if (!m) return null;
  return { name: m[1].trim(), startYear: Number(m[2]) };
}

export const comparableName = (name) => String(name ?? '').toLowerCase()
  .replace(/^the\s+/, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

// Exactly one Marvel volume with the same name and start year, or nothing.
export function pickVolume(volumes, target) {
  const want = comparableName(target.name);
  const hits = (volumes ?? []).filter((v) => comparableName(v?.name) === want
    && Number(v?.start_year) === target.startYear && v?.publisher?.name === 'Marvel');
  if (hits.length === 1) return { status: 'exact', volume: hits[0] };
  return { status: hits.length ? 'ambiguous' : 'none' };
}

const issueNumber = (value) => (value == null ? '' : String(value).trim());

// Each candidate is { issueId, number, onSale }. Returns the accepted matches and the reason every
// other candidate was left blank, so a run can account for all of them.
export function matchIssues(candidates, comicVineIssues) {
  const byNumber = new Map();
  for (const issue of comicVineIssues ?? []) {
    const n = issueNumber(issue?.issue_number);
    if (!n) continue;
    if (!byNumber.has(n)) byNumber.set(n, []);
    byNumber.get(n).push(issue);
  }
  const matches = [];
  const skipped = [];
  for (const candidate of candidates) {
    const hits = byNumber.get(issueNumber(candidate.number)) ?? [];
    if (hits.length !== 1) {
      skipped.push({ issueId: candidate.issueId, reason: hits.length ? 'ambiguous-number' : 'not-found' });
      continue;
    }
    const [issue] = hits;
    if (!datesAgree(candidate.onSale, issue.store_date, issue.cover_date)) {
      skipped.push({ issueId: candidate.issueId, reason: 'dates-disagree' });
      continue;
    }
    const image = imageTailOf(issue.image?.super_url);
    const page = pageTailOf(issue.site_detail_url);
    if (!image || !page || !page.endsWith(`/4000-${issue.id}`)) {
      skipped.push({ issueId: candidate.issueId, reason: 'no-usable-address' });
      continue;
    }
    matches.push({ issueId: candidate.issueId, image, page });
  }
  return { matches, skipped };
}

// The comics a cover may be filled for: exact Marvel identities with no cover anywhere in the
// bundled data, and nothing the owner or a reviewed source chose to leave as it is. `rowsById` maps
// each issue id to every bundled row carrying it, across all lists.
export function coverCandidates(rowsById, { hasCover }) {
  const candidates = [];
  const excluded = {};
  const skip = (reason) => { excluded[reason] = (excluded[reason] ?? 0) + 1; };
  for (const [issueId, rows] of rowsById) {
    if (!Number.isSafeInteger(issueId) || issueId <= 0) { skip('not-a-marvel-issue'); continue; }
    if (rows.some(hasCover)) continue;
    // A placeholder has no issue behind it; a supplied or owner-confirmed record had its cover
    // decided by a person, including Warlock Chronicles #8, which the owner chose to show without
    // one; a refused or app-only record has no series facts to match on.
    if (rows.some((r) => r.placeholder === true)) { skip('placeholder'); continue; }
    if (rows.some((r) => r.metadataSourceKind != null || r.identityEvidenceKind != null)) { skip('curated'); continue; }
    if (rows.some((r) => r.detailsRefused === true || r.appViewer != null || r.findOnly === true)) { skip('no-details'); continue; }
    // Rows of one comic disagree only when a list carries a field another leaves empty, so each
    // fact is taken from the rows that hold it and must be the same in all of them.
    const one = (values) => {
      const set = new Set(values.filter((v) => v != null && v !== ''));
      return set.size === 1 ? [...set][0] : (set.size ? undefined : null);
    };
    const seriesName = one(rows.map((r) => r.seriesName));
    const number = one(rows.map((r) => issueNumber(r.number)));
    const onSale = one(rows.map((r) => calendarDay(r.onSale)));
    const titleYear = one(rows.map((r) => /\((\d{4})\)\s*#/.exec(r.title ?? '')?.[1] ?? null));
    if ([seriesName, number, onSale, titleYear].includes(undefined)) { skip('conflicting-rows'); continue; }
    // A Secret Wars (2015) tie-in names its series without a year, and its title carries it instead.
    const volume = seriesVolume(seriesName)
      ?? (seriesName && titleYear ? { name: seriesName.trim(), startYear: Number(titleYear) } : null);
    if (!volume || !number || !onSale) { skip('missing-series-number-or-date'); continue; }
    candidates.push({ issueId, number, onSale, seriesName, volume });
  }
  candidates.sort((a, b) => a.issueId - b.issueId);
  return { candidates, excluded };
}

// The generated module: one row per comic, the Marvel id and the two address tails, sorted by id.
export function renderModule(matches, { generatedFrom }) {
  const rows = [...matches].sort((a, b) => a.issueId - b.issueId)
    .map(({ issueId, image, page }) => `  [${issueId},${JSON.stringify(image)},${JSON.stringify(page)}],`);
  return [
    `// Generated by scripts/comic-vine-covers.mjs from ${generatedFrom}. Do not edit by hand.`,
    '// Each row is a Marvel issue id, the tail of its Comic Vine cover address and the tail of its',
    '// Comic Vine issue page. docs/DATA_PROVENANCE.md records the source, the rule and the owner approval.',
    'export const comicVineCoverRows = [',
    ...rows,
    '];',
    '',
  ].join('\n');
}
