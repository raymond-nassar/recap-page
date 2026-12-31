import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modernTimelineLists, parseCatalog } from '../src/js/lib/catalog.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
const catalog = parseCatalog(read('src/data/catalog.json'));
const GUIDE = 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-now-2-0/';
const span = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => first + i);

// The owner chose Option B on 2026-12-31: the Marvel NOW! 2.0 runs already in the app join the
// timeline as owner-selected run stops. Positions number every issue the guide names, in page
// order, so a dropped or reordered comic fails here rather than reading as a shorter stop.
export const MARVEL_NOW_2_STOPS = [
  ['avengers-by-mark-waid', 2016, span(1, 6)],
  ['unworthy-thor', 2016, span(26, 30)],
  ['champions-by-mark-waid', 2016, span(43, 48)],
  ['ghost-rider-2016', 2016, span(79, 83)],
  ['carnage-2015', 2016, span(196, 201)],
  // Deadpool (2015) #27 opens Secret Empire and #21 is printed twice, so neither is repeated here.
  ['deadpool-before-secret-empire', 2016, [...span(282, 288), ...span(391, 394), 412]],
  ['spider-man-deadpool-2016', 2016, [...span(385, 390), ...span(407, 411)]],
  ['deadpool-the-duck', 2017, span(150, 154)],
  ['deadpool-vs-the-punisher', 2017, span(155, 159)],
];

test('the Marvel NOW! 2.0 stops sit at the end of their years in the approved order', () => {
  const selected = modernTimelineLists(catalog.lists);
  const at = (id) => selected.findIndex((entry) => entry.id === id);
  const stopIds = new Set(MARVEL_NOW_2_STOPS.map(([id]) => id));
  for (const [id, year, positions] of MARVEL_NOW_2_STOPS) {
    const index = at(id);
    assert.ok(index >= 0, `${id} is on the timeline`);
    const entry = selected[index];
    assert.deepEqual([entry.timeline, entry.count, entry.source, entry.sourceOrigin],
      [year, positions.length, GUIDE, 'Selected by raymond-nassar for Modern Timeline'], id);
    assert.deepEqual(selected.slice(index + 1).filter((other) => !stopIds.has(other.id) && other.timeline <= year)
      .map((other) => other.id), [], `${id} is read after every earlier stop of ${year}`);
    const checklist = readFileSync(join(ROOT, 'src', 'data', 'orders', `${id}.md`), 'utf8');
    assert.deepEqual([...checklist.matchAll(/mrt:source-occurrence=(\d+)/g)].map((match) => Number(match[1])),
      positions, `${id} keeps its source positions`);
  }
  const order = MARVEL_NOW_2_STOPS.map(([id]) => at(id));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'the stops keep the approved order');
});

test('no Marvel NOW! 2.0 stop repeats a comic already on the timeline', () => {
  const selected = modernTimelineLists(catalog.lists);
  const stopIds = new Set(MARVEL_NOW_2_STOPS.map(([id]) => id));
  const owners = new Map();
  for (const list of selected) {
    for (const { issueId } of read(`src/data/${list.file}`).items) {
      if (!owners.has(issueId)) owners.set(issueId, []);
      owners.get(issueId).push(list.id);
    }
  }
  for (const id of stopIds) {
    const issueIds = read(`src/data/${selected.find((list) => list.id === id).file}`).items.map((item) => item.issueId);
    assert.equal(new Set(issueIds).size, issueIds.length, `${id} reads each comic once`);
    for (const issueId of issueIds) assert.deepEqual(owners.get(issueId), [id], `${id}: ${issueId} is read once`);
  }
});
