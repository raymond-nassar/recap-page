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
const IRON_MAN = 'https://www.comicbookherald.com/iron-man-reading-order/';
const span = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => first + i);

// The owner chose Option B on 2026-12-31: the Marvel NOW! 2.0 runs already in the app join the
// timeline as owner-selected run stops. Positions number every issue the guide names, in page
// order, so a dropped or reordered comic fails here rather than reading as a shorter stop. The
// same day the owner added Tony Stark's story through 2019 from the Iron Man guide; those comics
// carry no Marvel NOW! 2.0 position, which is why a stop's count can exceed its positions.
// Rows: id, year, source positions, published count, source page, placement.
export const MARVEL_NOW_2_STOPS = [
  ['avengers-by-mark-waid', 2016, span(1, 6), 6],
  ['occupy-avengers', 2016, span(8, 13), 6],
  ['great-lakes-avengers-2016', 2016, span(20, 25), 6],
  ['unworthy-thor', 2016, span(26, 30), 5],
  ['mighty-captain-marvel-before-secret-empire', 2016, span(31, 35), 5],
  ['champions-by-mark-waid', 2016, span(43, 48), 6],
  ['infamous-iron-man', 2016, [...span(49, 54), ...span(255, 260)], 12],
  ['invincible-iron-man-ironheart', 2016, span(55, 60), 11],
  ['ghost-rider-2016', 2016, span(79, 83), 5],
  ['venom-2016', 2016, span(90, 95), 6],
  ['nova-2016', 2016, span(102, 106), 5],
  ['thanos-by-jeff-lemire', 2016, [...span(113, 118), ...span(330, 334)], 11],
  ['star-lord-2016', 2016, span(119, 124), 6],
  ['thunderbolts-before-secret-empire', 2016, span(170, 172), 3],
  ['carnage-2015', 2016, span(196, 201), 6],
  ['black-panther-world-of-wakanda', 2016, span(221, 226), 6],
  ['totally-awesome-hulk-after-civil-war-ii', 2016, span(227, 232), 6],
  ['black-widow-by-mark-waid', 2016, span(239, 244), 6],
  ['scarlet-witch-2015', 2016, span(267, 270), 4],
  ['deadpool-before-secret-empire', 2016, [...span(282, 288), ...span(391, 394), 412], 12],
  ['guardians-of-the-galaxy-after-civil-war-ii', 2016, span(314, 318), 5],
  ['silver-surfer-2016', 2016, span(324, 329), 6],
  ['moon-girl-and-devil-dinosaur-2016', 2016, span(363, 374), 12],
  ['spider-man-deadpool-2016', 2016, [...span(385, 390), ...span(407, 411)], 11],
  ['doctor-strange-punisher-magic-bullets', 2016, span(495, 498), 4],
  ['rocket-raccoon-2016', 2016, span(319, 323), 5],
  ['doctor-strange-before-secret-empire', 2017, span(262, 266), 5, { beforeSecretEmpire: true }],
  ['us-avengers-before-secret-empire', 2017, span(14, 17), 4, { beforeSecretEmpire: true }],
  ['amazing-spider-man-before-secret-empire', 2017, span(177, 179), 3, { beforeSecretEmpire: true }],
  ['sam-wilson-before-secret-empire', 2017, span(514, 516), 3, { beforeSecretEmpire: true, afterRoad: true }],
  ['deadpool-the-duck', 2017, span(150, 154), 5],
  ['deadpool-vs-the-punisher', 2017, span(155, 159), 5],
  ['spider-man-miles-morales-2017', 2017, [...span(185, 187), ...span(202, 206)], 8],
  ['old-man-logan-2017', 2017, span(345, 346), 2],
  ['moon-knight-by-jeff-lemire', 2017, span(352, 356), 5],
  ['daredevil-by-charles-soule', 2017, [...span(357, 362), ...span(402, 406)], 11],
  ['doctor-strange-sorcerers-supreme', 2017, span(413, 417), 5],
  ['defenders-2017', 2017, span(431, 436), 6],
  ['iron-fist-2017', 2017, span(442, 446), 5],
  ['all-new-guardians-of-the-galaxy', 2017, [...span(447, 452), ...span(454, 459)], 12],
  ['america-2017', 2017, span(460, 465), 6],
  ['royals-2017', 2017, span(466, 470), 5],
  ['spider-men-ii', 2017, span(478, 482), 5],
  ['spectacular-spider-man-2017', 2017, span(483, 488), 6],
  ['ben-reilly-scarlet-spider', 2017, span(489, 494), 6],
  ['invincible-iron-man-search-for-tony-stark', 2017, [], 8, IRON_MAN],
  ['black-panther-and-the-crew', 2017, span(499, 504), 6],
  ['tony-stark-iron-man-before-war-of-the-realms', 2018, [], 11, IRON_MAN],
  ['tony-stark-iron-man-after-war-of-the-realms', 2019, [], 6, IRON_MAN],
];

const sourceOf = (row) => (typeof row[4] === 'string' ? row[4] : GUIDE);
const beforeSecretEmpire = (row) => row.some((value) => value?.beforeSecretEmpire);
const afterRoad = (row) => row.some((value) => value?.afterRoad);

test('the Marvel NOW! 2.0 stops sit where the placement rule puts them, in the approved order', () => {
  const selected = modernTimelineLists(catalog.lists);
  const at = (id) => selected.findIndex((entry) => entry.id === id);
  const stopIds = new Set(MARVEL_NOW_2_STOPS.map(([id]) => id));
  const secretEmpire = at('secret-empire-event');
  for (const row of MARVEL_NOW_2_STOPS) {
    const [id, year, positions, count] = row;
    const index = at(id);
    assert.ok(index >= 0, `${id} is on the timeline`);
    const entry = selected[index];
    assert.deepEqual([entry.timeline, entry.count, entry.source, entry.sourceOrigin],
      [year, count, sourceOf(row), 'Selected by raymond-nassar for Modern Timeline'], id);
    if (beforeSecretEmpire(row)) {
      // The run passes through Secret Empire, so its earlier issues read just before the event's
      // owner-approved lead-up, which stays directly before the event itself. The one exception is
      // Captain America: Sam Wilson #19 to #21, which continue Road to Secret Empire's closing #18,
      // so they read between that lead-up and the event (owner, 2026-12-31, "Option 1").
      const road = at('road-to-secret-empire');
      const between = MARVEL_NOW_2_STOPS.filter(afterRoad).map(([other]) => other);
      assert.deepEqual(selected.slice(road + 1, secretEmpire).map((other) => other.id), between,
        'only Sam Wilson #19 to #21 stand between Road to Secret Empire and the event');
      if (afterRoad(row)) {
        assert.equal(index, road + 1, `${id} reads straight after Road to Secret Empire`);
      } else {
        assert.ok(index < road, `${id} leads into Secret Empire`);
        assert.deepEqual(selected.slice(index + 1, road).filter((other) => !stopIds.has(other.id))
          .map((other) => other.id), [], `${id} reads straight into Road to Secret Empire`);
      }
    } else {
      assert.deepEqual(selected.slice(index + 1).filter((other) => !stopIds.has(other.id) && other.timeline <= year)
        .map((other) => other.id), [], `${id} is read after every earlier stop of ${year}`);
    }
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

test('Tony Stark: Iron Man #12 and #13 stay only in The War of the Realms', () => {
  const selected = modernTimelineLists(catalog.lists);
  const ids = (id) => read(`src/data/${selected.find((list) => list.id === id).file}`).items.map((item) => item.issueId);
  const realms = ids('war-of-the-realms');
  assert.ok(realms.includes(69970) && realms.includes(70797));
  assert.deepEqual([...ids('tony-stark-iron-man-before-war-of-the-realms'), ...ids('tony-stark-iron-man-after-war-of-the-realms')]
    .filter((issueId) => issueId === 69970 || issueId === 70797), []);
});
