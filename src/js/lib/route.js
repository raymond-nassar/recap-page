// The URL scheme. Kept out of main.js so it can be tested in Node: main.js reads `document` at
// module scope and cannot be imported.
//
// A hash rather than a path, for two independent reasons. Constraint 5 makes the origin
// load-bearing, and server.mjs serves files with no single-page fallback, so a path such as
// /read/list-abc would 404 on exactly the reload and bookmark that this scheme exists to support.

import { LIBRARY_VIEWS } from './library.js';
import { READING_FILTERS, DEFAULT_FILTER } from './readingFilters.js';
import {
  CATALOG_SHELVES, PUBLISHING_CATEGORIES, ROUTED_CATEGORIES, STORY_TONES, STORY_TYPES, STORY_TYPES_ROUTE,
} from './catalog.js';
import { MAX_NAME } from './model.js';
import { RATING_SORTS, DEFAULT_RATING_SORT, RATING_THRESHOLDS } from './ratedComics.js';
import { DEFAULT_UNIVERSE_SORT, UNIVERSE_SORTS } from './universes.js';

const PUBLISHING_ROUTES = new Set(PUBLISHING_CATEGORIES.map((category) => category.route));
const CUSTOM_CATEGORY_ROUTES = ROUTED_CATEGORIES
  .filter((category) => !category.shelf && !['universe-index', 'creator-index'].includes(category.kind)
    && !PUBLISHING_ROUTES.has(category.route))
  .map((category) => category.route);

// Every section the app can reach. This lives here rather than in main.js so that one list backs
// both what can be shown and what can be routed to. Split across two files, a new view could be
// routable but not showable, or showable but silently unreachable by URL.
export const ADD_VIEWS = ['add-search', 'add-series', 'add-creator', 'add-import', 'add-manual'];
export const VIEWS = [
  'home', 'read', 'issue', 'library', 'add', 'catalog', 'young-readers', 'spotlights', 'progress',
  'universes', 'universe', 'creators',
  ...PUBLISHING_CATEGORIES.map((category) => category.route),
  ...CUSTOM_CATEGORY_ROUTES,
  ...ADD_VIEWS,
  'data', 'about', 'new-to-comics', 'completed', ...LIBRARY_VIEWS.map((v) => v.value), 'library-rated',
];

// Addresses written before a screen was replaced. They are accepted on input but never treated as
// renderable views, so every member of VIEWS still names a real panel.
export const LEGACY_VIEW_ALIASES = Object.freeze({
  lines: STORY_TYPES_ROUTE,
  storylines: STORY_TYPES_ROUTE,
});

// Browse was a screen of its own until #831, and it showed exactly Home's category cards. Its
// address now names that place on Home, so a bookmark, a Back entry or a link written for Browse
// still opens the cards rather than the top of Home. That meaning is why it is a section of Home
// here rather than an alias, which would land a reader at the top of the page.
export const HOME_CARDS = 'categories';
const HOME_CARDS_SEGMENT = 'browse';

// Reading paths was a page of its own until #897 moved following a path onto Modern Timeline. Its
// addresses, with the path as a segment or as a query, now open the Timeline following that path,
// so a bookmark or a Back entry written for the page still finds it. One naming no path the catalog
// holds follows the first, which is what the page showed for it, and the address is then corrected.
const RETIRED_PATHS_SEGMENT = 'reading-paths';

const ADD_VIEW_LABELS = new Map([
  ['add-search', 'Search comics'],
  ['add-series', 'Find a series'],
  ['add-creator', 'Browse a creator'],
  ['add-import', 'Import a Reading List'],
  ['add-manual', 'Add a comic by hand'],
]);

const STATIC_VIEW_LABELS = new Map([
  ['library', 'Library'],
  ['add', 'Search'],
  ['progress', 'Progress by series'],
  ['completed', 'Completed lists'],
  ['library-rated', 'Your ratings'],
  ['data', 'Backup & settings'],
  ['about', 'About this app'],
  ['new-to-comics', 'New to comics?'],
]);

const cleanLabel = (value, fallback) => (
  typeof value === 'string' && value.trim() ? value.trim() : fallback
);

function linked(view, label, extra = {}) {
  return { label, href: formatRoute({ view, ...extra }) };
}

const current = (label) => ({ label, current: true });

export function isPlainNavigation(event) {
  return !event || (event.button === 0 && !event.ctrlKey && !event.metaKey
    && !event.shiftKey && !event.altKey && !event.defaultPrevented);
}

export function routeTitle({ view, list = null, issueTitle = null, universe = null } = {}) {
  const title = view === 'home' ? 'Home'
    : view === 'read' ? cleanLabel(list?.name, 'Reading List')
      : view === 'issue' ? cleanLabel(issueTitle, 'Comic details')
        : view === 'universe' ? cleanLabel(universe?.name, 'Universe not found')
          : breadcrumbHierarchy({ view }).at(-1)?.label ?? 'Recap Page';
  return title === 'Recap Page' ? title : `${title} | Recap Page`;
}

export function breadcrumbHierarchy({
  view, list = null, issueTitle = null, context = null, universe = null,
} = {}) {
  if (!VIEWS.includes(view) || view === 'home') return [];
  const home = linked('home', 'Home');
  // A category's parent is the set of cards it was chosen from, so its Home crumb returns there.
  const cards = linked('home', 'Home', { at: HOME_CARDS });

  if (view === 'new-to-comics') return [cards, current(STATIC_VIEW_LABELS.get(view))];

  if (view === 'universe') {
    return [cards, linked('universes', 'Universes'), current(cleanLabel(universe?.name, 'Universe not found'))];
  }

  if (view === 'read') {
    return [
      home,
      linked('library', 'Library'),
      current(cleanLabel(list?.name, 'Reading List')),
    ];
  }

  if (view === 'issue') {
    const title = cleanLabel(issueTitle, 'Comic details');
    if (context?.kind === 'list'
      && typeof context.id === 'string' && context.id
      && typeof context.name === 'string' && context.name.trim()) {
      return [
        home,
        linked('library', 'Library'),
        linked('read', context.name.trim(), { listId: context.id }),
        current(title),
      ];
    }
    if (context?.kind === 'order' && typeof context.id === 'string' && context.id) {
      const browseRoute = canonicalView(context.shelf);
      if (browseRoute === 'new-to-comics' && formatRoute({ view: browseRoute, previewId: context.id })) {
        return [
          cards,
          linked(browseRoute, STATIC_VIEW_LABELS.get(browseRoute)),
          linked(browseRoute, cleanLabel(context.name, 'Reading List'), { previewId: context.id }),
          current(title),
        ];
      }
      const shelf = CATALOG_SHELVES.find((candidate) => candidate.key === browseRoute);
      if (shelf) {
        return [
          cards,
          linked(shelf.key, shelf.heading),
          current(title),
        ];
      }
      // A Home category with no shelf of its own, such as MCU Prep, is still the screen its list
      // was opened from. Marvel Ages is an index of other screens rather than one, so it is not.
      const category = ROUTED_CATEGORIES.find((candidate) => !candidate.shelf && !candidate.kind
        && candidate.route === browseRoute);
      if (category && VIEWS.includes(category.route)) {
        return [
          cards,
          linked(category.route, category.heading),
          current(title),
        ];
      }
    }
    return [home, current(title)];
  }

  const libraryView = LIBRARY_VIEWS.find((candidate) => candidate.value === view);
  if (libraryView) {
    return [home, linked('library', 'Library'), current(libraryView.label)];
  }

  const addLabel = ADD_VIEW_LABELS.get(view);
  if (addLabel) {
    return [home, linked('add', 'Search'), current(addLabel)];
  }

  const shelf = CATALOG_SHELVES.find((candidate) => candidate.key === view);
  if (shelf) {
    return [cards, current(shelf.heading)];
  }

  const publishing = PUBLISHING_CATEGORIES.find((candidate) => candidate.route === view);
  if (publishing) {
    const ancestors = [cards, linked('marvel-ages', 'Marvel Ages')];
    if (publishing.parent) {
      const parent = PUBLISHING_CATEGORIES.find((candidate) => candidate.key === publishing.parent);
      if (parent) ancestors.push(linked(parent.route, parent.heading));
    }
    return [...ancestors, current(publishing.heading)];
  }

  const category = ROUTED_CATEGORIES.find((candidate) => candidate.route === view);
  if (category) {
    return [cards, current(category.heading)];
  }

  const label = STATIC_VIEW_LABELS.get(view);
  if (label) {
    const parent = view === 'progress' || view === 'completed' || view === 'library-rated' ? linked('library', 'Library') : null;
    return [home, parent, current(label)].filter(Boolean);
  }

  return [];
}

function canonicalView(view) {
  return Object.hasOwn(LEGACY_VIEW_ALIASES, view) ? LEGACY_VIEW_ALIASES[view] : view;
}

const PREFIX = '#/';
const SPOTLIGHT_SORT_KEY = 'sort';
const SPOTLIGHT_POPULARITY_SORT = 'popularity';

// The reading filter travels as a query inside the fragment rather than as a third path segment.
// The deciding reason is that a query is omitted when it says nothing, so while the filter is the
// default every address this app writes is byte for byte the one it wrote before BL-037, and every
// bookmark and shared link made under BL-036 keeps working untouched. A third segment would have
// needed a placeholder on any view with no active list, `#/about//unread`, whose empty middle
// collides with the shipped rule that a trailing slash reads as no list.
//
// Measured in Edge rather than assumed, because all of it is browser behaviour this file cannot
// see: location.hash returns the `?` and everything after it, location.search stays empty so the
// fragment's query is never read as the document's, replaceState and assignment both land it
// intact, assignment fires one hashchange carrying it, no request is made for it, and Back over a
// filter change returns the previous one.
const FILTER_KEY = 'filter';
const FULL_KEY = 'full'; const PATH_KEY = 'path'; const PATH_TOKEN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Story types carries its choice in the address so a story type can be bookmarked and Back returns
// to the previous one (#1060). Only words from the closed vocabulary are written or read.
const STORY_TYPE_KEY = 'type';
const STORY_TONE_KEY = 'tone';
const ISSUE_CONTEXT_KEYS = new Set(['list', 'order']);

function issueId(value) {
  const raw = typeof value === 'number' ? String(value) : String(value ?? '');
  if (!/^-?[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id !== 0 && String(id) === raw ? id : null;
}

// The ratings browser carries its own committed filters and nothing else. It is reached from the
// Library, not from a list, so neither the active list nor the reading filter belongs in its
// address, and leaving them out means applying that address can never change either one.
const RATED_KEYS = { min: 'min', q: 'q', character: 'character', sort: 'sort' };

function ratedText(value) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  return text.length <= MAX_NAME ? text : '';
}

export function normalizeRatedRoute(rated = {}) {
  const min = Number(rated?.min);
  return {
    min: RATING_THRESHOLDS.includes(min) ? min : null,
    q: ratedText(rated?.q),
    character: ratedText(rated?.character),
    sort: RATING_SORTS.includes(rated?.sort) ? rated.sort : DEFAULT_RATING_SORT,
  };
}

function formatRatedRoute(rated) {
  const { min, q, character, sort } = normalizeRatedRoute(rated);
  const query = new URLSearchParams();
  if (min != null) query.set(RATED_KEYS.min, String(min));
  if (q) query.set(RATED_KEYS.q, q);
  if (character) query.set(RATED_KEYS.character, character);
  if (sort !== DEFAULT_RATING_SORT) query.set(RATED_KEYS.sort, sort);
  const search = query.toString();
  return `${PREFIX}library-rated${search ? `?${search}` : ''}`;
}

// A repeated key is ambiguous rather than wrong, so it falls back to that field's default instead
// of picking one copy, and the other fields still apply.
function parseRatedRoute(search) {
  const params = new URLSearchParams(search);
  const single = (key) => {
    const values = params.getAll(key);
    return values.length === 1 ? values[0] : undefined;
  };
  const rawMin = single(RATED_KEYS.min);
  return normalizeRatedRoute({
    min: rawMin === undefined || rawMin === '' ? null : rawMin,
    q: single(RATED_KEYS.q),
    character: single(RATED_KEYS.character),
    sort: single(RATED_KEYS.sort),
  });
}

// Like the active list, the filter rides along on every view rather than on the reading view alone.
// It is one global value, and applyRoute writes it into stored settings exactly as it already
// writes the active list, so a subset would be a rule to keep in step for no gain.
export function formatRoute({
  view, listId, filter, full = false, sort, pathId, issueId: rawIssueId, context, rated, at, storyType, tone, previewId,
  universeId, universeQuery, universeSort, seriesId, previewPosition,
} = {}) {
  const canonical = canonicalView(view);
  if (!VIEWS.includes(canonical)) return '';
  if (canonical === 'new-to-comics' && previewId !== undefined) {
    if (typeof previewId !== 'string' || !PATH_TOKEN.test(previewId)) return '';
    if (previewPosition === undefined) return `${PREFIX}preview/${previewId}`;
    return Number.isSafeInteger(previewPosition) && previewPosition > 0
      ? `${PREFIX}preview/${previewId}?position=${previewPosition}` : '';
  }
  if (canonical === 'library-rated') return formatRatedRoute(rated);
  if (canonical === 'add-series' && seriesId !== undefined) {
    const id = issueId(seriesId);
    return id !== null && id > 0 ? `${PREFIX}series/${id}` : '';
  }
  if (canonical === 'universe') {
    return typeof universeId === 'string' && PATH_TOKEN.test(universeId) ? `${PREFIX}universe/${universeId}` : '';
  }
  if (canonical === 'creators') return `${PREFIX}creators`;
  if (canonical === 'universes') {
    const query = new URLSearchParams();
    const text = ratedText(universeQuery);
    if (text) query.set('q', text);
    if (UNIVERSE_SORTS.includes(universeSort) && universeSort !== DEFAULT_UNIVERSE_SORT) query.set('sort', universeSort);
    const search = query.toString();
    return `${PREFIX}universes${search ? `?${search}` : ''}`;
  }
  if (canonical === 'issue') {
    const id = issueId(rawIssueId);
    if (id == null) return '';
    const query = new URLSearchParams();
    if (context && ISSUE_CONTEXT_KEYS.has(context.kind) && typeof context.id === 'string' && context.id) {
      query.set(context.kind, context.id);
    }
    const search = query.toString();
    return `${PREFIX}issue/${id}${search ? `?${search}` : ''}`;
  }
  const tail = listId ? `/${encodeURIComponent(listId)}` : '';
  const query = new URLSearchParams();
  // An unknown filter is dropped rather than written through, so a value that could not have come
  // from a radio cannot be put into an address by this app and then read back as if it had.
  const known = READING_FILTERS.some((f) => f.value === filter);
  if (known && filter !== DEFAULT_FILTER) query.set(FILTER_KEY, filter);
  if (canonical === 'read' && full === true) query.set(FULL_KEY, '1');
  if (canonical === 'spotlights' && sort === SPOTLIGHT_POPULARITY_SORT) query.set(SPOTLIGHT_SORT_KEY, sort);
  // The path the Modern Timeline is following, so a followed path can be bookmarked and Back
  // returns to the previous choice (#897).
  if (canonical === 'catalog' && typeof pathId === 'string' && PATH_TOKEN.test(pathId)) query.set(PATH_KEY, pathId);
  if (canonical === STORY_TYPES_ROUTE && Object.hasOwn(STORY_TYPES, storyType ?? '')) query.set(STORY_TYPE_KEY, storyType);
  if (canonical === STORY_TYPES_ROUTE && Object.hasOwn(STORY_TONES, tone ?? '')) query.set(STORY_TONE_KEY, tone);
  const search = query.toString();
  const suffix = search ? `?${search}` : '';
  const segment = canonical === 'home' && at === HOME_CARDS ? HOME_CARDS_SEGMENT : canonical;
  return `${PREFIX}${encodeURIComponent(segment)}${tail}${suffix}`;
}

// Returns null for anything that is not one of our routes, which the caller must treat as "not
// mine, leave it alone". index.html ships a skip link to #main, and clicking it pushes a history
// entry, so hashchange really is handed a foreign hash during ordinary keyboard use. Rewriting it
// would break the skip target.
export function parseRoute(hash) {
  if (typeof hash !== 'string' || !hash.startsWith(PREFIX)) return null;

  // Split before decoding, not after. formatRoute percent-encodes each path segment, so a list id
  // containing a literal question mark arrives here as %3F and cannot be mistaken for the start of
  // the query. Decoding first would turn that id back into a `?` and cut the path at it.
  const body = hash.slice(PREFIX.length);
  const at = body.indexOf('?');
  const path = at < 0 ? body : body.slice(0, at);
  const search = at < 0 ? '' : body.slice(at + 1);

  const parts = path.split('/');
  if (parts.length > 2) return null;

  let view;
  let listId;
  try {
    view = decodeURIComponent(parts[0]);
    listId = parts[1] === undefined ? null : decodeURIComponent(parts[1]);
  } catch {
    // A malformed percent-escape throws rather than returning a string. A typo in a shared link is
    // not a reason to take the reader's app down.
    return null;
  }

  // Ahead of the VIEWS check, because the Browse segment no longer names a view of its own.
  const atCards = view === HOME_CARDS_SEGMENT;
  view = atCards ? 'home' : canonicalView(view);
  if (view === 'preview') {
    if (parts.length !== 2 || !PATH_TOKEN.test(listId ?? '')) return null;
    if (!search) return { view: 'new-to-comics', previewId: listId };
    const position = /^position=([1-9]\d*)$/.exec(search);
    const previewPosition = Number(position?.[1]);
    return Number.isSafeInteger(previewPosition) && previewPosition > 0
      ? { view: 'new-to-comics', previewId: listId, previewPosition } : null;
  }
  if (view === 'series') {
    if (parts.length !== 2 || search) return null;
    const id = issueId(listId);
    return id !== null && id > 0 ? { view: 'add-series', seriesId: id } : null;
  }
  if (view === RETIRED_PATHS_SEGMENT) {
    const named = listId === null ? new URLSearchParams(search).getAll(PATH_KEY) : [listId];
    const pathId = named.length === 1 && PATH_TOKEN.test(named[0]) ? named[0] : null;
    return {
      view: 'catalog', listId: null, filter: null, full: false, pathId, orFirstPath: true,
    };
  }
  if (!VIEWS.includes(view) || (view === 'library-rated' && listId)) return null;

  if (view === 'universe') {
    if (parts.length !== 2 || !PATH_TOKEN.test(listId ?? '')) return null;
    return { view, universeId: listId };
  }
  if (view === 'creators') return parts.length === 1 ? { view } : null;
  if (view === 'universes') {
    if (parts.length !== 1) return null;
    const params = new URLSearchParams(search);
    const queries = params.getAll('q');
    const sorts = params.getAll('sort');
    return {
      view,
      universeQuery: queries.length === 1 ? ratedText(queries[0]) : '',
      universeSort: sorts.length === 1 && UNIVERSE_SORTS.includes(sorts[0]) ? sorts[0] : DEFAULT_UNIVERSE_SORT,
    };
  }

  if (view === 'library-rated') {
    return { view, listId: null, filter: null, full: false, rated: parseRatedRoute(search) };
  }

  if (view === 'issue') {
    if (parts.length !== 2) return null;
    const id = issueId(listId);
    if (id == null) return null;
    const entries = [...new URLSearchParams(search).entries()];
    const context = entries.length === 1
      && ISSUE_CONTEXT_KEYS.has(entries[0][0])
      && entries[0][1]
      ? { kind: entries[0][0], id: entries[0][1] }
      : null;
    return { view, issueId: id, context };
  }

  // Null means the address says nothing about the filter, which is what absent, unknown and the
  // default all amount to. An unknown value refuses the filter rather than the whole route: a stale
  // link from an older build names a view the reader can still be taken to, and the trailing sync
  // then rewrites the address without it. This is unlike the settings path, which corrects an
  // unknown stored value, because that one is a record only this app writes.
  const params = new URLSearchParams(search);
  const raw = params.get(FILTER_KEY);
  const filter = READING_FILTERS.some((f) => f.value === raw) && raw !== DEFAULT_FILTER ? raw : null;
  const fullValues = params.getAll(FULL_KEY); const pathValues = view === 'catalog' ? params.getAll(PATH_KEY) : [];
  const pathId = pathValues.length === 1 && PATH_TOKEN.test(pathValues[0]) ? pathValues[0] : null;
  const full = view === 'read' && fullValues.length === 1 && fullValues[0] === '1';
  const rawSort = view === 'spotlights' ? params.get(SPOTLIGHT_SORT_KEY) : null;
  const sort = view === 'spotlights' && rawSort === SPOTLIGHT_POPULARITY_SORT
    ? rawSort
    : null;
  // A repeated key is ambiguous, so it is dropped like an unknown word and the trailing sync
  // corrects the address.
  const single = (key, vocabulary) => {
    const values = view === STORY_TYPES_ROUTE ? params.getAll(key) : [];
    return values.length === 1 && Object.hasOwn(vocabulary, values[0]) ? values[0] : null;
  };
  const storyType = single(STORY_TYPE_KEY, STORY_TYPES);
  const tone = single(STORY_TONE_KEY, STORY_TONES);

  return sort
    ? {
      view, listId: listId || null, filter, full, sort,
    }
    : {
      view, listId: listId || null, filter, full, ...(atCards ? { at: HOME_CARDS } : {}),
      ...(view === 'catalog' && pathId ? { pathId } : {}),
      ...(storyType ? { storyType } : {}),
      ...(tone ? { tone } : {}),
    };
}
