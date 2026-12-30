import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { compareGuideOrders, isExactGuideComic, otherGuidesForComic } from '../src/js/lib/guideDiscovery.js';
import { viewerKey } from '../src/js/lib/marvelComicsAppUrl.js';
import { parseRatedGuideIndex } from '../src/js/lib/ratedComics.js';

const row = (issueId, title = `Comic ${issueId}`) => ({ issueId, title });
const guide = (id, name = id) => ({ id, name });
const order = (id, items) => ({ id, items });
const ids = (rows) => rows.map(({ issueId }) => issueId);
const file = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url)));
const appComic = { ...row(viewerKey('12618'), 'Runaways (2015) #1'), appViewer: '12618' };

test('other guides exclude current and saved catalog memberships, not same-title editions', () => {
  const lists = [guide('z', 'Last'), guide('current', 'Same name'), guide('saved', 'Same name'),
    guide('a', 'First'), guide('different', 'Same name')];
  const index = parseRatedGuideIndex({
    version: 1,
    guides: lists.map(({ id, name }) => [id, name, []]),
    issueGuides: [[1, [0, 1, 2, 3, 4]], [appComic.issueId, [2]]],
  });
  const options = { currentGuideId: 'current', isSaved: ({ id }) => id === 'saved' };
  assert.deepEqual(otherGuidesForComic(row(1, 'Same name'), index, { lists }, options).map(({ id }) => id),
    ['a', 'z', 'different']);
  assert.deepEqual(otherGuidesForComic(appComic, index, { lists }).map(({ id }) => id), ['saved']);
  assert.deepEqual(otherGuidesForComic(row(appComic.issueId), index, { lists }), []);
  assert.deepEqual(otherGuidesForComic(row(100), index, { lists }), []);
  assert.throws(() => otherGuidesForComic(row(100), index, { lists: lists.slice(1) }), /does not match/);
  assert.throws(() => otherGuidesForComic(row(100), null, { lists }), /unavailable/);
  assert.throws(() => otherGuidesForComic(row(100), index, { lists, dropped: 1 }), /unavailable/);
  assert.equal(isExactGuideComic({ ...row(-100), placeholder: true }), false);
  assert.equal(isExactGuideComic({ ...row(100), placeholder: true }), false);
  assert.equal(isExactGuideComic({ ...row(-100), appViewer: '12618' }), false);
});

test('comparison counts distinct exact IDs, shared marks and omissions rather than rows or titles', () => {
  const first = guide('first');
  const second = { ...guide('second'), readElsewherePart: { steps: [{ kind: 'elsewhere', catalogId: 'linked' }] } };
  const firstOrder = order(first.id, [
    row(2, 'Same title'), row(1, 'Other title'), row(2), { issueId: 3 }, appComic, { ...row(-4), placeholder: true },
  ]);
  const secondOrder = { ...order(second.id, [row(1), row(4, 'Same title'), row(4), row(5), row(5), appComic]), unresolved: [{}] };
  const result = compareGuideOrders(first, firstOrder, second, secondOrder, { read: { 3: 1, 5: 1 } });
  assert.deepEqual(ids(result.shared), [1, appComic.issueId]);
  assert.deepEqual(ids(result.firstOnly.comics), [2, 3]);
  assert.deepEqual(ids(result.secondOnly.comics), [4, 5]);
  assert.deepEqual([result.firstOnly.unread, result.secondOnly.unread], [1, 1]);
  assert.deepEqual([result.firstOnly.hasGaps, result.secondOnly.hasGaps], [true, true]);
  assert.deepEqual([result.firstOnly.hasLinkedSections, result.secondOnly.hasLinkedSections], [false, true]);
});

test('an unavailable or mismatched order does not produce a zero comparison', () => {
  const first = guide('first');
  const second = guide('second');
  const empty = order(first.id, []);
  for (const unavailable of [null, order(first.id, []), order(second.id, [row('1')]), { id: second.id }]) {
    assert.throws(() => compareGuideOrders(first, empty, second, unavailable, { read: {} }), /Invalid/);
  }
  const valid = compareGuideOrders(first, empty, second, order(second.id, []), { read: {} });
  assert.deepEqual([valid.shared.length, valid.firstOnly.comics.length, valid.secondOnly.comics.length], [0, 0, 0]);
});

test('the two Secret Invasion editions count 8 shared and 28 additional distinct comics', () => {
  const first = file('secret_invasion_essential');
  const second = file('secret_invasion');
  const result = compareGuideOrders(first, first, second, second, { read: {} });
  assert.deepEqual([result.shared.length, result.firstOnly.comics.length, result.secondOnly.comics.length], [8, 0, 28]);
});

test('all exact IDs in the largest bundled pair are assigned to exactly one group', () => {
  const first = file('amazing_spider_man_reading_order_modern_marvel_era');
  const second = file('wolverine_reading_order');
  const { shared, firstOnly, secondOnly } = compareGuideOrders(first, first, second, second, { read: {} });
  const actual = [...ids(shared), ...ids(firstOnly.comics), ...ids(secondOnly.comics)];
  const expected = new Set(ids([...first.items, ...second.items].filter((item) => !item.placeholder)));
  assert.equal(actual.every((id) => expected.has(id)), true, 'the comparison contains no placeholder IDs');
  assert.equal(actual.length, expected.size);
  assert.equal(new Set(actual).size, expected.size);
  assert.equal(firstOnly.hasGaps && secondOnly.hasGaps, true);
});
