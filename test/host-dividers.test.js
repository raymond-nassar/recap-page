import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOST_DIVIDER_LABEL_MAX, hostDividerPart, hostDividerRows } from '../src/js/lib/hostDividers.js';
import { parseCatalog } from '../src/js/lib/catalog.js';
import { parseManifest } from '../src/js/lib/curated.js';
import { hostDividersEntry } from '../scripts/vendor-orders.mjs';
import { digestCanonicalJson } from '../scripts/lib/cbh-inventory.mjs';

const read = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const catalog = read('catalog.json');
const venom = read('venom_reading_order.json');
const venomIds = venom.items.map((item) => item.issueId);
const manifestVenom = read('curated-lists.json').lists.find((entry) => entry.id === 'venom-reading-order');

// The owner approved these 21 labels and starting positions on 2026-12-29, word for word.
const APPROVED = [
  [1, 'Peter Parker'],
  [10, 'Eddie Brock'],
  [162, 'Cloned symbiote (later named Mania)'],
  [180, 'Eddie Brock, then Angelo Fortunato, then Mac Gargan'],
  [195, 'Mac Gargan'],
  [244, 'Flash Thompson'],
  [401, 'Eddie Brock; Tel-Kar (Kree "first host")'],
  [406, 'Lee Price'],
  [411, 'Eddie Brock'],
  [490, 'Dylan Brock (Eddie Brock as King in Black / Meridius)'],
  [527, 'Eddie Brock'],
  [537, 'Alternate-universe hosts'],
  [547, 'Eddie Brock vs. Dylan Brock'],
  [583, 'Alternate-universe hosts'],
  [590, 'Eddie Brock (Carnage symbiote)'],
  [599, 'Mary Jane Watson'],
  [605, 'Eddie Brock (Carnage symbiote)'],
  [610, 'Knull (no Venom host)'],
  [615, 'Mary Jane Watson'],
  [637, 'Eddie Brock (no symbiote)'],
  [643, 'Mary Jane Watson'],
];
const approvedDividers = APPROVED.map(([beforePosition, label]) => ({
  beforePosition, beforeIssueId: venomIds[beforePosition - 1], label,
}));

test('the published Venom list carries the 21 approved host dividers over its 643 comics', () => {
  const entry = parseCatalog(catalog, { warn: () => assert.fail() }).lists.find((list) => list.id === 'venom-reading-order');
  assert.equal(entry.count, 643);
  assert.deepEqual(entry.hostDividerPart, { issueIds: venomIds, dividers: approvedDividers });
  assert.deepEqual(manifestVenom.hostDividers.dividers, approvedDividers);
  assert.equal(manifestVenom.hostDividers.sourceVectorDigest, digestCanonicalJson(venomIds));
  // No other list has dividers, so every other list keeps its headings exactly as they were.
  assert.deepEqual(catalog.lists.filter((list) => list.hostDividers).map((list) => list.id), ['venom-reading-order']);
});

test('every comic sits under one divider, and a split edition is named on both sides', () => {
  const rows = hostDividerRows(hostDividerPart({ issueIds: venomIds, dividers: approvedDividers }), venom.items);
  assert.equal(rows.size, 643);
  const counts = new Map();
  for (const { index } of rows.values()) counts.set(index, (counts.get(index) ?? 0) + 1);
  assert.deepEqual([...counts.values()], APPROVED.map(([first], index) => (APPROVED[index + 1]?.[0] ?? 644) - first));
  // Position 599 starts Mary Jane Watson inside All-New Venom's edition, so #1 to #4 keep the
  // previous label, as the owner chose.
  assert.equal(rows.get(venomIds[597]).label, 'Eddie Brock (Carnage symbiote)');
  assert.equal(rows.get(venomIds[598]).label, 'Mary Jane Watson');
  assert.equal(venom.items[597].collectedIn, venom.items[598].collectedIn);
  assert.equal(rows.get(venomIds[642]).index, 20);
});

test('a saved copy that is not the published list shows no dividers', () => {
  const part = hostDividerPart({ issueIds: venomIds, dividers: approvedDividers });
  assert.equal(hostDividerRows(part, venom.items.slice(1)), null);
  assert.equal(hostDividerRows(part, [venom.items[1], venom.items[0], ...venom.items.slice(2)]), null);
  assert.equal(hostDividerRows(null, venom.items), null);
});

test('a divider must start at the first comic, name the comic it starts at, and carry a label', () => {
  const ids = [11, 12, 13];
  const ok = [{ beforePosition: 1, beforeIssueId: 11, label: 'A' }, { beforePosition: 3, beforeIssueId: 13, label: 'B' }];
  assert.deepEqual(hostDividerPart({ issueIds: ids, dividers: ok }).dividers, ok);
  for (const dividers of [
    [{ beforePosition: 2, beforeIssueId: 12, label: 'A' }],
    [ok[0], { ...ok[1], beforeIssueId: 12 }],
    [ok[0], { ...ok[1], beforePosition: 1, beforeIssueId: 11 }],
    [ok[0], { ...ok[1], beforePosition: 4 }],
    [ok[0], { ...ok[1], label: '' }],
    [ok[0], { ...ok[1], label: ' B' }],
    [ok[0], { ...ok[1], label: 'B'.repeat(HOST_DIVIDER_LABEL_MAX + 1) }],
    [ok[0], { ...ok[1], extra: true }],
    [],
  ]) {
    assert.throws(() => hostDividerPart({ issueIds: ids, dividers }), undefined, JSON.stringify(dividers));
  }
  assert.throws(() => hostDividerPart({ issueIds: [11, 11], dividers: [ok[0]] }));
});

test('the catalog keeps Venom when its dividers are not valid and reports only the dividers', () => {
  const warnings = [];
  const broken = {
    ...catalog,
    lists: catalog.lists.map((entry) => (entry.id === 'venom-reading-order'
      ? { ...entry, hostDividers: { ...entry.hostDividers, issueIds: venomIds.slice(1) } } : entry)),
  };
  const checked = parseCatalog(broken, { warn: (message) => warnings.push(message) });
  const entry = checked.lists.find((list) => list.id === 'venom-reading-order');
  assert.equal(checked.dropped, 0);
  assert.equal(entry.count, 643);
  assert.equal(entry.hostDividerPart, undefined);
  assert.deepEqual(checked.invalidMetadata, [{ id: 'venom-reading-order', field: 'hostDividers' }]);
  assert.equal(warnings.length, 1);
});

test('the manifest accepts the approved record and rejects a malformed one', () => {
  assert.deepEqual(parseManifest({ lists: [manifestVenom] }).errors, []);
  const parsed = parseManifest({ lists: [manifestVenom] }).entries[0];
  assert.deepEqual(parsed.hostDividers, manifestVenom.hostDividers);
  const { dividers, sourceVectorDigest } = manifestVenom.hostDividers;
  for (const hostDividers of [
    { sourceVectorDigest, dividers: dividers.slice(1) },
    { sourceVectorDigest, dividers: [dividers[0], dividers[2], dividers[1]] },
    { sourceVectorDigest: 'x', dividers },
    { sourceVectorDigest, dividers, extra: true },
    { sourceVectorDigest, dividers: [{ ...dividers[0], label: '' }] },
  ]) {
    assert.ok(parseManifest({ lists: [{ ...manifestVenom, hostDividers }] }).errors.length, JSON.stringify(hostDividers).slice(0, 80));
  }
});

test('vendoring stops when the comics change after the dividers were approved', () => {
  const order = parseManifest({ lists: [manifestVenom] }).entries[0];
  assert.deepEqual(hostDividersEntry(order, venom), { issueIds: venomIds, dividers: approvedDividers });
  assert.throws(() => hostDividersEntry(order, { ...venom, items: venom.items.slice(1) }), /changed since its host dividers/);
  const moved = { ...order, hostDividers: { ...order.hostDividers, dividers: [approvedDividers[0], { ...approvedDividers[1], beforeIssueId: venomIds[10] }] } };
  assert.throws(() => hostDividersEntry(moved, venom));
});
