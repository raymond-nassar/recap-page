// A sectional guide keeps a source's own order and adds pause notes, a link to an event guide and
// return points that lead back into the same guide. A long source page can be laid out as several
// smaller guides without making a second copy of the source.

// Owner-approved reader copy, 2026-11-24. Do not paraphrase.
export const SECTIONAL_GUIDE_COPY = Object.freeze({
  pauseReturn: 'Pause here. Come back after World War Hulk.',
  pauseHeroesForHire: 'Pause here. Issues 11 to 15 are in World War Hulk.',
  openEvent: 'Open World War Hulk',
  continueHeading: 'Continue after World War Hulk',
  openNext: 'Open Secret Invasion',
  linkFailed: "This list couldn't be opened. You can keep reading this guide.",
});

// Owner-approved reader copy, 2026-11-30 (#1594, C1), keyed by the list that holds the comics.
// Do not paraphrase.
export const READ_ELSEWHERE_COPY = Object.freeze({
  axis: 'The next comics are in AXIS.',
  'avengers-standoff': 'The next comics are in Avengers: Standoff.',
  'civil-war-ii': 'The next comics are in Civil War II.',
});

// Owner-approved reader copy, 2026-12-07, keyed by the list a related link opens. Do not paraphrase.
export const RELATED_GUIDE_COPY = Object.freeze({
  'x-of-swords': 'Open the full X of Swords reading list',
});

function position(value, count, label) {
  if (!Number.isInteger(value) || value < 1 || value > count) {
    throw new Error(`${label} must be a source position from 1 to ${count}`);
  }
  return value;
}

function copyKey(key, label) {
  if (!Object.hasOwn(SECTIONAL_GUIDE_COPY, key)) throw new Error(`${label} has no approved copy`);
  return key;
}

// Returns the guide in source order: every position exactly once, with each note, link and return
// point at its pinned place. Return points lead back to positions already passed, so following one
// stays in this guide.
export function sectionalGuideSteps(layout) {
  const count = layout?.positionCount;
  if (!Number.isInteger(count) || count < 1) throw new Error('A sectional guide needs its position count');
  const { event = null, next = null } = layout;
  let eventAfter = null;
  if (event !== null) {
    eventAfter = position(event.afterPosition, count, 'The event link');
    copyKey(event.copy, 'The event link');
  }
  if (next !== null) {
    if (position(next.afterPosition, count, 'The next link') !== count) {
      throw new Error('The next link must follow the last position');
    }
    copyKey(next.copy, 'The next link');
  }
  // A pause promises a return after the event, so a guide that pauses must hold that event's link.
  if ((layout.pauses ?? []).length && eventAfter === null) {
    throw new Error('A guide with pauses needs its event link');
  }

  const before = new Map();
  const after = new Map();
  const add = (map, at, step) => map.set(at, [...(map.get(at) ?? []), step]);
  for (const marker of layout.markers ?? []) {
    if (marker.copy !== null) copyKey(marker.copy, 'A source marker');
    add(before, position(marker.beforePosition, count, 'A source marker'), { kind: 'marker', ...marker });
  }

  const returns = [];
  const resumed = new Set();
  let previous = 0;
  for (const pause of layout.pauses ?? []) {
    const at = position(pause.afterPosition, count, 'A pause');
    if (at <= previous) throw new Error('Pauses must follow source order');
    if (at >= eventAfter) throw new Error('A pause must come before the event link');
    previous = at;
    copyKey(pause.copy, 'A pause');
    if (pause.resumeAt === null) {
      if (pause.copy !== 'pauseHeroesForHire') throw new Error('A pause without a return point needs its own copy');
    } else {
      const resumeAt = position(pause.resumeAt, count, 'A return point');
      if (pause.copy !== 'pauseReturn') throw new Error('A pause with a return point needs the return copy');
      if (resumeAt <= at || resumeAt > eventAfter) throw new Error('A return point must lie between its pause and the event');
      if (resumed.has(resumeAt)) throw new Error('Two pauses return to the same position');
      resumed.add(resumeAt);
      returns.push({ kind: 'return-point', title: pause.title, position: resumeAt });
    }
    add(after, at, { kind: 'pause', title: pause.title, copy: pause.copy, resumeAt: pause.resumeAt });
  }

  if (event !== null) {
    add(after, eventAfter, { kind: 'guide-link', catalogId: event.catalogId, copy: event.copy });
    if (returns.length) {
      add(after, eventAfter, { kind: 'heading', copy: 'continueHeading' });
      for (const point of returns) add(after, eventAfter, point);
    }
  }
  if (next !== null) add(after, count, { kind: 'guide-link', catalogId: next.catalogId, copy: next.copy });

  const steps = [];
  for (let at = 1; at <= count; at += 1) {
    steps.push(...(before.get(at) ?? []), { kind: 'position', position: at }, ...(after.get(at) ?? []));
  }
  return steps;
}

// Owner-approved part templates, 2026-11-25. "Part N" is our presentation of one source, not a
// section the source defines.
export const SECTIONAL_PART_LIMITS = Object.freeze({ min: 18, max: 75 });

export function sectionalPartName(sourceTitle, number) {
  if (!Number.isInteger(number) || number < 1) throw new Error('A part needs its number');
  return `${sourceTitle}: Part ${number}`;
}

export function sectionalPartDescription(firstComic, lastComic) {
  if (!firstComic || !lastComic) throw new Error('A part description needs its first and last comic');
  return `Read from ${firstComic} through ${lastComic}.`;
}

// Splits one source's steps into separately addable parts without moving a step. Parts must cover
// every position once, in order, within the approved size limits, and never cut a protected block
// such as a collected edition or an original run. A return point keeps its source position and
// gains the part it lands in, so the continue group after the event can lead back across parts.
export function sectionalGuideParts(layout, parts, { protectedRanges = [] } = {}) {
  const steps = sectionalGuideSteps(layout);
  if (!Array.isArray(parts) || !parts.length) throw new Error('A split guide needs its parts');
  let expected = 1;
  parts.forEach((part, index) => {
    if (part.first !== expected || !Number.isInteger(part.last) || part.last < part.first) {
      throw new Error('Parts must cover every source position once, in order');
    }
    const size = part.last - part.first + 1;
    if (size < SECTIONAL_PART_LIMITS.min || size > SECTIONAL_PART_LIMITS.max) {
      throw new Error(`Part ${index + 1} must hold ${SECTIONAL_PART_LIMITS.min} to ${SECTIONAL_PART_LIMITS.max} comics`);
    }
    expected = part.last + 1;
  });
  if (expected !== layout.positionCount + 1) throw new Error('Parts must cover every source position once, in order');
  for (const range of protectedRanges) {
    if (!Number.isInteger(range?.first) || !Number.isInteger(range?.last)
      || range.first < 1 || range.last < range.first || range.last > layout.positionCount) {
      throw new Error('Invalid sectional protected range');
    }
    if (parts.some((part) => part.first > range.first && part.first <= range.last)) {
      throw new Error(`A part boundary would split ${range.label}`);
    }
  }

  const partOf = (at) => parts.findIndex((part) => at >= part.first && at <= part.last) + 1;
  const result = parts.map((part, index) => ({ number: index + 1, first: part.first, last: part.last, steps: [] }));
  let anchor = 1;
  for (const step of steps) {
    if (step.kind === 'position') anchor = step.position;
    // A marker precedes its position, so it belongs to that position's part.
    const at = step.kind === 'marker' ? step.beforePosition : anchor;
    const owner = result[partOf(at) - 1];
    if (step.kind === 'position') {
      owner.steps.push({ ...step, localPosition: step.position - owner.first + 1 });
    } else if (step.kind === 'return-point') {
      const target = result[partOf(step.position) - 1];
      owner.steps.push({ ...step, part: target.number, localPosition: step.position - target.first + 1 });
    } else {
      owner.steps.push(step);
    }
  }
  return result;
}

export function sectionalCatalogGroups(groups, lists) {
  if (groups === undefined) return [];
  if (!Array.isArray(groups)) throw new Error('Invalid sectional guide catalog');
  const byId = new Map(lists.map((list) => [list.id, list]));
  const seen = new Set(byId.keys());
  return groups.map(({ id, name, year, retired = false, storylines, layout, parts }) => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id ?? '') || seen.has(id)
      || typeof name !== 'string' || !name.trim() || !Number.isInteger(year) || year < 1939
      || layout?.guideId !== id || typeof retired !== 'boolean' || (storylines !== undefined && !retired)) {
      throw new Error('Invalid sectional guide placement');
    }
    seen.add(id);
    const derived = sectionalGuideParts(layout, parts);
    const issues = new Set();
    const options = derived.map(({ number, first, last, steps }) => {
      const { issueIds } = parts[number - 1];
      const list = byId.get(`${id}-part-${number}`);
      if (!list || list.name !== sectionalPartName(name, number) || list.count !== last - first + 1
        || !Array.isArray(issueIds) || issueIds.length !== list.count) {
        throw new Error(`${id} has an incomplete or inconsistent part ${number}`);
      }
      for (const key of issueIds) {
        if (!Number.isSafeInteger(key) || key === 0 || issues.has(key)) {
          throw new Error(`${id} part ${number} has an invalid or repeated comic identity`);
        }
        issues.add(key);
      }
      list.sectionalPart = {
        issueIds,
        steps: steps.map((step) => step.kind === 'return-point'
          ? { ...step, catalogId: `${id}-part-${step.part}` }
          : step),
      };
      return { label: list.name, list, savedAs: [] };
    });
    // A retired guide is no longer offered as a card of parts (owner decision A1, #1594). Its parts
    // stay in the catalog so a saved part keeps its notes and return links, and its storylines are
    // drawn under one section heading in its year instead.
    if (retired) {
      const section = storylineSection(id, name, year, storylines, byId);
      return {
        key: `placement:${id}`, name, year, placement: true, sectional: true, retired: true,
        options, lists: options.map(({ list }) => list), section,
      };
    }
    return {
      key: `placement:${id}`, name, year, placement: true, sectional: true,
      options, lists: options.map(({ list }) => list),
    };
  });
}

function storylineSection(id, name, year, storylines, byId) {
  if (storylines === undefined) return null;
  if (!Array.isArray(storylines) || !storylines.length) throw new Error(`${id} has no storylines`);
  const members = storylines.map((listId, rank) => {
    const list = typeof listId === 'string' ? byId.get(listId) : null;
    if (!list || list.sectionalPart || list.timelineSection) {
      throw new Error(`${id} has a missing or repeated storyline`);
    }
    list.timelineSection = { key: id, name, year, rank };
    return list;
  });
  return { key: id, name, year, lists: members };
}

// A list that leaves its shared comics to the lists that tell them keeps one plain row wherever a
// run of them was, so its source order still reads whole (#1594, C1). Every source position is
// either kept here, in order, or named with the list that holds it, and a row never links.
export function readElsewherePart(record) {
  const { issueIds, groups } = record ?? {};
  if (!Array.isArray(issueIds) || !issueIds.length || !Array.isArray(groups) || !groups.length
    || new Set(issueIds).size !== issueIds.length
    || issueIds.some((key) => !Number.isSafeInteger(key) || key === 0)) {
    throw new Error('A list read elsewhere needs its kept comics and where the rest are');
  }
  const destination = new Map();
  for (const group of groups) {
    const { catalogId, positions } = group ?? {};
    if (!Object.hasOwn(READ_ELSEWHERE_COPY, catalogId) || !Array.isArray(positions) || !positions.length) {
      throw new Error('A comic read elsewhere needs a list with approved copy');
    }
    for (const at of positions) {
      if (!Number.isInteger(at) || at < 1 || destination.has(at)) {
        throw new Error('Each source position is read elsewhere at most once');
      }
      destination.set(at, catalogId);
    }
  }
  const count = issueIds.length + destination.size;
  if ([...destination.keys()].some((at) => at > count)) {
    throw new Error('A source position read elsewhere is past the end of the list');
  }
  const steps = [];
  let local = 0;
  let previous = null;
  for (let at = 1; at <= count; at += 1) {
    const elsewhere = destination.get(at) ?? null;
    if (elsewhere === null) {
      local += 1;
      steps.push({ kind: 'position', position: at, localPosition: local });
    } else if (elsewhere !== previous) {
      steps.push({ kind: 'elsewhere', catalogId: elsewhere, title: READ_ELSEWHERE_COPY[elsewhere] });
    }
    previous = elsewhere;
  }
  return { issueIds: [...issueIds], steps };
}

// An ordinary list that links to a fuller guide keeps every comic, in order, and shows each link
// just before the comic it was pinned to. The link names that comic as well as its position, so a
// record whose comics have moved fails here rather than putting the link beside a different one.
export function relatedGuidePart(record) {
  const { issueIds, links } = record ?? {};
  if (!Array.isArray(issueIds) || !issueIds.length || !Array.isArray(links) || !links.length
    || new Set(issueIds).size !== issueIds.length
    || issueIds.some((key) => !Number.isSafeInteger(key) || key === 0)) {
    throw new Error('A related link needs the comics of its list');
  }
  const before = new Map();
  for (const link of links) {
    const { catalogId, beforePosition, beforeIssueId } = link ?? {};
    if (!link || typeof link !== 'object'
      || Object.keys(link).some((key) => !['catalogId', 'beforePosition', 'beforeIssueId'].includes(key))
      || !Object.hasOwn(RELATED_GUIDE_COPY, catalogId)
      || !Number.isInteger(beforePosition) || beforePosition < 1 || beforePosition > issueIds.length
      || issueIds[beforePosition - 1] !== beforeIssueId || before.has(beforePosition)) {
      throw new Error('A related link must name an approved list and the comic it comes before');
    }
    before.set(beforePosition, catalogId);
  }
  const steps = [];
  issueIds.forEach((_, index) => {
    const at = index + 1;
    const catalogId = before.get(at);
    if (catalogId) steps.push({ kind: 'guide-link', catalogId, title: RELATED_GUIDE_COPY[catalogId] });
    steps.push({ kind: 'position', position: at, localPosition: at });
  });
  return { issueIds: [...issueIds], steps };
}

// Only the exact source vector can carry its notes. A saved copy may have been rearranged or
// shortened, in which case headings and return points must not move onto other comics.
export function sectionalReadingRows(part, items) {
  if (!part || items.length !== part.issueIds.length
    || items.some((item, index) => item.issueId !== part.issueIds[index])) return null;
  const before = new Map();
  let pending = [];
  for (const step of part.steps) {
    if (step.kind !== 'position') {
      pending.push(step);
    } else if (pending.length) {
      before.set(items[step.localPosition - 1].issueId, pending);
      pending = [];
    }
  }
  return { before, after: pending };
}

// Opening a linked guide never marks anything read and never leaves this guide on failure.
export async function openLinkedGuide({ link, currentGuideId, open }) {
  let opened;
  try {
    opened = (await open(link.catalogId)) === true;
  } catch {
    opened = false;
  }
  return opened
    ? { opened: true, guideId: link.catalogId, message: null }
    : { opened: false, guideId: currentGuideId, message: SECTIONAL_GUIDE_COPY.linkFailed };
}

export function previewRelatedGuideSteps(guideId) {
  return guideId === 'secret-empire-event' ? [
    { kind: 'guide-link', catalogId: 'road-to-secret-empire', title: 'Road to Secret Empire' },
  ] : [];
}
