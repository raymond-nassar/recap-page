import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createEmptyState, createList, addIssuesToList, markRead, setDeferred, listProgress,
  queuedIssueIds, listReadingProgress, migrate, exportBackup, setMainEventOnly, readingIssueIds,
  removeFromList, restoreRemovedIssue,
  mainEventIds,
} from '../src/js/lib/model.js';
import { modernTimelineLists, parseCatalog } from '../src/js/lib/catalog.js';

const load = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url)));
const catalog = load('catalog.json').lists;
const items = (id) => load(catalog.find((entry) => entry.id === id).file).items;

const runs = [
  ['avengers-disassembled-tie-ins', ['Avengers (1998)', 500, 503], ['AVENGERS FINALE 1 (2004)', 1, 1]],
  ['world-war-hulk', ['World War Hulk (2007)', 1, 5]],
  ['siege-tie-ins', ['Siege (2009)', 1, 4]],
  ['chaos-war', ['Chaos War (2010)', 1, 5]],
  ['fear-itself', ['Fear Itself (2010)', 1, 7]],
  ['avengers-vs-x-men', ['Avengers Vs. X-Men (2012)', 0, 12]],
  ['age-of-ultron', ['Age of Ultron (2013)', 1, 10]],
  ['infinity', ['Infinity (2013)', 1, 6]],
  ['original-sin', ['Original Sin (2014)', 0, 8]],
  ['axis', ['Avengers & X-Men: Axis (2014)', 1, 9]],
  ['secret-wars-2015-event-tie-ins', ['Secret Wars (2015)', 1, 9]],
  ['civil-war-ii', ['Civil War II (2016)', 0, 8]],
  ['inhumans-vs-x-men', ['Ivx (2016)', 0, 6]],
  ['monsters-unleashed', ['Monsters Unleashed (2017)', 1, 5]],
  ['secret-empire-event', ['Secret Empire (2017)', 0, 10]],
  ['infinity-countdown-wars', ['Infinity Countdown Prime (2018)', 1, 1], ['Infinity Countdown (2018)', 1, 5],
    ['Infinity Wars Prime (2018)', 1, 1], ['Infinity Wars (2018)', 1, 6]],
  ['war-of-the-realms', ['War of the Realms (2019)', 1, 6]],
  ['absolute-carnage', ['Absolute Carnage (2019)', 1, 5]],
  ['empyre', ['Empyre (2020)', 1, 6]],
  ['king-in-black', ['King in Black (2020)', 1, 5]],
  ['heroes-reborn-2021', ['Heroes Reborn (2021)', 1, 7], ['Heroes Return (2021)', 1, 1]],
  ['devils-reign', ["Devil's Reign (2021)", 1, 6]],
  ['judgment-day', ['A.X.E.: Judgment Day (2022)', 1, 6]],
  ['blood-hunt', ['Blood Hunt (2024)', 1, 5]],
  ['one-world-under-doom', ['One World Under Doom (2025)', 1, 9]],
  ['avengers-armageddon', ['Avengers: Armageddon (2026)', 1, 5]],
];

const timeline = modernTimelineLists(parseCatalog(load('catalog.json')).lists);
for (const [catalogId, ...series] of runs) {
  test(`${catalogId}: focus keeps the numbered event run in timeline order`, () => {
    assert.ok(timeline.some((entry) => entry.id === catalogId));
    const full = items(catalogId);
    const ids = full.map((item) => item.issueId);
    const expected = series.flatMap(([name, start, end]) =>
      Array.from({ length: end - start + 1 }, (_, i) => [name, String(start + i)]));
    const core = mainEventIds(catalogId, ids);
    assert.ok(core);
    assert.deepEqual(full.filter((item) => core.includes(item.issueId))
      .map((item) => [item.title.replace(/ #\d+$/, ''), String(item.number)]), expected);
    assert.equal(mainEventIds(catalogId, ids.filter((id) => id !== core.at(-1))), null);
    assert.equal(mainEventIds(catalogId, core), null);
  });
}

for (const catalogId of ['house-of-m', 'civil-war', 'secret-invasion']) {
  test(`${catalogId}: focus follows the curated main series without changing the full list`, () => {
    const full = items(catalogId);
    const core = items(`${catalogId}-essential`).map((item) => item.issueId);
    const tie = full.find((item) => !core.includes(item.issueId)).issueId;
    const original = createList(createEmptyState(), { id: 'a', name: 'Event', catalogId });
    let state = addIssuesToList(original, 'a', full).state;
    state = setDeferred(markRead(state, core[0]), 'a', tie, true);
    const focused = migrate(exportBackup(setMainEventOnly(state, 'a', true)));
    assert.deepEqual(readingIssueIds(focused.lists.a), core);
    assert.deepEqual(queuedIssueIds(focused, 'a'), core.slice(1));
    assert.deepEqual(listReadingProgress(focused, 'a'), { read: 1, total: core.length, deferred: 0, queued: core.length - 1 });
    assert.deepEqual(listProgress(focused, 'a'), { read: 1, total: full.length });
    assert.deepEqual(setMainEventOnly(focused, 'a', false).lists.a, state.lists.a);
    assert.deepEqual(readingIssueIds({ ...focused.lists.a, itemIds: [tie, core[0]] }), [tie, core[0]]);
    const edited = removeFromList(focused, 'a', core[0]);
    assert.equal(edited.lists.a.mainEventOnly, undefined);
    assert.equal(setMainEventOnly(edited, 'a', true), edited);
    const restored = restoreRemovedIssue(edited, 'a', core[0], {
      index: focused.lists.a.itemIds.indexOf(core[0]), mainEventOnly: true,
    });
    assert.deepEqual(readingIssueIds(restored.lists.a), core);
  });
}
