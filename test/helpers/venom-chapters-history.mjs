import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { eventChapterDescriptionLayer } from '../../scripts/lib/description-revisions.mjs';
import { beforeCbh20CatalogEntry, beforeCbh20IssueIds, beforeCbh20ManifestEntry } from './cbh-20-essentials-history.mjs';

// #1815 added Venom chapters to two shipped events after every review that binds the library was
// signed: Venom #31 to #35 to King in Black, and the last two road rows to Absolute Carnage. Those
// reviews saw both lists as main published them at BASE_COMMIT, so history removes exactly the
// approved chapters, the count they add and the King in Black copy layer, and nothing else.
const BASE_COMMIT = 'c390cbf7e1f9d057076e41333875c4757f1a8040';
const GUIDES = new Map([
  ['king-in-black', {
    file: 'king_in_black.json',
    added: [85648, 89764, 89765, 89766, 89767],
    // Each chapter at the main-series issue its source reads it with, and #35 last.
    composed: (ids) => sha256(JSON.stringify(ids)) === 'e825f99861bd8b81aa10ada523c2e5691de01cdde3127f173131ad09ad6b5a68',
    payloadSha256: '6ae476e9f77b87fab19871ee11ca09e0ce008c90e616c5309003ed7944036de8',
  }],
  ['absolute-carnage', {
    file: 'absolute_carnage.json',
    added: [74068, 75889],
    // The last two road rows come straight before the checklist.
    composed: (ids, prior) => same(ids, [74068, 75889, ...prior]),
    payloadSha256: '3a95c14ad4fe24248f7ed6aaa682a124c96f85bf507055e283164633620134f0',
  }],
]);

const root = fileURLToPath(new URL('../..', import.meta.url));
const show = (file) => execFileSync('git', ['show', `${BASE_COMMIT}:${file}`], {
  cwd: root, encoding: 'utf8', maxBuffer: 64 << 20,
}).replace(/\r\n/g, '\n');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

let baseline;
function base(id) {
  baseline ??= (() => {
    const manifest = JSON.parse(show('src/data/curated-lists.json'));
    const catalog = JSON.parse(show('src/data/catalog.json'));
    const out = new Map();
    for (const [guideId, guide] of GUIDES) {
      const payloadText = show(`src/data/${guide.file}`);
      assert.equal(sha256(payloadText), guide.payloadSha256, `${guideId}: base payload is not the pinned one`);
      const payload = JSON.parse(payloadText);
      const issueIds = payload.items.map(({ issueId }) => issueId);
      assert.ok(guide.added.every((issueId) => !issueIds.includes(issueId)), `${guideId}: base already holds a chapter`);
      out.set(guideId, {
        ...guide,
        addedSet: new Set(guide.added),
        payloadText,
        payload,
        issueIds,
        manifestEntry: manifest.lists.find((entry) => entry.id === guideId),
        catalogEntry: catalog.lists.find((entry) => entry.id === guideId),
      });
    }
    return out;
  })();
  return baseline.get(id);
}

export const venomChapterGuideIds = new Set(GUIDES.keys());
export const venomChapterIssueIds = new Map([...GUIDES].map(([id, { added }]) => [id, new Set(added)]));

// The rows the chapters add to the published library, read from the live payloads alone so the census
// imports without Git history. A partly amended vector is refused here; the composed-position check
// against the base runs in beforeVenomChaptersIssueIds.
export const venomChapterItemDelta = [...GUIDES].reduce((total, [id, guide]) => {
  const live = JSON.parse(readFileSync(new URL(`../../src/data/${guide.file}`, import.meta.url), 'utf8'))
    .items.map(({ issueId }) => issueId);
  const present = guide.added.filter((issueId) => live.includes(issueId)).length;
  assert.ok(present === 0 || present === guide.added.length, `${id}: holds only some of its approved chapters`);
  return total + present;
}, 0);

// The current vector with every approved chapter, or the base vector, maps back to the base vector.
// Anything else, including a vector missing one chapter or holding it elsewhere, is refused.
export function beforeVenomChaptersIssueIds(id, later) {
  // The 20 essentials extensions came after these chapters, so they are undone first.
  const currentIds = beforeCbh20IssueIds(id, later);
  if (!GUIDES.has(id)) return currentIds;
  const guide = base(id);
  const numbers = currentIds.map(Number);
  if (same(numbers, guide.issueIds)) return currentIds;
  const retained = numbers.filter((issueId) => !guide.addedSet.has(issueId));
  assert.deepEqual(retained, guide.issueIds, `${id}: the published vector must remain intact around the chapters`);
  assert.ok(guide.composed(numbers, guide.issueIds), `${id}: every approved chapter must sit at its approved position`);
  return typeof currentIds[0] === 'string' ? retained.map(String) : retained;
}

export function beforeVenomChaptersOrders(orders) {
  return orders.map((order) => {
    const id = order.orderId ?? order.id;
    const issueIds = beforeVenomChaptersIssueIds(id, order.issueIds);
    return issueIds === order.issueIds ? order : { ...order, issueIds };
  });
}

function restore(entry, baseEntry, countField) {
  const guide = base(entry.id);
  const undone = eventChapterDescriptionLayer.undoEntry(entry);
  const delta = guide.added.length;
  // Already restored, possibly by a chain that then undid older copy layers too, so only the count
  // decides; a description this inverse does not own is left for those layers to judge.
  if (undone[countField] === baseEntry[countField]) return undone;
  assert.equal(undone[countField], baseEntry[countField] + delta, `${entry.id}: ${countField} is neither the base nor the amended size`);
  const original = { ...undone, [countField]: baseEntry[countField] };
  if (countField === 'count') original.updatedAt = baseEntry.updatedAt;
  const comparable = { ...original };
  if (Object.hasOwn(comparable, 'out') && !Object.hasOwn(baseEntry, 'out')) {
    assert.equal(comparable.out, baseEntry.file, `${entry.id}: out is not the card's file`);
    delete comparable.out;
  }
  // Chains that undo older copy layers first hand this an earlier description, which is theirs.
  delete comparable.description;
  const { description: baseDescription, ...baseFields } = baseEntry;
  assert.equal(typeof baseDescription, 'string');
  assert.deepEqual(comparable, baseFields, `${entry.id}: only the approved Venom chapters may be removed from history`);
  return original;
}

export function beforeVenomChaptersEntry(later) {
  const entry = beforeCbh20ManifestEntry(later);
  return GUIDES.has(entry.id) ? restore(entry, base(entry.id).manifestEntry, 'expect') : entry;
}

export function beforeVenomChaptersManifest(manifest) {
  return { ...manifest, lists: manifest.lists.map(beforeVenomChaptersEntry) };
}

export function beforeVenomChaptersCatalogEntry(later) {
  const entry = beforeCbh20CatalogEntry(later);
  return GUIDES.has(entry.id) ? restore(entry, base(entry.id).catalogEntry, 'count') : entry;
}

export function beforeVenomChaptersPayloadFileText(file, text) {
  const id = [...GUIDES].find(([, guide]) => guide.file === path.basename(file))?.[0];
  if (!id) return text;
  const guide = base(id);
  const current = eventChapterDescriptionLayer.undoEntry(JSON.parse(text));
  if (same(current.items.map(({ issueId }) => issueId), guide.issueIds)) return text;
  beforeVenomChaptersIssueIds(id, current.items.map(({ issueId }) => issueId));
  // The vendor run that added the chapters writes an empty collections total the older run did not.
  if (!Object.hasOwn(guide.payload, 'collections') && current.collections === 0) delete current.collections;
  assert.deepEqual({
    ...current,
    generatedAt: guide.payload.generatedAt,
    count: guide.payload.count,
    items: current.items.filter(({ issueId }) => !guide.addedSet.has(issueId)),
  }, guide.payload, `${id}: the inverse must restore the exact published payload`);
  return guide.payloadText;
}
