// Whole-volume credits table and its writer and artist filters. Fixtures mirror what a probe of
// Generation X (1994) returned on 2026-12-07: no credits on list rows, some issues with an empty
// creators array, some with a writer but no story art, and a "-1" issue in the numbering.

import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, MarvelApi } from '../src/js/api.js';
import {
  MATCH, ROW_STATUS, creditRow, filterRows, loadSeriesCredits, matchRow, nameOptions, sortRows,
} from '../src/js/lib/seriesCredits.js';

const W = (name) => ({ name, role: 'writer' });
const P = (name) => ({ name, role: 'penciler' });
const C = (name) => ({ name, role: 'cover artist' });

const row = (number, creators) => creditRow({ issueId: 1000 + Number(number), number, title: `X-Force (1991) #${number}`, creators });

test('a row records writers and story artists only, and a missing credit stays unrecorded', () => {
  const r = creditRow({ issueId: 7, number: '7', title: 'T', creators: [W('Scott Lobdell'), P('Chris Bachalo'), C('Joe Madureira'), { name: 'Mark Buckingham', role: 'inker' }, { name: 'Steve Buccellato', role: 'colorist' }, { name: 'Andy Kubert', role: 'penciler (cover)' }] });
  assert.deepEqual(r.writers, ['Scott Lobdell']);
  assert.deepEqual(r.artists, ['Chris Bachalo']);

  const empty = creditRow({ issueId: 63, number: '63', title: 'T', creators: [] });
  assert.equal(empty.writers, null);
  assert.equal(empty.artists, null);

  const coverOnly = creditRow({ issueId: 71, number: '71', title: 'T', creators: [W('Jay Faerber'), C('Terry Dodson')] });
  assert.deepEqual(coverOnly.writers, ['Jay Faerber']);
  assert.equal(coverOnly.artists, null, 'a cover credit never stands in for the story artist');
});

test('rows sort by issue number with -1 before 0 and 1', () => {
  const sorted = sortRows([row('10', []), row('2', []), row('-1', []), row('1', []), row('0', [])]);
  assert.deepEqual(sorted.map((r) => r.number), ['-1', '0', '1', '2', '10']);
});

test('an include filter matches every credited co-writer', () => {
  const r = row('38', [W('Fabian Nicieza'), W('Jeph Loeb'), P('Greg Capullo')]);
  assert.equal(matchRow(r, { writer: { name: 'fabian nicieza', mode: 'include' } }), MATCH.match);
  assert.equal(matchRow(r, { writer: { name: 'Rob Liefeld', mode: 'include' } }), MATCH.excluded);
});

test('an exclude filter removes an issue the excluded writer co-wrote', () => {
  const r = row('44', [W('Fabian Nicieza'), W('Jeph Loeb')]);
  assert.equal(matchRow(r, { writer: { name: 'Jeph Loeb', mode: 'exclude' } }), MATCH.excluded);
});

test('a missing credit is unknown under a filter on that field, never a match for an exclusion', () => {
  const r = row('63', []);
  assert.equal(matchRow(r, { writer: { name: 'Jeph Loeb', mode: 'exclude' } }), MATCH.unknown);
  assert.equal(matchRow(r, { artist: { name: 'Chris Bachalo', mode: 'include' } }), MATCH.unknown);
});

test('a missing art credit does not spoil a writer match when no art filter is set', () => {
  const r = row('71', [W('Scott Lobdell'), C('Terry Dodson')]);
  assert.equal(matchRow(r, { writer: { name: 'Scott Lobdell', mode: 'include' } }), MATCH.match);
  assert.equal(matchRow(r, { writer: { name: 'Scott Lobdell', mode: 'include' }, artist: { name: '', mode: 'include' } }), MATCH.match);
});

test('with both filters set both must hold, and a failing condition settles the row', () => {
  const both = { writer: { name: 'Scott Lobdell', mode: 'include' }, artist: { name: 'Chris Bachalo', mode: 'include' } };
  assert.equal(matchRow(row('1', [W('Scott Lobdell'), P('Chris Bachalo')]), both), MATCH.match);
  assert.equal(matchRow(row('2', [W('Scott Lobdell'), P('Tom Grummett')]), both), MATCH.excluded);
  assert.equal(matchRow(row('3', [W('Scott Lobdell')]), both), MATCH.unknown);
  assert.equal(matchRow(row('4', [P('Chris Bachalo')]), both), MATCH.unknown);
  assert.equal(matchRow(row('5', [W('Larry Hama')]), both), MATCH.excluded, 'a failed writer check excludes even with art unrecorded');
});

test('filtering keeps unknown rows apart from matches, and clearing restores the whole table', () => {
  const rows = [row('3', [W('Scott Lobdell'), P('Chris Bachalo')]), row('1', [W('Scott Lobdell')]), row('2', []), row('4', [W('Jeph Loeb'), P('Chris Bachalo')])];
  const on = filterRows(rows, { artist: { name: 'Chris Bachalo', mode: 'include' } });
  assert.equal(on.filtered, true);
  assert.deepEqual(on.matches.map((r) => r.number), ['3', '4']);
  assert.deepEqual(on.unknown.map((r) => r.number), ['1', '2']);
  assert.equal(on.excludedCount, 0);

  const off = filterRows(rows, { writer: { name: '', mode: 'include' }, artist: null });
  assert.equal(off.filtered, false);
  assert.deepEqual(off.matches.map((r) => r.number), ['1', '2', '3', '4']);
  assert.deepEqual(off.unknown, []);
});

test('a row whose credits never loaded is unknown under any filter and shown when unfiltered', () => {
  const pending = creditRow({ issueId: 9, number: '9', title: 'T', creators: [W('Jeph Loeb')] }, ROW_STATUS.pending);
  assert.equal(pending.writers, null);
  assert.equal(matchRow(pending, { writer: { name: 'Jeph Loeb', mode: 'exclude' } }), MATCH.unknown);
  assert.equal(matchRow(pending, {}), MATCH.match);
});

test('filter choices list each credited person once, ignoring case', () => {
  const rows = [row('1', [W('Scott Lobdell'), P('Chris Bachalo')]), row('2', [W('scott lobdell'), W('Fabian Nicieza')])];
  assert.deepEqual(nameOptions(rows, 'writers'), ['Fabian Nicieza', 'Scott Lobdell']);
  assert.deepEqual(nameOptions(rows, 'artists'), ['Chris Bachalo']);
});

// A stand-in for the API client: one list call, then one call per issue, counted.
function fakeApi({ list, details, fail = {} }) {
  const calls = [];
  return {
    calls,
    async seriesIssuesWithStatus(id, { signal } = {}) {
      calls.push(['list', id]);
      if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      if (list instanceof Error) throw list;
      return list;
    },
    async issue(id, { signal } = {}) {
      calls.push(['issue', id]);
      if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      if (fail[id]) throw fail[id];
      return { issueId: id, number: details[id].number, title: `T #${details[id].number}`, creators: details[id].creators };
    },
  };
}

const listed = (ids) => ids.map((id) => ({ issueId: id, number: String(id), title: `T #${id}`, creators: null }));
const details = { 1: { number: '1', creators: [W('A')] }, 2: { number: '2', creators: [] }, 3: { number: '3', creators: [W('B'), P('C')] } };

test('a full load fetches every issue once and reports a complete table with progress', async () => {
  const api = fakeApi({ list: { issues: listed([3, 2, 1]), total: 3, complete: true }, details });
  const progress = [];
  const result = await loadSeriesCredits({ api, seriesId: 6256, onProgress: (p) => progress.push(p) });
  assert.equal(result.outcome, 'complete');
  assert.equal(result.rows.length, 3);
  assert.equal(api.calls.filter(([k]) => k === 'issue').length, 3);
  assert.deepEqual(progress.at(-1), { phase: 'credits', loaded: 3, total: 3 });
  assert.equal(result.rows.find((r) => r.issueId === 2).writers, null);
});

test('a short issue list makes the table partial even when every listed issue loads', async () => {
  const api = fakeApi({ list: { issues: listed([1, 2]), total: 3, complete: false }, details });
  const result = await loadSeriesCredits({ api, seriesId: 1 });
  assert.equal(result.outcome, 'partial');
  assert.equal(result.listComplete, false);
  assert.equal(result.total, 3);
});

test('a missing issue is marked failed and the rest still load, leaving the table partial', async () => {
  const api = fakeApi({ list: { issues: listed([1, 2, 3]), total: 3, complete: true }, details, fail: { 2: new ApiError('gone', 404, false) } });
  const result = await loadSeriesCredits({ api, seriesId: 1 });
  assert.equal(result.outcome, 'partial');
  assert.equal(result.failedCount, 1);
  assert.deepEqual(result.rows.map((r) => r.status), [ROW_STATUS.loaded, ROW_STATUS.failed, ROW_STATUS.loaded]);
});

test('a service failure stops the load, keeps what loaded, and leaves the rest pending', async () => {
  const api = fakeApi({ list: { issues: listed([1, 2, 3]), total: 3, complete: true }, details, fail: { 2: new ApiError('busy', 503, true) } });
  const result = await loadSeriesCredits({ api, seriesId: 1 });
  assert.equal(result.outcome, 'partial');
  assert.equal(result.error.status, 503);
  assert.deepEqual(result.rows.map((r) => r.status), [ROW_STATUS.loaded, ROW_STATUS.pending, ROW_STATUS.pending]);
  assert.equal(api.calls.filter(([k]) => k === 'issue').length, 2, 'nothing is requested after the stop');
});

test('cancelling keeps the loaded rows and labels the table partial', async () => {
  const controller = new AbortController();
  const api = fakeApi({ list: { issues: listed([1, 2, 3]), total: 3, complete: true }, details });
  const result = await loadSeriesCredits({
    api, seriesId: 1, signal: controller.signal,
    onProgress: (p) => { if (p.phase === 'credits' && p.loaded === 1) controller.abort(); },
  });
  assert.equal(result.outcome, 'partial');
  assert.equal(result.cancelled, true);
  assert.deepEqual(result.rows.map((r) => r.status), [ROW_STATUS.loaded, ROW_STATUS.pending, ROW_STATUS.pending]);
});

test('a list that cannot load fails the whole table', async () => {
  const api = fakeApi({ list: new ApiError('down', 503, true), details });
  const result = await loadSeriesCredits({ api, seriesId: 1 });
  assert.equal(result.outcome, 'failed');
  assert.equal(result.rows.length, 0);
});

function pagedApi(responses) {
  const api = new MarvelApi();
  api.get = async () => responses.shift();
  return api;
}

test('a missing first comic cannot evict later credits before the table reads them', async () => {
  const cached = new Map([['/issues/2', { id: 2, creators: [W('Saved')] }]]);
  const calls = [];
  const api = new MarvelApi({
    cache: { get: (path) => cached.get(path), set: () => cached.clear() },
    fetch: async (url) => {
      calls.push(new URL(url).pathname);
      return Response.json({ id: 1, creators: [W('Fresh')] });
    },
  });
  api.seriesIssuesWithStatus = async () => ({ issues: listed([1, 2]), complete: true });
  const result = await loadSeriesCredits({ api, seriesId: 1 });
  assert.equal(result.outcome, 'complete');
  assert.equal(calls.length, 1);
  assert.deepEqual(result.rows.map((r) => [r.issueId, r.writers]), [[1, ['Fresh']], [2, ['Saved']]]);
});

test('series paging reports whether the list is whole', async () => {
  const whole = await pagedApi([{ items: [{ id: 1 }, { id: 2 }], total: 2, has_next: false }]).seriesIssuesWithStatus(5);
  assert.equal(whole.complete, true);
  assert.equal(whole.issues.length, 2);

  const short = await pagedApi([{ items: [{ id: 1 }], total: 3, has_next: false }]).seriesIssuesWithStatus(5);
  assert.equal(short.complete, false, 'the service said three and sent one');

  const capped = await pagedApi([{ items: [{ id: 1 }], total: 5, has_next: true }]).pagesWithStatus('/series/5/issues', { maxPages: 1 });
  assert.equal(capped.complete, false, 'the page guard stopped it');
  assert.equal(capped.items.length, 1);
});
