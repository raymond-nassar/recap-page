import {
  deleteList,
  duplicateList,
  isRead,
  listForCatalogId,
  listItems,
  markRead,
  moveItem,
  pendingIssueIds,
  removeFromList, restoreRemovedIssue,
  renameList,
  restoreList,
  setActive,
  setIssueNote,
  setListNote,
  toggleRead,
  upNext,
  coverUrl,
  isDeferred, setDeferred, queuedIssueIds, listReadingProgress, issueRating,
  OWNER_EXTERNAL_SUPPLEMENT, OWNER_GCD_SUPPLEMENT, PROVIDER_GCD_SUPPLEMENT,
  mainEventIds, readingIssueIds, setMainEventOnly, listProgress,
} from '../lib/model.js';
import { localDayString } from '../lib/availability.js';
import { guardIdentityImport, identityConflicts } from '../lib/identityReconcile.js';
import { readerAction, readerName } from '../lib/readerDestination.js';
import { appLinkFor, paintSummaryLink } from '../lib/marvelComicsApp.js';
import { savedReaderIssue } from '../lib/temporaryReaderLink.js';
import { labelledName, shownName } from '../lib/accname.js';
import { formatRoute, isPlainNavigation } from '../lib/route.js';
import { echoesTitle, issuePresentation } from '../lib/issueFocus.js';
import { DEFAULT_FILTER, READING_FILTERS, matchesReadingFilter } from '../lib/readingFilters.js';
import { shortcutAllowed } from '../lib/shortcuts.js';
import { playMilestone, readMilestones, sectionHeading, sectionSentence } from '../lib/milestones.js';
import { paintGlance } from '../lib/progressGlance.js';
import { characterPageButtons, visitButton } from './shared/catalog-presentation.js';
import { uiIcon } from '../lib/uiIcon.js';
import { editionRelations } from '../lib/collectedEditions.js';
import { positionProviders } from '../lib/libraryLinks.js';
import {
  collectedEditionCredit, collectedEditionLabels,
} from './shared/collected-editions.js';
import { gcdDetailsCredit, hasGcdDetails } from './shared/details-credit.js';
import { tieInRatingCredit, tieInRatingLabels } from './shared/tie-in-ratings.js';
import { hasTieInRatings } from '../lib/tieInRatings.js';
import { createReadingOptions, readingChoices } from './shared/reading-options.js';
import { booksLeaveOut } from '../lib/readingOrderChoices.js';
import { legacyReadingOrder } from '../lib/legacyReadingOrders.js';
import { sectionalReadingRows } from '../lib/sectionalGuide.js';
import { hostDividerRows } from '../lib/hostDividers.js';
import { sectionalStepRows } from './shared/sectional-reading.js';
import { eventBookRows, eventOrderControls, eventReadingLayout } from './shared/event-reading-order.js';

export const RING_CIRCUMFERENCE = 119.4; // 2πr for r=19, matching the SVG in index.html
const UNDO_DELETE = 'undo-delete';
const UNDO_REMOVE = 'undo-remove';

export function commitRows(container, desired) {
  const wanted = new Set(desired);
  for (const node of [...container.childNodes]) if (!wanted.has(node)) node.remove();
  let i = 0;
  for (const node of desired) {
    if (container.childNodes[i] !== node) container.insertBefore(node, container.childNodes[i] ?? null);
    i += 1;
  }
}

export function rowCacheKey(item, currentId, today, covers) {
  return `${JSON.stringify(item)}|${item.issueId === currentId}|${today}|${covers !== false}`;
}

export function detailsState(item) {
  if (item?.hydrated) return null;
  // No visible label ("label=none"): the comic was not checked by hand, and its hint explains it.
  if (item?.metadataSourceKind === PROVIDER_GCD_SUPPLEMENT) return null;
  if (item?.detailsRefused && item?.identityEvidenceKind === 'owner-confirmed-identity') {
    if (item.metadataSourceKind === OWNER_GCD_SUPPLEMENT) return 'owner-gcd-supplemented';
    return item.metadataSourceKind === OWNER_EXTERNAL_SUPPLEMENT ? 'owner-supplemented' : 'owner-confirmed';
  }
  if (item?.detailsRefused) return 'norecord';
  if (item?.source !== 'manual') return 'pending';
  return null;
}

// The three hand-checked states share their visible text, because the identity evidence is the
// same; only the hint differs, so it never tells a reader looking at a cover that there is none,
// and it names where the details came from. Plain wording approved by the owner on 2026-11-16,
// recorded on #1427.
export const DETAILS_BADGE = {
  'owner-confirmed': {
    text: 'checked by hand',
    hint: "This comic was checked by hand. The app's usual comic listings don't include it yet, so it has no cover or details.",
  },
  'owner-supplemented': {
    text: 'checked by hand',
    hint: "This comic was checked by hand. The app's usual comic listings don't include it yet, so its cover comes from marvel.com and its release date and credits from the Marvel Fandom wiki.",
  },
  'owner-gcd-supplemented': {
    text: 'checked by hand',
    hint: "This comic was checked by hand. The app's usual comic listings don't include it yet, so its cover comes from marvel.com and its release date and credits from the Grand Comics Database, shared under a Creative Commons license.",
  },
  norecord: {
    text: 'no details held',
    hint: 'Comic search has no record of this comic.',
  },
  pending: { text: 'details pending', hint: 'Details have not been fetched yet.' },
};

function detailsBadge(el, item) {
  const state = detailsState(item);
  if (!state) return null;
  const { text, hint } = DETAILS_BADGE[state];
  return el('span', { class: `badge badge-${state}` }, [
    text,
    el('span', { class: 'visually-hidden', text: `. ${hint}` }),
  ]);
}

// The note for a comic the provider lists without details, given its release date and credits from
// the Grand Comics Database. Plain wording approved by the owner on 2026-12-14, with no cover clause
// because no cover was found ("no_cover=note_without_cover").
export const PROVIDER_GCD_HINT = 'Its release date and credits come from the Grand Comics Database, shared under a Creative Commons license.';

// #1789: story summaries are no longer loaded, so the description slot holds only the reason a comic
// has no details, and is hidden whenever that is empty.
export function detailsHint(issue) {
  if (issue?.metadataSourceKind === PROVIDER_GCD_SUPPLEMENT) return PROVIDER_GCD_HINT;
  if (!issue?.hydrated && issue?.detailsRefused) {
    const state = detailsState(issue);
    if (state?.startsWith('owner-')) return DETAILS_BADGE[state].hint;
    return DETAILS_BADGE.norecord.hint;
  }
  return '';
}

export function createReadingView({
  $,
  activeListId,
  announce,
  announceIfSaved,
  announceState,
  askConfirm,
  askNote,
  askText,
  clearNotice,
  createIcon = uiIcon,
  detailUrl,
  el,
  fact,
  focusCurrentView,
  getSettings,
  getState,
  hydrationAnnouncement,
  isCurrent,
  isHydrationActive,
  isStateBlocked,
  isCompleted = () => false,
  history,
  issueFocusAnchor,
  launch: launchSaved,
  loadCatalog = null,
  listAttribution = () => null,
  listCriticCredit = () => null,
  listReadingNote = () => null,
  listUniverseLines,
  notify,
  onCancelHydrate,
  onExportMarkdown,
  onExportOrder,
  onFollowSectional,
  onHydrate,
  onMarkAllRead = () => {},
  openIssueFocus,
  paintCover,
  paintCreditedCover = (img, fb, credit, issue, variant) => {
    paintCover(img, fb, issue, variant);
    return coverUrl(issue, variant);
  },
  paintHeroBackground,
  preservingFocus,
  rateIssue = () => false,
  recordDirectProgressSave,
  readerPresentation = (issue) => ({ launchable: !!issuePresentation(issue)?.launchable }),
  renderSaveEducation,
  renderBulkRead = () => {},
  retireReaderHelp,
  saveSettings,
  seriesOnly,
  shortTitle,
  showView,
  syncHash,
  updateState,
  withSaveEducation,
  ymd,
}) {
  const launch = (issue, event, control, options) => launchSaved(issue, event, 'saved', control, options);
  // The hero is hidden when there is no next issue, but its heading stays non-empty so the
  // document never holds an invalid heading state. This must match the initial text in index.html.
  const HERO_NO_ISSUE = 'Nothing up next';
  const SHELF_SIZE = 4;

  let filter = DEFAULT_FILTER;
  let filterRunOpen = false;
  let filterRunBase = null;
  let filterRunAddressed = false;
  let filterAddressed = false;
  let applyingRouteToDisclosure = false;
  let lastDeleted = null;
  let lastRemoved = null;
  let rowCache = new Map();
  let rowCacheListId = null;
  let eventMode = 'issue';
  let eventFocusIssue = null;
  let rowsPending = false;
  // Opt-in and never saved, so opening a list always shows every comic (#1333, decisions 4 and 8).
  let linksOnly = false;
  let linksOnlyListId = null;
  let linksHidden = 0;
  let linksToggle = null;
  let linksInput = null;
  let arrowing = false;
  let phoneOverview = null;
  let aboutListId = null;
  let aboutCatalogId = null;
  let aboutRequest = null;
  let aboutHasSource = false;
  let aboutSectionalPart = null;
  let aboutHostDividers = null;
  // The cached heading above each comic in the last full list drawn, so a finished section plays
  // its milestone on the copy of its heading the reader can see when a host divider splits it.
  let headingKeyOf = new Map();
  let heroOptions = null;

  function ownList(id) {
    const lists = getState().lists;
    return Object.hasOwn(lists, id ?? '') ? lists[id] : null;
  }

  function getHeroOptions() {
    if (!heroOptions) {
      heroOptions = createReadingOptions({
        el, root: $('#hero-reading-options'), toggle: $('#btn-hero-reading-options'),
        list: $('#hero-reading-options-list'),
        onRead: (issue, event, choice) => {
          const id = activeListId();
          const current = isCompleted(getState(), id) ? null : upNext(getState(), id);
          if (current && issue && current.issueId === issue.issueId) launch(current, event, event.currentTarget, choice);
        },
        focusFallback: () => {
          const target = !$('#hero').hidden && !$('#btn-hero-read').hidden ? $('#btn-hero-read') : $('#order-name');
          if (target === $('#order-name')) target.setAttribute('tabindex', '-1');
          target.focus({ preventScroll: true });
        },
      });
    }
    return heroOptions;
  }

  // Approved by the owner (2026-11-19): a comic only a collected book holds is named here rather
  // than added, so both reading orders keep exactly the same comics.
  function renderBookNote(list) {
    const note = $('#order-book-note');
    const missing = list ? booksLeaveOut(list) : [];
    note.textContent = missing.length
      ? `The collected books also hold comics this list leaves out: ${missing.join(', ')}. Switching to book by book does not add them.`
      : '';
    note.hidden = !missing.length;
    return missing.length > 0;
  }

  function renderAbout({ arrival = false, open } = {}) {
    const lists = getState().lists;
    const id = activeListId();
    const list = Object.hasOwn(lists, id ?? '') ? lists[id] : null;
    const disclosure = $('#order-desc');
    const description = $('#order-desc-text');
    const source = $('#order-source');
    const visit = $('#order-visit');
    // A list without a source has no Visit button since the website link moved to About this app,
    // so its character pages must show on their own rather than only beside Visit.
    const showVisit = (button, ...pages) => {
      const buttons = [...(button ? [button] : []), ...pages];
      visit.replaceChildren(...buttons);
      visit.hidden = !buttons.length;
    };
    const changed = aboutListId !== list?.id || aboutCatalogId !== list?.catalogId;
    description.textContent = list?.description || '';
    description.hidden = !list?.description;
    const hasBookNote = renderBookNote(list);
    if (changed) {
      aboutListId = list?.id ?? null;
      aboutCatalogId = list?.catalogId ?? null;
      aboutRequest = null;
      aboutHasSource = false;
      aboutSectionalPart = null;
      aboutHostDividers = null;
      source.replaceChildren();
      showVisit(null);
    }
    if (typeof open === 'boolean') disclosure.open = open;
    else if (changed || arrival) disclosure.open = false;
    disclosure.hidden = !list?.description && !aboutHasSource && !hasBookNote;
    if (!list?.catalogId || !loadCatalog || (!changed && !arrival)) return;
    if (aboutRequest?.pending) return;

    const request = { pending: false };
    aboutRequest = request;
    const status = el('p', { class: 'rail-hint', role: 'status' });
    const retry = el('button', {
      type: 'button', class: 'btn btn-g', onclick: () => { request.ready = load(); },
    }, 'Retry source credit');
    source.replaceChildren(status);
    aboutHasSource = true;
    disclosure.hidden = false;
    const current = () => aboutRequest === request && activeListId() === list.id
      && getState().lists[list.id]?.catalogId === list.catalogId;
    async function load() {
      if (!current() || request.pending) return;
      request.pending = true;
      retry.setAttribute('aria-disabled', 'true');
      status.textContent = 'Loading source credit...';
      let catalog;
      try {
        const legacy = legacyReadingOrder(list.catalogId);
        catalog = legacy ? { lists: [legacy] } : await loadCatalog();
      } catch (error) {
        if (!current()) return;
        request.pending = false;
        retry.removeAttribute('aria-disabled');
        disclosure.open = true;
        status.textContent = `Source credit could not be loaded: ${error.message}. Your saved list is unchanged.`;
        if (!source.contains(retry)) source.append(retry);
        return;
      }
      if (!current()) return;
      request.pending = false;
      const held = document.activeElement === retry;
      const entry = catalog.lists.find((candidate) => candidate.id === list.catalogId);
      const content = entry ? [
        listReadingNote(entry),
        listAttribution(entry),
        listCriticCredit(entry),
        ...(entry.universeIds?.length ? listUniverseLines(entry) : []),
      ].filter(Boolean) : [];
      source.replaceChildren(...content);
      showVisit(visitButton(el, entry, createIcon), ...characterPageButtons(el, entry, createIcon));
      aboutHasSource = content.length > 0;
      const part = entry?.sectionalPart ?? entry?.readElsewherePart ?? entry?.relatedGuidePart ?? null;
      const hosts = entry?.hostDividerPart ?? null;
      if (aboutSectionalPart !== part || aboutHostDividers !== hosts) {
        aboutSectionalPart = part;
        aboutHostDividers = hosts;
        if (isCurrent()) renderRows();
      }
      disclosure.hidden = !getState().lists[list.id]?.description && !aboutHasSource
        && !booksLeaveOut(getState().lists[list.id]).length;      // Retry asked for the source, so focus lands on the button that now leads to it.
      if (held) visit.querySelector('a').focus();
    }
    request.ready = load();
  }

  // #1243: with a comic up next the options sit just above Coming up rather than inside the card,
  // where they split Read and Done from the comic's own details. With none they join the list context.
  function placeListOptions() {
    const options = $('#reading-list-options');
    const shelf = $('#shelf-sec');
    const anchor = $('#hero').hidden ? (phoneOverview?.matches ? $('#reading-overview') : $('#list-note')) : null;
    if (anchor ? anchor.nextElementSibling === options : shelf.previousElementSibling === options) return;
    const focused = options.contains(document.activeElement) ? document.activeElement : null;
    if (anchor) anchor.after(options);
    else shelf.before(options);
    const target = focused?.getClientRects().length ? focused : (focused ? $('#android-list-options') : null);
    if (target?.getClientRects().length) target.focus({ preventScroll: true });
  }

  function syncReadingProgress() {
    const listId = activeListId();
    const listed = Object.hasOwn(getState().lists, listId ?? '');
    const shown = listed && !$('#hero').hidden;
    // The owner asked for one progress display per screen (2026-12-07). While a comic is up next its
    // panel carries the count and bar, so the ring would only repeat them; it returns once the panel
    // goes, when every comic is read or deferred.
    $('#ring-wrap').hidden = !listed || shown;
    $('#hero-progress').hidden = !shown;
    if (!shown) return;
    const { read, total, deferred } = listReadingProgress(getState(), listId);
    const suffix = deferred ? `. ${deferred} skipped` : '';
    paintGlance(el, { count: $('#hero-progress-count'), fill: $('#hero-progress-fill') },
      { read, total }, ` of ${total} read${suffix}`);
  }

  function syncPhoneOverview() {
    const overview = $('#reading-overview');
    const sub = $('#order-sub');
    const visit = $('#order-visit');
    const ring = $('#ring-wrap');
    const progress = $('#hero-progress');
    const description = $('#order-desc');
    const note = $('#list-note');
    const similarHint = $('#list-similar-hint');
    const moved = [sub, visit, ring, progress, description, note, similarHint];
    const focused = moved.some((entry) => entry.contains(document.activeElement)) ? document.activeElement : null;
    if (phoneOverview.matches) {
      overview.append(...moved);
    } else {
      $('#view-read > .head > .head-left').append(sub, visit, $('#reading-order'), description);
      $('#view-read > .head > .headright').append(ring);
      $('#hero-primary-actions').after(progress);
      $('#reading-body > .list-work').after(note);
      note.after(similarHint);
    }
    placeListOptions();
    syncReadingProgress();
    if (focused?.getClientRects().length) focused.focus({ preventScroll: true });
  }

  const dismissUndoDelete = { label: 'Dismiss', onClick: forgetDeleted };
  const giveUpUndoDelete = { label: 'Give up', onClick: forgetDeleted };

  function setFilter(next) {
    const wanted = READING_FILTERS.some((candidate) => candidate.value === next) ? next : DEFAULT_FILTER;
    if (wanted === filter) return;
    filter = wanted;
    eventFocusIssue = null;
    getSettings().filter = wanted;
    saveSettings();
    const radio = [...document.querySelectorAll('input[name="filter"]')].find((entry) => entry.value === wanted);
    if (radio) radio.checked = true;
    renderRows();
  }

  function endFilterRun({ commit }) {
    if (!filterRunOpen) return;
    filterRunOpen = false;
    filterRunBase = null;
    filterRunAddressed = false;
    if (commit) {
      filterAddressed = true;
      syncHash({ push: true });
    }
  }

  function switchScope(enabled) {
    const id = activeListId();
    const { ok, state } = updateState((current) => setMainEventOnly(current, id, enabled));
    if (!ok || !state.lists[id] || Boolean(state.lists[id].mainEventOnly) !== enabled) return;
    $('#main-event-only').focus();
    announce(enabled ? 'Showing the main event only.' : 'Showing the main event and tie-ins.');
  }

  function wire() {
    $('#main-event-only')?.addEventListener('click', () => switchScope(!ownList(activeListId())?.mainEventOnly));
    $('#show-tie-ins')?.addEventListener('click', () => switchScope(false));
    phoneOverview = globalThis.matchMedia('(max-width: 700px)');
    phoneOverview.addEventListener('change', syncPhoneOverview);
    syncPhoneOverview();
    $('#btn-mark-all-read')?.addEventListener('click', onMarkAllRead);
    const details = $('#list-actions');
    const summary = details.querySelector('summary');
    details.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !details.open) return;
      event.preventDefault();
      summary.focus();
      details.open = false;
    });
    // Build this group once from the shared filter definitions. Rebuilding it with the rows would
    // destroy the active radio and drop keyboard focus, while accepting authored radios would let
    // the controls and predicates disagree.
    const stray = [...document.querySelectorAll('input[name="filter"]')];
    if (stray.length) {
      throw new Error(`The document holds reading filters (${stray.map((r) => r.value).join(', ')}). `
        + 'They are rendered from READING_FILTERS in src/js/lib/readingFilters.js; add it there instead.');
    }
    $('#reading-filters').append(...READING_FILTERS.map((option) => el('label', { class: 'fp' }, [
      el('input', { type: 'radio', name: 'filter', value: option.value }),
      el('span', { text: option.label }),
    ])));
    // A checkbox rather than a fourth radio: it narrows whichever reading filter is chosen instead
    // of replacing it.
    linksInput = el('input', { type: 'checkbox', name: 'library-links-only', value: 'library-links' });
    linksToggle = el('label', { class: 'fp', hidden: true }, [
      linksInput,
      el('span', { text: 'Has checked library links' }),
    ]);
    $('#reading-filters').append(linksToggle);
    linksInput.addEventListener('change', () => {
      linksOnly = linksInput.checked;
      eventFocusIssue = null;
      linksHidden = 0;
      renderRows();
      // Rows vanish silently otherwise; the focused checkbox stays put, so only the count is spoken.
      if (linksOnly && linksHidden) announce(hiddenSentence(linksHidden));
    });
    $('#save-education-settings').addEventListener('click', (event) => {
      if (!isPlainNavigation(event)) return;
      event.preventDefault();
      showView('data', { push: true });
    });

    // The toggle event can arrive after an already queued animation frame. Filling pending rows in
    // the click microtask keeps the opened disclosure ready for that frame; toggle still owns URL state.
    $('#full > summary').addEventListener('click', () => {
      queueMicrotask(() => { if ($('#full').open && rowsPending) renderRows(); });
    });
    $('#full').addEventListener('toggle', () => {
      const routeDriven = applyingRouteToDisclosure;
      applyingRouteToDisclosure = false;
      renderRows();
      if (!routeDriven) syncHash();
    });

    const radios = [...document.querySelectorAll('input[name="filter"]')];
    // Persisted settings are editable data and may name a filter removed by a later build, so only
    // a value represented by the current controls is admitted.
    const wanted = radios.find((radio) => radio.value === getSettings().filter);
    filter = wanted ? wanted.value : DEFAULT_FILTER;
    if (!wanted) {
      getSettings().filter = filter;
      saveSettings();
    }
    const active = radios.find((radio) => radio.value === filter);
    if (active) active.checked = true;

    for (const radio of radios) {
      radio.addEventListener('keydown', (e) => {
        if (e.key.startsWith('Arrow') && !e.ctrlKey && !e.altKey && !e.metaKey) arrowing = true;
      });
      radio.addEventListener('change', (e) => {
        if (arrowing) {
          if (!filterRunOpen) {
            filterRunBase = filter;
            filterRunAddressed = filterAddressed;
            filterRunOpen = true;
          }
          setFilter(e.target.value);
        } else {
          endFilterRun({ commit: true });
          setFilter(e.target.value);
          filterAddressed = true;
          syncHash({ push: true });
        }
        arrowing = false;
      });
    }

    const group = $('#reading-filters');
    const filterSize = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--reading-filter-height', `${group.getBoundingClientRect().height}px`);
    });
    filterSize.observe(group);
    group.addEventListener('pointerdown', () => {
      arrowing = false;
      endFilterRun({ commit: true });
    });
    group.addEventListener('focusout', (e) => {
      if (e.relatedTarget && group.contains(e.relatedTarget)) return;
      arrowing = false;
      endFilterRun({ commit: true });
    });

    $('#btn-rename-list').addEventListener('click', async () => {
      const id = activeListId();
      const list = getState().lists[id];
      if (!list) return;
      const name = await askText({ title: 'Rename list', label: 'List name', value: list.name });
      if (!name) return;
      updateState((state) => renameList(state, id, name));
      announceIfSaved(`Renamed to ${name}.`);
    });

    $('#btn-list-note').addEventListener('click', async () => {
      const id = activeListId();
      const list = getState().lists[id];
      if (!list) return;
      const note = await askNote({
        title: `Note on \u201c${list.name}\u201d`,
        body: 'Notes save on this device and are included in reading-data and complete backups.',
        label: 'Your note about this Reading List',
        value: list.note || '',
      });
      if (note === null) return;
      updateState((state) => setListNote(state, id, note));
      announceIfSaved(note ? 'Note saved.' : 'Note removed.');
    });

    $('#btn-delete-list').addEventListener('click', async () => {
      const id = activeListId();
      const list = getState().lists[id];
      if (!list) return;
      const yes = await askConfirm({
        title: `Remove \u201c${list.name}\u201d from your library?`,
        body: 'Removes your copy, its note and custom order. Comic progress and the original guide stay. You can undo this during this session.',
        confirmLabel: 'Remove from library',
      });
      if (!yes) return;
      const deleted = { list, index: getState().listOrder.indexOf(id), wasActive: getState().active === id };
      const { ok } = updateState((state) => {
        deleted.priorConflicts = identityConflicts(state);
        return deleteList(state, id);
      });
      if (!ok) return;
      offerUndoDelete(deleted);
    });
    $('#btn-duplicate-list').addEventListener('click', () => {
      const id = activeListId();
      const list = getState().lists[id];
      if (!list) return;
      let copyId = null;
      const { ok, state } = updateState((current) => {
        const result = duplicateList(current, id);
        copyId = result.listId;
        return result.state;
      });
      if (!ok || !copyId) {
        announce('That copy could not be saved, so nothing changed.');
        return;
      }
      updateState((current) => setActive(current, copyId));
      announceIfSaved(`Duplicated as ${state.lists[copyId].name}. You are now editing the copy, and read progress stays shared with the original.`);
    });

    $('#btn-export-md').addEventListener('click', onExportMarkdown);
    $('#btn-export-order').addEventListener('click', onExportOrder);
    $('#btn-hydrate').addEventListener('click', () => onHydrate(activeListId()));
    $('#btn-cancel-hydrate').addEventListener('click', onCancelHydrate);

    $('#btn-hero-read').addEventListener('click', (e) => {
      if (isCompleted(getState(), activeListId())) return;
      const issue = upNext(getState(), activeListId());
      if (issue) launch(issue, e);
    });
    getHeroOptions().wire();
    // The title and the cover open the comic's details, which the separate About this comic link
    // used to do. A modified click is left to the browser so a new tab still works.
    for (const link of [$('#hero-title-link'), $('#hero-cover-link')]) {
      link.addEventListener('click', (event) => {
        if (!link.getAttribute('href') || !isPlainNavigation(event)) return;
        event.preventDefault();
        if (isCompleted(getState(), activeListId())) return;
        const issue = upNext(getState(), activeListId());
        const listId = activeListId();
        if (issue && listId) {
          openIssueFocus(issue.issueId, { kind: 'list', id: listId }, {
            view: 'read',
            surface: 'hero',
            issueId: issue.issueId,
            contextId: listId,
          });
        }
      });
    }
    wireDone();
    $('#btn-hero-defer').addEventListener('click', () => {
      const id = activeListId();
      if (isCompleted(getState(), id)) return;
      const issue = upNext(getState(), id);
      if (!issue) return;
      // One result stands at a time, and this save would withdraw an earlier Done or Skip offer
      // anyway, so it ends before the write rather than on the repaint the write causes.
      retireDoneResult();
      const scrollContext = doneScrollContext('hero');
      if (changeDeferral(id, issue.issueId, true, { hero: true }).changed) offerSkipUndo(id, issue.issueId, scrollContext);
    });
    $('#btn-review-deferred').addEventListener('click', openDeferred);
  }

  // Every notice under this key travels between views, so dismissal must withdraw both the notice
  // and its offer. A failed restore uses "Give up" because the buffer may be the only copy left.
  function offerUndoDelete(deleted) {
    lastDeleted = deleted;
    notify('#app-report', `Removed ${deleted.list.name} from your library. Reading progress was kept.`, 'ok', UNDO_DELETE, {
      label: 'Undo removal',
      onClick: undoDelete,
    }, dismissUndoDelete);
  }

  function forgetDeleted() {
    lastDeleted = null;
    clearNotice(UNDO_DELETE);
  }

  function forgetDeletedFor(catalogId, orderName) {
    if (!catalogId || lastDeleted?.list?.catalogId !== catalogId) return null;
    const { name } = lastDeleted.list;
    forgetDeleted();
    const mine = name === orderName ? 'The copy you removed' : `Your copy, ${name},`;
    const msg = `${orderName} is back from the catalog. ${mine} with any changes you had made to it, cannot be put back now.`;
    notify('#app-report', msg, 'ok', UNDO_DELETE, null, dismissUndoDelete);
    return msg;
  }

  function undoDelete() {
    if (!lastDeleted) return;
    const { list, index, wasActive, priorConflicts } = lastDeleted;
    // Refuse both an exact ID collision and a catalog-equivalent list. Restoring either would make
    // navigation choose between two lists that claim the same source order.
    const blocker = getState().lists[list.id] ?? listForCatalogId(getState(), list.catalogId);
    if (blocker) {
      forgetDeleted();
      notify('#app-report', `${list.name} was not put back: ${blocker.name} is in your library already.`, 'ok', UNDO_DELETE, null, dismissUndoDelete);
      return;
    }
    let restored = null;
    const { ok, state } = updateState((current) => {
      const next = restoreList(current, list, { index, active: wasActive });
      if (next === current) return current;
      const guarded = guardIdentityImport(current, next, undefined, priorConflicts);
      if (!guarded.conflict) restored = guarded.state.lists[list.id];
      return guarded.state;
    });
    if (!ok || !restored || state.lists[list.id] !== restored) {
      notify('#app-report', `${list.name} could not be put back: that change could not be saved.`, 'error', UNDO_DELETE, {
        label: 'Try again',
        onClick: undoDelete,
      }, giveUpUndoDelete);
      return;
    }
    forgetDeleted();
    if (wasActive) showView('read');
    announce(`${list.name} is back in your library, in the position it had.`);
  }

  function markCurrentRead(surface = 'hero') {
    retireReaderHelp();
    const listId = activeListId();
    if (isCompleted(getState(), listId)) return;
    const issue = upNext(getState(), listId);
    if (!issue) return;
    const surfaceWasCurrent = DONE_SURFACES[surface].current();
    beginDone(surface);
    const scrollContext = doneScrollContext(surface);
    const wasRead = isRead(getState(), issue.issueId);
    let before = null;
    const { ok, state } = updateState((current) => { before = current; return markRead(current, issue.issueId, true); });
    if (!ok) return;
    const transition = recordDirectProgressSave({ wasRead, state, issueId: issue.issueId });
    if (!transition) return;
    const finish = finishRead(before, state, issue.issueId);
    const next = upNext(getState(), activeListId());
    const { deferred } = listReadingProgress(getState(), activeListId());
    // #874: a section finished by this mark joins the one announcement and Done's result. Finishing
    // the whole list says that instead, which already covers every section in it.
    const milestone = readMilestones(before, getState(), activeListId(), issue.issueId);
    const section = milestone.section && !milestone.list ? ` ${sectionSentence(milestone.section.name)}` : '';
    const said = next ? `${issue.title} marked read.${section} Next up: ${next.title}.`
      : deferred ? `${issue.title} marked read.${section} Only skipped comics left. ${deferred} unread comic${deferred === 1 ? ' is' : 's are'} skipped.`
        : `${issue.title} marked read. ${!$('#all-read').hidden ? 'Main event complete.' : 'That is the whole order finished.'}`;
    announce(withSaveEducation([said, offerDoneUndo(issue, surface, listId, surfaceWasCurrent, scrollContext, section, finish)].filter(Boolean).join(' '), transition));
    celebrate(milestone, issue.issueId);
    if (!next) focusDoneLanding(surface, finish?.includes(listId));
  }

  function render() {
    renderBulkRead();
    if (lastRemoved && !removalContextMatches(lastRemoved)) forgetRemoved(lastRemoved);
    if (doneResult && !doneResult.settling && !doneResultHolds(doneResult)) withdrawDoneResult(doneResult);
    const id = activeListId();
    const list = getState().lists[id];

    $('#reading-body').hidden = !list;
    $('#ring-wrap').hidden = !list;
    renderSaveEducation();

    if (!list) {
      renderAbout();
      $('#order-name').textContent = 'Recap Page';
      $('#order-sub').textContent = 'Curated Reading Lists, tracked locally.';
      // Boot passes through here before it has shown any view whenever there is no list to resume,
      // and isCurrent() already answers yes because the reading view is where the app starts out.
      // The default focus move then put a ring around the Home logotype on every first launch.
      // Only a reader who was looking at the reading view has a place to lose.
      if (isCurrent()) showView('home', { focus: !$('#view-read').hidden });
      return;
    }

    const { read, total, deferred } = listReadingProgress(getState(), id);
    const scope = $('#main-event-only');
    if (scope) {
      scope.hidden = !mainEventIds(list.catalogId, list.itemIds);
      scope.setAttribute('aria-pressed', String(!!list.mainEventOnly));
    }

    $('#order-name').textContent = list.name;
    $('#order-sub').textContent = scope && !scope.hidden && !list.mainEventOnly ? 'Includes tie-ins' : '';
    renderAbout();

    const pct = total ? read / total : 0;
    const listNote = $('#list-note');
    listNote.textContent = list.note || '';
    listNote.hidden = !list.note;
    $('#btn-list-note').textContent = list.note ? 'Edit note' : 'Note';
    $('#ring-arc').setAttribute('stroke-dashoffset', String(RING_CIRCUMFERENCE * (1 - pct)));
    $('#ring-label').textContent = total ? `${Math.round(pct * 100)}%` : '';
    $('#ring-sub').textContent = !total ? 'Nothing in this list' : read === total ? 'All read' : `${read} of ${total} read${deferred ? `. ${deferred} skipped` : ''}`;

    renderHero();
    renderShelf();
    renderRows();
    renderHydrateButton();
  }

  function renderHero() {
    const id = activeListId();
    const completed = isCompleted(getState(), id);
    const issue = completed ? null : upNext(getState(), id);
    const empty = getState().lists[id]?.itemIds.length === 0;
    const { deferred } = listReadingProgress(getState(), id);

    $('#hero').hidden = !issue;
    placeListOptions();
    syncReadingProgress();
    $('#reading-empty').hidden = !empty;
    const full = listProgress(getState(), id);
    $('#all-read').hidden = completed || !!issue || !!deferred || full.read === full.total;
    $('#all-deferred').hidden = completed || !!issue || deferred === 0;
    $('#all-deferred-count').textContent = `${deferred} skipped comic${deferred === 1 ? '' : 's'} left.`;
    // Arriving at a list renders the hero alone, so it may only hide Coming up. Showing it is
    // renderShelf's call, or an empty "0 comics" heading returns under the last comic (#1243).
    if (!issue) $('#shelf-sec').hidden = true;
    if (!issue) {
      const heroCredit = $('#hero-cover-credit');
      if (heroCredit) heroCredit.hidden = true;
      paintHeroLinks(null, id);
      refreshHeroReader(null);
      resetHeroDetails();
      return;
    }

    const presentation = issuePresentation(issue, {
      description: detailsHint(issue),
    });

    // #1061: the cover now shows up to 320px wide, past the 300px portrait_uncanny image, so it asks for
    // the 500px detail image the blurred backdrop below already loads, one request instead of two.
    const heroCover = paintCreditedCover($('#hero-img'), $('#hero-fb'), $('#hero-cover-credit'), issue, 'detail');
    $('#hero-img').alt = heroCover ? `Cover of ${issue.title}` : '';
    $('#hero-fs').textContent = seriesOnly(issue.seriesName);
    $('#hero-fn').textContent = issue.number ? `#${issue.number}` : '';

    paintHeroBackground($('#hero-bg'), issue);

    paintHeroLinks(issue, id);
    refreshHeroReader(issue);

    $('#hero-by').textContent = presentation.byline;
    $('#hero-by').hidden = echoesTitle(presentation.byline, issue.title);
    $('#hero-desc').hidden = !presentation.description;
    $('#hero-desc').textContent = presentation.description;
    const cardFacts = presentation.facts.filter(({ key }) => key === 'Pages' || key === 'Released');
    $('#hero-facts').replaceChildren(...cardFacts.map((item) => fact(item.key, item.value, item.className, item.hint)));
    // #1241: an empty list kept its margins, leaving a blank band on comics with no credits, pages or date.
    $('#hero-facts').hidden = !cardFacts.length;
    const info = $('#btn-hero-info');
    const infoHref = presentation.detailUrl;
    info.hidden = !infoHref;
    if (infoHref) {
      info.href = infoHref;
      info.setAttribute('aria-label', `View on marvel.com: ${issue.title}`);
    } else {
      info.removeAttribute('href');
    }
    paintSummaryLink($('#btn-hero-summary'), issue);
  }
  // Only the title carries the focus-source data, so Back from the details returns focus to the
  // title rather than to the cover, which is hidden from assistive technology.
  function paintHeroLinks(issue, listId) {
    const title = $('#hero-title-link');
    const cover = $('#hero-cover-link');
    title.textContent = issue?.title ?? HERO_NO_ISSUE;
    const href = issue && listId ? formatRoute({ view: 'issue', issueId: issue.issueId, context: { kind: 'list', id: listId } }) : '';
    for (const link of [title, cover]) {
      if (href) link.setAttribute('href', href);
      else link.removeAttribute('href');
    }
    if (href) {
      title.dataset.focusSource = 'hero';
      title.dataset.issueId = String(issue.issueId);
      title.dataset.contextId = listId;
    } else {
      delete title.dataset.focusSource;
      delete title.dataset.issueId;
      delete title.dataset.contextId;
    }
  }
  function resetHeroDetails() {
    $('#hero-desc').textContent = '';
    $('#hero-desc').hidden = true;
    paintSummaryLink($('#btn-hero-summary'), null);
  }

  function refreshHeroReader(issue = upNext(getState(), activeListId())) {
    const reader = issue ? readerPresentation(issue, 'saved') : { launchable: false };
    const button = $('#btn-hero-read');
    button.hidden = !issue || isCompleted(getState(), activeListId()) || !reader.launchable;
    const app = Boolean(issue && appLinkFor(issue));
    button.textContent = readerAction(new Date(), { app });
    button.setAttribute('aria-label', issue ? readerName(issue.title, new Date(), { app })
      : labelledName(readerAction(), ''));
    const catalogId = ownList(activeListId())?.catalogId ?? null;
    getHeroOptions().paint(issue, readingChoices(issue, catalogId, { launchable: !button.hidden, app }));
  }

  function refreshReader() {
    refreshHeroReader();
    renderShelf();
    renderRows();
  }

  function renderShelf() {
    const id = activeListId();
    const shelf = $('#shelf');

    const queued = new Set(isCompleted(getState(), id) ? [] : queuedIssueIds(getState(), id).slice(1, SHELF_SIZE + 1));
    const upcoming = listItems(getState(), id).filter((item) => queued.has(item.issueId));
    $('#shelf-sec').hidden = upcoming.length === 0;
    $('#shelf-note').textContent = `${upcoming.length} ${upcoming.length === 1 ? 'comic' : 'comics'}`;

    preservingFocus(shelf, () => {
      shelf.replaceChildren();

      for (const item of upcoming) {
        const img = el('img', { alt: '', loading: 'lazy' });
        const fb = el('div', { class: 'tf cover-fallback', 'aria-hidden': true }, [
          el('span', { class: 's', text: seriesOnly(item.seriesName) }),
          el('span', { class: 'n', text: item.number ? `#${item.number}` : '?' }),
        ]);
        paintCover(img, fb, item, 'portrait_incredible');

        const short = shortTitle(item.title);
        const year = ymd(item.onSale).slice(0, 4);
        const label = [short, year].filter(Boolean).join(' ');
        const reader = readerPresentation(item, 'saved');
        const app = Boolean(appLinkFor(item));
        const readName = readerName(label, new Date(), { app });
        const context = { kind: 'list', id };

        shelf.append(el('li', { class: 'tile' }, [
          issueFocusAnchor(item, {
            context,
            surface: 'coming',
            className: 'tile-focus',
            children: [
              el('div', { class: 'ph' }, [img, fb]),
              el('div', { class: 'lab' }, [
                el('b', { text: short }),
                year ? el('span', { class: 'visually-hidden', text: year }) : null,
              ]),
            ],
          }),
          el('button', {
            type: 'button',
            class: 'tile-read',
            'aria-label': readName,
            dataset: { key: item.issueId, act: 'open' },
            hidden: !reader.launchable,
            onclick: (e) => { if (activeListId() === id && !isCompleted(getState(), id)) launch(item, e); },
          }, readerAction(new Date(), { app })),
        ]));
      }
    }, {
      primary: 'open',
      fallback: () => ($('#hero').hidden ? null : $('#btn-hero-done')),
    });
  }

  function renderRows() {
    const id = activeListId();
    const rows = $('#rows');
    if (id !== rowCacheListId) {
      rowCache = new Map();
      rowCacheListId = id;
      eventMode = 'issue';
      eventFocusIssue = null;
    }
    const active = document.activeElement;
    const optionKey = rows.contains(active) && active?.dataset?.readingOption ? active.dataset.key : null;

    preservingFocus(rows, () => {
      const desired = [];
      const list = getState().lists[id];
      if (!list) { commitRows(rows, desired); return; }

      const visible = list.mainEventOnly && new Set(readingIssueIds(list));
      const saved = listItems(getState(), id);
      const all = visible ? saved.filter((item) => visible.has(item.issueId)) : saved;
      const empty = all.length === 0;
      const eventLayout = eventReadingLayout(list.catalogId, all);
      if (!eventLayout) {
        eventMode = 'issue';
        eventFocusIssue = null;
      }
      const bookMode = eventMode === 'book';
      $('#full').hidden = empty;
      $('#reading-filters').hidden = empty || bookMode;
      // The summary stays visible while the order is closed, so its total must be current even when
      // the expensive row build below is deferred.
      writeFullSummary(all);
      if (empty) {
        rowsPending = false;
        commitRows(rows, desired);
        return;
      }

      // Before the closed-order return, so a list opened with its order closed still starts unfiltered.
      if (id !== linksOnlyListId) { linksOnlyListId = id; linksOnly = false; }

      // A closed 219-row order has nothing to paint. Opening the native disclosure calls this again,
      // preserving output while avoiding hidden row construction on every progress update.
      if (!$('#full').open) { rowsPending = true; return; }
      rowsPending = false;

      const chooseEventMode = (mode, position) => {
        if (activeListId() !== id || !isCurrent()
          || !eventReadingLayout(list.catalogId, listItems(getState(), id))) return false;
        eventMode = mode;
        eventFocusIssue = position === undefined ? null : eventLayout.issueOrder[position - 1];
        renderRows();
        if (eventFocusIssue !== null) {
          rowCache.get(eventFocusIssue)?.node.querySelector('.row-focus-title')?.focus();
        } else {
          rows.querySelector('[data-act="event-order"]')?.focus();
        }
        return true;
      };
      if (eventLayout) {
        const key = `event-order:${eventMode}`;
        if (!rowCache.has(key)) {
          const controls = eventOrderControls(el, eventMode, (mode) => chooseEventMode(mode), 'event-order-reading');
          rowCache.set(key, { node: el('li', { class: 'row-group' }, [controls]) });
        }
        desired.push(rowCache.get(key).node);
      }
      const currentId = isCompleted(getState(), id) ? null : upNext(getState(), id)?.issueId ?? null;
      // Read the local day once so every row in this pass is judged against one cacheable value.
      const today = localDayString();
      const linked = linkedIssueIds(list, all);
      if (!linked.size) linksOnly = false;
      if (linksToggle) {
        linksToggle.hidden = !linked.size;
        linksInput.checked = linksOnly;
      }
      const bookItems = new Set(eventLayout?.linked);
      const items = bookMode
        ? all.filter((_, index) => !bookItems.has(index + 1))
        : all.filter((item) => item.issueId === eventFocusIssue || (matchesReadingFilter(filter, item)
          && (!linksOnly || linked.has(item.issueId))));
      writeOrderStrip($('#full'), all, bookMode ? DEFAULT_FILTER : filter, !bookMode && linksOnly ? items.length : null);
      if (items.some((item) => editionRelations(list.catalogId, item).length)) {
        if (!rowCache.has('edition-credit')) {
          rowCache.set('edition-credit', { node: el('li', { class: 'edition-attribution' }, [collectedEditionCredit(el)]) });
        }
        desired.push(rowCache.get('edition-credit').node);
      }
      if (hasGcdDetails(items)) {
        if (!rowCache.has('gcd-credit')) {
          rowCache.set('gcd-credit', { node: el('li', { class: 'edition-attribution' }, [gcdDetailsCredit(el)]) });
        }
        desired.push(rowCache.get('gcd-credit').node);
      }
      if (hasTieInRatings(list.catalogId, items)) {
        if (!rowCache.has('rating-credit')) {
          rowCache.set('rating-credit', { node: el('li', { class: 'edition-attribution' }, [tieInRatingCredit(el)]) });
        }
        desired.push(rowCache.get('rating-credit').node);
      }
      const hiddenGaps = !bookMode && linksOnly ? all.filter((item) => !linked.has(item.issueId)).length : 0;
      linksHidden = hiddenGaps;
      if (hiddenGaps) {
        // The gaps stay named while they are hidden, measured against the whole order (decision 4).
        const hidden = hiddenGaps;
        desired.push(el('li', {
          class: 'rail-hint link-only-note',
          text: hiddenSentence(hidden),
        }));
      }

      // Edition progress is computed from the full list, not the filtered subset, so the same book
      // does not report a different total when the reader changes filters.
      const runs = [];
      const runOf = new Map();
      for (const item of all) {
        const last = runs[runs.length - 1];
        if (last && last.name === item.collectedIn) {
          last.total += 1;
          if (item.read) last.read += 1;
        } else {
          runs.push({ name: item.collectedIn, total: 1, read: item.read ? 1 : 0 });
        }
        runOf.set(item.issueId, runs.length - 1);
      }
      const hasEditions = runs.some((run) => run.name);

      if (!items.length) {
        desired.push(el('li', { class: 'rail-hint', text: 'No comics match this filter.' }));
        commitRows(rows, desired);
        return;
      }

      const sectional = !bookMode && items.length === all.length && aboutListId === id
        && aboutCatalogId === list.catalogId ? sectionalReadingRows(aboutSectionalPart, all) : null;
      const addSteps = (key, steps) => {
        if (!steps?.length) return;
        const cacheKey = `source-steps:${key}`;
        const cached = rowCache.get(cacheKey);
        if (cached?.key === aboutSectionalPart) {
          desired.push(...cached.nodes);
          return;
        }
        const nodes = sectionalStepRows(el, steps, {
          className: 'row-group', heading: 'h3', guideId: list.catalogId, onFollow: onFollowSectional,
        });
        rowCache.set(cacheKey, { key: aboutSectionalPart, nodes });
        desired.push(...nodes);
      };
      let shownRun = -1;
      let shownHost = -1;
      // Host dividers judge the saved copy against the whole published vector, not the filtered
      // rows, so a filter keeps them and a changed copy loses them.
      const hosts = !bookMode && aboutListId === id && aboutCatalogId === list.catalogId
        ? hostDividerRows(aboutHostDividers, all) : null;
      const editionTag = hosts ? 'h4' : 'h3';
      const drawnRuns = new Set();
      let headingKey = null;
      headingKeyOf = new Map();
      const eventRows = new Map();
      const addIssueRow = (item, node) => {
        if (bookMode) eventRows.set(item.issueId, node);
        else desired.push(node);
      };
      for (const item of items) {
        if (sectional) addSteps(item.issueId, sectional.before.get(item.issueId));
        const host = hosts?.get(item.issueId);
        if (host && host.index !== shownHost) {
          shownHost = host.index;
          // An edition that runs across a host change shows its heading again under the new host.
          shownRun = -1;
          const hostKey = `host:${host.index}`;
          if (rowCache.get(hostKey)?.key !== host.label) {
            rowCache.set(hostKey, {
              key: host.label,
              node: el('li', { class: 'row-group host-divider' }, [el('h3', { class: 'host-name', text: host.label })]),
            });
          }
          desired.push(rowCache.get(hostKey).node);
        }
        const runIndex = runOf.get(item.issueId);
        if (!bookMode && hasEditions && runIndex !== shownRun) {
          shownRun = runIndex;
          headingKey = null;
          const run = runs[runIndex];
          const heading = sectionHeading(run, runIndex);
          if (heading) {
            const headKey = `${heading}|${run.read}|${run.total}|${editionTag}`;
            // The first copy keeps the plain key the milestone has always used; a repeat under a
            // later host is its own node, since one node cannot sit in two places.
            const cacheKey = drawnRuns.has(runIndex) ? `heading:${runIndex}@${shownHost}` : `heading:${runIndex}`;
            drawnRuns.add(runIndex);
            headingKey = cacheKey;
            const cachedHead = rowCache.get(cacheKey);
            if (cachedHead && cachedHead.key === headKey) desired.push(cachedHead.node);
            else {
              const head = el('li', { class: `row-group${run.read === run.total ? ' is-done' : ''}` }, [
                el(editionTag, { class: 'rg-name', text: heading }),
                el('span', { class: 'rg-count', text: `${run.read} of ${run.total} read` }),
                // #874: a finished section says so in words where its full bar was, not only in colour.
                run.read === run.total ? el('span', { class: 'badge badge-done rg-done' }, [el('span', { 'aria-hidden': 'true', text: '✓' }), 'Complete'])
                  : el('progress', { value: String(run.read), max: String(run.total), 'aria-hidden': 'true' }),
              ]);
              rowCache.set(cacheKey, { key: headKey, node: head });
              desired.push(head);
            }
          }
        }
        if (headingKey) headingKeyOf.set(item.issueId, headingKey);

        const rating = issueRating(getState(), item.issueId);
        const rowKey = `${rowCacheKey(item, currentId, today, getSettings().covers)}|${rating}|${isStateBlocked()}|${!!visible}`;
        const readerKey = JSON.stringify(readerPresentation(item, 'saved'));
        const entry = rowCache.get(item.issueId);
        const cached = entry?.readerKey === readerKey && entry.catalogId === list.catalogId ? entry : null;
        if (cached && cached.key === rowKey) { addIssueRow(item, cached.node); continue; }

        const img = el('img', { alt: '', loading: 'lazy' });
        const fb = el('div', { class: 'rf cover-fallback', 'aria-hidden': true });
        paintCover(img, fb, item, 'portrait_incredible');

        const expanded = entry?.node.querySelector('.row-actions')?.classList.contains('is-open') ?? false;
        const optionsExpanded = entry?.node.querySelector('.row-reading-options-toggle')?.getAttribute('aria-expanded') === 'true';
        const node = el('li', {
          class: `row${item.read ? ' is-read' : ''}${item.issueId === currentId ? ' now' : ''}`,
        }, [
          el('button', {
            type: 'button',
            class: 'cb has-tooltip',
            'aria-pressed': String(item.read),
            'aria-label': `Mark ${item.read ? 'unread' : 'read'}: ${item.title}`,
            dataset: {
              key: item.issueId,
              act: 'read',
              tooltip: item.read ? 'Mark unread' : 'Mark read',
            },
            onclick: () => {
              toggleSavedRead(savedReaderIssue(getState(), item.issueId));
            },
          }, item.read ? '✓' : ''),
          issueFocusAnchor(item, {
            context: { kind: 'list', id },
            surface: 'full-order',
            control: 'cover',
            className: 'thumb row-focus-cover',
            tabIndex: '-1', ariaLabel: `About this comic: ${item.title}`,
            children: [img, fb],
          }),
          el('div', { class: 'row-info' }, [
            issueFocusAnchor(item, {
              context: { kind: 'list', id },
              surface: 'full-order',
              control: 'title',
              className: 'rt row-focus-title',
              children: item.title,
            }),
            el('div', { class: 'rm' }, [
              item.deferred ? el('span', { class: 'badge badge-unknown' }, item.read
                ? 'Read. Stays skipped if marked unread' : 'Skipped') : null,
              tieInRatingLabels(el, list.catalogId, item),
              detailsBadge(el, item),
              item.source === 'manual' ? el('span', { class: 'badge badge-unknown' }, 'by hand') : null,
            ]),
            collectedEditionLabels(el, list.catalogId, item),
            el('button', {
              type: 'button',
              class: `rnote${item.note ? ' has-note' : ''}`,
              'aria-label': item.note
                ? `Edit your note on ${item.title}. It says: ${item.note}`
                : `Add note: ${item.title}`,
              dataset: { key: item.issueId, act: 'note' },
              onclick: () => editIssueNote(item),
            }, item.note ? item.note : 'Add note'),
            rateButton(item, rating),
          ]),
          issueRowActions(item, id, expanded, optionsExpanded),
        ]);
        rowCache.set(item.issueId, { key: rowKey, readerKey, catalogId: list.catalogId, node });
        addIssueRow(item, node);
      }
      if (bookMode) desired.push(...eventBookRows(el, eventLayout, all, {
        catalogId: list.catalogId, heading: 'h3', groupClass: 'row-group',
        issueRow: (item) => eventRows.get(item.issueId), issueContext: { kind: 'list', id },
        openPosition: (position) => chooseEventMode('issue', position),
      }));
      if (sectional) addSteps('after', sectional.after);
      if (!bookMode && items.length !== all.length) {
        desired.push(el('li', { class: 'rail-hint', text: `Showing ${items.length} of ${all.length}.` }));
      }
      commitRows(rows, desired);
    }, {
      primary: 'read',
      fallback: () => {
        if (optionKey) {
          const controls = [...rows.querySelectorAll('[data-act]')].filter((control) => control.dataset.key === optionKey);
          const target = controls.find((control) => control.dataset.act === 'reading-options')
            ?? controls.find((control) => control.dataset.act === 'more');
          if (target) return target;
        }
        return [...document.querySelectorAll('input[name="filter"]')].find((radio) => radio.checked);
      },
    });
  }

  function writeFullSummary(all) {
    const total = all.length;
    $('#full-action').textContent = $('#full').open
      ? 'Hide full Reading List'
      : `View all ${total} comic${total === 1 ? '' : 's'}`;
  }

  function linkedIssueIds(list, all) {
    return new Set(all
      .filter((item) => positionProviders(list.catalogId, item).size)
      .map((item) => item.issueId));
  }

  function hiddenSentence(hidden) {
    return `${hidden} ${hidden === 1 ? 'comic' : 'comics'} without a checked library link ${hidden === 1 ? 'is' : 'are'} hidden.`;
  }

  // Leaving the list and coming back opens it unfiltered again (#1333, decision 8), even when it is
  // the same list, which the list-id reset in renderRows cannot see.
  function resetLinksOnly() {
    if (!linksOnly) return;
    linksOnly = false;
    if (linksInput) linksInput.checked = false;
    renderRows();
  }

  // `shown` is the count after the in-list switch, which the reading filter alone cannot know.
  function writeOrderStrip(details, all, activeFilter, shown = null) {
    const filters = details.querySelector('#reading-filters');
    let strip = details.querySelector('.order-strip');
    if (!strip) strip = details.insertBefore(el('div', { class: 'order-strip' }), filters);
    const total = all.length;
    if (!total) { strip.hidden = true; return; }
    strip.hidden = false;
    const read = all.filter((item) => item.read).length;
    const pct = Math.round((read / total) * 100);
    const children = [
      el('span', { class: 'pbar', 'aria-hidden': 'true' }, el('i', { style: { width: `${pct}%` } })),
      el('span', { class: 'order-pct', text: `${pct}% read` }),
    ];
    if (activeFilter !== DEFAULT_FILTER || shown !== null) {
      const count = shown ?? all.filter((item) => matchesReadingFilter(activeFilter, item)).length;
      children.push(el('span', { class: 'order-shown', text: `Showing ${count} of ${total} comics.` }));
    }
    strip.replaceChildren(...children);
  }

  function moveSavedIssue(listId, issueId, delta) {
    const before = getState().lists[listId]?.itemIds.indexOf(issueId) ?? -1;
    if (before < 0) return;
    const { ok, state } = updateState((current) => moveItem(current, listId, issueId, delta));
    const list = state.lists[listId];
    const after = list?.itemIds.indexOf(issueId) ?? -1;
    if (!ok || after < 0 || after === before) return;
    announce(`Moved ${state.issues[issueId]?.title ?? `Issue ${issueId}`} to position ${after + 1} of ${list.itemIds.length}.`);
  }

  function issueRowActions(item, listId, expanded = false, optionsExpanded = false) {
    const panelId = `row-actions-${item.issueId}`;
    const toggle = el('button', {
      type: 'button',
      class: 'mini row-actions-toggle',
      'aria-expanded': 'false',
      'aria-controls': panelId, 'aria-label': `More actions for ${item.title}`,
      text: 'More actions', dataset: { key: item.issueId, act: 'more' },
    });
    const panel = el('div', { class: 'ract', id: panelId, dataset: { tooltipGroup: 'pass-through' } });
    const root = el('div', { class: 'row-actions' }, [toggle, panel]);
    let options = null;
    const setOpen = (open) => {
      if (open && !panel.childNodes.length) {
        options = fillRowActions(panel, toggle, item, listId, optionsExpanded);
      }
      root.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      if (!open) options?.setOpen(false);
    };
    if (expanded) setOpen(true);
    toggle.addEventListener('click', () => setOpen(!root.classList.contains('is-open')));
    root.addEventListener('focusout', (event) => {
      if (!root.contains(event.relatedTarget)) setOpen(false);
    });
    root.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !root.classList.contains('is-open')) return;
      event.preventDefault();
      setOpen(false);
      focusRemovalTarget(toggle, { avoidFilters: true });
    });
    return root;
  }

  function fillRowActions(panel, toggle, item, listId, optionsExpanded) {
    const reader = readerPresentation(item, 'saved');
    const app = Boolean(appLinkFor(item));
    const rating = issueRating(getState(), item.issueId);
    const choices = readingChoices(item, ownList(listId)?.catalogId ?? null, { launchable: reader.launchable, app });
    let options = null;
    let optionsRoot = null;
    if (choices.length >= 2) {
      const optionsListId = `row-reading-options-list-${item.issueId}`;
      const optionsToggle = el('button', {
        type: 'button', class: 'mini row-reading-options-toggle', text: 'Reading options',
        'aria-expanded': 'false', 'aria-controls': optionsListId,
        dataset: { key: item.issueId, act: 'reading-options' },
      });
      const list = el('ul', { class: 'reading-options-list', id: optionsListId, hidden: true });
      optionsRoot = el('div', { class: 'reading-options row-reading-options' }, [optionsToggle, list]);
      options = createReadingOptions({
        el, root: optionsRoot, toggle: optionsToggle, list, trackRow: true,
        onRead: (issue, event, choice) => {
          const current = savedReaderIssue(getState(), issue?.issueId);
          if (!current || activeListId() !== listId || !ownList(listId)?.itemIds.includes(issue.issueId)) {
            announce('That comic is no longer in this Reading List.');
            return;
          }
          launch(current, event, event.currentTarget, choice);
        },
        focusFallback: () => toggle.focus({ preventScroll: true }),
      });
      options.wire();
      options.paint(item, choices);
      options.setOpen(optionsExpanded);
    }
    const group = (name, children, props = {}) => el('div', {
      class: 'ract-group', role: name ? 'group' : null, 'aria-label': name, ...props,
    }, children);
    const groups = [
      group('Open', [
        el('button', {
          type: 'button', class: 'mini',
          'aria-label': readerName(item.title, new Date(), { app }),
          dataset: { key: item.issueId, act: 'open' },
          hidden: !reader.launchable,
          onclick: (e) => launch(item, e),
        }, readerAction(new Date(), { app })),
        optionsRoot,
        detailUrl(item)
          ? el('a', {
            class: 'mini',
            href: detailUrl(item),
            target: '_blank',
            rel: 'noopener noreferrer',
            'aria-label': `View on marvel.com: ${item.title}`,
            dataset: { key: item.issueId, act: 'info' },
          }, 'View on marvel.com')
          : null,
      ], { hidden: !reader.launchable && !detailUrl(item) && !optionsRoot }),
      !ownList(listId)?.mainEventOnly && group('Order', [
        el('button', {
          type: 'button',
          class: 'mini has-tooltip',
          'aria-label': labelledName('Move up', item.title),
          dataset: { key: item.issueId, act: 'up', tooltip: 'Move up' },
          onclick: () => moveSavedIssue(listId, item.issueId, -1),
        }, [
          el('span', { class: 'mini-icon', 'aria-hidden': 'true', text: '↑' }),
          el('span', { class: 'mini-label', text: 'Move up' }),
        ]),
        el('button', {
          type: 'button',
          class: 'mini has-tooltip',
          'aria-label': labelledName('Move down', item.title),
          dataset: { key: item.issueId, act: 'down', tooltip: 'Move down' },
          onclick: () => moveSavedIssue(listId, item.issueId, 1),
        }, [
          el('span', { class: 'mini-icon', 'aria-hidden': 'true', text: '↓' }),
          el('span', { class: 'mini-label', text: 'Move down' }),
        ]),
      ]),
      // Keep saved notes and ratings in the row, but offer empty prompts only on demand.
      !item.note || rating === null ? group(null, [
        item.note ? null : el('button', {
          type: 'button', class: 'mini',
          'aria-label': `Add note: ${item.title}`,
          dataset: { key: item.issueId, act: 'note' },
          // Opening the dialog closes More, so the dialog's own return lands on a button that is no
          // longer drawn and focus falls to the page. It goes to this comic's shown control instead.
          onclick: async () => {
            await editIssueNote(item);
            const active = document.activeElement;
            if (!active || active === document.body || !active.getClientRects().length) {
              visibleRowControl(item, 'note')?.focus();
            }
          },
        }, 'Add note'),
        rating === null ? el('button', {
          type: 'button', class: 'mini',
          'aria-label': labelledName('Rate this comic', item.title),
          dataset: { key: item.issueId, act: 'rate' },
          disabled: isStateBlocked(),
          onclick: () => rateIssue(item, { focusTarget: () => visibleRowControl(item, 'rate') }),
        }, [el('span', { class: 'star-mark', 'aria-hidden': 'true' }), 'Rate this comic']) : null,
      ], { class: 'ract-group ract-prompts' }) : null,
      !item.read || item.deferred ? group(null, [el('button', {
        type: 'button',
        class: 'mini',
        'aria-label': labelledName(item.deferred
          ? item.read ? 'Clear skip' : 'Put back in line'
          : 'Skip for now', item.title),
        dataset: { key: item.issueId, act: 'defer' },
        onclick: () => changeDeferral(listId, item.issueId, !item.deferred),
      }, item.deferred ? item.read ? 'Clear skip' : 'Put back in line' : 'Skip for now')]) : null,
      group(null, [el('button', {
        type: 'button',
        class: 'mini mini-danger has-tooltip',
        'aria-label': labelledName('Remove from list', item.title),
        dataset: { key: item.issueId, act: 'remove', tooltip: 'Remove from list' },
        onclick: () => removeIssue(listId, item.issueId),
      }, [
        el('span', { class: 'mini-icon', 'aria-hidden': 'true', text: '✕' }),
        el('span', { class: 'mini-label', text: 'Remove from list' }),
      ])]),
    ];
    panel.append(...groups.filter(Boolean));
    return options;
  }

  function finishRead(before, state, issueId) {
    const receipt = history?.finishRead(before, state, [issueId]);
    if (receipt) void receipt.saved.then((result) => {
      if (!result.ok || receipt.cancelled) return;
      announce(receipt.count === 1 ? 'List completed.' : `${receipt.count} lists completed.`);
    });
    return receipt;
  }

  function toggleSavedRead(item, stillCurrent = () => true) {
    if (!item || savedReaderIssue(getState(), item.issueId) !== item || !stillCurrent()) {
      announce('That saved comic changed. Open its current details before marking progress.');
      return;
    }
    const wasRead = isRead(getState(), item.issueId);
    let before = null;
    const { ok, state } = updateState((current) => { before = current; return toggleRead(current, item.issueId); });
    if (!ok) return;
    const transition = recordDirectProgressSave({ wasRead, state, issueId: item.issueId });
    const finish = !wasRead && finishRead(before, state, item.issueId);
    const undo = finish && isCurrent()
      ? offerDoneUndo(item, 'hero', activeListId(), true, null, '', finish) : '';
    const milestone = readMilestones(before, state, activeListId(), item.issueId);
    const reached = milestone.list ? ' That is the whole order finished.'
      : milestone.section ? ` ${sectionSentence(milestone.section.name)}` : '';
    announce(withSaveEducation(
      `${item.title} ${isRead(state, item.issueId) ? 'marked read' : 'marked unread'}.${reached}${undo ? ` ${undo}` : ''}`,
      transition,
    ));
    celebrate(milestone, item.issueId);
  }

  // #874: the moment plays on what shows each milestone, a finished section's badge in the full list
  // and the wrap-up's cheer, once the repaint the mark caused has drawn them. A full list that is
  // closed, or filtered past the section, has no badge on screen to play it on.
  function celebrate({ section, list }, issueId) {
    const key = headingKeyOf.get(Number(issueId)) ?? `heading:${section?.index}`;
    const head = section ? rowCache.get(key)?.node : null;
    if (head?.classList.contains('is-done')) playMilestone(head.querySelector('.rg-done'));
    if (list) playMilestone($('#list-wrap-up-cheer'));
  }

  // A row draws a comic's note and Rate controls in one of two places, and on a phone the prompts sit
  // inside More, which closes when a dialog opens. So focus returns to whichever of this comic's
  // controls is drawn now, and to its More actions button when none is, never to a hidden one.
  function visibleRowControl(item, act) {
    const shown = (wanted) => [...document.querySelectorAll(`#rows [data-act="${wanted}"]`)]
      .find((node) => node.dataset.key === String(item.issueId) && node.getClientRects().length) ?? null;
    return shown(act) ?? shown('more');
  }

  // Rating from the list (owner, 19 Nov 2026: "It's not intuitive to know that I would have to go into
  // the comic's details to find out more and rate the comic"). The same dialog as the details page,
  // with the same words; focus comes back to this row's button, which saving redraws.
  function rateButton(item, rating) {
    const label = rating === null ? 'Rate this comic' : `Your rating: ${rating}/5`;
    const control = () => visibleRowControl(item, 'rate');
    return el('button', {
      type: 'button',
      class: `rrate${rating === null ? '' : ' is-rated'}`,
      'aria-label': rating === null ? labelledName(label, item.title) : shownName([label], `Edit rating for ${item.title}`),
      dataset: { key: item.issueId, act: 'rate' },
      // The same withdrawal as the details page's button: no rating can be saved while saved
      // reading data cannot be read.
      disabled: isStateBlocked(),
      onclick: () => rateIssue(item, { focusTarget: control }),
    }, [el('span', { class: 'star-mark', 'aria-hidden': 'true' }), label]);
  }

  async function editIssueNote(item, isCurrent = () => true) {
    const held = savedReaderIssue(getState(), item?.issueId);
    if (!held || !isCurrent()) {
      announce('That saved comic is no longer available for notes.');
      return;
    }
    const note = await askNote({
      title: `Note on \u201c${held.title}\u201d`,
      body: 'Notes save on this device and are included in reading-data and complete backups.',
      label: 'Your note about this comic',
      value: getState().notes[held.issueId] || '',
    });
    if (note === null) return;
    if (savedReaderIssue(getState(), held.issueId) !== held || !isCurrent()) {
      announce('Note not saved. Reopen this comic’s details and try again.');
      return;
    }
    const { ok } = updateState((state) => setIssueNote(state, held.issueId, note));
    if (ok) announce(note ? `Note saved on ${held.title}.` : `Note removed from ${held.title}.`);
  }

  function wireShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (!isCurrent() || e.metaKey || e.ctrlKey || e.altKey) return;
      if ($('dialog[open]')) return;
      const target = document.activeElement;
      if (!shortcutAllowed(target, e.key)) return;
      if (!getState().lists[activeListId()]) return;
      if (isCompleted(getState(), activeListId())) return;

      if (e.key === 'Enter') {
        const issue = upNext(getState(), activeListId());
        if (!issue) return;
        e.preventDefault();
        launch(issue, e, $('#btn-hero-read'));
      } else if (e.key === 'd' || e.key === 'D') {
        if (getSettings().readingShortcut === false || e.repeat) return;
        e.preventDefault();
        markCurrentRead();
      }
    });
  }
  function renderHydrateButton() {
    const pending = pendingIssueIds(getState()).length;
    $('#btn-hydrate').hidden = pending === 0 || isHydrationActive();
    $('#btn-hydrate').textContent = `Fetch details for ${pending} comic${pending === 1 ? '' : 's'}`;
    $('#btn-cancel-hydrate').hidden = !isHydrationActive();
  }

  function renderHydration(status) {
    const box = $('#hydration-status');
    const said = hydrationAnnouncement(status);
    announceState('hydration', said.state, said.msg);
    if (!status || status.phase === 'idle') { box.hidden = true; renderHydrateButton(); return; }
    box.hidden = false;
    if (status.phase === 'running') {
      box.textContent = `Fetching details ${status.done} of ${status.total}…`;
    } else if (status.phase === 'cancelled') {
      box.textContent = `Stopped after ${status.done} of ${status.total}. Progress was kept.`;
    } else {
      box.textContent = 'All details fetched.';
    }
    renderHydrateButton();
  }


  function setFullOrderFromRoute(open) {
    const full = $('#full');
    if (full.open === open) return;
    const active = document.activeElement;
    if (!open && active && full.contains(active) && active !== full.querySelector('summary')) {
      full.querySelector('summary').focus({ preventScroll: true });
    }
    applyingRouteToDisclosure = true;
    full.open = open;
  }

  function filterTraversalSnapshot({ push = false } = {}) {
    return {
      shown: filterRunOpen && !push ? filterRunBase : filter,
      showFilter: filterRunOpen && !push ? filterRunAddressed : filterAddressed,
    };
  }

  function invalidateRowCache() {
    rowCache = new Map();
    rowCacheListId = null;
    rowsPending = false;
  }

  function removalContextMatches(removed, state = getState()) {
    const list = state.lists[removed.listId];
    // Rename and list notes retain these references; structural edits and dataset adoption do not.
    // A failed restore can retain both while latching writes, so identity is not sufficient alone.
    return !isStateBlocked() && list?.itemIds === removed.itemIds
      && list.collectedIn === removed.editions && !list.itemIds.includes(removed.issueId);
  }

  function forgetRemoved(removed) {
    if (!removed || lastRemoved !== removed) return false;
    lastRemoved = null;
    const focused = document.activeElement;
    clearNotice(UNDO_REMOVE);
    if (focused && !focused.isConnected) focusCurrentView();
    return true;
  }

  function focusRemovalTarget(target, { avoidFilters = false } = {}) {
    if (target && target !== document.body && target.isConnected && target.getClientRects().length) {
      target.focus();
      target.scrollIntoView({ block: 'nearest' });
      const filters = avoidFilters ? $('#reading-filters') : null;
      if (!filters || filters.hidden || !filters.getClientRects().length) return;
      const filterBounds = filters.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      const style = getComputedStyle(target);
      const ring = parseFloat(style.outlineWidth) + Math.max(0, parseFloat(style.outlineOffset));
      const top = rect.top - ring;
      if (filterBounds.bottom > 0 && filterBounds.top < window.innerHeight
        && top < filterBounds.bottom && rect.bottom + ring > filterBounds.top
        && rect.left - ring < filterBounds.right && rect.right + ring > filterBounds.left) {
        window.scrollBy({ top: top - filterBounds.bottom, left: 0, behavior: 'instant' });
      }
    } else {
      focusCurrentView();
    }
  }

  function offerUndoRemove(removed, failed = false) {
    const msg = failed
      ? `${removed.title} could not be put back: that change could not be saved.`
      : `Removed ${removed.title} from ${getState().lists[removed.listId].name}. Reading progress was kept.`;
    notify('#app-report', msg, failed ? 'error' : 'ok', UNDO_REMOVE, {
      label: failed ? 'Try again' : 'Undo remove',
      onClick: () => undoRemove(removed),
    }, {
      label: 'Dismiss',
      onClick: () => { if (forgetRemoved(removed)) focusCurrentView(); },
    });
  }

  function removeIssue(listId, issueId) {
    let removed = null;
    const { ok, state } = updateState((current) => {
      const list = current.lists[listId];
      const index = list?.itemIds.indexOf(issueId) ?? -1;
      if (index < 0) return current;
      const next = removeFromList(current, listId, issueId);
      removed = {
        listId, issueId, index,
        priorConflicts: identityConflicts(current),
        title: current.issues[issueId]?.title ?? `Issue ${issueId}`,
        collectedIn: list.collectedIn?.[issueId],
        deferred: isDeferred(current, listId, issueId),
        mainEventOnly: list.mainEventOnly,
        itemIds: next.lists[listId].itemIds,
        editions: next.lists[listId].collectedIn,
      };
      return next;
    });
    if (!ok || !removed || !removalContextMatches(removed, state)) {
      announce(ok ? 'That comic is no longer in this list. Nothing was removed.'
        : 'That comic could not be removed: the change was not saved.');
      focusRemovalTarget(document.activeElement);
      return;
    }
    lastRemoved = removed;
    offerUndoRemove(removed);
    // notify scrolls the report after the row's successor has received focus.
    focusRemovalTarget(document.activeElement);
  }

  function undoRemove(removed) {
    if (lastRemoved !== removed || !removalContextMatches(removed)) {
      forgetRemoved(removed);
      announce('That removal can no longer be undone.');
      focusRemovalTarget(document.activeElement);
      return;
    }
    let restored = null;
    const { ok, state } = updateState((current) => {
      if (!removalContextMatches(removed, current)) return current;
      const next = restoreRemovedIssue(current, removed.listId, removed.issueId, removed);
      if (next === current) return current;
      const guarded = guardIdentityImport(current, next, undefined, removed.priorConflicts);
      if (!guarded.conflict) restored = guarded.state.lists[removed.listId];
      return guarded.state;
    });
    // Store repaints synchronously and can spend this record on success or foreign-state adoption.
    // Only an actual saved insertion proves success; the current global offer is not the result.
    if (!ok || !restored || state.lists[removed.listId] !== restored) {
      if (lastRemoved === removed && removalContextMatches(removed)) offerUndoRemove(removed, true);
      else announce(`${removed.title} could not be put back. That removal can no longer be undone.`);
      focusCurrentView();
      return;
    }
    forgetRemoved(removed);
    const target = isCurrent() && activeListId() === removed.listId && $('#full').open
      ? [...$('#rows').querySelectorAll('[data-act="read"]')]
        .find((control) => Number(control.dataset.key) === restored.itemIds[removed.index])
      : null;
    focusRemovalTarget(target);
    announce(`${removed.title} is back in ${restored.name}, in its original position.`);
  }

  function openDeferred() {
    if (!Object.hasOwn(getState().lists, activeListId() ?? '')) {
      announce('That Reading List is no longer saved.');
      return;
    }
    endFilterRun({ commit: false });
    filterAddressed = true;
    setFullOrderFromRoute(true);
    setFilter('deferred');
    renderRows();
    showView('read', { push: true, focus: false });
    const radio = [...document.querySelectorAll('input[name="filter"]')].find((item) => item.value === 'deferred');
    (radio ?? $('#full > summary')).focus();
  }

  // Skip's Undo comes through here too, so putting a comic back is one path whichever control asks.
  // Its guard is checked inside the transaction, against the state the write would replace, and a
  // guard that fails writes and says nothing, leaving the refusal to the caller that set it.
  function changeDeferral(listId, issueId, value, { hero = false, guard = null, focus = true } = {}) {
    let changed = false;
    let guarded = false;
    const { ok, state } = updateState((current) => {
      if (guard && !guard(current)) {
        guarded = true;
        return current;
      }
      const next = setDeferred(current, listId, issueId, value);
      changed = next !== current;
      return next;
    });
    if (guarded) return { ok, changed: false, guarded, state };
    if (!ok || !changed) {
      announce(ok ? 'That comic changed, so nothing new was saved.'
        : 'That change could not be saved.');
      return { ok, changed: false, guarded, state };
    }
    const title = state.issues[issueId]?.title ?? `Issue ${issueId}`;
    announce(value ? `Skipped ${title}.`
      : `Put ${title} back in line.`);
    if (!focus) return { ok, changed, guarded, state };
    if (hero) {
      const target = upNext(state, listId) ? '#btn-hero-defer'
        : listReadingProgress(state, listId).deferred ? '#all-deferred-h' : '#list-wrap-up-h';
      $(target).focus({ preventScroll: true });
    } else if (document.activeElement === document.body || !document.activeElement?.getClientRects().length) {
      // Rebuilt narrow rows close their actions panel, so its matching control cannot take focus.
      const more = [...$('#rows').querySelectorAll('[data-act="more"]')]
        .find((control) => Number(control.dataset.key) === issueId);
      focusRemovalTarget(more, { avoidFilters: true });
    } else if (document.activeElement?.dataset?.act === 'defer') {
      focusRemovalTarget(document.activeElement, { avoidFilters: true });
    }
    return { ok, changed, guarded, state };
  }

  // ---------------------------------------------------------------- Done's result and Undo

  // Done and D changed saved progress with nothing on screen but the next title, and the way back
  // from a mis-tap, a stray D or a held key was the full Reading List. The result names the comic
  // under the control that was used, and Undo puts back exactly what Done replaced. It retires after
  // DONE_RESULT_MS, defined at the end of this module, unless the reader is pointing at it or has
  // focus inside it.
  let doneResult = null;

  function doneScrollContext(surface) {
    if (surface !== 'hero' || typeof window === 'undefined' || !isCurrent()) return null;
    const rect = $('#btn-hero-done').getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) return null;
    return { listId: activeListId(), x: window.scrollX, y: window.scrollY };
  }

  function revealCoveredDone(result, context) {
    if (!context || doneResult !== result || !doneResultHolds(result) || !result.node?.isConnected
      || context.listId !== activeListId() || window.scrollX !== context.x || window.scrollY !== context.y) return;
    const rail = document.querySelector('.rail-header');
    if (!rail) return;
    const style = window.getComputedStyle(rail);
    if (style.position !== 'fixed' || style.visibility !== 'visible') return;
    const bar = rail.getBoundingClientRect();
    const notice = result.node.getBoundingClientRect();
    if (Math.max(0, bar.left, notice.left) < Math.min(window.innerWidth, bar.right, notice.right)
      && Math.max(0, bar.top, notice.top) < Math.min(window.innerHeight, bar.bottom, notice.bottom)) {
      result.node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  }

  function wireDone() {
    const done = $('#btn-hero-done');
    done.addEventListener('click', () => markCurrentRead());
    // A focused button acts on every Enter keydown, auto-repeats included. Measured in Edge on
    // 2026-10-25: one press and three repeats of Enter on Done marked all four comics of a
    // four-issue list. D already ignores a held key, and Undo hands focus back to Done, so a held
    // Enter on Undo would otherwise run Done again on the comic it had just put back.
    done.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.repeat) event.preventDefault();
    });
  }

  // What Undo needs unchanged to put back exactly what Done replaced. Held by reference: a rename or
  // a note keeps a list's arrays, while a reorder, an addition, a removal, a deferral and another
  // tab's save each replace them. The queue catches any other read change in the list, which would
  // leave a different comic up next after Undo.
  function doneContext(listId, issueId, state = getState(), surface = 'hero') {
    const list = state.lists[listId];
    return {
      surface, listId, issueId, itemIds: list?.itemIds, deferred: list?.deferredIssueIds,
      readAt: state.read[issueId], queued: queuedIssueIds(state, listId).join(), scope: list?.mainEventOnly,
    };
  }

  function doneContextHolds(context, state = getState()) {
    const now = doneContext(context.listId, context.issueId, state);
    return !isStateBlocked() && DONE_SURFACES[context.surface].current() && state.active === context.listId
      && !!now.itemIds && now.scope === context.scope
      && (!context.finish || history.canUndoFinish(context.finish))
      && (!isCompleted(state, context.listId) || context.finish?.includes(context.listId))
      && now.itemIds === context.itemIds && now.deferred === context.deferred
      && now.readAt === context.readAt && now.queued === context.queued;
  }

  const doneResultHolds = (result) => !result.context || doneContextHolds(result.context);

  // Each Done says where its result goes, where focus lands and when its offer stands. The hero's
  // result goes after its command group, so nothing above the pressed control moves, as with the
  // reader hint; when Done finished the queue the hero is gone, and the heading that replaced it,
  // which already takes focus, is where the reader is looking. Home's Continue reading has a Done of
  // its own for the same list. Auto-completion can hide that card on the next repaint, so the result
  // goes outside it and focus goes to the Home heading rather than the disappearing card. Each offer
  // stands only while the view it was made in is showing.
  const DONE_SURFACES = {
    hero: {
      button: '#btn-hero-done',
      current: () => isCurrent(),
      anchor: () => [['#hero', '#hero-primary-actions'], ['#all-deferred', '#all-deferred-h'], ['#all-read', '#all-read-h'], ['#list-wrap-up', '#list-wrap-up-h']]
        .find(([section]) => !$(section).hidden)?.[1],
      landing: () => [['#hero', '#btn-hero-done'], ['#all-deferred', '#all-deferred-h'], ['#all-read', '#all-read-h'], ['#list-wrap-up', '#list-wrap-up-h']]
        .find(([section]) => !$(section).hidden)?.[1],
    },
    home: {
      button: '#btn-chero-done',
      current: () => !$('#view-home').hidden,
      anchor: () => ($('#home-continue').hidden ? null : '#chero-actions'),
      landing: () => ($('#home-continue').hidden ? null : $('#btn-chero-done').hidden ? '#chero-h' : '#btn-chero-done'),
    },
  };

  function doneResultAnchor(surface) {
    const selector = DONE_SURFACES[surface].anchor();
    return selector ? $(selector) : null;
  }

  // The next Done ends the earlier result before it saves, so the repaint never withdraws a result
  // from under focus. Focus inside it goes to the Done that was pressed, the control the new press
  // belongs to. One result exists at a time, so Done in either place ends the other's offer.
  function beginDone(surface) {
    if (doneResult?.node?.contains(document.activeElement)) $(DONE_SURFACES[surface].button).focus({ preventScroll: true });
    retireDoneResult();
  }

  // Only a saved mark is offered back: a refused write has been reported already, and its rollback
  // left nothing for Undo to reverse. What this returns joins Done's own announcement, because the
  // result is deliberately not a live region and that announcement is the one thing said.
  function offerDoneUndo(issue, surface, listId, surfaceWasCurrent, scrollContext, reached = '', finish = null) {
    if (!isRead(getState(), issue.issueId) || activeListId() !== listId) return '';
    const result = { issueId: issue.issueId, title: issue.title, offered: true, surface };
    result.context = doneContext(listId, issue.issueId, getState(), surface);
    result.context.finish = finish;
    // A route change during insertion can otherwise leave an offer after its repaint has passed.
    if ((surfaceWasCurrent && !doneResultHolds(result))
      || !paintDoneResult(result, `Marked ${issue.title} read.${reached}`, 'ok', 'Undo')) return '';
    if (surfaceWasCurrent && !doneResultHolds(result)) {
      if (doneResult === result) retireDoneResult();
      return '';
    }
    if (scrollContext) revealCoveredDone(result, scrollContext);
    return 'Undo is available.';
  }

  // Skip for now on the hero moved the comic out of the way with nothing on screen to say where it
  // went, and the way back was the skipped filter in the full Reading List. Its result is Done's,
  // with the same context rules, placement, expiry and withdrawal, because what Undo must find
  // unchanged is the same: the list's order, its skipped set, the comic's read mark and the queue.
  // Only the hero offers it; a row's Skip already sits beside its own Put back in line.
  function offerSkipUndo(listId, issueId, scrollContext) {
    const title = getState().issues[issueId]?.title ?? `Issue ${issueId}`;
    const result = { kind: 'skip', issueId, title, offered: true, surface: 'hero' };
    result.context = doneContext(listId, issueId, getState(), 'hero');
    if (!doneResultHolds(result) || !paintDoneResult(result, `Skipped ${title}.`, 'ok', 'Undo')) return;
    revealCoveredDone(result, scrollContext);
  }

  function doneResultButtons(result, label) {
    if (result.kind !== 'skip') {
      return [el('button', {
        type: 'button', class: 'quiet', 'aria-label': labelledName(label, `mark ${result.title} unread`),
        onclick: () => undoDone(result),
      }, label)];
    }
    return [
      el('button', {
        type: 'button', class: 'quiet', 'aria-label': `Undo, put ${result.title} back in line`,
        onclick: () => undoSkip(result),
      }, label),
      ...($('#all-deferred').hidden ? [el('button', { type: 'button', class: 'quiet', onclick: openDeferred }, 'See skipped comics')] : []),
    ];
  }

  // Where focus goes when Skip's result is replaced or withdrawn under it: Skip itself while its
  // disclosure is open, as Done's result hands focus to Done, and otherwise wherever Done's would.
  function focusResultLanding(result) {
    if (result.kind === 'skip' && !$('#hero').hidden && $('#hero-more-actions')?.open) {
      $('#btn-hero-defer').focus({ preventScroll: true });
    } else {
      focusDoneLanding(result.surface);
    }
  }

  // Undo goes through the same deferral path as Put back in line, guarded inside its transaction by
  // the context the offer was made against, so another tab's save or an edit the withdrawal missed
  // refuses rather than writes. A pressed Undo that is no longer offered says nothing: the button
  // is gone, and the only approved words for this case are the refusal's, which would be untrue.
  function undoSkip(result) {
    if (doneResult !== result || !result.offered) return;
    const { listId } = result.context;
    const focused = result.node?.contains(document.activeElement);
    let outcome;
    result.settling = true;
    try {
      outcome = changeDeferral(listId, result.issueId, false, {
        guard: (current) => doneContextHolds(result.context, current), focus: false,
      });
    } finally {
      result.settling = false;
    }
    const { ok, changed, state } = outcome;
    if (ok && changed && state === getState() && !isDeferred(state, listId, result.issueId)) {
      Object.assign(result, { offered: false, context: doneContext(listId, result.issueId, getState(), result.surface) });
      paintDoneResult(result, `Put ${result.title} back in line.`, 'ok');
      focusResultLanding(result);
    } else if (!ok && doneContextHolds(result.context)) {
      // The deferral path has said the save failed and the rollback left the comic skipped, so the
      // same offer stands for another try. A repaint during the attempt can have moved focus off it.
      if (focused && doneResult === result && !result.node.contains(document.activeElement)) result.button?.focus();
    } else {
      refuseDoneUndo(result, ok);
    }
  }

  // One paragraph in the shared notice pattern. A later phase replaces it where it stands, so a
  // second click of Undo lands on the confirmation rather than on whatever would move up into its
  // place, unless the hero or end state it stood in has since been hidden.
  function paintDoneResult(result, msg, kind, label = null) {
    const inPlace = result.node?.isConnected && result.node.getClientRects().length > 0;
    const anchor = inPlace ? null
      : result.surface === 'home' && result.context.finish?.includes(result.context.listId)
        ? $('#home-continue') : doneResultAnchor(result.surface);
    if (!inPlace && !anchor) {
      if (doneResult === result) retireDoneResult();
      return false;
    }
    const buttons = label ? doneResultButtons(result, label) : [];
    // Every phase is the confirmation, or the failure, of a change to saved progress, so no hint may
    // sit over it (#855): tooltips.js keeps hints clear of content marked this way.
    const node = el('p', {
      id: 'done-result', class: `notice notice-${kind}${buttons.length ? ' notice-act' : ''}`, dataset: { keepUncovered: '' },
    }, [
      el('span', { class: 'grow', text: msg }), ...buttons,
    ]);
    node.addEventListener('pointerenter', () => holdDoneResult(result, 'pointer', true));
    node.addEventListener('pointerleave', () => holdDoneResult(result, 'pointer', false));
    node.addEventListener('focusin', () => holdDoneResult(result, 'focus', true));
    node.addEventListener('focusout', (event) => {
      if (!node.contains(event.relatedTarget)) holdDoneResult(result, 'focus', false);
    });
    if (doneResult && doneResult !== result) retireDoneResult();
    if (inPlace) {
      result.node.replaceWith(node);
    } else {
      result.node?.remove();
      anchor.after(node);
    }
    Object.assign(result, { node, button: buttons[0] ?? null, holds: new Set() });
    doneResult = result;
    scheduleDoneRetire(result);
    return true;
  }

  function scheduleDoneRetire(result) {
    clearTimeout(result.timer);
    result.timer = setTimeout(() => { if (doneResult === result) retireDoneResult(); }, DONE_RESULT_MS);
  }

  function holdDoneResult(result, reason, held) {
    if (doneResult !== result) return;
    if (held) result.holds.add(reason);
    else result.holds.delete(reason);
    if (result.holds.size) {
      clearTimeout(result.timer);
      result.timer = null;
    } else {
      scheduleDoneRetire(result);
    }
  }

  // Navigation, the next Done and the timeout end the result and any offer it carries. Removed
  // rather than hidden, for the reason the reader hint is.
  function retireDoneResult() {
    const result = doneResult;
    doneResult = null;
    if (!result) return;
    clearTimeout(result.timer);
    result.node?.remove();
  }

  // A repaint that leaves Undo unable to put back exactly what Done replaced withdraws the offer
  // there and then, rather than leaving a button that could only refuse when pressed.
  function withdrawDoneResult(result) {
    const focused = result.node?.contains(document.activeElement);
    retireDoneResult();
    if (focused) focusResultLanding(result);
  }

  // The Done that was pressed, which always shows a comic again after a successful Undo, and
  // otherwise the heading Done itself sends focus to: the end state's in the reading view, the
  // card's on Home.
  function focusDoneLanding(surface, finishing = false) {
    const target = surface === 'home' && finishing ? null : DONE_SURFACES[surface].landing();
    if (target) $(target).focus({ preventScroll: true });
    else focusCurrentView();
  }

  // Store repaints synchronously, and the repaint would see Undo's own write as a change of context
  // and withdraw the result mid-transaction, so the result is marked as settling until the outcome
  // is known. The context is checked inside the transaction, against the state the write replaces,
  // and only the saved state proves success, as with removal Undo.
  async function undoDone(result) {
    if (doneResult !== result || !result.offered) {
      announce(`Undo is no longer available for ${result.title}.`);
      return;
    }
    const focused = result.node?.contains(document.activeElement);
    let undone = false;
    let outcome;
    result.settling = true;
    try {
      outcome = updateState((current) => {
        if (!doneContextHolds(result.context, current)) return current;
        undone = true;
        return markRead(current, result.issueId, false);
      });
    } finally {
      result.settling = false;
    }
    const { ok, state } = outcome;
    if (ok && undone && state === getState() && !isRead(state, result.issueId)) {
      if (result.context.finish) {
        result.offered = false;
        result.settling = true;
        const reversed = await history.undoFinish(result.context.finish);
        result.settling = false;
        if (result !== doneResult) return;
        if (!reversed.ok || state !== getState() || activeListId() !== result.context.listId) {
          retireDoneResult();
          if (!reversed.ok) announce('Marked unread. Check your completed lists before continuing.');
          return;
        }
      }
      const next = queuedIssueIds(state, result.context.listId)[0] === result.issueId;
      const message = `Marked ${result.title} unread.${next ? ' It is up next again.' : ''}`;
      Object.assign(result, { offered: false, context: doneContext(result.context.listId, result.issueId, getState(), result.surface) });
      paintDoneResult(result, message, 'ok');
      focusDoneLanding(result.surface);
      announce(message);
    } else if (!ok && doneContextHolds(result.context)) {
      // The Store's alert has already said why the write failed, so this adds the retry beside the
      // comic rather than a second announcement.
      const shown = paintDoneResult(result, `${result.title} is still marked read: that change could not be saved.`, 'error', 'Try again');
      if (focused && shown) result.button.focus();
      else if (focused) focusDoneLanding(result.surface);
    } else {
      refuseDoneUndo(result, ok);
    }
  }

  // The backstop. A change of context withdraws the offer on the repaint that makes it, so this is
  // reached by another tab's save landing under the press or by a press the withdrawal missed.
  function refuseDoneUndo(result, speak) {
    const focused = result.node?.contains(document.activeElement);
    const message = result.kind === 'skip' ? 'Undo is no longer available because the Reading List changed.'
      : `Undo is no longer available because the Reading List changed. You can still mark ${result.title} unread in the full Reading List.`;
    Object.assign(result, { offered: false, context: null });
    paintDoneResult(result, message, 'warn');
    if (focused) focusResultLanding(result);
    if (speak) announce(message);
  }

  return {
    enterAbout: () => renderAbout({ arrival: true }),
    // Back and Forward return the disclosure to how this history entry left it, because the scroll
    // position the entry restores was measured with About at that height.
    restoreAbout: (open) => renderAbout({ open }),
    aboutOpen: () => $('#order-desc').open,
    aboutReady: () => aboutRequest?.ready,
    retireDoneResult,
    markReadFromHome: () => markCurrentRead('home'),
    toggleSavedRead,
    editIssueNote,
    openDeferred,
    currentFilter: () => filter,
    endFilterRun,
    filterTraversalSnapshot,
    forgetDeleted,
    forgetDeletedFor,
    hasRowsPending: () => rowsPending,
    invalidateRowCache,
    render,
    renderHero,
    refreshReader,
    renderHydration,
    renderRows,
    resetLinksOnly,
    setFilter,
    setFilterAddressed: (value) => { filterAddressed = value; },
    setFullOrderFromRoute,
    wire,
    wireShortcuts,
  };
}

// How long Done's result stays once nothing holds it. The coordinator set it on 2026-10-25 under the
// owner's delegation, on #829: the row toggle stays the untimed way to mark a comic unread, so the
// timeout retires a shortcut rather than a capability. Exported so the checks follow a new length.
export const DONE_RESULT_MS = 10000;
