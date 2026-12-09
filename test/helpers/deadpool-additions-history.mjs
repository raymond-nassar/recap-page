import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { digestCanonicalJson, withoutDiscoveryTags } from '../../scripts/lib/cbh-inventory.mjs';
import { depthRevisions } from '../../scripts/lib/classification-depth-revisions.mjs';
import { beforeIdentityText } from './owner-identity-history.mjs';

// Reviews signed before the owner's seven Deadpool additions bind the sealed 38-row vector. The
// additions are composed after review, so history removes exactly them and nothing else.
const hash = (value) => createHash('sha256').update(value).digest('hex');
const { captureSha256, ...baseline } = JSON.parse(readFileSync(
  new URL('../fixtures/deadpool-before-owner-additions.json', import.meta.url), 'utf8',
));
const additionsFile = JSON.parse(readFileSync(
  new URL('../../scripts/data/cbh-owner-additions/deadpool-best-of.json', import.meta.url), 'utf8',
));
assert.equal(baseline.sourceCommit, '6c218f01a45ddb62ff81c7a90d59a50327cdfb0d');
assert.equal(captureSha256, '1927f9a8c8715a655d7bc707ef0ce84c656d5bd6a0793afd9ed932fc053d1460');
assert.equal(hash(JSON.stringify(baseline)), captureSha256);
assert.equal(baseline.payloadSha256, '0afa6b6e39c15dd473c6a1b5b01a74d37432fc9f4470a8173ee457cd327d5185');
assert.equal(baseline.itemVectorSha256, 'bb8868e37526314182ce1cbba29fd547fa5554ab33c6131ddf95a04c0d1d9c6a');
assert.equal(baseline.issueIds.length, 38);
assert.equal(baseline.composedIssueIds.length, 45);
assert.equal(digestCanonicalJson(baseline.composedIssueIds), additionsFile.composedVectorDigest);
assert.equal(baseline.readingNote, additionsFile.readingNote);
assert.deepEqual(
  baseline.additions.map(({ issueId, afterSourcePosition }) => ({ issueId, afterSourcePosition })),
  additionsFile.groups.flatMap(({ afterSourcePosition, rows }) =>
    rows.map(({ selectedIssueId }) => ({ issueId: selectedIssueId, afterSourcePosition }))),
);

export const deadpoolGuideId = baseline.manifestEntry.id;
export const deadpoolAdditionIds = new Set(baseline.additions.map(({ issueId }) => String(issueId)));
export const deadpoolAdditionDelta = deadpoolAdditionIds.size;
assert.equal(deadpoolGuideId, 'deadpool-best-of');
assert.equal(deadpoolAdditionDelta, 7);

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const depthRevision = depthRevisions.entries.find(({ id }) => id === deadpoolGuideId);
// Copy has its own pinned layers too, so any description they record for this guide is accepted
// unchanged; anything else is a change this inverse does not own.
const recordedDescriptions = new Set([baseline.manifestEntry.description]);
for (const file of ['description-revisions.json', 'creator-name-superseded-description-revisions.json',
  'spotlight-description-layer.json']) {
  const visit = (value) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return;
    if (value.id === deadpoolGuideId) {
      for (const side of ['before', 'after', 'superseded']) {
        if (typeof value[side] === 'string') recordedDescriptions.add(value[side]);
      }
    }
    Object.values(value).forEach(visit);
  };
  visit(JSON.parse(readFileSync(new URL(`../../scripts/data/${file}`, import.meta.url), 'utf8')));
}

// Depth has its own pinned inverse, so this one only accepts either recorded value and keeps it.
function comparable(entry) {
  const result = withoutDiscoveryTags(entry);
  assert.ok([depthRevision.before, depthRevision.after].includes(result.depth),
    `${deadpoolGuideId}: depth is not a recorded value.`);
  assert.ok(recordedDescriptions.has(result.description), `${deadpoolGuideId}: description is not a recorded value.`);
  delete result.depth;
  delete result.description;
  return result;
}

function assertOnlyAdditionDelta(entry, countField) {
  if (entry[countField] === baseline.issueIds.length) {
    assert.ok(!Object.hasOwn(entry, 'readingNote'), `${deadpoolGuideId}: a 38-row entry must carry no note.`);
    return false;
  }
  assert.equal(entry[countField], baseline.composedIssueIds.length,
    `${deadpoolGuideId}: ${countField} is neither the sealed nor the composed size.`);
  assert.equal(entry.readingNote, baseline.readingNote, `${deadpoolGuideId}: reading note is not the approved note.`);
  return true;
}

export function beforeDeadpoolAdditionsEntry(entry) {
  if (entry.id !== deadpoolGuideId) return entry;
  const original = { ...entry };
  if (assertOnlyAdditionDelta(entry, 'expect')) {
    delete original.readingNote;
    original.expect = baseline.manifestEntry.expect;
  }
  assert.deepEqual(comparable(original), comparable(baseline.manifestEntry),
    'Only the approved owner additions may be removed from the historical manifest.');
  return original;
}

export function beforeDeadpoolAdditionsManifest(manifest) {
  return { ...manifest, lists: manifest.lists.map(beforeDeadpoolAdditionsEntry) };
}

export function beforeDeadpoolAdditionsCatalogEntry(entry) {
  if (entry.id !== deadpoolGuideId) return entry;
  const original = { ...entry };
  if (assertOnlyAdditionDelta(entry, 'count')) {
    delete original.readingNote;
    original.count = baseline.catalogEntry.count;
    original.updatedAt = baseline.catalogEntry.updatedAt;
  }
  const left = comparable(original);
  if (Object.hasOwn(left, 'out')) {
    assert.equal(left.out, baseline.catalogEntry.file);
    delete left.out;
  }
  assert.deepEqual(left, comparable(baseline.catalogEntry),
    'Only the approved owner additions may be removed from the historical catalog entry.');
  return original;
}

export function beforeDeadpoolAdditionsIssueIds(currentIds) {
  const ids = currentIds.map(String);
  if (same(ids, baseline.issueIds)) return [...baseline.issueIds];
  // Only the exact approved composition is accepted: each addition at its approved position,
  // the sealed rows in source order around them.
  assert.deepEqual(ids, baseline.composedIssueIds,
    'Deadpool issue vector is neither the sealed nor the approved composed vector.');
  for (const { issueId, guidePosition } of baseline.additions) {
    assert.equal(ids[guidePosition - 1], String(issueId), `${issueId} is not at its approved position.`);
  }
  const retained = ids.filter((id) => !deadpoolAdditionIds.has(id));
  assert.deepEqual(retained, baseline.issueIds, 'The sealed issue vector must remain intact.');
  return retained;
}

export function beforeDeadpoolAdditionsOrders(orders) {
  return orders.map((order) => (order.id ?? order.orderId) === deadpoolGuideId
    ? { ...order, issueIds: beforeDeadpoolAdditionsIssueIds(order.issueIds) }
    : order);
}

export function beforeDeadpoolAdditionsPayloadText(text) {
  const current = JSON.parse(text);
  assert.equal(current.id, deadpoolGuideId);
  const originalText = beforeIdentityText(`src/data/${baseline.manifestEntry.out}`, baseline.sourceCommit);
  assert.equal(hash(originalText), baseline.payloadSha256);
  const currentIds = current.items.map(({ issueId }) => issueId);
  if (same(currentIds.map(String), baseline.issueIds)) return text;
  beforeDeadpoolAdditionsIssueIds(currentIds);
  const original = JSON.parse(originalText);
  const originalItems = current.items.filter(({ issueId }) => !deadpoolAdditionIds.has(String(issueId)));
  assert.equal(hash(JSON.stringify(originalItems)), baseline.itemVectorSha256);
  assert.deepEqual({
    ...current,
    generatedAt: original.generatedAt,
    count: original.count,
    items: originalItems,
  }, original, 'The inverse must restore the exact prior payload, not rewrite historical metadata.');
  return originalText;
}

export function beforeDeadpoolAdditionsPayloadFileText(file, text) {
  return path.basename(file) === baseline.manifestEntry.out ? beforeDeadpoolAdditionsPayloadText(text) : text;
}
