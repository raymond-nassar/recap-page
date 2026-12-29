import assert from 'node:assert/strict';
import path from 'node:path';
import { readUltimateSelectionBaseline } from '../../scripts/correct-ultimate-spider-man.mjs';
import { descriptionRevisions } from '../../scripts/lib/description-revisions.mjs';
import { universeListProblems } from '../../src/js/lib/universeSchema.js';
import {
  ultimateSelection, selectedUltimateEntry, selectedUltimatePayload,
} from '../../scripts/lib/ultimate-spider-man-selection.mjs';
import {
  beforeXmenFirstClassCatalogEntry, beforeXmenFirstClassEntry, beforeXmenFirstClassOrders,
  beforeXmenFirstClassPayloadText,
} from './xmen-first-class-history.mjs';
import {
  beforeReadingListCorrectionEntry, beforeReadingListCorrectionOrders,
  beforeReadingListCorrectionPayloadText, beforeReadingListCorrectionCatalogEntry,
} from './reading-list-correction-history.mjs';
import { withoutCharacterPages } from './character-pages-history.mjs';

const ultimateLaterContained = ['ultimate-comics-spider-man-by-brian-michael-bendis'];

let captured;
export function ultimateSelectionHistory() {
  if (!captured) {
    const baseline = readUltimateSelectionBaseline();
    const payload = selectedUltimatePayload(baseline.payload);
    const entry = selectedUltimateEntry(baseline.entry);
    const catalog = {
      ...baseline.catalog,
      description: entry.description,
      sourceOrigin: entry.sourceOrigin,
      keywords: entry.keywords,
      count: payload.count,
      collections: payload.collections,
      emptyRecordCount: payload.items.filter((item) => item.detailsRefused).length,
    };
    captured = { ...baseline, currentPayload: payload, currentEntry: entry, currentCatalog: catalog };
  }
  return captured;
}

function withoutUniverseDiscovery(value) {
  assert.deepEqual(universeListProblems(value), [], 'Universe discovery fields must be validated.');
  return Object.fromEntries(Object.entries(value).filter(([key]) =>
    !['universeIds', 'universeScopes'].includes(key)));
}

function assertRecorded(value, original, current, label) {
  const project = ['manifest', 'catalog'].includes(label) ? withoutUniverseDiscovery : (entry) => entry;
  assert.ok([original, current].some((candidate) =>
    JSON.stringify(project(candidate)) === JSON.stringify(project(value))),
  `Ultimate Spider-Man ${label} differs from both exact recorded selections.`);
}

export function beforeUltimateSelectionEntry(entry) {
  entry = beforeXmenFirstClassEntry(entry);
  entry = beforeReadingListCorrectionEntry(entry);
  if (entry.id !== ultimateSelection.id) return entry;
  const baseline = ultimateSelectionHistory();
  // Discovery tags may have been set aside by an older approval before this inverse runs.
  const adapt = (value) => Object.fromEntries(Object.entries(value).filter(([key]) =>
    !['storyTypes', 'tones'].includes(key) || Object.hasOwn(entry, key)));
  const earlier = adapt(descriptionRevisions.undoEntry(baseline.entry));
  if (JSON.stringify(withoutUniverseDiscovery(entry)) === JSON.stringify(withoutUniverseDiscovery(earlier))) {
    return earlier;
  }
  assertRecorded(entry, adapt(baseline.entry), adapt(baseline.currentEntry), 'manifest');
  return adapt(baseline.entry);
}

export function beforeUltimateSelectionManifest(manifest) {
  return { ...manifest, lists: manifest.lists.map(beforeUltimateSelectionEntry) };
}

export function beforeUltimateSelectionIssueIds(ids) {
  const baseline = ultimateSelectionHistory();
  const original = baseline.payload.items.map(({ issueId }) => String(issueId));
  const current = baseline.currentPayload.items.map(({ issueId }) => String(issueId));
  assertRecorded(ids.map(String), original, current, 'issue vector');
  return original;
}

export function beforeUltimateSelectionOrders(orders) {
  orders = beforeXmenFirstClassOrders(orders);
  orders = beforeReadingListCorrectionOrders(orders);
  return orders.map((order) => (order.id ?? order.orderId) === ultimateSelection.id
    ? { ...order, issueIds: beforeUltimateSelectionIssueIds(order.issueIds) } : order);
}

export function beforeUltimateSelectionPayloadText(file, text) {
  text = beforeXmenFirstClassPayloadText(file, text);
  text = beforeReadingListCorrectionPayloadText(file, text);
  if (path.basename(file) !== ultimateSelection.payloadFile) return text;
  const baseline = ultimateSelectionHistory();
  assertRecorded(JSON.parse(text), baseline.payload, baseline.currentPayload, 'payload');
  return baseline.text;
}

export function beforeUltimateSelectionCatalogEntry(entry) {
  // The approved Marvel.com links (2026-12-29) came after both recorded selections.
  entry = withoutCharacterPages(entry);
  entry = beforeXmenFirstClassCatalogEntry(entry);
  entry = beforeReadingListCorrectionCatalogEntry(entry);
  if (entry.id !== ultimateSelection.id) return entry;
  const baseline = ultimateSelectionHistory();
  const adapt = (value) => Object.hasOwn(entry, 'out') ? { ...value, out: value.file } : value;
  // The 5.3.0 Ultimate Comics run is a subset of this guide, so the catalog rebuild links it here.
  // That link is the only later addition this inverse accepts and sets aside.
  if (JSON.stringify(entry.contains) === JSON.stringify(ultimateLaterContained)) {
    entry = { ...entry };
    delete entry.contains;
  }
  assertRecorded(entry, adapt(baseline.catalog), adapt(baseline.currentCatalog), 'catalog');
  return adapt(baseline.catalog);
}
