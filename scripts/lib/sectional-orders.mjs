import assert from 'node:assert/strict';
import { sectionalGuideParts, sectionalPartName } from '../../src/js/lib/sectionalGuide.js';
import { readingOrderSubjects } from './chapter-orders.mjs';

export function sectionalPartFile(parentFile, number) {
  return parentFile.replace(/\.json$/u, `_part_${number}.json`);
}

export function sectionalStorylineFile(parentFile, guideId, id) {
  const prefix = `${guideId}-`;
  assert(id.startsWith(prefix) && id.length > prefix.length, `${id}: a storyline id must extend ${guideId}`);
  return parentFile.replace(/\.json$/u, `_${id.slice(prefix.length).replaceAll('-', '_')}.json`);
}

// The storylines a retired guide is shown as on the timeline (owner decision A1, #1594). Every source
// position belongs to exactly one storyline, in source order inside it, so nothing the 903-comic guide
// held is dropped. A storyline that is an existing reading names it instead of copying it.
export function sectionalStorylinePositions(guide) {
  const { id, storylines, layout } = guide;
  assert(guide.retired === true && Array.isArray(storylines) && storylines.length,
    `${id}: storylines belong to a retired guide`);
  const owner = new Map();
  const ids = new Set();
  const entries = storylines.map((entry, index) => {
    const own = typeof entry?.id === 'string';
    const listId = own ? entry.id : entry?.catalogId;
    assert(own !== (typeof entry?.catalogId === 'string') && /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(listId ?? '')
      && !ids.has(listId), `${id}: storyline ${index + 1} needs one new or existing list id`);
    ids.add(listId);
    if (own) {
      assert(listId.startsWith(`${id}-`) && !/-part-\d+$/u.test(listId)
        && typeof entry.name === 'string' && entry.name.trim()
        && typeof entry.description === 'string' && entry.description.trim(),
      `${listId}: a new storyline needs its own id, name and description`);
    }
    assert(Array.isArray(entry.positions) && entry.positions.length, `${listId}: storyline has no positions`);
    const positions = [];
    let previous = 0;
    for (const range of entry.positions) {
      const [first, last] = Array.isArray(range) ? range : [];
      assert(Array.isArray(range) && range.length === 2 && Number.isInteger(first) && Number.isInteger(last) && first > previous
        && last >= first && last <= layout.positionCount, `${listId}: storyline ranges must rise in source order`);
      previous = last;
      for (let at = first; at <= last; at += 1) {
        assert(!owner.has(at), `${listId}: source position ${at} is already in ${owner.get(at)}`);
        owner.set(at, listId);
        positions.push(at);
      }
    }
    return { entry, listId, own, positions };
  });
  assert(owner.size === layout.positionCount, `${id}: storylines must hold every source position once`);
  return entries;
}

// A comic a storyline takes from another list that no longer carries it (owner decision B1, #1594):
// Civil War: The Avengers Side gave up two comics the guide never held. Each sits straight after one
// of the storyline's own source positions, records the list and position it came from, and copies
// its details from a list that still holds the same comic, because the list it came from no longer
// does and nothing may be re-fetched to rebuild a storyline.
function storylineAdditions(listId, entry, positions, lenders) {
  const additions = entry.additions ?? [];
  assert(Array.isArray(additions), `${listId}: additions must be a list`);
  const own = new Set(positions);
  return additions.map((addition) => {
    const { after, issueId, from, detailsFrom } = addition ?? {};
    assert(own.has(after) && Number.isSafeInteger(issueId) && issueId !== 0
      && typeof from?.listId === 'string' && Number.isInteger(from?.position) && from.position >= 1
      && typeof detailsFrom === 'string', `${listId}: an addition needs its place, comic, origin and details`);
    const held = (lenders.get(detailsFrom)?.items ?? []).filter((item) => item?.issueId === issueId);
    assert(held.length === 1 && !held[0].placeholder, `${listId}: ${detailsFrom} does not hold comic ${issueId} once`);
    const item = { ...held[0] };
    delete item.collectedIn;
    return { after, item, record: { after, issueId, from: { listId: from.listId, position: from.position } } };
  });
}

export function buildSectionalStorylines({ order, parentPayload, guide, lenders = new Map() }) {
  if (guide.storylines === undefined) return [];
  const namesByPosition = new Map();
  for (const { first, last, title } of guide.collections ?? []) {
    for (let at = first; at <= last; at += 1) namesByPosition.set(at, title);
  }
  return sectionalStorylinePositions(guide).flatMap(({ entry, listId, own, positions }) => {
    if (!own) {
      assert(entry.additions === undefined, `${listId}: a reused storyline cannot take additions`);
      return [];
    }
    const additions = storylineAdditions(listId, entry, positions, lenders);
    const items = positions.flatMap((at) => {
      const item = { ...parentPayload.items[at - 1] };
      delete item.collectedIn;
      assert(Number.isSafeInteger(item.issueId) && item.issueId !== 0 && !item.placeholder,
        `${listId}: source position ${at} has no comic`);
      const collection = namesByPosition.get(at);
      return [
        collection ? { ...item, collectedIn: collection } : item,
        ...additions.filter((addition) => addition.after === at).map((addition) => addition.item),
      ];
    });
    for (const { item } of additions) {
      assert(items.filter((row) => row.issueId === item.issueId).length === 1, `${listId}: comic ${item.issueId} appears twice`);
    }
    const { name, description } = entry;
    const out = sectionalStorylineFile(order.out, guide.id, listId);
    // Subjects come from the guide's own positions: the Illuminati one-shot's raw series name,
    // "NEW AVENGERS: ILLUMINATI ONE-SHOT 1 (2006 - Present)", would otherwise become a search label
    // beside the New Avengers: Illuminati the storyline already names.
    const subjects = readingOrderSubjects(positions.map((at) => parentPayload.items[at - 1]));
    return [{
      order: {
        ...order, id: listId, name, description, out, catalog: true, timeline: guide.year,
        sectionKind: null, coverIssueId: null, expect: items.length, characters: subjects,
      },
      payload: {
        id: listId,
        name,
        description,
        source: parentPayload.source,
        sourceOrigin: parentPayload.sourceOrigin,
        sourceLicense: parentPayload.sourceLicense,
        generatedAt: parentPayload.generatedAt,
        apiBase: parentPayload.apiBase,
        count: items.length,
        collections: new Set(items.map((item) => item.collectedIn).filter(Boolean)).size,
        placeholders: 0,
        unresolved: [],
        provenance: {
          parentId: order.id,
          positions: entry.positions,
          ...(additions.length ? { additions: additions.map((addition) => addition.record) } : {}),
        },
        items,
      },
    }];
  });
}

// A storyline that reuses an existing reading must hold every comic the guide placed in it, or the
// timeline would quietly drop a comic the bridge used to offer.
export function checkReusedStorylines({ guide, parentPayload, payloadById }) {
  if (guide.storylines === undefined) return;
  for (const { listId, own, positions } of sectionalStorylinePositions(guide)) {
    if (own) continue;
    const payload = payloadById.get(listId);
    assert(Array.isArray(payload?.items), `${guide.id}: storyline ${listId} is not in the catalog`);
    const held = new Set(payload.items.map((item) => item.issueId));
    for (const at of positions) {
      assert(held.has(parentPayload.items[at - 1].issueId),
        `${guide.id}: ${listId} does not hold source position ${at}`);
    }
  }
}

export function buildSectionalFamily({ order, parentPayload, guide }) {
  const { id, name, layout, parts, protectedRanges, collections } = guide;
  assert(id === order.id && name === order.name && layout?.guideId === id && order.catalog === false
    && order.sectionKind === 'reading-blocks', `${id}: inconsistent sectional parent manifest`);
  assert(parentPayload.id === id && parentPayload.source === order.sourcePage
    && Array.isArray(parentPayload.items) && parentPayload.items.length === layout.positionCount
    && parentPayload.count === layout.positionCount && order.expect === layout.positionCount,
  `${id}: parent payload does not match the reviewed source span`);
  assert(Array.isArray(protectedRanges) && Array.isArray(collections), `${id}: missing reviewed source ranges`);
  const derived = sectionalGuideParts(layout, parts, {
    protectedRanges: [...protectedRanges, ...collections.map(({ first, last, title }) => ({ first, last, label: title }))],
  });
  const namesByPosition = new Map();
  for (const { first, last, title } of collections) {
    assert(Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last >= first
      && last <= layout.positionCount && typeof title === 'string' && title.trim(),
    `${id}: invalid reviewed collection block`);
    for (let at = first; at <= last; at += 1) {
      assert(!namesByPosition.has(at), `${id}: overlapping reviewed collection blocks`);
      namesByPosition.set(at, title);
    }
  }
  const keys = new Set();
  return derived.map(({ number, first, last }) => {
    const id = `${order.id}-part-${number}`;
    const { issueIds, description } = parts[number - 1];
    const size = last - first + 1;
    assert(Array.isArray(issueIds) && issueIds.length === size
      && typeof description === 'string' && description.trim(), `${id}: incomplete reviewed part`);
    const items = parentPayload.items.slice(first - 1, last).map(({ collectedIn: _sourceHeading, ...item }, index) => {
      const { issueId } = item;
      assert(Number.isSafeInteger(issueId) && issueId !== 0 && !keys.has(issueId)
        && !item.placeholder && issueId === issueIds[index], `${id}: source issue vector changed at ${first + index}`);
      keys.add(issueId);
      const collection = namesByPosition.get(first + index);
      return collection ? { ...item, collectedIn: collection } : item;
    });
    const childName = sectionalPartName(name, number);
    const out = sectionalPartFile(order.out, number);
    return {
      order: {
        ...order, id, name: childName, description, out, catalog: true, timeline: null,
        sectionKind: null, coverIssueId: null, expect: size, characters: readingOrderSubjects(items),
      },
      payload: {
        id,
        name: childName,
        description,
        source: parentPayload.source,
        sourceOrigin: parentPayload.sourceOrigin,
        sourceLicense: parentPayload.sourceLicense,
        generatedAt: parentPayload.generatedAt,
        apiBase: parentPayload.apiBase,
        count: size,
        collections: new Set(items.map((item) => item.collectedIn).filter(Boolean)).size,
        placeholders: 0,
        unresolved: [],
        provenance: { parentId: order.id, first, last },
        items,
      },
    };
  });
}
