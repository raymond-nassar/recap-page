import { taggedViewer } from './marvelComicsAppUrl.js';
import { hasMetadata, isRead } from './model.js';
import { previewRelatedGuideSteps } from './sectionalGuide.js';

export function isExactGuideComic(comic) {
  const id = comic?.issueId;
  return Number.isSafeInteger(id)
    && (taggedViewer(comic) !== null || (id > 0 && (comic.placeholder !== true || hasMetadata(comic))));
}

function byName(a, b) {
  return a.name.localeCompare(b.name, 'en-US') || a.id.localeCompare(b.id, 'en-US');
}

export function otherGuidesForComic(comic, index, catalog, { currentGuideId, isSaved = () => false } = {}) {
  if (!isExactGuideComic(comic)) return [];
  if (!index || !catalog || catalog.dropped) throw new Error('Guide membership data is unavailable');
  const entries = new Map(catalog.lists.map((guide) => [guide.id, guide]));
  if (entries.size !== index.guides.length || index.guides.some(({ id }) => !entries.has(id))) {
    throw new Error('Guide membership data does not match the catalog');
  }
  return (index.byIssue.get(comic.issueId) ?? [])
    .map((ordinal) => entries.get(index.guides[ordinal].id))
    .filter((guide) => guide.id !== currentGuideId && !isSaved(guide))
    .sort(byName);
}

export class InvalidGuideOrderError extends Error {
  constructor(guideId, message) {
    super(message);
    this.guideId = guideId;
  }
}

function guideRows(guide, order) {
  if (order?.id !== guide.id || !Array.isArray(order.items)
    || (order.unresolved !== undefined && !Array.isArray(order.unresolved))) {
    throw new InvalidGuideOrderError(guide.id, 'Invalid guide order');
  }
  const rows = new Map();
  let hasGaps = Boolean(order.unresolved?.length);
  for (const item of order.items) {
    if (!Number.isSafeInteger(item?.issueId) || item.issueId === 0
      || (item.title != null && (typeof item.title !== 'string' || !item.title.trim()))) {
      throw new InvalidGuideOrderError(guide.id, 'Invalid comic in guide order');
    }
    if (!isExactGuideComic(item)) hasGaps = true;
    else if (!rows.has(item.issueId)) rows.set(item.issueId, item);
  }
  const part = guide.sectionalPart ?? guide.readElsewherePart ?? guide.relatedGuidePart;
  return {
    rows,
    hasGaps,
    hasLinkedSections: previewRelatedGuideSteps(guide.id).length > 0
      || Boolean(part?.steps.some(({ kind }) => kind === 'elsewhere' || kind === 'guide-link')),
  };
}

export function compareGuideOrders(firstGuide, firstOrder, secondGuide, secondOrder, state) {
  if (firstGuide.id === secondGuide.id) throw new Error('Choose two different guides');
  const { rows: firstRows, ...firstNotes } = guideRows(firstGuide, firstOrder);
  const { rows: secondRows, ...secondNotes } = guideRows(secondGuide, secondOrder);
  const shared = [...firstRows.values()].filter(({ issueId }) => secondRows.has(issueId));
  function only(rows, outside) {
    const comics = [...rows.values()].filter(({ issueId }) => !outside.has(issueId));
    return { comics, unread: comics.filter(({ issueId }) => !isRead(state, issueId)).length };
  }
  return {
    shared,
    firstOnly: { ...only(firstRows, secondRows), ...firstNotes },
    secondOnly: { ...only(secondRows, firstRows), ...secondNotes },
  };
}
