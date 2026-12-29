// The curated-list catalog.
//
// The catalog is data, not code: `src/data/catalog.json` is generated alongside the vendored
// orders so its counts cannot drift from the files they describe, and adding a new curated
// list means adding data only. Everything the UI shows before an import happens comes from
// here, so an entry that is missing what a reader needs to choose safely (a name, a file to
// import, or a truthful issue count) is rejected rather than rendered half-blank.

import { coverAddress, normalizeCover } from './model.js';
import { copyUniverseListFields, universeListProblems } from './universeSchema.js';
import { universeDefinitions } from '../../data/universeCatalog.js';
import { filterStoriesByLinks } from './libraryLinks.js';
import { readElsewherePart, relatedGuidePart, sectionalCatalogGroups } from './sectionalGuide.js';
import { hostDividerPart } from './hostDividers.js';
import { characterPagesOf } from './characterPages.js';
import { copySourceCredits, readingNoteProblem, sourceCreditsProblem } from './sourceCredits.js';

export const LIST_TYPES = ['event', 'character-run', 'creator-run', 'era', 'screen-companion'];
export const READING_DEPTHS = ['essential', 'complete', 'partial', 'tie-ins', 'selected'];
export const SPOTLIGHT_KINDS = ['best-of', 'complete-guide', 'other'];
// Who a list is suited to, as its sources state it. A closed vocabulary rather than a keyword,
// because keywords are free search text any list can carry, and a Home category selecting on one
// would gain members nobody chose for it. A list carrying one is shelved by it rather than by its
// type, so a young readers' list has Young readers as its one screen (#897).
export const LIST_AUDIENCES = ['young-readers'];
// What kind of story a list tells and how it feels (#1060). Closed for the reason audience is: a
// free word would split one kind of story across spellings and leave lists out of a search for it.
// Story type labels follow the Library of Congress genre terms for comics where one exists.
// "Superhero" is absent on purpose, because it describes every list and so finds nothing.
export const STORY_TYPES = Object.freeze({
  espionage: 'Espionage',
  thriller: 'Thriller',
  'crime-noir': 'Crime and noir',
  political: 'Political',
  war: 'War',
  'space-opera': 'Space opera',
  'science-fiction': 'Science fiction',
  'myth-fantasy': 'Myth and fantasy',
  'magic-supernatural': 'Magic and supernatural',
  horror: 'Horror',
  'martial-arts': 'Martial arts',
  'coming-of-age': 'Coming of age',
  'everyday-life': 'Everyday life',
  comedy: 'Comedy',
  // Only where no other type fits, so it never becomes the default every list carries (#1060).
  adventure: 'Adventure',
});
export const STORY_TONES = Object.freeze({
  epic: 'Epic',
  'street-level': 'Street level',
  dark: 'Dark',
  lighthearted: 'Lighthearted',
});
// A list is tagged for what its guide singles out, not every issue in it, so a long run that
// changes mood carries its dominant mode rather than everything it ever touched.
export const MAX_STORY_TYPES = 3;
export const MAX_STORY_TONES = 2;

const SPOTLIGHT_KIND_LABELS = {
  all: 'All',
  'best-of': 'Best of',
  'complete-guide': 'Complete guides',
};

// What "short" means on a filter chip. Twenty issues is roughly a weekend, and it is the
// boundary that separates the self-contained events in the bundled catalog from the runs.
export const SHORT_ORDER_MAX = 20;

const TYPE_LABELS = {
  event: 'Event',
  'character-run': 'Character run',
  'creator-run': 'Creator run',
  era: 'Era',
  'screen-companion': 'Screen companion',
};

// The chip form. A filter names a set, so it reads as a plural.
const TYPE_FACET_LABELS = {
  event: 'Events',
  'character-run': 'Character runs',
  'creator-run': 'Creator runs',
  era: 'Eras',
  'screen-companion': 'Screen companions',
};

const DEPTH_LABELS = {
  essential: 'Essential reading',
  complete: 'Complete reading',
  partial: 'Partial reading',
  'tie-ins': 'Tie-ins',
  selected: 'Selected comics',
};

// Plain English, because "essential" and "complete" only mean something to readers who
// already know the convention. This is what tells someone how much reading they are choosing.
const DEPTH_HINTS = {
  essential: 'The core comics only, the shortest path through the story.',
  complete: 'Every comic, including tie-ins and side stories.',
  partial: 'Available comics from a broader guide, with known omissions recorded.',
  'tie-ins': 'The tie-in comics that surround a main story.',
  selected: 'Comic-specific recommendations chosen from a broader guide.',
};

export function typeLabel(type) {
  return TYPE_LABELS[type] ?? 'Reading List';
}

export function depthLabel(depth) {
  return DEPTH_LABELS[depth] ?? null;
}

export function depthHint(depth) {
  return DEPTH_HINTS[depth] ?? null;
}

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const HELLS_ANGEL_ID = 'captain-america-2025-hells-angel';

// Attribution is only trustworthy if the reader can follow it, and only safe if what we
// render as a link is really a web address. Anything else (a bare name, a `javascript:` URL)
// is still shown as attribution text, so the credit is never dropped, but never linked.
export function sourceLink(list) {
  return httpsLink(list?.source);
}

// The best-of pages that picked a list's story (owner decision Q60, 2026-12-03). Only the site,
// the page title and its address are kept: the credit is a fact about the page, and none of its
// write-up is copied here. An entry without an https page is dropped rather than shown unlinked,
// because a pick nobody can follow back to its page is a claim the reader cannot check.
export function recommendedByEntries(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const entries = [];
  for (const raw of value) {
    const site = str(raw?.site);
    const title = str(raw?.title);
    const url = httpsLink(raw?.url);
    if (!site || !title || !url || seen.has(url)) continue;
    seen.add(url);
    entries.push({ site, title, url });
  }
  return entries;
}

export function isCriticsPick(list) {
  return recommendedByEntries(list?.recommendedBy).length > 0;
}

// A second site that supplied some of the comics, credited and linked beside the main source.
export function picksLink(list) {
  const href = httpsLink(list?.picksSource);
  return href && href !== sourceLink(list) ? href : null;
}

function httpsLink(value) {
  const s = str(value);
  if (!s) return null;
  try {
    return new URL(s).protocol === 'https:' ? s : null;
  } catch {
    return null;
  }
}

// Where an order came from, in the reader's words. This is provenance, not terms: it says who
// compiled the order and from what, which is the credit the curators are owed. It was one field
// with the licence until BL-099, and ten of the twelve values it held were sentences like this
// one rather than a grant, so reading it as a licence was reading it wrong.
//
// The fallback chain is widest last, so a list written before the split still shows something
// rather than dropping the credit entirely.
export function sourceLabel(list) {
  // The displayed credit changed after the original selection was approved.
  if (list?.id === HELLS_ANGEL_ID && list.sourceOrigin === 'Selected by raymond-nassar for Modern Timeline') {
    return 'Selected by Recap Page team';
  }
  return str(list?.sourceOrigin) ?? str(list?.sourceLicense) ?? str(list?.source);
}

// The licence conveyed with the vendored order, when one is. Null is the ordinary answer and
// means nobody granted anything for this file, not that it is unencumbered. See
// `docs/DATA_PROVENANCE.md` for what this project's own MIT grant does and does not reach.
export function sourceLicense(list) {
  return str(list?.sourceLicense);
}

// A curated order is a snapshot, so its age is the reader's only signal that a recent event
// may be missing. An unparseable date is treated as no date rather than shown as "Invalid Date".
//
// The stamp records the UTC instant the order was vendored, so it is formatted in UTC too.
// Formatting it in the reader's zone would render the same snapshot as two different days
// depending on where they are: a 06:14Z stamp reads as the previous day anywhere west of
// UTC-6:14, which is all of the Americas.
export function updatedLabel(list, locale) {
  const s = str(list?.updatedAt);
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

const strings = (v) => (Array.isArray(v) ? [...new Set(v.map(str).filter(Boolean))] : []);

// A curated file is fetched from our own origin by name, so it must stay a plain file name.
// Anything with a path separator or traversal segment is treated as invalid data.
export function safeFile(v) {
  const s = str(v);
  if (!s) return null;
  return /^[A-Za-z0-9._-]+\.json$/.test(s) && !s.startsWith('.') ? s : null;
}

// The markdown for an order authored in this repository is read from a fixed directory at
// vendor time. It is validated the same way as the output name so a manifest can never reach
// outside that directory, whatever it asks for.
export function safeOrderFile(v) {
  const s = str(v);
  if (!s) return null;
  return /^[A-Za-z0-9._-]+\.md$/.test(s) && !s.startsWith('.') ? s : null;
}

// Unknown and repeated tags are dropped rather than failing the whole catalog, matching how an
// unknown audience reads as none: the manifest validator is where a bad tag is refused.
function knownTags(value, vocabulary, max) {
  if (!Array.isArray(value)) return [];
  const kept = [];
  for (const tag of value) {
    if (Object.hasOwn(vocabulary, tag) && !kept.includes(tag)) kept.push(tag);
  }
  return kept.slice(0, max);
}

function normalizeEntry(raw, invalid = () => {}) {
  if (!raw || typeof raw !== 'object') return null;
  if (Object.hasOwn(raw, 'storylines') && typeof raw.storylines !== 'boolean') {
    throw new Error(`Catalog list "${raw.id ?? '(unnamed)'}" has invalid storylines metadata`);
  }
  const universeProblems = universeListProblems(raw);
  if (universeProblems.length) {
    throw new Error(`Catalog list "${raw.id ?? '(unnamed)'}" has invalid universe metadata: ${universeProblems.join('; ')}`);
  }
  const id = str(raw.id);
  const name = str(raw.name);
  const file = safeFile(raw.file);
  const count = Number.isInteger(raw.count) && raw.count >= 0 ? raw.count : null;
  const placeholderCount = Number.isInteger(raw.placeholderCount) && raw.placeholderCount >= 0
    ? raw.placeholderCount
    : null;
  const emptyRecordCount = Number.isInteger(raw.emptyRecordCount) && raw.emptyRecordCount >= 0
    ? raw.emptyRecordCount
    : null;
  const ownerConfirmedIdentityCount = Number.isInteger(raw.ownerConfirmedIdentityCount)
    && raw.ownerConfirmedIdentityCount >= 0 ? raw.ownerConfirmedIdentityCount : 0;
  // A subset of the owner-confirmed count, so it can never exceed it: a catalog claiming more
  // supplemented comics than confirmed ones would make the two labels add up to a false total.
  const ownerSupplementedCount = Number.isInteger(raw.ownerSupplementedCount)
    && raw.ownerSupplementedCount >= 0
    ? Math.min(raw.ownerSupplementedCount, ownerConfirmedIdentityCount) : 0;
  // In turn a subset of the supplemented count, for the same reason one level down.
  const ownerGcdSupplementedCount = Number.isInteger(raw.ownerGcdSupplementedCount)
    && raw.ownerGcdSupplementedCount >= 0
    ? Math.min(raw.ownerGcdSupplementedCount, ownerSupplementedCount) : 0;
  if (!id || !name || !file || count == null
    || placeholderCount == null || emptyRecordCount == null) return null;
  // A list that names where its other comics are must say so exactly, or its rows would sit
  // beside the wrong comics, so a malformed record drops the entry rather than its rows.
  let readElsewhere = null;
  if (raw.readElsewhere !== undefined) {
    try {
      readElsewhere = readElsewherePart(raw.readElsewhere);
    } catch {
      return null;
    }
    if (readElsewhere.issueIds.length !== count) return null;
  }
  // Present credits or a note are shown exactly or the entry is dropped, never shown as the
  // single-source credit, which would leave out a site whose terms ask for its name and link.
  if (Object.hasOwn(raw, 'sourceCredits') && sourceCreditsProblem(raw.sourceCredits, raw.source)) return null;
  if (Object.hasOwn(raw, 'readingNote') && readingNoteProblem(raw.readingNote)) return null;
  // A related link is optional, so a malformed one costs only the link: the list keeps every comic
  // and the problem is reported rather than passed off as a list with nothing to link.
  let relatedGuide = null;
  if (raw.relatedGuides !== undefined) {
    try {
      relatedGuide = readElsewhere ? null : relatedGuidePart(raw.relatedGuides);
      if (!relatedGuide || relatedGuide.issueIds.length !== count) throw new Error('mismatched comics');
    } catch {
      relatedGuide = null;
      invalid(id, 'relatedGuides');
    }
  }
  // Dividers are optional in the same way: a malformed record costs only the dividers.
  let hostDividers = null;
  if (raw.hostDividers !== undefined) {
    try {
      hostDividers = hostDividerPart(raw.hostDividers);
      if (hostDividers.issueIds.length !== count) throw new Error('mismatched comics');
    } catch {
      hostDividers = null;
      invalid(id, 'hostDividers');
    }
  }

  return {
    id,
    name,
    file,
    count,
    placeholderCount,
    emptyRecordCount,
    ownerConfirmedIdentityCount,
    ownerSupplementedCount,
    ownerGcdSupplementedCount,
    // How many collected editions the order is divided into, or 0 for an ordinary issue order.
    // A trade order is a different kind of reading commitment, so the number a reader weighs is
    // the number of books, not only the number of issues.
    collections: Number.isInteger(raw.collections) && raw.collections > 0 ? raw.collections : 0,
    description: str(raw.description),
    type: LIST_TYPES.includes(raw.type) ? raw.type : null,
    depth: READING_DEPTHS.includes(raw.depth) ? raw.depth : null,
    storylines: raw.storylines === true,
    spotlightKind: SPOTLIGHT_KINDS.includes(raw.spotlightKind) ? raw.spotlightKind : null,
    audience: LIST_AUDIENCES.includes(raw.audience) ? raw.audience : null,
    ...copyUniverseListFields(raw),
    storyTypes: knownTags(raw.storyTypes, STORY_TYPES, MAX_STORY_TYPES),
    tones: knownTags(raw.tones, STORY_TONES, MAX_STORY_TONES),
    writers: strings(raw.writers).slice(0, 3)
      .map((name) => {
        if (name === "Mike O'sullivan") return "Mike O'Sullivan";
        if (name === 'Jed Mackay') return 'Jed MacKay';
        return name;
      }),
    contains: strings(raw.contains),
    characters: strings(raw.characters),
    keywords: strings(raw.keywords),
    source: str(raw.source),
    ...(httpsLink(raw.picksSource) ? { picksSource: httpsLink(raw.picksSource) } : {}),
    ...(recommendedByEntries(raw.recommendedBy).length
      ? { recommendedBy: recommendedByEntries(raw.recommendedBy) } : {}),
    ...(characterPagesOf(raw).length ? { characterPages: characterPagesOf(raw) } : {}),
    ...(Object.hasOwn(raw, 'sourceCredits') ? { sourceCredits: copySourceCredits(raw.sourceCredits) } : {}),
    ...(Object.hasOwn(raw, 'readingNote') ? { readingNote: raw.readingNote } : {}),
    sourceSection: str(raw.sourceSection),
    sourceOrigin: str(raw.sourceOrigin),
    sourceLicense: str(raw.sourceLicense),
    updatedAt: str(raw.updatedAt),
    // Two orders for the same story are a choice between reading paths, not two unrelated
    // lists. `group` names the story they share; `variant` names this particular path.
    group: str(raw.group),
    groupName: str(raw.groupName),
    variant: str(raw.variant),
    // A representative issue, so a card can show art before anything is imported. Both
    // fields come from the vendored Marvel metadata for an issue that is actually in the
    // order, never from a hand-picked image: `cover` is the CDN base the browser appends a
    // variant to, exactly as issue covers work everywhere else in the app.
    //
    // Positive only, matching the manifest validation in curated.js. A negative id is not a
    // Marvel issue, but it is truthy, so accepting one here would let a corrupted catalog
    // reach the preview lookup as a plausible-looking id rather than being rejected as data.
    coverIssueId: Number.isInteger(raw.coverIssueId) && raw.coverIssueId > 0 ? raw.coverIssueId : null,
    cover: normalizeCover(raw.cover),
    // An editorial judgement, recorded as data rather than guessed from the issue count:
    // true means the order opens the story it tells, so no prior reading is assumed beyond
    // general familiarity with the characters.
    beginner: raw.beginner === true,
    // The year this order's reading starts, or null when it ranges across the timeline rather
    // than sitting at a point on it. What the catalog is ordered by; see sortCatalog.
    timeline: Number.isInteger(raw.timeline) && raw.timeline >= 1939 ? raw.timeline : null,
    ...(readElsewhere ? { readElsewherePart: readElsewhere } : {}),
    ...(relatedGuide ? { relatedGuidePart: relatedGuide } : {}),
    ...(hostDividers ? { hostDividerPart: hostDividers } : {}),
  };
}

// The catalog is a shelf, and a shelf has an order. Left to the manifest's own, it is the order
// the lists happened to be added in, which put the 2004 story that begins the modern Avengers era
// after the 2020 one that ends it. Sorting by the year each order's reading starts puts the shared
// story back in the sequence it was told, which is the order a reader works through it in.
//
// An order with no year is not undated, it is unplaceable: a best-of that opens in 2004 and then
// works back to 1966 sits at no point on the timeline, and giving it one would claim something
// false. Those follow the dated run rather than being scattered through it, so the shelf reads as
// the story first and the retrospectives after.
//
// The sort is stable, so orders that begin in the same year keep the manifest's order, and two
// reading paths through one story stay together where their group expects them.
export function sortCatalog(lists) {
  return [...lists].sort((a, b) => {
    if (a.timeline === b.timeline) return 0;
    if (a.timeline == null) return 1;
    if (b.timeline == null) return -1;
    return a.timeline - b.timeline;
  });
}

// Returns the usable entries plus a count of entries that had to be dropped, so the view can
// tell the reader that the catalog is incomplete instead of quietly showing fewer lists. Optional
// details that were left off a kept list are listed in `invalidMetadata` and logged.
export function parseCatalog(raw, { warn = console.warn } = {}) {
  const entries = Array.isArray(raw?.lists) ? raw.lists : [];
  const lists = [];
  const seen = new Set();
  const invalidMetadata = [];
  const invalid = (id, field) => {
    invalidMetadata.push({ id, field });
    warn(`Catalog list "${id}" has invalid ${field}; it was left off`);
  };
  let dropped = 0;

  for (const entry of entries) {
    const list = normalizeEntry(entry, invalid);
    if (!list || seen.has(list.id)) {
      dropped += 1;
      continue;
    }
    seen.add(list.id);
    lists.push(list);
  }
  const kept = new Set(lists.map((list) => list.id));
  for (const list of lists) {
    const steps = list.relatedGuidePart?.steps ?? [];
    if (steps.some((step) => step.kind === 'guide-link' && (step.catalogId === list.id || !kept.has(step.catalogId)))) {
      delete list.relatedGuidePart;
      invalid(list.id, 'relatedGuides');
    }
  }
  for (const story of groupCatalog(lists)) {
    if (new Set(story.lists.map((list) => list.storylines)).size > 1) {
      throw new Error(`Catalog group "${story.key}" has conflicting storylines metadata`);
    }
  }

  // Sorted here rather than in each view, because the home grid shows only the first handful and
  // the catalog shows them all: two call sites ordering differently would mean the shelf a reader
  // skims and the shelf they search were not the same shelf.
  //
  // Paths are passed through unvalidated because `pathPlacements` resolves them against the lists
  // that survived, and a path naming an entry this function just dropped is one it will skip. The
  // manifest is where a path is checked; by the time it is in the generated catalog it has been.
  const sectionalGroups = sectionalCatalogGroups(raw?.sectionalGuides, lists);
  return {
    lists: sortCatalog(lists), paths: Array.isArray(raw?.paths) ? raw.paths : [], dropped,
    ...(invalidMetadata.length ? { invalidMetadata } : {}),
    ...(sectionalGroups.length ? { sectionalGroups } : {}),
  };
}

// These are the same two gaps import describes after the order is saved, shortened to fit beside
// the issue count before a reader opens Preview. A placeholder cannot be opened; an empty record
// still has a real issue id, so its label deliberately makes no claim about opening it.
export function catalogGapLabels(list) {
  const out = [];
  if (list?.placeholderCount > 0) {
    const count = list.placeholderCount;
    out.push(`${count} ${count === 1 ? 'comic is' : 'comics are'} listed by title only`);
  }
  if (list?.emptyRecordCount > 0) {
    const count = list.emptyRecordCount;
    out.push(`${count} ${count === 1 ? 'comic has' : 'comics have'} limited details`);
  }
  // Plain wording approved by the owner on 2026-11-16, recorded on #1427. Each label counts the
  // hand-checked comics whose details came from one place, so the three always add up to the
  // confirmed total.
  const confirmed = Math.max(Number(list?.ownerConfirmedIdentityCount) || 0, 0);
  const supplemented = Math.min(Math.max(Number(list?.ownerSupplementedCount) || 0, 0), confirmed);
  const gcd = Math.min(Math.max(Number(list?.ownerGcdSupplementedCount) || 0, 0), supplemented);
  const handChecked = (count) => `${count} ${count === 1 ? 'comic' : 'comics'} checked by hand`;
  if (gcd > 0) out.push(`${handChecked(gcd)}, with details from marvel.com and the Grand Comics Database`);
  if (supplemented - gcd > 0) {
    out.push(`${handChecked(supplemented - gcd)}, with details from marvel.com and the Marvel Fandom wiki`);
  }
  if (confirmed - supplemented > 0) {
    const count = confirmed - supplemented;
    out.push(`${handChecked(count)}, with no ${count === 1 ? 'cover' : 'covers'} or details yet`);
  }
  return out;
}

// Categories are derived from the lists themselves, so a category never appears with nothing
// behind it and a newly added list type shows up without a code change. Lists whose type is
// missing or unrecognised are grouped under "other" rather than being hidden.
export const UNCATEGORIZED = 'other';

export function catalogCategories(lists) {
  const counts = new Map();
  for (const list of lists) {
    const key = list.type ?? UNCATEGORIZED;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  // Keep the declared type order stable regardless of the manifest's order, with "other" last.
  const order = [...LIST_TYPES, UNCATEGORIZED];
  return order
    .filter((key) => counts.has(key))
    .map((key) => ({ key, label: key === UNCATEGORIZED ? 'Other' : typeLabel(key), count: counts.get(key) }));
}

export function filterByCategory(lists, category) {
  if (!category || category === 'all') return lists;
  return lists.filter((list) => (list.type ?? UNCATEGORIZED) === category);
}

// ------------------------------------------------------------------ facets

// Facets are what the landing page and the catalog page both filter by. They are a superset
// of the type categories: a reader choosing what to start does not think only in Marvel's
// taxonomy, they also think "something short" or "something I can follow cold". Each facet
// is derived from the lists themselves and dropped when nothing matches it, so a chip never
// leads to an empty grid.

export function isShortOrder(list) {
  return Number.isInteger(list?.count) && list.count < SHORT_ORDER_MAX;
}

export function isBeginnerOrder(list) {
  return list?.beginner === true;
}

export function catalogFacets(lists) {
  const all = Array.isArray(lists) ? lists : [];
  const facets = [{ key: 'all', label: 'All', count: all.length }];

  const beginner = all.filter(isBeginnerOrder).length;
  if (beginner) facets.push({ key: 'beginner', label: 'Beginner-friendly', count: beginner });

  const critics = all.filter(isCriticsPick).length;
  if (critics) facets.push({ key: 'critics', label: "Critic's picks", count: critics });

  for (const c of catalogCategories(all)) {
    facets.push({
      key: `type:${c.key}`,
      label: c.key === UNCATEGORIZED ? 'Other' : (TYPE_FACET_LABELS[c.key] ?? typeLabel(c.key)),
      count: filterByCategory(all, c.key).length,
    });
  }

  // Reading in collected editions is a way of collecting, not a kind of story, so it cuts
  // across the type chips rather than sitting inside one. It is listed only when such an order
  // exists, like every other facet here.
  const trade = all.filter(isTradeOrder).length;
  if (trade) facets.push({ key: 'trade', label: 'By collected edition', count: trade });

  const short = all.filter(isShortOrder).length;
  if (short) facets.push({ key: 'short', label: `Short (under ${SHORT_ORDER_MAX} comics)`, count: short });

  return facets.filter((facet) => facet.key === 'all' || facet.count < all.length);
}

// Logical stops stay distinct from visible choices: completing one reading of a story must not
// turn its other readings into additional obligations.
export function countStories(lists) {
  const keys = new Set();
  for (const list of Array.isArray(lists) ? lists : []) keys.add(storyKey(list));
  return keys.size;
}

// The identity of the story an order is a path through. A story with no group is its own story,
// which is why the key falls back to the list's id, and the prefix keeps a list id from colliding
// with a group name that happens to match it.
//
// Shared rather than written out at each site because three places now depend on two orders
// agreeing about whether they are the same story: the story count, the shelf's grouping, and the
// reading path's placement. Two copies of this expression is two chances for them to disagree.
export function storyKey(list) {
  return list?.group ?? catalogEntryKey(list);
}

export function filterByFacet(lists, key) {
  const all = Array.isArray(lists) ? lists : [];
  if (!key || key === 'all') return all;
  if (key === 'beginner') return all.filter(isBeginnerOrder);
  if (key === 'critics') return all.filter(isCriticsPick);
  if (key === 'trade') return all.filter(isTradeOrder);
  if (key === 'short') return all.filter(isShortOrder);
  if (key.startsWith('type:')) return filterByCategory(all, key.slice(5));
  // An unknown facet matches nothing rather than everything, so a stale saved filter can
  // never quietly widen into the whole catalog.
  return [];
}

export function filterBySpotlightKind(lists, kind) {
  if (!Array.isArray(lists)) return [];
  if (kind === 'all') return lists;
  if (!SPOTLIGHT_KINDS.includes(kind)) return [];
  return lists.filter((list) => list.spotlightKind === kind);
}

export function spotlightKindLabel(kind) {
  return SPOTLIGHT_KIND_LABELS[kind] ?? null;
}

const spotlightRank = (rank, label, aliases = []) => ({ rank, label, aliases: [label, ...aliases] });

// The ordering authority is owner-supplied, exact, and finite. Each alias is a literal label the
// catalog already ships or a canonical label from the published Top 30 list; nothing here guesses
// a subject from another field.
export const SPOTLIGHT_POPULARITY_RANKS = [
  spotlightRank(1, 'Spider-Man (Peter Parker)', ['Spider-Man', 'The Best of Spider-Man', '10 Best Spider-Man (Peter Parker) Comics Reading List']),
  spotlightRank(2, 'Wolverine', ['The Best of Wolverine']),
  spotlightRank(3, 'Iron Man'),
  spotlightRank(4, 'Captain America', ['The Best of Captain America']),
  spotlightRank(5, 'Hulk', ['The Best of the Hulk']),
  spotlightRank(6, 'Thor', ['The Best of Thor']),
  // Without this alias the 6.0.0 Deadpool spotlight alone took rank 7, and the starting point sent
  // Deadpool readers to it instead of the starter list. The owner chose to rank both on 2026-12-29.
  spotlightRank(7, 'Deadpool', ['The Best Deadpool Comics To Start With!']),
  spotlightRank(8, 'Black Panther'),
  spotlightRank(9, 'Doctor Strange'),
  spotlightRank(10, 'Daredevil', ['The Best of Daredevil']),
  spotlightRank(11, 'Venom', ['The Best of Venom']),
  spotlightRank(12, 'Scarlet Witch', ['The Best of the Scarlet Witch']),
  spotlightRank(13, 'Captain Marvel (Carol Danvers)'),
  spotlightRank(14, 'The Punisher'),
  spotlightRank(15, 'Magneto', ['The Best of Magneto']),
  spotlightRank(16, 'Loki', ['The Best of Loki']),
  spotlightRank(17, 'Jean Grey / Phoenix', ['Jean Grey', 'Phoenix']),
  spotlightRank(18, 'Silver Surfer'),
  spotlightRank(19, 'Black Widow'),
  spotlightRank(20, 'Moon Knight', ['The Best of Moon Knight']),
  spotlightRank(21, 'Avengers', ['Essential Avengers']),
  spotlightRank(22, 'X-Men', ['X-Men: Silver Age to Claremont', 'X-Men: Silver Age Reading Order', 'X-Men: Claremont Reading Order']),
  spotlightRank(23, 'Fantastic Four'),
  spotlightRank(24, 'Guardians of the Galaxy'),
  spotlightRank(25, 'Defenders'),
  spotlightRank(26, 'X-Force'),
  spotlightRank(27, 'S.H.I.E.L.D.'),
  spotlightRank(28, 'Inhumans'),
  spotlightRank(29, 'Young Avengers'),
  spotlightRank(30, 'Runaways'),
];

const SPOTLIGHT_POPULARITY_LOOKUP = new Map(
  SPOTLIGHT_POPULARITY_RANKS.flatMap(({ rank, aliases }) => aliases.map((alias) => [fold(alias), rank])),
);

function spotlightStoryAliases(story) {
  const aliases = new Set();
  if (!story || typeof story !== 'object') return aliases;
  if (typeof story.name === 'string' && story.name.trim()) aliases.add(story.name);
  if (typeof story.groupName === 'string' && story.groupName.trim()) aliases.add(story.groupName);

  for (const list of Array.isArray(story.lists) ? story.lists : []) {
    if (typeof list?.name === 'string' && list.name.trim()) aliases.add(list.name);
    if (typeof list?.groupName === 'string' && list.groupName.trim()) aliases.add(list.groupName);
    if (typeof list?.variant === 'string' && list.variant.trim()) aliases.add(list.variant);
  }

  return aliases;
}

export function spotlightRankForStory(story) {
  for (const alias of spotlightStoryAliases(story)) {
    const rank = SPOTLIGHT_POPULARITY_LOOKUP.get(fold(alias));
    if (rank) return rank;
  }
  return null;
}

export function sortSpotlightStories(stories, sort) {
  const all = Array.isArray(stories) ? stories : [];
  if (sort !== 'popularity') return all;
  return all
    .map((story, index) => ({ story, index, rank: spotlightRankForStory(story) }))
    .sort((a, b) => {
      if (a.rank == null && b.rank == null) return a.index - b.index;
      if (a.rank == null) return 1;
      if (b.rank == null) return -1;
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.index - b.index;
    })
    .map(({ story }) => story);
}

export function spotlightSortLabel(sort) {
  return sort === 'popularity' ? 'Popularity' : 'Current order';
}

export function resetCatalogNarrowing(state) {
  if (!state || typeof state !== 'object') return null;
  state.query = '';
  state.facet = 'all';
  state.spotlight = 'all';
  return state;
}

export function facetLabel(lists, key) {
  return catalogFacets(lists).find((f) => f.key === key)?.label ?? 'that filter';
}

// ------------------------------------------------------------------ covers

// The catalog's own cover, built the same way an issue cover is. Returns null when the
// entry has no representative issue, so the card falls back to a typographic tile rather
// than requesting a broken image.
export function catalogCoverUrl(list, variant = 'portrait_incredible') {
  return coverAddress(list?.cover, variant);
}

// Roughly how much reading an order is. Twenty minutes an issue is an assumption, so every
// caller states it next to the number rather than presenting the total as a measurement.
export const MINUTES_PER_ISSUE = 20;

export function readingTimeLabel(count) {
  if (!Number.isInteger(count) || count <= 0) return null;
  const minutes = count * MINUTES_PER_ISSUE;
  if (minutes < 90) return `about ${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  return `about ${hours} hour${hours === 1 ? '' : 's'}`;
}

// What an order is divided into, when it is divided into anything. Returns null for an
// ordinary issue order so a caller renders nothing rather than "0 collected editions".
export function collectionsLabel(list) {
  const n = list?.collections;
  if (!Number.isInteger(n) || n <= 0) return null;
  return `${n} collected edition${n === 1 ? '' : 's'}`;
}

export function isTradeOrder(list) {
  return Number.isInteger(list?.collections) && list.collections > 0;
}

// ------------------------------------------------------------------ search

// Readers type what they remember ("civil war", "spider-man", "hickman") rather than exact titles,
// and they should not have to reproduce accents or punctuation to find a list. Every term has
// to match somewhere, so extra words narrow the results instead of widening them.
function fold(v) {
  return String(v ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Folding punctuation to a space is right for phrases but wrong for the names readers actually
// type: "spiderman" and "xmen" are at least as common as "Spider-Man" and "X-Men", and against a
// spaced haystack they match nothing at all. Each term is therefore also tested against a form
// with the separators removed. Keeping both forms rather than only the squeezed one means a
// multi-word query still has to match word by word, so "secret wars" cannot be satisfied by an
// unrelated run of letters.
const squeeze = (folded) => folded.replace(/ /g, '');

// Search shares this exact folding so a list found on a browse screen is found on Search too.
export { fold as foldSearchText, squeeze as squeezeSearchText };

function haystack(list) {
  return fold([
    list.name,
    list.groupName,
    list.variant,
    list.description,
    typeLabel(list.type),
    depthLabel(list.depth),
    ...(list.storyTypes ?? []).map((tag) => STORY_TYPES[tag]),
    ...(list.tones ?? []).map((tag) => STORY_TONES[tag]),
    ...list.characters,
    ...list.keywords,
  ].filter(Boolean).join(' '));
}

export function searchCatalog(lists, query) {
  const terms = fold(query).split(' ').filter(Boolean);
  if (!terms.length) return lists;
  return lists.filter((list) => {
    const text = haystack(list);
    const squeezed = squeeze(text);
    return terms.every((term) => text.includes(term) || squeezed.includes(term));
  });
}

// A search for a character or team on Character spotlights matched the name anywhere in a list's
// tags, so "x-men" put Emma Frost, Phalanx and Phoenix above the X-Men orders themselves. Stories
// whose own title carries every term now come first; the rest keep their order beneath them, so a
// tag-only match stays findable and an empty query changes nothing.
function titleMatches(story, terms) {
  const text = fold((story?.lists ?? []).flatMap((list) => [list.name, list.groupName]).filter(Boolean).join(' '));
  const squeezed = squeeze(text);
  return terms.every((term) => text.includes(term) || squeezed.includes(term));
}

export function titleMatchesFirst(stories, query) {
  const all = Array.isArray(stories) ? stories : [];
  const terms = fold(query).split(' ').filter(Boolean);
  if (!terms.length) return all;
  const titled = [];
  const tagged = [];
  for (const story of all) (titleMatches(story, terms) ? titled : tagged).push(story);
  return [...titled, ...tagged];
}

// ------------------------------------------------------------------ variants

// Different readings remain one logical stop even though each has its own visible card.
// Keeping those relationships separate from display prevents an alternate edition from
// becoming mandatory extra reading after another edition of the same story is complete.
export function groupCatalog(lists) {
  const groups = [];
  const byKey = new Map();

  for (const list of lists) {
    const key = list.group;
    if (!key) {
      groups.push({ key: storyKey(list), name: null, lists: [list] });
      continue;
    }
    const existing = byKey.get(key);
    if (existing) {
      existing.lists.push(list);
      continue;
    }
    // The group takes its name from its first member, so a group is never nameless.
    const group = { key, name: list.groupName ?? list.name, lists: [list] };
    byKey.set(key, group);
    groups.push(group);
  }

  return groups.map((g) => (g.lists.length > 1
    ? { ...g, lists: orderPaths(g.lists) }
    : { ...g, name: null }));
}

// The paths through one story, shortest commitment first. Ordered by the declared reading depths
// rather than by issue count, which is the same ladder for five of the six bundled groups and the
// right answer for the sixth: the two Ultimate orders differ in format rather than in length, and
// six issues between them would otherwise decide which one a reader is offered first. Sorting is
// stable, so paths sharing a depth keep the order the catalog gave them, and a depth the manifest
// does not declare sorts last rather than ahead of the ones that do.
function orderPaths(lists) {
  return [...lists].sort((a, b) => depthRank(a) - depthRank(b));
}

function depthRank(list) {
  const i = READING_DEPTHS.indexOf(list.depth);
  return i < 0 ? READING_DEPTHS.length : i;
}

// A logical stop follows an owned reading rather than an unimported sibling. Without a saved
// reading, the shallowest choice is the default. The visible cards remain independent and do
// not use this preference to hide another choice.
//
// `owns` is passed in rather than read here, because this module knows about the catalog and
// nothing about the reader's library.
export function defaultPath(group, owns = () => false) {
  const lists = group?.lists ?? [];
  return lists.find((list) => owns(list)) ?? lists[0] ?? null;
}

// The reader's own choice, if it still names a path this story has. A stored choice outlives the
// catalog it was made against: a search can narrow a story to one path, and a data change can
// remove the path entirely, so a choice that no longer matches is dropped in favour of the default
// rather than leaving the card showing nothing.
export function pickPath(group, chosenId, owns) {
  const lists = group?.lists ?? [];
  return lists.find((list) => list.id === chosenId) ?? defaultPath(group, owns);
}

// What distinguishes this order from its siblings. Falls back to the reading depth, then the
// list's own name, so a variant is never presented as an unlabelled duplicate.
export function variantLabel(list) {
  return list.variant ?? depthLabel(list.depth) ?? list.name;
}

// ------------------------------------------------------------------ reading paths

// Where each story sits on a named reading path. A path is the one thing the catalog could not
// say before: `group` records two orders as two readings of the *same* story, which is the
// opposite relationship, so nothing stated that one story is read after another.
//
// Returns a map keyed by story rather than answering one story at a time, because the shelf draws
// nineteen rows and resolving each one against every path would be the same work nineteen times.
//
// Keyed on the story, not the order, so switching between two readings of one story cannot change
// the answer. That is what makes the placement safe to compute once, outside the row's repaint:
// House of M is step three whichever of its two readings the reader picks.
export function pathPlacements(paths, lists) {
  const placements = new Map();
  const all = Array.isArray(lists) ? lists : [];
  if (!Array.isArray(paths) || !all.length) return placements;

  const storyName = new Map();
  const storyOfOrder = new Map();
  const storyLists = new Map();
  for (const list of all) {
    const key = storyKey(list);
    // The story's name, taken the way the shelf takes it, so a stop reads "House of M" rather
    // than naming one particular reading of it.
    if (!storyName.has(key)) storyName.set(key, list.groupName ?? list.name);
    if (!storyLists.has(key)) storyLists.set(key, []);
    storyLists.get(key).push(list);
    storyOfOrder.set(list.id, key);
  }

  for (const path of paths) {
    const id = str(path?.id);
    const name = str(path?.name);
    if (!id || !name) continue;

    // A step naming an order the catalog dropped resolves to nothing and is skipped, and the
    // remaining stops are numbered over what survived. `parseCatalog` drops entries it cannot
    // use, so a path valid when it was written can arrive here with a hole in it. Telling a
    // reader they are at step 4 of 10 when the app can only show nine of them states a total it
    // cannot account for; showing 4 of 9 is at least a shelf they can count.
    const stops = [];
    for (const step of Array.isArray(path?.steps) ? path.steps : []) {
      const key = storyOfOrder.get(str(step));
      if (!key || stops.some((s) => s.key === key)) continue;
      // Which screen the stop is drawn on travels with the stop, decided by the same rule
      // the renderers use rather than by a second copy of it. A "Next" that names a row on
      // another screen has to be able to say which screen, and asking here means the answer is
      // taken from the whole catalog: a shelf's own renderer only ever sees its own share, so it
      // could not resolve a stop that is not its.
      const story = { key, lists: storyLists.get(key) ?? [] };
      stops.push({
        key,
        name: storyName.get(key),
        shelf: shelfKey(story),
      });
    }
    // One stop is not a sequence, and the reader learns nothing from "step 1 of 1".
    if (stops.length < 2) continue;

    stops.forEach((stop, i) => {
      // A story reachable from two paths keeps the first that names it. Arbitrary, but stable,
      // and the alternative is a row whose position changes with the manifest's ordering.
      if (placements.has(stop.key)) return;
      placements.set(stop.key, {
        pathId: id,
        pathName: name,
        position: i + 1,
        total: stops.length,
        previous: i > 0 ? stops[i - 1] : null,
        next: i < stops.length - 1 ? stops[i + 1] : null,
        // The head of the path, carried on every stop rather than looked up by whoever draws the
        // row. A row drawn on a screen the path does not start on has no way back to the start by
        // scrolling, and the path's own name is already printed on it, so the name is what carries
        // the reader there. On stop one this is the stop itself, which needs no special case: the
        // rule that draws a link only to a screen the reader is not on suppresses it there.
        first: stops[0],
      });
    });
  }

  return placements;
}

// The year an order's reading starts, as a phrase. Null means the order ranges across the
// timeline rather than sitting on it, which is what a best-of does, so it yields nothing rather
// than "unknown": seven of the 26 bundled orders are in that state and none of them is undated by
// accident.
export function timelineLabel(list) {
  const year = list?.timeline;
  return Number.isInteger(year) ? `Starts ${year}` : null;
}

// The browse cards are an overview, while the preview dialog carries the complete authored account.
// Keeping one sentence here reduces the decision surface without truncating or rewriting the source
// text: the full description remains available one action away.
export function firstSentence(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return '';
  const end = text.search(/[.!?](?=\s|$)/);
  return end < 0 ? text : text.slice(0, end + 1);
}

// ------------------------------------------------------------------ shelf sections

// The four shelves the catalog is split across, and the only place any story's screen is decided.
// One screen per kind of reading rather than one screen with headings in it, because the four
// answer different questions: where the line goes, what a whole run of it looks like, what to read
// about one character, and what suits a younger reader. The renderers read this table; none of them
// tests `type` or `audience` itself.
//
// Keyed on `type` rather than on whether an order carries a `timeline` year. Today those two rules
// produce the same split, but that is a property of the data as it stands rather than a rule
// anything enforces, and a dated character run would silently land on the wrong shelf.
//
// Exactly one shelf declares no `types` and takes everything the others refuse. That is what makes
// the split total rather than merely complete against the catalog as it stands: a reading type
// nobody has written yet lands on a screen instead of falling out of the app between three
// renderers that each decided it was not theirs. Line-wide is the right shelf to hold it, because
// it is already the one for a run of the line rather than for a single event or a single character.
//
// `creator-run` sits with the line-wide lists rather than with the character spotlights, on the
// evidence rather than on the label. Both bundled creator-run orders are one story, Hickman's
// Avengers, and that story is stop 8 of the modern Avengers path. Filing it under the spotlights
// would take a stop out of the middle of a sequence and put it on the screen that sequence does
// not run through.
//
// `key` is also the view id, so `catalog` is kept for the events shelf rather than renamed to
// something tidier. Every address this app has ever written for the catalog is `#/catalog`, and a
// rename would turn every bookmark and every Back entry into a route that parses to nothing.
export const CATALOG_SHELVES = [
  {
    key: 'catalog',
    types: ['event'],
    sections: 'eras',
    heading: 'Modern Timeline',
    blurb: 'Events in the order they happened. These build on each other, so reading them front to back is the surest way through.',
    empty: 'No events are bundled with this build.',
  },
  {
    key: 'lines',
    types: null,
    sections: 'decades',
    heading: 'Storylines',
    blurb: 'Selected named stories, events and arcs, and whole runs. Choose a reading that interests you; its original Timeline or Spotlight placement stays unchanged.',
    empty: 'No storylines are bundled with this build.',
  },
  // Chosen by who a list is for rather than by what kind of reading it is, so it names every type: a
  // list its sources mark for younger readers is found here whatever it is, and only here (#897).
  {
    key: 'young-readers',
    types: LIST_TYPES,
    audience: 'young-readers',
    sections: null,
    heading: 'Young readers',
    blurb: 'Stories their sources suggest for younger readers. Each stands on its own, so begin with whichever hero a young reader already likes.',
    empty: 'No Reading Lists for young readers are bundled with this build.',
  },
  {
    key: 'spotlights',
    types: ['character-run'],
    sections: null,
    heading: 'Character spotlights',
    blurb: 'Everything worth reading about one hero or team, in one place. These stand on their own, so you can begin with whichever character you already like.',
    empty: 'No character spotlights are bundled with this build.',
  },
];

// The shelf declared to take whatever the others refuse. Found rather than named, so the table
// stays the only place the arrangement is written down.
const FALLBACK_SHELF = CATALOG_SHELVES.find((shelf) => !shelf.types);

// Which shelf a story belongs to. Every one of its readings has to match, not merely one of them: a
// story mixing types falls through to the shelf that takes everything, which is the one that cannot
// cut a reading path in two. The Doomsday companion and Hickman creator runs share one group, so
// they keep one canonical shelf even though their browse views select different readings.
//
// A reading matches on its stated audience as well as its type. A shelf naming no audience takes
// only readings that state none, so Character spotlights and Young readers cannot both claim a
// young readers' run, and the answer never depends on which row of the table comes first.
export function shelfKey(story) {
  const lists = Array.isArray(story?.lists) ? story.lists : [];
  const fits = (shelf, list) => shelf.types.includes(list?.type)
    && (list?.audience ?? null) === (shelf.audience ?? null);
  const shelf = lists.length
    ? CATALOG_SHELVES.find((s) => s.types && lists.every((l) => fits(s, l)))
    : null;
  return (shelf ?? FALLBACK_SHELF).key;
}

// The stories one shelf holds, in the order they arrived. Sorting already placed them; this only
// says which screen they are on.
export function shelfStories(stories, key) {
  const all = Array.isArray(stories) ? stories : [];
  return all.filter((story) => shelfKey(story) === key);
}

// MCU Prep lists still fall to the `lines` classification, but companions are not part of the
// retained Storylines projection (#1066).
export function storylinesStories(stories) {
  const all = Array.isArray(stories) ? stories : [];
  const eligible = new Set(groupCatalog(all.flatMap((story) => story.lists ?? []))
    .filter((story) => shelfKey(story) === 'lines' || story.lists.every((list) => list.storylines === true))
    .flatMap((story) => story.lists.filter((list) => list.type !== 'screen-companion').map((list) => list.id)));
  const seen = new Set();
  return all.flatMap((story) => {
    const lists = (story.lists ?? []).filter((list) => {
      if (!eligible.has(list.id) || seen.has(list.id)) return false;
      seen.add(list.id);
      return true;
    });
    return lists.length ? [{ ...story, lists }] : [];
  });
}

export function storylinesLists(lists) {
  const ids = new Set(storylinesStories(groupCatalog(lists))
    .flatMap((story) => story.lists.map((list) => list.id)));
  return (Array.isArray(lists) ? lists : []).filter((list) => ids.has(list.id));
}

// The same question asked of raw readings rather than of grouped stories, for the callers that
// have to narrow the catalog before grouping it: a shelf's search box and facet chips both count
// readings, and they must count only the ones their own screen can show.
//
// Grouped first and flattened after, rather than testing each reading on its own. A story's shelf
// is decided by all of its readings together, so testing them one at a time would let a story
// mixing types be torn in half and drawn on two screens, which is the one outcome the `every` rule
// in `shelfKey` exists to prevent. Order is preserved, because the year sort has already settled it.
export function shelfLists(lists, key) {
  const mine = new Set();
  for (const story of shelfStories(groupCatalog(lists), key)) {
    for (const list of story.lists) mine.add(list);
  }
  return (Array.isArray(lists) ? lists : []).filter((list) => mine.has(list));
}

export function catalogListShelf(lists, id) {
  if (typeof id !== 'string' || !id) return null;
  const story = groupCatalog(Array.isArray(lists) ? lists : [])
    .find((candidate) => candidate.lists.some((list) => list.id === id));
  return story ? shelfKey(story) : null;
}

// The internal shelf is not always an active browse screen: fallback readings and older events
// are reached through Genres, and MCU Prep companions through their own screen.
export function catalogListBrowseRoute(lists, id) {
  // The Setup reading is featured at the top of Modern Timeline and previewed from there, so a comic
  // opened from that preview names Modern Timeline rather than the Genres shelf its type implies.
  if (id === MODERN_TIMELINE_FEATURED_ID && modernTimelineFeaturedList(lists)) return 'catalog';
  const shelf = catalogListShelf(lists, id);
  if (!shelf) return null;
  const list = lists.find((candidate) => candidate?.id === id);
  if (list?.type === 'screen-companion') return 'marvel-on-screen';
  // A storyline of a retired guide is found on the timeline under its heading (#1594).
  if (list?.timelineSection) return 'catalog';
  if (shelf === 'lines' || (shelf === 'catalog' && !modernTimelineLists(lists).some((entry) => entry.id === id))) {
    return STORY_TYPES_ROUTE;
  }
  return shelf;
}

export const MODERN_TIMELINE_START_YEAR = 1998;
export const MODERN_TIMELINE_FEATURED_ID = 'setup-to-modern-timeline';
export const MODERN_TIMELINE_FEATURED_ROUTES = Object.freeze([
  'catalog',
  'age-marvel-knights-heroes-return',
]);
export const MODERN_TIMELINE_CHAPTER_PARENT_ID = 'marvel-knights-to-planet-x';
export const MODERN_TIMELINE_CHAPTER_COUNT = 78;
export const MODERN_TIMELINE_CONTINUATION_YEAR = 2004;
const MODERN_TIMELINE_CHAPTER_ID = new RegExp(
  `^${MODERN_TIMELINE_CHAPTER_PARENT_ID}-(\\d{2})$`,
);

export function isModernTimelineChapterId(id) {
  const match = MODERN_TIMELINE_CHAPTER_ID.exec(String(id));
  const ordinal = match ? Number(match[1]) : 0;
  return ordinal >= 1 && ordinal <= MODERN_TIMELINE_CHAPTER_COUNT;
}

const isModernTimelineList = (list) => list?.type === 'event'
  && !list.sectionalPart
  && list.id !== HELLS_ANGEL_ID
  && Number.isInteger(list.timeline)
  && (
    (isModernTimelineChapterId(list.id) && list.timeline >= MODERN_TIMELINE_START_YEAR)
    || list.timeline >= MODERN_TIMELINE_CONTINUATION_YEAR
  );

// Shorter readings the owner took off the timeline on 2026-11-30 (#1627), because the timeline is
// read by completionists and each event appears once in its full version. Each stays in the catalog,
// Genres and search, and a saved copy keeps its catalog id. Doom's Shadow is wholly inside Avengers:
// Armageddon, the way Hell's Angel is. The five-comic Avengers Disassembled and the 107-comic Siege
// prelude left with #1626: the full Disassembled list replaces the first, and Dark Reign with Siege:
// Event and tie-ins replaces the second without repeating a comic.
export const MODERN_TIMELINE_EXCLUDED_IDS = Object.freeze([
  'house-of-m-essential',
  'civil-war-essential',
  'secret-invasion-essential',
  'captain-america-2025-dooms-shadow',
  'avengers-disassembled',
  'siege-dark-reign-prelude',
]);
const timelineExcluded = new Set(MODERN_TIMELINE_EXCLUDED_IDS);

export function modernTimelineStories(stories) {
  return (Array.isArray(stories) ? stories : []).flatMap((story) => {
    const lists = Array.isArray(story?.lists) ? story.lists : [];
    // A storyline of a retired guide is drawn under that guide's heading whatever shelf it lives on
    // (#1594). The guide named it, so it is never one of the excluded shorter readings.
    if (lists.length === 1 && lists[0]?.timelineSection && !lists[0].sectionalPart) return [story];
    // This independently addable guide precedes the event without becoming an event itself.
    if (lists.length === 1 && lists[0].id === 'road-to-secret-empire') {
      return shelfKey(story) === 'lines' && lists[0].type === 'era'
        && lists[0].timeline === 2017 && !lists[0].sectionalPart ? [story] : [];
    }
    if (shelfKey(story) !== 'catalog') return [];
    // An excluded reading leaves its story rather than taking the story with it: a story qualifies
    // only when every list does, so testing the excluded ids there would remove House of M, Civil
    // War and Secret Invasion whole.
    const kept = lists.filter((list) => !timelineExcluded.has(list?.id));
    if (!kept.length || !kept.every(isModernTimelineList)) return [];
    return [kept.length === lists.length ? story
      : { ...story, lists: kept, ...(kept.length === 1 ? { name: null } : {}) }];
  });
}

export function modernTimelineLists(lists) {
  const selected = new Set();
  for (const story of modernTimelineStories(groupCatalog(lists))) {
    for (const list of story.lists) selected.add(list);
  }
  const kept = (Array.isArray(lists) ? lists : []).filter((list) => selected.has(list));
  // A section's storylines are read one after another, so they stand together in the guide's own
  // order, where its year begins on the timeline, rather than scattered by the years they started.
  const sections = new Map();
  for (const list of kept) {
    if (!list.timelineSection) continue;
    const { key } = list.timelineSection;
    if (!sections.has(key)) sections.set(key, []);
    sections.get(key).push(list);
  }
  const result = kept.filter((list) => !list.timelineSection);
  for (const members of sections.values()) {
    members.sort((a, b) => a.timelineSection.rank - b.timelineSection.rank);
    const { year } = members[0].timelineSection;
    const at = result.findIndex((list) => list.timeline > year);
    result.splice(at < 0 ? result.length : at, 0, ...members);
  }
  return result;
}

// The timeline's own entries: a storyline is drawn in its section's year, which only the timeline
// knows. Planet Hulk still reads 2006 on every other shelf.
export function modernTimelineEntries(lists) {
  return catalogEntries(lists).map((story) => {
    const year = story.lists[0]?.timelineSection?.year;
    return Number.isInteger(year) ? { ...story, timelineYear: year } : story;
  });
}

// Where each retired guide's heading is drawn: before its first storyline, after the story ahead of
// it in the same year or leading the year when none is. Like a family era it is drawn only on the
// whole timeline, because a search lists readings and a heading over a few of them would mislead.
export function timelineSectionStops(order, sections, { narrowed = false } = {}) {
  if (narrowed) return [];
  const stories = Array.isArray(order) ? order : [];
  return (Array.isArray(sections) ? sections : []).flatMap(({ key, name, lists }) => {
    const ids = new Set((lists ?? []).map((list) => list.id));
    const first = stories.findIndex((story) => storyIds(story).some((id) => ids.has(id)));
    if (first < 0) return [];
    const year = storyYear(stories[first]);
    const before = stories[first - 1];
    return [{ key, name, year, after: before && storyYear(before) === year ? before.key : null }];
  });
}

// The 2015 event-and-tie-ins reading, kept separate from the Hickman guide's two readings because
// its contents differ from both of them rather than extending either. It is an ordinary timeline
// card: the owner chose on 2026-11-30 (#1627) that Secret Wars on the timeline offers this reading
// only, so the Hickman saga and its fast track stay in Creators and Marvel Ages, where both already
// appear, and the card that offered all three is gone.
export const SECRET_WARS_2015_EVENT_ID = 'secret-wars-2015-event-tie-ins';

// The periods "Jump to a section" offers, in Comic Book Herald's Earth-616 order (#1603). Each starts
// at the first story the whole timeline draws for it, named by a reading id so a grouped story is
// found by any of its readings, and `year` is the year that story is drawn in. Siege sits inside
// Dark Reign and is never a start, so no jump calls it Dark Reign. The owner chose broad periods only
// on 2026-11-25; family eras stay stops inside the timeline. Secret Wars (2015) closes Marvel NOW!.
// The last period is open, as the source's is ("Complete Fresh Start Pt. 2", 2022 onward), so it runs
// to the end of the timeline and every stop past Fresh Start sits in a section.
export const MODERN_TIMELINE_CHECKPOINTS = Object.freeze([
  Object.freeze({ key: 'marvel-knights-to-planet-x', name: 'Marvel Knights to Planet X', year: 1998, start: 'marvel-knights-to-planet-x-01' }),
  Object.freeze({ key: 'avengers-disassembled', name: 'Avengers Disassembled', year: 2004, start: 'avengers-disassembled-tie-ins' }),
  Object.freeze({ key: 'civil-war', name: 'Civil War', year: 2006, start: 'civil-war' }),
  Object.freeze({ key: 'the-initiative', name: 'The Initiative', year: 2007, start: 'planet-hulk' }),
  Object.freeze({ key: 'secret-invasion', name: 'Secret Invasion', year: 2008, start: 'secret-invasion' }),
  Object.freeze({ key: 'dark-reign', name: 'Dark Reign', year: 2008, start: 'x-men-manifest-destiny' }),
  Object.freeze({ key: 'heroic-age', name: 'The Heroic Age', year: 2010, start: 'doomwar' }),
  Object.freeze({ key: 'marvel-now', name: 'Marvel NOW!', year: 2012, start: 'minimum-carnage' }),
  Object.freeze({ key: 'all-new-all-different', name: 'All-New, All-Different Marvel', year: 2016, start: 'apocalypse-wars' }),
  Object.freeze({ key: 'marvel-now-2', name: 'Marvel NOW! 2.0', year: 2016, start: 'clone-conspiracy' }),
  Object.freeze({ key: 'marvel-legacy', name: 'Marvel Legacy', year: 2018, start: 'infinity-countdown-wars' }),
  Object.freeze({ key: 'fresh-start', name: 'Fresh Start Part 1', year: 2018, start: 'spider-geddon' }),
  Object.freeze({ key: 'fresh-start-2', name: 'Fresh Start Part 2', year: 2021, start: 'devils-reign' }),
]);
const CHECKPOINTS_END = Object.freeze({ year: Infinity, start: null });

// The family eras Comic Book Herald lists among its Earth-616 events, each drawn as a stop in the
// whole timeline rather than a jump (#1603). No guide exists for either, so each is a marker with
// nothing to add, and `period` is the source's own span. Each sits in its `year`, after the story
// the source lists it after or first in that year when that story falls in an earlier one, so it
// never heads the events around it: the X-Men events and the 2024 finale keep their own cards.
export const MODERN_TIMELINE_FAMILY_ERAS = Object.freeze([
  Object.freeze({ key: 'reign-of-x', name: 'Reign of X', period: 'December 2020 to January 2021', year: 2020, after: 'king-in-black' }),
  Object.freeze({ key: 'fall-of-x', name: 'X-Men: Fall of X', period: 'May 2023 to April 2024', year: 2023, after: 'sins-of-sinister' }),
]);

// Where each family era is drawn: `after` is the key of the story it follows in its year, or null
// to lead the year. Only the whole timeline draws them. A search or filter lists readings, and an
// era is not one, so a narrowed view draws none rather than one stranded between unrelated results.
// An era whose source neighbour is missing from the catalog is dropped rather than guessed at.
export function timelineFamilyEraStops(order, { narrowed = false, eras = MODERN_TIMELINE_FAMILY_ERAS } = {}) {
  if (narrowed) return [];
  const stories = Array.isArray(order) ? order : [];
  const rankOf = new Map();
  stories.forEach((story, rank) => {
    for (const id of storyIds(story)) if (!rankOf.has(id)) rankOf.set(id, rank);
  });
  return eras.flatMap((era) => {
    if (!rankOf.has(era.after)) return [];
    const anchor = rankOf.get(era.after);
    let after = null;
    stories.forEach((story, rank) => {
      if (rank <= anchor && storyYear(story) === era.year) after = story.key;
    });
    if (after === null && !stories.some((story) => storyYear(story) === era.year)) return [];
    return [{ ...era, after }];
  });
}

function storyIds(story) {
  return [story?.key, ...(Array.isArray(story?.lists) ? story.lists : []).map((list) => list?.id)]
    .filter((id) => typeof id === 'string');
}

// Where each period's marker goes in what is drawn: before the first drawn story that falls inside
// the period on the whole timeline. `order` is the whole timeline in draw order and `drawn` the
// stories on screen now, so a search or filter moves a marker to the next story still in its period
// and drops a period with none left, rather than offering a jump to nothing. A period whose start is
// missing from the catalog is dropped, and the one before it then ends at the first story of the
// missing period's year, which can only end it early, never let it run into a later period.
export function timelineCheckpointTargets(order, drawn, checkpoints = MODERN_TIMELINE_CHECKPOINTS, end = CHECKPOINTS_END) {
  const rankOf = new Map();
  (Array.isArray(order) ? order : []).forEach((story, rank) => {
    for (const id of storyIds(story)) if (!rankOf.has(id)) rankOf.set(id, rank);
  });
  const years = (Array.isArray(order) ? order : []).map(storyYear);
  const boundary = ({ start, year }) => {
    if (rankOf.has(start)) return rankOf.get(start);
    const at = years.findIndex((value) => value !== null && value >= year);
    return at < 0 ? Infinity : at;
  };
  const shown = (Array.isArray(drawn) ? drawn : []).map((story) => ({
    story,
    rank: Math.min(...storyIds(story).map((id) => rankOf.get(id) ?? Infinity)),
  }));
  return checkpoints.flatMap((checkpoint, index) => {
    if (!rankOf.has(checkpoint.start)) return [];
    const from = rankOf.get(checkpoint.start);
    const until = boundary(checkpoints[index + 1] ?? end);
    const first = shown.find(({ rank }) => rank >= from && rank < until);
    return first ? [{ ...checkpoint, before: first.story.key }] : [];
  });
}

// The whole timeline in the order it is drawn: section by section, and by year inside each, keeping
// each year's own order. The same walk as the renderer, so a rank here is a position on screen.
export function timelineDrawOrder(sections) {
  return (Array.isArray(sections) ? sections : []).flatMap((section) => {
    const byYear = new Map();
    for (const story of section.stories ?? []) {
      const year = storyYear(story);
      if (year === null) continue;
      if (!byYear.has(year)) byYear.set(year, []);
      byYear.get(year).push(story);
    }
    return [...byYear.keys()].sort((a, b) => a - b).flatMap((year) => byYear.get(year));
  });
}

export function modernTimelineFeaturedList(lists) {
  return (Array.isArray(lists) ? lists : [])
    .find((list) => list?.id === MODERN_TIMELINE_FEATURED_ID) ?? null;
}

// Which timeline stops are events, and how far they reach (owner decision, 2026-11-25, #1603). A
// crossover that changes the wider Marvel Universe reads "Major event"; one inside a single family
// is named for that family. Each badge belongs to the event's own card, named by any of its readings
// or its placement, so the readings inside a card, a bridge or a tie-in never carry one. Ordinary
// runs, eras and one-shot anthologies are not listed and carry nothing. A setting is not a family:
// the cosmic sagas cross Nova, the Guardians, the Inhumans and others, so they wait unbadged for a
// decision rather than claim one family they do not belong to.
const MAJOR_EVENT = 'Major event';
const FAMILY_EVENTS = Object.freeze({
  'X-Men event': [
    'messiah-complex', 'messiah-war', 'x-men-utopia', 'necrosha', 'second-coming', 'x-men-curse-of-the-mutants',
    'x-men-age-of-x', 'x-men-schism', 'x-termination', 'x-men-battle-of-the-atom',
    'x-men-trial-of-jean-grey', 'apocalypse-wars', 'hunt-for-wolverine', 'x-men-extermination',
    'age-of-x-man', 'x-of-swords', 'x-men-inferno', 'sins-of-sinister', 'fall-house-x-rise-powers-x',
  ],
  'Spider-Man event': [
    'spider-man-the-other', 'spider-island', 'spider-verse', 'clone-conspiracy', 'spider-geddon',
    'gang-war',
  ],
  'Venom event': ['minimum-carnage', 'venomverse', 'absolute-carnage'],
  'Hulk event': ['fall-of-the-hulks'],
  'Daredevil event': ['shadowland'],
  'Iron Man event': ['iron-man-2020'],
  'Fantastic Four event': ['reckoning-war'],
});
const MAJOR_EVENTS = Object.freeze([
  'avengers-disassembled', 'avengers-disassembled-tie-ins', 'house-of-m', 'civil-war', 'world-war-hulk',
  'secret-invasion', 'siege-dark-reign-prelude', 'siege-tie-ins', 'chaos-war', 'axis', SECRET_WARS_2015_EVENT_ID, 'monsters-unleashed',
  'infinity-countdown-wars', 'war-of-the-realms', 'empyre', 'king-in-black', 'heroes-reborn-2021',
  'judgment-day', 'blood-hunt', 'one-world-under-doom', 'avengers-armageddon', 'civil-war-ii',
  'secret-empire-event',
]);
const EVENT_BADGES = new Map([
  ...MAJOR_EVENTS.map((id) => [id, Object.freeze({ kind: 'major', label: MAJOR_EVENT })]),
  ...Object.entries(FAMILY_EVENTS).flatMap(([label, ids]) => (
    ids.map((id) => [id, Object.freeze({ kind: 'family', label })]))),
]);

export function modernTimelineEventBadge(story) {
  // A placement is its own card: the readings it offers are options, never the event.
  const ids = story?.placement ? [story.key] : storyIds(story);
  for (const id of ids) {
    if (EVENT_BADGES.has(id)) return EVENT_BADGES.get(id);
  }
  return null;
}

export function modernTimelineFeaturedCard(lists, route) {
  if (!MODERN_TIMELINE_FEATURED_ROUTES.includes(route)) return null;
  return modernTimelineFeaturedList(lists);
}

// ------------------------------------------------------------------ publishing ages

// Publishing categories cross the canonical shelves instead of replacing them. A category can
// contain events, whole-line stories and character spotlights together, while each of those stories
// keeps its one canonical shelf.
//
// The supplied historical labels share transition years. Catalog data has year precision only, so
// the later period owns each shared year: every `from` is inclusive and every finite `to` is the
// year before the next period begins. This makes each category label match what its page can show
// and keeps a dated story from appearing on two peer pages.
export const PUBLISHING_CATEGORIES = [
  {
    key: 'golden',
    route: 'age-golden',
    parent: null,
    heading: 'Golden Age',
    label: '1939 to 1955',
    from: 1939,
    to: 1955,
    icon: 'E81C',
    description: 'Timely Comics and the first wave of heroes, from 1939 to 1955.',
  },
  {
    key: 'silver',
    route: 'age-silver',
    parent: null,
    heading: 'Silver Age',
    label: '1956 to 1969',
    from: 1956,
    to: 1969,
    icon: 'E81C',
    description: 'The superhero revival and the arrival of the Fantastic Four, from 1956 to 1969.',
  },
  {
    key: 'bronze',
    route: 'age-bronze',
    parent: null,
    heading: 'Bronze Age',
    label: '1970 to 1983',
    from: 1970,
    to: 1983,
    icon: 'E81C',
    description: 'Socially conscious stories and cosmic sagas, from 1970 to 1983.',
  },
  {
    key: 'copper',
    route: 'age-copper',
    parent: null,
    heading: 'Copper Age',
    label: '1984 to 1990',
    from: 1984,
    to: 1990,
    icon: 'E81C',
    description: 'Darker storytelling and the X-Men boom, from 1984 to 1990.',
  },
  {
    key: 'modern',
    route: 'age-modern',
    parent: null,
    heading: 'Modern Age',
    label: '1991 to present',
    from: 1991,
    to: null,
    icon: 'E81C',
    description: 'Stories from 1991 to today, grouped by publishing period.',
  },
  {
    key: 'early-modern',
    route: 'age-early-modern',
    parent: 'modern',
    heading: 'Early Modern',
    label: '1991 to 1997',
    from: 1991,
    to: 1997,
    icon: 'E81C',
    description: 'The line expansion of the 1990s, from 1991 to 1997.',
  },
  {
    key: 'marvel-knights-heroes-return',
    route: 'age-marvel-knights-heroes-return',
    parent: 'modern',
    heading: 'Marvel Knights / Heroes Return',
    label: '1998 to 2003',
    from: 1998,
    to: 2003,
    icon: 'E81C',
    description: 'Marvel Knights and Heroes Return, from 1998 to 2003.',
  },
  {
    key: 'event-era',
    route: 'age-event-era',
    parent: 'modern',
    heading: 'Event Era',
    label: '2004 to 2011',
    from: 2004,
    to: 2011,
    icon: 'E81C',
    description: 'Line-wide crossover events, from 2004 to 2011.',
  },
  {
    key: 'marvel-now',
    route: 'age-marvel-now',
    parent: 'modern',
    heading: 'Marvel NOW!',
    label: '2012 to 2014',
    from: 2012,
    to: 2014,
    icon: 'E81C',
    description: 'The Marvel NOW! relaunch, from 2012 to 2014.',
  },
  {
    key: 'all-new-all-different',
    route: 'age-all-new-all-different',
    parent: 'modern',
    heading: 'All-New All-Different',
    label: '2015 to 2017',
    from: 2015,
    to: 2017,
    icon: 'E81C',
    description: 'The All-New All-Different relaunch, from 2015 to 2017.',
  },
  {
    key: 'fresh-start',
    route: 'age-fresh-start',
    parent: 'modern',
    heading: 'Fresh Start',
    label: '2018 to 2020',
    from: 2018,
    to: 2020,
    icon: 'E81C',
    description: 'The Fresh Start relaunch, from 2018 to 2020.',
  },
  {
    key: 'current',
    route: 'age-current',
    parent: 'modern',
    heading: 'Current era',
    label: '2021 to present',
    from: 2021,
    to: null,
    icon: 'E81C',
    description: 'The current publishing era, from 2021 to today.',
  },
];

export const PUBLISHING_AGES = PUBLISHING_CATEGORIES.filter((category) => category.parent === null);
export const isPublishingCategoryLeaf = (category) => PUBLISHING_CATEGORIES.some(
  (candidate) => candidate.key === category?.key && candidate.route === category?.route,
) && !PUBLISHING_CATEGORIES.some((candidate) => candidate.parent === category?.key);

export function inPublishingAge(story, key) {
  const category = PUBLISHING_CATEGORIES.find((candidate) => candidate.key === key);
  if (!category) return false;
  const year = storyYear(story);
  if (year === null) return false;
  return year >= category.from && (category.to === null || year <= category.to);
}

export function publishingCategoryStories(stories, key) {
  const all = Array.isArray(stories) ? stories : [];
  return all.filter((story) => inPublishingAge(story, key));
}

export function availablePublishingCategories(stories, parent = null) {
  const all = Array.isArray(stories) ? stories : [];
  return PUBLISHING_CATEGORIES
    .filter((category) => category.parent === parent)
    .flatMap((category) => {
      const matches = publishingCategoryStories(all, category.key);
      const count = matches.reduce((total, story) => total + (story.lists?.length ?? 0), 0);
      return matches.length ? [{ ...category, count }] : [];
    });
}

export function publishingAgeGroups(stories) {
  const all = Array.isArray(stories) ? stories : [];
  const matches = all.filter((story) => PUBLISHING_AGES.some(
    (category) => inPublishingAge(story, category.key),
  ));
  const available = availablePublishingCategories(all);
  const modern = available.find(({ key }) => key === 'modern') ?? null;
  return {
    stories: matches,
    count: matches.reduce((total, story) => total + (story.lists?.length ?? 0), 0),
    earlier: available.filter(({ key }) => key !== 'modern'),
    modern,
    modernChildren: modern ? availablePublishingCategories(all, 'modern') : [],
  };
}

// ------------------------------------------------------------------ Home categories

// Home categories answer how somebody wants to browse; shelves answer where a story is filed. Those
// are deliberately separate questions. A shelf is an exclusive partition, while Genres, MCU Prep
// and Marvel Ages can overlap the other browse screens.
//
// Each definition owns its availability selector. Empty results disappear before rendering, so a
// category can be declared before its first published Reading List without leaving an empty promise
// on Home. `route` is explicit rather than inferred from `key`: current categories lead to shelves,
// while a later overlapping category must have its own route without changing canonical placement.
const shelfCategory = (key) => (stories) => shelfStories(stories, key);
const listCategory = (matches) => (stories) => (Array.isArray(stories) ? stories : [])
  .filter((story) => {
    const lists = Array.isArray(story?.lists) ? story.lists : [];
    return lists.length > 0 && lists.every(matches);
  });

// Genres browse what a list is like rather than where it is filed (#1060). MCU Prep companions
// carry tags so search finds them, but the owner kept them off this screen: they are chosen by the
// film a reader is about to watch, and listing them beside the runs would crowd every genre
// with entries that answer a different question.
export const STORY_TYPES_ROUTE = 'genres';
export const LIBRARY_LINKS_ROUTE = 'library-links';

function discoverableList(list) {
  return list?.type !== 'screen-companion'
    && Array.isArray(list?.storyTypes) && list.storyTypes.length > 0;
}

function listMatches(list, type, tone) {
  return discoverableList(list)
    && (!type || list.storyTypes.includes(type))
    && (!tone || (Array.isArray(list.tones) && list.tones.includes(tone)));
}

export function storyTypeStories(stories, { type = null, tone = null } = {}) {
  return (Array.isArray(stories) ? stories : []).filter((story) => {
    const lists = Array.isArray(story?.lists) ? story.lists : [];
    return lists.some((list) => listMatches(list, type, tone));
  });
}

// Each group counts against the other group's choice, so an option's number is what choosing it
// would show. An option that would show nothing is left out unless it is the current choice, which has
// to stay visible so the reader can see what is narrowing the results and choose again.
// With no choice made, Genres opens on these instead of an empty prompt, which the owner found
// confusing (#1060 comment 6589224122): one beginner-friendly list for each of ten popular titles,
// in the owner's order. A constant rather than a data file because only this screen reads it and it
// is editorial, not catalog data. Each id names the exact version to show, even where its story has
// another, and an id that leaves the catalog or stops being browsable is skipped, not an error.
export const STORY_TYPE_STARTERS = Object.freeze([
  'spider-man-best-of',
  'iron-man-reading-order',
  'captain-america-best-of',
  'planet-hulk',
  'thor-best-of',
  'marvel-knights-to-planet-x-10',
  'xmen-claremont-era',
  'essential-avengers',
  'black-panther-reading-order',
  'deadpool-best-of',
]);

export function storyTypeStarters(stories, ids = STORY_TYPE_STARTERS) {
  const all = Array.isArray(stories) ? stories : [];
  return ids.flatMap((id) => {
    for (const story of all) {
      const lists = Array.isArray(story?.lists) ? story.lists : [];
      const list = lists.find((candidate) => candidate?.id === id);
      if (!list) continue;
      if (!discoverableList(list)) return [];
      return [{ ...story, lists: [list, ...lists.filter((other) => other !== list)] }];
    }
    return [];
  });
}

export function storyTypeFacets(stories, { type = null, tone = null } = {}) {
  const lists = (Array.isArray(stories) ? stories : [])
    .flatMap((story) => (Array.isArray(story?.lists) ? story.lists : []))
    .filter(discoverableList);
  const count = (predicate) => lists.filter(predicate).length;
  return {
    types: Object.entries(STORY_TYPES)
      .map(([key, label]) => ({ key, label, count: count((list) => listMatches(list, key, tone)) }))
      .filter((facet) => facet.count > 0 || facet.key === type),
    tones: Object.entries(STORY_TONES)
      .map(([key, label]) => ({ key, label, count: count((list) => listMatches(list, type, key)) }))
      .filter((facet) => facet.count > 0 || facet.key === tone),
  };
}

export const MARVEL_AGES_CATEGORY = {
  key: 'marvel-ages',
  route: 'marvel-ages',
  heading: 'Marvel Ages',
  label: 'Publication history',
  icon: 'E81C',
  tier: 'primary',
  kind: 'publishing-index',
  description: 'Reading Lists grouped by when their stories were published.',
  select: (stories) => publishingAgeGroups(stories).stories,
};

export const HOME_CATEGORIES = [
  {
    key: 'timeline',
    route: 'catalog',
    shelf: 'catalog',
    heading: 'Modern Timeline',
    label: 'Browse by year',
    icon: 'E736',
    tier: 'primary',
    select: modernTimelineStories,
  },
  // The owner swapped Genres and Marvel Ages on Home on 2026-12-12 to give Marvel Ages more priority.
  // Explore in the navigation keeps its own order (views/shared/explore-nav.js).
  MARVEL_AGES_CATEGORY,
  {
    key: 'character-spotlights',
    route: 'spotlights',
    shelf: 'spotlights',
    heading: 'Character spotlights',
    label: 'Browse heroes and teams',
    icon: 'E77B',
    tier: 'primary',
    select: shelfCategory('spotlights'),
  },
  {
    key: 'marvel-on-screen',
    route: 'marvel-on-screen',
    heading: 'MCU Prep',
    label: 'Movies and streaming',
    icon: 'E714',
    tier: 'primary',
    description: 'Comics to read alongside the Marvel movies and streaming series.',
    select: listCategory((list) => list?.type === 'screen-companion'),
  },
  {
    key: STORY_TYPES_ROUTE,
    route: STORY_TYPES_ROUTE,
    heading: 'Genres',
    label: 'Browse by genre and tone',
    icon: 'E8EC',
    tier: 'secondary',
    description: 'Find a Reading List by the kind of story and the mood you want.',
    select: (stories) => storyTypeStories(stories),
  },
  {
    key: 'young-readers',
    route: 'young-readers',
    shelf: 'young-readers',
    heading: 'Young readers',
    label: 'Stories for kids',
    icon: 'E7BE',
    tier: 'secondary',
    select: shelfCategory('young-readers'),
  },
  {
    key: 'universes',
    route: 'universes',
    heading: 'Universes',
    label: 'Browse realities',
    description: 'Explore Marvel realities and their related Reading Lists.',
    icon: 'universes',
    tier: 'secondary',
    kind: 'universe-index',
    count: universeDefinitions.length,
    singular: 'universe',
    plural: 'universes',
  },
  {
    key: 'creators',
    route: 'creators',
    heading: 'Creators',
    label: 'Browse by creator',
    icon: 'creator',
    tier: 'secondary',
    kind: 'creator-index',
    select: listCategory(isCreatorBrowseList),
  },
];

// The Library links page is a browsing page without a Home card: the owner chose that readers reach it
// only through the link inside each page's library-link filter, so Home stays as it was (#1333).
export const LIBRARY_LINKS_CATEGORY = Object.freeze({
  key: LIBRARY_LINKS_ROUTE,
  route: LIBRARY_LINKS_ROUTE,
  heading: 'Library links',
  description: 'Reading Lists with comics that have a checked Hoopla or Libby book page.',
  select: (stories) => filterStoriesByLinks(stories, { coverage: 'any', provider: 'either' }),
});

const CRITICS_PICKS_CATEGORY = Object.freeze({
  key: 'critics-picks',
  route: 'critics-picks',
  heading: "Critic's Picks",
  description: 'Comic Book Herald recommends these stories in its "Best of" lists and guides to essential comics.',
  // The Home shortcut promises every pick, regardless of narrowing on another shelf.
  libraryLinkFilter: false,
  select: (stories) => catalogEntries(filterByFacet(stories.flatMap((story) => story.lists), 'critics')),
});

// Every category that owns a routable page, Home's cards and the pages reached another way.
export const ROUTED_CATEGORIES = Object.freeze([...HOME_CATEGORIES, LIBRARY_LINKS_CATEGORY, CRITICS_PICKS_CATEGORY]);

export function availableHomeCategories(stories, definitions = HOME_CATEGORIES) {
  const all = Array.isArray(stories) ? stories : [];
  return definitions.flatMap(({ select, ...category }) => {
    if (Number.isInteger(category.count)) return category.count > 0 ? [category] : [];
    const matches = select(all);
    const count = matches.reduce((total, story) => total + (story.lists?.length ?? 0), 0);
    return matches.length ? [{ ...category, count }] : [];
  });
}

// ------------------------------------------------------------------ shelf sections

// The sentence that names each visible first stop is held apart from every blurb because it is a
// claim about what is on the screen rather than about what the screen is for. Narrowing can leave a
// section full of rows with every first stop gone: measured against the shipped catalog on the
// landing page, four of the seven facet chips do that, as do the searches "x-men", "civil war" and
// "spider". A blurb that always said where to start would point at nothing on screen in exactly the
// states a lost reader is most likely to have reached.
//
// One sentence rather than a property on a shelf, which is where it used to live and where the
// split stranded it. Which screen holds the first stop is a fact about the data and it has already
// moved once: retyping one order took the badge from the events shelf to the character spotlights.
// A sentence attached to a named screen was silently wrong the moment that happened, so the caller
// asks the placements it is drawing from instead.
export function visibleFirstStopGuides(stories, placements, select = defaultPath) {
  const visible = Array.isArray(stories) ? stories : [];
  if (!placements || typeof placements.get !== 'function' || typeof select !== 'function') return [];
  const starts = [];
  for (const story of visible) {
    const placement = placements.get(story?.groupKey ?? story?.key);
    if (placement?.previous !== null) continue;
    const guide = select(story);
    if (guide) starts.push({ guide, placement });
  }
  return starts;
}

export function shelfSections(stories) {
  const all = Array.isArray(stories) ? stories : [];
  return CATALOG_SHELVES
    .map((shelf) => ({ ...shelf, stories: shelfStories(all, shelf.key) }))
    .filter((shelf) => shelf.stories.length);
}

// ------------------------------------------------------------------ publishing eras

// The named stretches of publishing history the browse screen signposts, and the only place any of
// them is written down. Every heading, blurb, span and count on that screen is derived from this
// table, so moving a boundary, renaming an era or adding one is an edit here and nowhere else.
//
// `from` and `to` are inclusive, and every named era is closed at both ends. Leaving the first open
// at the start and the last open at the end would make the partition total for free, and it is the
// wrong trade: a 1975 event would land, silently and correctly by the code's own rule, under a
// heading naming events from 1990. The catalog is being grown, and content earlier than 1990 is
// expected rather than hypothetical, so the shape that fails loudly is worth more than the shape
// that cannot fail. New content outside these years gets a new row, which is why this table exists.
//
// The named eras are also contiguous: each starts the year after the last one ends. A gap between
// two eras is not an empty stretch of the shelf, it is an order that is on this screen and drawn on
// none of it, so the bounds claim every year between them even where no order carries that year.
//
// The last row is the fallback, and it is the dangerous one. It catches a story no era claims, so
// it runs only once something is already wrong, which in this repository is reliably where the
// risk is. Three rules hold it: it is dropped when empty like every other era, so it is invisible
// in the state it is expected to be in; it never prints a range, because its contents share nothing
// but the fact that nothing else wanted them; and `catalog-eras.test.js` asserts it is empty on the
// shipped catalog as well as asserting it catches a stray. Those two tests fail in opposite
// directions, so between them the fallback cannot quietly become where everything lands.
//
// No year appears in a heading, on purpose. The bounds and the content disagree, because the
// catalog has no event in 2001, 2002, 2003, 2015 or 2023, so a heading advertising a boundary would
// promise a reader years the section cannot show. That is the same defect as a blurb naming a badge
// that is not on screen, and the fix is the same: say what landed, which is what `eraSections`
// derives from the stories themselves.
//
// Every era is named after orders the catalog actually contains, checked rather than assumed.
// Siege is not bundled, so it names nothing here.
export const CATALOG_ERAS = [
  {
    key: 'marvel-knights',
    heading: 'Marvel Knights to Planet X',
    blurb: 'The owner-curated chapters that bridge Marvel\'s 1998 relaunches to the event era, kept as shorter Reading Lists in their source order.',
    from: 1998,
    to: 2003,
  },
  {
    key: 'disassembled',
    heading: 'Avengers Disassembled to Civil War',
    blurb: 'The final three Planet X bridge chapters share 2004 with Avengers Disassembled, then the crossovers build to Civil War and its fallout.',
    from: 2004,
    to: 2007,
  },
  {
    key: 'invasion',
    heading: 'Secret Invasion to Schism',
    blurb: 'The company-wide crossovers of the late 2000s, and the mutant line pulling itself apart into two camps.',
    from: 2008,
    to: 2011,
  },
  {
    key: 'atom',
    heading: 'Battle of the Atom to Spider-Verse',
    blurb: 'Tighter crossovers, each built around one corner of the universe rather than all of it at once.',
    from: 2012,
    to: 2015,
  },
  {
    // Closed at 2020 rather than left open or stretched to the newest year anything in the catalog
    // carries. King in Black is 2020, so 2020 is the last year this era's own name reaches, and a
    // bound past that would claim years the heading cannot account for.
    key: 'inhumans',
    heading: 'Inhumans vs. X-Men to King in Black',
    blurb: 'The most recent events bundled with the app, and the relaunches that arrived alongside them.',
    from: 2016,
    to: 2020,
  },
  {
    key: 'heroes-doom',
    heading: 'Heroes Reborn to Fall of the House of X',
    blurb: 'The latest event cycle, from short line-wide crossovers through the end of the Krakoan age.',
    from: 2021,
    to: 2024,
  },
  {
    key: 'doom-armageddon',
    heading: 'From Doom to Armageddon',
    blurb: 'The road from Doctor Doom\'s rule to Armageddon, alongside other events of the time.',
    from: 2025,
    to: 2026,
  },
  {
    key: 'undated',
    heading: 'Outside the timeline',
    blurb: 'Orders that range over the timeline rather than sitting at a point on it, so no year above is theirs.',
    undated: true,
  },
  {
    key: 'unplaced',
    fallback: true,
    heading: 'Not yet placed in an era',
    blurb: 'These carry a year that no era above has a name for yet. They are shown here so nothing is lost while the eras catch up.',
  },
];

// The year a story starts, taken as the earliest year any of its readings claims. A story read
// several ways is one thing on the shelf and has to sit at one point on the timeline; taking the
// earliest is the same answer the year sort already gives it, because the sort is stable and the
// readings of a story are adjacent.
export function storyYear(story) {
  // A placement states its own year, because its readings are dated where they begin.
  if (story?.placement && Number.isInteger(story.year)) return story.year;
  // So does a timeline entry inside a section, which is drawn in the section's year.
  if (Number.isInteger(story?.timelineYear)) return story.timelineYear;
  const years = (Array.isArray(story?.lists) ? story.lists : [])
    .map((list) => list?.timeline)
    .filter((year) => Number.isInteger(year));
  return years.length ? Math.min(...years) : null;
}

// Every year from the first dated story to the last, not only the years that happen to contain one.
// An internal gap is information about the catalogue and stays visible; an empty run at either end
// would be a declared promise of coverage, so the bounds come from the stories instead.
export function timelineYears(stories) {
  const counts = new Map();
  for (const story of Array.isArray(stories) ? stories : []) {
    const year = storyYear(story);
    if (year !== null) counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  if (!counts.size) return [];
  const present = [...counts.keys()];
  const from = Math.min(...present);
  const to = Math.max(...present);
  return Array.from({ length: to - from + 1 }, (_, offset) => {
    const year = from + offset;
    return { year, count: counts.get(year) ?? 0 };
  });
}

// Which era claims a story, or null if none does. One rule, asked once per story, so the assignment
// cannot differ between the section that draws it and the test that checks nothing was lost.
function inEra(era, year) {
  if (era.fallback) return false;
  if (year === null) return Boolean(era.undated);
  if (era.undated) return false;
  return (era.from == null || year >= era.from) && (era.to == null || year <= era.to);
}

// The era a story belongs to, by key, or the fallback's key when no era claims its year. Exported
// because the suite has to be able to ask the same question the renderer asks: a test that decided
// membership for itself would pass while the screen dropped a row.
export function eraKey(story) {
  const year = storyYear(story);
  const era = CATALOG_ERAS.find((e) => inEra(e, year));
  return (era ?? CATALOG_ERAS.find((e) => e.fallback)).key;
}

// The span a section can actually show, as a phrase, derived from what landed in it rather than
// from the boundary it was selected by. A section holding one year says that year once instead of
// claiming a range with nothing at one end of it.
export function spanLabel(span) {
  if (!span) return null;
  return span.from === span.to ? `${span.from}` : `${span.from} to ${span.to}`;
}

// The shelf divided into eras, in the order the table declares them and with each era's own order
// left exactly as it arrived, which the year sort has already settled. An empty era is dropped
// rather than drawn as a heading with nothing under it, the fallback included: the state it is
// built for is the state it is expected never to be in, and a heading standing over nothing would
// be on screen in every ordinary run.
export function eraSections(stories) {
  const all = Array.isArray(stories) ? stories : [];
  const byKey = new Map(CATALOG_ERAS.map((era) => [era.key, []]));
  for (const story of all) byKey.get(eraKey(story)).push(story);

  return CATALOG_ERAS
    .map((era) => {
      const inSection = byKey.get(era.key);
      const years = inSection.map(storyYear).filter((year) => year !== null);
      const span = years.length ? { from: Math.min(...years), to: Math.max(...years) } : null;
      // The fallback prints no range however many years it holds. Its rows have nothing in common
      // but having been refused by every era above, so "Dated 1975 to 2031" would read as a span
      // the section covers rather than as two unrelated strays.
      const label = era.fallback ? null : spanLabel(span);
      return {
        ...era,
        ...(span && !era.fallback ? span : {}),
        stories: inSection,
        span,
        // Appended rather than held apart, because it is a claim about this section's own contents
        // and cannot be true of the table's text alone.
        blurb: label ? `${era.blurb} Dated ${label}.` : era.blurb,
      };
    })
    .filter((section) => section.stories.length);
}

// Storylines cross the same publishing history as events but are not named by the events at either
// end of the named-era table. Decade bands give them honest, stable breaks without filing a 2023
// run under an era whose own name ends at King in Black in 2020.
export function decadeSections(stories) {
  const dated = new Map();
  const undated = [];
  for (const story of Array.isArray(stories) ? stories : []) {
    const year = storyYear(story);
    if (year === null) {
      undated.push(story);
      continue;
    }
    const decade = Math.floor(year / 10) * 10;
    if (!dated.has(decade)) dated.set(decade, []);
    dated.get(decade).push(story);
  }

  const sections = [...dated.entries()]
    .sort(([a], [b]) => a - b)
    .map(([decade, inSection]) => {
      const years = inSection.map(storyYear);
      const span = { from: Math.min(...years), to: Math.max(...years) };
      const label = spanLabel(span);
      return {
        key: `decade-${decade}`,
        heading: `${decade}s`,
        blurb: span.from === span.to ? `Stories beginning in ${label}.` : `Stories beginning ${label}.`,
        span,
        stories: inSection,
      };
    });

  if (undated.length) {
    sections.push({
      key: 'across-eras',
      heading: 'Across eras',
      blurb: 'Reading Lists that range across publishing history rather than beginning at one point.',
      span: null,
      stories: undated,
      undated: true,
    });
  }
  return sections;
}

// The shelf placement map deliberately keeps only the first path that reaches a story. This model
// serves the opposite question: each path owns its complete sequence, so a story shared by future
// paths remains independently positioned in every one.
export function resolveReadingPaths(paths, lists) {
  const all = Array.isArray(lists) ? lists : [];
  if (!Array.isArray(paths) || !all.length) return [];
  const byId = new Map();
  const storyLists = new Map();
  for (const list of all) {
    const key = storyKey(list);
    byId.set(list.id, { key, list });
    if (!storyLists.has(key)) storyLists.set(key, []);
    storyLists.get(key).push(list);
  }
  const pathIds = new Set();
  return paths.flatMap((path) => {
    const id = str(path?.id);
    const name = str(path?.name);
    const description = str(path?.description);
    const sourceOrigin = str(path?.sourceOrigin);
    if (!id || !name || !description || !sourceOrigin || pathIds.has(id)) return [];
    pathIds.add(id);
    const seen = new Set();
    const stops = [];
    for (const rawStep of Array.isArray(path?.steps) ? path.steps : []) {
      const stepId = str(rawStep);
      const resolved = byId.get(stepId);
      if (!resolved || seen.has(resolved.key)) continue;
      seen.add(resolved.key);
      const siblings = storyLists.get(resolved.key) ?? [];
      const story = { key: resolved.key, lists: siblings };
      stops.push({
        key: resolved.key,
        stepId,
        name: resolved.list.name,
        lists: [...siblings],
        shelf: shelfKey(story),
        year: storyYear(story),
      });
    }

    if (stops.length < 2) return [];
    const total = stops.length;
    return [{
      id, name, description, sourceOrigin,
      stops: stops.map((stop, index) => ({
        ...stop,
        position: index + 1,
        total,
        previous: index > 0 ? stops[index - 1] : null,
        next: index < total - 1 ? stops[index + 1] : null,
      })),
    }];
  });
}

export function catalogEntryKey(list) {
  return `list:${list?.id}`;
}

export function catalogEntries(lists) {
  return (Array.isArray(lists) ? lists : []).map((list) => ({
    key: catalogEntryKey(list),
    groupKey: storyKey(list),
    name: null,
    lists: [list],
  }));
}

export function isCreatorBrowseList(list) {
  // Claremont stays on its current shelf but also needs to be discoverable by writer.
  return list?.type === 'creator-run' || list?.id === 'xmen-claremont-era';
}
