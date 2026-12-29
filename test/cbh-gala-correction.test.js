import { beforeEmperorDoomLibraryOptions } from './helpers/emperor-doom-history.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  assertGapTransition, assertMappingMatchesPacketOccurrences, validateFrozenPacket, validateMappingDigest,
} from '../scripts/lib/cbh-inventory.mjs';
import { buildReportForMapping } from '../scripts/report-order-overlap.mjs';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { identityCorrections } from '../src/data/identityCorrections.js';
import { cbroSpotlightBatchIds } from './helpers/current-reading-library.mjs';

const baseline = 'a75bad94eca054c584980ab40633f7077462444f';
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const previous = (file) => JSON.parse(execFileSync('git', ['show', `${baseline}:${file}`], {
  encoding: 'utf8', maxBuffer: 32 << 20,
}));
const guides = [
  ['emma-frost-reading-order', 788, 778, [105]],
  ['hope-summers-reading-order', 241, 237, [244, 245, 246, 247, 248]],
];

for (const [id, sourcePosition, index, gaps] of guides) {
  test(`Gala source correction for ${id} replaces only its approved slot and preserves the remaining gaps`, () => {
    const standard = read('src/data/krakoa_before_fall_of_the_house_of_x.json')
      .items.find(({ issueId }) => issueId === 115803);
    const packetFile = `scripts/data/cbh-packets/${id}.json`;
    const mappingFile = `scripts/data/cbh-mappings/${id}.json`;
    const packet = read(packetFile);
    const mapping = read(mappingFile);
    const oldMapping = previous(mappingFile);
    const file = `src/data/${mapping.proposedManifest.out}`;
    const before = previous(file);
    const after = read(file);
    assert.equal(after.items[index].issueId, 115803, `${id} must no longer publish the Gala placeholder`);
    assert.equal(after.count, before.count);
    assert.equal(after.placeholders, before.placeholders - 1);
    assert.deepEqual(after.unresolved, before.unresolved.filter((row) => row.index !== index));
    assert.deepEqual(after.items[index], { ...standard, collectedIn: before.items[index].collectedIn });
    assert.deepEqual(after.items.filter((_, at) => at !== index), before.items.filter((_, at) => at !== index));
    assert.deepEqual(mapping.rows.filter((row) => row.sourcePosition !== sourcePosition), oldMapping.rows);
    assert.deepEqual(packet.sourceGaps.map((row) => row.sourcePosition), gaps);
    assertGapTransition(previous(packetFile), packet, mapping);
    validateFrozenPacket(packet);
    validateMappingDigest(mapping);
    assertMappingMatchesPacketOccurrences(packet, mapping);
    const parsed = parseChecklist(readFileSync(`src/data/orders/${id}.md`, 'utf8'));
    assert.equal(parsed.entries.find((row) => row.sourceKey === String(sourcePosition)).issueId, 115803);
    const correction = identityCorrections.find((row) => row.catalogId === id);
    assert.equal(correction.from, before.items[index].issueId);
    assert.equal(correction.to, 115803);
    assert.equal(correction.evidence.resolutionEvidenceDigest, mapping.sourceGapResolutions[0].evidenceDigest);
  });
}

test('Gala overlap reports use the same corrected library in both directions', async () => {
  const [emma, hope] = guides.map(([id]) => id);
  for (const [id, peers] of [[emma, []], [hope, [`scripts/data/cbh-mappings/${emma}.json`]]]) {
    const stored = read(`scripts/data/cbh-overlaps/${id}.json`);
    const actual = await buildReportForMapping(`scripts/data/cbh-mappings/${id}.json`, peers, {
      // Emperor Doom joined four lists after these reports were approved.
      ...beforeEmperorDoomLibraryOptions(),
      // The eight Comic Book Reading Orders events and Avengers by Kurt Busiek (5.4.0) came later.
      excludedOrderIds: ['infinity-gauntlet', 'infinity-war', 'infinity-crusade', 'maximum-carnage',
        'siege-of-darkness', 'over-the-edge', 'age-of-apocalypse', 'heroes-reborn-1996-cbro',
        'avengers-by-kurt-busiek', 'hulk-by-peter-david', 'jim-starlins-cosmic-saga',
        'fantastic-four-by-mark-waid', 'thor-by-jason-aaron', ...cbroSpotlightBatchIds],
    });
    assert.deepEqual(stored, actual);
    const other = id === emma ? hope : emma;
    const shared = stored.comparisons.find((row) => row.orderId === other);
    assert.equal(shared.sharedCount, 104);
    assert.ok(shared.sharedIds.map(String).includes('115803'));
  }
  const krakoa = read('scripts/data/curated-source-ledgers/krakoa-before-fall-of-the-house-of-x.json');
  assert.equal(krakoa.relationshipReview.report.comparisons.find((row) => row.orderId === emma).sharedCount, 20);
  assert.equal(krakoa.relationshipReview.report.comparisons.find((row) => row.orderId === hope).sharedCount, 8);
});
