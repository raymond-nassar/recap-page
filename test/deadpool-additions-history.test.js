import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  beforeDeadpoolAdditionsCatalogEntry, beforeDeadpoolAdditionsEntry, beforeDeadpoolAdditionsIssueIds,
  beforeDeadpoolAdditionsPayloadText, deadpoolGuideId,
} from './helpers/deadpool-additions-history.mjs';

const fixture = JSON.parse(await readFile(new URL('./fixtures/deadpool-before-owner-additions.json', import.meta.url), 'utf8'));
const live = async (file) => readFile(new URL(`../src/data/${file}`, import.meta.url), 'utf8');
const manifestEntry = async () => JSON.parse(await live('curated-lists.json')).lists
  .find((entry) => entry.id === deadpoolGuideId);

test('the Deadpool history inverse removes exactly the approved additions', async () => {
  assert.deepEqual(beforeDeadpoolAdditionsIssueIds(fixture.composedIssueIds), fixture.issueIds);
  assert.deepEqual(beforeDeadpoolAdditionsIssueIds(fixture.issueIds), fixture.issueIds);
  const entry = beforeDeadpoolAdditionsEntry(await manifestEntry());
  assert.equal(entry.expect, 38);
  assert.ok(!Object.hasOwn(entry, 'readingNote'));
  const payload = JSON.parse(beforeDeadpoolAdditionsPayloadText(await live('deadpool_best_of.json')));
  assert.equal(payload.items.length, 38);
});

test('the Deadpool history inverse refuses anything but the approved composition', async () => {
  const moved = [...fixture.composedIssueIds];
  [moved[9], moved[10]] = [moved[10], moved[9]];
  assert.throws(() => beforeDeadpoolAdditionsIssueIds(moved), /neither the sealed nor the approved/);
  assert.throws(() => beforeDeadpoolAdditionsIssueIds([...fixture.composedIssueIds, '1']),
    /neither the sealed nor the approved/);
  assert.throws(() => beforeDeadpoolAdditionsIssueIds(fixture.issueIds.slice(1)),
    /neither the sealed nor the approved/);

  const entry = await manifestEntry();
  assert.throws(() => beforeDeadpoolAdditionsEntry({ ...entry, readingNote: `${entry.readingNote} ` }),
    /not the approved note/);
  assert.throws(() => beforeDeadpoolAdditionsEntry({ ...entry, expect: 46 }), /neither the sealed nor the composed/);
  assert.throws(() => beforeDeadpoolAdditionsEntry({ ...entry, extra: true }), /Only the approved owner additions/);
  assert.throws(() => beforeDeadpoolAdditionsEntry({ ...entry, expect: 38, readingNote: entry.readingNote }),
    /must carry no note/);
  const catalogEntry = JSON.parse(await live('catalog.json')).lists.find((item) => item.id === deadpoolGuideId);
  assert.throws(() => beforeDeadpoolAdditionsCatalogEntry({ ...catalogEntry, name: 'Other' }),
    /Only the approved owner additions/);

  const payload = JSON.parse(await live('deadpool_best_of.json'));
  payload.items[0] = { ...payload.items[0], title: 'Other' };
  assert.throws(() => beforeDeadpoolAdditionsPayloadText(JSON.stringify(payload)));
});
