// The two Library sub-views the adopted design specified, defined once.
//
// Each entry carries the value the rail button and the section id are both built from, the label
// they both show, the compact sort label above the rows, what to say when there is nothing, and the
// selector that produces the rows. One entry is therefore one view, and a view that exists in the
// markup but not here cannot be rendered, because the renderer reads this list and nothing else.
//
// This is the shape READING_FILTERS uses, for the same reason and one difference. The reason is
// that a list of view names living in two places drifts silently: `showView` hides every section
// by name and then focuses the heading of the one it just showed, so a rail button naming a view
// with no section blanks the page and throws, and a section with no route is simply unreachable.
// The difference is that the sections stay in `src/index.html` beside every other view rather than
// being built from this list at boot, because a view is a page of content and belongs where the
// rest of the pages are. They are empty shells: heading and empty text are rendered from
// here, so the only copy that exists twice is the rail button's label, which the markup has to
// carry to be a button at all. `test/library.test.js` reads both files off disk and fails on any
// disagreement between them, so READING_FILTERS makes its drift impossible to express and this
// makes its drift impossible to ship.
//
// Both selectors read state the app already holds, so no constraint is engaged. Neither view
// writes anything.

import { isRead, readIssues, manualIssues } from './model.js';
import { readSummary, manualSummary, readGroups, titleGroups } from './librarySummary.js';
import { ratedComics } from './ratedComics.js';

export const DEFAULT_LIST_NAME = 'My Reading List';

// Display order is the order the adopted direction lists them in, with the existing Progress by
// series between them, which is why the two are not adjacent in the rail.
export const LIBRARY_VIEWS = [
  {
    value: 'library-read',
    label: 'Everything read',
    // Says "wherever it came from" because that is the part no other view can show. Read state
    // survives the deletion of the list that introduced it, deliberately, so this is the only
    // place an issue you read inside an order you have since deleted still appears.
    sort: 'Newest first',
    empty: 'Comics you mark read will show here.',
    // The empty state offers the thing to do rather than describing it. It used to end with
    // "Open a reading order and tick issues off as you go", which is an instruction a reader has
    // to carry to a different screen and act on from memory. It opens Home's reading-list
    // categories, which its label promises (UX-15, #830). `at` is route.js's HOME_CARDS, written
    // out because route.js imports this module.
    emptyAction: { label: 'Browse Reading Lists', view: 'home', at: 'categories' },
    // A hand-added issue is otherwise indistinguishable from a curated one here, and it is the
    // one row on this page whose details will never arrive from anywhere.
    markHandAdded: true,
    // The band reads as three sentences with their figures, "128 issues read", "31 series",
    // "4 in no list", so the labels are lower case and are not headings. The last count is the
    // one nothing else can show: an issue read inside a since-deleted order belongs to no list.
    summarise: (rows) => {
      const { issues, series, orphans } = readSummary(rows);
      return [
        { figure: issues, label: issues === 1 ? 'comic read' : 'comics read' },
        { figure: series, label: 'series' },
        { figure: orphans, label: 'in no list' },
      ];
    },
    // Read date decides the section, so the same issue drifts from "Today" downwards as time
    // passes, which is why the grouper is given the clock rather than reading it itself.
    group: readGroups,
    select: readIssues,
  },
  {
    value: 'library-manual',
    label: 'Added by hand',
    sort: 'Title order',
    empty: 'Comics you add by hand will show here.',
    // Named the rail button in prose before, which asked the reader to find a control by its
    // label rather than handing it to them.
    emptyAction: { label: 'Add a comic by hand', view: 'add-manual' },
    // Every row here is hand-added, so the badge would mark nothing out and would repeat itself
    // down the whole page.
    markHandAdded: false,
    summarise: (rows) => {
      const { issues, read, orphans } = manualSummary(rows);
      return [
        { figure: issues, label: 'added by hand' },
        { figure: read, label: 'read' },
        { figure: orphans, label: 'in no list' },
      ];
    },
    // Grouped by first letter, which has no time in it, so the clock the renderer passes both
    // views is taken and dropped here rather than reaching a grouper that has no use for it.
    group: (rows) => titleGroups(rows),
    select: manualIssues,
  },
  {
    value: 'library-missing',
    label: 'Missing details',
    sort: 'Title order',
    empty: 'All your comics have their details.',
    markHandAdded: false,
    summarise: () => [],
    group: (rows) => titleGroups(rows),
    select: missingDetailIssues,
  },
];

export function libraryView(value) {
  return LIBRARY_VIEWS.find((v) => v.value === value) ?? null;
}

export function isLibraryView(value) {
  return libraryView(value) !== null;
}

// The ways the list can be self-inconsistent, reported rather than thrown so the caller chooses
// when to fail, which is what lets this be exercised against a list built to be wrong. The
// `view-` prefix check is not cosmetic: the section id is derived from the value, so a value
// carrying a space or a quote would produce markup no selector could address.
export function libraryViewProblems(views) {
  const problems = [];
  if (!Array.isArray(views) || views.length === 0) return ['The Library view list is empty.'];
  const seen = new Set();
  for (const [i, v] of views.entries()) {
    const where = `Library view ${i}`;
    if (!v || typeof v.value !== 'string' || !/^[a-z][a-z0-9-]*$/.test(v.value)) {
      problems.push(`${where} has no value usable as a section id.`);
    } else if (seen.has(v.value)) problems.push(`${where} repeats the value ${JSON.stringify(v.value)}.`);
    else seen.add(v.value);
    for (const field of ['label', 'sort', 'empty']) {
      if (!v || typeof v[field] !== 'string' || v[field] === '') problems.push(`${where} has no ${field}.`);
    }
    // Checked for presence rather than truth, because false is a meaningful answer and an entry
    // that simply forgot to answer would otherwise be read as having said no.
    if (!v || typeof v.markHandAdded !== 'boolean') problems.push(`${where} does not say whether to mark hand-added rows.`);
    if (!v || typeof v.select !== 'function') problems.push(`${where} has no select function.`);
    // A view now carries its own summary and grouping, so a section that forgot either would
    // render its heading and then throw the moment the renderer reached for the missing one.
    if (!v || typeof v.summarise !== 'function') problems.push(`${where} has no summarise function.`);
    if (!v || typeof v.group !== 'function') problems.push(`${where} has no group function.`);
    // Optional, because an empty state that genuinely has nothing to offer is a real answer. If
    // one is declared it has to be usable, so a typo in the destination fails here rather than
    // painting a button that navigates nowhere.
    if (v && v.emptyAction !== undefined) {
      const a = v.emptyAction;
      if (!a || typeof a.label !== 'string' || a.label === '' || typeof a.view !== 'string' || a.view === '') {
        problems.push(`${where} has an empty-state action with no label or no destination.`);
      }
    }
  }
  return problems;
}

// Checked at load so a malformed entry stops the app on the boot after the edit that made it,
// rather than at whichever later moment a reader happens to press that rail button.
const problems = libraryViewProblems(LIBRARY_VIEWS);
if (problems.length) throw new Error(`Library views are inconsistent: ${problems.join(' ')}`);

export function missingDetailFields(issue) {
  const fields = [];
  if (typeof issue?.seriesName !== 'string' || !issue.seriesName.trim()) fields.push('series');
  if (typeof issue?.onSale !== 'string' || !issue.onSale.trim()) fields.push('onSale');
  if (!Array.isArray(issue?.creators)
    || !issue.creators.some((credit) => typeof credit?.name === 'string' && credit.name.trim())) {
    fields.push('creators');
  }
  return fields;
}

// Which Library shortcut tiles have anything behind them. The owner chose to hide a tile until it
// does, because six tiles that each open an empty page were the first thing a new reader saw.
// `completedCount` is null when completion history could not be read. That tile stays shown then,
// since its page is where the reader is told so, and hiding it would hide the problem as well.
export function libraryShortcutsWithContent(state, completedCount) {
  const shown = new Set();
  if (Object.keys(state.read).length) shown.add('library-read');
  if (ratedComics(state).length) shown.add('library-rated');
  if (completedCount == null || completedCount > 0) shown.add('completed');
  if (state.listOrder.some((id) => state.lists[id]?.itemIds.length)) shown.add('progress');
  if (manualIssues(state).length) shown.add('library-manual');
  if (missingDetailIssues(state).length) shown.add('library-missing');
  return shown;
}

export function missingDetailIssues(state) {
  const memberships = new Map();
  for (const listId of state.listOrder) {
    const list = state.lists[listId];
    if (!list) continue;
    for (const id of new Set(list.itemIds)) {
      const issueId = Number(id);
      if (!memberships.has(issueId)) memberships.set(issueId, []);
      memberships.get(issueId).push(list.name);
    }
  }
  for (const id of Object.keys(state.read)) {
    const issueId = Number(id);
    if (!memberships.has(issueId)) memberships.set(issueId, []);
  }
  for (const issue of Object.values(state.issues)) {
    if (issue.source === 'manual' && !memberships.has(issue.issueId)) memberships.set(issue.issueId, []);
  }

  const rows = [];
  for (const [issueId, lists] of memberships) {
    const issue = state.issues[issueId] ?? { issueId, title: `Issue ${issueId}`, hydrated: false, source: 'unknown' };
    const missing = missingDetailFields(issue);
    if (missing.length) {
      rows.push({ ...issue, read: isRead(state, issueId), readAt: state.read[issueId] ?? null, lists, missing });
    }
  }
  return rows.sort((a, b) => String(a.title).localeCompare(String(b.title)) || a.issueId - b.issueId);
}
