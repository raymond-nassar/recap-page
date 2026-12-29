import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import {
  manifestEntryForMapping,
  mergePacketEntries,
  existingEntriesForPacket,
  mergePublishedRepublication,
} from '../scripts/author-cbh-packet.mjs';
import { laterReviewedIds } from './helpers/current-reading-library.mjs';

const read = (file) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
// The Emperor Doom republication raised each count by one; restoring it gives the published preimage
// whichever side of the rebuild the tree is on. Guides reviewed after the republication, such as
// Miracleman just before Moon Knight, are not part of the slot it reviewed.
const PUBLISHED_COUNTS = { 'moon-knight-reading-order': 382, 'the-55-best-marvel-comics-of-the-1980s': 188 };
const publishedManifest = () => {
  const manifest = read('src/data/curated-lists.json');
  return {
    ...manifest,
    lists: manifest.lists.filter((entry) => !laterReviewedIds.includes(entry.id)).map((entry) => (Object.hasOwn(PUBLISHED_COUNTS, entry.id)
      ? { ...entry, expect: PUBLISHED_COUNTS[entry.id] } : entry)),
  };
};
const authored = (id) => manifestEntryForMapping(read(`scripts/data/cbh-mappings/${id}.json`));

for (const [id, approved] of [['moon-knight-reading-order', 383], ['the-55-best-marvel-comics-of-the-1980s', 189]]) {
  test(`${id} republication keeps its published slot and changes only its approved count`, () => {
    const current = publishedManifest();
    const index = current.lists.findIndex((entry) => entry.id === id);
    const next = mergePublishedRepublication(current, authored(id));
    assert.equal(next.lists.findIndex((entry) => entry.id === id), index);
    const changed = next.lists.flatMap((entry, at) => (isDeepStrictEqual(entry, current.lists[at]) ? [] : [at]));
    assert.deepEqual(changed, [index]);
    assert.deepEqual(next.lists[index], { ...current.lists[index], expect: approved });
  });
}

test('the reviewed packet anchors would lose or move the republished cards', () => {
  const current = publishedManifest();
  const reinsert = (id) => {
    const { insertionAnchor } = read(`scripts/data/cbh-packets/${id}.json`);
    return mergePacketEntries(existingEntriesForPacket(current.lists, [id]), [{ id }], { [id]: insertionAnchor });
  };
  assert.throws(() => reinsert('moon-knight-reading-order'), /chronology anchor xmen-claremont is missing/);
  const moved = reinsert('the-55-best-marvel-comics-of-the-1980s')
    .findIndex((entry) => entry.id === 'the-55-best-marvel-comics-of-the-1980s');
  assert.notEqual(moved, current.lists.findIndex((entry) => entry.id === 'the-55-best-marvel-comics-of-the-1980s'));
});

test('a republication refuses a changed preimage, moved neighbors, a wrong count or an unreviewed guide', () => {
  const id = 'moon-knight-reading-order';
  const current = publishedManifest();
  const index = current.lists.findIndex((entry) => entry.id === id);
  const withList = (lists) => ({ ...current, lists });

  const edited = current.lists.map((entry, at) => (at === index ? { ...entry, name: `${entry.name}!` } : entry));
  assert.throws(() => mergePublishedRepublication(withList(edited), authored(id)), /reviewed preimage/);

  const swapped = [...current.lists];
  [swapped[index - 1], swapped[index - 2]] = [swapped[index - 2], swapped[index - 1]];
  assert.throws(() => mergePublishedRepublication(withList(swapped), authored(id)), /neighbors differ/);

  assert.throws(() => mergePublishedRepublication(current, { ...authored(id), expect: 384 }), /approved count/);
  assert.throws(() => mergePublishedRepublication(current, { ...authored(id), name: 'Moon Knight!' }),
    /beyond its count/);
  assert.throws(() => mergePublishedRepublication(current, { ...authored(id), id: 'loki-reading-order' }),
    /no reviewed republication slot/);
});
