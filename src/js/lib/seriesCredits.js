// Whole-volume credits: one row per issue with its writers and story artists, and the writer and
// artist filters the owner approved on 2026-12-07.
//
// List endpoints carry no credits (a probe of Generation X (1994) on 2026-12-07 found none on any
// of its 76 rows), so each row needs its own issue request. That same probe found 8 of 76 issues
// with no writer recorded and 12 with no story art, so a missing credit is ordinary data, and it
// is kept as "not recorded" rather than read as "nobody", which would let an exclusion filter
// claim an issue the excluded creator may well have made.

import { parseIssueNumber } from './sort.js';

// Story art only. Cover credits ("cover artist", "penciler (cover)"), inkers and colorists are
// left out by the owner's choice, and never stand in for a missing story artist.
const WRITER_ROLES = new Set(['writer']);
const ARTIST_ROLES = new Set(['artist', 'penciler', 'penciller']);

export const ROW_STATUS = Object.freeze({
  loaded: 'loaded',
  pending: 'pending',
  failed: 'failed',
});

export const MATCH = Object.freeze({
  match: 'match',
  excluded: 'excluded',
  unknown: 'unknown',
});

function namesFor(creators, roles) {
  const names = [];
  const seen = new Set();
  for (const creator of creators) {
    const role = String(creator?.role ?? '').trim().toLowerCase();
    if (!roles.has(role)) continue;
    const name = String(creator?.name ?? '').trim();
    const key = nameKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

export function nameKey(name) {
  return String(name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

// `null` for a role means not recorded. An empty array from the service is the same: the probe
// saw issues 63 to 70 come back with `creators: []` though each certainly had a writer.
export function creditRow(issue, status = ROW_STATUS.loaded) {
  const creators = status === ROW_STATUS.loaded && Array.isArray(issue?.creators) ? issue.creators : [];
  const writers = namesFor(creators, WRITER_ROLES);
  const artists = namesFor(creators, ARTIST_ROLES);
  return {
    issueId: Number(issue?.issueId ?? issue?.id) || null,
    number: issue?.number == null ? '' : String(issue.number),
    title: String(issue?.title ?? ''),
    writers: writers.length ? writers : null,
    artists: artists.length ? artists : null,
    status,
  };
}

// Numbered issues ascending, so "-1" sits before "0" and "1", then annuals and specials. The shared
// parser reads no sign, and Flashback Month's "-1" issues would otherwise sort as specials.
function rowNumber(row) {
  const negative = /^-\s*([0-9]+(?:\.[0-9]+)?)$/.exec(row.number.trim());
  if (negative) return { kind: 0, value: -Number(negative[1]), suffix: '' };
  return parseIssueNumber(row.number || row.title);
}

export function compareRows(a, b) {
  const na = rowNumber(a);
  const nb = rowNumber(b);
  if (na && nb) {
    if (na.kind !== nb.kind) return na.kind - nb.kind;
    if (na.value !== nb.value) return na.value - nb.value;
    if (na.suffix !== nb.suffix) return na.suffix.localeCompare(nb.suffix);
  } else if (na || nb) {
    return na ? -1 : 1;
  }
  return a.title.localeCompare(b.title) || (a.issueId ?? 0) - (b.issueId ?? 0);
}

export function sortRows(rows) {
  return [...rows].sort(compareRows);
}

// Distinct names for a field across loaded rows, sorted by name, so a filter offers only people
// this volume actually credits.
export function nameOptions(rows, field) {
  const byKey = new Map();
  for (const row of rows) {
    for (const name of row[field] ?? []) {
      const key = nameKey(name);
      if (!byKey.has(key)) byKey.set(key, name);
    }
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}

function active(filter) {
  return Boolean(filter && nameKey(filter.name) && (filter.mode === 'include' || filter.mode === 'exclude'));
}

export function hasActiveFilters(filters) {
  return active(filters?.writer) || active(filters?.artist);
}

// One condition against one field. A co-credited issue counts as made by each credited person,
// for exclusions as much as inclusions.
function check(names, filter) {
  if (!active(filter)) return MATCH.match;
  if (names == null) return MATCH.unknown;
  const wanted = nameKey(filter.name);
  const credited = names.some((n) => nameKey(n) === wanted);
  return credited === (filter.mode === 'include') ? MATCH.match : MATCH.excluded;
}

// Both conditions must hold. A condition that fails settles the row; otherwise a condition that
// cannot be checked leaves it unknown, and only rows where every active condition holds match.
// A missing art credit therefore cannot spoil a writer match while no art filter is set.
export function matchRow(row, filters = {}) {
  if (row.status !== ROW_STATUS.loaded) return hasActiveFilters(filters) ? MATCH.unknown : MATCH.match;
  const results = [check(row.writers, filters.writer), check(row.artists, filters.artist)];
  if (results.includes(MATCH.excluded)) return MATCH.excluded;
  if (results.includes(MATCH.unknown)) return MATCH.unknown;
  return MATCH.match;
}

// With no filter set every row is shown, missing credits included, which is what clearing the
// filters restores.
export function filterRows(rows, filters = {}) {
  const sorted = sortRows(rows);
  if (!hasActiveFilters(filters)) return { filtered: false, matches: sorted, unknown: [], excludedCount: 0 };
  const matches = [];
  const unknown = [];
  let excludedCount = 0;
  for (const row of sorted) {
    const result = matchRow(row, filters);
    if (result === MATCH.match) matches.push(row);
    else if (result === MATCH.unknown) unknown.push(row);
    else excludedCount += 1;
  }
  return { filtered: true, matches, unknown, excludedCount };
}

function isAbort(error) {
  return error?.name === 'AbortError';
}

// Loads the issue list and then each issue's credits, one request at a time through the API
// client, so its cache and rate limiter set the pace and a repeat load costs nothing for the
// issues already fetched. The result says plainly whether the table is whole:
//   outcome 'complete'  every issue listed and every issue's credits fetched
//   outcome 'partial'   cancelled, stopped by a service failure, the list came back short, or
//                       some issues could not be fetched; the rows loaded so far are kept
//   outcome 'failed'    the issue list itself could not be loaded
export async function loadSeriesCredits({ api, seriesId, signal, onProgress = () => {} }) {
  const rows = [];
  let list;
  onProgress({ phase: 'list', loaded: 0, total: null });
  try {
    list = await api.seriesIssuesWithStatus(seriesId, { signal });
  } catch (error) {
    return {
      outcome: isAbort(error) ? 'partial' : 'failed',
      cancelled: isAbort(error),
      listComplete: false,
      rows,
      total: null,
      failedCount: 0,
      error: isAbort(error) ? null : error,
    };
  }

  const issues = list.issues.filter((issue) => issue && issue.issueId);
  const total = issues.length;
  let failedCount = 0;
  let stopError = null;
  let cancelled = false;
  onProgress({ phase: 'credits', loaded: 0, total });

  // A miss can evict the next hit, turning a nearly warm series into a full download. Keep
  // just the credit rows before the first miss writes anything back to the cache.
  let loaded = 0;
  const keep = (index, detail) => {
    const listed = issues[index];
    rows[index] = creditRow({ ...listed, ...detail, number: detail?.number ?? listed.number });
    onProgress({ phase: 'credits', loaded: ++loaded, total });
  };
  if (api.cachedIssue) {
    for (let i = 0; i < issues.length && !signal?.aborted; i += 1) {
      try {
        const hit = await api.cachedIssue(issues[i].issueId);
        if (hit) keep(i, hit);
      } catch (error) {
        if (isAbort(error) || signal?.aborted) cancelled = true;
        else stopError = error;
        break;
      }
    }
  }

  for (let i = 0; i < issues.length && !cancelled && !stopError; i += 1) {
    const listed = issues[i];
    if (signal?.aborted) { cancelled = true; break; }
    if (rows[i]) continue;
    try {
      const detail = await api.issue(listed.issueId, { signal });
      keep(i, detail);
    } catch (error) {
      if (isAbort(error) || signal?.aborted) { cancelled = true; break; }
      if (error?.transient !== false) { stopError = error; break; }
      // A permanent failure for one issue, such as a 404, does not stop the rest.
      failedCount += 1;
      rows[i] = creditRow(listed, ROW_STATUS.failed);
      onProgress({ phase: 'credits', loaded: ++loaded, total });
    }
  }

  // Issues never reached stay in the table as pending rows, so a partial table still shows the
  // whole volume's numbering and says which issues it could not check.
  issues.forEach((listed, i) => { rows[i] ??= creditRow(listed, ROW_STATUS.pending); });

  const whole = list.complete && !cancelled && !stopError && failedCount === 0;
  return {
    outcome: whole ? 'complete' : 'partial',
    cancelled,
    listComplete: list.complete,
    rows,
    total: list.total ?? total,
    failedCount,
    error: stopError,
  };
}
