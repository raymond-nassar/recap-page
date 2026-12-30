import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  coverCandidates, datesAgree, imageTailOf, matchIssues, pageTailOf, pickVolume, renderModule, seriesVolume,
} from '../scripts/lib/comic-vine-match.mjs';
import { sender } from '../scripts/comic-vine-covers.mjs';
import { COMIC_VINE_IMAGE_SOURCE, createComicVineCovers } from '../src/js/lib/comicVineCover.js';
import { comicVineCoverRows } from '../src/data/comicVineCovers.js';
import { normalizeCover } from '../src/js/lib/model.js';
import { allowedCoverUrl } from '../src/js/lib/coverHost.js';

const IMG = (tail) => `https://comicvine.gamespot.com/a/uploads/scale_large/${tail}`;
const PAGE = (slug, id) => `https://comicvine.gamespot.com/${slug}/4000-${id}/`;
const cv = (id, number, store, cover, tail = `0/4/${id}-ff.jpg`) => ({
  id, issue_number: number, store_date: store, cover_date: cover,
  image: { super_url: IMG(tail) }, site_detail_url: PAGE(`fantastic-four-${number}`, id),
});

test('dates agree on a store date within a week, or a cover month up to three months later', () => {
  assert.equal(datesAgree('2006-03-01T00:00:00+0000', '2006-03-07', null), true);
  assert.equal(datesAgree('2006-03-01', '2006-03-09', null), false);
  assert.equal(datesAgree('1974-10-01', null, '1975-01-31'), true);
  assert.equal(datesAgree('1974-10-01', null, '1975-02-28'), false);
  assert.equal(datesAgree('1974-10-01', null, '1974-09-30'), false);
  // A store date far off does not block a cover month that fits; old Marvel dates are cover months.
  assert.equal(datesAgree('2007-11-01', '2007-09-05', '2007-11-30'), true);
  assert.equal(datesAgree(null, '2006-03-01', '2006-03-01'), false);
});

test('a series name gives the volume name and start year', () => {
  assert.deepEqual(seriesVolume('Fantastic Four (1961 - 1998)'), { name: 'Fantastic Four', startYear: 1961 });
  assert.deepEqual(seriesVolume('Ultimates (2024 - Present)'), { name: 'Ultimates', startYear: 2024 });
  assert.equal(seriesVolume('Planet Hulk'), null);
});

test('a volume is picked only when exactly one Marvel volume has that name and start year', () => {
  const target = { name: 'Fantastic Four', startYear: 1961 };
  const marvel = (id, name, year) => ({ id, name, start_year: String(year), publisher: { name: 'Marvel' } });
  assert.equal(pickVolume([marvel(1, 'Fantastic Four', 1961), marvel(2, 'Fantastic Four', 1998)], target).volume.id, 1);
  assert.equal(pickVolume([marvel(1, 'Fantastic Four', 1961), marvel(3, 'The Fantastic Four', 1961)], target).status, 'ambiguous');
  assert.equal(pickVolume([{ ...marvel(4, 'Fantastic Four', 1961), publisher: { name: 'Panini' } }], target).status, 'none');
});

test('an issue matches only on one exact number with agreeing dates and usable addresses', () => {
  const candidates = [
    { issueId: 10, number: '1', onSale: '1961-11-01' },
    { issueId: 11, number: '2', onSale: '1962-01-01' },
    { issueId: 12, number: '3', onSale: '1962-03-01' },
    { issueId: 13, number: '4', onSale: '1962-05-01' },
    { issueId: 14, number: '5', onSale: '1962-07-01' },
    { issueId: 15, number: '6', onSale: '1962-09-01' },
  ];
  const issues = [
    cv(101, '1', null, '1961-11-30'),
    cv(102, '2', null, '1962-01-31'), cv(103, '2', null, '1962-01-31'),
    cv(104, '3', null, '1963-03-31'),
    cv(105, '4', null, '1962-05-31', '0/4/blank.png'),
    { ...cv(106, '5', null, '1962-07-31'), site_detail_url: PAGE('fantastic-four-5', 999) },
  ];
  const { matches, skipped } = matchIssues(candidates, issues);
  assert.deepEqual(matches, [{ issueId: 10, image: '0/4/101-ff.jpg', page: 'fantastic-four-1/4000-101' }]);
  assert.deepEqual(skipped.map((s) => [s.issueId, s.reason]), [
    [11, 'ambiguous-number'], [12, 'dates-disagree'], [13, 'no-usable-address'],
    [14, 'no-usable-address'], [15, 'not-found'],
  ]);
});

test('an address that could escape a quoted CSS url or name another host is refused', () => {
  assert.equal(imageTailOf(IMG('0/4/a"b.jpg')), null);
  assert.equal(imageTailOf(IMG('0/4/a\\b.jpg')), null);
  assert.equal(imageTailOf(IMG('0/4/a%zz.jpg')), null);
  assert.equal(imageTailOf('https://comicvine.gamespot.com.evil.example/a/uploads/scale_large/0/4/a.jpg'), null);
  assert.equal(imageTailOf('https://comicvine.gamespot.com/a/uploads/original/0/4/a.jpg'), null);
  assert.equal(imageTailOf(IMG('6/67663/6731766-1973583674-STL103767')), '6/67663/6731766-1973583674-STL103767');
  assert.equal(imageTailOf(IMG('0/4/a%20b.jpg')), '0/4/a%20b.jpg');
  assert.equal(pageTailOf('https://comicvine.gamespot.com/x/4000-1/?a=1'), null);
});

test('candidates are only never-covered Marvel issues nobody chose to leave as they are', () => {
  const row = (extra = {}) => ({ title: 'Fantastic Four (1961) #1', seriesName: 'Fantastic Four (1961 - 1998)',
    number: '1', onSale: '1961-11-01T00:00:00+0000', cover: null, ...extra });
  const rows = new Map([
    [1, [row(), row({ seriesName: null })]],
    [2, [row(), row({ cover: 'yes' })]],
    [3, [row({ metadataSourceKind: 'provider-gcd-supplement' })]],
    [4, [row({ identityEvidenceKind: 'owner-confirmed-identity' })]],
    [5, [row({ detailsRefused: true })]],
    [-6, [row({ placeholder: true })]],
    [7, [row(), row({ number: '2' })]],
    [8, [row({ onSale: null })]],
    [9, [row({ seriesName: 'Planet Hulk', title: 'Planet Hulk (2015) #1' })]],
  ]);
  const { candidates, excluded } = coverCandidates(rows, { hasCover: (r) => r.cover === 'yes' });
  assert.deepEqual(candidates.map((c) => [c.issueId, c.volume]), [
    [1, { name: 'Fantastic Four', startYear: 1961 }], [9, { name: 'Planet Hulk', startYear: 2015 }],
  ]);
  assert.deepEqual(excluded, { curated: 2, 'no-details': 1, 'not-a-marvel-issue': 1,
    'conflicting-rows': 1, 'missing-series-number-or-date': 1 });
});

test('the generated module holds only the id and the two address tails, sorted', () => {
  const text = renderModule([{ issueId: 9, image: 'a/b/c.jpg', page: 'x/4000-1' },
    { issueId: 2, image: 'd/e/f.jpg', page: 'y/4000-2' }], { generatedFrom: 'a test' });
  assert.match(text, /\[2,"d\/e\/f\.jpg","y\/4000-2"\],\n {2}\[9,"a\/b\/c\.jpg","x\/4000-1"\],/);
});

// Assembled so this file never holds a key-shaped value of its own.
const KEY = Array.from({ length: 40 }, (_, i) => '0123456789abcdef'[(i * 5 + 1) % 16]).join('');

function reply(status, body, type = 'application/json') {
  return { status, headers: new Headers({ 'content-type': type }), json: async () => body, body: null };
}

test('a request is sent once, cached with only what the match reads, and never with the key', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cv-cache-'));
  try {
    const urls = [];
    const s = sender(KEY, 5, { gapMs: 0, fetchImpl: async (url) => {
      urls.push(String(url));
      return reply(200, { status_code: 1, number_of_total_results: 1, results: [{ ...cv(7, '1', null, '1961-11-30'),
        description: 'Prose that must not be kept', name: 'Story title', volume: { id: 2045 } }] });
    } });
    const body = await s.send(dir, '/issues/', { filter: 'volume:2045' });
    assert.equal(urls.length, 1);
    assert.ok(urls[0].includes(KEY), 'the request itself carries the key');
    const [file] = readdirSync(dir);
    const saved = readFileSync(join(dir, file), 'utf8');
    assert.ok(!saved.includes(KEY));
    assert.deepEqual(Object.keys(body.results[0]).sort(),
      ['cover_date', 'id', 'image', 'issue_number', 'site_detail_url', 'store_date']);
    assert.ok(!saved.includes('Prose'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a refusal, redirect, throttle, challenge or timeout stops the run without a retry or the key', async () => {
  const cases = [
    reply(401, {}), reply(301, {}), reply(429, {}), reply(200, '<html>', 'text/html'),
    reply(200, { status_code: 107, error: 'Rate limit' }),
  ];
  for (const answer of [...cases, null]) {
    let calls = 0;
    const s = sender(KEY, 5, { gapMs: 0, fetchImpl: async () => {
      calls += 1;
      if (!answer) throw new DOMException('timed out', 'TimeoutError');
      return answer;
    } });
    await assert.rejects(s.send(tmpdir(), '/volumes/', { filter: 'name:Thor' }), (error) => {
      assert.ok(!error.message.includes(KEY));
      assert.match(error.message, /Stopped/);
      return true;
    });
    assert.equal(calls, 1);
  }
});

test('the run stops at its request cap', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cv-cache-'));
  try {
    const s = sender(KEY, 1, { gapMs: 0, fetchImpl: async () => reply(200, { status_code: 1, number_of_total_results: 0, results: [] }) });
    await s.send(dir, '/volumes/', { filter: 'name:A' });
    await assert.rejects(s.send(dir, '/volumes/', { filter: 'name:B' }), /cap of 1/);
    assert.equal(s.sent, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a bundled Comic Vine cover fills only a Marvel comic with no cover of its own', () => {
  const covers = createComicVineCovers([
    [11, '0/4/11-ff.jpg', 'fantastic-four-1/4000-111'],
    [12, '0/4/12"x.jpg', 'fantastic-four-2/4000-112'],
    [13, '0/4/13.jpg', 'fantastic-four-3/4000-113'],
    [13, '0/4/13b.jpg', 'fantastic-four-3/4000-113'],
    [-14, '0/4/14.jpg', 'fantastic-four-4/4000-114'],
  ]);
  assert.equal(covers.size, 1, 'a malformed, doubled or non-Marvel row must be dropped');
  const found = covers.lookup({ issueId: 11 }, null);
  assert.equal(found.imageUrl('detail'), 'https://comicvine.gamespot.com/a/uploads/scale_large/0/4/11-ff.jpg');
  assert.equal(found.imageUrl('portrait_incredible'), 'https://comicvine.gamespot.com/a/uploads/scale_medium/0/4/11-ff.jpg');
  assert.equal(found.pageUrl, 'https://comicvine.gamespot.com/fantastic-four-1/4000-111/');
  assert.equal(covers.lookup({ issueId: 11 }, 'https://i.annihil.us/u/prod/marvel/i/mg/a/b/c/detail.jpg'), null,
    'the comic\'s own cover must win');
  assert.equal(covers.lookup({ issueId: 12 }, null), null);
  assert.equal(covers.lookup({ issueId: 13 }, null), null);
  assert.equal(covers.lookup(null, null), null);
  assert.ok(found.imageUrl('detail').startsWith(COMIC_VINE_IMAGE_SOURCE), 'every address must sit under the path the image directive allows');
});

// Saved data, imports and comic search replies go through normalizeCover, so a Comic Vine address in
// any of them is dropped. The bundled table is the only way one reaches the screen, which is what
// keeps saved data and backups unchanged by this feature.
test('a saved or imported cover never names Comic Vine', () => {
  assert.equal(normalizeCover({ path: 'https://comicvine.gamespot.com/a/uploads/scale_large/0/4/11-ff', ext: 'jpg' }), null);
  assert.equal(allowedCoverUrl('https://comicvine.gamespot.com/a/uploads/scale_large/0/4/11-ff.jpg'), null);
});

test('the bundled table holds only rows the app keeps', () => {
  assert.ok(Array.isArray(comicVineCoverRows));
  assert.equal(createComicVineCovers(comicVineCoverRows).size, comicVineCoverRows.length);
});
