import {
  CATALOG_SHELVES,
  catalogEntries,
  catalogEntryKey,
  catalogFacets,
  decadeSections,
  defaultPath,
  eraSections,
  facetLabel,
  filterByFacet,
  filterBySpotlightKind,
  groupCatalog,
  modernTimelineEventBadge,
  modernTimelineFeaturedCard,
  modernTimelineEntries,
  modernTimelineLists,
  pathPlacements,
  resolveReadingPaths,
  searchCatalog,
  shelfLists,
  sortSpotlightStories,
  titleMatchesFirst,
  spotlightKindLabel,
  spotlightSortLabel,
  timelineCheckpointTargets,
  timelineFamilyEraStops,
  timelineDrawOrder,
  timelineSectionStops,
  visibleFirstStopGuides,
} from '../lib/catalog.js';
import { completionState, listForCatalogId, listProgress } from '../lib/model.js';
import { coverageMatches, coverageText, DEFAULT_LINK_FILTER, storyCoverage } from '../lib/libraryLinks.js';
import { createCollectionNavigation } from './shared/collection-navigation.js';
import { linkNarrowing } from './shared/library-link-filter.js';
import { createFilterSelect } from './shared/filter-select.js';
import { attachClearButton } from './shared/clear-field.js';

const FILTER_THRESHOLD = 12;

// One index preserves listForCatalogId's first-listOrder answer without repeating its linear scan
// for every story, which is material at the accepted saved-list ceiling.
function savedByCatalog(state) {
  const saved = new Map();
  for (const id of Array.isArray(state?.listOrder) ? state.listOrder : []) {
    const list = state?.lists?.[id];
    if (list?.catalogId && !saved.has(list.catalogId)) saved.set(list.catalogId, list);
  }
  return saved;
}

// The reading a stop is shown and counted by, and whether it is finished: its first saved reading,
// else its first. Timeline stories list the shallowest first, a followed stop the one its path names.
function storyStep(state, story, saved, isCompleted) {
  const list = defaultPath(story, (candidate) => saved.has(candidate.id));
  const own = list ? saved.get(list.id) : null;
  const key = list ? catalogEntryKey(list) : story?.key ?? null;
  const name = list?.name ?? story?.name ?? own?.name ?? 'Reading List';
  if (!own) return { key, name, done: false, read: 0, total: 0 };
  const progress = listProgress(state, own.id);
  return {
    key,
    name,
    done: Boolean(isCompleted(state, own.id)) || completionState(progress.read, progress.total) === 'done',
    read: progress.read,
    total: progress.total,
  };
}

// Every stop on the whole timeline with its number and how far the reader is through it. A stop's
// number is its place in the canonical order, the order the position above counts, so the Continue
// bar, the cards and "You are here" can never disagree. The number goes on the stop's first reading,
// which is always drawn in order. A stop with a second reading drawn as its own card, as Civil War
// has, keeps its status on whichever reading the reader follows, the card "You are here" marks.
export function timelineStops(state, stories, { isCompleted = () => false } = {}) {
  const saved = savedByCatalog(state);
  return (Array.isArray(stories) ? stories : []).map((story, index) => {
    const first = story?.lists?.[0];
    return {
      number: index + 1,
      numberKey: first ? catalogEntryKey(first) : story?.key ?? null,
      ...storyStep(state, story, saved, isCompleted),
    };
  });
}

export function modernTimelinePosition(state, stories, { dropped = 0, isCompleted = () => false } = {}) {
  if (Number.isInteger(dropped) && dropped > 0) return { kind: 'unavailable', dropped };

  const ordered = Array.isArray(stories) ? stories : [];
  const total = ordered.length;
  if (!total) return { kind: 'empty', completed: 0, total: 0 };

  const saved = savedByCatalog(state);
  for (let completed = 0; completed < total; completed += 1) {
    const step = storyStep(state, ordered[completed], saved, isCompleted);
    if (!step.done) {
      return { kind: 'current', storyKey: step.key, storyName: step.name, completed, total };
    }
  }

  return { kind: 'complete', completed: total, total };
}

// Where the reader is on one bundled path: its first unfinished stop, and how many of its stops are
// finished in all. The whole timeline counts the run finished before its first open stop; a path
// counts a stop finished out of order too, because "3 of 10 stops complete" is read as a total
// (#897).
export function followedPathPosition(state, stories, { dropped = 0, isCompleted = () => false } = {}) {
  if (Number.isInteger(dropped) && dropped > 0) return { kind: 'unavailable', dropped };

  const ordered = Array.isArray(stories) ? stories : [];
  const total = ordered.length;
  if (!total) return { kind: 'empty', completed: 0, total: 0 };

  const saved = savedByCatalog(state);
  let current = null;
  let completed = 0;
  ordered.forEach((story, index) => {
    const step = storyStep(state, story, saved, isCompleted);
    if (step.done) completed += 1;
    else current ??= { storyKey: step.key, storyName: step.name, stop: index + 1 };
  });
  return current
    ? { kind: 'current', ...current, completed, total }
    : { kind: 'complete', completed: total, total };
}

// A bundled path's stops as the stories the follow mode shows, in the path's order. Each leads with
// the reading the path names, so a stop with nothing saved shows that reading rather than whichever
// sibling the catalog lists first.
export function followedPathStories(path) {
  return (path?.stops ?? []).map((stop) => {
    const named = stop.lists.find((list) => list.id === stop.stepId) ?? stop.lists[0];
    return {
      key: stop.key,
      name: stop.name,
      lists: [named, ...stop.lists.filter((list) => list !== named)],
    };
  });
}

export function createCatalogView({
  announce,
  clearLoadNotice,
  el,
  elements,
  getState = () => ({ listOrder: [], lists: {}, read: {} }),
  isCurrent = () => true,
  isCompleted = () => false,
  linkFilter = null,
  loadCatalog,
  notifyDropped,
  onFollowChange = () => {},
  onFollowCanonical = () => {},
  onLoadFailure,
  onSortChange,
  presentation,
}) {
  const stateByShelf = new Map(CATALOG_SHELVES.map((shelf) => [
    shelf.key,
    { facet: 'all', query: '', spotlight: 'all', sort: null, path: null },
  ]));
  const generationByShelf = new Map();
  const categoryPickers = new Map();
  const spotlightPickers = { kind: null, sort: null };
  const clearByShelf = new Map();
  const syncClear = (key) => clearByShelf.get(key)?.sync();
  let announceTimer = null;
  let followFirst = false;
  let stopOpener = null;
  // One-shot, set by Back to the Timeline and taken by the very next Timeline render, which that
  // button starts at once, so it can never move focus on a later visit.
  let landOnStop = false;
  let timelineContext = null;
  let timelinePendingGeneration = null;
  let timelinePositionSignature = null;

  function announceResult(message, key) {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      if (isCurrent(key)) announce(message);
    }, 500);
  }

  function timelineProgressText(position) {
    const stop = position.total === 1 ? 'timeline stop' : 'timeline stops';
    return `${position.completed} of ${position.total} ${stop} complete.`;
  }

  function pathCount(position) {
    return `${position.completed} of ${position.total} stop${position.total === 1 ? '' : 's'} complete`;
  }

  function pathProgressText(position) {
    return `${pathCount(position)}.`;
  }

  function timelinePositionMessage(position, context) {
    if (context.follow) return followedPositionMessage(position, context);
    if (position.kind === 'current') {
      const progress = timelineProgressText(position);
      return context.visibleStoryKeys.has(position.storyKey)
        ? `You are here: ${position.storyName}. ${progress}`
        : `Your current timeline stop, ${position.storyName}, is hidden by the current search or filter. ${progress}`;
    }
    if (position.kind === 'complete') {
      const stop = position.total === 1 ? 'timeline stop is' : 'timeline stops are';
      return `Modern Timeline complete. All ${position.total} ${stop} complete.`;
    }
    if (position.kind === 'unavailable') {
      const entry = position.dropped === 1 ? 'entry is' : 'entries are';
      return `Your timeline position is unavailable because ${position.dropped} catalog ${entry} incomplete and cannot be shown.`;
    }
    return null;
  }

  function followedPositionMessage(position, context) {
    if (position.kind === 'current') {
      const progress = pathProgressText(position);
      return context.visibleStoryKeys.has(position.storyKey)
        ? `You are here: ${position.storyName}, stop ${position.stop} of ${position.total}. ${progress}`
        : `Your current stop, ${position.storyName}, is hidden by the current search or filter. ${progress}`;
    }
    if (position.kind === 'complete') {
      return `${context.follow.name} complete. All ${position.total} stops are complete.`;
    }
    if (position.kind === 'unavailable') {
      const entry = position.dropped === 1 ? 'entry is' : 'entries are';
      return `Your place on this path is unavailable because ${position.dropped} catalog ${entry} incomplete and cannot be shown.`;
    }
    return null;
  }

  function timelineSignature(position, context) {
    return JSON.stringify([
      context.follow?.id ?? null,
      position.kind,
      position.storyKey ?? null,
      position.completed ?? null,
      position.total ?? null,
      position.dropped ?? null,
      position.kind === 'current' ? context.visibleStoryKeys.has(position.storyKey) : null,
      context.narrowed,
    ]);
  }

  function paintTimelineContext(context, { announceChange = false } = {}) {
    const locate = context.follow ? followedPathPosition : modernTimelinePosition;
    let position = locate(getState(), context.stories, {
      dropped: context.dropped,
      isCompleted,
    });
    // A followed path draws one card for each stop, as the reading it was counted by when drawn. A
    // save in another tab can count the stop by another of its readings without redrawing it, so the
    // place stays on the card the stop has rather than reading as hidden by a search (#897).
    const drawn = position.kind === 'current' ? context.drawn?.get(position.stop) : null;
    if (drawn) position = { ...position, storyKey: drawn.key, storyName: drawn.title };
    // Painted on every call, before the signature check: a comic read inside the current stop moves
    // its "2 of 5 read" without moving the position, and the position's signature cannot see that.
    const stops = context.follow ? [] : timelineStops(getState(), context.stories, { isCompleted });
    presentation.paintTimelineStops?.(context.root, stops);
    paintNextStop(context.follow ? null : position, stops);
    const signature = timelineSignature(position, context);
    const message = timelinePositionMessage(position, context);
    if (announceChange && signature === timelinePositionSignature) {
      return { changed: false, message, position };
    }
    presentation.paintTimelinePosition?.(context.root, position, {
      message,
      narrowed: context.narrowed,
      showFull: context.narrowed ? () => void showFullTimeline() : null,
      ...(context.follow ? { showFullLabel: 'Clear filters' } : {}),
      visibleStoryKeys: context.visibleStoryKeys,
      // A path's own progress, beside "You are here" on the card it marks (#897).
      ...(context.follow && position.kind === 'current'
        ? { progress: `Stop ${position.stop} of ${position.total} · ${pathCount(position)}` }
        : {}),
    });
    timelinePositionSignature = signature;
    if (announceChange && message) announceResult(message, 'catalog');
    return { changed: true, message, position };
  }

  function commitTimelineContext({
    drawn = null,
    dropped,
    follow = null,
    generation,
    narrowed,
    root,
    stories,
    visibleStories,
  }) {
    if (generation !== generationByShelf.get('catalog')) return null;
    timelinePendingGeneration = null;
    timelineContext = {
      drawn,
      dropped,
      follow,
      narrowed,
      root,
      stories,
      visibleStoryKeys: new Set(visibleStories.map((story) => story.key)),
    };
    return paintTimelineContext(timelineContext);
  }

  function refreshProgress() {
    if (!isCurrent('catalog') || !timelineContext || timelinePendingGeneration !== null) return false;
    return paintTimelineContext(timelineContext, { announceChange: true }).changed;
  }

  // The Continue bar under the heading: where the reader goes next on the whole timeline. It shows
  // only once the reader has read something on it, because a first-time reader's way in is the
  // setup card, and a followed path numbers its own stops. It is not a live region: "You are here"
  // and the announcer already say the same thing to a screen reader.
  function paintNextStop(position, stops) {
    const nodes = elements.next?.();
    if (!nodes?.section) return;
    const complete = position?.kind === 'complete' && position.total > 0;
    const stop = position?.kind === 'current' ? stops[position.completed] : null;
    const started = stops.some((entry) => entry.done || entry.read > 0);
    nodes.section.hidden = !started || (!complete && !stop);
    if (nodes.section.hidden) return;
    nodes.section.classList.toggle('is-complete', complete);
    nodes.heading.textContent = complete ? 'You have read every stop so far.' : 'Your next stop';
    nodes.stop.hidden = complete;
    nodes.go.hidden = complete;
    if (nodes.browse) nodes.browse.hidden = !complete;
    nodes.progress.hidden = complete;
    if (complete) return;
    nodes.stop.textContent = `Stop ${stop.number} of ${position.total}: ${position.storyName}`;
    // The line keeps its place while empty, so progress changing in another tab never shifts the
    // stops below the bar; measured here it moved the page by one line (22 pixels) otherwise.
    nodes.progress.classList.toggle('is-empty', !(stop.read > 0));
    nodes.progress.textContent = `${stop.read} of ${stop.total} read`;
  }

  function hideNextStop() {
    const section = elements.next?.()?.section;
    if (section) section.hidden = true;
  }

  // The stop the bar names is the card "You are here" marks. When a search or filter has hidden it,
  // the narrowing is let go first, as the note beside a hidden stop offers.
  async function goToCurrentStop() {
    const results = elements.shelf('catalog').results;
    const target = results.querySelector('[aria-current="step"] .catalog-card-preview')
      ?? results.querySelector('[aria-current="step"]');
    if (!target) {
      await showFullTimeline();
      return;
    }
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    target.focus({ preventScroll: true });
  }

  function narrowingLabel(key, lists, state) {
    const labels = [];
    if (key === 'spotlights' && state.spotlight !== 'all') {
      labels.push(spotlightKindLabel(state.spotlight));
    }
    if (state.facet !== 'all') labels.push(facetLabel(lists, state.facet));
    return labels.length ? ` in ${labels.join(' and ')}` : '';
  }

  function renderFilters(key, lists, searchable) {
    const state = stateByShelf.get(key);
    const nodes = elements.shelf(key);
    const options = catalogFacets(lists);
    nodes.filters.hidden = !searchable || options.length < 2;
    if (state.facet !== 'all' && lists.length
      && filterByFacet(lists, state.facet).length === lists.length) {
      state.facet = 'all';
      announceResult('That filter includes every Reading List here. Showing all.', key);
    }
    if (nodes.filters.hidden) return;
    // A dropdown rather than a row of pills, as on every other page (owner direction, 2026-12-07).
    let picker = categoryPickers.get(key);
    if (!picker) {
      picker = createFilterSelect({
        el,
        id: `${key}-category`,
        label: 'Category',
        onChange: (facet) => {
          stateByShelf.get(key).facet = facet;
          void render(key);
        },
      });
      // The group name lets the Android filter sheet summarize this choice like the radios it sits beside.
      picker.select.name = `${key}-category`;
      categoryPickers.set(key, picker);
      // Character spotlights names the group with the dropdown's visible caption, as Sort and Show
      // beside it do (UX-14, #830), so a second, hidden name would only repeat it there.
      nodes.filters.replaceChildren(...(key === 'spotlights' ? [] : [
        el('legend', { class: 'visually-hidden', text: 'Filter the catalog by category' }),
      ]), picker.root);
    }
    picker.setOptions(options.map(({ key: facet, label, count }) => ({ value: facet, text: `${label} (${count})` })), state.facet);
  }
  // The page carries Sort and Show as rows of radios. Each row becomes one dropdown built from its own
  // caption, values and wording, so no choice is renamed, and keeps its group name so the Android sheet
  // can summarize, restore and reset it (owner direction, 2026-12-07).
  function spotlightPicker(controls, onChange) {
    const radios = [...controls];
    const group = radios[0]?.closest?.('fieldset');
    if (!group) return null;
    const picker = createFilterSelect({
      el,
      id: radios[0].name,
      label: group.querySelector('legend')?.textContent.trim() ?? '',
      onChange,
    });
    picker.select.name = radios[0].name;
    picker.setOptions(
      radios.map((radio) => ({ value: radio.value, text: radio.nextElementSibling?.textContent.trim() || radio.value })),
      radios.find((radio) => radio.checked)?.value,
    );
    group.replaceChildren(picker.root);
    return picker;
  }

  function syncSpotlightControls() {
    const state = stateByShelf.get('spotlights');
    if (spotlightPickers.sort) spotlightPickers.sort.select.value = state.sort === 'popularity' ? 'popularity' : 'current-order';
  }

  // The path an address follows, and the way back to the whole timeline, kept outside the results so
  // a search typed into a long path does not close "About this path" with every keystroke. Paths are
  // no longer chosen here (#1603): an address that names one, or a stop's return, still follows it.
  function paintFollowControl(followed) {
    const nodes = elements.follow?.();
    if (!nodes) return;
    nodes.wrap.hidden = !followed;
    nodes.name.textContent = followed?.name ?? '';
    nodes.description.textContent = followed?.description ?? '';
    nodes.source.textContent = followed ? `Source: ${followed.sourceOrigin}` : '';
  }

  // "Jump to a section" (#1603): a period of the whole timeline, by the marker drawn where it starts.
  // A jump moves focus and nothing else, so the address, the saved progress and the narrowing stay
  // as they were. The form is kept while its periods are unchanged, so a search typed beside it does
  // not reset the choice, and is rebuilt with focus kept on it when a narrowing drops or adds one.
  let sectionTargets = [];
  function paintSectionJump(targets) {
    sectionTargets = targets;
    const box = elements.follow?.()?.sections;
    if (!box) return;
    box.hidden = targets.length === 0;
    const signature = targets.map((target) => target.key).join('|');
    if (box.dataset.sections === signature) return;
    box.dataset.sections = signature;
    const active = box.ownerDocument?.activeElement ?? null;
    const focused = Boolean(active && box.contains?.(active));
    box.replaceChildren(...(targets.length ? [createCollectionNavigation({
      el,
      id: 'catalog-section-jump',
      label: 'Jump to a section',
      entries: targets.map(({ key, name }) => ({ id: key, name })),
      isCurrent: () => isCurrent('catalog') && sectionTargets.length > 0,
      getTarget: (id) => (sectionTargets.some((target) => target.key === id)
        ? elements.shelf('catalog').results.querySelector(`#timeline-section-${id}`)
        : null),
      choose: 'Choose a destination',
    })] : []));
    if (focused) box.querySelector('select')?.focus();
    syncFilterPanel();
  }

  // S2 (owner, 2026-12-12): the jump, the category and the library-link filters share one Filters
  // disclosure, so the first card reaches the first screen. It starts closed on every visit, and while
  // a category or library-link filter is in force it is opened and kept open, so a filter that hides
  // cards is never out of sight. Otherwise closing it is the reader's own choice, and nothing
  // remembers it.
  const heldPanels = new WeakSet();
  function narrowingInForce() {
    const state = stateByShelf.get('catalog');
    const linking = linkFilter ? linkFilter.current('catalog').coverage !== 'off' : false;
    return state?.facet !== 'all' || linking;
  }
  function holdFilterPanel(panel) {
    if (heldPanels.has(panel) || !panel.addEventListener) return;
    heldPanels.add(panel);
    const held = () => !panel.hidden && narrowingInForce();
    panel.querySelector?.('summary')?.addEventListener('click', (event) => {
      if (panel.open && held()) event.preventDefault();
    });
    // A backstop for any other way the disclosure is closed.
    panel.addEventListener('toggle', () => {
      if (!panel.open && held()) panel.open = true;
    });
  }
  function syncFilterPanel() {
    const follow = elements.follow?.();
    const panel = follow?.panel;
    if (!panel) return;
    holdFilterPanel(panel);
    const nodes = elements.shelf('catalog');
    panel.hidden = Boolean(follow.sections?.hidden && nodes.filters?.hidden && (!nodes.links || nodes.links.hidden));
    if (!panel.hidden && narrowingInForce()) panel.open = true;
  }

  // One numbered list in the path's order rather than era and year rows: a path is read in its own
  // order, and Marvel Knights to Planet X's chapters are not in year order. Each stop keeps the
  // path's numbering however far a search narrows the list, and says the year it starts. Returns
  // each drawn stop's card by its step, for the jump and for a return from a stop.
  function renderFollowedPath(root, path, entries, jump = null, linkText = null) {
    const stopOf = new Map(path.stops.map((stop) => [stop.key, stop]));
    const cards = new Map();
    const list = el('ol', { class: 'path-stops', 'aria-label': `${path.name} stops` });
    for (const entry of entries) {
      const stop = stopOf.get(entry.groupKey);
      if (!stop) continue;
      const card = presentation.catalogCard(entry, { surface: 'catalog', level: 'h2', linkText });
      cards.set(stop.stepId, {
        card, key: entry.key, position: stop.position, title: entry.lists[0]?.name ?? stop.name,
      });
      list.append(el('li', {
        class: 'path-stop',
        value: String(stop.position),
        dataset: { pathStop: stop.stepId },
      }, [
        el('span', { class: 'path-stop-marker', 'aria-hidden': 'true', text: String(stop.position) }),
        el('p', {
          class: 'path-stop-meta',
          text: `Stop ${stop.position} of ${stop.total}${stop.year == null ? '' : ` · Starts ${stop.year}`}`,
        }),
        card,
      ]));
    }
    if (jump) root.append(jump(cards));
    root.append(list);
    return cards;
  }

  // The jump the path's own page had, moved with it (#897): to any stop by name, or to the next
  // unfinished one, which is the stop marked You are here. Drawn only while the whole path is shown,
  // because a search or filter would leave its numbering contradicting the list beneath it.
  function pathJump(path, stories, isLive) {
    return (cards) => el('div', { class: 'path-jump', id: 'catalog-path-navigation' }, [
      createCollectionNavigation({
        el,
        id: 'catalog-path-jump',
        label: 'Jump to stop',
        entries: path.stops.map((stop) => ({ id: stop.stepId, name: cards.get(stop.stepId)?.title ?? stop.name })),
        isCurrent: isLive,
        getTarget: (id) => {
          const title = cards.get(id)?.card.querySelector?.('.catalog-card-title') ?? null;
          title?.setAttribute('tabindex', '-1');
          return title;
        },
        getNext: () => {
          const state = getState();
          const saved = savedByCatalog(state);
          const index = stories.findIndex((story) => !storyStep(state, story, saved, isCompleted).done);
          return index < 0 ? { kind: 'complete' } : { kind: 'target', id: path.stops[index].stepId };
        },
      }),
    ]);
  }

  // Back to a path from a stop opened or previewed on it returns focus to that stop's Open or Preview,
  // as the path's own page did, and brings it into view, because arriving scrolls to the top of a list
  // that can run to 78. A Preview reopened by Back then returns focus there when it closes.
  function restoreStopOpener(opener, path, cards) {
    if (opener?.pathId !== path.id) return;
    const card = [...cards.values()].map((entry) => entry.card)
      .find((candidate) => candidate.dataset?.story === `list:${opener.catalogId}`);
    const control = card?.querySelector?.(`[data-act="${opener.act}"]`);
    if (!control?.isConnected) return;
    control.focus({ preventScroll: true });
    control.scrollIntoView?.({ block: 'center' });
  }

  async function render(key, { isCurrent: isRequestCurrent = () => true } = {}) {
    const generation = (generationByShelf.get(key) ?? 0) + 1;
    generationByShelf.set(key, generation);
    const current = () => generation === generationByShelf.get(key) && isCurrent(key) && isRequestCurrent();
    if (key === 'catalog') {
      timelineContext = null;
      timelinePendingGeneration = generation;
      timelinePositionSignature = null;
      sectionTargets = [];
    }
    const shelf = CATALOG_SHELVES.find((candidate) => candidate.key === key);
    const state = stateByShelf.get(key);
    const nodes = elements.shelf(key);
    // Taken by this render alone, so a later one, for a search typed meanwhile, cannot move focus.
    const opener = key === 'catalog' ? stopOpener : null;
    if (key === 'catalog') stopOpener = null;
    const land = key === 'catalog' && landOnStop;
    if (key === 'catalog') landOnStop = false;
    nodes.results.replaceChildren(el('p', { class: 'rail-hint', text: 'Loading the catalog…' }));
    presentation.setSetupGuideVisibility?.(key, false);
    clearLoadNotice();
    syncClear(key);

    let catalog;
    try {
      catalog = await loadCatalog();
    } catch (error) {
      if (!current()) return;
      if (key === 'catalog') {
        timelineContext = null;
        timelinePendingGeneration = null;
        paintSectionJump([]);
        hideNextStop();
      }
      nodes.results.replaceChildren();
      nodes.filters.hidden = true;
      nodes.filters.replaceChildren();
      categoryPickers.delete(key);
      nodes.search.hidden = true;
      await onLoadFailure({
        error,
        key,
        retry: () => render(key),
        isCurrent: current,
      });
      return;
    }
    if (!current()) return;

    if (catalog.dropped) notifyDropped(key, catalog.dropped);
    // Following a bundled path narrows the Modern Timeline to that path's stops, every one of them
    // and in the path's own order, including a stop no other screen places on the Timeline (#897).
    // A path that no longer resolves, because the catalog dropped it, is let go rather than shown as
    // an empty timeline, and the address is corrected to say so. An address from the retired Reading
    // paths page follows the path it names, or the first path when it names none, as that page did,
    // and is rewritten as the Timeline's own.
    const paths = key === 'catalog' ? resolveReadingPaths(catalog.paths, catalog.lists) : [];
    const named = paths.find((candidate) => candidate.id === state.path) ?? null;
    const retired = key === 'catalog' && followFirst;
    const followed = named ?? (retired ? paths[0] ?? null : null);
    if (key === 'catalog') followFirst = false;
    if (key === 'catalog' && (retired || state.path !== (followed?.id ?? null))) {
      state.path = followed?.id ?? null;
      onFollowCanonical();
    }
    if (key === 'catalog') {
      paintFollowControl(followed);
      if (followed) paintSectionJump([]);
    }
    const followedStories = followed ? followedPathStories(followed) : null;
    const owned = (list) => Boolean(listForCatalogId(getState(), list.id));
    // A placement points at readings that already have a home, so those count as no stop here. An
    // option that is itself a timeline event stays the stop it is: the card is drawn in its place
    // and carries its key, so the position and "X of N" still wait for it to be read.
    // A retired guide is no longer a stop: its storylines are drawn as cards under its heading (#1594).
    const sectionalGroups = key === 'catalog' && !followed ? catalog.sectionalGroups ?? [] : [];
    const placements = sectionalGroups.filter((group) => !group.retired);
    const timelineSections = sectionalGroups.flatMap((group) => (group.retired && group.section ? [group.section] : []));
    const mine = followed
      ? followedStories.map((story) => defaultPath(story, owned))
      : key === 'catalog'
        ? modernTimelineLists(catalog.lists)
        : shelfLists(catalog.lists, key);
    const timelineStopIds = new Set(key === 'catalog' && !followed ? mine.map((list) => list.id) : []);
    const canonicalTimelineStories = key === 'catalog' ? followedStories ?? groupCatalog(mine) : null;
    nodes.results.replaceChildren();
    if (!mine.length && !placements.length) {
      nodes.filters.hidden = true;
      nodes.search.hidden = true;
      if (nodes.links) nodes.links.hidden = true;
      nodes.results.append(el('p', { class: 'rail-hint', text: shelf.empty }));
      if (key === 'catalog') {
        paintSectionJump([]);
        commitTimelineContext({
          dropped: catalog.dropped,
          follow: followed,
          generation,
          narrowed: false,
          root: nodes.results,
          stories: canonicalTimelineStories,
          visibleStories: [],
        });
      }
      return;
    }

    const searchable = mine.length > FILTER_THRESHOLD;
    nodes.search.hidden = !searchable;
    if (!searchable && state.query) {
      state.query = '';
      nodes.query.value = '';
      syncClear(key);
    }
    renderFilters(key, mine, searchable);
    if (nodes.links) {
      nodes.links.hidden = false;
      linkFilter?.paint(key);
    }
    if (key === 'catalog') syncFilterPanel();
    if (key === 'catalog') {
      presentation.ensureSetupGuideFeature(catalog.lists, key, modernTimelineFeaturedCard, {
        hidden: Boolean(followed) || state.facet !== 'all' || Boolean(state.query)
          || (linkFilter ? linkFilter.current(key).coverage !== 'off' : false),
      });
    }
    if (key === 'spotlights') syncSpotlightControls();

    const inSpotlight = key === 'spotlights'
      ? filterBySpotlightKind(mine, state.spotlight)
      : mine;
    // Library links narrow after the category and search. Each card counts the list it opens, so the
    // other filters never change a card's count (owner ruling on #1333, revising decision 3).
    const links = linkFilter ? linkFilter.current(key) : { ...DEFAULT_LINK_FILTER };
    const linking = links.coverage !== 'off';
    const linkCount = (list) => storyCoverage([list], links.provider);
    const narrow = (lists) => {
      const searched = searchCatalog(filterByFacet(lists, state.facet), state.query);
      return linking ? searched.filter((list) => coverageMatches(linkCount(list), links.coverage)) : searched;
    };
    const shown = narrow(inSpotlight);
    // A reading stays on its placement when the reader's narrowing would keep the list itself, or
    // when the search names the placement or the reading as the card shows them.
    const placed = placements.map((placement) => ({
      ...placement,
      options: placement.options.filter((option) => narrow([{
        ...option.list,
        keywords: [...(option.list.keywords ?? []), placement.name, option.label],
      }]).length),
    })).filter((placement) => placement.options.length)
      .map((placement) => {
        const stop = placement.options.find((option) => timelineStopIds.has(option.list.id))?.list;
        return {
          ...placement,
          lists: placement.options.map((option) => option.list),
          ...(stop ? { stopKey: catalogEntryKey(stop) } : {}),
        };
      });
    const placedStopIds = new Set(placed.flatMap((placement) => placement.options
      .filter((option) => timelineStopIds.has(option.list.id))
      .map((option) => option.list.id)));
    const linkWhere = linkNarrowing(links);
    const narrowed = state.facet !== 'all' || Boolean(state.query) || linking;
    const linkText = linking ? (story) => coverageText(linkCount(story.lists[0]), links.provider) : null;
    const sortSentence = key === 'spotlights'
      ? ` Sorted by ${spotlightSortLabel(state.sort).toLowerCase()}.`
      : '';
    if (!shown.length && !placed.length) {
      const where = narrowingLabel(key, mine, state);
      const message = linking
        ? followed
          ? `No stops on ${followed.name}${state.query ? ` match “${state.query}”` : ''}${where}${linkWhere}.`
          : state.query
            ? `No Reading Lists match “${state.query}”${where || ` in ${shelf.heading}`}${linkWhere}.`
            : `No Reading Lists${where || ` in ${shelf.heading}`}${linkWhere}.`
        : followed
          ? state.query
            ? `No stops on ${followed.name} match “${state.query}”${where}.`
            : `No stops on ${followed.name}${where || ' in that category'}.`
          : state.query
            ? `No Reading Lists match “${state.query}”${where}.`
            : `No Reading Lists${where || ' in that category'}.`;
      nodes.results.append(el('p', { class: 'rail-hint', text: message }));
      if (key === 'catalog') paintSectionJump([]);
      // An empty result's way out is the "Show all" button in the filter summary just above it
      // (decision 10); a second copy here would give two controls of one name.
      const position = key === 'catalog'
        ? commitTimelineContext({
          dropped: catalog.dropped,
          follow: followed,
          generation,
          narrowed,
          root: nodes.results,
          stories: canonicalTimelineStories,
          visibleStories: [],
        })
        : null;
      announceResult(`${message}${sortSentence}${position?.message ? ` ${position.message}` : ''}`, key);
      return;
    }

    const entries = (key === 'catalog' && !followed ? modernTimelineEntries : catalogEntries)(shown)
      .filter((story) => !story.lists.some((list) => placedStopIds.has(list.id)));
    const listed = key === 'spotlights'
      ? titleMatchesFirst(sortSpotlightStories(entries, state.sort), state.query)
      : entries;
    const stories = [...listed, ...placed];
    const shownLists = listed.length + placed.reduce((sum, placement) => sum + placement.options.length, 0);
    // Paths live on Modern Timeline since #897, so only it says where one starts. Elsewhere the
    // sentence named a path the page offers no way to follow (UX-14, #830).
    const firstStops = followed || key !== 'catalog'
      ? []
      : visibleFirstStopGuides(listed, pathPlacements(catalog.paths, catalog.lists), presentation.chosenPath);
    if (firstStops.length) {
      const startsByPath = new Map();
      for (const { guide, placement } of firstStops) {
        const start = startsByPath.get(placement.pathId) ?? { name: placement.pathName, guides: [] };
        start.guides.push(guide.name);
        startsByPath.set(placement.pathId, start);
      }
      const directions = [...startsByPath.values()].map(({ name, guides }, index) => (
        `${index === 0 ? 'Start' : 'start'} ${name} with ${guides.join(' or ')}`
      ));
      nodes.results.append(el('p', {
        class: 'rail-hint shelf-orientation',
        text: `${directions.join('; ')}.`,
      }));
    }
    const sections = shelf.sections === 'eras'
      ? eraSections(stories)
      : shelf.sections === 'decades'
        ? decadeSections(stories)
        : [{ ...shelf, stories }];
    const grouped = Boolean(shelf.sections);
    let cards = null;
    if (followed) {
      cards = renderFollowedPath(nodes.results, followed, stories, !narrowed
        ? pathJump(followed, followedStories, () => current() && state.path === followed.id)
        : null, linkText);
    } else if (key === 'catalog') {
      // The whole timeline, unnarrowed, fixes where each period starts and ends, so a search or
      // filter can only move a marker within its own period or drop it.
      const wholeStopIds = new Set(placements.flatMap((placement) => placement.options
        .filter((option) => timelineStopIds.has(option.list.id))
        .map((option) => option.list.id)));
      const whole = timelineDrawOrder(eraSections([
        ...modernTimelineEntries(mine).filter((story) => !story.lists.some((list) => wholeStopIds.has(list.id))),
        ...placements.map((placement) => ({ ...placement, lists: placement.options.map((option) => option.list) })),
      ]));
      const targets = timelineCheckpointTargets(whole, timelineDrawOrder(sections));
      presentation.renderTimelineSections(nodes.results, sections, {
        idPrefix: 'timeline',
        showEmptyYears: !narrowed,
        sectionHead: false,
        sectionLevel: 'h2',
        yearLevel: 'h3',
        cardLevel: 'h4',
        undatedCardLevel: 'h3',
        cardOptions: { surface: 'catalog', linkText },
        checkpoints: new Map(targets.map((target) => [target.before, target])),
        badgeFor: modernTimelineEventBadge,
        familyEras: [
          ...timelineSectionStops(whole, timelineSections, { narrowed }),
          ...timelineFamilyEraStops(whole, { narrowed }),
        ],
      });
      paintSectionJump(targets);
    } else {
      for (const section of sections) {
        if (grouped) nodes.results.append(presentation.shelfSectionHead(section, { blurb: false }));
        const grid = el('div', { class: 'catalog-grid' });
        for (const story of section.stories) {
          grid.append(presentation.catalogCard(story, {
            surface: key,
            level: grouped ? 'h3' : 'h2',
            linkText,
          }));
        }
        nodes.results.append(grid);
      }
    }
    const position = key === 'catalog'
      ? commitTimelineContext({
        drawn: cards ? new Map([...cards.values()].map(({ position: stop, key: story, title }) => [stop, { key: story, title }])) : null,
        dropped: catalog.dropped,
        follow: followed,
        generation,
        narrowed,
        root: nodes.results,
        stories: canonicalTimelineStories,
        visibleStories: [
          ...listed,
          ...placed.filter((placement) => placement.stopKey).map((placement) => ({ key: placement.stopKey })),
        ],
      })
      : null;
    if (cards && opener) restoreStopOpener(opener, followed, cards);
    if (land && current() && position?.position?.kind === 'current') await goToCurrentStop();
    if (!catalog.dropped) {
      const where = narrowingLabel(key, mine, state);
      const match = state.query ? ` matching “${state.query}”` : '';
      const total = followed?.stops.length;
      const lead = followed
        ? `${shelf.heading} follows ${followed.name}: ${stories.length === total ? `${total} stops` : `${stories.length} of ${total} stops`}${match}${where}${linkWhere}.`
        : `${shelf.heading} shows ${shownLists} ${shownLists === 1 ? 'Reading List' : 'Reading Lists'}${match}${where}${linkWhere}.`;
      announceResult(
        `${lead}${sortSentence}${position?.message ? ` ${position.message}` : ''}`,
        key,
      );
    }
  }

  function wire(key) {
    const state = stateByShelf.get(key);
    const nodes = elements.shelf(key);
    nodes.search.addEventListener('submit', (event) => event.preventDefault());
    clearByShelf.set(key, attachClearButton({ el, input: nodes.query }));
    nodes.query.addEventListener('input', () => {
      state.query = nodes.query.value.trim();
      void render(key);
    });
    const follow = key === 'catalog' ? elements.follow?.() : null;
    if (key === 'catalog') elements.next?.()?.go?.addEventListener('click', () => void goToCurrentStop());
    // Back to the whole timeline from a path an address followed. A search or filter chosen for the
    // path is let go with it, since it was not chosen for the timeline, and focus lands on the jump
    // that replaced the path so the button pressed is not lost with the panel it sat in.
    follow?.whole?.addEventListener('click', async () => {
      state.path = null;
      state.facet = 'all';
      state.query = '';
      nodes.query.value = '';
      syncClear(key);
      linkFilter?.reset(key, { silent: true });
      const drawn = render(key);
      onFollowChange();
      await drawn;
      if (!isCurrent(key) || state.path) return;
      // The jump sits in the Filters disclosure, which a cleared narrowing leaves as the reader had it.
      const panel = follow.panel;
      const select = panel && !panel.open ? null : follow.sections?.querySelector('select');
      const summary = !select && panel && !panel.hidden && follow.sections?.querySelector('select')
        ? panel.querySelector('summary') : null;
      const heading = follow.wrap.closest?.('section')?.querySelector('h1');
      if (!select && !summary) heading?.setAttribute('tabindex', '-1');
      (select ?? summary ?? heading)?.focus();
    });
    if (nodes.links) {
      linkFilter?.mount(key, nodes.links, { onChange: () => void render(key) });
    }
    if (key === 'spotlights') {
      spotlightPickers.kind = spotlightPicker(elements.spotlightKinds(), (value) => {
        state.spotlight = value;
        void render(key);
      });
      spotlightPickers.sort = spotlightPicker(elements.spotlightSorts(), (value) => {
        state.sort = value === 'popularity' ? 'popularity' : null;
        void render(key);
        onSortChange();
      });
    }
  }

  // Every narrowing on the timeline is let go at once, the stop the reader is on is drawn again, and
  // focus lands on it so the button they pressed is not lost with the note it sat beside.
  async function showFullTimeline() {
    const state = stateByShelf.get('catalog');
    const nodes = elements.shelf('catalog');
    state.facet = 'all';
    state.query = '';
    nodes.query.value = '';
    syncClear('catalog');
    linkFilter?.reset('catalog', { silent: true });
    await render('catalog');
    const target = nodes.results.querySelector('[aria-current="step"] .catalog-card-preview')
      ?? nodes.results.querySelector('[aria-current="step"]');
    target?.focus();
  }

  function setSort(value) {
    stateByShelf.get('spotlights').sort = value === 'popularity' ? 'popularity' : null;
  }

  function setFollowedPath(value, { orFirst = false, opener = null } = {}) {
    stateByShelf.get('catalog').path = typeof value === 'string' && value ? value : null;
    followFirst = orFirst === true;
    stopOpener = opener && typeof opener.pathId === 'string' && typeof opener.catalogId === 'string'
      && ['open', 'preview'].includes(opener.act)
      ? { pathId: opener.pathId, catalogId: opener.catalogId, act: opener.act }
      : null;
  }

  return {
    followedPath: () => stateByShelf.get('catalog').path,
    landOnCurrentStop: () => { landOnStop = true; },
    refreshProgress,
    render,
    setFollowedPath,
    sort: () => stateByShelf.get('spotlights').sort,
    setSort,
    wire,
  };
}
