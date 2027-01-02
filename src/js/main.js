// Application controller.
//
// Rendering follows the "Longbox Focus" design: a rail of reading orders, one hero card for
// the next unread issue, a short cover shelf, and the full order collapsed behind a summary.
// Cover art is optional everywhere: with it off no cover is requested and every image is
// replaced by a typographic tile.

import {
  createList, copyName, setActive, addIssuesToList, isRead, upNext, listProgress, listItems, exportBackup, migrate, setMainEventOnly,
  coverUrl, listForCatalogId, SCHEMA_VERSION, MAX_BACKUP_BYTES, MAX_READER_BYTES, orderGapSentences,
} from './lib/model.js';
import { chooseMarkdownExport } from './views/markdown-export.js';
import { serializeReadingOrder, markdownFilename } from './lib/markdown.js';
import { legacyReadingOrder } from './lib/legacyReadingOrders.js';
import { DEFAULT_LIST_NAME, LIBRARY_VIEWS, libraryShortcutsWithContent } from './lib/library.js';
import {
  parseCatalog, catalogEntries,
  availableHomeCategories, HOME_CATEGORIES,
  availablePublishingCategories, isPublishingCategoryLeaf, publishingAgeGroups, publishingCategoryStories,
  timelineYears, searchCatalog,
  catalogListBrowseRoute, CATALOG_SHELVES, PUBLISHING_CATEGORIES,
  modernTimelineFeaturedCard, LIBRARY_LINKS_ROUTE, ROUTED_CATEGORIES,
} from './lib/catalog.js';
import { Store, ImportDraftStore, IMPORT_DRAFT_KEY, PRERESTORE_KEY, KEY as STATE_KEY, SETTINGS_KEY, SIDEBAR_KEY, RESTORE_NOTICE_KEY, LIBRARY_LINKS_KEY } from './storage.js';
import { createReadingStorage, DETAILS_UNAVAILABLE } from './lib/savedDetails.js';
import { LIST_HISTORY_KEY, ListHistoryStore, eraseReaderAndHistory } from './lib/listHistory.js';
import { createListRecommendationResolver } from './lib/listRecommendations.js';
import { createCompletionView } from './views/completion.js';
import { MarvelApi, DEFAULT_BASE } from './api.js';
import { ResponseCache } from './cache.js';
import { RateLimiter } from './lib/limiter.js';
import { Hydrator } from './hydrate.js';
import { openIssue as openIssueTab, detailUrl, isLaunchable } from './reader.js';
import { readerAction } from './lib/readerDestination.js';
import { guardIdentityImport } from './lib/identityReconcile.js';
import { createTemporaryReaderLinks } from './lib/temporaryReaderLink.js';
import { createReaderLinkView } from './views/reader-link.js';
import { APP_VERSION } from './lib/version.js';
import { isAllowedApiBase } from './lib/apiBase.js';
import { lookupIssue } from './lib/wiki.js';
import { DEFAULT_FILTER } from './lib/readingFilters.js';
import { DEFAULT_THEME, themeAttribute, normaliseTheme, applyThemeMeta } from './lib/theme.js';
import {
  ADD_VIEWS, VIEWS, HOME_CARDS, breadcrumbHierarchy, formatRoute, parseRoute, routeTitle, isPlainNavigation,
} from './lib/route.js';
import { createNavigationPosition } from './lib/navigationPosition.js';
import { uiIcon } from './lib/uiIcon.js';
import { labelledName } from './lib/accname.js';
import { COMIC_VINE_CREDIT, comicVineCover } from './lib/comicVineCover.js';
import { askConfirm, askConfirmChoice, askSyncChoice, askText, askNote, wireAsk, withdrawSyncChoice } from './ask.js';
import {
  SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE, createSaveEducation,
} from './lib/saveEducation.js';
import { checkLocalServer, LOCAL_SERVER_STATUS } from './lib/localServer.js';
import { launchReconnect, observeEngine, reconnectAvailable, waitForEngine } from './lib/reconnect.js';
import { askStartupConsentAgain } from './lib/startupConsent.js';
import { createLibraryView } from './views/library.js';
import { createRatedComicsView } from './views/rated-comics.js';
import { createRatedGuideIndexLoader } from './lib/ratedComics.js';
import { createProgressView } from './views/progress.js';
import { createSavedListsPresenter } from './views/shared/saved-lists.js';
import { createFeedback, watchNoticeOverflow } from './views/shared/feedback.js';
import { createIssueView } from './views/issue.js';
import { createOtherGuides } from './views/other-guides.js';
import { createReadingView, detailsHint } from './views/reading.js';
import { createListRevisions } from './views/list-revisions.js';
import { createReadingOrderSwitch } from './views/reading-order-switch.js';
import { isListRevisionVerificationPaused, saveListRevision } from './lib/listRevisionSave.js';
import { SECTIONAL_GUIDE_COPY, sectionalReadingRows } from './lib/sectionalGuide.js';
import { eventReadingLayout } from './views/shared/event-reading-order.js';
import { switchReadingOrder } from './lib/listCorrection.js';
import { createBulkReadView } from './views/bulk-read.js';
import { createHomeView } from './views/home.js';
import { createCreatorsView } from './views/creators.js';
import { homeUpdatesContent } from './lib/homeUpdatesContent.js';
import { createHomeUpdatesSeen } from './lib/homeUpdatesSeen.js';
import { createHomeUpdatesView } from './views/home-updates.js';
import { createCatalogPresentation } from './views/shared/catalog-presentation.js';
import { createCatalogView } from './views/catalog.js';
import { createLibraryLinkFilter, linkNarrower } from './views/shared/library-link-filter.js';
import { createMcuPrepView } from './views/mcu-prep.js';
import { createStoryTypesView } from './views/story-types.js';
import { createStartingPointView, isOptionalGuideList } from './views/starting-point.js';
import { createPreviewView } from './views/preview.js';
import { createGuideComparison } from './views/guide-comparison.js';
import { createSearchListsView, searchThumb } from './views/search-lists.js';
import { createUniversesView } from './views/universes.js';
import { universeResolver } from './lib/universes.js';
import { parseMcuPrep } from './lib/mcuPrep.js';
import { createOfflineContent } from './lib/offlineContent.js';
import { createCollectionNavigation } from './views/shared/collection-navigation.js';
import { attachClearButton } from './views/shared/clear-field.js';
import { createFilterSelect } from './views/shared/filter-select.js';
import { createReturnToTop } from './views/shared/return-to-top.js';
import { exploreItems, exploreSectionFor, exploreSections, showAvailableSections } from './views/shared/explore-nav.js';
import { criticPickNameOptions, filterByCriticPickName } from './lib/criticPickNames.js';
import { createAddView, persistSearchSelection } from './views/add.js';
import { createSeriesCreditsPanel } from './views/seriesCredits.js';
import { isCblSource } from './lib/cblImport.js';
import { createDataView, createCompleteBackupView, eraseOutcome } from './views/data.js';
import { createRecoveryView } from './views/recovery.js';
import { wireTooltips } from './lib/tooltips.js';
import { saveDownload, downloadMessage } from './lib/download.js';
import { normalizeIssue, setIssueRating } from './lib/model.js';
import { createIssueRatingView } from './views/issue-rating.js';
import { holdDialogEdges } from './lib/dialogShell.js';
import { CompleteRestore, PRIOR_COPY_FILENAME, RESTORE_MESSAGES, reconcileAtStart } from './lib/completeRestore.js';
import {
  CAPTURE_KEYS, captureCompleteBackup, parseCompleteBackup, completeBackupFileRefusal, completeBackupSummary, COMPLETE_BACKUP_FILENAME,
} from './lib/completeBackup.js';
import { createSavedChanges, observeSavedWrites } from './lib/cloudCoordinator.js';
import { CLOUD_BACKUP_CHANNEL, createCloudBackup } from './lib/cloudBackup.js';
import { cloudTransport } from './lib/cloudTransports.js';
import { cloudEraseNote, cloudEraseOutcome, createCloudBackupView, createCloudSyncPrompt, renderCloudCopy } from './views/cloud.js';
import { isIosApp } from './lib/platform.js';
import { shouldRevealMobileNavigation } from './lib/mobileNavigation.js';
import { wirePressFeedback } from './lib/pressFeedback.js';
import { removeRetiredDeviceKeys } from './lib/retiredKeys.js';
export const CACHE_PURGE_KEY = 'mrt.cache-purge.v1';
// #1927: one record per completed generation, only ever added. A Web Lock orders writers but does
// not refresh another renderer's view of localStorage: measured in Edge 159, a writer granted the
// lock after another wrote 5 still read 1 and durably replaced 5 with 3. A stale writer can add
// only its own lower record, so the highest one survives. CACHE_PURGE_KEY is still written for
// builds that read nothing else. Declared here because the first-launch check below reads it
// while this module is still initializing.
export const CACHE_PURGE_DONE_PREFIX = 'mrt.cache-purge.done.';
const iosApp = isIosApp();
// Made before any owner of saved data, so the first write any of them attempts already passes its
// guard. Static, so the offline copy of the app always holds the recovery path a crash may need.
const readingStorage = createReadingStorage(globalThis.localStorage);
await readingStorage?.open();
const completeRestore = new CompleteRestore({ storage: readingStorage });
// Every saved change of what a backup holds is reported here, by every owner at once, because they all
// write through the one object below. Nothing listens until cloud backup is turned on.
const savedChanges = createSavedChanges();
// Every read and write of saved data below goes through the guard. Reads pass straight through;
// writes to what a complete restore replaces wait until no restore is running or waiting for recovery.
const localStorage = observeSavedWrites(completeRestore.storage ?? globalThis.localStorage, savedChanges.notify);
// Below this viewport width the rail collapses on its own; a manual toggle then wins until
// the breakpoint is crossed again.
const RAIL_BREAKPOINT = 1000;

const $ = (sel) => document.querySelector(sel);

const settings = loadSettings();
const temporaryReaderLinks = createTemporaryReaderLinks({ blockedMessage: listRevisionPauseMessage });
const limiter = new RateLimiter();
let cache = new ResponseCache({ baseUrl: settings.apiBase });
let api = new MarvelApi({ baseUrl: settings.apiBase, limiter, cache, onStatus: onApiStatus });

// A failed write must be visible. The store rolls the change back and reports why, but that
// report was previously discarded here, so the UI would announce "marked read" while the row
// silently reverted on the next paint.
const store = new Store({
  storage: localStorage,
  blockedMessage: listRevisionPauseMessage,
  onChange: (_state, err) => {
    if (store.blocked) temporaryReaderLinks.reconcile(_state, { changed: null });
    renderAll();
    if (err) notify('#save-report', err, 'error', 'reader-save');
    else clearNotice('reader-save');
  },
});

function listRevisionPauseMessage() {
  return isListRevisionVerificationPaused(store) ? 'Saving is paused; reopen the app to check your list.' : null;
}
const saveEducation = createSaveEducation({ storage: globalThis.localStorage });
const importDraft = new ImportDraftStore({
  reader: store,
  onChange: () => {
    renderAll();
    if (importDraft.error) notify('#save-report', importDraft.error, 'error', 'import-draft-save');
    else clearNotice('import-draft-save');
  },
});
const listHistory = new ListHistoryStore({
  readerStore: store,
  onChange: (_history, error) => {
    renderAll();
    if (error) notify('#save-report', error, 'error', 'history-save');
    else clearNotice('history-save');
  },
});
// The browser's own object, not the guard: Home updates ignores a storage event whose area is not the
// storage it was given, and its key is not one a complete restore replaces.
const homeUpdatesSeen = createHomeUpdatesSeen({ storage: globalThis.localStorage, locks: globalThis.navigator?.locks });
// Read before boot writes its launch mark. Browsing without saving still leaves that mark, in its
// dedicated key or legacy settings; neither the viewing record nor reading data alone proves a first launch.
const homeUpdatesFirstLaunch = (() => {
  try {
    return homeUpdatesSeen.status().reason === 'missing' && globalThis.localStorage.getItem(STATE_KEY) === null && cachePurgeMark(globalThis.localStorage) === 0;
  } catch {
    return false;
  }
})();
const hydrator = new Hydrator({ api, store, onProgress: onHydrationStatus });

// One key, every tab. A save in another tab is news here, and taking it is what keeps two tabs
// ordinary: this tab re-renders on their save, so its next edit is built on what is actually stored
// and the store's compare-before-write never has to refuse it.
//
// key is null when the whole origin is cleared rather than one key removed, which is an erase this
// tab must not write its old snapshot back over, so it is passed on as the same absence.
// addEventListener is optional-called because this module is imported by tests in Node, where the
// global has no listener to add and there is no second tab to hear from.
export function dispatchStorageEvent(
  event,
  {
    readerStore = store,
    education = saveEducation,
    renderEducation = renderSaveEducation,
    reconcileReader = readerStore === store ? (changed) => readerLinkView.reconcile({ changed, confirmed: changed !== null }) : () => {},
    historyStore = readerStore === store ? listHistory : null,
  } = {},
) {
  if (readerStore === store && event.key === PRERESTORE_KEY) {
    void readingStorage.open().then(() => dataView.renderRestoreOffer());
    return;
  }
  if (readerStore === store && (event.key === IMPORT_DRAFT_KEY || event.key === null)) {
    importDraft.load();
    renderAll();
  }
  if (event.key === LIST_HISTORY_KEY) {
    historyStore?.load();
    return;
  }
  if (event.key === STATE_KEY) {
    const sanitizeCurrent = () => {
      let changed = null;
      sanitizeStoredIssueDescriptions(readerStore, event.newValue, {
        adoptCurrent: true,
        onAdopt: (raw, adopted) => { changed = adopted ? raw == null : null; },
        onFailure: (error) => notify('#save-report', error, 'error'),
      });
      reconcileReader(changed);
    };
    if (readerStore === store) {
      clearTimeout(foreignStateSanitationTimer);
      foreignStateSanitationTimer = setTimeout(async () => {
        await readingStorage.open();
        sanitizeCurrent();
      }, 50);
    } else {
      sanitizeCurrent();
    }
    return;
  }
  if (event.key === SAVE_EDUCATION_KEY) {
    education.adopt(event.newValue);
    renderEducation();
    return;
  }
  if (event.key === null) {
    const adopted = readerStore.adoptForeignWrite(null);
    reconcileReader(adopted ? true : null);
    education.adopt(null);
    renderEducation();
    historyStore?.load();
  }
}

let foreignStateSanitationTimer = null;

globalThis.addEventListener?.('storage', dispatchStorageEvent);

let view = 'read';
let issueRoute = null;
// Set while Home is open at its category cards, the place Browse's old address names (#831).
let homeAt = null;

// ------------------------------------------------------------------ unreadable-data recovery

// ------------------------------------------------------------------ helpers

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    // Presentation goes through the CSSOM, never a style attribute. Writing a style
    // attribute is what `style-src-attr` blocks under the Content-Security-Policy the
    // server sends, so `style` here takes an object of declarations.
    else if (k === 'style') for (const [p, pv] of Object.entries(v)) node.style.setProperty(p, pv);
    // An empty value is how HTML spells a true boolean attribute, but ARIA reads aria-hidden=""
    // as undefined, so decorative cover letters were read out inside card names.
    else node.setAttribute(k, v === true ? (k.startsWith('aria-') ? 'true' : '') : String(v));
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

const feedback = createFeedback({
  query: $,
  getDocument: () => globalThis.document,
  el,
  // Re-setting after a tick makes screen readers re-announce identical messages.
  schedule: (fn) => setTimeout(fn, 30),
  focusViewHeading,
  getCurrentView: () => view,
});
const {
  announce,
  announceState,
  clearNotice,
  fixedNotices,
  notices,
  noticeEl,
  placeFixedNotice,
  placeNotices,
  retireRoutineNotices,
} = feedback;
// The page's one live instance. The browser checks raise synthetic notices through it, which only
// this binding can do, because the record that places a notice belongs to this instance.
export const { notify } = feedback;

// A list rebuilt with replaceChildren destroys the node that had focus, and the browser drops focus
// to <body>. Measured in Edge with the full order disclosure open: focus a row's checkbox, click it,
// read document.activeElement immediately afterwards, and it reports BODY. A reader working down
// the order lost their place on every mark-read, every reorder and every removal. The hero escapes
// this because its buttons are static markup the re-render leaves in place, which is why the focus
// work in BL-026 stopped where it did.
//
// A node cannot be restored, because the node is gone. What is restored is the identity the node
// carried: which thing the control acts on, and which action it is. Both are written onto every
// control these lists build, so the same pair can be found again in the rebuilt DOM. That thing is
// an issue in the reading lists, a reading order in the rail and a catalog entry on the home grid.
// The key is only ever compared against controls in the same container, so one attribute serves all
// three; it was named `issue` while the reading lists were the only caller, which stopped being
// true in BL-058.
//
// `primary` is the action to land on when that pair no longer exists anywhere, which happens when
// the row is filtered away by the very act that was performed on it. Landing on the same action in
// the row that took its place would put focus on a destructive control the reader did not aim at:
// Enter auto-repeats on a held key, so restoring "Remove" under a finger already on Enter can
// delete the next issue too. The row's primary control is the honest landing instead.
//
// Capture and restore are separate functions because one caller cannot use them around a single
// rebuild. Adding from the home grid disables the button it was launched from, and disabling a
// focused control blurs it there and then, so by the time the grid rebuilds there is nothing left
// to read. That caller captures before the disable. Everyone else wants the pair together, which is
// what preservingFocus still is.

// Entries that carry no control are the filter hint and the "showing n of m" footer. Counting
// them would aim the ordinal at a line that has nothing to focus.
const focusEntries = (container) => [...container.children].filter((n) => n.querySelector('[data-act]'));

function captureFocus(container) {
  const prior = container.contains(document.activeElement) ? document.activeElement : null;
  return {
    container,
    act: prior?.dataset.act ?? null,
    key: prior?.dataset.key ?? null,
    ordinal: prior ? focusEntries(container).indexOf(prior.closest('li')) : -1,
  };
}

function restoreFocus(held, { primary, fallback } = {}) {
  if (!held?.act) return;
  const { container, act, key, ordinal } = held;
  const controls = [...container.querySelectorAll('[data-act]')];
  const exact = controls.find((c) => c.dataset.key === key && c.dataset.act === act) ?? null;
  const remaining = focusEntries(container);
  const heir = ordinal < 0 || remaining.length === 0
    ? null
    : remaining[Math.min(ordinal, remaining.length - 1)];
  const target = exact
    ?? heir?.querySelector(`[data-act="${primary}"]`)
    ?? fallback?.()
    ?? null;
  // The control the reader was already on is by definition where they were looking, so scrolling it
  // into view can only move the page under them. Anything else is somewhere they have not looked
  // yet, so the browser is left to bring it into view.
  target?.focus({ preventScroll: target === exact });
}

function preservingFocus(container, rebuild, opts) {
  const held = captureFocus(container);
  rebuild();
  restoreFocus(held, opts);
}

// A success message must never outlive the write it describes. store.update rolls the change
// back when persistence fails, so every announcement has to consult the result first,
// otherwise a screen-reader user hears "List deleted" for a deletion that did not happen.
function announceIfSaved(msg) {
  if (store.lastUpdateOk) announce(msg);
}

const SAVE_EDUCATION_ANNOUNCEMENT = iosApp
  ? 'Your lists and progress save automatically in this app; use Backup & settings for a copy you can restore on another device.'
  : 'Your lists and progress save automatically in this browser; use Backup & settings for a copy you can restore elsewhere.';

export function withSaveEducation(message, transition) {
  if (transition?.previous !== SAVE_EDUCATION_STATE.UNSEEN || !transition.changed) return message;
  return `${message} ${SAVE_EDUCATION_ANNOUNCEMENT}`;
}

function renderSaveEducation() {
  const host = $('#save-education');
  if (!host) return;
  const listId = activeListId() ?? '';
  const list = Object.hasOwn(store.state.lists, listId) ? store.state.lists[listId] : null;
  const hidden = saveEducation.current() !== SAVE_EDUCATION_STATE.EXPLAINING
    || store.blocked
    || !list
    || list.itemIds.length === 0;
  if (hidden && !host.hidden && host.contains(document.activeElement)) focusViewHeading('read');
  host.hidden = hidden;
}

function recordNonEmptyListSave({ ok, added, listId }) {
  const list = Object.hasOwn(store.state.lists, listId) ? store.state.lists[listId] : null;
  if (!ok || added <= 0 || !list || list.itemIds.length === 0) return null;
  const transition = saveEducation.begin();
  renderSaveEducation();
  return transition;
}

function recordDirectProgressSave({ wasRead, state, issueId }) {
  if (!store.lastUpdateOk || isRead(state, issueId) === wasRead) return null;
  const transition = saveEducation.complete();
  renderSaveEducation();
  return transition;
}

// The catalog is loaded once and shown in two views, so a failure is one condition reported into
// whichever pane the reader is at. Keying it by the condition rather than by the pane is what lets
// a later success clear it wherever it was placed.
const CATALOG_LOAD = 'catalog-load';
const LOCAL_CONNECTION_NOTICE = 'local-app-connection';
const LOCAL_CONNECTION_STEPS = iosApp
  ? 'Your lists and reading progress are safe. Restart the app.'
  : 'Your lists and reading progress are safe. Leave this window open, '
    + 'start Recap Page from the copy you downloaded or installed from the Microsoft Store, then return here.';
const generatedCategoryByRoute = new Map([
  ...PUBLISHING_CATEGORIES,
  ...ROUTED_CATEGORIES.filter((category) => !category.shelf
    && !['universe-index', 'creator-index'].includes(category.kind)),
].map((category) => [category.route, category]));

// The stored API base is checked once at boot, so the complaint about a bad one is a single
// condition that outlives whichever view the reader happens to land on, and it is cleared by
// saving a usable base rather than by anything that happens in a particular pane.
const API_BASE_REJECTED = 'api-base-rejected';

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    const stored = typeof raw.apiBase === 'string' && raw.apiBase ? raw.apiBase.trim().replace(/\/+$/, '') : DEFAULT_BASE;
    // A stored base is not a checked base. It was written by whatever build was installed at the
    // time, survives every upgrade after it, and is one devtools edit away from being anything at
    // all, so the rule is applied on the way out of storage as well as on the way in. MarvelApi
    // throws on a base it will not use, and that constructor runs before anything is on screen,
    // so falling back is the only option that leaves a usable app. It is reported rather than
    // done quietly, because it changes which service the reader is talking to.
    const ok = isAllowedApiBase(stored);
    return {
      apiBase: ok ? stored : DEFAULT_BASE,
      covers: raw.covers !== false,
      // An unknown value falls back to following the system rather than to a fixed theme, so a
      // settings file from a future build that adds a theme degrades to the reader's own
      // preference instead of overriding it.
      theme: normaliseTheme(raw.theme),
      readingShortcut: raw.readingShortcut !== false,
      // A hideDescriptions value saved before #1061 is left unread: summaries are no longer hidden.
      // Not checked against the filters that exist here, because that is a question about the
      // document rather than about storage. wireReading() answers it and writes the answer back,
      // which is why a value of the wrong type is passed through rather than coerced: coercing it
      // would produce something a radio matches, and the repair would never fire.
      filter: raw.filter === undefined ? 'all' : raw.filter,
      rejectedApiBase: ok ? null : stored,
    };
  } catch {
    return {
      apiBase: DEFAULT_BASE,
      covers: true,
      theme: DEFAULT_THEME,
      readingShortcut: true,
      filter: 'all',
      rejectedApiBase: null,
    };
  }
}

function purgeMarkOf(value) {
  if (typeof value === 'string' && !/^[1-9]\d*$/.test(value)) return 0;
  if (typeof value !== 'string' && typeof value !== 'number') return 0;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function legacyPurgeMark(raw) {
  if (typeof raw !== 'string' || raw === '') return 0;
  try {
    return purgeMarkOf(JSON.parse(raw)?.cachePurge);
  } catch (err) {
    if (err instanceof SyntaxError) return 0;
    throw err;
  }
}

// Bounded by the keys actually stored, never by a stored value. Only a storage that refuses to list
// its keys answers from the other marks, which repeats a cleanup rather than skipping one; a failed
// read of a record is a failure the caller reports.
function completedPurgeMark(storage) {
  let keys;
  try {
    const total = storage.length;
    keys = Array.from({ length: Number.isSafeInteger(total) && total > 0 ? total : 0 }, (_, i) => storage.key(i));
  } catch {
    return 0;
  }
  let maximum = 0;
  for (const key of keys) {
    if (typeof key !== 'string' || !key.startsWith(CACHE_PURGE_DONE_PREFIX)) continue;
    const generation = purgeMarkOf(key.slice(CACHE_PURGE_DONE_PREFIX.length));
    if (generation > maximum && storage.getItem(key) === '1') maximum = generation;
  }
  return maximum;
}

function cachePurgeMarks(storage) {
  const dedicated = purgeMarkOf(storage.getItem(CACHE_PURGE_KEY));
  const legacy = legacyPurgeMark(storage.getItem(SETTINGS_KEY));
  const completed = completedPurgeMark(storage);
  return { dedicated, completed, maximum: Math.max(dedicated, legacy, completed) };
}

export function cachePurgeMark(storage = globalThis.localStorage) {
  return cachePurgeMarks(storage).maximum;
}

function writeVerified(storage, key, value, verified) {
  storage.setItem(key, value);
  if (!verified(storage.getItem(key))) {
    throw new Error('The cache cleanup marker write could not be verified.');
  }
}

export async function writeCachePurgeMark(
  storage = globalThis.localStorage,
  marker,
  locks = globalThis.navigator?.locks,
) {
  if (!locks?.request) {
    throw new Error(isIosApp()
      ? 'App storage locking is unavailable, so cache cleanup cannot be recorded safely.'
      : 'Browser storage locking is unavailable, so cache cleanup cannot be recorded safely.');
  }
  return locks.request(CACHE_PURGE_KEY, () => {
    const marks = cachePurgeMarks(storage);
    const next = Math.max(marks.maximum, purgeMarkOf(marker));
    if (marks.completed < next) {
      writeVerified(storage, `${CACHE_PURGE_DONE_PREFIX}${next}`, '1', (value) => value === '1');
    }
    if (marks.dedicated < next) {
      writeVerified(storage, CACHE_PURGE_KEY, String(next), (value) => purgeMarkOf(value) >= next);
    }
    return next;
  });
}

// Boot's own settings writes, the reading filter it repairs or takes from the address, run before the
// tab lock has answered, when nothing may write. Each is made once the answer arrives, from the
// settings as they are then, and dropped if a restore elsewhere means this tab is about to reload.
let settingsSaveDeferred = null;

function saveSettings() {
  if (completeRestore.state.phase === 'pending') {
    settingsSaveDeferred ??= completeRestore.checkedAtStart().then(() => {
      settingsSaveDeferred = null;
      if (completeRestore.writable() && completeRestore.mayRewriteAtStart()) saveSettings();
    });
    return true;
  }
  // Only the real settings are written. rejectedApiBase is a report about this boot, and
  // persisting it would turn a one-off complaint into part of the stored record.
  //
  // The refused value is written back rather than the fallback, because this is not only called
  // by the form that changes the base. setCovers() calls it too, so toggling cover art would
  // otherwise overwrite whatever the reader had configured with the default they were given
  // instead, unrecoverably and without saying so: the settings field already shows the fallback,
  // so there would be nothing left on screen holding the old value.
  const apiBase = settings.rejectedApiBase ?? settings.apiBase;
  try {
    const serialized = JSON.stringify({
      apiBase,
      covers: settings.covers,
      theme: settings.theme,
      filter: settings.filter,
      readingShortcut: settings.readingShortcut,
      // #1061: nothing is hidden now, so the stored choice always says so. Leaving it out let a restored
      // false fall back to true in the next backup, which an earlier version would then restore as hiding.
      hideDescriptions: false,
    });
    localStorage.setItem(SETTINGS_KEY, serialized);
    return localStorage.getItem(SETTINGS_KEY) === serialized;
  } catch { return false; }
}

// Bumped when something already in the cache has to go. 1 is BL-134: entries written by builds
// before the synopsis strip carry the prose this tracker has stopped keeping, and a 30 day TTL means
// the oldest of them would have sat there until well into September.
const CACHE_PURGE_VERSION = 1;

// Runs at most once per browser, and only records that it ran if it actually did.
//
// clear() reports its outcome precisely so this can be true. It used to swallow the failure and
// return nothing, so a marker written straight afterwards would say the prose was gone while it was
// still there, permanently and with no second attempt: the marker is what stops the retry. A failed
// clear now leaves the marker alone and the next boot tries again.
export async function purgeStaleCache(cacheRef, marker, current = CACHE_PURGE_VERSION) {
  if (marker >= current) return { ran: false, cleared: false };
  const cleared = await cacheRef.clear({ requireAccess: true });
  return { ran: true, cleared };
}

export async function clearCacheGenerations(cacheRef, { onLegacyBlocked = () => {} } = {}) {
  const firstActiveClear = await cacheRef.clear({ requireAccess: true });
  const legacy = await cacheRef.deleteLegacy({
    onBlocked: () => onLegacyBlocked({ activeCleared: firstActiveClear }),
  });
  const activeCleared = await cacheRef.clear({ requireAccess: true });
  return { activeCleared, legacy };
}

export async function maintainCacheGeneration(
  cacheRef,
  marker,
  current = CACHE_PURGE_VERSION,
  { onLegacyBlocked = () => {} } = {},
) {
  const purge = await purgeStaleCache(cacheRef, marker, current);
  const legacy = await cacheRef.deleteLegacy({
    onBlocked: () => onLegacyBlocked({ activeCleared: !purge.ran || purge.cleared }),
  });
  const denied = ['SecurityError', 'InvalidStateError', 'NotAllowedError'].includes(legacy.error?.name);
  if (!purge.ran && denied && cacheRef.available !== false && typeof cacheRef.open === 'function') await cacheRef.open();
  const legacyUnreachable = legacy.status === 'unavailable'
    // A confirmed deletion proves the factory was reachable and cannot excuse an active clear failure.
    || (legacy.status === 'failed' && denied);
  const storageUnavailable = cacheRef.available === false && legacyUnreachable;
  let activeCleared = storageUnavailable || !purge.ran || purge.cleared;
  if (purge.ran && !storageUnavailable) {
    activeCleared = await cacheRef.clear({ requireAccess: true });
  }
  return {
    ran: purge.ran,
    activeCleared,
    ...(storageUnavailable ? { storageUnavailable: true } : {}),
    legacy,
  };
}

export function cacheCleanupFailureMessage(result) {
  const failures = [];
  if (!result.activeCleared) failures.push("Couldn't clear saved comic details.");
  if (result.savedStateCleared === false) {
    failures.push(iosApp
      ? 'Saved issue summaries written by an older app version could not be removed.'
      : 'Saved issue summaries written by an older tab could not be removed.');
  }
  if (result.legacy.status === 'unavailable' && !result.storageUnavailable) {
    failures.push(`Couldn't check details saved by an older version because ${iosApp ? 'app' : 'browser'} storage isn't available.`);
  } else if (result.legacy.status === 'failed' && !result.storageUnavailable) {
    console.warn('Older saved comic details could not be removed.', result.legacy.error);
    failures.push("Couldn't remove details saved by an older version.");
  }
  return failures.join(' ');
}

function rawCarriesIssueDescriptions(raw) {
  if (typeof raw !== 'string' || raw === '') return false;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    if (err instanceof SyntaxError) return false;
    throw err;
  }
  return Object.values(parsed?.issues ?? {}).some((issue) => (
    issue && typeof issue === 'object'
    && Object.prototype.hasOwnProperty.call(issue, 'description')
  ));
}

function verifySavedStateSanitation(storage, onFailure) {
  let raw;
  try {
    raw = storage?.getItem(STATE_KEY);
  } catch (err) {
    onFailure(`Could not verify saved-state cleanup (${err.message}).`);
    return false;
  }
  if (typeof raw !== 'string' || raw === '') {
    onFailure('The saved-state cleanup write could not be verified.');
    return false;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    onFailure('The saved-state cleanup write could not be verified.');
    return false;
  }
  const issues = parsed?.issues;
  const clean = issues && typeof issues === 'object'
    && !Object.values(issues).some((issue) => (
      issue && typeof issue === 'object'
      && Object.prototype.hasOwnProperty.call(issue, 'description')
    ));
  if (!clean) onFailure('The saved-state cleanup write could not be verified.');
  return Boolean(clean);
}

export function sanitizeStoredIssueDescriptions(
  readerStore,
  sourceRaw,
  {
    adoptCurrent = false,
    onAdopt = () => {},
    onFailure = () => {},
    retryConflict = true,
  } = {},
) {
  let currentRaw;
  if (typeof readerStore.storage?.getItem !== 'function') {
    currentRaw = sourceRaw;
  } else {
    try {
      currentRaw = readerStore.storage.getItem(STATE_KEY);
    } catch (err) {
      onFailure(`Could not read saved data for cleanup (${err.message}).`);
      return { needed: rawCarriesIssueDescriptions(sourceRaw), cleared: false };
    }
  }
  const needed = rawCarriesIssueDescriptions(currentRaw);
  if (!needed) {
    if (adoptCurrent && !readerStore.blocked) {
      // Replacing an identical list also drops the membership references that protect Undo.
      onAdopt(currentRaw, currentRaw === readerStore.loadedRaw || readerStore.adoptForeignWrite(currentRaw));
    }
    return { needed: false, cleared: true };
  }

  const sanitizer = new Store({ storage: readerStore.storage });
  try {
    sanitizer.state = migrate(JSON.parse(currentRaw));
  } catch (err) {
    onFailure(iosApp
      ? `Saved issue summaries written by an older app version could not be read safely (${err.message}).`
      : `Saved issue summaries written by an older tab could not be read safely (${err.message}).`);
    return { needed: true, cleared: false };
  }
  const cleared = sanitizer.persist(sanitizer.state, currentRaw);
  if (!cleared) {
    if (sanitizer.conflicted && retryConflict) {
      return sanitizeStoredIssueDescriptions(readerStore, sourceRaw, {
        adoptCurrent,
        onAdopt,
        onFailure,
        retryConflict: false,
      });
    }
    if (sanitizer.conflicted) {
      onFailure('Saved data kept changing while old issue summaries were being removed. The app will try again.');
      return { needed: true, cleared: false };
    }
    onFailure(sanitizer.lastError);
    return { needed: true, cleared: false };
  }
  const result = {
    needed: true,
    cleared: verifySavedStateSanitation(readerStore.storage, onFailure),
  };
  let durableRaw = null;
  if (result.cleared) {
    try {
      durableRaw = readerStore.storage.getItem(STATE_KEY);
    } catch (err) {
      onFailure(`Could not read the cleaned saved data (${err.message}).`);
      result.cleared = false;
    }
  }
  if (result.cleared) {
    if (adoptCurrent && !readerStore.blocked) onAdopt(durableRaw, readerStore.adoptForeignWrite(durableRaw));
  }
  return result;
}

function reportBlockedLegacyCleanup({ activeCleared }) {
  notify(
    '#cache-report',
    activeCleared
      ? iosApp
        ? 'Saved comic details cleared. To finish, close other copies of the app running an older version.'
        : 'Saved comic details cleared. To finish, close other tabs running an older version.'
      : iosApp
        ? "Couldn't clear saved comic details. Close the older copy of the app and try again."
        : "Couldn't clear saved comic details. Close the older tab and try again.",
    'warn',
  );
}

async function runCachePurge() {
  // Its first write can come before the tab lock answers, so it waits for the startup check, and a
  // paused start leaves the cleanup to the next one. Only the saved-state rewrite is held back when
  // the journal could not be read: the cache and its marker are not restore keys. Holding all of it
  // back left a browser that denies IndexedDB, which is also what makes its journal unreadable,
  // silently skipping the cache cleanup and its failure report (cache-generations, 2026-12-08).
  await completeRestore.checkedAtStart();
  if (!completeRestore.writable() || store.detailsUnavailable) return;
  const mayRewrite = completeRestore.mayRewriteAtStart();
  const marker = cachePurgeMark(localStorage);
  if (mayRewrite) {
    sanitizeStoredIssueDescriptions(store, localStorage.getItem(STATE_KEY), {
      adoptCurrent: true,
      onFailure: (error) => notify('#save-report', error, 'error'),
    });
  }
  const result = await maintainCacheGeneration(cache, marker, CACHE_PURGE_VERSION, {
    onLegacyBlocked: reportBlockedLegacyCleanup,
  });
  // The same argument as the cache, one storage layer over. normalizeIssue drops a saved synopsis
  // when the state is read, but load() does not write back, so the prose stays in mrt.state.v2 until
  // some unrelated edit happens to rewrite it. For a reader who marks something read that is the
  // next click; for one who opens the app, looks at it and closes it, it is never. One forced write
  // closes the gap, and a blocked store refuses it, which is what should happen while it is holding
  // a salvage copy of data it could not read.
  const stateCleanup = mayRewrite
    ? sanitizeStoredIssueDescriptions(store, localStorage.getItem(STATE_KEY), {
      adoptCurrent: true,
      onFailure: (error) => notify('#save-report', error, 'error'),
    })
    : { cleared: true };
  const complete = { ...result, savedStateCleared: stateCleanup.cleared };
  const cleanupFailure = cacheCleanupFailureMessage(complete);
  if (cleanupFailure) {
    notify('#cache-report', `${cleanupFailure} The app will try again next time.`, 'warn');
    return;
  }
  // A held-back rewrite still owing cleanup keeps the marker unwritten, so a later start finishes it.
  if (!mayRewrite && rawCarriesIssueDescriptions(localStorage.getItem(STATE_KEY))) return;
  await writeCachePurgeMark(localStorage, Math.max(marker, CACHE_PURGE_VERSION));
  if (result.legacy.blocked) {
    notify('#cache-report', 'Details saved by an older version were removed.', 'ok');
  }
  refreshCacheUsage();
}

function activeListId() {
  return store.state.active;
}

function continuingListId() {
  const ids = listHistory.activeIds(store.state);
  return ids.includes(activeListId()) ? activeListId() : ids[0] ?? null;
}

function selectSavedList(id, report = '#save-report') {
  if (!Object.hasOwn(store.state.lists, id ?? '')) {
    notify(report, 'That Reading List is no longer saved.', 'error');
    return false;
  }
  if (activeListId() === id) return true;
  const wasApplying = applyingRoute;
  applyingRoute = true;
  try { store.update((state) => setActive(state, id)); }
  finally { applyingRoute = wasApplying; }
  return store.lastUpdateOk;
}

function openSavedList(id) {
  navigationPosition.cancel();
  navigationPosition.capture();
  if (!selectSavedList(id)) return false;
  showView('read', { push: true, capturePosition: false });
  return true;
}

function ymd(v) {
  return v ? String(v).slice(0, 10) : '';
}

function seriesOnly(name) {
  return String(name || '').replace(/\s*\(.*\)\s*$/, '');
}

function shortTitle(t) {
  return String(t || '').replace(/\s*\(\d{4}(\s*-\s*\d{4})?\)/, '');
}

// ------------------------------------------------------------------ cover art

// A deterministic hue per series so the typographic fallback still distinguishes runs
// at a glance when cover art is switched off.
function hueOf(s) {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

function fallbackHue(issue, fallbackName = '') {
  return hueOf(fallbackName || issue?.seriesName || issue?.title || '');
}

// Wires an <img>/fallback pair. The fallback is shown when there is no cover URL at all, when the
// image fails to load, or when the reader has cover art switched off.
function paintCover(img, fb, issue, variant, fallbackName = issue?.seriesName || issue?.title || '') {
  paintCoverUrl(img, fb, coverUrl(issue, variant), fallbackHue(issue, fallbackName), fallbackName);
}

// The owner approved Comic Vine covers on 2026-12-29 only where a link back to Comic Vine can sit
// beside the picture (#1862), so only the screens given this painter can show one: a comic's
// details, the Reading page's next comic, and a list's preview, not Coming up. The comic's own cover
// still wins, the link shows only while the borrowed cover is requested, and it goes with the cover
// if that fails to load, so a reader never sees a credit for a picture that is not there.
function paintCreditedCover(img, fb, credit, issue, variant, fallbackName = issue?.seriesName || issue?.title || '') {
  const own = coverUrl(issue, variant);
  const borrowed = comicVineCover(issue, own);
  const url = own ?? borrowed?.imageUrl(variant) ?? null;
  const credited = Boolean(borrowed && settings.covers);
  paintCoverCredit(credit, credited ? borrowed.pageUrl : null, issue);
  paintCoverUrl(img, fb, url, fallbackHue(issue, fallbackName), fallbackName,
    credited && credit ? () => hideCoverImage(credit, true) : null);
  return url;
}

function paintCoverCredit(link, href, issue) {
  if (!link) return;
  hideCoverImage(link, false);
  link.hidden = !href;
  link.textContent = COMIC_VINE_CREDIT;
  if (href) {
    link.href = href;
    link.setAttribute('aria-label', labelledName(COMIC_VINE_CREDIT, issue?.title));
  } else {
    link.removeAttribute('href');
    link.removeAttribute('aria-label');
  }
}

// Only the Reading page's next comic and a comic's details draw this backdrop, and both carry the
// Comic Vine link, so a borrowed cover may fill it. It is the same address as the cover beside it,
// so the browser asks for it once.
function paintHeroBackground(target, issue) {
  const own = settings.covers ? coverUrl(issue, 'detail') : null;
  const url = settings.covers ? own ?? comicVineCover(issue, own)?.imageUrl('detail') ?? null : null;
  target.style.backgroundImage = url ? `url("${url}")` : 'none';
}

// The hue is passed in rather than derived, because a catalog card's cover belongs to a
// reading order, not to a single issue.
function paintCoverUrl(img, fb, url, hue, fallbackName = '', onFail = null) {
  // Set the hue as a custom property rather than writing a style attribute. Assigning a
  // style attribute is what `style-src-attr` blocks under the server's Content-Security-
  // Policy, and it fired on every cover paint; setting a property through the CSSOM is
  // not a policy violation, so the gradient in styles.css does the drawing.
  fb.style.setProperty('--h', String(hue));
  setFallbackInitials(fb, fallbackName);
  // The setting is read here rather than at the five call sites because this line, `img.src = url`,
  // is what makes the request, and hiding what it fetched is not the same as not fetching it. The
  // rules that hide a cover under `body.nocovers` are `display: none`, which suppresses nothing.
  // Measured in Edge at 1280x900 with House of M imported, counting requests to `i.annihil.us`
  // from the first paint of a reload: 10 with the setting on, 9 with it off before this gate, 0
  // with it off after. The one the old code already saved is the hero backdrop, which is a CSS
  // background whose computed `none` is never fetched, and that is what makes the omission on the
  // `<img>` beside it read as an oversight rather than a decision. Reading `settings` rather than
  // the body class also makes the gate independent of whether the class has been applied yet.
  if (!url || !settings.covers) {
    img.removeAttribute('src');
    hideCoverImage(img, true);
    fb.classList.add('show');
    return;
  }
  hideCoverImage(img, false);
  fb.classList.remove('show');
  img.onerror = () => { hideCoverImage(img, true); fb.classList.add('show'); onFail?.(); };
  img.src = url;
}

// Hidden through the style object rather than the `hidden` attribute. Several page-wide `:has()`
// rules test `[hidden]`, so every attribute change made the browser match them across the whole
// page again, and covers that fail to load (offline, or a dead address) fail in their hundreds, one
// error at a time. In Edge at 390x844 with the processor slowed four times and covers unreachable,
// a trace of opening the 2,144-comic Spider-Man list showed one such whole-page pass per failed
// cover; with this and the two style changes for the same list (#1522), it took 5.7s, not 8.7 to 10.7s.
function hideCoverImage(img, hide) {
  if (hide) img.style.setProperty('display', 'none');
  else img.style.removeProperty('display');
}

function applyCoversSetting() {
  document.body.classList.toggle('nocovers', !settings.covers);
  const opt = $('#opt-covers');
  if (opt) opt.checked = settings.covers;
}

function setCovers(on) {
  settings.covers = Boolean(on);
  saveSettings();
  applyCoversSetting();
  // renderReading has no hidden-view check and repaints regardless, which covers the reading rows;
  // renderHome repaints the landing mosaics. renderLibrary is added because a library row now holds
  // a cover too, and paintCoverUrl set no src while covers were off, so those rows need repainting.
  readingView.render();
  homeView.render();
  libraryView.render();
  creatorsView.refreshCovers();
  void completionView.refreshRecommendations({ force: true });
  ratedView.renderShelf();
  if (view === 'library-rated') ratedView.renderBrowser();
  announce(settings.covers ? 'Cover art on.' : 'Cover art off. Covers are shown as text tiles.');
}

// ------------------------------------------------------------------ theme

function applyThemeSetting() {
  const attr = themeAttribute(settings.theme);
  if (attr) document.documentElement.setAttribute('data-theme', attr);
  else document.documentElement.removeAttribute('data-theme');
  // The head's meta tags tell the browser what to paint outside the stylesheet's reach: the colour
  // scheme of scrollbars and form controls before any CSS applies, which left saying "dark" would
  // contradict a light page's first frame, and the theme colour of an installed app's title bar.
  applyThemeMeta(settings.theme);
  const opt = $('#opt-theme');
  if (opt) opt.value = settings.theme;
}

function setTheme(next) {
  settings.theme = normaliseTheme(next);
  saveSettings();
  applyThemeSetting();
  announce(
    settings.theme === 'system'
      ? 'Theme follows your system setting.'
      : `Theme set to ${settings.theme}.`,
  );
}

// No matchMedia listener. One was written here, and deleting it changed nothing a browser could
// show: with the stylesheet carrying its own `prefers-color-scheme` block, a reader on 'system'
// already sees the page follow a live preference change with no JavaScript involved. The listener
// only ever called applyThemeSetting(), and for 'system' each of its effects is a no-op: the
// attribute is already absent, the meta tags already carry "dark light" and their own schemes'
// colours, and the control already reads 'system'. It was found by mutation, not by review:
// removing it left a browser check that was written to catch exactly that still reporting a pass.

function applyReadingShortcutSetting() {
  const enabled = settings.readingShortcut;
  $('#opt-reading-shortcut').checked = enabled;
  const done = $('#btn-hero-done');
  done.classList.toggle('has-tooltip', enabled);
  if (enabled) {
    done.setAttribute('data-tooltip', 'Keyboard shortcut: D');
    done.setAttribute('aria-keyshortcuts', 'd');
  } else {
    done.removeAttribute('data-tooltip');
    done.removeAttribute('aria-keyshortcuts');
  }
  $('#reading-shortcut-description').textContent = enabled
    ? 'Mark read and go next. Turn off in Backup & settings.'
    : 'Off. Turn on in Backup & settings to mark the current comic read and go next.';
}

function setReadingShortcut(on) {
  settings.readingShortcut = Boolean(on);
  const saved = saveSettings();
  applyReadingShortcutSetting();
  const status = `D reading shortcut ${settings.readingShortcut ? 'on' : 'off'}.`;
  if (!saved) {
    notify('#reading-shortcut-report', `${status} ${iosApp
      ? 'This applies to this app, but could not be saved. It may change after you close and reopen the app.'
      : 'This applies to this tab, but could not be saved. It may change after reload.'}`, 'error');
    return;
  }
  $('#reading-shortcut-report').replaceChildren();
  announce(status);
}

// ------------------------------------------------------------------ sidebar

// Collapsed means a 48px icon rail, not a hidden pane: nothing leaves the tab order and no
// destination becomes unreachable. See docs/ux/sidebar-flow.md.
let railed = false;
let isNarrow = false;
let narrowOpen = false;
// Where focus goes back to when the narrow More sheet closes: More, or the field Ctrl+\ was pressed in.
let moreOpener = null;
// Tracked so the 1000px responsive default fires only on crossings.
let wasCompact = null;

function loadRailed() {
  try {
    const raw = localStorage.getItem(SIDEBAR_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch { /* private mode; fall through to the responsive default */ }
  return null;
}

function renderSidebar() {
  const shell = $('#shell');
  const toggle = $('#btn-rail-toggle');
  const panel = $('#sidebar-panel');
  const compactDesktop = !isNarrow && railed;
  shell.classList.toggle('railed', compactDesktop);
  panel.hidden = isNarrow && !narrowOpen;

  if (isNarrow) {
    toggle.setAttribute('aria-expanded', String(narrowOpen));
    toggle.setAttribute('aria-haspopup', 'dialog');
    toggle.setAttribute('aria-label', 'More');
    toggle.dataset.tip = 'More · Ctrl+\\';
  } else {
    const label = railed ? 'Expand sidebar' : 'Collapse sidebar';
    toggle.setAttribute('aria-expanded', String(!railed));
    toggle.removeAttribute('aria-haspopup');
    toggle.setAttribute('aria-label', label);
    toggle.dataset.tip = `${label} · Ctrl+\\`;
  }
  tooltips?.refresh();
  renderBreadcrumbs();
  revealMobileNavigation();
}

// UX-09 (#836): on a narrow screen More opens the rail's panel as a modal bottom sheet on the bar,
// beside the control that opened it. It used to show the panel at the top of the page and scroll there,
// so More at the bottom right of a phone took the reader to the top. The panel moves into the sheet, as
// Reading List options moves its commands, so its links and status keep one source.
function setNarrowOpen(next, { announceIt = false, rescueFocus = true } = {}) {
  if (!isNarrow) return;
  const sheet = $('#more-sheet');
  // Modal questions never stack, so More waits until an open one is answered.
  if (next && !narrowOpen && document.querySelector('dialog[open]')) return;
  const activeInsideSheet = sheet.contains(document.activeElement);
  if (next && !narrowOpen) moreOpener = document.activeElement;
  narrowOpen = Boolean(next);
  if (narrowOpen) sheet.append($('#sidebar-panel'));
  else settleMoreSheet();
  renderSidebar();
  if (narrowOpen && !sheet.open) {
    sheet.showModal();
    sheet.scrollTop = 0;
    $('#more-sheet-close').focus();
  }
  if (!next && rescueFocus && activeInsideSheet) returnMoreFocus();
  if (announceIt) announce(narrowOpen ? 'Navigation shown.' : 'Navigation hidden.');
}

// The rail's panel goes back where the rail shows it. Closing the sheet hands focus back to whatever
// held it when the sheet opened; each caller decides whether it stays there.
function settleMoreSheet() {
  const sheet = $('#more-sheet');
  if (sheet.open) sheet.close();
  const panel = $('#sidebar-panel');
  if (sheet.contains(panel)) $('.rail-header').after(panel);
}

// A tap need not focus More, and the control Ctrl+\ was pressed on may have gone, so focus lands on
// More when there is nothing better to return to.
function returnMoreFocus() {
  const opener = moreOpener;
  moreOpener = null;
  const usable = opener?.isConnected && opener !== document.body && !opener.closest('[hidden], [inert]')
    && opener.getClientRects().length > 0;
  (usable ? opener : $('#btn-rail-toggle')).focus();
}

function wireMoreSheet() {
  const sheet = $('#more-sheet');
  $('#more-sheet-close').addEventListener('click', () => setNarrowOpen(false));
  sheet.addEventListener('cancel', (event) => {
    event.preventDefault();
    setNarrowOpen(false);
  });
  // Chrome closes a dialog itself once a page has refused Escape too often, and the panel and More follow.
  // The event arrives a task later, so one left from a sheet since reopened must not close the new one.
  sheet.addEventListener('close', () => { if (narrowOpen && !sheet.open) setNarrowOpen(false); });
  sheet.addEventListener('click', (event) => {
    if (event.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right
      || event.clientY < box.top || event.clientY > box.bottom) setNarrowOpen(false);
  });
  // A WebView has no browser frame for Tab to pass through, so focus wraps inside the sheet.
  sheet.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const controls = [...sheet.querySelectorAll('a[href], button:not(:disabled)')]
      .filter((node) => node.getClientRects().length);
    if (event.shiftKey && document.activeElement === controls[0]) {
      event.preventDefault();
      controls.at(-1).focus();
    } else if (!event.shiftKey && document.activeElement === controls.at(-1)) {
      event.preventDefault();
      controls[0].focus();
    }
  });
}

function toggleSidebar() {
  if (isNarrow) {
    setNarrowOpen(!narrowOpen, { announceIt: true });
    return;
  }
  setRailed(!railed, { announceIt: true, persist: true });
}

// Only a deliberate toggle is a preference, so persisting is opt-in. The responsive rule and
// the first-run default also move the sidebar, and writing those to storage would let the act
// of resizing a window overwrite a choice the reader actually made.
function setRailed(next, { announceIt = false, persist = false } = {}) {
  railed = Boolean(next);
  renderSidebar();
  if (persist) {
    try { localStorage.setItem(SIDEBAR_KEY, String(railed)); } catch { /* non-fatal */ }
  }
  if (announceIt) announce(railed ? 'Sidebar collapsed.' : 'Sidebar expanded.');
}

function wireSidebar() {
  const saved = loadRailed();
  const narrowMedia = window.matchMedia('(max-width: 880px)');
  let mobileFocus = null;
  document.addEventListener('focusin', (e) => {
    mobileFocus = isNarrow && e.target instanceof Element && e.target.matches('.mobile-link')
      ? e.target : null;
  });
  document.addEventListener('focusout', (e) => {
    if (e.target !== mobileFocus) return;
    // CSS can blur the disappearing link to BODY before the resize handler runs.
    if (e.relatedTarget || narrowMedia.matches || mobileFocus.getClientRects().length) mobileFocus = null;
  });
  wasCompact = window.innerWidth < RAIL_BREAKPOINT;
  isNarrow = narrowMedia.matches;
  narrowOpen = false;
  // A saved choice is a deliberate one and outranks the responsive default, so a reader who
  // expanded the sidebar on a narrow window does not find it collapsed again on every visit.
  // The default itself is not written back: until the reader touches the toggle there is no
  // preference to record, and recording one would freeze the first window size they happened
  // to open the app at.
  setRailed(saved !== null ? saved : wasCompact);
  const shell = $('#shell');
  shell.getBoundingClientRect();
  requestAnimationFrame(() => shell.classList.add('sidebar-ready'));

  $('#btn-rail-toggle').addEventListener('click', toggleSidebar);

  document.addEventListener('keydown', (e) => {
    // Ctrl+\ and nothing else: the sidebar is chrome, so its shortcut must not fight a
    // text field the way the single-letter reading shortcuts would.
    if (e.key !== '\\' || !e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    toggleSidebar();
  });

  wireMoreSheet();

  window.addEventListener('resize', () => {
    const compact = window.innerWidth < RAIL_BREAKPOINT;
    if (compact !== wasCompact) {
      wasCompact = compact;
      railed = compact || (loadRailed() ?? false);
    }
    const nextNarrow = narrowMedia.matches;
    let returningFocus = null;
    let sheetFocus = null;
    if (nextNarrow !== isNarrow) {
      const panel = $('#sidebar-panel');
      const activeInside = panel?.contains(document.activeElement);
      // Widening puts the sheet's panel back in the rail, where the control the reader was on stays.
      sheetFocus = !nextNarrow && $('#more-sheet').contains(document.activeElement) ? document.activeElement : null;
      if (!nextNarrow && mobileFocus && !mobileFocus.getClientRects().length
        && (document.activeElement === mobileFocus || document.activeElement === document.body)) {
        returningFocus = mobileFocus;
      }
      isNarrow = nextNarrow;
      if (nextNarrow) {
        narrowOpen = false;
        if (activeInside) $('#btn-rail-toggle').focus();
      } else {
        narrowOpen = false;
        settleMoreSheet();
      }
      tooltips?.refresh();
    }
    renderSidebar();
    if (sheetFocus?.isConnected && sheetFocus.getClientRects().length) sheetFocus.focus();
    if (returningFocus && (document.activeElement === returningFocus || document.activeElement === document.body)) {
      const destination = [...$('#sidebar-panel').querySelectorAll('.ri[data-view]')].find((link) => (
        link.dataset.view === returningFocus.dataset.view
        && link.getAttribute('href') === returningFocus.getAttribute('href')
        && link.getClientRects().length
      ));
      destination?.focus();
    }
    if (!isNarrow) mobileFocus = null;
  });

  wireMobileNavigation();
  wireAppTooltips();
}

let revealMobileNavigation = () => {};
function wireMobileNavigation() {
  const header = document.querySelector('.rail-header');
  const panel = $('#sidebar-panel');
  let previousY = window.scrollY;
  let distance = 0;
  let frame = null;
  // A native select opens a picker rather than the on-screen keyboard, so it must leave the bar in
  // place. Measured on the phone Search layout, a focused scope select hid the bar until a scroll.
  const editable = () => document.activeElement?.matches('input, textarea, [contenteditable="true"]');
  const obscuredViewport = () => Boolean(window.visualViewport
    && window.visualViewport.height < window.innerHeight * 0.75);
  const paint = (hide = false) => {
    const focused = header.contains(document.activeElement) || panel.contains(document.activeElement);
    header.classList.toggle('mobile-nav-hidden', isNarrow && !narrowOpen && !focused
      && (hide || editable() || obscuredViewport()));
    document.documentElement.style.setProperty('--mobile-nav-height', `${header.getBoundingClientRect().height}px`);
  };
  revealMobileNavigation = () => {
    previousY = window.scrollY;
    distance = 0;
    paint();
  };
  // #831: two rows of two when one row cannot hold every label whole, as at 200% text on a 320 or
  // 360px phone. Labels are measured in bold and against the one-row cell, so neither the current page
  // nor the choice itself changes the answer, and the bar cannot flip back and forth.
  const fitLabels = () => {
    const items = [...header.children].filter((item) => item.getClientRects().length);
    header.classList.add('bar-measuring');
    const widest = Math.max(0, ...items.map((item) => {
      const label = item.querySelector(':scope > span');
      if (!label?.getClientRects().length) return 0;
      const style = getComputedStyle(item);
      return label.getBoundingClientRect().width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
        + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
    }));
    header.classList.remove('bar-measuring');
    const style = getComputedStyle(header);
    const gap = parseFloat(style.columnGap) || 0;
    const cell = (header.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      - gap * (items.length - 1)) / items.length;
    header.classList.toggle('bar-two-rows', isNarrow && widest > cell + 0.5);
  };
  let fitFrame = null;
  const onScroll = () => {
    frame = null;
    const y = Math.max(0, window.scrollY);
    const delta = y - previousY;
    previousY = y;
    if (Math.sign(delta) !== Math.sign(distance)) distance = 0;
    distance += delta;
    if (y <= 32 || distance <= -16) paint();
    else if (distance >= 16) paint(true);
  };
  window.addEventListener('scroll', () => {
    if (frame === null) frame = requestAnimationFrame(onScroll);
  }, { passive: true });
  document.addEventListener('focusin', () => {
    if (header.contains(document.activeElement) || panel.contains(document.activeElement) || editable()) paint();
  });
  document.addEventListener('focusout', () => queueMicrotask(() => paint(
    header.classList.contains('mobile-nav-hidden'),
  )));
  const viewportGeometry = () => {
    const viewport = window.visualViewport;
    return viewport && {
      size: [viewport.width, viewport.height, viewport.scale].join(','),
      offset: [viewport.offsetLeft, viewport.offsetTop].join(','),
      zoomed: viewport.scale > 1,
      scrollY: window.scrollY,
    };
  };
  let previousViewport = viewportGeometry();
  // On the SE, a passive Home tap scrolled nothing yet revealed the bar 705 ms later.
  // Ignore that settling, not real scrolling: the previous viewport event owns this baseline,
  // because WebKit may deliver window scroll first. Its handler would already hold the new Y.
  // Keyboard, zoom and zoomed pan must still reveal navigation.
  const onViewportChange = () => {
    const geometry = viewportGeometry();
    const previous = previousViewport;
    previousViewport = geometry;
    if (shouldRevealMobileNavigation(previous, geometry)) {
      revealMobileNavigation();
    }
  };
  window.visualViewport?.addEventListener('resize', onViewportChange);
  window.visualViewport?.addEventListener('scroll', onViewportChange);

  // The fit waits a frame, as changing the bar inside its own observer is a loop. Labels are watched too: in two rows they can shrink while the bar keeps its size.
  const observer = new ResizeObserver(() => {
    if (fitFrame === null) fitFrame = requestAnimationFrame(() => { fitFrame = null; fitLabels(); });
    paint(header.classList.contains('mobile-nav-hidden'));
  }); [header, ...header.querySelectorAll(':scope > * > span')].forEach((node) => observer.observe(node));
  fitLabels();
  revealMobileNavigation();
}

let tooltips;
// A key hint only helps a reader with a keyboard to hand. A touch-only device has no fine pointer
// but a coarse one, and a tap or pen stroke on a touch laptop says the reader is not at the keys
// just now, so neither is shown one (E3). A desktop with no pointer at all is a keyboard user's and
// keeps them, and a key press after a tap brings them back. The shortcut stays on the control as
// aria-keyshortcuts either way.
let lastPointerType = null;
const keyHintsWanted = () => !(window.matchMedia('(any-pointer: coarse)').matches
  && !window.matchMedia('(any-pointer: fine)').matches)
  && lastPointerType !== 'touch' && lastPointerType !== 'pen';
function wireAppTooltips() {
  // A touch fires pointerover before pointerdown, so a hint can open under a finger before the tap
  // is known to be one; refreshing here withdraws it at once. Both listen on the document, before the
  // tooltips' own capture listeners so they run first, because the iOS passive audit approves
  // document listeners only and rejects any on the window.
  document.addEventListener('pointerdown', (event) => {
    lastPointerType = event.pointerType;
    tooltips?.refresh();
  }, { capture: true, passive: true });
  document.addEventListener('keydown', () => { lastPointerType = null; }, { capture: true, passive: true });
  tooltips = wireTooltips({
    resolve(node) {
      const action = node.closest('.has-tooltip[data-tooltip]');
      if (action) {
        if (action.dataset.tooltip.startsWith('Keyboard shortcut:') && !keyHintsWanted()) return null;
        return { trigger: action, tip: $('#action-tip'), text: action.dataset.tooltip };
      }
      const trigger = node.closest('.ri, .brand, .pill, .rail-toggle');
      if (!trigger?.closest('#sidebar') || isNarrow || (!railed && !trigger.matches('.rail-toggle'))) return null;
      const text = (trigger.dataset.tip || trigger.querySelector('.lbl')?.textContent || trigger.textContent || '').trim();
      return text ? { trigger, tip: $('#rail-tip'), text, preferRight: true } : null;
    },
  });
}

// ------------------------------------------------------------------ navigation

// Extracted so a control created after boot can navigate the same way a rail button does.
// wireNav only ever runs once, over the markup present at load, so an empty-state button built
// during a render would carry data-view and do nothing at all.
function navigateTo(view, at = null) {
  // A click on the rail is the archetypal navigation, so this is the one that has to leave a
  // history entry for Back to come back to.
  if (view === 'universes') universeView.setIndex();
  showView(view, { push: true, at });
}

function navigateToUniverse(id, opener = null) {
  const href = formatRoute({ view: 'universe', universeId: id });
  if (!href) return;
  if (view === 'universe' && location.hash === href) {
    if ($('#preview').open) $('#preview').close();
    return;
  }
  const previewId = $('#preview').open && opener && $('#preview').contains(opener)
    ? previewView.currentList()?.id ?? null : null;
  navigationPosition.cancel();
  navigationPosition.capture();
  const current = history.state && typeof history.state === 'object' ? { ...history.state } : {};
  delete current.issueFocusOpener;
  delete current.pathStopOpener;
  delete current.seriesOpener;
  const key = opener?.dataset?.key ?? null;
  history.replaceState({ ...current, universeOpener: { view, id, previewId, key } }, '', location.href);
  universeView.setDetail(id);
  keptOpener = 'universeOpener';
  try {
    showView('universe', { push: true, capturePosition: false });
  } finally {
    keptOpener = null;
  }
}

async function restoreUniverseOpener(destination) {
  const opener = history.state?.universeOpener;
  if (!opener || opener.view !== destination) return;
  const hash = location.hash;
  const heldFocus = document.activeElement;
  const current = () => view === destination && location.hash === hash
    && history.state?.universeOpener?.id === opener.id;
  if (opener.previewId) {
    if (routedPreviewId === opener.previewId) {
      await routedPreviewReady;
      if (document.activeElement !== routedPreviewInitialFocus) return;
    } else {
      let catalog;
      try {
        catalog = await loadCatalog();
      } catch (error) {
        if (current()) {
          notify('#app-report', `The Preview could not be reopened: ${error.message}. Your saved lists are unchanged.`, 'error');
          focusViewHeading(destination);
        }
        return;
      }
      if (!current() || document.activeElement !== heldFocus) return;
      const list = catalog.lists.find((entry) => entry.id === opener.previewId);
      if (!list) {
        notify('#app-report', 'That Preview is no longer in the catalog. Your saved lists are unchanged.', 'warn');
        focusViewHeading(destination);
        return;
      }
      const ready = previewView.open(list);
      const previewFocus = document.activeElement;
      await ready;
      if (document.activeElement !== previewFocus) return;
    }
    if (!current() || !$('#preview').open) return;
  } else if (destination === 'read') {
    await readingView.aboutReady();
  } else if (destination === 'issue') {
    await issueDetailReady;
  } else if (destination === 'universe') {
    await universeView.seriesReady();
  } else if (destination === 'add-series' && routedSeriesRoute) {
    await routedSeriesReady;
  }
  if (!current() || (!opener.previewId && document.activeElement !== heldFocus)) return;
  const section = opener.previewId ? $('#preview') : $(`#view-${destination}`);
  const link = [...(section?.querySelectorAll('[data-universe-id]') ?? [])]
    .find((candidate) => candidate.dataset.universeId === opener.id
      && (!opener.key || candidate.dataset.key === opener.key));
  const about = link?.closest('#preview-about, #order-desc');
  if (about && !about.hidden) about.open = true;
  if (link?.isConnected && link.checkVisibility()) link.focus({ preventScroll: true });
  else focusViewHeading(destination);
}

function navigateToSeries(seriesId) {
  const route = { view: 'add-series', seriesId };
  if (!formatRoute(route)) return;
  navigationPosition.cancel();
  navigationPosition.capture();
  const current = history.state && typeof history.state === 'object' ? { ...history.state } : {};
  delete current.issueFocusOpener;
  delete current.pathStopOpener;
  delete current.universeOpener;
  history.replaceState({ ...current, seriesOpener: { view, seriesId } }, '', location.href);
  keptOpener = 'seriesOpener';
  try {
    openRoutedSeries(route, { focus: true, push: true, fresh: true });
  } finally {
    keptOpener = null;
  }
}

async function restoreSeriesOpener(destination) {
  const opener = history.state?.seriesOpener;
  if (!opener || opener.view !== destination) return;
  const hash = location.hash;
  const heldFocus = document.activeElement;
  if (destination === 'universe') await universeView.seriesReady();
  if (view !== destination || location.hash !== hash
    || history.state?.seriesOpener?.seriesId !== opener.seriesId || document.activeElement !== heldFocus) return;
  const section = $(`#view-${destination}`);
  const link = [...(section?.querySelectorAll('[data-series-id]') ?? [])]
    .find((candidate) => Number(candidate.dataset.seriesId) === opener.seriesId);
  if (link?.isConnected && link.checkVisibility()) link.focus({ preventScroll: true });
  else focusViewHeading(destination);
}

function navigateToGuidePreview(previewId, { previewPosition, preparedOrder, sectionalOpener, fromComic = false } = {}) {
  const route = { view: 'new-to-comics', previewId, previewPosition };
  const href = formatRoute(route);
  if (!href) return;
  navigationPosition.cancel();
  navigationPosition.capture();
  if (location.hash !== href) {
    const current = history.state && typeof history.state === 'object' ? { ...history.state } : {};
    delete current.issueFocusOpener;
    delete current.universeOpener;
    delete current.seriesOpener;
    delete current.sectionalGuideOpener;
    delete current.guidePreviewOpener;
    delete current.issueGuideOpener;
    const opener = fromComic
      ? { issueGuideOpener: { id: previewId, to: href } }
      : sectionalOpener
        ? { sectionalGuideOpener: { key: sectionalOpener.dataset.key, view, to: href } }
        : { guidePreviewOpener: previewId };
    history.replaceState({ ...current, ...opener }, '', location.href);
    navigationPosition.push(href);
    history.replaceState({ ...history.state, guidePreviewParent: previewId }, '', location.href);
  }
  acknowledgedHash = location.hash;
  applyRoute(route, { focus: true, preparedOrder });
}

async function openSectionalDestination(id, position, anchor) {
  const hash = location.hash;
  const token = routedPreviewToken;
  const dialog = anchor.closest('dialog');
  const current = () => anchor.isConnected && anchor.checkVisibility()
    && (!dialog || dialog.open) && location.hash === hash && routedPreviewToken === token;
  const catalog = await loadCatalog();
  const list = catalog.lists.find((entry) => entry.id === id);
  if (!list || !current()) return false;
  const order = await loadBundledOrder(list.file);
  if (!current() || order.id !== id || !Array.isArray(order.items) || !order.items.length) return false;
  const sectional = sectionalReadingRows(list.sectionalPart, order.items);
  if ((list.sectionalPart && !sectional)
    || (position !== undefined
      && (!(sectional || eventReadingLayout(id, order.items)) || position > order.items.length))) return false;
  navigateToGuidePreview(id, { previewPosition: position, preparedOrder: order, sectionalOpener: anchor });
  return true;
}

function issueFocusHref(issueId, context = null) {
  return formatRoute({ view: 'issue', issueId, context });
}

function openIssueFocus(issueId, context, opener) {
  const route = { view: 'issue', issueId: Number(issueId), context };
  const href = formatRoute(route);
  if (!href) return;
  navigationPosition.cancel();
  navigationPosition.capture();
  const current = history.state && typeof history.state === 'object' ? { ...history.state } : {};
  delete current.universeOpener;
  delete current.seriesOpener;
  history.replaceState({ ...current, issueFocusOpener: opener }, '', location.href);
  issueRoute = route;
  navigationPosition.push(href);
  acknowledgedHash = location.hash;
  if ($('#preview').open) $('#preview').close();
  showView('issue', { focus: true });
}

function issueFocusAnchor(issue, {
  context = null, surface, control = null, className = null, tabIndex = null, ariaLabel = null, children,
} = {}) {
  return el('a', {
    class: className,
    href: issueFocusHref(issue.issueId, context),
    tabindex: tabIndex, 'aria-label': ariaLabel,
    dataset: {
      focusSource: surface,
      focusControl: control ?? '',
      issueId: issue.issueId,
      contextId: context?.id ?? '',
    },
    onclick: (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openIssueFocus(issue.issueId, context, {
        view,
        surface,
        control,
        issueId: issue.issueId,
        contextId: context?.id ?? null,
      });
    },
  }, children);
}

// The action an empty state offers. A screen with nothing on it is the one place a reader has no
// context to work from, so it hands over the next step rather than naming a control elsewhere.
// `at` names a place within the view, as Home's reading-list categories are (#831).
function emptyAction({ label, view, at = null }) {
  return el('a', {
    class: 'btn btn-g',
    href: formatRoute({ view, at }),
    onclick: (event) => {
      if (!isPlainNavigation(event)) return;
      event.preventDefault();
      navigateTo(view, at);
    },
  }, label);
}

function wireNav() {
  for (const btn of document.querySelectorAll('[data-view]')) {
    btn.addEventListener('click', (event) => {
      if (!isPlainNavigation(event)) return;
      event.preventDefault();
      // Every link to the ratings browser is labelled and addressed as the unfiltered list, so it
      // must not reopen whatever filters the reader last committed there.
      if (btn.dataset.view === 'library-rated') ratedView.setCommitted({});
      // Explore's Genres opens the page unfiltered, as Home's Genres card does.
      if (btn.dataset.view === 'genres' && (btn.hasAttribute('data-guide-starters') || btn.closest('#explore-nav'))) storyTypesView.set();
      navigateTo(btn.dataset.view, btn.dataset.at ?? null);
    });
  }

  $('#view-new-to-comics').addEventListener('click', (event) => {
    const link = event.target.closest('a[data-preview-id]');
    if (!link || !isPlainNavigation(event)) return;
    event.preventDefault();
    navigateToGuidePreview(link.dataset.previewId);
  });

  $('#btn-new-list').addEventListener('click', newEmptyList);
}

async function newEmptyList() {
  const name = await askText({
    title: 'New Reading List',
    label: 'List name',
    value: DEFAULT_LIST_NAME,
    confirmLabel: 'Create list',
  });
  if (!name) return;
  // The id has to come from the state the store returned, not from store.state afterwards.
  // A failed write rolls the creation back, and listOrder's last entry would then be an
  // unrelated pre-existing list that we would silently switch the user to while telling
  // them their new list was created.
  const created = store.update((s) => createList(s, { name }));
  if (!store.lastUpdateOk) return;
  const id = created.listOrder[created.listOrder.length - 1];
  store.update((s) => setActive(s, id));
  showView('read', { push: true });
  announceIfSaved(`Created list ${name}.`);
}

// Every section the rail can reach now lives in lib/route.js, so that one list backs both what
// showView can display and what a URL can address.

// The URL is written from the state, never the other way round, except at boot and on hash navigation.
// Nothing may be written before boot has had its chance to read the incoming hash: renderAll runs
// once before the route is restored, and an ungated sync there would overwrite the very address the
// reader arrived on.
let routeReady = false;
let applyingRoute = false;
let acknowledgedHash = null;
// The one return target a push is writing for its own entry, so syncHash keeps it.
let keptOpener = null;
let navigationPosition;
let routedPreviewId = null;
let routedPreviewPosition;
let routedPreviewToken = null;
let routedPreviewReady = null;
let routedPreviewInitialFocus = null;
let routedSeriesRoute = null;
let routedSeriesToken = null;
let routedSeriesReady = null;
let issueDetailReady = null;
const GUIDE_PREVIEW_NOTICE = 'guide-preview-load';

function clearRoutedSeries() {
  if (!routedSeriesRoute) return;
  routedSeriesRoute = null;
  routedSeriesToken = null;
  routedSeriesReady = null;
  addView.cancelRoutedSeries();
}

function openRoutedSeries(route, { focus, push = false, fresh = false }) {
  clearRoutedSeries();
  routedSeriesRoute = route;
  const token = {};
  routedSeriesToken = token;
  showView('add-series', { focus, push, capturePosition: false });
  const href = formatRoute(route);
  const opener = history.state?.issueFocusOpener;
  const restoringIssue = focus && opener?.view === 'add-series' && opener.surface === 'search';
  routedSeriesReady = addView.openSeriesById(route.seriesId, {
    focus: focus && !restoringIssue,
    fresh,
    isCurrent: () => routedSeriesToken === token && view === 'add-series' && location.hash === href,
  });
}

// `push` separates a deliberate navigation from a passive correction, and the distinction is what
// keeps Back usable. A reader who marks twenty issues read must not have to press Back twenty times
// to leave the view, so every passive sync replaces.
//
// Both branches write history rather than assigning location.hash, and that is the difference that
// lets a reading filter be pushed. Assigning the hash queues hashchange in a later task, which re-runs
// applyRoute and moves focus to the view heading. Every caller that pushes a view already reached
// showView with focus of its own, so that second pass was redundant for them; for a filter radio it
// would have thrown the keyboard out of the control the reader just pressed, which is the defect
// BL-054 and BL-058 fixed for the rows. pushState fires no hashchange, and Back over an entry it
// made still does, both measured in Edge before this was relied on.
//
// The compare against the current hash is not an optimisation. pushState given the address already
// showing would stack a duplicate entry, so Back would appear to do nothing once per navigation.

function syncHash({ push = false } = {}) {
  if (!routeReady || applyingRoute) return;
  // The address can lead the view until hashchange arrives. A redraw in that gap must not
  // overwrite the destination, especially the history entry Back has just returned to.
  if (!push && location.hash !== acknowledgedHash) return;
  // While a traversal is open the address lags the rows on purpose: the entry on top is the one the
  // reader arrived on and Back has to return to it. A passive sync fired by something else in that
  // window would otherwise replace it with the half-chosen address and destroy it. That is reachable
  // rather than theoretical: background hydration writes through store.update on its own timer, and
  // every store.update reaches renderAll, which syncs.
  const { shown, showFilter } = readingView.filterTraversalSnapshot({ push });
  const sort = view === 'spotlights' ? catalogView.sort() : null;
  const next = routedPreviewId && view === 'new-to-comics'
    ? formatRoute({ view, previewId: routedPreviewId, previewPosition: routedPreviewPosition })
    : view === 'issue' && issueRoute
      ? formatRoute(issueRoute)
      : view === 'add-series' && routedSeriesRoute
        ? formatRoute(routedSeriesRoute)
        : view === 'universes'
          ? formatRoute({ view, ...universeView.indexState() })
          : view === 'universe'
            ? formatRoute({ view, universeId: universeView.detailId() })
            : view === 'library-rated'
              ? formatRoute({ view, rated: ratedView.committed() })
              : formatRoute({
                view,
                listId: activeListId(),
                filter: showFilter ? shown : DEFAULT_FILTER,
                full: view === 'read' && $('#full').open && !(showFilter && shown !== DEFAULT_FILTER),
                sort, pathId: view === 'catalog' ? catalogView.followedPath() : null, at: homeAt,
                ...(view === 'genres' ? storyTypesView.selection() : {}),
              });
  if (!next || next === location.hash) return;

  // A hash that is not ours is someone else's anchor, and index.html ships one: the skip link
  // targets #main and pushes a history entry, so an ordinary keyboard user lands here. A passive
  // sync leaves it alone rather than yanking the page away from where they just jumped. A
  // deliberate navigation does overwrite it, because the anchor is no longer where they are.
  if (!push && location.hash && !parseRoute(location.hash)) return;

  if (push) {
    const current = history.state && typeof history.state === 'object' ? { ...history.state } : {};
    // A return target belongs to the one entry it was written for. Left behind, it would replay
    // on every later Back to that entry, reopening a Preview the reader had already closed.
    const stale = ['issueFocusOpener', 'universeOpener', 'seriesOpener', 'issueGuideOpener']
      .filter((key) => key !== keptOpener && Object.hasOwn(current, key));
    if (stale.length) {
      stale.forEach((key) => delete current[key]);
      history.replaceState(Object.keys(current).length ? current : null, '', location.href);
    }
    navigationPosition.push(next);
  }
  else navigationPosition.replace(next);
  rememberAbout();
  acknowledgedHash = location.hash;
}

// The reading entry records whether About was open, so Back and Forward can return it to the
// height at which the entry's scroll position was measured.
function rememberAbout() {
  if (view !== 'read') return;
  const open = readingView.aboutOpen();
  if (history.state?.aboutOpen === open) return;
  history.replaceState({ ...history.state, aboutOpen: open }, '', location.href);
}

// Adopting the list first means the redirect inside showView sees the list the URL asked for
// rather than whichever one happened to be active. A list id that no longer exists is left to
// setActive, which returns the state untouched, so the trailing sync inside showView corrects the
// address instead of leaving it claiming a list that is not on screen.
//
// `filterIfAbsent` is what an address saying nothing about the filter means, and it is not the same
// answer in the two places this is called from. Back and Forward hand over an address this app
// wrote, and this app omits the filter only when it is the default, so absent there really does
// mean All: without that, pressing Back over the moment a filter was chosen would leave the filter
// in force and rewrite the address to match, which is the one thing this task exists to fix. Boot
// is the opposite. An address with no filter can be a bookmark made before this shipped, and
// answering it with All would discard the setting BL-037 exists to keep across a reload, so boot
// passes whatever was restored from settings.
// `route.listId` is a string a reader can type, and the list map used to be an ordinary object, so a
// bare lookup answered `__proto__`, `constructor` or `toString` with something from Object.prototype
// and this guard would pass on a list that does not exist. Measured on the tree before this line
// changed: opening `#/read/__proto__` persisted `active: "__proto__"` and then threw a TypeError out
// of listProgress, and because the id survives in storage the same throw happened on the next boot,
// during module evaluation, which left the hashchange listener unregistered. `Object.hasOwn` asks
// the question the guard means. BL-068 has since given the map a null prototype, so this now holds
// twice over, and it stays because it states the question rather than relying on the map's type.
function applyRoute(route, { focus, filterIfAbsent, aboutTraversal = false, preparedOrder, keepList = false }) {
  const departedPreviewId = routedPreviewId;
  const departedPreviewHref = departedPreviewId
    ? formatRoute({ view: 'new-to-comics', previewId: departedPreviewId, previewPosition: routedPreviewPosition }) : null;
  const sectionalOpener = history.state?.sectionalGuideOpener;
  const restoreSectional = focus && sectionalOpener?.to === departedPreviewHref && sectionalOpener.view === route.view;
  applyingRoute = true;
  try {
    if (route.view !== 'add-series' || !route.seriesId) clearRoutedSeries();
    if (route.view === 'issue') {
      readingView.endFilterRun({ commit: false });
      issueRoute = route;
      showView('issue', { focus });
      if (focus) void restoreUniverseOpener('issue');
      const guideOpener = history.state?.issueGuideOpener;
      if (focus && guideOpener && guideOpener.to === departedPreviewHref) {
        void restoreIssueGuideOpener(guideOpener);
      }
      return;
    }
    issueView.cancel();
    issueRoute = null;
    if (route.previewId) {
      readingView.endFilterRun({ commit: false });
      showView('new-to-comics', { focus });
      routedPreviewId = route.previewId;
      routedPreviewPosition = route.previewPosition;
      routedPreviewToken = {};
      routedPreviewReady = loadGuidePreview(route.previewId, routedPreviewToken, {
        position: route.previewPosition, preparedOrder,
      });
      if (restoreSectional) void restoreSectionalOpener(sectionalOpener, routedPreviewReady, $('#preview'));
      if (focus) void restoreIssueFocusOpener('new-to-comics');
      if (focus) void restoreUniverseOpener('new-to-comics');
      return;
    }
    if (route.view === 'add-series' && route.seriesId) {
      readingView.endFilterRun({ commit: false });
      openRoutedSeries(route, { focus });
      if (focus) void restoreIssueFocusOpener('add-series');
      if (focus) void restoreUniverseOpener('add-series');
      return;
    }
    // Ahead of the list and reading filter writes, because this address carries neither and
    // applying it must leave both exactly as they were.
    if (route.view === 'library-rated') {
      readingView.endFilterRun({ commit: false });
      ratedView.setCommitted(route.rated);
      showView('library-rated', { focus });
      if (focus) ratedView.restoreOpener(history.state?.issueFocusOpener);
      return;
    }
    if (route.view === 'creators') {
      readingView.endFilterRun({ commit: false });
      showView('creators', { focus });
      return;
    }
    if (route.view === 'universes' || route.view === 'universe') {
      readingView.endFilterRun({ commit: false });
      if (route.view === 'universes') universeView.setIndex(route);
      else universeView.setDetail(route.universeId);
      showView(route.view, { focus });
      if (focus) void restoreUniverseOpener(route.view);
      if (focus) void restoreSeriesOpener(route.view);
      if (focus) void restoreIssueFocusOpener(route.view);
      return;
    }
    if (route.listId && route.listId !== activeListId() && Object.hasOwn(store.state.lists, route.listId)) {
      if (!keepList) store.update((s) => setActive(s, route.listId));
      if (keepList || !store.lastUpdateOk) {
        applyingRoute = false;
        showView(view, { focus });
        return;
      }
    }
    if (route.view === 'spotlights') catalogView.setSort(route.sort);
    if (route.view === 'genres') storyTypesView.set(route);
    if (route.view === 'catalog') {
      catalogView.setFollowedPath(route.pathId ?? null, {
        orFirst: route.orFirstPath === true,
        opener: focus ? history.state?.pathStopOpener ?? null : null,
      });
    }
    // Before showView, so the passive sync at the end of showView computes the address this route
    // already describes and returns early rather than writing one and being corrected a moment later.
    readingView.setFilterAddressed(route.filter !== null);
    const filterFallback = view === 'universes' || view === 'universe' || view === 'creators'
      ? readingView.currentFilter() : filterIfAbsent;
    readingView.setFilter(route.filter ?? filterFallback);
    // A traversal cannot span a navigation, and Back is a navigation. Discarded rather than committed,
    // because the address this route describes is the authoritative one and writing the traversal's
    // would fight it.
    //
    // Above showView, and that is the whole of it. Below the trailing sync, the run would still be open
    // when that sync ran, so it would format the address from filterRunBase and leave the address
    // claiming a filter the rows are not showing. Measured on a modelled stack: pending in force,
    // ArrowRight once, then Alt+Left leaves the address saying pending over rows showing all, and puts
    // the same address in two adjacent entries, which is the dead Back this whole design exists to
    // close.
    readingView.endFilterRun({ commit: false });
    if (route.view === 'read') {
      const openFromRoute = route.full === true || route.filter !== null;
      readingView.setFullOrderFromRoute(openFromRoute);
      if (openFromRoute && readingView.hasRowsPending()) readingView.renderRows();
    }
    showView(route.view, { focus, at: route.at ?? null, aboutTraversal, sectionalOpener: restoreSectional ? sectionalOpener : null });
  } finally {
    applyingRoute = false;
  }
  if (focus && route.view === 'new-to-comics' && departedPreviewId
    && history.state?.guidePreviewOpener === departedPreviewId) {
    focusGuidePreviewOpener(departedPreviewId);
  } else if (focus) {
    void restoreUniverseOpener(route.view);
    void restoreSeriesOpener(route.view);
    void restoreIssueFocusOpener(route.view);
  }
}

// Moving focus to the new view's heading is what makes the rail usable with a keyboard or a
// screen reader. Without it, focus stays on the rail button and the view change is silent, so
// the next Tab continues from the old position and nothing announces where you now are.
function showView(next, {
  focus = true, push = false, at = null, capturePosition = true, aboutTraversal = false, sectionalOpener = null,
} = {}) {
  if (push) {
    navigationPosition.cancel();
    if (capturePosition) navigationPosition.capture();
  }
  retireReaderHelp(); readingView.retireDoneResult();
  if (next !== 'add-series') clearRoutedSeries();
  if (routedPreviewId) {
    routedPreviewId = null;
    routedPreviewPosition = undefined;
    routedPreviewToken = null;
    routedPreviewReady = null;
    routedPreviewInitialFocus = null;
    $('#guide-preview-status').hidden = true;
    clearNotice(GUIDE_PREVIEW_NOTICE);
  }
  if ($('#preview').open) $('#preview').close();
  previewView.invalidate();
  tooltips?.dismiss();
  // There is nothing to read without an active list, so the reading view hands over to the
  // landing page rather than showing an empty frame with a heading over it. `Object.hasOwn` for
  // the same reason as in applyRoute, and past tense for the same reason: the map used to answer a
  // bare lookup with a prototype member, and BL-068 has since given it none to answer with.
  if (next === 'read' && !Object.hasOwn(store.state.lists, activeListId() ?? '')) next = 'home';
  const shouldAnimateArrival = focus && next !== view;
  const arriving = next !== view && !aboutTraversal;
  // Back and Forward count too: any return from another view opens the list unfiltered (#1333).
  if (next === 'read' && view !== 'read') readingView.resetLinksOnly();
  if (next !== view) {
    $(`#view-${view}`)?.classList.remove('view-entering');
    retireRoutineNotices(notices);
    const panes = new Set([...fixedNotices.values()].map((note) => note.sel));
    retireRoutineNotices(fixedNotices);
    for (const sel of panes) placeFixedNotice(sel);
  }
  if (next !== 'issue' && view === 'issue') {
    issueView.cancel();
    issueRoute = null;
  }
  setNarrowOpen(false, { rescueFocus: !focus });

  if (next !== 'home') {
    homeUpdatesView.close({ restoreFocus: false });
    homeUpdatesView.leaveHome();
  }
  homeAt = next === 'home' && at === HOME_CARDS ? at : null;
  view = next;
  addView.enter(next);
  listRevisions.render();
  readingOrderSwitch.render();
  if (next === 'add' || next === 'add-search') void searchListsView.update($('#search-q')?.value ?? '');
  for (const name of VIEWS) {
    const panel = $(`#view-${name}`);
    if (panel) {
      panel.hidden = name !== next;
      panel.classList.toggle('view-entering', name === next && shouldAnimateArrival);
    }
  }
  const parent = railParentView(next);
  // A section's own Explore link is the one current page, so assistive technology never hears Home
  // as a second one. On a phone the bar's Home keeps its selected look, unannounced, because the
  // sheet holding the Explore link is closed or modal.
  const section = exploreSectionFor(next, { sections: HOME_CATEGORIES, periods: PUBLISHING_CATEGORIES });
  const explore = section
    ? [...document.querySelectorAll('#explore-nav .ri')].find((link) => link.dataset.view === section && !link.parentElement.hidden) ?? null
    : null;
  for (const btn of document.querySelectorAll('.ri[data-view], .mobile-link[data-view]')) {
    if (btn === explore || (!explore && btn.dataset.view === parent)) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }
  const brand = $('.brand[data-view="home"]');
  if (parent === 'home' && !explore) brand.setAttribute('aria-current', 'page');
  else brand.removeAttribute('aria-current');
  brand.toggleAttribute('data-parent-current', parent === 'home' && Boolean(explore));
  renderRail();
  const shelf = CATALOG_SHELVES.find((s) => s.key === next);
  const shelfReady = shelf ? catalogView.render(shelf.key) : null;
  if (generatedCategoryByRoute.has(next)) renderPublishingCategory(next);
  if (next === 'home') homeView.render();
  if (next === 'new-to-comics') void startingPointView.render();
  if (next === 'creators') void creatorsView.render();
  if (next === 'universes') universeView.renderIndex();
  if (next === 'universe') void universeView.renderDetail();
  if (next === 'library') renderLibraryHub();
  if (next === 'library-rated') ratedView.renderBrowser();
  if (next === 'read') {
    readingView.renderHero();
    // Only a forward arrival from another screen opens About again. A filter choice or Review
    // deferred adds a history entry without leaving the list, and Back or Forward restores a scroll
    // position measured at whatever height About had then, so both keep the reader's choice.
    const remembered = history.state?.aboutOpen;
    if (aboutTraversal) {
      if (typeof remembered === 'boolean') readingView.restoreAbout(remembered);
    } else if (arriving) readingView.enterAbout();
  }
  completionView.render();
  if (next === 'issue') issueDetailReady = issueView.render(issueRoute);
  // Here rather than in renderAll, because what this list reports is not part of the state every
  // render repaints: it changes when a read fails at boot, when the reader removes a copy, and in
  // another tab. Rebuilding it on arrival covers all three and leaves renderAll's fan-out alone.
  // Erasing everything is a fourth, and the one arrival cannot cover, because it happens on this
  // screen rather than before reaching it, so that route repaints at its own call site.
  if (next === 'data') {
    recoveryView.renderSalvage();
    // Asked every time Backup & settings or About opens: one request, which a build without cloud backup
    // answers 404, so the card stays hidden and the privacy copy keeps its local words (#810, P02-T06).
    void cloudBackup.enter();
  } else if (next === 'about' || next === 'add-import') void cloudBackup.refresh();
  if (homeAt) $('#home-categories').scrollIntoView({ block: 'start' });
  else window.scrollTo({ top: 0 });
  revealMobileNavigation();
  // After the scroll to the top, so that bringing a message into view is not undone. Which pane
  // each outstanding notice belongs in has just changed, because a different view is showing.
  placeNotices();
  // Above the focus-free early return, or every call that passes focus:false would leave the
  // address bar behind. Boot is one such call.
  syncHash({ push });
  if (next === 'read') rememberAbout();
  renderBreadcrumbs();

  if (!focus) return;
  const interrupted = next === 'data' && $('#complete-restore-recovery:not([hidden])');
  focusViewHeading(next, interrupted ? 'complete-restore-recovery-h' : arrivalHeading()?.id);
  if (interrupted) interrupted.scrollIntoView({ block: 'start' });
  if (sectionalOpener) {
    const ready = next === 'read' ? readingView.aboutReady() : shelfReady;
    void restoreSectionalOpener(sectionalOpener, ready, $(`#view-${next}`));
  }
}

function renderBreadcrumbs() {
  paintBreadcrumbs();
  hideEchoedIssueContext();
}

// Reading journey #2 (owner, 2026-12-28): arriving from a list, the line under the comic's heading
// only repeated the list name the breadcrumb already links to. It is hidden only while that same link
// is drawn, so a phone breadcrumb showing just Back, a direct visit, a collected-in edition or the
// skipped note keeps the line.
function hideEchoedIssueContext() {
  const context = $('#issue-focus-context');
  if (!context) return;
  const text = context.textContent.trim();
  context.hidden = view === 'issue' && !!text && [...document.querySelectorAll('#view-issue .breadcrumb a')]
    .some((link) => link.textContent.trim() === text && link.getClientRects().length > 0);
}

function paintBreadcrumbs() {
  const section = $(`#view-${view}`);
  for (const breadcrumb of document.querySelectorAll('.breadcrumb')) {
    if (!section?.contains(breadcrumb)) breadcrumb.remove();
  }
  const head = section?.querySelector(':scope > .head');
  if (!head) return;

  const activeId = activeListId();
  const active = Object.hasOwn(store.state.lists, activeId ?? '')
    ? store.state.lists[activeId]
    : null;
  const issueResult = issueView.result();
  document.title = routeTitle({
    view, list: active, issueTitle: issueResult?.issue?.title
      ?? (view === 'issue' ? $('#issue-focus-h')?.textContent : null),
    universe: view === 'universe' ? universeView.selected() : null,
  });
  const resolvedContext = issueResult?.contextStatus === 'valid'
    ? {
      ...issueResult.context,
      shelf: issueResult.breadcrumbShelf ?? null,
    }
    : null;
  const trail = breadcrumbHierarchy({
    view,
    list: active ? { id: active.id, name: active.name } : null,
    issueTitle: issueResult?.issue?.title ?? null,
    context: resolvedContext,
    universe: view === 'universe' ? universeView.selected() : null,
  });
  const existing = section.querySelector('.breadcrumb');
  const isRoot = ['home', 'library', 'add'].includes(view)
    || (!isNarrow && ['data', 'about'].includes(view));
  const backAvailable = navigationPosition.canGoBack && !isRoot;
  // A directly opened secondary screen has no app history; phone Back replaces it with its parent.
  const parent = !backAvailable && isNarrow && !isRoot ? trail.at(-2) : null;
  const directBack = parent?.href ?? null;
  // On a phone the bottom bar already names the tab roots, and the trail's lone "Home" link is drawn
  // like Back at the top left, which the owner ruled out for tab roots (#1175).
  if ((!trail.length && !backAvailable) || (isRoot && isNarrow)) {
    existing?.remove();
    return;
  }
  const trailKey = JSON.stringify({ trail, backAvailable, directBack });
  if (existing?.dataset.trail === trailKey) return;

  const list = el('ol', {}, trail.map((item) => el('li', {}, item.href
    ? el('a', { href: item.href }, item.label)
    : el('span', { 'aria-current': item.current ? 'page' : null }, item.label))));
  const breadcrumb = existing || el('nav', { class: 'breadcrumb', 'aria-label': 'Breadcrumb' });
  breadcrumb.dataset.trail = trailKey;
  const back = el('button', {
    type: 'button', class: `quiet app-back${backAvailable ? '' : ' app-direct'}`, 'aria-label': 'Back',
    onclick: () => {
      if (!navigationPosition.canGoBack) {
        if (directBack) location.replace(directBack);
        return;
      }
      navigationPosition.cancel();
      navigationPosition.capture();
      history.back();
    },
  }, [uiIcon('arrow-left', 'gi'), el('span', { class: 'app-back-label', text: 'Back' })]);
  breadcrumb.replaceChildren(...(backAvailable || directBack ? [back] : []), ...(trail.length ? [list] : []));
  if (!existing) head.before(breadcrumb);
}

function railParentView(next) {
  if (next === 'home' || next === 'new-to-comics' || next === 'universe' || ROUTED_CATEGORIES.some(({ route }) => route === next)
    || generatedCategoryByRoute.has(next)) return 'home';
  if (next === 'add' || ADD_VIEWS.includes(next)) return 'add';
  if (next === 'library' || next === 'progress' || next === 'completed' || next === 'library-rated' || LIBRARY_VIEWS.some(({ value }) => value === next)) return 'library';
  return next;
}

// Where a view puts the reader when it arrives. Separate because dismissing a notice destroys the
// button that had focus without navigating anywhere, and the honest landing for that is the same
// heading: it names the screen the reader is on and sits above everything they can do next.
function focusViewHeading(name, headingId = null) {
  const section = $(`#view-${name}`);
  const heading = section && document.getElementById(headingId ?? section.getAttribute('aria-labelledby'));
  if (!heading) return;
  heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
}

function matchingIssueOpener(opener) {
  return [...document.querySelectorAll('[data-focus-source][data-issue-id]')].find((node) => (
    node.dataset.focusSource === opener.surface
    && (node.dataset.focusControl || null) === (opener.control || null)
    && Number(node.dataset.issueId) === Number(opener.issueId)
    && (node.dataset.contextId || null) === (opener.contextId || null)
  )) ?? null;
}

function guidePreviewLink(previewId) {
  const href = formatRoute({ view: 'new-to-comics', previewId });
  return [...document.querySelectorAll('#view-new-to-comics a[data-preview-id]')]
    .find((candidate) => candidate.dataset.previewId === previewId && candidate.getAttribute('href') === href);
}

async function restoreSectionalOpener(opener, ready, root) {
  const hash = location.hash;
  const held = document.activeElement;
  await ready;
  if (view !== opener.view || location.hash !== hash || history.state?.sectionalGuideOpener?.key !== opener.key) return;
  if (root?.id !== 'preview' && document.activeElement !== held) return;
  const link = [...(root?.querySelectorAll('a[data-sectional-opener]') ?? [])]
    .find((candidate) => candidate.dataset.key === opener.key);
  if (!link || (root.id === 'preview' && !root.open)) return;
  const disclosure = link.closest('details');
  if (disclosure) disclosure.open = true;
  if (link.checkVisibility()) link.focus();
}

function focusGuidePreviewOpener(previewId) {
  const link = guidePreviewLink(previewId);
  if (link?.isConnected) link.focus();
  else focusViewHeading('new-to-comics');
}

async function restoreIssueGuideOpener(opener) {
  const held = document.activeElement;
  const ready = issueDetailReady;
  await ready;
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const current = () => view === 'issue' && issueDetailReady === ready && history.state?.issueGuideOpener?.id === opener.id;
  if (!current() || (document.activeElement !== held && document.activeElement !== document.body)) return;
  return otherGuides.restore(opener.id, current);
}

function leaveGuidePreview() {
  const previewId = routedPreviewId;
  if (!previewId) return;
  if (history.state?.guidePreviewParent === previewId && navigationPosition.canGoBack) {
    history.back();
    return;
  }
  routedPreviewId = null;
  routedPreviewPosition = undefined;
  routedPreviewToken = null;
  routedPreviewReady = null;
  routedPreviewInitialFocus = null;
  $('#guide-preview-status').hidden = true;
  clearNotice(GUIDE_PREVIEW_NOTICE);
  syncHash();
  focusGuidePreviewOpener(previewId);
}

async function loadGuidePreview(previewId, token, options) {
  const current = () => routedPreviewToken === token && routedPreviewId === previewId
    && view === 'new-to-comics' && parseRoute(location.hash)?.previewId === previewId;
  const status = $('#guide-preview-status');
  clearNotice(GUIDE_PREVIEW_NOTICE);
  status.hidden = false;
  let catalog;
  try {
    catalog = await loadCatalog();
  } catch (error) {
    if (!current()) return;
    status.hidden = true;
    notify('#guide-preview-report', `The Reading List could not be loaded: ${error.message}. Your saved data is unchanged.`,
      'error', GUIDE_PREVIEW_NOTICE, {
        label: 'Try again',
        onClick: () => { if (current()) routedPreviewReady = loadGuidePreview(previewId, token, options); },
      }, { label: 'Return to guide', onClick: leaveGuidePreview });
    return;
  }
  if (!current()) return;
  status.hidden = true;
  const list = catalog.lists.find((entry) => entry.id === previewId);
  if (!list) {
    notify('#guide-preview-report', 'Guide not found. Choose another starting point.',
      'warn', GUIDE_PREVIEW_NOTICE, null, { label: 'Return to guide', onClick: leaveGuidePreview });
    return;
  }
  const ready = previewView.open(list, options);
  routedPreviewInitialFocus = document.activeElement;
  await ready;
}

async function restoreIssueFocusOpener(sourceView) {
  const opener = history.state?.issueFocusOpener;
  if (!opener || opener.view !== sourceView) return;
  const hash = location.hash;
  const current = () => view === sourceView && location.hash === hash
    && history.state?.issueFocusOpener?.issueId === opener.issueId;
  const waitingForSeries = sourceView === 'add-series' && opener.surface === 'search' && routedSeriesRoute;
  const heldFocus = document.activeElement;
  if (waitingForSeries) await routedSeriesReady;
  if (waitingForSeries && document.activeElement !== heldFocus) return;
  if (!current()) return;
  if (opener.surface === 'full-order') {
    readingView.setFullOrderFromRoute(true);
    readingView.renderRows();
  }
  if (opener.surface === 'preview' && opener.contextId) {
    if (routedPreviewId === opener.contextId) {
      await routedPreviewReady;
      if (routedPreviewId !== opener.contextId || !$('#preview').open) return;
    } else {
      try {
        const catalog = await loadCatalog();
        const list = catalog.lists.find((entry) => entry.id === opener.contextId);
        if (list && current()) await previewView.open(list);
      } catch {
        if (current()) focusViewHeading(sourceView);
        return;
      }
    }
  }
  await new Promise((resolve) => requestAnimationFrame(resolve));
  if (!current() || (waitingForSeries && document.activeElement !== heldFocus)) return;
  const target = matchingIssueOpener(opener);
  if (target?.isConnected) {
    target.focus();
    return;
  }
  if (sourceView === 'read' && view === 'read') {
    const checked = [...document.querySelectorAll('input[name="filter"]')].find((radio) => radio.checked);
    if (checked?.isConnected) {
      checked.focus();
      return;
    }
    const summary = $('#full').querySelector('summary');
    if (summary?.isConnected) {
      summary.focus();
      return;
    }
  }
  focusViewHeading(view);
}

function loadBundledOrder(file, { signal } = {}) {
  return fetch(`./data/${file}`, { cache: 'no-cache', signal }).then(async (res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  });
}

// ------------------------------------------------------------------ rail

function renderRail() {
  const nav = $('#list-nav');
  // renderAll rebuilds the rail on every store.update, with no navigation, so a reader who
  // pressed `d` on the read view with a rail button focused lost focus to <body>. Measured in
  // Edge at 1280x900: the order went from 0 of 89 read to 1 of 89, the view did not change, and
  // document.activeElement reported BODY. The other route here is showView, which focuses the
  // new view's heading afterwards and so is unaffected either way.
  preservingFocus(nav, () => {
    nav.replaceChildren();
    const id = continuingListId();
    const list = store.state.lists[id];
    if (list) {
      const { read, total } = listProgress(store.state, id);
      const pct = total ? (read / total) * 100 : 0;
      const current = view === 'read' && activeListId() === id;

      nav.append(el('li', {}, el('a', {
        href: formatRoute({ view: 'read', listId: id }),
        class: 'ri',
        'aria-current': current ? 'page' : null,
        dataset: { key: id, act: 'open', tip: ['Continue reading', `${list.name}:`, read, 'of', total, 'read'].join(' ') },
        onclick: (event) => {
          if (!isPlainNavigation(event)) return;
          event.preventDefault();
          openSavedList(id);
        },
      }, [
        el('span', { class: 'init', 'aria-hidden': true, text: (list.name || '?').trim().charAt(0) }),
        el('span', { class: 'lbl' }, [
          el('span', { class: 't' }, [
            el('span', { text: 'Continue reading' }),
            el('span', { class: 'n', text: `${read} / ${total}` }),
          ]),
          el('span', { class: 'rail-list-name', text: list.name }),
          el('span', { class: 'bar' }, el('i', { style: { width: `${pct.toFixed(1)}%` } })),
        ]),
      ])));
    }
  }, { primary: 'open' });
}

// ------------------------------------------------------------------ reading view

function fact(key, value, cls = '', hint = '') {
  return el('div', {}, [
    el('dt', {}, [key, hint ? el('p', { class: 'rail-hint', text: hint }) : null]),
    el('dd', { class: cls || null, text: value }),
  ]);
}

function onHydrationStatus(status) {
  readingView.renderHydration(status);
}

// The phase a run is in, and what a reader should hear on reaching it, kept apart from the DOM
// writes so the whole sequence a run produces can be exercised. A 219-issue order calls
// renderHydration 221 times; what matters is that a reader hears two of them.
export function hydrationAnnouncement(status) {
  const phase = !status || status.phase === 'idle' ? 'idle' : status.phase;
  if (phase === 'idle') return { state: 'idle', msg: null };
  if (phase === 'running') {
    const n = Number(status.total ?? 0);
    return { state: 'running', msg: `Fetching details for ${n} comic${n === 1 ? '' : 's'}.` };
  }
  if (phase === 'cancelled') return { state: 'cancelled', msg: 'Detail fetching stopped. Progress was kept.' };
  return { state: 'complete', msg: 'All comic details fetched.' };
}

// ------------------------------------------------------------------ reader deep links

function readerPresentation(issue, source) {
  const resolved = temporaryReaderLinks.resolve(store.state, issue, { source });
  // #1601: Read no longer opens Marvel Unlimited, so a saved temporary link is kept but never used.
  return { launchable: resolved.ok && isLaunchable(resolved.issue) };
}

// The hint was one paragraph above every view that the first Read revealed and nothing hid again, so
// it followed the reader to every screen until reload. Appearing, it pushed the page down 34px at
// 1280px wide and 79px at 390, measured in Edge. It now lives beside the control that was used and
// only as long as that attempt: navigating, Done and the next Read each end it. Removed, not hidden,
// because a row or tile can be rebuilt with it inside and a held node would outlive its control.
function retireReaderHelp() {
  document.getElementById('reader-handoff-help')?.remove();
}

// After the control's own button group, so nothing above the control moves. A Coming up tile is
// too narrow to hold a sentence, so the hint goes under the shelf.
function readerHelpAnchor(control) {
  if (typeof control?.closest !== 'function') return null;
  const shelf = control.closest('.shelf');
  if (shelf) return shelf;
  if (control.closest('.ract')) return control;
  return control.closest('.cta') ?? control;
}

function openInReader(issue, event, source, control = event?.currentTarget, { app = true } = {}) {
  event?.preventDefault();
  function showHelp(message) {
    retireReaderHelp();
    const help = el('p', { id: 'reader-handoff-help', class: 'rail-hint', text: message });
    const anchor = readerHelpAnchor(control);
    if (anchor) anchor.after(help);
    else $('#app-report').after(help);
  }
  function refuse(message) { showHelp(message); announce(message); }
  if (!source) { refuse('The comic source is missing. Open its current details and try again.'); return; }
  const resolved = temporaryReaderLinks.resolve(store.state, issue, { source });
  if (!resolved.ok) { refuse(resolved.error); return; }
  const res = openIssueTab(resolved.issue, { app });
  if (!res.ok) {
    refuse(`${issue.title} has no Marvel reference recorded, so it cannot be opened.`);
    return;
  }
  if (res.target === 'app') announce('Taking you to this comic in the Marvel Comics app.');
  else announce(`Opening the Marvel Comics website to find ${issue.title}. This is not a single-comic link.`);
  const action = readerAction(new Date(), { app: res.target === 'app' });
  showHelp(iosApp
    ? `If nothing opens, choose ${action} again.`
    : `If nothing opens, allow pop-ups for this site and choose ${action} again.`);
}

// ------------------------------------------------------------------ curated orders

let catalogLoad = null;
let catalogSnapshot = null;

// Typing in the search box re-renders on every keystroke, so a slow first load could otherwise
// start a second fetch while the first is still in flight and let the two renders finish out of
// order. Sharing one promise keeps every render behind the same load; a failure clears it so
// reopening the view can retry. An explicit refresh can replace a cached partial result.
function loadCatalog({ refresh = false } = {}) {
  if (refresh) catalogLoad = null;
  if (!catalogLoad) {
    const request = (async () => {
      // Served from our own origin, so the catalog works with no internet connection.
      const res = await fetch('./data/catalog.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseCatalog(await res.json());
    })();
    const pending = request.then((snapshot) => {
      if (catalogLoad === pending) {
        catalogSnapshot = snapshot;
        showAvailableSections($('#explore-nav'), availableHomeCategories(catalogEntries(snapshot.lists), HOME_CATEGORIES));
      }
      return snapshot;
    }, (err) => {
      if (catalogLoad === pending) catalogLoad = null;
      throw err;
    });
    catalogLoad = pending;
  }
  return catalogLoad;
}

// A second click while the first import is still fetching runs the whole import again and mints a
// second list with the same name and the same issues, because createList() always allocates a new
// id. Nothing is lost, but the reader is left to notice and delete the duplicate. Latching the
// run also covers the twin entry shown under a grouped story, where two different buttons import
// two different files.
let importing = null;

// `navigate` is false in the preview dialog, where adding an order keeps the reader with the
// order they were inspecting. Library still updates, and the dialog action confirms the save.
//
// `report` is where a failure is written. This used to be alert(), which was the only path in
// the app that stopped the page to report a failure, and the one place a reader could not read
// the reason and the catalog at the same time.
async function importCurated(list, btn, {
  navigate = true, report = '#catalog-report', asCopy = false, isCurrent = () => true, mainEventOnly = false,
} = {}) {
  if (importing) return null;
  const file = list.file;
  const catalogId = asCopy ? null : list.id;
  // Keyed by the order rather than by the pane, for the reason CATALOG_LOAD is. The same order can
  // be added from the landing page and from the catalog row, so a failure written into one pane is
  // the same failure the other entry point would report. Keying by pane left the reader looking at
  // the list open in front of them under a banner saying it could not be loaded.
  const importKey = `${asCopy ? 'import-copy' : 'import'}:${list.id}`;
  clearNotice(importKey);
  importing = file;
  const label = btn?.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Adding…';
  }
  try {
    // Served from our own origin, so this works with no internet connection.
    const res = await fetch(`./data/${file}`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const order = await res.json();
    if (list.sectionalPart && (order.id !== list.id || !Array.isArray(order.items)
      || !sectionalReadingRows(list.sectionalPart, order.items))) {
      notify(report, SECTIONAL_GUIDE_COPY.linkFailed, 'error', importKey);
      return null;
    }

    let added = 0;
    // #1601: an order is added already moved to this release's identities, so a fresh copy and a
    // library saved before the update hold one checkmark for one comic. A change that would leave
    // two usable checkmarks for the same comic is refused whole, and nothing is written.
    let conflict = false;
    // #1831: the refusal names its comic, so it is not mistaken for a storage failure.
    let refusal = null;
    const settle = (before, after) => {
      if (conflict) return before;
      const guarded = guardIdentityImport(before, after);
      if (guarded.conflict) {
        conflict = true;
        refusal = `${order.name} wasn't added. ${guarded.comic} is saved as two copies that don't match. Remove one, then try again.`;
      }
      return guarded.state;
    };
    const addCuratedIssues = (s, id) => {
      // No `hydrated: true` here. It was asserted over the whole file, which is right for the 688
      // items that carry metadata and a false statement about the 63 that carry none. normalizeIssue
      // infers it from the item instead, and marks the empty ones as refused rather than pending.
      // Those 63 now say so on themselves: the vendoring run records which lookups upstream refused
      // and aborts rather than writing an item for one it never got an answer about, so this is
      // reading what the run was told rather than reading emptiness and calling it an answer.
      const r = addIssuesToList(s, id, order.items.map((i) => ({ ...i, source: 'curated' })), {
        preserveExisting: asCopy,
      });
      if (r.collisions?.length) {
        conflict = true;
        const comic = normalizeIssue(order.items.find((i) => Number(i.issueId ?? i.id) === r.collisions[0]))?.title;
        refusal ??= `${order.name} wasn't added. ${comic} uses the same number as another saved comic.`;
      }
      added = r.added;
      return r.state;
    };
    const shell = (s) => createList(s, {
      name: asCopy ? copyName(s, order.name) : order.name, description: order.description, catalogId,
    });
    const whole = (s) => {
      const next = shell(s);
      const id = next.listOrder.at(-1);
      const populated = addCuratedIssues(next, id);
      return mainEventOnly ? setMainEventOnly(populated, id, true) : populated;
    };
    const refuseConflict = () => {
      notify(report, refusal, 'error', importKey);
      return null;
    };
    // Publish the whole order once. A reader can switch lists while detail storage is preparing.
    const saved = await store.updatePrepared((s) => settle(s, whole(s)));
    if (conflict) return refuseConflict();
    if (!saved.ok) {
      notify(report, saved.uncertain ? saved.error : `${order.name} could not be saved, so nothing was imported.`, 'error', importKey);
      return null;
    }
    const listId = saved.state.listOrder.at(-1);
    if (navigate) {
      store.update((s) => setActive(s, listId));
      if (!store.lastUpdateOk) {
        clearNotice(importKey);
        return listId;
      }
      showView('read', { push: true });
    } else if (!store.state.active) {
      // Nothing was being read, so the first order added becomes the one "Continue reading"
      // resumes. It does not steal the active list from a reader who already had one.
      store.update((s) => setActive(s, listId));
      if (!store.lastUpdateOk) {
        clearNotice(importKey);
        return listId;
      }
    }
    const transition = recordNonEmptyListSave({ ok: true, added, listId });

    // Some curated orders are short of metadata, in two ways that look nothing alike to a reader
    // and had been reported as one. Saying so is the difference between a known gap and a list
    // that looks wrong for no reason. The counts come from the items rather than from the
    // order's own `placeholders` field, which records raw flags but not whether an item later
    // gained launch metadata, and carries no count for records that arrived empty.
    const parts = [`${navigate ? 'Imported' : 'Added'} ${saved.state.lists[listId].name}: ${added} comics.`];
    parts.push(...orderGapSentences(order));
    parts.push('Any comics you had already read stay read.');
    if (!navigate) parts.push('It is now in your Library.');
    const withdrawn = readingView.forgetDeletedFor(catalogId, order.name);
    if (withdrawn) parts.push(withdrawn);
    // A failure from a previous attempt would otherwise sit under a successful import,
    // contradicting it. Cleared by the order's key, not by this pane, so an attempt that failed
    // from the other entry point is cleared too.
    clearNotice(importKey);
    announce(withSaveEducation(parts.join(' '), transition));
    return listId;
  } catch (err) {
    const failure = `Could not load ${list.name}: ${err.message}. Your lists are unchanged.`;
    if (asCopy && !isCurrent()) {
      notify('#app-report', failure, 'error', importKey);
      return null;
    }
    const failureReport = report === '#preview-report' && !$('#preview').open
      ? '#home-cat-report'
      : report;
    await reportBundledLoadFailure({
      report: failureReport,
      failure,
      key: importKey,
      subject: list.name,
      isCurrent,
      retry: () => {
        if (asCopy) {
          const copyButton = isCurrent() && $('#preview').open ? $('#preview-secondary [data-act="add-copy"]') : null;
          if (copyButton?.dataset.key === list.id) {
            if (document.activeElement === document.body) copyButton.focus({ preventScroll: true });
            copyButton.click();
          }
          return;
        }
        return importCurated(list, navigate ? btn : $('#preview-add [data-act="main"]'), {
          navigate, mainEventOnly, report: navigate ? report : '#preview-report',
        });
      },
    });
    if (asCopy && !isCurrent()) notify('#app-report', failure, 'error', importKey);
    return null;
  } finally {
    importing = null;
    // The button survives a successful import only when the reader stays on the catalog; after
    // showView('read') it is off screen but still in the DOM, so restoring it keeps the catalog
    // usable when they come back rather than leaving a dead "Importing…" control behind.
    if (btn) {
      btn.disabled = false;
      btn.textContent = label;
    }
  }
}

// ------------------------------------------------------------------ data view

export function describeSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return 'an unknown size';
  if (n < 1024) return `${Math.round(n)} bytes`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

// Returns the sentence to show, or null to go ahead and read the file. Split out from the handler
// so the decision can be measured directly: a test that reads the handler's source instead would
// still pass with the comparison deleted, because the constant's name survives in the import list.
export function backupFileRefusal(file, limit = MAX_READER_BYTES) {
  const size = Number(file?.size);
  if (!Number.isFinite(size) || size <= limit) return null;
  return `That file is ${describeSize(size)}. The limit is ${describeSize(limit)}. Nothing was changed.`;
}

export function readingBackupText(backup, limit = MAX_READER_BYTES) {
  const formatted = JSON.stringify(backup, null, 2);
  if (new Blob([formatted]).size <= limit) return formatted;
  const compact = JSON.stringify(backup);
  return new Blob([compact]).size <= limit ? compact : null;
}

async function exportMarkdown() {
  const id = activeListId();
  const list = store.state.lists[id];
  if (!list) return notify('#restore-report', 'No list is selected.', 'warn');
  try {
    const md = await chooseMarkdownExport({
      name: list.name,
      description: list.description,
      note: list.note,
      items: listItems(store.state, id),
    });
    if (md === null) return;
    const result = await saveDownload(markdownFilename(list.name), md, 'text/markdown');
    if (!result) return;
    announce(downloadMessage(result, 'Markdown Reading List'));
  } catch (error) {
    notify('#app-report', `Could not export Markdown: ${error.message}`, 'error');
  }
}

const recoveryView = createRecoveryView({
  el,
  elements: () => ({
    banner: $('#blocked-banner'),
    blockedWhy: $('#blocked-why'),
    saveReport: $('#save-report'),
    undoRestore: $('#btn-undo-restore'),
    btnDownloadSalvage: $('#btn-download-salvage'),
    btnStartFresh: $('#btn-start-fresh'),
    verifySalvage: $('#verify-salvage'),
    salvageList: $('#salvage-list'),
  }),
  isBlocked: () => store.blocked && !store.saveUncertain && (!store.detailsUnavailable || store.detailsLost)
    && !isListRevisionVerificationPaused(store),
  blockedReason: () => store.blockedReason,
  hasPreRestoreSnapshot: () => store.hasPreRestoreSnapshot(),
  clearRecoveryNotice: () => clearNotice('recovery-copy'),
  salvagedRaw: () => store.salvagedRaw(),
  salvageCopies: () => store.salvageCopies(),
  salvageRawAt: (key) => store.salvageRawAt(key),
  forgetSalvage: (key) => store.forgetSalvage(key),
  startFresh: (opts) => {
    const ok = store.startFresh(opts);
    readerLinkView.reconcile({ changed: ok ? true : store.blocked ? null : false });
    return ok;
  },
  notify,
  announce,
  askConfirm,
  download,
});

const dataView = createDataView({
  elements: () => ({
    apiBase: $('#api-base'),
    optCovers: $('#opt-covers'),
    optTheme: $('#opt-theme'),
    optReadingShortcut: $('#opt-reading-shortcut'),
    btnCheckLocalConnection: $('#btn-check-local-connection'),
    btnExportJson: $('#btn-export-json'),
    backupContents: $('#backup-contents'),
    eraseContents: $('#erase-contents'),
    btnExportMd: $('#btn-export-md-2'),
    btnExportOrder: $('#btn-export-order-2'),
    restoreFile: $('#restore-file'),
    undoRestore: $('#btn-undo-restore'),
    formSettings: $('#form-settings'),
    restoreCopySummary: $('#restore-copy-summary'),
    btnExportRestoreCopy: $('#btn-export-restore-copy'),
    btnClearCache: $('#btn-clear-cache'),
    btnWipe: $('#btn-wipe'),
    cacheUsage: $('#cache-usage'),
    localConnectionReport: $('#local-connection-report'),
    localConnectionStatus: $('#local-connection-status'),
    btnExportDraft: $('#btn-export-draft'),
    restoreDraft: $('#restore-draft'),
  }),
  getApiBase: () => settings.apiBase,
  getSalvageCopies: () => store.salvageCopies(),
  hasPreRestoreSnapshot: () => store.hasPreRestoreSnapshot(),
  getRestoreOffer: () => store.restoreOffer(),
  inspectBackup: (text) => store.inspectBackup(text),
  isAllowedApiBase,
  backupFileRefusal,
  askConfirm,
  notify,
  captureDraft: () => importDraft.capture(),
  draftFileRefusal: (file) => importDraft.fileRefusal(file),
  onExportDraft: async () => {
    try {
      const result = await download('recap-import-draft.json', importDraft.exportText(), 'application/json');
      if (result) announce(downloadMessage(result, 'Import draft'));
    } catch (error) {
      notify('#draft-transfer-report', `Could not export the import draft: ${error.message}`, 'error');
    }
  },
  onRestoreDraft: (text, expected) => importDraft.restore(text, expected),
  onExportJson: async () => {
    const backup = exportBackup(store.state);
    const text = readingBackupText(backup);
    if (text === null) {
      notify('#restore-report', 'This backup is too large to restore. No file was downloaded.', 'error');
      return;
    }
    const result = await download('recap-page-backup.json', text, 'application/json');
    if (!result) return;
    announce(downloadMessage(result, 'Backup'));
  },
  onExportMarkdown: exportMarkdown,
  onExportOrder: exportReadingOrder,
  onExportRestoreCopy: async () => {
    const captured = store.captureRestore();
    if (!captured.ok || !captured.snapshot) {
      notify('#restore-report', captured.errors?.join(' ') || 'No saved reading-data copy is available.', 'error');
      return;
    }
    const result = await download('recap-reading-data-saved-copy.json', captured.snapshot, 'application/json');
    if (result) announce(downloadMessage(result, 'Saved reading-data copy'));
  },
  onRestore: async (text, expected) => {
    const res = await store.restorePrepared(text, expected);
    recoveryView.renderSalvage();
    readerLinkView.reconcile({ changed: res.changed });
    if (res.changed !== false) void importDraft.invalidate();
    if (res.ok) readingView.forgetDeleted();
    return res;
  },
  onUndoRestore: async (expected) => {
    const res = await store.restorePrepared(expected.snapshot, expected, true);
    recoveryView.renderSalvage();
    readerLinkView.reconcile({ changed: res.changed });
    if (res.changed !== false) void importDraft.invalidate();
    if (res.ok) readingView.forgetDeleted();
    return res;
  },
  onSetCovers: (on) => setCovers(on),
  onSetTheme: (value) => setTheme(value),
  onSetReadingShortcut: (on) => setReadingShortcut(on),
  onCheckLocalConnection: () => refreshLocalConnection({ explicit: true }),
  onApiBaseSubmit: (value) => {
    settings.apiBase = value;
    // Cleared before the write, not after. saveSettings() prefers the refused value precisely so
    // that an unrelated write cannot discard it, which would also discard this one if the order
    // here were the other way round.
    if (settings.rejectedApiBase) {
      settings.rejectedApiBase = null;
      clearNotice(API_BASE_REJECTED);
    }
    saveSettings();
    cache = new ResponseCache({ baseUrl: value });
    api = new MarvelApi({ baseUrl: value, limiter, cache, onStatus: onApiStatus });
    hydrator.api = api;
    readingView.renderHero();
    notify('#api-report', 'Address saved. Details from the old address are kept separately.', 'ok');
    checkHealth();
  },
  onClearCache: async () => {
    try {
      const result = await clearCacheGenerations(cache, {
        onLegacyBlocked: reportBlockedLegacyCleanup,
      });
      await refreshCacheUsage();
      const failure = cacheCleanupFailureMessage(result);
      notify(
        '#cache-report',
        failure || 'Saved comic details cleared. Your lists and progress are unchanged.',
        failure ? 'warn' : 'ok',
      );
    } catch (err) {
      console.warn('Saved comic details could not be cleared.', err);
      notify('#cache-report', "Couldn't clear saved comic details. Try again.", 'error');
    }
  },
  getRecoveryCopy: () => completeRestore.recoveryCopyHeld(),
  getCloudEraseNote: () => cloudEraseNote(cloudBackup.model),
  eraseHistory: true,
  onErase: async (draftExpected) => {
    // User data, then any recovery copy a complete restore kept, in cleanup order: while a recovery is pending,
    // this is the one change allowed past the pause. Cloud backup is held first, or nothing is erased (#810).
    const unheld = await cloudBackup.beforeErase();
    if (unheld) { notify('#save-report', `Nothing was erased. ${unheld}`, 'error'); return; }
    let result = null;
    let draftRemoved = null;
    const erasure = await completeRestore.erase(async () => {
      result = await eraseReaderAndHistory(store, listHistory, {
        onReaderErased: () => {
          readerLinkView.reconcile({ changed: true });
          readingView.forgetDeleted();
        },
      });
      if (result.readerErased === true) draftRemoved = await importDraft.discard(draftExpected, { readerRaw: result.readerRaw });
      return result.readerErased === true;
    });
    // Once the reading data is erased, this browser forgets cloud backup and the host its sign-in for
    // every profile, as the question said; when nothing was, backups go on.
    const cloudKept = cloudEraseOutcome(await cloudBackup.afterErase(result?.readerErased === true));
    if (!result) {
      notify('#save-report', `Nothing was erased. ${erasure.error}`, 'error');
      return;
    }
    let cacheFailure = null;
    let historyKept = result.historyKept;
    let snapshotKept = result.snapshotKept;
    let readerChanged = result.readerChanged;
    let draftKept = null;
    if (result.readerErased === true) {
      if (!draftRemoved.ok) notify('#save-report', `Reading data was erased, but import draft cleanup did not finish. ${draftRemoved.error}`, 'error', 'import-draft-save');
      const [details, responses] = await Promise.allSettled([readingStorage.collect(), cache.clear()]);
      if (details.status === 'rejected' || responses.status === 'rejected' || responses.value !== true) {
        if (details.status === 'rejected') console.warn('Stored library details could not be cleared.', details.reason);
        if (responses.status === 'rejected') console.warn('Cached details could not be cleared.', responses.reason);
        cacheFailure = "Couldn't clear saved comic details. Try again in Backup & settings.";
      }
      listHistory.load();
      historyKept = listHistory.known ? listHistory.seenRaw !== null : null;
      let snapshotReadable = true;
      snapshotKept = store.hasPreRestoreSnapshot({ onError: () => { snapshotReadable = false; } });
      if (!snapshotReadable) snapshotKept = null;
      try {
        readerChanged = store.storage.getItem(STATE_KEY) !== result.readerRaw;
      } catch {
        readerChanged = null;
      }
      if (readerChanged !== false) store.load();
      try {
        draftKept = store.storage.getItem(IMPORT_DRAFT_KEY) !== null;
      } catch {
        draftKept = null;
      }
    }
    // The button's visibility belongs to recoveryView.render(), and the withdrawal happens after
    // the repaint the erase itself triggered, so the question is put again here rather than left
    // to whatever unrelated render comes next.
    recoveryView.render();
    // Both outcomes move a row, in opposite directions: an erase that lands makes a live copy
    // removable, and an erase that is refused can create the first copy this browser has held.
    recoveryView.renderSalvage();
    renderAll();
    // Asked of storage again rather than reused from what the dialog was built with: the dialog
    // sits open for as long as the reader leaves it, and another tab can take a copy or remove
    // one in that time.
    if (!result.ok) {
      notify('#save-report', `${result.error || 'The reading-data erase could not be confirmed. Completion history was kept.'}${cloudKept}`, 'error');
      return;
    }
    const outcome = eraseOutcome(snapshotKept, store.salvageCopies(), {
      historyKept, readerChanged, cacheFailure, currentFacts: true, draftKept,
    });
    const copyKept = erasure.error ? ` ${erasure.error}` : '';
    if (historyKept !== false || readerChanged !== false || snapshotKept === null || cacheFailure || draftKept !== false || copyKept || cloudKept) notify('#save-report', `${outcome}${copyKept}${cloudKept}`, 'warn');
    else announce(outcome);
  },
});

// The Complete backup card. A restore and each recovery action end in a reload, so every owner and view
// reads the restored data afresh and the reading-data card offers the saved copy, not an Undo of a
// restore this page never ran.
const completeBackupView = createCompleteBackupView({
  elements: () => ({
    card: $('#complete-backup'), download: $('#btn-export-complete'), restore: $('#restore-complete'),
    unavailable: $('#complete-restore-unavailable'), recovery: $('#complete-restore-recovery'),
    status: $('#complete-restore-recovery-status'), priorCopy: $('#btn-complete-prior-copy'),
    finish: $('#btn-complete-finish'), restorePrior: $('#btn-complete-restore-prior'), keep: $('#btn-complete-keep'),
  }),
  askConfirm,
  notify,
  getState: () => completeRestore.state,
  onExport: async () => {
    // Source this page could not save lives only in the import-draft store, so it is named rather
    // than silently left out of a file that says it holds everything.
    const { text } = await captureCompleteBackup({ storage: localStorage, importDraft });
    const result = await download(COMPLETE_BACKUP_FILENAME, text, 'application/json');
    if (result) announce(downloadMessage(result, 'Complete backup'));
  },
  parse: (text) => parseCompleteBackup(text),
  summarize: completeBackupSummary,
  fileRefusal: completeBackupFileRefusal,
  onRestore: (text) => completeRestore.restore(text, { draftRecovery: importDraft.recovery.slice() }),
  onRecover: (direction) => completeRestore.recover(direction),
  onKeepCurrent: () => completeRestore.keepCurrent(),
  onDownloadPrior: async () => {
    const result = await download(PRIOR_COPY_FILENAME, await completeRestore.exportPrior(), 'application/json');
    if (result) announce(downloadMessage(result, 'Exact prior copy'));
  },
  onFinished: reloadWithNotice,
});

// Cloud backup (#810). This is the one place the page is given a cloud backup transport: the Windows
// host's control API on this origin, unless an app installed its own bridge first through
// cloudTransports.js, as the Android app does, behind the same four operations (CQ-2). Nothing else in the
// page names a provider. A build
// without cloud backup answers 404 there, so it shows nothing and starts nothing.
let cloudActivity = false;
function cloudSnapshotCurrent(witness) {
  if (!witness || importDraft.recovery.length > 0 || importDraft.uncertain) return false;
  try { return CAPTURE_KEYS.every((key) => (localStorage.getItem(key) ?? null) === witness[key]); }
  catch { throw new Error('Saved data could not be read, so the cloud choice was withdrawn.'); }
}

const cloudBackup = createCloudBackup({
  transport: cloudTransport(),
  capture: () => captureCompleteBackup({ storage: localStorage, importDraft }),
  // Every complete-restore phase but open, so no capture mixes restored data with earlier data.
  isBlocked: () => completeRestore.state.phase !== 'open',
  savedChanges,
  launchSync: {
    hasInteracted: () => cloudActivity,
    snapshotCurrent: cloudSnapshotCurrent,
    restoreReady: () => completeRestore.checkAvailability(),
    restore: (text, options) => completeRestore.restore(text, {
      ...options, importDraft, draftRecovery: importDraft.recovery.slice(),
    }),
  },
  channel: typeof globalThis.BroadcastChannel === 'function' ? new globalThis.BroadcastChannel(CLOUD_BACKUP_CHANNEL) : null,
  onChange: (model) => {
    cloudBackupView.render(model);
    cloudSyncPrompt.render();
    renderCloudCopy(model);
    if (model.sync?.phase !== 'failed' && model.sync?.phase !== 'working' && notices.has('cloud-sync')) clearNotice('cloud-sync');
  },
});

const cloudSyncPrompt = createCloudSyncPrompt({
  elements: () => ({
    notice: $('#cloud-sync-notice'), message: $('#cloud-sync-message'), review: $('#btn-cloud-sync-review'),
    backupReview: $('#cloud-sync-review-backups'),
  }),
  getModel: () => cloudBackup.model,
  ask: askSyncChoice,
  withdraw: withdrawSyncChoice,
  onKeep: () => cloudBackup.keepSync(),
  onLoad: () => cloudBackup.loadSync(),
  onFinished: reloadWithNotice,
  report: (message) => notify('#app-report', `${message} Check Cloud backup in Backup & settings.`, 'warn', 'cloud-sync'),
  focusSuccessor: () => focusViewHeading(view, arrivalHeading()?.id),
  onQuestionChange: (pending) => cloudBackupView.setSyncQuestionPending(pending),
  announce,
});

// The Cloud backup card. A restore from the account goes through the complete restore engine, as a file's
// does, and ends in the same reload.
const cloudBackupView = createCloudBackupView({
  el,
  elements: () => ({
    card: $('#cloud-backup'), intro: $('#cloud-backup-intro'), status: $('#cloud-backup-status'),
    progress: $('#cloud-backup-progress'), primary: $('#cloud-backup-primary'), signIn: $('#btn-cloud-sign-in'),
    signInGoogle: $('#btn-cloud-sign-in-google'),
    connectICloud: $('#btn-cloud-connect-icloud'),
    retry: $('#btn-cloud-retry'), auto: $('#cloud-auto'), autoInput: $('#opt-cloud-auto'), discovery: $('#cloud-discovery'),
    discoverySummary: $('#cloud-discovery-summary'), found: $('#cloud-discovery-list'), actions: $('#cloud-backup-actions'),
    remove: $('#btn-cloud-delete'), disconnect: $('#btn-cloud-disconnect'), report: $('#cloud-backup-report'),
    syncActions: $('#cloud-sync-actions'), syncCheck: $('#btn-cloud-sync-check'), syncReview: $('#cloud-sync-review'),
    syncOverride: $('#btn-cloud-sync-override'), syncBack: $('#btn-cloud-sync-back'),
    syncDiscard: $('#btn-cloud-sync-discard'), syncAbout: $('#cloud-sync-about'),
  }),
  askConfirm,
  askConfirmChoice,
  notify, announce,
  getModel: () => cloudBackup.model,
  onConnect: (provider) => cloudBackup.connect(provider),
  onTurnOn: () => cloudBackup.turnOn(),
  onTurnOff: () => cloudBackup.turnOff(),
  onDiscover: () => cloudBackup.discover(),
  onFetch: (copy) => cloudBackup.fetchBackup(copy),
  onRestore: (text) => completeRestore.restore(text, { draftRecovery: importDraft.recovery.slice() }),
  onDeleteOwn: () => cloudBackup.deleteOwn(),
  onDisconnect: () => cloudBackup.disconnect(),
  onRetry: () => cloudBackup.retry(),
  onSyncCheck: () => cloudBackup.recheckSync(),
  onSyncOverride: (review) => cloudBackup.overrideSync(review),
  onSyncBack: () => cloudBackup.goBackSync(),
  onSyncDiscard: () => cloudBackup.discardPendingSync(),
  onFinished: reloadWithNotice,
});

const COMPLETE_RESTORE_NOTICE = 'complete-restore';

// A pause stops saving everywhere, so it shares the fixed, assertive save-failure pane.
function renderCompleteRestore(state) {
  completeBackupView.render(state);
  bulkReadView.render();
  listRevisions.render();
  readingOrderSwitch.render();
  if (state.phase === 'paused' && state.message && state.message !== RESTORE_MESSAGES.working) {
    notify('#save-report', state.message, 'warn', COMPLETE_RESTORE_NOTICE);
  } else clearNotice(COMPLETE_RESTORE_NOTICE);
  // Background fetches save as they go, and every one of those saves would be refused while paused.
  if (state.phase === 'paused') {
    hydrator.cancel();
  }
}

function reloadWithNotice(message) {
  try { globalThis.sessionStorage?.setItem(RESTORE_NOTICE_KEY, message); } catch { /* the reload still shows the result */ }
  globalThis.location?.reload();
}

function takeRestoreNotice() {
  try {
    const message = globalThis.sessionStorage?.getItem(RESTORE_NOTICE_KEY) ?? null;
    globalThis.sessionStorage?.removeItem(RESTORE_NOTICE_KEY);
    return message;
  } catch {
    return null;
  }
}

// Once the page has nothing more urgent to do, and within five seconds whether or not it ever does.
function whenIdle(work) {
  const run = () => { void work(); };
  if (typeof globalThis.requestIdleCallback === 'function') globalThis.requestIdleCallback(run, { timeout: 5000 });
  else setTimeout(run, 0);
}

// Deliberately not announced and not a live region. The only change here worth hearing is the one
// after Clear cached metadata, and that handler already speaks through notify(), so a live region
// on this element would say it twice. At boot it only resolves a placeholder nobody has asked
// about yet.
async function refreshCacheUsage() {
  try {
    dataView.renderCacheUsage(await cache.usage());
  } catch {
    dataView.renderCacheUsage(null);
  }
}

async function download(filename, text, type) {
  try {
    return await saveDownload(filename, text, type);
  } catch (error) {
    notify('#app-report', `Could not save the download: ${error.message}. Your saved data is unchanged.`, 'error');
    return false;
  }
}

// ------------------------------------------------------------------ status

let localConnectionGeneration = 0;
let localConnectionInFlight = null;

function paintLocalConnectionStatus(status) {
  dataView.renderLocalConnectionStatus(status, LOCAL_SERVER_STATUS.READY);
}

function runLocalConnectionProbe({ fresh = false } = {}) {
  if (!fresh && localConnectionInFlight) return localConnectionInFlight;
  const generation = ++localConnectionGeneration;
  // The raw storage, not the observed one: whether the engine came from the Store package is not reading
  // progress, so recording it must not count as a saved change for backup.
  const request = checkLocalServer({ fetchImpl: observeEngine((...args) => fetch(...args), globalThis.localStorage) })
    .then((status) => {
      const current = generation === localConnectionGeneration;
      if (current) {
        paintLocalConnectionStatus(status);
        if (status === LOCAL_SERVER_STATUS.READY) clearNotice(LOCAL_CONNECTION_NOTICE);
        else dataView.clearLocalConnectionReport();
      }
      return { status, current, generation };
    });
  const tracked = request.finally(() => {
    if (localConnectionInFlight === tracked) localConnectionInFlight = null;
  });
  localConnectionInFlight = tracked;
  return tracked;
}

function localRecoveryAction(label, key, retry) {
  return {
    label,
    onClick: () => {
      clearNotice(key);
      clearNotice(LOCAL_CONNECTION_NOTICE);
      void retry();
    },
  };
}

async function refreshLocalConnection({ explicit = false } = {}) {
  if (explicit) {
    clearNotice(LOCAL_CONNECTION_NOTICE);
    dataView.clearLocalConnectionReport();
  }
  paintLocalConnectionStatus('checking');
  const result = await runLocalConnectionProbe({ fresh: explicit });
  if (!result.current) return result;

  if (result.status === LOCAL_SERVER_STATUS.READY) {
    clearNotice(LOCAL_CONNECTION_NOTICE);
    if (explicit) notify('#local-connection-report', 'The local app connection is ready.', 'ok');
  } else if (reconnectAvailable(result.status)) {
    notify('#app-report', 'Reconnect to Recap Page.', 'warn', LOCAL_CONNECTION_NOTICE, {
      label: 'Reconnect',
      onClick: () => {
        // Synchronously, inside the click: the browser hands an address to Windows only while the
        // reader's activation lasts, so nothing may be awaited before it.
        launchReconnect();
        clearNotice(LOCAL_CONNECTION_NOTICE);
        void reconnectLocalConnection();
      },
    });
  } else {
    notify(
      '#app-report',
      `The local app connection is not available. ${LOCAL_CONNECTION_STEPS} Then check again.`,
      'warn',
      LOCAL_CONNECTION_NOTICE,
      localRecoveryAction(
        'Check again',
        LOCAL_CONNECTION_NOTICE,
        () => refreshLocalConnection({ explicit: true }),
      ),
    );
  }
  return result;
}

// Decision 10: after Reconnect, the connection is reported only when the engine itself answers ready.
// Each check goes through the shared probe, so a check the reader starts meanwhile takes over and this
// wait ends without a word. If the wait runs out, the notice comes back from the engine's current state.
let reconnectAttempt = 0;

async function reconnectLocalConnection() {
  const attempt = ++reconnectAttempt;
  let current = true;
  paintLocalConnectionStatus('checking');
  const ready = await waitForEngine(async () => {
    const result = await runLocalConnectionProbe({ fresh: true });
    current = result.current;
    if (current && result.status !== LOCAL_SERVER_STATUS.READY) paintLocalConnectionStatus('checking');
    return result.status;
  }, { isCurrent: () => current && attempt === reconnectAttempt });
  if (attempt !== reconnectAttempt || !current) return;
  if (!ready) {
    void refreshLocalConnection();
    return;
  }
  notify('#local-connection-report', 'The local app connection is ready.', 'ok');
  // Decision 14: using Reconnect is the one time a declined startup question is asked again.
  void askStartupConsentAgain();
}

async function reportBundledLoadFailure({
  report, failure, key, subject, retry, retryWhenReady = false, isCurrent = () => true,
}) {
  const result = await runLocalConnectionProbe();
  if (!isCurrent()) return false;
  const retryLabel = key === CATALOG_LOAD ? 'Try loading list names again' : 'Try again';
  if (!result.current || result.status === LOCAL_SERVER_STATUS.READY) {
    notify(report, failure, 'error', key,
      key === CATALOG_LOAD || retryWhenReady ? localRecoveryAction(retryLabel, key, retry) : null);
    return false;
  }
  notify(
    report,
    `The local app connection is not available, so ${subject} could not be loaded. ${LOCAL_CONNECTION_STEPS}`,
    'warn',
    key,
    localRecoveryAction(retryLabel, key, retry),
  );
  return true;
}

async function checkHealth() {
  const pill = $('#api-status');
  pill.hidden = false;
  pill.className = 'pill pill-muted';
  pill.textContent = 'Checking comic search';
  try {
    const h = await api.health();
    pill.className = 'pill pill-ok';
    pill.textContent = healthLabel(h);
    announceState('api', 'ok', 'Comic search is working again.');
  } catch {
    pill.className = 'pill pill-warn';
    pill.textContent = 'Comic search is offline. Your lists and progress still work.';
    announceState('api', 'down', 'Comic search is offline. Your lists and reading progress still work.');
  }
}

// The count is how many comic records the search service holds, as it reports them; it says nothing
// about where a comic can be read. A service that answers without a count read "0 comics" while
// working, so a missing or zero count says the search is ready instead.
export function healthLabel(health) {
  const n = Number(health?.issue_count);
  if (!Number.isFinite(n) || n <= 0) return 'Comic search is ready';
  return `${n.toLocaleString()} comic${n === 1 ? '' : 's'}`;
}

// A backoff is worth hearing. The same backoff four hundred times is not.
//
// Measured in Edge on 2026-08-15 against a service stubbed to answer 503: one request announced
// four waits and the first two were both "Waiting 1 seconds", because backoff() draws attempt 0
// from [500, 1000) and attempt 1 from [1000, 2000) and both round to 1. That is one request.
// attempt resets to 0 on every get() and the hydrator continues past a failed lookup rather than
// stopping, so a 219-issue order against a service that never answers reaches 876 announcements
// drawn from eight distinct sentences.
//
// So the repeat cannot be bounded by the retry chain, which is four long and starts again on the
// next issue, and it cannot be bounded by queue depth either: the hydrator awaits one issue at a
// time, so depth returns to zero between every pair of requests and anything edged on that would
// reset 219 times. What separates "still stalled" from "stalled again" is an answer from the
// service, which is why api.js reports one and this is the only thing that clears the memory.
//
// A set rather than the last-value guard stateAnnouncer uses, because the waits inside one stall
// are not monotonic. Attempt 1 can draw one second after attempt 0 drew one, and the first
// attempt of the next request draws from [500, 1000) again after the last one drew eight seconds,
// so a guard that only remembers the previous wait lets the repeat through in both directions.
export function backoffAnnouncer(speak) {
  const said = new Set();
  return (s) => {
    if (s?.kind === 'ok') {
      said.clear();
      return false;
    }
    if (s?.kind !== 'backoff') return false;
    const secs = Math.round(s.ms / 1000);
    if (said.has(secs)) return false;
    said.add(secs);
    speak(`Comic search is busy. Waiting ${secs} second${secs === 1 ? '' : 's'}.`);
    return true;
  };
}

const announceBackoff = backoffAnnouncer(announce);

function onApiStatus(s) {
  announceBackoff(s);
  renderQueue();
}

// Deliberately not announced and not a live region. The hydrator awaits one issue at a time, so
// the queue empties between every pair of requests: a 219-issue order crosses the empty boundary
// 219 times, and anything edge-triggered here would speak on each crossing. What a reader needs
// from a run is its start and its end, and #hydration-status carries both. The one queue
// condition worth hearing is a backoff, which onApiStatus hands to the announcer above.
function renderQueue() {
  const pill = $('#queue-status');
  const depth = limiter.depth;
  pill.hidden = depth === 0;
  pill.textContent = depth ? `${depth} request${depth === 1 ? '' : 's'} queued` : '';
}

// The raw error stays reachable under Show details wherever a reason is shown with it.
export function friendly(err) {
  if (err?.name === 'AbortError') return 'Cancelled.';
  if (err?.status === 404) return 'Comic search has no record of this comic.';
  if (err?.transient) return 'Comic search is busy. Try again in a moment.';
  if (err instanceof TypeError) return "Can't reach comic search. Check your connection. Your saved lists still work.";
  return 'Something went wrong with comic search.';
}

let publishingCategoryGeneration = 0;

// Critic's Picks narrows by one character or team and by its own search. Both live here rather
// than in the catalog's filter state, so choosing Hulk on this page never narrows another page.
const CRITICS_PICKS_ROUTE = 'critics-picks';
const criticPicks = { name: '', query: '', picker: null, input: null, root: null };

function criticPicksControls() {
  if (criticPicks.root) return criticPicks.root;
  const rerender = () => void renderPublishingCategory(CRITICS_PICKS_ROUTE);
  criticPicks.picker = createFilterSelect({
    el, id: `${CRITICS_PICKS_ROUTE}-name`, label: 'Character or team',
    onChange: (value) => { criticPicks.name = value; rerender(); },
  });
  criticPicks.input = el('input', {
    id: `${CRITICS_PICKS_ROUTE}-q`, type: 'search', autocomplete: 'off', spellcheck: 'false',
    oninput: () => { criticPicks.query = criticPicks.input.value.trim(); rerender(); },
  });
  const field = el('div', { class: 'field-row' }, [criticPicks.input]);
  attachClearButton({ el, input: criticPicks.input });
  criticPicks.root = el('div', { class: 'mcu-prep-controls critics-picks-controls' }, [
    el('form', { class: 'stack mcu-prep-search', role: 'search', onsubmit: (event) => event.preventDefault() }, [
      el('label', { for: criticPicks.input.id, text: "Search Critic's Picks" }),
      field,
    ]),
    criticPicks.picker.root,
  ]);
  return criticPicks.root;
}

// Options come from the bundled lists each time, so a pick added later is offered without an edit
// here, and a choice that stops being offered falls back to every character and team.
function narrowCriticPicks(stories, lists) {
  criticPicks.name = criticPicks.picker.setOptions([
    { value: '', text: 'All characters and teams' },
    ...criticPickNameOptions(lists).map(({ name, count }) => ({ value: name, text: `${name} (${count})` })),
  ], criticPicks.name);
  if (!criticPicks.name && !criticPicks.query) return stories;
  return stories
    .map((story) => ({
      ...story,
      lists: searchCatalog(filterByCriticPickName(story.lists, criticPicks.name), criticPicks.query),
    }))
    .filter((story) => story.lists.length);
}

// Category panels are generated from the same registry the router reads. Repeating twelve hidden
// sections in the document would create a second list of routes, headings and ids that could drift
// while still leaving every individual panel looking valid.
function ensurePublishingViews() {
  const root = $('#main .wrap');
  for (const category of generatedCategoryByRoute.values()) {
    if ($(`#view-${category.route}`)) continue;
    const linksBox = category.libraryLinkFilter === false ? null : el('div', { id: `${category.route}-links`, class: 'link-filter', hidden: true });
    // Genres keeps Genre and Tone in view and puts Library links behind More filters, the way the
    // Timeline keeps its Filters (owner, 2026-12-29). "On" stays visible while a choice narrows the
    // page, so a closed summary never hides that the page is filtered.
    const linksPlace = category.route === 'genres' && linksBox ? el('details', {
      id: 'genres-more-filters',
      class: 'field-disclosure action-disclosure timeline-filter-panel',
    }, [
      el('summary', {}, ['More filters ', el('span', { id: 'genres-more-filters-on', class: 'badge', hidden: true, text: 'On' })]),
      linksBox,
    ]) : linksBox;
    root.insertBefore(el('section', {
      id: `view-${category.route}`,
      class: 'view view-wide publishing-view',
      hidden: true,
      'aria-labelledby': `${category.route}-h`,
    }, [
      el('div', { class: 'head' }, [
        el('div', { class: 'head-left' }, [
          // Genres is the one generated page named by a common noun; the rest are names (owner, 2026-12-28).
          el('h1', { id: `${category.route}-h`, text: `Browse ${category.key === 'genres' ? 'genres' : category.heading}` }),
          el('p', { class: 'sub publishing-description', text: category.description }),
          // The owner read the visible range, count and highlight row as controls that did nothing
          // (#1297), so the page says what it holds in one line. The count stays as a hidden polite
          // status, because filtering on MCU Prep and Genres still announces its result through it.
          el('span', {
            id: `${category.route}-count`,
            class: 'publishing-count visually-hidden',
            role: 'status',
            text: 'Loading Reading Lists',
          }),
        ]),
      ]),
      el('div', { id: `${category.route}-report`, class: 'report' }),
      ...(category.route === 'marvel-on-screen' ? [mcuPrepView.controls()] : []),
      ...(category.route === 'genres' ? [storyTypesView.controls()] : []),
      ...(category.route === CRITICS_PICKS_ROUTE ? [criticPicksControls()] : []),
      ...(category.kind === 'publishing-index' ? [] : [el('section', {
        id: `${category.route}-categories`,
        class: 'publishing-periods',
        hidden: true,
        'aria-labelledby': `${category.route}-categories-h`,
      }, [
        el('div', { class: 'sec-h' }, el('h2', { id: `${category.route}-categories-h`, text: 'Choose a period' })),
        el('ul', { id: `${category.route}-category-list`, class: 'home-paths home-paths-secondary' }),
      ])]),
      linksPlace,
      el('div', { id: `${category.route}-navigation` }),
      el('div', { id: `${category.route}-results`, class: 'results' }),
    ]), $('.app-footer'));
    if (category.kind !== 'publishing-index' && linksBox) {
      libraryLinkFilter.mount(category.route, linksBox, {
        always: category.route === LIBRARY_LINKS_ROUTE,
        onChange: () => void renderPublishingCategory(category.route),
      });
    }
  }
}

function renderLibraryHub() {
  const yours = $('#library-yours');
  savedLists.render(yours, $('#library-yours-list'), { ids: listHistory.activeIds(store.state), shelf: 'library' });
  $('#library-empty').hidden = store.state.listOrder.length !== 0;
  const empty = store.state.listOrder.length === 0;
  // The empty state's Browse is the one filled button, so New empty list steps back to outlined
  // until there is a list.
  $('#btn-new-list').classList.toggle('primary', !empty);
  $('#btn-new-list').classList.toggle('btn-g', empty);
  const shown = libraryShortcutsWithContent(store.state, listHistory.counts(store.state)?.completed ?? null);
  for (const section of document.querySelectorAll('#library-reading, #library-tools')) {
    let any = false;
    for (const tile of section.querySelectorAll('.search-hub-card')) {
      tile.hidden = !shown.has(tile.dataset.view);
      any ||= !tile.hidden;
    }
    section.hidden = !any;
  }
  ratedView.renderShelf();
}

function renderPublishingIndex(category, allStories) {
  const box = $(`#${category.route}-results`);
  const { count, earlier, modern, modernChildren } = publishingAgeGroups(allStories);
  $(`#${category.route}-count`).textContent = `${count} ${count === 1 ? 'Reading List' : 'Reading Lists'}`;
  box.replaceChildren();
  box.append(el('p', {
    class: 'rail-hint',
    text: 'Choose a period, or follow the Modern Timeline for a guided route.',
  }));
  if (count === 0) {
    box.append(el('p', { class: 'rail-hint publishing-empty', text: 'No Reading Lists are published by age yet.' }));
    return;
  }
  if (earlier.length) box.append(el('section', {
    id: 'marvel-ages-earlier',
    class: 'publishing-periods marvel-ages-group',
    'aria-labelledby': 'marvel-ages-earlier-h',
  }, [
    el('div', { class: 'sec-h' }, el('h2', { id: 'marvel-ages-earlier-h', text: 'Earlier Marvel' })),
    el('ul', { id: 'marvel-ages-earlier-list', class: 'home-paths home-paths-secondary' }, earlier.map((child) => homeView.categoryTile({ ...child, tier: 'secondary' }))),
  ]));
  if (modern) {
    const aggregateLabel = labelledName('Browse all Modern Age Reading Lists', `${modern.label}, ${modern.count} Reading Lists`);
    box.append(el('section', {
      id: 'marvel-ages-modern',
      class: 'publishing-periods marvel-ages-group',
      'aria-labelledby': 'marvel-ages-modern-h',
    }, [
      el('div', { class: 'sec-h' }, [
        el('h2', { id: 'marvel-ages-modern-h', text: 'Modern Age' }),
        el('a', {
          id: 'marvel-ages-modern-all',
          href: formatRoute({ view: 'age-modern' }),
          class: 'quiet',
          text: 'Browse all Modern Age Reading Lists',
          'aria-label': aggregateLabel,
          onclick: (event) => {
            if (!isPlainNavigation(event)) return;
            event.preventDefault();
            showView('age-modern', { push: true });
          },
        }),
      ]),
      el('ul', { id: 'marvel-ages-modern-list', class: 'home-paths home-paths-secondary' }, modernChildren.map((child) => homeView.categoryTile({ ...child, tier: 'secondary' }))),
    ]));
  }
}

async function renderPublishingCategory(route, { isCurrent = () => view === route } = {}) {
  const category = generatedCategoryByRoute.get(route);
  if (!category || !isCurrent()) return;
  const generation = ++publishingCategoryGeneration;
  const current = () => generation === publishingCategoryGeneration && isCurrent();
  const box = $(`#${route}-results`);
  const navigation = $(`#${route}-navigation`);
  navigation.replaceChildren();
  const periods = $(`#${route}-categories`);
  const periodList = $(`#${route}-category-list`);
  box.replaceChildren(el('p', {
    class: 'rail-hint',
    'aria-hidden': 'true',
    text: 'Loading Reading Lists…',
  }));
  if (periods) periods.hidden = true;
  if (periodList) periodList.replaceChildren();
  clearNotice(CATALOG_LOAD);

  let catalog;
  try {
    catalog = await loadCatalog();
  } catch (err) {
    if (!current()) return;
    box.replaceChildren();
    await reportBundledLoadFailure({
      report: `#${route}-report`,
      failure: `The catalog could not be loaded: ${err.message}. Your lists are unchanged.`,
      key: CATALOG_LOAD,
      subject: 'the catalog',
      retry: () => renderPublishingCategory(route),
      isCurrent: current,
    });
    return;
  }

  if (!current()) return;
  const linksBox = $(`#${route}-links`);
  const showLinks = (shown) => {
    if (!linksBox) return;
    linksBox.hidden = !shown;
    if (shown) libraryLinkFilter.paint(route);
    const on = $(`#${route}-more-filters-on`);
    if (on) on.hidden = libraryLinkFilter.current(route).coverage === 'off';
  };
  showLinks(route === 'marvel-on-screen' || route === 'genres');
  if (route === 'marvel-on-screen') {
    await mcuPrepView.render(catalog, { isCurrent: current });
    return;
  }
  if (route === 'genres') {
    storyTypesView.render(catalog, { isCurrent: current });
    return;
  }
  const allStories = catalogEntries(catalog.lists);
  if (category.kind === 'publishing-index') showLinks(false);
  if (category.kind === 'publishing-index') {
    renderPublishingIndex(category, allStories);
    return;
  }
  if (PUBLISHING_CATEGORIES.some((candidate) => candidate.route === route)) {
    box.before(el('p', {
      class: 'rail-hint publishing-scope',
      text: 'Lists begin in this period and may continue beyond it.',
    }));
    for (const old of [...box.parentElement.querySelectorAll('.publishing-scope')].slice(0, -1)) old.remove();
  }
  catalogPresentation.ensureSetupGuideFeature(catalog.lists, route, modernTimelineFeaturedCard);
  const inCategory = typeof category.select === 'function'
    ? category.select(allStories)
    : publishingCategoryStories(allStories, category.key);
  const narrower = linkNarrower(linksBox ? libraryLinkFilter.current(route) : null);
  const picked = route === CRITICS_PICKS_ROUTE ? narrowCriticPicks(inCategory, catalog.lists) : inCategory;
  const stories = picked.filter(narrower.keep);
  const count = stories.reduce((total, story) => total + story.lists.length, 0);
  const countText = `${count} ${count === 1 ? 'Reading List' : 'Reading Lists'}${narrower.narrowing}`;

  const children = availablePublishingCategories(allStories, category.key);
  const isPublishingCategory = PUBLISHING_CATEGORIES.some(
    (candidate) => candidate.key === category.key && candidate.route === category.route,
  );
  if (isPublishingCategory && !isPublishingCategoryLeaf(category)) {
    // The period chooser never filters its tiles, so its count stays the unnarrowed one.
    const all = inCategory.reduce((total, story) => total + story.lists.length, 0);
    $(`#${route}-count`).textContent = `${all} ${all === 1 ? 'Reading List' : 'Reading Lists'}`;
    showLinks(false);
    box.replaceChildren(el('p', {
      class: 'rail-hint',
      text: 'Choose a period, or follow the Modern Timeline for a guided route.',
    }));
    periodList.replaceChildren(...children.map((child) => homeView.categoryTile({
      ...child,
      tier: 'secondary',
    })));
    periods.hidden = false;
    return;
  }

  box.replaceChildren();
  $(`#${route}-count`).textContent = countText;
  showLinks(route === LIBRARY_LINKS_ROUTE || inCategory.length > 0);
  if (!stories.length && route === CRITICS_PICKS_ROUTE && inCategory.length) {
    box.append(el('p', {
      class: 'rail-hint publishing-empty',
      text: criticPicks.query
        ? `No Reading Lists match “${criticPicks.query}” in ${category.heading}.`
        : "No Critic's Picks feature this character or team.",
    }));
    return;
  }
  if (!stories.length) {
    if (narrower.linking && (route === LIBRARY_LINKS_ROUTE || inCategory.length)) {
      box.append(el('p', {
        class: 'rail-hint publishing-empty',
        text: `No Reading Lists in ${category.heading}${narrower.narrowing}.`,
      }));
      return;
    }
    box.append(el('p', {
      class: 'rail-hint publishing-empty',
      text: isPublishingCategory ? 'No lists for this period yet.' : `No Reading Lists in ${category.heading}.`,
    }));
    if (isPublishingCategory) box.append(el('a', {
      class: 'btn btn-g',
      href: formatRoute({ view: 'marvel-ages' }),
      text: 'Choose another Marvel Age',
      onclick: (event) => {
        if (!isPlainNavigation(event)) return;
        event.preventDefault();
        showView('marvel-ages', { push: true });
      },
    }));
    return;
  }

  if (isPublishingCategoryLeaf(category)) {
    const years = timelineYears(stories);
    catalogPresentation.renderTimelineSections(box, [{
      ...category, stories, from: years[0].year, to: years[years.length - 1].year,
    }], {
      idPrefix: route, showEmptyYears: !narrower.linking, sectionBlurb: false,
      cardOptions: {
        surface: route,
        report: `#${route}-report`,
        linkText: narrower.linkText,
      },
    });
    const cards = [...box.querySelectorAll('.catalog-card')];
    if (cards.length > 12) navigation.replaceChildren(createCollectionNavigation({
      el,
      id: `${route}-jump`,
      label: 'Jump to Reading List',
      entries: cards.map((card) => ({
        id: card.dataset.story,
        name: card.querySelector('.catalog-card-title').textContent,
      })),
      isCurrent: () => current() && box.isConnected,
      getTarget: (id) => {
        const card = cards.find((candidate) => candidate.dataset.story === id);
        const target = card.querySelector('.catalog-card-title');
        if (target) target.setAttribute('tabindex', '-1');
        return target;
      },
    }));
    return;
  }
  const grid = el('div', { class: 'catalog-grid publishing-grid' });
  for (const story of stories) {
    grid.append(catalogPresentation.catalogCard(story, {
      surface: route, report: `#${route}-report`, level: 'h2', linkText: narrower.linkText,
    }));
  }
  box.append(grid);
}

// ------------------------------------------------------------------ render

function renderAll() {
  renderRail();
  readingView.render();
  listRevisions.render();
  readingOrderSwitch.render();
  completionView.render();
  homeView.render();
  renderLibraryHub();
  progressView.render();
  libraryView.render();
  if (view === 'library-rated') ratedView.renderBrowser();
  catalogView.refreshProgress();
  renderQueue();
  addView.renderDestination();
  readerLinkView.refresh();
  issueView.refreshReader();
  issueRatingView.refresh();
  // Kept in renderAll so the banner cannot go stale. In particular a successful restore
  // clears the block, and leaving the banner up would push the user toward "Start fresh",
  // which would then wipe the backup they had just restored.
  $('#list-revision-uncertain-banner').hidden = !isListRevisionVerificationPaused(store, { uncertainOnly: true });
  const paused = $('#reader-save-paused');
  // A permanent loss is explained by the recovery panel, so only a failure reopening can fix shows
  // the reopen advice here.
  paused.hidden = !store.saveUncertain && (!store.detailsUnavailable || store.detailsLost);
  paused.textContent = paused.hidden ? '' : store.saveUncertain ? store.blockedReason : DETAILS_UNAVAILABLE;
  $('#btn-export-json').disabled = store.detailsUnavailable || store.saveUncertain;
  recoveryView.render();
  dataView.renderRestoreOffer();
  renderBreadcrumbs();
  // The active list changes at more than a dozen places that never navigate, among them
  // duplicating a list and restoring a backup. This is the one point every one of them passes
  // through, so syncing here is what stops the address naming a list that is no longer on screen.
  // It replaces rather than pushes, so none of them can put an entry in front of Back.
  syncHash();
}

// ------------------------------------------------------------------ boot

// Everything above defines; this does. Keeping the two apart is what lets the module be
// imported at all: evaluating it used to run the whole sequence below, so a test that wanted
// one render function got a booting application instead, and in Node it got a ReferenceError
// before that. src/js/app.js is the entry the page loads, and calling boot() is all it does.
//
// Still last in the file, and still for the original reason. Booting from the top would run
// before the module's `let` bindings are initialised, and reading one of those from inside a
// boot call is a ReferenceError rather than an undefined, because the temporal dead zone does
// not hoist the way function declarations do.
export function boot() {
  watchNoticeOverflow(document);
  navigationPosition = createNavigationPosition({ window, document, history });
  // The marker alone decides, synchronously, whether saving starts paused; the tab lock is requested
  // here and answered a few milliseconds after this function returns. Nothing waits for it to draw,
  // but nothing can be operated before it either, because no change could be saved yet.
  completeRestore.start();
  const shell = $('#shell');
  if (shell && completeRestore.state.phase === 'pending') {
    shell.inert = true;
    void completeRestore.settled.then(() => { shell.inert = false; });
  }
  setInterval(renderQueue, 1000);

  progressView.wire();
  store.load();
  applyCoversSetting();
  applyThemeSetting();
  applyReadingShortcutSetting();
  ensurePublishingViews();
  // Inside the shell, so it is inert with everything else while a restore is still settling.
  (shell ?? document.body).append(createReturnToTop({ el, focusHeading: () => focusViewHeading(view) }).button);
  $('#explore-nav').append(...exploreItems({ el, createIcon: uiIcon, sections: exploreSections(HOME_CATEGORIES) }));
  wireSidebar();
  wireNav();
  readingView.wireShortcuts();
  issueView.wire();
  issueRatingView.wire();
  readerLinkView.wire();
  globalThis.addEventListener('pagehide', () => readerLinkView.clearDocument());
  addView.wire();
  wireSeriesCredits();
  $('#search-q').addEventListener('input', (event) => void searchListsView.update(event.target.value));
  $('#form-search').addEventListener('submit', (event) => {
    event.preventDefault();
    searchListsView.submit($('#search-q').value);
  });
  for (const tile of document.querySelectorAll('#search-browse [data-scope-tile]')) {
    tile.addEventListener('click', () => searchListsView.startScope(tile.dataset.scopeTile, $('#search-q')));
  }
  universeView.wire();
  $('#search-lists-more').addEventListener('click', () => void searchListsView.showMore('lists'));
  $('#search-universes-more').addEventListener('click', () => void searchListsView.showMore('universes'));
  $('#search-series-more').addEventListener('click', () => void searchListsView.showMore('series'));
  $('#search-creators-more').addEventListener('click', () => void searchListsView.showMore('creators'));
  $('#search-comics-more').addEventListener('click', () => searchListsView.setScope('comics'));
  dataView.wire();
  completeBackupView.wire();
  cloudBackupView.wire();
  completeRestore.subscribe(renderCompleteRestore);
  renderCompleteRestore(completeRestore.state);
  recoveryView.wire();
  readingView.wire();
  listRevisions.wire();
  readingOrderSwitch.wire();
  $('#order-desc').addEventListener('toggle', rememberAbout);
  for (const shelf of CATALOG_SHELVES) {
    if (VIEWS.includes(shelf.key)) catalogView.wire(shelf.key);
  }
  homeView.wire();
  let readerDayTimer;
  const refreshReaderDestinations = () => {
    readingView.refreshReader();
    homeView.refreshReader();
    issueView.refreshReader();
    readerLinkView.refresh();
    clearTimeout(readerDayTimer);
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    readerDayTimer = setTimeout(refreshReaderDestinations, next.getTime() - now.getTime() + 10);
  };
  globalThis.addEventListener('focus', refreshReaderDestinations);
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || store.blocked) return;
    await readingStorage.open();
    try {
      readingStorage.getItem(STATE_KEY);
    } catch (error) {
      if (error?.name !== 'SavedDetailsError') {
        console.warn(error);
        return;
      }
      store.load();
      renderAll();
    }
  });
  refreshReaderDestinations();
  homeUpdatesView.wire();
  const aboutWhatsNew = $('#about-whats-new');
  aboutWhatsNew.hidden = !homeUpdatesView.available();
  aboutWhatsNew.addEventListener('click', () => {
    navigateTo('home');
    homeUpdatesView.open();
  });
  previewView.wire();
  wireAsk();
  cloudSyncPrompt.wire();
  const markCloudActivity = () => { cloudActivity = true; cloudBackup.markActivity(); };
  document.addEventListener('pointerdown', markCloudActivity, { capture: true, passive: true });
  document.addEventListener('keydown', markCloudActivity, { capture: true });
  wirePressFeedback({ document, window });
  for (const dialog of document.querySelectorAll('dialog.ask, dialog.preview')) holdDialogEdges(dialog);
  completionView.wire();
  listHistory.load();
  renderAll();
  // A fresh launch, which is an address naming no view, starts on Home whether or not a list is
  // active. Resuming the active list sent the owner to a list untouched for weeks, and Home already
  // offers that list under Continue reading. An address that names a view wins, which is what makes
  // a bookmark, a shared link and a reload land where they say they will; every view writes one, and
  // a return from the reader or another app keeps the page as it was. focus:false either way, so
  // arriving at the page never takes focus off the document the reader has not started using yet.
  const bootRoute = parseRoute(location.hash);
  const startRoute = ({ keepList = false } = {}) => {
    // The address bar is now allowed to be written, but not before: renderAll has just run once, and
    // an ungated sync inside it would have overwritten the incoming hash before it was read.
    routeReady = true;
    acknowledgedHash = location.hash;
    const aboutTraversal = typeof history.state?.aboutOpen === 'boolean';
    if (bootRoute) applyRoute(bootRoute, { focus: false, filterIfAbsent: readingView.currentFilter(), aboutTraversal, keepList });
    else showView('home', { focus: false, aboutTraversal });
    // A followed path also carries the active list. Startup cleanup no longer redraws identical data.
    if (bootRoute?.view === 'catalog' && bootRoute.pathId && !bootRoute.listId) syncHash();
  };
  // An address naming a list other than the active one saves that choice, so it waits for the startup
  // check like every other automatic write, with the address left exactly as it arrived until then. A
  // start that may not rewrite saved data shows the page without saving the choice.
  const choosesList = Boolean(bootRoute?.listId) && bootRoute.listId !== activeListId()
    && Object.hasOwn(store.state.lists, bootRoute.listId);
  if (choosesList && completeRestore.state.phase === 'pending') {
    // A page that has to reload because another tab changed saved data writes nothing first.
    void completeRestore.checkedAtStart().then(() => {
      if (!completeRestore.state.reloading) startRoute({ keepList: !completeRestore.mayRewriteAtStart() });
    });
  } else startRoute();
  // #1601: saved comics move to this release's identities once saving is open, before cloud backup
  // compares anything. The deferred journal read, after the first render, comes first, so a retained
  // restore is judged on the bytes it left; a restore that is about to reload writes nothing.
  const startupMove = reconcileAtStart(completeRestore, store);
  // Cloud backup goes on only where this browser already agreed, once saving is open and the page is
  // idle, so its first comparison is never part of the first render (#810).
  void startupMove.finally(() => whenIdle(() => cloudBackup.resume()));
  const restoreNotice = takeRestoreNotice();
  if (restoreNotice) notify('#complete-backup-report', restoreNotice, 'ok');

  // Back and Forward arrive here, as does anyone editing the address by hand. A hash that is not one
  // of ours is left entirely alone: index.html ships a skip link to #main, and answering that with a
  // view change would throw a keyboard user somewhere they did not ask to go.
  //
  // Focus does move here, unlike at boot, because a Back press is a navigation the reader made. A
  // screen reader that is told nothing after it has no way to know the page changed under it.
  let aboutTraversalHash = null;
  window.addEventListener('hashchange', () => {
    const aboutTraversal = aboutTraversalHash === location.hash;
    aboutTraversalHash = null;
    acknowledgedHash = location.hash;
    const route = parseRoute(location.hash);
    if (route) {
      navigationPosition.beginRestore();
      applyRoute(route, { focus: true, filterIfAbsent: DEFAULT_FILTER, aboutTraversal });
      if (history.state?.readingPosition && !history.state?.issueFocusOpener && !history.state?.pathStopOpener
        && !history.state?.sectionalGuideOpener && !history.state?.issueGuideOpener) navigationPosition.restore();
      else navigationPosition.cancel();
    } else navigationPosition.cancel();
  });
  window.addEventListener('popstate', (event) => {
    // New fragment destinations have no About metadata. Only a recorded history entry
    // restores its disclosure; global scroll restoration keeps its existing behavior.
    aboutTraversalHash = typeof event.state?.aboutOpen === 'boolean' ? location.hash : null;
    navigationPosition.beginRestore();
  });
  let scrollCapture = null;
  window.addEventListener('scroll', () => {
    window.clearTimeout(scrollCapture);
    scrollCapture = window.setTimeout(() => {
      if (routeReady && location.hash === acknowledgedHash && parseRoute(location.hash)) navigationPosition.capture();
    }, 500);
  }, { passive: true });
  if (isCblSource(importDraft.draft?.rawText)) {
    $('#api-status').hidden = true;
  } else checkHealth();
  void refreshLocalConnection();
  refreshCacheUsage();
  // After the first render, because it is slow, it is not urgent, and nothing on screen waits on it.
  void runCachePurge().catch((err) => {
    notify(
      '#cache-report',
      `Cache cleanup could not be completed (${err?.message ?? err}). The app will try again next time.`,
      'error',
    );
  });
  // Here rather than in the page's entry file, because the Android and iOS apps call boot() from
  // entry files of their own, and 5.4.0 saved this setting on all three.
  removeRetiredDeviceKeys(globalThis.localStorage);

  // Nothing reports store.lastError here. Every writer of it calls onChange in the same step, and
  // that callback already notifies #save-report, so a line here can only repeat what is on screen.
  // Measured in Edge with a route write failing during boot: 2 writes of the identical string into
  // a region that is role="alert" aria-live="assertive". It read as a backstop while a failed load
  // also set lastError, and that stopped being true when the reason moved to its own slot.

  // Reported after the first render, because a notice placed before there is a view to place it in
  // has nowhere to go. #app-report follows the reader between views, unlike the settings pane this
  // value is edited in, which is only seen by someone who already went looking for it.
  //
  // The launch page reads the same stored value and refuses it too, but it has no default to fall
  // back on and no reason to invent one, so it skips the lookup and sends the tab to marvel.com.
  // That degradation is named here because it happens in a tab this app does not control, where
  // nothing would otherwise explain it.
  if (settings.rejectedApiBase) {
    notify(
      '#app-report',
      'Recap Page is using the default address for comic details. You can change it in Backup & settings.',
      'warn',
      API_BASE_REJECTED,
    );
  }

  // Written once at startup rather than from renderAll, because neither number can change
  // while the page is open, and a bug report needs them to be there whether or not the user
  // has touched anything.
  $('#about-version').textContent = APP_VERSION;
  $('#about-schema').textContent = String(SCHEMA_VERSION);
}

// ------------------------------------------------------------------ library and progress bands

// The cap and its counter are shared by both library sub-views and the progress view. A const at
// the end of the module is not hoisted, but it is only read inside functions that run long after
// the module has finished evaluating, so it may live here beside the functions that read it.
//
// 120 is a page a reader can scan without the list itself becoming the work. Below it nothing is
// held back and no control appears; above it the list is sliced and a show-more button reveals the
// next 120, so a several-hundred issue read history opens instantly rather than laying out at once.
const LIBRARY_CAP = 120;

// A cell's figure is a count unless it is already a phrase, as the progress band's "read of
// tracked" cell is, so a number is given its thousands separator and a string is left alone.
function summaryBand(cells) {
  return el('div', { class: 'sumbar' }, cells.map((cell) => el('div', { class: 'sumcell' }, [
    el('div', { class: 'sumfig', text: typeof cell.figure === 'number' ? cell.figure.toLocaleString() : String(cell.figure) }),
    el('div', { class: 'sumlab', text: cell.label }),
  ])));
}

// Carries tabindex="-1" so it can take focus when the last show-more press removes the button that
// had it. It is the honest landing: the reader was expanding the list and this line reports the
// result of that, whereas the summary band above counts something they were not acting on.
function shownLine(shown, total) {
  return el('p', {
    class: 'rail-hint',
    tabindex: '-1',
    text: `Showing ${shown.toLocaleString()} of ${total.toLocaleString()}.`,
  });
}

// The act and key pair is what restoreFocus matches on, so a button that survives its own press is
// re-focused in the rebuilt DOM rather than dropping focus to the body. rerender is passed in so
// the one builder serves both views, each re-rendering itself.
function moreButton(key, rest, rerender, shownByKey) {
  return el('button', {
    type: 'button',
    class: 'btn btn-g',
    dataset: { act: 'more', key },
    text: `Show ${Math.min(LIBRARY_CAP, rest).toLocaleString()} more`,
    onclick: () => {
      shownByKey.set(key, (shownByKey.get(key) ?? LIBRARY_CAP) + LIBRARY_CAP);
      rerender();
    },
  });
}

// A real h2 under the view's h1, so the screen-reader outline gains a level rather than losing one.
// The count sits in its own span so the label stays a plain heading a reader can jump between.
function groupSection(group, renderRow) {
  return el('section', { class: 'lgroup' }, [
    el('h2', { class: 'lgroup-h' }, [
      group.label,
      ' ',
      el('span', { class: 'lgroup-n', text: String(group.rows.length) }),
    ]),
    ...group.rows.map(renderRow),
  ]);
}
function ensureAddList(name) {
  let id = activeListId();
  if (!id) {
    const created = store.update((state) => createList(state, { name }));
    if (!store.lastUpdateOk) return { listId: null, ok: false };
    id = created.listOrder[created.listOrder.length - 1];
    store.update((state) => setActive(state, id));
    if (!store.lastUpdateOk) return { listId: id, ok: false };
  }
  return { listId: id, ok: true };
}

const addView = createAddView({
  $,
  announce,
  askConfirm,
  askSyncChoice,
  el,
  ensureList: ensureAddList,
  friendly,
  getActiveListId: activeListId,
  getState: () => store.state,
  hydrate: (listId) => hydrator.start(listId),
  issueFocusAnchor,
  importDraft,
  lookupManual: lookupIssue,
  notify,
  onNonEmptyListSave: recordNonEmptyListSave,
  onSeriesSearch: () => {
    if (!routedSeriesRoute) return;
    clearRoutedSeries();
    syncHash();
  },
  reportBundledLoadFailure,
  saveSelection: (items, destination) => persistSearchSelection(
    store,
    items,
    destination,
    recordNonEmptyListSave,
  ),
  search: {
    catalogLists: async () => (await loadCatalog()).lists,
    cblService: {
      get baseUrl() { return api.baseUrl; },
      searchCblIssues: (query, options) => api.searchCblIssues(query, options),
    },
    cblIssues: async (query, options) => {
      const service = api;
      const reply = await service.searchCblIssues(query, options);
      if (api !== service) throw new DOMException('CBL lookup service changed.', 'AbortError');
      return reply;
    },
    creatorIssues: (id, options) => api.creatorIssues(id, options),
    creators: (query, options) => api.searchCreators(query, options),
    issues: (query, options) => api.searchIssues(query, options),
    nameIndex: (kind) => api.nameIndex(kind),
    series: (query, options) => api.searchSeries(query, options),
    seriesIssues: (id, options) => api.seriesIssues(id, options),
  },
  seriesUniverseLines: (seriesId) => catalogPresentation.seriesUniverseLines(seriesId),
  showView,
  updateState: (updater) => store.updatePrepared(updater),
  warmNameIndex: (kind) => api.warmNameIndex(kind),
  withSaveEducation,
  comicThumb: (issue) => searchCover(coverUrl(issue, 'portrait_medium')),
  onComicStatus: (status) => searchListsView.comicStatus(status),
  canReportComicStatus: (status) => ['add', 'add-search'].includes(view) && searchListsView.canReportComicStatus(status),
  noticeEl,
});

// Wired from boot() rather than at import: tests import this module with no document to query.
function wireSeriesCredits() {
  const host = $('#series-credits');
  if (!host) return;
  createSeriesCreditsPanel({
    host,
    el,
    announce,
    search: {
      series: (query, options) => api.searchSeries(query, options),
      seriesIssuesWithStatus: (id, options) => api.seriesIssuesWithStatus(id, options),
      cachedIssue: (id) => api.cachedIssue(id),
      issue: (id, options) => api.issue(id, options),
    },
  });
  $('#search-advanced')?.addEventListener('toggle', (event) => {
    if (event.currentTarget.open) void api.warmNameIndex('series');
  });
}

const bulkReadView = createBulkReadView({
  store,
  history: listHistory,
  canSave: () => completeRestore.writable(),
  button: () => $('#btn-mark-all-read'),
  getListId: activeListId,
  isCurrent: () => view === 'read',
  askConfirm,
  notify,
  clearNotice,
  reconcile: () => renderAll(),
  focusCurrentView: () => focusViewHeading(view),
  focusRetry: () => {
    const retry = [...document.querySelectorAll('.report button:not(.notice-dismiss)')]
      .find((control) => control.textContent === 'Try Undo again' && control.checkVisibility());
    if (retry) retry.focus();
    else focusViewHeading(view);
  },
});

const offlineContent = createOfflineContent();
const listRevisions = createListRevisions({
  $, el, getState: () => store.state, activeListId, isCurrent: () => view === 'read',
  canSave: () => completeRestore.writable() && !store.blocked && Boolean(store.storage),
  getDatasetEpoch: () => temporaryReaderLinks.epoch,
  loadCatalog, loadOrder: loadBundledOrder, askConfirm, offlineContent,
  saveRevision: (id, signature, items) => saveListRevision(store, id, signature, items),
});

const readingOrderSwitch = createReadingOrderSwitch({
  $, getState: () => store.state, activeListId, isCurrent: () => view === 'read',
  canSave: () => completeRestore.writable() && !store.blocked && Boolean(store.storage),
  getDatasetEpoch: () => temporaryReaderLinks.epoch, askConfirm,
  saveSwitch: (id, signature, order) => saveListRevision(store, id, signature, order, switchReadingOrder),
});

const readingView = createReadingView({
  $,
  history: listHistory,
  activeListId,
  announce,
  announceIfSaved,
  announceState,
  askConfirm,
  askNote,
  askText,
  clearNotice,
  detailUrl,
  el,
  fact,
  loadCatalog,
  listAttribution: (list) => catalogPresentation.attributionLine(list),
  listCriticCredit: (list) => catalogPresentation.criticCredit(list),
  listReadingNote: (list) => catalogPresentation.readingNote(list),
  listUniverseLines: (list) => catalogPresentation.listUniverseLines(list),
  focusCurrentView: () => {
    focusViewHeading(view);
    document.activeElement?.scrollIntoView({ block: 'nearest' });
  },
  getSettings: () => settings,
  getState: () => store.state,
  hydrationAnnouncement,
  isCurrent: () => view === 'read',
  isHydrationActive: () => hydrator.active,
  isStateBlocked: () => store.blocked,
  isCompleted: (state, id) => listHistory.isCompleted(state, id),
  issueFocusAnchor,
  launch: openInReader,
  notify,
  onCancelHydrate: () => hydrator.cancel(),
  onExportMarkdown: exportMarkdown,
  onExportOrder: exportReadingOrder,
  onFollowSectional: openSectionalDestination,
  onHydrate: (listId) => hydrator.start(listId),
  onMarkAllRead: () => bulkReadView.markAllRead(),
  openIssueFocus,
  paintCover,
  paintCreditedCover,
  paintHeroBackground,
  preservingFocus,
  rateIssue: (item, options) => issueRatingView.rate(item, options),
  recordDirectProgressSave,
  readerPresentation,
  renderSaveEducation,
  renderBulkRead: () => bulkReadView.render(),
  retireReaderHelp,
  saveSettings,
  seriesOnly,
  shortTitle,
  showView,
  syncHash,
  updateState: (updater) => {
    const state = store.update(updater);
    return { ok: store.lastUpdateOk, state };
  },
  withSaveEducation,
  ymd,
});

const readerLinkView = createReaderLinkView({
  elements: () => Object.fromEntries([
    'root', 'summary', 'help', 'heading',
  ].map((key) => [key, $(`#reader-link-${key}`)])),
  getState: () => store.state,
  links: temporaryReaderLinks,
  announce,
  onChange: () => {
    listRevisions.render();
    readingOrderSwitch.render();
    readingView.refreshReader();
    homeView.refreshReader();
    issueView.refreshReader();
  },
  focusFallback: () => focusViewHeading(view),
});

const issueRatingView = createIssueRatingView({
  elements: () => ({
    ...Object.fromEntries([
      'root', 'trigger', 'label', 'status', 'dialog', 'form', 'comic', 'input',
      'decrease', 'increase', 'save', 'cancel', 'remove', 'error',
    ].map((key) => [key, $(`#issue-rating-${key}`)])),
    stars: document.querySelectorAll('#issue-rating-stars label'),
    radios: document.querySelectorAll('#issue-rating-stars input'),
  }),
  getState: () => store.state,
  isBlocked: () => store.blocked,
  blockedMessage: listRevisionPauseMessage,
  saveRating: (issueId, value) => {
    store.update((state) => setIssueRating(state, issueId, value));
    return { ok: store.lastUpdateOk, error: store.lastError };
  },
  announce,
});

const ratedGuideIndex = createRatedGuideIndexLoader();
const otherGuides = createOtherGuides({
  el,
  getRoot: () => globalThis.document?.querySelector('#issue-other-guides'),
  loadIndex: ratedGuideIndex.load,
  loadCatalog,
  isSaved: (guide) => Boolean(listForCatalogId(store.state, guide.id)),
  openPreview: (id) => navigateToGuidePreview(id, { fromComic: true }),
  browseHref: formatRoute({ view: 'home', at: HOME_CARDS }),
});

const issueView = createIssueView({
  coverUrl,
  el,
  decorateResult: (result, { catalog }) => ({
    ...result,
    breadcrumbShelf: result.contextStatus === 'valid' && result.context?.kind === 'order'
      ? isOptionalGuideList(result.context.id) ? 'new-to-comics' : catalogListBrowseRoute(catalog?.lists, result.context.id)
      : null,
  }),
  elements: () => ({
    background: $('#issue-focus-bg'),
    byline: $('#issue-focus-by'),
    card: $('#issue-focus-card'),
    context: $('#issue-focus-context'),
    description: $('#issue-focus-desc'),
    facts: $('#issue-focus-facts'),
    fallback: $('#issue-focus-fb'),
    coverCredit: $('#issue-focus-credit'),
    heading: $('#issue-focus-h'),
    image: $('#issue-focus-img'),
    info: $('#btn-issue-info'),
    note: $('#issue-focus-note'),
    number: $('#issue-focus-fn'),
    read: $('#btn-issue-read'),
    readingOptions: $('#issue-reading-options'),
    readingOptionsList: $('#issue-reading-options-list'),
    readingOptionsToggle: $('#btn-issue-reading-options'),
    retry: $('#btn-issue-retry'),
    series: $('#issue-focus-fs'),
    status: $('#issue-focus-status'),
    summary: $('#btn-issue-summary'),
    universes: $('#issue-focus-universes'),
    savedActions: $('#issue-saved-actions'),
    markRead: $('#btn-issue-mark-read'),
    editNote: $('#btn-issue-note'),
  }),
  fact,
  getApi: () => api,
  getState: () => store.state,
  otherGuides,
  loadCatalog,
  loadOrder: loadBundledOrder,
  onRead: openInReader,
  onToggleRead: readingView.toggleSavedRead,
  onEditNote: readingView.editIssueNote,
  onReaderContext: (result) => {
    if (result?.issue) {
      readerLinkView.show(result.issue.issueId, { source: result.source });
      issueRatingView.show(result.issue, { source: result.source });
    } else {
      readerLinkView.leave();
      issueRatingView.leave();
    }
  },
  onStaleContext: (route) => {
    if (issueRoute !== route) return;
    issueRoute = { ...route, context: null };
    syncHash();
  },
  paintBackground: paintHeroBackground,
  paintCover,
  paintCreditedCover,
  renderBreadcrumbs,
  readerPresentation,
  seriesOnly,
  detailsHint,
  issueUniverseLines: (issue) => catalogPresentation.issueUniverseLines(issue),
});

const progressView = createProgressView({
  el,
  elements: () => ({
    method: $('#progress-method'),
    methodText: $('#progress-method-text'),
    subject: $('#progress-subject'),
    radios: document.querySelectorAll('input[name="progress-scope"]'),
    results: $('#series-progress'),
    scope: $('#progress-scope'),
  }),
  emptyAction,
  getActiveListId: activeListId,
  getState: () => store.state,
  listUi: {
    cap: LIBRARY_CAP,
    groupSection,
    moreButton,
    shownLine,
    summaryBand,
  },
  preservingFocus,
  seriesUniverseLines: (seriesId) => catalogPresentation.seriesUniverseLines(seriesId),
});

const savedLists = createSavedListsPresenter({
  el,
  getState: () => store.state,
  openList: openSavedList,
  paintCover,
});

const homeView = createHomeView({
  categoriesForCatalog: (catalog) => availableHomeCategories(catalogEntries(catalog.lists), HOME_CATEGORIES),
  clearCatalogNotice: () => clearNotice(CATALOG_LOAD),
  el,
  elements: () => ({
    home: $('#view-home'),
    categoriesHeading: $('#home-cat-h'),
    categoriesRoot: $('#home-categories'),
    continueSection: $('#home-continue'),
    continueHeading: $('#chero-h'),
    continueBar: $('#chero-bar'),
    continueFill: $('#chero-fill'),
    continueCount: $('#chero-count'),
    continueNext: $('#chero-next'),
    continueImage: $('#chero-img'),
    continueFallback: $('#chero-fb'),
    continueSeries: $('#chero-fs'),
    continueNumber: $('#chero-fn'),
    continueRead: $('#btn-chero-read'), continueDone: $('#btn-chero-done'),
    continueOpen: $('#btn-chero-open'),
    continueDeferred: $('#btn-chero-deferred'),
    yoursSection: $('#home-yours'),
    yoursList: $('#home-yours-list'),
    firstRun: $('#home-first-run'),
    gateways: [...document.querySelectorAll('[data-category-gateway]')],
    copyrights: [...document.querySelectorAll('[data-marvel-copyright]')],
  }),
  getActiveListId: continuingListId,
  getState: () => store.state,
  hueOf,
  readerPresentation,
  labelledName,
  loadCatalog,
  onCatalogDropped: (count) => {
    const report = '#home-cat-report';
    notify(report, `${count} catalog ${count === 1 ? 'entry is' : 'entries are'} incomplete and cannot be shown.`, 'warn');
  },
  onCatalogLoadFailure: ({ error, isCurrent, retry }) => reportBundledLoadFailure({
    report: '#home-cat-report',
    failure: `The catalog could not be loaded: ${error.message}. Your lists are unchanged.`,
    key: CATALOG_LOAD,
    subject: 'the catalog',
    retry,
    isCurrent,
  }),
  onNavigateCategory: (category) => {
    if (category.route === 'genres') storyTypesView.set();
    navigateTo(category.route);
  },
  onNavigateHub: (destination) => showView(destination, { push: true }),
  onDone: () => { if (selectSavedList(continuingListId())) readingView.markReadFromHome(); }, onOpen: () => openSavedList(continuingListId()),
  onRead: (issue, event, source) => {
    if (selectSavedList(continuingListId())) openInReader(issue, event, source);
  },
  onReviewDeferred: () => {
    if (selectSavedList(continuingListId())) readingView.openDeferred();
  },
  paintCover,
  paintCoverUrl,
  renderSavedLists: (section, results) => savedLists.render(section, results, { ids: listHistory.activeIds(store.state), compact: true }),
  seriesOnly,
  shortTitle,
  upNext,
});

const homeUpdatesView = createHomeUpdatesView({
  content: homeUpdatesContent,
  isIos: iosApp,
  seen: homeUpdatesSeen,
  firstLaunch: homeUpdatesFirstLaunch,
  el,
  elements: () => ({
    home: $('#view-home'),
    details: $('#home-updates'),
    toggle: $('#home-updates-toggle'),
    marker: $('#home-updates-new'),
    content: $('#home-updates-content'),
    close: $('#home-updates-close'),
    status: $('#home-updates-status'),
    retry: $('#home-updates-retry'),
  }),
  events: () => ({ document, window: globalThis }),
  isCurrent: () => view === 'home',
  isCovered: () => Boolean($('dialog[open]')) || (isNarrow && narrowOpen),
  loadCatalog,
  onPreview: (entry) => { void previewView.open(entry); },
});

export function closeHomeUpdatesPanel({ restoreFocus = true } = {}) {
  return homeUpdatesView.close({ restoreFocus });
}

const libraryView = createLibraryView({
  el,
  elements: (entry) => {
    const section = $(`#view-${entry.value}`);
    return {
      heading: section.querySelector('h1'),
      results: section.querySelector('.results'),
    };
  },
  emptyAction,
  getState: () => store.state,
  issueFocusAnchor,
  listUi: {
    cap: LIBRARY_CAP,
    groupSection,
    moreButton,
    shownLine,
    summaryBand,
  },
  paintCover,
  preservingFocus,
  seriesOnly,
});

const ratedView = createRatedComicsView({
  el,
  attachClear: attachClearButton,
  elements: () => ({
    shelfStatus: $('#library-rated-shelf-status'),
    shelfList: $('#library-rated-shelf-list'),
    form: $('#library-rated-form'),
    min: $('#rated-min'),
    q: $('#rated-q'),
    character: $('#rated-character'),
    sort: $('#rated-sort'),
    clear: $('#rated-clear'),
    count: $('#library-rated-count'),
    notice: $('#library-rated-notice'),
    results: $('#library-rated-results'),
    panel: $('#view-library-rated'),
  }),
  emptyAction,
  getState: () => store.state,
  isBlocked: () => store.blocked,
  blockedMessage: listRevisionPauseMessage,
  issueFocusAnchor,
  listUi: { cap: LIBRARY_CAP, moreButton, shownLine, summaryBand },
  paintCover,
  preservingFocus,
  seriesOnly,
  announce,
  loader: ratedGuideIndex,
  focusViewHeading,
  matchingIssueOpener,
  onCommit: () => syncHash({ push: true }),
});

function openSavedCatalogList(list, saved, report, { fromCard = false } = {}) {
  navigationPosition.cancel();
  navigationPosition.capture();
  if (!selectSavedList(saved.id, report)) {
    notify(report, `${list.name} could not be opened because that selection could not be saved.`,
      'error', `open:${list.id}`);
    return;
  }
  if (fromCard) rememberPathStop(list, 'open');
  if ($('#preview').open) $('#preview').close();
  showView('read', { push: true, capturePosition: false });
}

// Recorded in the current history entry rather than stored, so it lasts only as long as the entry.
function rememberPathStop(list, act) {
  const pathId = view === 'catalog' ? catalogView.followedPath() : null;
  if (!pathId) return;
  const current = history.state && typeof history.state === 'object' ? history.state : {};
  history.replaceState({ ...current, pathStopOpener: { pathId, catalogId: list.id, act } }, '', location.href);
}

const catalogPresentation = createCatalogPresentation({
  createIcon: uiIcon,
  onFollowSectional: (id, sectionalOpener) => navigateToGuidePreview(id, { sectionalOpener }),
  el,
  elements: { query: $ },
  hueOf,
  isInLibrary: (catalogId) => listForCatalogId(store.state, catalogId),
  onAdd: (list, button, report) => importCurated(list, button, { report }),
  // A stop opened or previewed on a followed path is returned to on Back, as the path's own page did
  // (#897).
  onOpen: (list, saved, report) => openSavedCatalogList(list, saved, report, { fromCard: true }),
  onPreview: (list) => {
    rememberPathStop(list, 'preview');
    return previewView.open(list);
  },
  onUniverse: navigateToUniverse,
  paintCoverUrl,
  shortTitle,
});

// One device-local browsing choice shared by every shelf that offers it (decision 13). It lives
// outside saved reading data, so backup and restore never carry it.
// The only way into the Library links page is this link inside each browsing page's filter; the
// owner chose that over a Home card, so Home stays as it was (#1333).
const libraryLinkFilter = createLibraryLinkFilter({
  el,
  storage: localStorage,
  key: LIBRARY_LINKS_KEY,
  pageLink: (text) => el('a', {
    class: 'link-filter-page',
    href: formatRoute({ view: LIBRARY_LINKS_ROUTE }),
    onclick: (event) => {
      if (!isPlainNavigation(event)) return;
      event.preventDefault();
      navigateTo(LIBRARY_LINKS_ROUTE);
    },
  }, text),
});

const mcuPrepView = createMcuPrepView({
  el,
  elements: () => ({
    count: $('#marvel-on-screen-count'),
    results: $('#marvel-on-screen-results'),
  }),
  isCurrent: () => view === 'marvel-on-screen',
  loadMetadata: async () => {
    const response = await fetch('./data/mcu-prep.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  },
  presentation: catalogPresentation,
  linkChoice: () => libraryLinkFilter.current('marvel-on-screen'),
  clearLoadNotice: () => clearNotice('mcu-release-load'),
  onLoadFailure: ({ error, isCurrent }) => reportBundledLoadFailure({
    report: '#marvel-on-screen-report',
    failure: `Release details could not be loaded: ${error.message}. Reading Lists are still available without release grouping. Your saved lists are unchanged.`,
    key: 'mcu-release-load',
    subject: 'MCU release details',
    retry: () => $('#marvel-on-screen-retry').click(),
    isCurrent,
  }),
});

let mcuGuides = null;
// Release titles let a film's name find its screen companion from Search. The file is the one the
// screen companions page reads; a failed read is forgotten so the next keystroke can try again,
// and list search carries on without release titles meanwhile (#1083).
function loadMcuGuides() {
  mcuGuides ??= fetch('./data/mcu-prep.json')
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((raw) => parseMcuPrep(raw).guides)
    .catch((error) => {
      mcuGuides = null;
      throw error;
    });
  return mcuGuides;
}

// Search row covers honour the covers setting here, where the request would be made.
function searchCover(url) {
  return searchThumb(el, settings.covers ? url : null);
}

const creatorsView = createCreatorsView({
  clearCatalogNotice: () => {
    clearNotice(CATALOG_LOAD);
    $('#creators-report').replaceChildren();
  },
  el,
  elements: () => ({
    filters: $('#creator-filters'), results: $('#creator-run-results'),
    status: $('#creators-status'), emptyHome: $('#creators-empty-home'),
  }),
  hueOf,
  isCurrent: () => view === 'creators',
  loadCatalog,
  onLoadFailure: ({ error, isCurrent, retry }) => reportBundledLoadFailure({
    report: '#creators-report',
    failure: `The catalog could not be loaded: ${error.message}. Your lists are unchanged.`,
    key: CATALOG_LOAD,
    subject: 'the catalog',
    retry,
    isCurrent,
  }),
  onPreview: (list) => { void previewView.open(list); },
  paintCoverUrl,
  shortTitle,
});

const universeView = createUniversesView({
  el,
  attachClear: attachClearButton,
  elements: () => ({
    index: {
      form: $('#universes-form'), query: $('#universes-q'), sort: $('#universes-sort'),
      count: $('#universes-count'), results: $('#universes-results'),
    },
    detail: {
      heading: $('#universe-h'), missing: $('#universe-missing'), body: $('#universe-body'),
      browse: $('#universe-browse'), listsSection: $('#universe-reading-lists'),
      earth: $('#universe-earth'), year: $('#universe-year'), debut: $('#universe-debut'),
      description: $('#universe-description'), status: $('#universe-lists-status'),
      results: $('#universe-lists'), retry: $('#universe-retry'), emptyLink: $('#universe-empty-action'),
      series: $('#universe-series'), seriesStatus: $('#universe-series-status'),
      seriesRetry: $('#universe-series-retry'), seriesResults: $('#universe-series-results'),
      comics: $('#universe-comics'), comicsResults: $('#universe-comics-results'),
    },
  }),
  resolver: universeResolver,
  loadCatalog,
  isCurrent: (name) => view === name,
  onNavigate: navigateToUniverse,
  onIndexChange: () => syncHash(),
  onRetry: () => {
    if ([$('#universe-retry'), $('#universe-series-retry')].includes(document.activeElement)) {
      focusViewHeading('universe');
    }
  },
  announce,
  issueFocusAnchor,
  loadSeriesIndex: () => api.nameIndex('series'),
  onSeries: navigateToSeries,
  savedIssue: (issueId) => store.state.issues[issueId] ?? null,
  presentation: catalogPresentation,
  listCover: searchCover,
});

const searchListsView = createSearchListsView({
  el,
  elements: () => {
    const group = (kind) => ({
      section: $(`#search-${kind}`),
      grid: $(`#search-${kind}-results`),
      more: $(`#search-${kind}-more`),
    });
    return {
      card: $('#search-q').closest('.search-page'),
      input: $('#search-q'),
      browse: $('#search-browse'),
      scopes: $('#search-scopes'),
      count: $('#search-count'),
      suggestions: $('#search-suggestions'),
      empty: $('#search-empty'),
      panes: $('#search-panes'),
      lists: group('lists'),
      universes: group('universes'),
      series: group('series'),
      creators: group('creators'),
      comics: { section: $('#search-comics'), more: $('#search-comics-more') },
    };
  },
  loadCatalog,
  loadGuides: loadMcuGuides,
  searchNames: (kind, query, options) => (kind === 'series'
    ? api.searchSeries(query, options)
    : api.searchCreators(query, options)),
  presentation: catalogPresentation,
  thumb: searchCover,
  universeRow: universeView.searchRow,
  comics: { lookup: (query, options) => addView.lookupComics(query, options) },
  openNamed: (kind, item) => addView.openNamed(kind, item),
  announce,
});

const storyTypesView = createStoryTypesView({
  el,
  elements: () => ({
    count: $('#genres-count'),
    results: $('#genres-results'),
  }),
  isCurrent: () => view === 'genres',
  presentation: catalogPresentation,
  linkChoice: () => libraryLinkFilter.current('genres'),
  onNavigate: ({ push }) => syncHash({ push }),
});

const startingPointView = createStartingPointView({
  el,
  elements: () => ({
    familiarity: document.querySelectorAll('input[name="guide-start-familiarity"]'),
    favorite: $('#guide-start-favorite'),
    hint: $('#guide-start-hint'),
    starters: $('#guide-start-starters'),
    timeline: $('#guide-start-timeline'),
    match: $('#guide-start-match'),
    optional: $('#guide-start-optional'),
    optionalCards: $('#guide-start-optional-cards'),
  }),
  isCurrent: () => view === 'new-to-comics',
  loadCatalog,
  presentation: catalogPresentation,
  announce,
  clearLoadNotice: () => clearNotice(CATALOG_LOAD),
  onLoadFailure: ({ error, isCurrent, retry }) => reportBundledLoadFailure({
    report: '#guide-start-report',
    failure: `The catalog could not be loaded: ${error.message}. Your lists are unchanged.`,
    key: CATALOG_LOAD,
    subject: 'the catalog',
    retry,
    isCurrent,
  }),
});

const catalogView = createCatalogView({
  announce,
  clearLoadNotice: () => clearNotice(CATALOG_LOAD),
  el,
  elements: {
    shelf: (key) => ({
      filters: $(`#${key}-filters`),
      links: $(`#${key}-links`),
      query: $(`#${key}-q`),
      results: $(`#${key}-results`),
      search: $(`#form-${key}-search`),
    }),
    spotlightKinds: () => document.querySelectorAll('input[name="spotlights-kind"]'),
    spotlightSorts: () => document.querySelectorAll('input[name="spotlights-sort"]'),
    follow: () => ({
      wrap: $('#catalog-follow'),
      sections: $('#catalog-sections'),
      panel: $('#catalog-filter-panel'),
      name: $('#catalog-path-name'),
      whole: $('#catalog-path-whole'),
      about: $('#catalog-path-about'),
      description: $('#catalog-path-description'),
      source: $('#catalog-path-source'),
    }),
    next: () => ({
      section: $('#catalog-next'),
      heading: $('#catalog-next-h'),
      stop: $('#catalog-next-stop'),
      progress: $('#catalog-next-progress'),
      go: $('#catalog-next-go'),
      browse: $('#catalog-next-browse'),
    }),
    timelineProgress: () => $('#catalog-progress'),
  },
  getState: () => store.state,
  isCurrent: (key) => view === key,
  isCompleted: (state, id) => listHistory.isCompleted(state, id),
  linkFilter: libraryLinkFilter,
  loadCatalog,
  notifyDropped: (key, count) => notify(
    `#${key}-report`,
    `${count} catalog ${count === 1 ? 'entry is' : 'entries are'} incomplete and cannot be shown.`,
    'warn',
  ),
  onLoadFailure: ({ error, key, retry, isCurrent }) => reportBundledLoadFailure({
    report: `#${key}-report`,
    failure: `The catalog could not be loaded: ${error.message}. Your lists are unchanged.`,
    key: CATALOG_LOAD,
    subject: 'the catalog',
    retry,
    isCurrent,
  }),
  onSortChange: () => syncHash({ push: true }),
  onFollowChange: () => syncHash({ push: true }),
  onFollowCanonical: () => syncHash(),
  presentation: catalogPresentation,
});

const previewView = createPreviewView({
  onFollowSectional: openSectionalDestination,
  captureFocus,
  comparison: createGuideComparison({
    el,
    getRoot: () => globalThis.document?.querySelector('#preview-compare'),
    getDialog: () => globalThis.document?.querySelector('#preview'),
    loadCatalog,
    loadOrder: loadBundledOrder,
    getState: () => store.state,
  }),
  el,
  elements: () => ({
    add: $('#preview-add'),
    secondary: $('#preview-secondary'),
    offline: $('#preview-offline'),
    offlineStatus: $('#preview-offline-status'),
    body: $('#preview-body'),
    close: $('#preview-close'),
    description: $('#preview-desc'),
    about: $('#preview-about'),
    dialog: $('#preview'),
    heading: $('#preview-h'),
    meta: $('#preview-meta'),
    paths: $('#preview-paths'),
    source: $('#preview-source'),
    visit: $('#preview-visit'),
  }),
  getState: () => store.state,
  isInLibrary: (catalogId) => listForCatalogId(store.state, catalogId),
  issueFocusAnchor,
  loadOrder: loadBundledOrder,
  offlineContent,
  paintCover,
  paintCreditedCover,
  onAbandonCopy: (list) => {
    const key = `import-copy:${list.id}`;
    if (notices.has(key)) clearNotice(key);
  },
  onAdd: (list, button, mainEventOnly) => importCurated(list, button, {
    navigate: false,
    mainEventOnly,
    report: '#preview-report',
  }),
  onAddCopy: (list, button, { isCurrent, mainEventOnly }) => importCurated(list, button, {
    mainEventOnly,
    navigate: false,
    report: '#preview-report',
    asCopy: true,
    isCurrent,
  }),
  onClose: async (closedList, { changed, isCurrent }) => {
    if (!isCurrent()) return;
    placeNotices();
    if (closedList?.id === routedPreviewId && view === 'new-to-comics') {
      leaveGuidePreview();
      return;
    }
    if (closedList && changed && (view === 'add' || view === 'add-search')) {
      const held = captureFocus($(`#view-${view}`));
      await searchListsView.refresh();
      if (document.activeElement === document.body) restoreFocus(held, { primary: 'main' });
      return;
    }
    if (closedList && changed && view === 'universe') {
      const held = captureFocus($('#view-universe'));
      await universeView.renderDetail();
      if (isCurrent() && view === 'universe' && document.activeElement === document.body) {
        restoreFocus(held, { primary: 'main' });
      }
      return;
    }
    if (!closedList || !changed || (!CATALOG_SHELVES.some((shelf) => shelf.key === view)
      && !generatedCategoryByRoute.has(view))) return;
    const sourceView = view;
    const root = $(`#view-${sourceView}`);
    const held = captureFocus(root);
    if (generatedCategoryByRoute.has(sourceView)) await renderPublishingCategory(sourceView, { isCurrent });
    else await catalogView.render(sourceView, { isCurrent });
    if (!isCurrent() || view !== sourceView) return;
    if (document.activeElement === document.body) restoreFocus(held, { primary: 'main' });
  },
  onIssueLoadFailure: async ({
    error, list: _list, isCurrent, retry,
  }) => {
    const result = await runLocalConnectionProbe();
    if (!isCurrent()) return;
    if (result.current && result.status !== LOCAL_SERVER_STATUS.READY) {
      $('#preview-body').replaceChildren(noticeEl({
        msg: `The local app connection is not available, so the comic list could not be loaded. ${LOCAL_CONNECTION_STEPS} You can still add the Reading List.`,
        kind: 'warn',
        action: { label: 'Try again', onClick: () => { void retry(); } },
      }));
      return;
    }
    $('#preview-body').replaceChildren(noticeEl({
      msg: `The comic list could not be loaded: ${error.message}. You can still add the order.`,
      kind: 'warn',
      action: { label: 'Try again', onClick: () => { void retry(); } },
    }));
  },
  onOpen: (list, saved, mainEventOnly) => {
    if (mainEventOnly !== undefined && Boolean(saved.mainEventOnly) !== mainEventOnly) {
      const state = store.update((current) => setMainEventOnly(current, saved.id, mainEventOnly));
      if (!store.lastUpdateOk || Boolean(state.lists[saved.id]?.mainEventOnly) !== mainEventOnly) {
        notify('#preview-report', 'Couldn’t switch views. Check your saved list and try again.', 'warn', 'event-focus');
        return;
      }
      saved = state.lists[saved.id];
    }
    return openSavedCatalogList(list, saved, '#preview-report');
  },
  presentation: catalogPresentation,
  restoreFocus,
});

const recommendationResolver = createListRecommendationResolver({ loadBundledOrder });
const completionView = createCompletionView({
  el,
  isIos: iosApp,
  elements: () => ({
    readBody: $('#reading-body'),
    listActions: $('#list-actions .list-actions-body'),
    wrapupActions: $('#list-wrap-up .completion-actions'),
    deferredActions: $('#all-deferred .all-deferred-actions'),
    wrapup: $('#list-wrap-up'),
    wrapupHeading: $('#list-wrap-up-h'),
    status: $('#list-completion-status'),
    complete: $('#btn-complete-list'),
    reopen: $('#btn-reopen-list'),
    collectionOpen: $('#btn-completed-lists'),
    ratings: $('#list-enjoyment'),
    up: $('#btn-enjoyed-list'),
    down: $('#btn-disliked-list'),
    icons: $('#enjoyed-list-content'),
    downIcons: $('#disliked-list-content'),
    feedbackGuide: $('#btn-list-feedback-guide'),
    feedbackDialog: $('#list-feedback'),
    feedbackClose: $('#list-feedback-close'),
    feedbackLink: $('#list-feedback-link'),
    privateFeedbackLink: $('#list-private-feedback-link'),
    recommendations: $('#list-recommendations'),
    recommendationHeading: $('#list-recommendations-h'),
    suggestions: $('#list-suggestions'),
    recommendationStatus: $('#list-recommendation-status'),
    recommendationRetry: $('#btn-retry-recommendations'),
    recommendationBrowse: $('#btn-recommendation-browse'),
    recommendationActions: $('#list-recommendations .cta'),
    moreBody: $('#list-wrap-up-more > .cta'),
    timelineBack: $('#list-timeline-back'),
    timelineBackLink: $('#btn-back-to-timeline'),
    similar: $('#list-similar'),
    similarHeading: $('#list-similar-h'),
    similarSuggestions: $('#list-similar-suggestions'),
    similarHint: $('#list-similar-hint'),
    collectionCount: $('#completed-count'),
    collectionStatus: $('#completed-status'),
    collectionEmpty: $('#completed-empty'),
    collectionEmptyText: $('#completed-empty-text'),
    collectionData: $('#completed-data'),
    collectionSection: $('#completed-section'),
    collectionResults: $('#completed-list'),
    collectionFilters: document.querySelectorAll('input[name="completed-filter"]'),
    library: $('#view-library'),
    libraryYours: $('#library-yours'),
    dataSafety: $('#view-data .setgroup'),
    historyControls: $('#completion-history-controls'),
    backupHistory: $('#normal-backup-history'),
    historyTroubleshooting: $('#history-troubleshooting'),
    historyStatus: $('#history-status'),
    historyExport: $('#btn-export-history'),
    historyCopy: $('#btn-copy-history'),
    historyRetry: $('#btn-retry-history'),
    historyRestore: $('#restore-history-file'),
  }),
  getState: () => store.state,
  getView: () => view,
  getListId: activeListId,
  history: listHistory,
  renderSavedLists: (section, results, options) => savedLists.render(section, results, options),
  openList: openSavedList,
  showView,
  loadCatalog,
  resolveRecommendations: (options) => recommendationResolver.resolve(options),
  previewRecommendation: (entry) => {
    void previewView.open(entry);
  },
  // The whole Timeline, not a path followed earlier, opened at the stop "You are here" marks.
  showTimelineStop: () => {
    catalogView.setFollowedPath(null);
    catalogView.landOnCurrentStop();
    showView('catalog', { push: true });
  },
  askConfirm,
  backupFileRefusal: (file) => backupFileRefusal(file, MAX_BACKUP_BYTES),
  download,
  notify,
  announce,
  focusCurrentView: () => focusViewHeading(view),
  paintCoverUrl,
});

export function fallbackInitials(value) {
  const words = String(value || '')
    .replace(/\(\d{4}(?:\s*-\s*\d{4})?\)/g, ' ')
    .match(/[a-z0-9]+/gi) ?? [];
  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
}

function setFallbackInitials(fallback, value) {
  const [first = '', second = ''] = fallbackInitials(value);
  fallback.dataset.initialFirst = first;
  fallback.dataset.initialSecond = second;
  fallback.classList.toggle('one-initial', !second);
}

async function exportReadingOrder() {
  clearNotice('order-export');
  const id = activeListId();
  const list = store.state.lists[id];
  if (!list) return notify('#app-report', 'No list is selected.', 'warn', 'order-export');
  const source = legacyReadingOrder(list.catalogId)
    ?? catalogSnapshot?.lists.find((entry) => entry.id === list.catalogId) ?? null;
  try {
    const md = serializeReadingOrder({ name: list.name, items: listItems(store.state, id), source });
    const yes = await askConfirm({
      title: `Export only the order for \u201c${list.name}\u201d?`,
      body: 'This local Markdown file includes the list name, ordered comic titles, official links and section labels. '
        + 'It excludes notes, descriptions, read marks and timestamps; every checkbox starts unread. '
        + (source ? 'Available source credit is included. ' : 'Source attribution is unavailable in the loaded catalog. ')
        + 'Nothing is uploaded or changed. Personal Markdown keeps notes and read checkboxes, but notes do not re-import. '
        + 'Use the JSON backup for lossless reader data.',
      confirmLabel: 'Download order only',
    });
    if (!yes) return;
    const result = await saveDownload(markdownFilename(list.name, true), md, 'text/markdown');
    if (!result) return;
    announce(`${downloadMessage(result, 'Order-only Markdown')} Your saved reading data is unchanged.`);
  } catch (err) {
    notify('#app-report', `Could not export the reading order: ${err.message}. Your saved reading data is unchanged.`, 'error', 'order-export');
  }
}

// The heading an arrival at the showing view focuses: the page's own title, except for Home at its
// category cards, the one arrival that lands part way down a page (#831). The Android sheets take it
// too, because their modal leaves this focus undone when the address changes beneath them.
export function arrivalHeading() {
  const section = $(`#view-${view}`);
  return section && document.getElementById(homeAt ? 'home-cat-h' : section.getAttribute('aria-labelledby'));
}
