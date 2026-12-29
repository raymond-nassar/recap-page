import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  packetDigestFor,
  validateFrozenPacket,
  validateInventoryState,
} from '../scripts/lib/cbh-inventory.mjs';

const read = (file) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
const id = 'miracleman-reading-order';
const inventoryId = 'miracleman-marvelman-comics-reading-order';

// The independent review of 2026-12-29 bound these digests; changing the packet or the approval
// must renew that review rather than pass quietly.
test('Miracleman publishes the reviewed packet with its source review and relationship approval', () => {
  const packet = read(`scripts/data/cbh-packets/${id}.json`);
  const mapping = read(`scripts/data/cbh-mappings/${id}.json`);
  const inventory = read('scripts/data/cbh-character-inventory.json');
  const record = inventory.find((entry) => entry.id === inventoryId);
  assert.doesNotThrow(() => validateInventoryState(inventory));
  assert.doesNotThrow(() => validateFrozenPacket(packet, { expectedId: id, inventoryRecord: record }));
  assert.equal(packet.packetDigest, 'd83faa85dac01177aa0d505d92728cf909fecc4afbd264ed11e51bcddda20482');
  assert.equal(packetDigestFor(packet), packet.packetDigest);
  assert.equal(packet.sourceReview.authorityType, 'stronger-model');
  assert.equal(record.deliveryStatus, 'shipped');
  assert.deepEqual(record.catalogIds, [id]);
  assert.equal(mapping.reviewStatus, 'approved');
  assert.equal(mapping.relationshipReview.approvalDigest,
    'b02e36d876a33e72586fbe37318aa6febd1cf70da348b2044f3ef406096d95dd');
  assert.deepEqual(mapping.approvedManifest, packet.proposedManifest);
});

test('Miracleman keeps all 36 source positions: 15 exact comics and 21 tracked gaps', () => {
  const packet = read(`scripts/data/cbh-packets/${id}.json`);
  const payload = read('src/data/miracleman_reading_order.json');
  const exact = packet.rows.map((row) => row.sourcePosition);
  const gaps = packet.sourceGaps.map((gap) => gap.sourcePosition);
  assert.deepEqual([...exact, ...gaps].sort((a, b) => a - b), Array.from({ length: 36 }, (_, i) => i + 1));
  assert.equal(packet.rows.length, 15);
  assert.deepEqual(payload.items.map((item) => String(item.issueId)),
    packet.rows.map((row) => String(row.candidateIssueId)));
  const tracked = packet.sourceGaps.map((gap) => gap.evidenceSources
    .find((source) => source.kind === 'tracking-issue')?.url.match(/\/issues\/(\d+)$/)[1]);
  assert.deepEqual(tracked.filter((issue) => issue === '1885').length, 18);
  assert.deepEqual(tracked.filter((issue) => issue === '1886').length, 3);
  assert.equal(packet.excludedSourceReferences.length, 4);
});

test('Miracleman ships with the owner-approved text, before Moon Knight, with no Universe link', () => {
  const manifest = read('src/data/curated-lists.json');
  const index = manifest.lists.findIndex((entry) => entry.id === id);
  const entry = manifest.lists[index];
  assert.equal(manifest.lists[index + 1].id, 'moon-knight-reading-order');
  assert.equal(entry.name, 'Miracleman');
  assert.equal(entry.type, 'character-run');
  assert.equal(entry.spotlightKind, 'other');
  assert.equal(entry.depth, 'partial');
  assert.equal(entry.expect, 15);
  assert.ok(entry.description.endsWith(" Marvel's new Miracleman, David Colton, gains his powers in the 2026"
    + ' event Avengers: Armageddon, which has its own list.'));
  assert.equal(Object.hasOwn(entry, 'universeIds'), false);
});
