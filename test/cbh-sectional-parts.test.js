import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { deriveSectionalPartMappings } from '../scripts/lib/cbh-sectional-parts.mjs';
import { mappingDigestFor, packetDigestFor, validateMappingDigest } from '../scripts/lib/cbh-inventory.mjs';
import {
  buildSectionalFamily, buildSectionalStorylines, checkReusedStorylines, sectionalStorylinePositions,
} from '../scripts/lib/sectional-orders.mjs';
import { validateVendoredCatalog } from '../scripts/vendor-orders.mjs';
import { parseManifest } from '../src/js/lib/curated.js';

test('derived mappings bind the exact parent and range without claiming separate source sections', async () => {
  const template = JSON.parse(await readFile('scripts/data/cbh-packets/thanos-reading-order.json', 'utf8'));
  const rows = Array.from({ length: 36 }, (_, index) => {
    const sourcePosition = index + 1;
    return {
      ...template.rows[0], sourcePosition, issueNumber: String(sourcePosition),
      sourceIssueReference: `A Comic #${sourcePosition}`,
      candidateIssueId: sourcePosition, selectedIssueId: sourcePosition, resolutionStatus: 'exact',
      resolvedIssueTitle: 'A Comic (2026)', marvelIssueUrl: `https://www.marvel.com/comics/issue/${sourcePosition}`,
    };
  });

  const packet = {
    id: 'bridge', sourceProvider: 'comic-book-herald',
    sourceUrl: template.sourceUrl, expectedCount: rows.length, canonicalSourcePositions: true, rows,
  };
  packet.packetDigest = packetDigestFor(packet);
  const mapping = {
    id: packet.id, packetDigest: packet.packetDigest, approvedSourceCount: rows.length, rows,
    sourceUrl: packet.sourceUrl, proposedManifest: { name: 'Bridge' },
  };
  mapping.mappingDigest = mappingDigestFor(mapping);
  const input = {
    packet, mapping, layout: { positionCount: 36 },
    parts: [{ first: 1, last: 18 }, { first: 19, last: 36 }],
  };
  const derived = deriveSectionalPartMappings(input).map((part) => part.mapping);
  assert.deepEqual(derived.map(({ id }) => id), ['bridge-part-1', 'bridge-part-2']);
  assert.deepEqual(derived.flatMap((part) => part.rows), rows);
  assert.ok(derived.every((part) => !Object.hasOwn(part, 'sourceSection') && part.sourceUrl === packet.sourceUrl));
  assert.equal(derived[1].proposedManifest.description, 'Read from A Comic (2026) #19 through A Comic (2026) #36.');
  assert.equal(derived[1].sectionalPart.parentMappingDigest, mapping.mappingDigest);
  assert.throws(() => validateMappingDigest({
    ...derived[1], sectionalPart: { ...derived[1].sectionalPart, first: 18 },
  }), /digest is stale/);
  const edited = structuredClone(input);
  edited.packet.rows[18].sourceIssueReference = 'A different comic';
  assert.throws(() => deriveSectionalPartMappings(edited), /parent packet changed/);
});

test('one hidden source builds only its reviewed children and retains real collection blocks', () => {
  const rawOrder = {
    id: 'bridge', name: 'Bridge', type: 'era', depth: 'complete',
    sourcePage: 'https://example.test/guide', sourceOrigin: 'Source credit',
    out: 'bridge.json', sourceFile: 'bridge.md', expect: 36,
    catalog: false, sectionKind: 'reading-blocks',
  };
  const items = Array.from({ length: 36 }, (_, index) => ({
    issueId: index + 1, title: `Comic #${index + 1}`, collectedIn: 'Source heading',
  }));
  const guide = {
    id: 'bridge', name: 'Bridge', year: 2007, layout: { guideId: 'bridge', positionCount: 36 },
    protectedRanges: [{ first: 1, last: 18, label: 'First run' }],
    collections: [{ first: 18, last: 18, title: 'The book' }],
    parts: [[1, 18], [19, 36]].map(([first, last]) => ({
      first, last, description: `Read from Comic #${first} through Comic #${last}.`,
      issueIds: items.slice(first - 1, last).map(({ issueId }) => issueId),
    })),
  };
  const manifest = { lists: [rawOrder], sectionalGuides: [guide] };
  const { entries: [order], errors } = parseManifest(manifest);
  assert.deepEqual(errors, []);
  assert.match(parseManifest({ ...manifest, lists: [{ ...rawOrder, catalog: true }] }).errors.join(), /catalog: false/);
  const parentPayload = {
    id: 'bridge', source: rawOrder.sourcePage, sourceOrigin: rawOrder.sourceOrigin,
    count: 36, items, generatedAt: '2026-01-01T00:00:00Z',
  };
  const children = buildSectionalFamily({ order, parentPayload, guide });
  assert.deepEqual(children.map(({ order, payload }) => [order.id, order.out, payload.count, payload.collections]), [
    ['bridge-part-1', 'bridge_part_1.json', 18, 1], ['bridge-part-2', 'bridge_part_2.json', 18, 0],
  ]);
  assert.deepEqual(children.flatMap(({ payload }) => payload.items.map(({ issueId }) => issueId)),
    items.map(({ issueId }) => issueId));
  assert.deepEqual(children[0].payload.items.filter(({ collectedIn }) => collectedIn)
    .map(({ issueId, collectedIn }) => [issueId, collectedIn]), [[18, 'The book']]);
  assert.ok(children.every(({ payload }) => payload.source === rawOrder.sourcePage
      && !Object.hasOwn(payload, 'sourceSection')));
  const payloads = new Map(children.map(({ payload }) => [payload.id, payload]));
  const catalog = {
    lists: children.map(({ order, payload }) => ({
      ...order, file: order.out, count: payload.count, placeholderCount: 0, emptyRecordCount: 0,
    })),
    sectionalGuides: [guide],
  };
  assert.doesNotThrow(() => validateVendoredCatalog(catalog, payloads));
  const wrong = { ...parentPayload, items: items.map((item, index) => index === 18 ? { ...item, issueId: 99 } : item) };
  assert.throws(() => buildSectionalFamily({ order, parentPayload: wrong, guide }), /source issue vector changed at 19/);
  assert.throws(() => buildSectionalFamily({
    order, parentPayload, guide: { ...guide, collections: [{ first: 17, last: 19, title: 'Cut book' }] },
  }), /split Cut book/);
  payloads.get('bridge-part-2').items.reverse();
  assert.throws(() => validateVendoredCatalog(catalog, payloads), /bridge-part-2 payload does not match/);
});

// #1594: a retired guide is shown as named storylines, and none of its source positions may go missing.
test('a retired guide\'s storylines hold every source position once and copy only their own comics', () => {
  const items = Array.from({ length: 12 }, (_, index) => ({ issueId: index + 1, title: `Comic #${index + 1}` }));
  const parentPayload = { id: 'bridge', source: 'https://example.test/guide', count: 12, items };
  const order = { id: 'bridge', name: 'Bridge', out: 'bridge.json', catalog: false };
  const own = { id: 'bridge-early-days', name: 'Early days', description: 'The first stories.', positions: [[1, 4], [9, 12]] };
  const guide = {
    id: 'bridge', year: 2007, retired: true, layout: { positionCount: 12 },
    collections: [{ first: 3, last: 4, title: 'The book' }],
    storylines: [own, { catalogId: 'middle', positions: [[5, 8]] }],
  };
  const [built] = buildSectionalStorylines({ order, parentPayload, guide });
  assert.deepEqual([built.order.out, built.order.timeline, built.order.catalog], ['bridge_early_days.json', 2007, true]);
  assert.deepEqual(built.payload.items.map(({ issueId, collectedIn }) => [issueId, collectedIn ?? null]),
    [[1, null], [2, null], [3, 'The book'], [4, 'The book'], [9, null], [10, null], [11, null], [12, null]]);
  assert.deepEqual(built.payload.provenance, { parentId: 'bridge', positions: own.positions });
  const withStorylines = (storylines) => ({ ...guide, storylines });
  assert.throws(() => sectionalStorylinePositions(withStorylines([own, { catalogId: 'middle', positions: [[4, 8]] }])),
    /source position 4 is already in bridge-early-days/);
  assert.throws(() => sectionalStorylinePositions(withStorylines([own, { catalogId: 'middle', positions: [[5, 7]] }])),
    /every source position once/);
  assert.throws(() => sectionalStorylinePositions({ ...guide, retired: false }), /belong to a retired guide/);
  const middle = { items: items.slice(4, 8) };
  assert.doesNotThrow(() => checkReusedStorylines({ guide, parentPayload, payloadById: new Map([['middle', middle]]) }));
  assert.throws(() => checkReusedStorylines({
    guide, parentPayload, payloadById: new Map([['middle', { items: items.slice(4, 7) }]]),
  }), /middle does not hold source position 8/);
});

// #1627 (owner decision B1): a storyline can take a comic another list gave up, placed after one of
// its own positions, with its origin recorded and its details copied from a list still holding it.
test('a storyline addition sits after its own position, records its origin and names no subject', () => {
  const items = Array.from({ length: 6 }, (_, index) => ({ issueId: index + 1, seriesName: `Series ${index + 1} (2006)` }));
  const parentPayload = { id: 'bridge', source: 'https://example.test/guide', count: 6, items };
  const order = { id: 'bridge', name: 'Bridge', out: 'bridge.json', catalog: false };
  const addition = { after: 2, issueId: 90, from: { listId: 'side', position: 7 }, detailsFrom: 'lender' };
  const lent = { issueId: 90, seriesName: 'Lent Series (2006)', collectedIn: 'Lender book' };
  const lenders = new Map([['lender', { items: [{ issueId: 89 }, lent] }]]);
  const own = { id: 'bridge-early', name: 'Early', description: 'Early.', positions: [[1, 3]], additions: [addition] };
  const guide = {
    id: 'bridge', year: 2007, retired: true, layout: { positionCount: 6 },
    storylines: [own, { id: 'bridge-late', name: 'Late', description: 'Late.', positions: [[4, 6]] }],
  };
  const build = (storylines, using = lenders) => buildSectionalStorylines({
    order, parentPayload, guide: { ...guide, storylines }, lenders: using,
  });
  const [early, late] = build(guide.storylines);
  assert.deepEqual(early.payload.items.map(({ issueId }) => issueId), [1, 2, 90, 3]);
  assert.equal(early.payload.items[2].collectedIn, undefined);
  assert.equal(early.order.expect, 4);
  assert.deepEqual(early.payload.provenance.additions, [{ after: 2, issueId: 90, from: { listId: 'side', position: 7 } }]);
  assert.deepEqual(early.order.characters, ['Series 1', 'Series 2', 'Series 3']);
  assert.equal(Object.hasOwn(late.payload.provenance, 'additions'), false);
  const withAddition = (change) => [{ ...own, additions: [{ ...addition, ...change }] }, guide.storylines[1]];
  assert.throws(() => build(withAddition({ after: 4 })), /needs its place, comic, origin and details/);
  assert.throws(() => build(withAddition({ from: undefined })), /needs its place, comic, origin and details/);
  assert.throws(() => build(guide.storylines, new Map([['lender', { items: [lent, lent] }]])), /does not hold comic 90 once/);
  assert.throws(() => build(withAddition({ issueId: 3 }), new Map([['lender', { items: [{ issueId: 3 }] }]])),
    /comic 3 appears twice/);
  assert.throws(() => build([own, { catalogId: 'late', positions: [[4, 6]], additions: [addition] }]),
    /a reused storyline cannot take additions/);
});

test('the two comics Civil War: The Avengers Side gave up each sit once in their storyline', async () => {
  const read = async (path) => JSON.parse(await readFile(new URL(`../src/data/${path}`, import.meta.url), 'utf8'));
  const [manifest, side] = await Promise.all([read('curated-lists.json'), read('civil_war_avengers.json')]);
  const guide = manifest.sectionalGuides.find(({ id }) => id === 'civil-war-to-secret-invasion');
  const placed = guide.storylines.filter(({ additions }) => additions)
    .flatMap(({ id, additions }) => additions.map(({ after, issueId, from }) => [id, after, issueId, from.listId]));
  assert.deepEqual(placed, [
    ['civil-war-to-secret-invasion-avengers-after-civil-war', 69, 21001, 'civil-war-avengers'],
    ['civil-war-to-secret-invasion-avengers-before-secret-invasion', 880, 3984, 'civil-war-avengers'],
  ]);
  assert.equal(side.items.length, 16);
  assert.equal(side.items.some(({ issueId }) => issueId === 21001 || issueId === 3984), false);
  for (const [id, after, issueId] of placed) {
    const payload = await read(`${id.replaceAll('-', '_')}.json`);
    const parent = await read('civil_war_to_secret_invasion.json');
    const at = payload.items.findIndex((item) => item.issueId === issueId);
    assert.equal(payload.items.filter((item) => item.issueId === issueId).length, 1);
    assert.equal(payload.items[at - 1].issueId, parent.items[after - 1].issueId);
  }
});

test('the shipped bridge storylines hold all 903 positions and every reused reading holds its comics', async () => {
  const read = async (path) => JSON.parse(await readFile(new URL(`../src/data/${path}`, import.meta.url), 'utf8'));
  const [manifest, catalog, parentPayload] = await Promise.all([
    read('curated-lists.json'), read('catalog.json'), read('civil_war_to_secret_invasion.json'),
  ]);
  const guide = manifest.sectionalGuides.find(({ id }) => id === 'civil-war-to-secret-invasion');
  const storylines = sectionalStorylinePositions(guide);
  assert.equal(storylines.length, 26);
  assert.deepEqual(storylines.flatMap(({ positions }) => positions).sort((a, b) => a - b),
    Array.from({ length: 903 }, (_, index) => index + 1));
  const reused = storylines.filter(({ own }) => !own).map(({ listId }) => listId);
  const payloadById = new Map(await Promise.all(reused.map(async (id) =>
    [id, await read(catalog.lists.find((list) => list.id === id).file)])));
  assert.doesNotThrow(() => checkReusedStorylines({ guide, parentPayload, payloadById }));
});
