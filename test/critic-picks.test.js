import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applyCriticPicks, parseCriticPicks } from '../scripts/lib/critic-picks.mjs';

const page = { site: 'Comic Book Herald', title: 'Best', url: 'https://example.test/best/', retrieved: '2026-12-03' };

test('critic picks resolve each list to its pages and record only site, title and address', () => {
  const picks = parseCriticPicks({ pages: { best: page }, lists: { a: ['best'] } });
  assert.deepEqual([...picks], [['a', [{ site: 'Comic Book Herald', title: 'Best', url: 'https://example.test/best/' }]]]);
});

test('a malformed critic picks file fails the run rather than dropping a credit', () => {
  const cases = [
    [{ pages: { best: { ...page, url: 'http://example.test/' } }, lists: { a: ['best'] } }, /https/],
    [{ pages: { best: { ...page, title: ' Best' } }, lists: { a: ['best'] } }, /title/],
    [{ pages: { best: { ...page, title: 'Best \u2014 ever' } }, lists: { a: ['best'] } }, /dash/],
    [{ pages: { best: { ...page, retrieved: 'today' } }, lists: { a: ['best'] } }, /retrieved/],
    [{ pages: { best: page, again: page }, lists: { a: ['best', 'again'] } }, /already recorded/],
    [{ pages: { best: page }, lists: { a: ['best', 'best'] } }, /twice/],
    [{ pages: { best: page }, lists: { a: ['missing'] } }, /unknown pages: missing/],
    [{ pages: { best: page }, lists: { a: [] } }, /at least one/],
    [{ pages: { best: page, spare: { ...page, url: 'https://example.test/spare/' } }, lists: { a: ['best'] } }, /no list names: spare/],
    [{ pages: { best: page } }, /lists object/],
  ];
  for (const [raw, message] of cases) assert.throws(() => parseCriticPicks(raw), message);
});

test('applying critic picks credits only named lists, before their source, and refuses an unknown list', () => {
  const picks = parseCriticPicks({ pages: { best: page }, lists: { a: ['best'] } });
  const entries = [{ id: 'a', name: 'A', source: 's', file: 'a.json' }, { id: 'b', name: 'B', source: 's' }];
  const [a, b] = applyCriticPicks(entries, picks);
  assert.deepEqual(Object.keys(a), ['id', 'name', 'recommendedBy', 'source', 'file']);
  assert.equal(b, entries[1]);
  assert.throws(() => applyCriticPicks([entries[1]], picks), /does not have: a/);
});

test('the committed critic picks file is valid and names twenty-three lists', async () => {
  const raw = JSON.parse(await readFile(new URL('../scripts/data/critic-picks.json', import.meta.url), 'utf8'));
  assert.equal(parseCriticPicks(raw).size, 23);
});
