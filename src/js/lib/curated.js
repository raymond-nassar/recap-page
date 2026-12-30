// The curated-list manifest.
//
// A curated reading list is defined entirely by data: `src/data/curated-lists.json` names the
// order to vendor and the editorial metadata a reader sees before importing it. The vendor
// script reads the manifest and derives both the pinned order file and the catalog entry from
// it, so adding a list means adding a manifest entry, with no application logic changes.
//
// An order comes from exactly one of two places: `sourceUrl` fetches it from an upstream
// publisher over https, or `sourceFile` reads a checklist authored in this repository. The
// second exists because not every reading order has an upstream to point at; an order compiled
// by hand would otherwise have to be published somewhere else first just to be vendored back in.
//
// A malformed entry is a maintainer's mistake, not a reader's, so it is reported with the
// reason rather than dropped: silently vendoring a shorter catalog is how a list goes missing
// without anyone noticing.

import {
  LIST_AUDIENCES,
  LIST_TYPES,
  MAX_STORY_TONES,
  MAX_STORY_TYPES,
  READING_DEPTHS,
  SPOTLIGHT_KINDS,
  STORY_TONES,
  STORY_TYPES,
  safeFile,
  safeOrderFile,
  storyKey,
} from './catalog.js';
import { copyUniverseListFields, universeListProblems } from './universeSchema.js';
import { READ_ELSEWHERE_COPY, RELATED_GUIDE_COPY } from './sectionalGuide.js';
import { HOST_DIVIDER_LABEL_MAX } from './hostDividers.js';
import { copySourceCredits, readingNoteProblem, sourceCreditsProblem } from './sourceCredits.js';

const RELATED_GUIDE_KEYS = new Set(['catalogId', 'beforePosition', 'beforeIssueId', 'destinationVectorDigest']);

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

const strings = (v) => (Array.isArray(v) ? [...new Set(v.map(str).filter(Boolean))] : []);

// An SPDX expression: identifiers of letters, digits, dot, plus and hyphen, optionally joined by
// AND, OR or WITH. Deliberately not a list of known identifiers, which is the enumeration this
// repository has been bitten by; the shape is what distinguishes a licence from a sentence.
const SPDX = /^[A-Za-z0-9.+-]+(?: (?:AND|OR|WITH) [A-Za-z0-9.+-]+)*$/;

const DISCOVERY_TAG_FIELDS = ['storyTypes', 'tones'];

// Story types and tones are closed for the same reason audience is. They are capped because a list
// tagged with everything it touches answers every search and so stops answering any.
function discoveryTagProblem(field, tags) {
  const [vocabulary, max] = field === 'storyTypes'
    ? [STORY_TYPES, MAX_STORY_TYPES]
    : [STORY_TONES, MAX_STORY_TONES];
  const known = Object.keys(vocabulary);
  if (!Array.isArray(tags) || !tags.length || tags.length > max
    || tags.some((tag) => !known.includes(tag)) || new Set(tags).size !== tags.length) {
    return `${field} must list 1 to ${max} unique values from ${known.join(', ')} when present`;
  }
  return null;
}

// Orders are fetched over the network at vendor time, so the manifest may only point at https.
function httpsUrl(v) {
  const s = str(v);
  if (!s) return null;
  try {
    return new URL(s).protocol === 'https:' ? s : null;
  } catch {
    return null;
  }
}

function checkEntry(raw, index, seen, sectionalIds) {
  const errors = [];
  const at = (msg) => errors.push(`entry ${index}: ${msg}`);

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { entry: null, errors: [`entry ${index}: is not an object`] };
  }

  const id = str(raw.id);
  const name = str(raw.name);
  const out = safeFile(raw.out);
  const sourceUrl = httpsUrl(raw.sourceUrl);
  const sourceFile = safeOrderFile(raw.sourceFile);
  const sourceSection = str(raw.sourceSection);
  const partitionFile = safeFile(raw.partitionFile);
  const sectional = sectionalIds.has(id);
  const parent = partitionFile || sectional;

  if (!id) at('has no id');
  else if (seen.has(id)) at(`duplicate id "${id}"`);
  if (!name) at('has no name');
  if (!out) at('has no usable output file name (expected a plain *.json name)');
  // Exactly one origin. Accepting both would leave which one actually got vendored decided by
  // the order of checks in another file, and the attribution the reader sees possibly describing
  // the one that lost. Each way of getting it wrong is named separately, because "no source"
  // sends a maintainer looking for a missing line when the real problem is a typo in one.
  if (raw.sourceUrl != null && !sourceUrl) at('has a sourceUrl that is not https');
  if (raw.sourceFile != null && !sourceFile) at('has a sourceFile that is not a plain *.md name');
  if (sourceUrl && sourceFile) at('has both sourceUrl and sourceFile; an order comes from one place');
  else if (!sourceUrl && !sourceFile && raw.sourceUrl == null && raw.sourceFile == null) {
    at('has no sourceUrl or sourceFile to vendor from');
  }
  if (raw.sourceSection != null && !sourceSection) {
    at('sourceSection must be a non-empty string when present');
  }
  if (Object.hasOwn(raw, 'sectionKind')
    && (raw.sectionKind !== 'reading-blocks' || !sourceFile || partitionFile)) {
    at('sectionKind must be reading-blocks on a local checklist without a chapter partition');
  }
  if (raw.partitionFile != null && !partitionFile) {
    at('partitionFile must be a plain *.json name when present');
  }
  if (raw.catalog != null && typeof raw.catalog !== 'boolean') {
    at('catalog must be true or false when present');
  }
  if (sectional && (partitionFile || sourceSection || raw.sectionKind !== 'reading-blocks')) {
    at('a sectional parent needs reading blocks, not a chapter partition or an upstream source section');
  }
  if (parent && raw.catalog !== false) {
    at('a partition parent must declare catalog: false');
  } else if (parent && !sourceFile) {
    at('a partition parent must use a local sourceFile');
  } else if (raw.catalog === false && !parent) {
    at('catalog: false is only valid on a partition parent');
  }
  if (Object.hasOwn(raw, 'storylines') && (partitionFile || typeof raw.storylines !== 'boolean')) {
    at('storylines must be a literal boolean on an ordinary list, never a partition parent');
  }
  if (Object.hasOwn(raw, 'storylinesChildren')) {
    const ids = raw.storylinesChildren;
    if (!partitionFile || !Array.isArray(ids)
      || ids.some((child) => typeof child !== 'string' || !child || child !== child.trim())
      || new Set(ids).size !== ids.length) {
      at('storylinesChildren must be unique exact child IDs on a partition parent');
    }
  }
  if (!str(raw.sourceOrigin)) at('has no sourceOrigin');
  // A second site that supplied part of the order (owner decision, 2026-12-01). Its grant asks for
  // credit and a link, so only a web page other than the main source is accepted.
  if (Object.hasOwn(raw, 'picksSource')
    && (!httpsUrl(raw.picksSource) || raw.picksSource !== raw.picksSource.trim()
      || raw.picksSource === (httpsUrl(raw.sourcePage) ?? sourceUrl))) {
    at('picksSource must be an https page other than the main source when present');
  }
  if (Object.hasOwn(raw, 'sourceCredits')) {
    const problem = sourceCreditsProblem(raw.sourceCredits, httpsUrl(raw.sourcePage) ?? sourceUrl);
    if (problem) at(problem);
  }
  if (Object.hasOwn(raw, 'readingNote')) {
    const problem = readingNoteProblem(raw.readingNote);
    if (problem) at(problem);
  }
  // Origin and licence are different claims and were one field until BL-099. Ten of the twelve
  // values that field held were prose about where an order came from, which is not a grant of
  // anything, and the two that named a licence named one the upstream states for its Python
  // distribution rather than for the file vendored here. So the shape is checked: a licence is
  // an SPDX expression and nothing else, which refuses every one of those ten by construction.
  //
  // The type is checked rather than coerced, because coercing loses the one distinction this
  // field exists to keep. `String(true)` is SPDX-shaped and passes, and the value is then stored
  // through str(), which yields null for a non-string. A boolean would have been recorded as "no
  // licence established", which is a claim nobody made.
  if (raw.sourceLicense != null && !(typeof raw.sourceLicense === 'string' && SPDX.test(raw.sourceLicense.trim()))) {
    at('sourceLicense must be an SPDX expression, or null when no licence is conveyed with the order; describe where it came from in sourceOrigin');
  }
  if (!LIST_TYPES.includes(raw.type)) at(`type must be one of ${LIST_TYPES.join(', ')}`);
  if (!READING_DEPTHS.includes(raw.depth)) at(`depth must be one of ${READING_DEPTHS.join(', ')}`);
  if (raw.type === 'character-run' && !SPOTLIGHT_KINDS.includes(raw.spotlightKind)) {
    at(`spotlightKind must be one of ${SPOTLIGHT_KINDS.join(', ')} for a character-run`);
  } else if (raw.type !== 'character-run' && Object.hasOwn(raw, 'spotlightKind')) {
    at('spotlightKind is only valid on a character-run');
  }
  // Checked against the closed list rather than stored as given, so a typo cannot quietly leave a
  // list out of the category that selects on it.
  if (Object.hasOwn(raw, 'audience') && !LIST_AUDIENCES.includes(raw.audience)) {
    at(`audience must be one of ${LIST_AUDIENCES.join(', ')} when present`);
  }
  // Story types and tones are refused on a partition parent, which is never shown, so a tag there
  // would describe nothing.
  for (const field of DISCOVERY_TAG_FIELDS) {
    if (!Object.hasOwn(raw, field)) continue;
    if (partitionFile) at(`${field} belongs on a listed reading, not a partition parent`);
    else {
      const problem = discoveryTagProblem(field, raw[field]);
      if (problem) at(problem);
    }
  }
  if (partitionFile && (Object.hasOwn(raw, 'universeIds') || Object.hasOwn(raw, 'universeScopes'))) {
    at('universe metadata belongs on a listed reading, not a partition parent');
  }
  for (const problem of universeListProblems(raw)) at(problem);
  // A partition parent's chapters are generated, so their tags are held here keyed by exact child
  // ID, beside storylinesChildren, rather than in the chapter ledger whose boundaries the owner
  // approved. The build refuses an ID that is not one of the ledger's chapters.
  if (Object.hasOwn(raw, 'chapterTags')) {
    const tagsById = raw.chapterTags;
    if (!partitionFile || !tagsById || typeof tagsById !== 'object' || Array.isArray(tagsById)) {
      at('chapterTags must be an object keyed by exact child IDs on a partition parent');
    } else {
      for (const [child, tags] of Object.entries(tagsById)) {
        const label = `chapterTags["${child}"]`;
        if (!child || child !== child.trim()) at(`${label} must be keyed by an exact child ID`);
        if (!tags || typeof tags !== 'object' || Array.isArray(tags)
          || Object.keys(tags).some((key) => !DISCOVERY_TAG_FIELDS.includes(key))) {
          at(`${label} may hold only ${DISCOVERY_TAG_FIELDS.join(' and ')}`);
          continue;
        }
        if (!Object.hasOwn(tags, 'storyTypes')) at(`${label} must list at least one story type`);
        for (const field of DISCOVERY_TAG_FIELDS) {
          if (!Object.hasOwn(tags, field)) continue;
          const problem = discoveryTagProblem(field, tags[field]);
          if (problem) at(`${label} ${problem}`);
        }
      }
    }
  }
  if (raw.expect != null && !(Number.isInteger(raw.expect) && raw.expect > 0)) {
    at('expect must be a positive whole number of issues when present');
  }
  // A variant name only means something relative to the story it varies from.
  if (!str(raw.group) && (str(raw.variant) || str(raw.groupName))) {
    at('variant and groupName need a group to belong to');
  }
  // Editorial, so it has to be stated rather than inferred, and a truthy string would make
  // "beginner": "no" mean beginner-friendly.
  if (raw.beginner != null && typeof raw.beginner !== 'boolean') {
    at('beginner must be true or false when present');
  }
  // The issue whose cover represents the order. It has to be a real Marvel issue id; the
  // vendor script additionally checks that the issue is in this order.
  if (raw.coverIssueId != null && !(Number.isInteger(raw.coverIssueId) && raw.coverIssueId > 0)) {
    at('coverIssueId must be a positive whole Marvel issue id when present');
  }
  // Where the order sits in the Marvel story, as the year its reading starts. Editorial for the
  // same reason `beginner` is: it cannot be read off the issues. An order that opens in 2004 and
  // then works back to 1966 begins in neither year, and the earliest issue in a file is not
  // where a reader starts. 1939 is Marvel Comics #1, so nothing can begin before it.
  if (raw.timeline != null && !(Number.isInteger(raw.timeline) && raw.timeline >= 1939)) {
    at('timeline must be a whole year of 1939 or later when present');
  }
  // Source positions this list leaves to the list that holds them (#1594, C1). The vendor script
  // checks each comic is really in that list; here only the shape and the approved copy are.
  if (Object.hasOwn(raw, 'readElsewhere')) {
    const groups = raw.readElsewhere;
    const positions = Array.isArray(groups) ? groups.flatMap((group) => group?.positions ?? []) : [];
    if (parent || !sourceFile || !Array.isArray(groups) || !groups.length
      || groups.some((group) => !group || typeof group !== 'object'
        || Object.keys(group).some((key) => key !== 'catalogId' && key !== 'positions')
        || !Object.hasOwn(READ_ELSEWHERE_COPY, group.catalogId) || group.catalogId === id
        || !Array.isArray(group.positions) || !group.positions.length)
      || positions.some((value) => !Number.isInteger(value) || value < 1)
      || new Set(positions).size !== positions.length) {
      at('readElsewhere must name approved lists and unique source positions on an ordinary local list');
    }
  }
  // A link to a fuller list, pinned to the reviewed comics at both ends. The vendor script checks
  // the digests and the anchor comic against the payloads; here only the shape and the copy are.
  if (Object.hasOwn(raw, 'relatedGuides')) {
    const record = raw.relatedGuides;
    const links = record?.links;
    const digest = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
    const positions = Array.isArray(links) ? links.map((link) => link?.beforePosition) : [];
    if (parent || !sourceFile || Object.hasOwn(raw, 'readElsewhere')
      || !record || typeof record !== 'object' || Array.isArray(record)
      || Object.keys(record).some((key) => key !== 'sourceVectorDigest' && key !== 'links')
      || !digest(record.sourceVectorDigest) || !Array.isArray(links) || !links.length
      || links.some((link) => !link || typeof link !== 'object'
        || Object.keys(link).some((key) => !RELATED_GUIDE_KEYS.has(key))
        || !Object.hasOwn(RELATED_GUIDE_COPY, link.catalogId) || link.catalogId === id
        || !Number.isInteger(link.beforePosition) || link.beforePosition < 1
        || !Number.isSafeInteger(link.beforeIssueId) || link.beforeIssueId === 0
        || !digest(link.destinationVectorDigest))
      || new Set(positions).size !== positions.length) {
      at('relatedGuides must pin approved lists to reviewed comics on an ordinary local list');
    }
  }
  // Host dividers, pinned to the approved comics. The vendor script checks the digest and each
  // starting comic against the payload; here only the shape, the order and the labels are.
  if (Object.hasOwn(raw, 'hostDividers')) {
    const record = raw.hostDividers;
    const dividers = record?.dividers;
    const keys = new Set(['beforePosition', 'beforeIssueId', 'label']);
    const shapeOk = record && typeof record === 'object' && !Array.isArray(record)
      && Object.keys(record).every((key) => key === 'sourceVectorDigest' || key === 'dividers')
      && typeof record.sourceVectorDigest === 'string' && /^[0-9a-f]{64}$/.test(record.sourceVectorDigest)
      && Array.isArray(dividers) && dividers.length > 0
      && dividers.every((divider, index) => divider && typeof divider === 'object'
        && Object.keys(divider).every((key) => keys.has(key))
        && Number.isInteger(divider.beforePosition)
        && (index === 0 ? divider.beforePosition === 1 : divider.beforePosition > dividers[index - 1].beforePosition)
        && Number.isSafeInteger(divider.beforeIssueId) && divider.beforeIssueId !== 0
        && typeof divider.label === 'string' && divider.label.trim() !== '' && divider.label === divider.label.trim()
        && divider.label.length <= HOST_DIVIDER_LABEL_MAX);
    if (parent || !shapeOk) at('hostDividers must start at the first comic and name each comic a label starts at');
  }
  if (errors.length) return { entry: null, errors };

  return {
    entry: {
      id,
      name,
      out,
      sourceUrl,
      sourceFile,
      partitionFile,
      catalog: raw.catalog !== false,
      ...(partitionFile
        ? {
          ...(Object.hasOwn(raw, 'storylinesChildren') ? { storylinesChildren: [...raw.storylinesChildren] } : {}),
          ...(Object.hasOwn(raw, 'chapterTags')
            ? {
              chapterTags: Object.fromEntries(Object.entries(raw.chapterTags).map(([child, tags]) => [child, {
                storyTypes: [...tags.storyTypes],
                ...(Object.hasOwn(tags, 'tones') ? { tones: [...tags.tones] } : {}),
              }])),
            }
            : {}),
        }
        : { storylines: raw.storylines === true }),
      // The page a reader can open is not always the raw file we fetch; fall back to the raw
      // URL so attribution is never blank. An order authored here has no upstream page, so it
      // is credited by sourceOrigin alone rather than given a link that goes nowhere.
      sourcePage: httpsUrl(raw.sourcePage) ?? sourceUrl,
      ...(Object.hasOwn(raw, 'picksSource') ? { picksSource: raw.picksSource } : {}),
      ...(Object.hasOwn(raw, 'sourceCredits') ? { sourceCredits: copySourceCredits(raw.sourceCredits) } : {}),
      ...(Object.hasOwn(raw, 'readingNote') ? { readingNote: raw.readingNote } : {}),
      sourceSection,
      ...(Object.hasOwn(raw, 'sectionKind') ? { sectionKind: raw.sectionKind } : {}),
      sourceOrigin: str(raw.sourceOrigin),
      sourceLicense: str(raw.sourceLicense),
      description: str(raw.description),
      type: raw.type,
      depth: raw.depth,
      ...(raw.type === 'character-run' ? { spotlightKind: raw.spotlightKind } : {}),
      ...(Object.hasOwn(raw, 'audience') ? { audience: raw.audience } : {}),
      ...copyUniverseListFields(raw),
      ...(Object.hasOwn(raw, 'storyTypes') ? { storyTypes: [...raw.storyTypes] } : {}),
      ...(Object.hasOwn(raw, 'tones') ? { tones: [...raw.tones] } : {}),
      characters: strings(raw.characters),
      keywords: strings(raw.keywords),
      // Optional: ties this order to a story that has more than one reading path.
      group: str(raw.group),
      groupName: str(raw.groupName),
      variant: str(raw.variant),
      // Optional editorial flag: the order opens the story it tells, so a reader can start
      // here without having read something else first.
      beginner: raw.beginner === true,
      // Optional: the issue whose cover stands for the order on a card. Left null, the
      // vendor script uses the first issue in the order that has cover art.
      coverIssueId: Number.isInteger(raw.coverIssueId) && raw.coverIssueId > 0 ? raw.coverIssueId : null,
      // Optional: the year this order's reading starts. Null means it ranges across the
      // timeline rather than taking a place on it, which is what a best-of does.
      timeline: Number.isInteger(raw.timeline) && raw.timeline >= 1939 ? raw.timeline : null,
      expect: Number.isInteger(raw.expect) ? raw.expect : null,
      ...(Object.hasOwn(raw, 'readElsewhere') ? {
        readElsewhere: raw.readElsewhere.map(({ catalogId, positions }) => ({ catalogId, positions: [...positions] })),
      } : {}),
      ...(Object.hasOwn(raw, 'relatedGuides') ? {
        relatedGuides: {
          sourceVectorDigest: raw.relatedGuides.sourceVectorDigest,
          links: raw.relatedGuides.links.map((link) => ({ ...link })),
        },
      } : {}),
      ...(Object.hasOwn(raw, 'hostDividers') ? {
        hostDividers: {
          sourceVectorDigest: raw.hostDividers.sourceVectorDigest,
          dividers: raw.hostDividers.dividers.map(({ beforePosition, beforeIssueId, label }) => ({ beforePosition, beforeIssueId, label })),
        },
      } : {}),
    },
    errors: [],
  };
}

// A named ordered reading path through the catalog: the stops a reader works through, in the
// order they read them. It is the one relationship the manifest could not express, because
// `group` says two orders are two readings of the *same* story, which is the opposite claim.
//
// A step names an order id rather than a story key. The id namespace is the one this file
// already checks for uniqueness, so there is no second namespace to keep in step; naming the
// order records which reading the source actually chose, which a story key would discard; and a
// story key is an internal shape that has no business being typed into hand-authored data.
//
// The path is an array rather than a `follows` field on each entry, and that is the whole design.
// A pairwise field has to detect cycles, has to answer "what comes next" by searching backwards,
// and has to decide which entry starts the chain. An array cannot contain a cycle, its next stop
// is the next element, and it starts where it starts. The only structural mistake left is landing
// on the same story twice, which is checked below.
function checkPath(raw, index, seen, storiesById) {
  const errors = [];
  const at = (msg) => errors.push(`path ${index}: ${msg}`);

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { path: null, errors: [`path ${index}: is not an object`] };
  }

  const id = str(raw.id);
  const name = str(raw.name);
  const description = str(raw.description);
  const sourceOrigin = str(raw.sourceOrigin);

  if (!id) at('has no id');
  else if (seen.has(id)) at(`duplicate id "${id}"`);
  if (!name) at('has no name');
  if (!description) at('has no description');
  // Required rather than optional, unlike on an entry where it is also required. A path is a
  // claim this project makes about how stories connect, and no upstream published it in this
  // form, so the surface has to be able to say who compiled it and from what.
  if (!sourceOrigin) at('has no sourceOrigin; a path is this project\'s own claim and must say where it came from');

  const steps = Array.isArray(raw.steps) ? raw.steps.map(str) : null;
  if (!steps) at('has no steps array');
  else if (steps.length < 2) at('needs at least two steps; one stop is not a sequence');
  else if (steps.some((s) => !s)) at('has a step that is not a non-empty string');
  else {
    const storiesSeen = new Map();
    steps.forEach((step, i) => {
      const story = storiesById.get(step);
      if (!story) {
        at(`step ${i} names "${step}", which is not a list in this manifest`);
        return;
      }
      // Two steps in one story would number the same shelf row twice. It is a real mistake to
      // make: `civil-war` and `civil-war-avengers` are separate ids in the same story, and a
      // path naming both reads as two stops that are one.
      const first = storiesSeen.get(story);
      if (first != null) at(`step ${i} names "${step}", which is the same story as step ${first}`);
      else storiesSeen.set(story, i);
    });
  }

  if (errors.length) return { path: null, errors };
  return { path: { id, name, description, sourceOrigin, steps }, errors: [] };
}

// Returns every valid entry plus every reason an entry was rejected. Callers decide whether a
// partial manifest is acceptable; the vendor script refuses it.
export function parseManifest(raw) {
  const list = Array.isArray(raw?.lists) ? raw.lists : null;
  if (!list) return { entries: [], paths: [], errors: ['manifest has no "lists" array'] };

  const entries = [];
  const errors = [];
  const sectionalIds = new Set();
  if (raw.sectionalGuides !== undefined) {
    if (!Array.isArray(raw.sectionalGuides)) {
      errors.push('manifest "sectionalGuides" is not an array');
    } else {
      for (const guide of raw.sectionalGuides) {
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(guide?.id ?? '') || sectionalIds.has(guide.id)) {
          errors.push('invalid or repeated sectional guide id');
        } else {
          sectionalIds.add(guide.id);
        }
      }
    }
  }
  const seen = new Set();
  list.forEach((item, i) => {
    const { entry, errors: bad } = checkEntry(item, i, seen, sectionalIds);
    if (entry) {
      seen.add(entry.id);
      entries.push(entry);
    } else {
      errors.push(...bad);
    }
  });
  for (const id of sectionalIds) {
    if (!seen.has(id)) errors.push(`sectional guide "${id}" has no valid parent`);
  }
  for (const entry of entries) {
    for (const { catalogId } of entry.readElsewhere ?? []) {
      if (!seen.has(catalogId) || sectionalIds.has(catalogId)) {
        errors.push(`"${entry.id}" reads comics in unknown list "${catalogId}"`);
      }
    }
    for (const { catalogId } of entry.relatedGuides?.links ?? []) {
      if (!seen.has(catalogId) || sectionalIds.has(catalogId)) {
        errors.push(`"${entry.id}" links to unknown list "${catalogId}"`);
      }
    }
  }
  // Positions are checked against the source when the storylines are built; here a guide only
  // has to be retired before it names storylines, and a reused storyline has to be a real list.
  for (const guide of Array.isArray(raw.sectionalGuides) ? raw.sectionalGuides : []) {
    if (guide?.retired !== undefined && typeof guide.retired !== 'boolean') {
      errors.push(`sectional guide "${guide.id}" has a non-boolean retired`);
    }
    if (guide?.storylines === undefined) continue;
    if (guide.retired !== true || !Array.isArray(guide.storylines) || !guide.storylines.length) {
      errors.push(`sectional guide "${guide.id}" names storylines without being retired`);
      continue;
    }
    for (const storyline of guide.storylines) {
      if (typeof storyline?.catalogId === 'string'
        && (!seen.has(storyline.catalogId) || sectionalIds.has(storyline.catalogId))) {
        errors.push(`sectional guide "${guide.id}" reuses unknown list "${storyline.catalogId}"`);
      }
    }
  }

  const groups = new Map();
  for (const entry of entries.filter((item) => item.group)) {
    const members = groups.get(entry.group) ?? [];
    members.push(entry);
    groups.set(entry.group, members);
  }
  for (const [group, members] of groups) {
    const values = new Set(members.map((entry) => entry.spotlightKind));
    if (values.size > 1) errors.push(`group "${group}" has conflicting spotlightKind values`);
    if (new Set(members.map((entry) => entry.storylines)).size > 1) {
      errors.push(`group "${group}" has conflicting storylines values`);
    }
  }

  // Paths are checked in a second pass because a step names another entry, and an entry cannot
  // be validated against ids that have not been read yet.
  const paths = [];
  if (raw.paths != null) {
    if (!Array.isArray(raw.paths)) {
      errors.push('manifest "paths" is not an array');
    } else {
      const storiesById = new Map(entries.map((e) => [e.id, storyKey(e)]));
      const seenPaths = new Set();
      raw.paths.forEach((item, i) => {
        const { path, errors: bad } = checkPath(item, i, seenPaths, storiesById);
        if (path) {
          seenPaths.add(path.id);
          paths.push(path);
        } else {
          errors.push(...bad);
        }
      });
    }
  }

  return { entries, paths, errors };
}
