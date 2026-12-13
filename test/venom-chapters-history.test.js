import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  beforeVenomChaptersCatalogEntry, beforeVenomChaptersEntry, beforeVenomChaptersIssueIds,
  beforeVenomChaptersPayloadFileText,
} from './helpers/venom-chapters-history.mjs';

const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const KIB = 'king-in-black';
const CHAPTERS = [85648, 89764, 89765, 89766, 89767];

test('King in Black history removes exactly the Venom chapters, their count and their copy', async () => {
  const [manifest, catalog, text] = await Promise.all([
    json('src/data/curated-lists.json'), json('src/data/catalog.json'), readFile('src/data/king_in_black.json', 'utf8'),
  ]);
  const live = JSON.parse(text).items.map(({ issueId }) => issueId);
  const prior = beforeVenomChaptersIssueIds(KIB, live);
  assert.equal(prior.length, live.length - CHAPTERS.length);
  assert.ok(prior.every((id) => !CHAPTERS.includes(id)));
  assert.equal(beforeVenomChaptersIssueIds(KIB, prior), prior, 'the published vector passes through');

  const entry = beforeVenomChaptersEntry(manifest.lists.find(({ id }) => id === KIB));
  assert.equal(entry.expect, 38);
  assert.match(entry.description, /Chapters in unbranded titles such as Venom are not included\.$/);
  assert.equal(beforeVenomChaptersCatalogEntry(catalog.lists.find(({ id }) => id === KIB)).count, 38);
  assert.equal(JSON.parse(beforeVenomChaptersPayloadFileText('src/data/king_in_black.json', text)).count, 38);
});

test('King in Black history refuses a chapter that moved, went missing or was added twice', async () => {
  const live = (await json('src/data/king_in_black.json')).items.map(({ issueId }) => issueId);
  const moved = [...live];
  moved.splice(moved.indexOf(89764), 1);
  moved.splice(moved.indexOf(85648) + 1, 0, 89764);
  assert.throws(() => beforeVenomChaptersIssueIds(KIB, moved), /approved position/);
  assert.throws(() => beforeVenomChaptersIssueIds(KIB, live.filter((id) => id !== 89767)), /approved position/);
  assert.throws(() => beforeVenomChaptersIssueIds(KIB, [...live, 89767]), /approved position/);
  assert.throws(() => beforeVenomChaptersIssueIds(KIB, live.filter((id) => id !== 85649)), /remain intact/);
});

test('King in Black history refuses any other manifest change', async () => {
  const manifest = await json('src/data/curated-lists.json');
  const entry = manifest.lists.find(({ id }) => id === KIB);
  assert.throws(() => beforeVenomChaptersEntry({ ...entry, expect: 44 }), /neither the base nor the amended size/);
  assert.throws(() => beforeVenomChaptersEntry({ ...entry, timeline: 2021 }), /only the approved Venom chapters/);
});
