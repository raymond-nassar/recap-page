import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relatedGuidePart, sectionalReadingRows } from '../src/js/lib/sectionalGuide.js';
import { parseCatalog } from '../src/js/lib/catalog.js';
import { parseManifest } from '../src/js/lib/curated.js';
import { relatedGuidesEntry, validateVendoredCatalog } from '../scripts/vendor-orders.mjs';
import { digestCanonicalJson } from '../scripts/lib/cbh-inventory.mjs';

const read = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const raw = read('catalog.json');
const hickmanPayload = read('hickman_x_men.json');
const swordsPayload = read('x_of_swords.json');
const hickmanIds = hickmanPayload.items.map((item) => item.issueId);
const swordsIds = swordsPayload.items.map((item) => item.issueId);
// X-Men (2019) #12, the comic the owner placed the link before.
const anchor = { catalogId: 'x-of-swords', beforePosition: 38, beforeIssueId: 79950 };
const withRelated = (relatedGuides, lists = raw.lists) => ({
  ...raw,
  lists: lists.map((entry) => (entry.id === 'hickman-x-men' ? { ...entry, relatedGuides } : entry)),
});

test('a related link sits just before the comic it was pinned to and keeps every comic', () => {
  assert.equal(hickmanIds[37], 79950);
  const part = relatedGuidePart({ issueIds: hickmanIds, links: [anchor] });
  assert.equal(part.steps.length, hickmanIds.length + 1);
  assert.deepEqual(part.steps.slice(37, 39), [
    { kind: 'guide-link', catalogId: 'x-of-swords', title: 'Open the full X of Swords reading list' },
    { kind: 'position', position: 38, localPosition: 38 },
  ]);
  const rows = sectionalReadingRows(part, hickmanPayload.items);
  assert.deepEqual([...rows.before.keys()], [79950]);
  assert.deepEqual(rows.after, []);
  assert.equal(sectionalReadingRows(part, hickmanPayload.items.slice(1)), null, 'a rearranged list shows no link');
  for (const link of [
    { ...anchor, beforeIssueId: hickmanIds[38] },
    { ...anchor, beforePosition: 39 },
    { ...anchor, beforePosition: hickmanIds.length + 1 },
    { ...anchor, catalogId: 'axis' },
    { ...anchor, extra: true },
  ]) {
    assert.throws(() => relatedGuidePart({ issueIds: hickmanIds, links: [link] }), undefined, JSON.stringify(link));
  }
});

test('the catalog keeps a list whose related link is not valid and reports the link', () => {
  const warnings = [];
  const ok = parseCatalog(withRelated({ issueIds: hickmanIds, links: [anchor] }), { warn: () => assert.fail() });
  assert.equal(ok.lists.find((entry) => entry.id === 'hickman-x-men').relatedGuidePart.steps.length, 55);
  assert.equal(ok.invalidMetadata, undefined);
  for (const relatedGuides of [
    { issueIds: hickmanIds, links: [{ ...anchor, beforePosition: 39 }] },
    { issueIds: hickmanIds.slice(1), links: [{ ...anchor, beforePosition: 37 }] },
  ]) {
    const checked = parseCatalog(withRelated(relatedGuides), { warn: (message) => warnings.push(message) });
    const hickman = checked.lists.find((entry) => entry.id === 'hickman-x-men');
    assert.equal(checked.dropped, 0);
    assert.equal(hickman.count, 54);
    assert.equal(hickman.relatedGuidePart, undefined);
    assert.deepEqual(checked.invalidMetadata, [{ id: 'hickman-x-men', field: 'relatedGuides' }]);
  }
  const without = withRelated({ issueIds: hickmanIds, links: [anchor] },
    raw.lists.filter((entry) => entry.id !== 'x-of-swords'));
  const missing = parseCatalog(without, { warn: (message) => warnings.push(message) });
  assert.equal(missing.lists.find((entry) => entry.id === 'hickman-x-men').relatedGuidePart, undefined);
  assert.equal(warnings.length, 3);
  assert.throws(() => validateVendoredCatalog(withRelated({ issueIds: hickmanIds, links: [{ ...anchor, beforePosition: 39 }] }),
    new Map(), { ownerAdditionApprovals: {} }), /hickman-x-men relatedGuides/);
});

test('a related link is built only from the reviewed comics at both ends', () => {
  const order = {
    id: 'hickman-x-men',
    relatedGuides: {
      sourceVectorDigest: digestCanonicalJson(hickmanIds),
      links: [{ ...anchor, destinationVectorDigest: digestCanonicalJson(swordsIds) }],
    },
  };
  const payloads = new Map([['hickman-x-men', hickmanPayload], ['x-of-swords', swordsPayload]]);
  assert.deepEqual(relatedGuidesEntry(order, hickmanPayload, payloads), { issueIds: hickmanIds, links: [anchor] });
  const moved = { ...hickmanPayload, items: [...hickmanPayload.items].reverse() };
  assert.throws(() => relatedGuidesEntry(order, moved, payloads), /changed since its related links/);
  const swordsMoved = { ...swordsPayload, items: swordsPayload.items.slice(1) };
  assert.throws(() => relatedGuidesEntry(order, hickmanPayload, new Map([...payloads, ['x-of-swords', swordsMoved]])),
    /x-of-swords changed/);
  const reanchored = {
    ...order,
    relatedGuides: { ...order.relatedGuides, links: [{ ...order.relatedGuides.links[0], beforePosition: 39 }] },
  };
  assert.throws(() => relatedGuidesEntry(reanchored, hickmanPayload, payloads));
});

test('the manifest accepts only a pinned, approved related link on an ordinary local list', () => {
  const manifest = read('curated-lists.json');
  const swords = manifest.lists.find((entry) => entry.id === 'x-of-swords');
  const link = { ...anchor, destinationVectorDigest: 'a'.repeat(64) };
  const hickman = {
    ...manifest.lists.find((entry) => entry.id === 'hickman-x-men'),
    relatedGuides: { sourceVectorDigest: 'b'.repeat(64), links: [link] },
  };
  const { entries, errors } = parseManifest({ lists: [swords, hickman] });
  assert.deepEqual(errors, []);
  assert.deepEqual(entries[1].relatedGuides, hickman.relatedGuides);
  for (const relatedGuides of [
    { sourceVectorDigest: 'b'.repeat(64), links: [{ ...link, catalogId: 'axis' }] },
    { sourceVectorDigest: 'b'.repeat(64), links: [{ ...link, destinationVectorDigest: 'short' }] },
    { sourceVectorDigest: 'b'.repeat(64), links: [{ ...link, beforeIssueId: undefined }] },
    { sourceVectorDigest: 'b'.repeat(64), links: [link, link] },
    { sourceVectorDigest: 'b'.repeat(64), links: [] },
    { links: [link] },
  ]) {
    assert.notDeepEqual(parseManifest({ lists: [swords, { ...hickman, relatedGuides }] }).errors, [],
      JSON.stringify(relatedGuides));
  }
  const fetched = { ...hickman, sourceFile: undefined, sourceUrl: 'https://example.com/' };
  assert.notDeepEqual(parseManifest({ lists: [swords, fetched] }).errors, []);
  assert.notDeepEqual(parseManifest({ lists: [hickman] }).errors, [], 'the linked list must exist');
  assert.notDeepEqual(parseManifest({ lists: [swords, { ...hickman, id: 'x-of-swords' }] }).errors, []);
});
