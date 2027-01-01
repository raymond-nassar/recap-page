import {
  addIssuesToList,
  createList,
  heldCount,
  MAX_NAME,
  mergeIssueMetadata,
  normalizeIssue,
  releaseDateLabel,
  setActive,
} from '../lib/model.js';
import {
  digitalIdFromUrl, isReaderUrl,
  isSafeMarvelUrl,
  issueIdFromUrl,
  parseChecklist,
  readerIssueId,
  resolveUniqueExact, sourceDisplayTitle,
} from '../lib/markdown.js';
import { DEFAULT_LIST_NAME } from '../lib/library.js';
import { compareIssues } from '../lib/sort.js';
import { updatedLabel } from '../lib/catalog.js';
import { formatRoute } from '../lib/route.js';
import { uiIcon } from '../lib/uiIcon.js';
import { labelledName } from '../lib/accname.js';
import { appLinkFor } from '../lib/marvelComicsApp.js';
import { wireFieldValidation } from './shared/field-validation.js';
import { attachClearButton } from './shared/clear-field.js';
import { isIosApp } from '../lib/platform.js';
import { cblIssueQuery, cblReviewPositions, decodeCblSource, isCblSource, loadCblCatalog, matchCblCatalog, parseCbl, readCblFile } from '../lib/cblImport.js';
import { runCblLookup } from '../lib/cblLookup.js';

const NAME_SEARCH_LIMIT = 40;
const ISSUE_SEARCH_LIMIT = 50;
const RESULT_BATCH_SIZE = 50;

export function mergeSearchSelection(state, items, { listId = null, name = '' } = {}) {
  const unchanged = {
    state, listId, listName: null, added: 0, skipped: 0,
  };
  if (!Array.isArray(items) || !items.length) {
    return { ...unchanged, error: 'Select at least one comic first.' };
  }
  const normalized = items.map(normalizeIssue);
  if (normalized.some((item) => !item || item.issueId <= 0)) {
    return { ...unchanged, error: 'A selected comic has no valid issue ID. Search again before saving.' };
  }
  if (listId && !Object.hasOwn(state.lists, listId)) {
    return { ...unchanged, error: 'List removed. Choose another list.' };
  }
  const listName = String(name).trim();
  if (!listId && (!listName || listName.length > MAX_NAME)) {
    return { ...unchanged, error: `Name the new Reading List using 1 to ${MAX_NAME} characters.` };
  }

  let next = state;
  if (!listId) {
    next = createList(next, { name: listName });
    listId = next.listOrder[next.listOrder.length - 1];
  }
  const unique = new Map();
  for (const issue of normalized) {
    unique.set(issue.issueId, mergeIssueMetadata(unique.get(issue.issueId), issue));
  }
  const issues = [...unique.values()].sort(compareIssues);
  const merged = addIssuesToList(next, listId, issues);
  return {
    ...merged,
    state: setActive(merged.state, listId),
    listId,
    listName: merged.state.lists[listId].name,
    error: null,
  };
}

export async function persistSearchSelection(readerStore, items, destination = {}, onSaved = () => null) {
  let merged;
  const saved = await readerStore.updatePrepared((state) => {
    merged = mergeSearchSelection(state, items, destination);
    return merged.state;
  });
  if (merged.error || !saved.ok) {
    return {
      ok: false,
      state: readerStore.state,
      listId: destination.listId ?? null,
      added: 0,
      skipped: 0,
      error: merged.error || saved.error, uncertain: saved.uncertain,
    };
  }
  return {
    ...merged,
    ok: true,
    transition: merged.added > 0
      ? onSaved({ ok: true, added: merged.added, listId: merged.listId })
      : null,
  };
}

export class ComicSearchRunner {
  constructor({ load, onStatus = () => {} } = {}) {
    this.load = load;
    this.onStatus = onStatus;
    this.current = null;
  }

  get active() {
    return this.current !== null;
  }

  status(run, phase, error = null) {
    return {
      phase,
      item: run.item,
      items: [...run.issues.values()].sort(compareIssues),
      received: run.received,
      total: run.total,
      error,
      running: phase === 'running',
    };
  }

  cancel() {
    const run = this.current;
    if (!run) return null;
    const status = this.status(run, 'cancelled');
    run.terminal = status;
    this.current = null;
    run.controller.abort();
    this.onStatus(status);
    return status;
  }

  async start(item) {
    this.cancel();
    const run = {
      item,
      controller: new AbortController(),
      issues: new Map(),
      received: 0,
      total: null,
      pages: 0,
      terminal: null,
    };
    this.current = run;
    this.onStatus(this.status(run, 'running'));
    if (this.current !== run) return run.terminal;

    const { signal } = run.controller;
    const receive = (items, progress = {}) => {
      if (signal.aborted || this.current !== run) return;
      if (!Array.isArray(items)) throw new TypeError('The comics database returned an invalid result. Search again.');
      for (const input of items) {
        const issue = normalizeIssue(input);
        if (!issue || issue.issueId <= 0) {
          throw new TypeError('The comics database returned a comic without a valid issue ID. Search again.');
        }
        run.issues.set(issue.issueId, mergeIssueMetadata(run.issues.get(issue.issueId), issue));
      }
      run.received = progress.loaded != null && Number.isFinite(Number(progress.loaded))
        ? Number(progress.loaded)
        : run.received + items.length;
      if (progress.total != null && Number.isFinite(Number(progress.total))) run.total = Number(progress.total);
      run.pages += 1;
      this.onStatus(this.status(run, 'running'));
    };
    try {
      const items = await this.load(item, { signal, onPage: receive });
      if (this.current !== run) return run.terminal;
      if (!run.pages) receive(items, { total: items?.length });
      if (this.current !== run) return run.terminal;
      if (run.total != null && run.received < run.total) {
        throw new Error('The comics database stopped before every comic loaded. Search again to load the rest.');
      }
    } catch (error) {
      if (this.current !== run) return run.terminal;
      this.current = null;
      const phase = signal.aborted || error?.name === 'AbortError' ? 'cancelled' : 'failed';
      const status = this.status(run, phase, error);
      run.terminal = status;
      this.onStatus(status);
      return status;
    }

    if (this.current !== run) return run.terminal;
    this.current = null;
    const status = this.status(run, signal.aborted ? 'cancelled' : 'complete');
    run.terminal = status;
    this.onStatus(status);
    return status;
  }
}

export function stageChecklistEntry(entry) {
  const readerOnly = readerIssueId(entry?.digitalId) === Number(entry?.issueId);
  return {
    issueId: entry.issueId,
    title: entry.title,
    url: readerOnly ? null : entry.url,
    digitalId: entry.digitalId ?? null,
    source: readerOnly ? 'manual' : 'import',
    hydrated: readerOnly,
    collectedIn: entry.section ?? null,
  };
}

export function manualDetailUrl(url, digitalId) {
  return digitalId ? null : (url || null);
}

export function draftSourceRemovalQuestion(isIos) {
  return `This removes the saved source, unresolved positions, selected matches and any previous source snapshots from ${isIos ? 'this app' : 'this browser'}. Already saved comics and reading progress stay. Download the separate draft backup first if you need it.`;
}

// #1433: owner-approved wording, used word for word.
const CBL_INVALID = 'This reading list couldn\'t be opened. Check that it\'s a .cbl file with no more than 10,000 comics and no larger than 2 MB. Your saved lists and unfinished import are unchanged.';
const CBL_PICKER_UNAVAILABLE = 'The file picker couldn\'t open. You can paste your reading list instead.';
const CBL_BUSY = 'Finish any open file operation first.';
const CBL_WARNING = 'The details from this search could be wrong. Check them before choosing a comic.';
const CBL_CONSENT = 'The site sees your IP address and normal connection details, not your file, filename, comic numbers or progress.';
const CBL_LIMIT = 'The search stopped at its limit. You can still review the matches it found.';
const CBL_FAILED = "Search couldn't finish and found no matches. Try again later.";
const CBL_FAILED_FOUND = 'Search incomplete. Review the matches below.';
const CBL_UNFINISHED = "Comic search couldn't finish. Try again later.";
const CBL_EMPTY = 'No matches found. Your import is unchanged.';

export function looksLikeCbl(text) {
  return typeof text === 'string' && text.replace(/^\uFEFF/, '').trimStart().startsWith('<');
}

export function cblSourceSentence({ name, filename }, when = new Date()) {
  const date = when.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return filename
    ? `Imported “${name}” from “${filename}” on ${date}.`
    : `Imported “${name}” from a pasted reading list on ${date}.`;
}

export function cblSummary(added, waiting) {
  const saved = added ? `${added} ${added === 1 ? 'comic' : 'comics'} added.` : 'No comics added.';
  const left = waiting ? ` ${waiting} ${waiting === 1 ? 'entry needs' : 'entries need'} a match.` : '';
  return `${saved} Draft saved.${left} Your reading progress is unchanged.`;
}

export function cblRowText(entry, row, outcome) {
  return {
    title: `Position ${entry.index + 1}: ${entry.title}.`,
    meta: row?.lossy || row?.nonMarvel ? 'This comic could not be matched.'
      : outcome === 'choice' ? 'Choose a comic' : outcome === 'empty' ? 'No match found. It may be listed under another title.'
        : outcome === 'incomplete' ? "Search didn't finish" : 'Not checked',
  };
}

function isoDay(when) {
  return `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}`;
}

export function createAddView({
  $,
  announce,
  askConfirm,
  askSyncChoice = async () => null,
  el,
  isIos = isIosApp(),
  ensureList,
  friendly,
  getActiveListId,
  getState,
  hydrate,
  issueFocusAnchor,
  importDraft,
  lookupManual,
  notify,
  noticeEl,
  onNonEmptyListSave,
  onSeriesSearch,
  reportBundledLoadFailure,
  saveSelection,
  search,
  seriesUniverseLines,
  showView,
  updateState,
  warmNameIndex,
  withSaveEducation,
  comicThumb = null,
  onComicStatus = () => {},
  canReportComicStatus = () => true,
}) {
  let manualMatch = null;
  const selected = new Map();
  let destinationId = '';
  let draftName = DEFAULT_LIST_NAME;
  let nameEdited = false;
  let saving = false;
  let manualTitleValidation;
  let manualUrlValidation;
  let importValidation;
  let displayedSource = '';
  let pastedSource = null;
  let importMessage = '';
  let importBusy = false;
  let lastDraftRender = null;
  let cblIndex = null;
  let cblIndexLoading = null;
  let cblIncarnation = null;
  let cblLookup = null;
  let cblFound = new Map();
  let cblOutcomes = new Map();
  let cblReviewView = null;
  const cblDismissed = new Set();
  const searches = [
    {
      prefix: 'search', kind: 'issue', input: '#search-q', form: '#form-search', results: '#search-results',
      // After every result pane rather than the comics alone, so the bar's parent stays the card
      // whose width it takes, and the keyboard reaches it after whichever scope is showing.
      barAfter: '#search-panes',
      load: (item, options) => search.issues(item.name, { ...options, limit: ISSUE_SEARCH_LIMIT }),
    },
    {
      prefix: 'series', kind: 'series', input: '#series-q', form: '#form-series', results: '#series-results',
      runSearch: search.series,
      load: (item, options) => search.seriesIssues(item.id, options),
    },
    {
      prefix: 'creator', kind: 'creator', input: '#creator-q', form: '#form-creator', results: '#creator-results',
      runSearch: search.creators,
      load: (item, options) => search.creatorIssues(item.id, options),
    },
  ];

  const count = (number) => Number(number ?? 0).toLocaleString();
  const comics = (number) => `${count(number)} comic${number === 1 ? '' : 's'}`;
  const snapshot = (generatedAt) => {
    const when = updatedLabel({ updatedAt: generatedAt });
    return when ? `, taken ${when}` : '';
  };

  function clearSelectionReports() {
    for (const config of searches) {
      config.builder?.report.replaceChildren();
      config.builder?.validation.clear();
    }
  }

  function selectComics(items) {
    for (const item of items) {
      selected.set(item.issueId, mergeIssueMetadata(selected.get(item.issueId), item));
    }
  }

  function setSaveOpen(builder, open) {
    builder.toggle.setAttribute('aria-expanded', String(open));
    builder.panel.hidden = !open;
  }

  function refreshBuilders() {
    const state = getState();
    const destinations = state.listOrder
      .filter((id) => Object.hasOwn(state.lists, id))
      .map((id) => [id, state.lists[id].name]);
    const missing = Boolean(destinationId && !Object.hasOwn(state.lists, destinationId));
    const optionsKey = JSON.stringify([destinations, destinationId, missing]);
    for (const config of searches) {
      const builder = config.builder;
      if (!builder) continue;
      for (const link of builder.report.querySelectorAll('a[data-saved-list]')) {
        if (!Object.hasOwn(state.lists, link.dataset.savedList)) {
          const focused = link === document.activeElement;
          link.remove();
          if (focused) builder.report.focus({ preventScroll: true });
        }
      }
      builder.host.hidden = selected.size === 0 && builder.report.childElementCount === 0;
      builder.count.textContent = `${comics(selected.size)} selected`;
      builder.clear.disabled = selected.size === 0 || saving;
      builder.clear.hidden = selected.size === 0;
      builder.toggle.hidden = selected.size === 0;
      if (!selected.size) setSaveOpen(builder, false);
      builder.save.disabled = selected.size === 0 || saving || missing;
      builder.save.textContent = destinationId ? 'Add to Reading List' : 'Create Reading List';
      builder.nameRow.hidden = Boolean(destinationId);
      if (builder.name.value !== draftName) builder.name.value = draftName;
      builder.missing.hidden = !missing;
      if (builder.optionsKey !== optionsKey) {
        builder.destination.replaceChildren(
          el('option', { value: '', text: 'Create a new Reading List' }),
          ...destinations.map(([id, name]) => el('option', { value: id, text: name })),
          ...(missing ? [el('option', { value: destinationId, disabled: true, text: 'List no longer exists' })] : []),
        );
        builder.optionsKey = optionsKey;
      }
      builder.destination.value = destinationId;
    }
    for (const input of document.querySelectorAll('input[data-comic-id]')) {
      input.checked = selected.has(Number(input.dataset.comicId));
    }
    for (const badge of document.querySelectorAll('[data-held-issue]')) {
      badge.hidden = heldCount(state, [{ issueId: Number(badge.dataset.heldIssue) }]) === 0;
    }
  }

  async function saveSelected(config) {
    if (saving) return;
    const { builder } = config;
    const report = `#${config.prefix}-selection-report`;
    if (!selected.size) {
      notify(report, 'Select at least one comic first.', 'warn');
      return;
    }
    if (!destinationId && (!draftName.trim() || draftName.trim().length > MAX_NAME)) {
      setSaveOpen(builder, true);
      builder.validation.fail(`Name the new Reading List using 1 to ${MAX_NAME} characters.`);
      return;
    }
    const creating = !destinationId;
    const submitted = [...selected.values()];
    const destination = { listId: destinationId || null, name: draftName };
    saving = true;
    refreshBuilders();
    let result;
    try {
      result = await saveSelection(submitted, destination);
    } finally {
      saving = false;
      refreshBuilders();
    }
    if (!result.ok) {
      notify(report, result.uncertain ? result.error : `Not saved. Your selection is still here. ${result.error}`, 'error');
      return;
    }
    for (const item of submitted) {
      if (selected.get(item.issueId) === item) selected.delete(item.issueId);
    }
    if (destination.listId === (destinationId || null) && destination.name === draftName) {
      destinationId = result.listId;
      nameEdited = false;
    }
    const message = creating
      ? `Created “${result.listName}” with ${comics(result.added)}.`
      : `Added ${comics(result.added)} to “${result.listName}”${result.skipped ? `; ${comics(result.skipped)} already in that list` : ''}.`;
    notify(report, withSaveEducation(message, result.transition), result.added ? 'ok' : 'warn');
    builder.report.append(el('a', {
      class: 'btn btn-g',
      href: formatRoute({ view: 'read', listId: result.listId }),
      text: 'View Reading List',
      dataset: { savedList: result.listId },
    }));
    refreshBuilders();
    builder.report.focus({ preventScroll: true });
    if (result.added > 0) hydrate(result.listId);
  }

  function createBuilder(config) {
    const prefix = config.prefix;
    const destination = el('select', { id: `${prefix}-destination`, name: 'destination' });
    const name = el('input', {
      type: 'text', id: `${prefix}-list-name`, name: 'list-name',
      maxlength: MAX_NAME, autocomplete: 'off', value: draftName,
    });
    const nameRow = el('div', { class: 'stack comic-list-name' }, [
      el('label', { for: `${prefix}-list-name`, text: 'List name' }),
      name,
    ]);
    const selectionCount = el('p', { class: 'comic-selection-count' });
    const save = el('button', { type: 'submit', class: 'btn', disabled: true }, 'Create Reading List');
    const clearHelp = 'Clear this draft without changing saved Reading Lists.';
    const clear = el('button', {
      type: 'button', class: 'btn comic-clear has-tooltip', disabled: true,
      'data-tooltip': clearHelp, 'aria-describedby': `${prefix}-clear-help`,
    }, 'Clear selection');
    const toggle = el('button', {
      type: 'button', class: 'btn comic-save-toggle', hidden: true,
      'aria-expanded': 'false', 'aria-controls': `${prefix}-save-panel`,
    }, 'Save selected comics');
    const missing = el('p', {
      class: 'notice notice-warn', hidden: true,
      text: 'List removed. Choose another list.',
    });
    const report = el('div', { id: `${prefix}-selection-report`, class: 'results', tabindex: -1 });
    const validation = wireFieldValidation({
      field: name,
      reportId: report.id,
      reportError: (message) => notify(`#${prefix}-selection-report`, message, 'warn'),
      invalidMessage: `Name the new Reading List using 1 to ${MAX_NAME} characters.`,
    });
    const panel = el('div', { id: `${prefix}-save-panel`, class: 'stack comic-save', hidden: true }, [
      el('label', { for: `${prefix}-destination`, text: 'Save to' }),
      destination,
      missing,
      nameRow,
      el('div', { class: 'field-row' }, [save]),
    ]);
    const form = el('form', { class: 'stack', id: `${prefix}-selection-form` }, [
      el('div', { class: 'field-row comic-selection-tools' }, [selectionCount, clear, toggle]),
      panel,
      el('span', { class: 'visually-hidden', id: `${prefix}-clear-help`, text: clearHelp }),
    ]);
    const host = el('section', {
      class: 'comic-builder', hidden: true, 'aria-label': 'Comic selection',
    }, [
      form,
      report,
    ]);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      saveSelected(config);
    });
    toggle.addEventListener('click', () => {
      setSaveOpen(config.builder, toggle.getAttribute('aria-expanded') !== 'true');
    });
    destination.addEventListener('change', () => {
      destinationId = destination.value;
      clearSelectionReports();
      refreshBuilders();
    });
    name.addEventListener('input', () => {
      draftName = name.value;
      nameEdited = true;
      clearSelectionReports();
      refreshBuilders();
    });
    clear.addEventListener('click', () => {
      selected.clear();
      clearSelectionReports();
      refreshBuilders();
      // Clear sits in the bar, which can be far down a long result list from the field it hands
      // focus to, so the field is scrolled into view instead of being focused off screen.
      $(config.input).focus();
      announce('Selection cleared. Saved Reading Lists are unchanged.');
    });
    // After the results it acts on, so the keyboard reaches the bar after the comics it saves, in
    // the order they are seen: it is drawn at the bottom of the window.
    $(config.barAfter ?? config.results).after(host);
    config.builder = {
      host, destination, name, nameRow, count: selectionCount, save, clear, toggle, panel, missing, report, validation,
    };
  }

  const reportable = (config, status) => config.kind !== 'issue' || canReportComicStatus(status);
  // A search that could not connect and found nothing gets one next step, said and shown alike; the
  // raw error stays under Show details. Partial, canceled and empty searches keep their own words
  // (fourth review, D4, owner 2026-12-29). A TypeError is how fetch reports no connection.
  const couldNotConnect = (status, loaded) => !loaded && status.phase === 'failed' && status.error instanceof TypeError;
  const NO_CONNECTION = 'Check your connection and search again. Your saved lists still work.';
  // What was kept comes before the reason, and the spoken form keeps that much.
  function partialNotice(status, loaded) {
    if (status.phase === 'cancelled') {
      const partial = status.total != null ? `${comics(loaded)} of ${count(status.total)}` : comics(loaded);
      const text = `Stopped loading. ${partial} loaded. Nothing was added to your lists.`;
      return { text, spoken: text };
    }
    if (couldNotConnect(status, loaded)) return { text: NO_CONNECTION, spoken: NO_CONNECTION };
    const reason = friendly(status.error);
    if (!loaded) {
      const lead = `Couldn't load the comics. ${reason}`;
      return { text: `${lead} Try searching again.`, spoken: lead };
    }
    const showing = status.total != null ? `Showing ${count(loaded)} of ${count(status.total)}.` : `Showing ${comics(loaded)}.`;
    const lead = `Couldn't load all the comics. ${showing}`;
    return { text: `${lead} ${reason} Choose a result below or search again for the rest.`, spoken: lead };
  }
  // The plain reason replaces the raw error inline, so the raw error is kept one click away rather
  // than dropped. It is not announced.
  function errorDetails(err) {
    const lines = [
      err?.status != null ? `HTTP ${err.status}` : null,
      err?.name || err?.message ? [err?.name, err?.message].filter(Boolean).join(': ') : null,
    ].filter(Boolean);
    if (!lines.length) return null;
    return el('details', { class: 'field-disclosure' }, [
      el('summary', { text: 'Show details' }),
      ...lines.map((line) => el('p', { class: 'rail-hint', text: line })),
    ]);
  }
  function resultNotice(config, status, message, kind, action) {
    if (reportable(config, status)) notify(config.results, message, kind, config.results, action);
    else $(config.results).replaceChildren(noticeEl({ msg: message, kind, action }));
  }
  function renderResults(config, status) {
    const box = $(config.results);
    const items = status.items;
    if (!selected.size && !nameEdited && !destinationId) draftName = status.item.name.slice(0, MAX_NAME);
    box.replaceChildren();
    const heading = config.kind === 'creator'
      ? `Comics credited to ${status.item.name}`
      : config.kind === 'series' ? `Comics in ${status.item.name}` : `Comics matching “${status.item.name}”`;
    const resultHeading = el('h2', { class: 'comic-results-heading', text: heading, tabindex: -1 });
    box.append(resultHeading);
    if (config.kind === 'series') box.append(...seriesUniverseLines(status.item.id));
    if (status.phase !== 'complete') {
      const notice = partialNotice(status, items.length);
      box.append(el('p', { class: `notice notice-${status.phase === 'failed' ? 'error' : 'warn'}`, text: notice.text }));
      const details = status.phase === 'cancelled' ? null : errorDetails(status.error);
      if (details) box.append(details);
      if (reportable(config, status)) announce(notice.spoken);
    }
    if (!items.length) {
      if (status.phase === 'complete') {
        resultNotice(config, status, 'Nothing matched that search. You can add the comic by hand.', 'warn', {
          label: 'Add a comic by hand',
          onClick: () => showView('add-manual', { push: true }),
        });
      }
      refreshBuilders();
      if (config.focusResults) resultHeading.focus();
      else revealResults(config, status, box, box);
      config.focusResults = false;
      return;
    }

    const held = count(heldCount(getState(), items));
    const summary = config.kind === 'issue'
      ? `${comics(items.length)} shown, ${held} already in your library.`
      : `${comics(items.length)}, ${held} already in your library.`;
    box.append(el('p', { class: 'res-head', text: summary }));
    if (status.phase === 'complete' && reportable(config, status)) announce(summary);
    if (config.kind === 'issue' && items.length === ISSUE_SEARCH_LIMIT) {
      box.append(el('p', {
        class: 'rail-hint',
        text: `Comic search shows up to ${ISSUE_SEARCH_LIMIT} matches. Narrow your search if you need a different comic.`,
      }));
    }
    const filter = el('input', {
      type: 'search', id: `${config.prefix}-comic-filter`, name: 'comic-filter',
      placeholder: 'Series or comic title…', autocomplete: 'off',
    });
    box.append(el('div', { class: 'stack comic-filter' }, [
      el('label', { for: `${config.prefix}-comic-filter`, text: 'Filter these comics' }),
      filter,
    ]));
    attachClearButton({ el, input: filter });
    const selectAllHelp = 'Select every loaded comic matching this filter, including those not shown.';
    const selectAll = el('button', {
      type: 'button', class: 'btn btn-g has-tooltip',
      dataset: { act: 'select-all', tooltip: selectAllHelp },
      'aria-describedby': `${config.prefix}-select-all-help`,
    });
    box.append(
      el('div', { class: 'field-row comic-result-tools' }, [selectAll]),
      el('span', { class: 'visually-hidden', id: `${config.prefix}-select-all-help`, text: selectAllHelp }),
    );
    const rows = el('div', { class: 'comic-results' });
    const more = el('button', { type: 'button', class: 'btn btn-g', dataset: { act: 'more-comics' } });
    box.append(rows, more);
    let shown = RESULT_BATCH_SIZE;
    let matches = items;

    function renderRows() {
      const query = filter.value.trim().toLocaleLowerCase();
      matches = items.filter((item) => `${item.title} ${item.seriesName ?? ''}`.toLocaleLowerCase().includes(query));
      rows.replaceChildren();
      const visible = matches.slice(0, shown);
      for (const item of visible) {
        const checkbox = el('input', {
          type: 'checkbox', name: 'comics', 'aria-label': `Select ${item.title}`,
          dataset: { comicId: String(item.issueId) },
        });
        checkbox.checked = selected.has(item.issueId);
        checkbox.addEventListener('change', () => {
          if (checkbox.checked) selectComics([item]);
          else selected.delete(item.issueId);
          clearSelectionReports();
          refreshBuilders();
          announce(`${comics(selected.size)} selected.`);
        });
        const metadata = [
          item.seriesName && !item.title.includes(item.seriesName) ? item.seriesName : null,
          item.onSale ? `Released ${releaseDateLabel(item.onSale)}` : null,
        ].filter(Boolean).join(' · ');
        const metadataId = `${config.prefix}-comic-meta-${item.issueId}`;
        const title = issueFocusAnchor(item, {
          surface: 'search',
          control: config.prefix,
          className: 'result-title result-title-link',
          children: item.title,
        });
        if (metadata) {
          title.classList.add('has-tooltip');
          title.dataset.tooltip = metadata;
          title.setAttribute('aria-describedby', metadataId);
        }
        rows.append(el('div', { class: 'result comic-choice' }, [
          el('label', { class: 'comic-select' }, [checkbox]),
          ...(comicThumb && config.kind === 'issue' ? [comicThumb(item)] : []),
          el('div', { class: 'result-main' }, [
            title,
            ...(metadata ? [el('span', { id: metadataId, class: 'visually-hidden', text: metadata })] : []),
          ]),
          el('span', {
            class: 'pill-held', text: 'Already in your library',
            dataset: { heldIssue: String(item.issueId) },
          }),
        ]));
      }
      if (!matches.length) rows.append(el('p', { class: 'rail-hint', text: 'No comics match this filter.' }));
      selectAll.disabled = matches.length === 0;
      selectAll.textContent = `Select all ${comics(matches.length)}`;
      more.hidden = visible.length >= matches.length;
      more.textContent = `Show ${count(Math.min(RESULT_BATCH_SIZE, matches.length - visible.length))} more`;
      refreshBuilders();
    }
    filter.addEventListener('input', () => {
      shown = RESULT_BATCH_SIZE;
      renderRows();
      announce(`${comics(matches.length)} ${matches.length === 1 ? 'matches' : 'match'} this filter.`);
    });
    selectAll.addEventListener('click', () => {
      selectComics(matches);
      clearSelectionReports();
      refreshBuilders();
      announce(`${comics(selected.size)} selected.`);
    });
    more.addEventListener('click', () => {
      shown += RESULT_BATCH_SIZE;
      renderRows();
      if (more.hidden) filter.focus({ preventScroll: true });
    });
    renderRows();
    if (config.focusResults) resultHeading.focus();
    else revealResults(config, status, resultHeading, box.querySelector('.comic-choice') ?? resultHeading);
    config.focusResults = false;
  }

  // Reading Lists sit above the comics on Search and stay put through an issue search, so six of
  // them pushed the first comic below a 900px window. Scrolling, rather than focusing, brings the
  // comics the reader asked for into view while focus stays in the field they typed in.
  function revealResults(config, status, heading, target) {
    if (!config.revealResults || status.phase === 'cancelled' || !reportable(config, status)) return;
    config.revealResults = false;
    if ($(config.input).value.trim() !== status.item.name) return;
    if (document.activeElement !== document.body && !$(config.form).contains(document.activeElement)) return;
    const first = target.getBoundingClientRect();
    if (heading.getBoundingClientRect().top < 0 || first.bottom > window.innerHeight) {
      heading.scrollIntoView({ block: 'start' });
    }
  }

  for (const config of searches) {
    config.epoch = 0;
    config.runner = new ComicSearchRunner({
      load: config.load,
      onStatus: (status) => {
        if (config.silentCancel) return;
        if (!status.running && config.routeFocus && document.activeElement !== config.routeFocus) {
          config.focusResults = false;
        }
        if (config.kind === 'issue') onComicStatus(status);
        const box = $(config.results);
        const focusedCancel = box.querySelector('.notice-act button') === document.activeElement;
        if (status.running) {
          const loaded = status.total == null
            ? comics(status.received)
            : `${comics(status.received)} of ${count(status.total)}`;
          resultNotice(
            config, status,
            status.received ? `Loading ${status.item.name}: ${loaded} loaded…` : `Loading comics for ${status.item.name}…`,
            'busy',
            { label: `Cancel ${config.kind} search`, onClick: () => config.runner.cancel() },
          );
          if (focusedCancel) box.querySelector('.notice-act button')?.focus({ preventScroll: true });
        } else {
          renderResults(config, status);
          config.routeFocus = null;
          if (focusedCancel) $(config.input).focus({ preventScroll: true });
        }
      },
    });
  }

  function beginSearch(config) {
    clearSelectionReports();
    config.focusResults = false;
    config.routeFocus = null;
    config.epoch += 1;
    config.runner.cancel();
    refreshBuilders();
    return config.epoch;
  }

  // One comic request per query (#1204). Search calls this on Enter and on first opening the
  // Comics scope; a query already running or answered is not asked again, and one that failed or
  // was stopped can be.
  function lookupComics(query, { reveal = false } = {}) {
    const config = searches[0];
    const name = String(query ?? '').trim();
    if (!name) return false;
    const last = config.lastLookup;
    if (last && last.name === name && (last.phase === 'running' || last.phase === 'complete')) return false;
    beginSearch(config);
    config.revealResults = reveal;
    const item = { name };
    config.lastLookup = { name, item, phase: 'running' };
    void config.runner.start(item).then((status) => {
      if (config.lastLookup?.item === item && status) config.lastLookup.phase = status.phase;
    });
    return true;
  }

  // A series or creator chosen on Search opens today's series or creator screen with that name's
  // comics, so Search gains no second copy of those screens.
  function openNamed(kind, item) {
    const config = searches.find((candidate) => candidate.kind === kind);
    if (!config) return;
    if (kind === 'series') onSeriesSearch();
    showView(kind === 'series' ? 'add-series' : 'add-creator', { push: true });
    $(config.input).value = item.name;
    if (kind === 'series') seriesFieldWritten = item.name;
    beginSearch(config);
    config.focusResults = true;
    void config.runner.start(item);
  }

  // The last value the app itself put in the series field, or one the reader sent. Back and
  // Forward reopen a series address, and a field holding anything else is an unsent draft that
  // the series name must not replace. A link the reader just followed is fresh and does replace it.
  let seriesFieldWritten = '';

  async function openSeriesById(id, { isCurrent, focus = true, fresh = false }) {
    const config = searches.find((candidate) => candidate.kind === 'series');
    const epoch = beginSearch(config);
    const current = () => config.epoch === epoch && isCurrent();
    const heldFocus = document.activeElement;
    const initialQuery = $(config.input).value;
    notify(config.results, 'Loading series details...', 'busy');
    let index;
    try {
      index = await search.nameIndex('series');
    } catch (error) {
      if (!current()) return;
      const retry = () => openSeriesById(id, { isCurrent, focus, fresh });
      const failure = `Series details could not be loaded (${error?.message ?? String(error)}). Try again.`;
      await reportBundledLoadFailure({
        report: config.results,
        failure,
        key: 'series-index-load',
        subject: 'series search',
        retry,
        retryWhenReady: true,
        isCurrent: current,
      });
      return;
    }
    if (!current()) return;
    const item = index.entries.find((entry) => entry.id === id);
    if (!item) {
      notify(config.results, 'This series is not in the local index. Search for another series.', 'warn');
      return;
    }
    if ($(config.input).value === initialQuery && (fresh || initialQuery === seriesFieldWritten)) {
      $(config.input).value = item.name;
      seriesFieldWritten = item.name;
    }
    config.focusResults = focus && document.activeElement === heldFocus;
    config.routeFocus = heldFocus;
    await config.runner.start(item);
  }

  function cancelRoutedSeries() {
    const config = searches.find((candidate) => candidate.kind === 'series');
    config.epoch += 1;
    config.silentCancel = true;
    config.runner.cancel();
    config.silentCancel = false;
  }

  function wireNameSearch(config) {
    const {
      form, input, results, kind, runSearch,
    } = config;
    const many = kind === 'series' ? 'series' : 'creators';
    $(form).addEventListener('submit', async (event) => {
      event.preventDefault();
      const query = $(input).value.trim();
      if (!query) return;
      if (kind === 'series') {
        onSeriesSearch();
        seriesFieldWritten = $(input).value;
      }
      const epoch = beginSearch(config);
      notify(results, 'Searching…', 'busy');
      try {
        const {
          items, matched, total, generatedAt,
        } = await runSearch(query, { limit: NAME_SEARCH_LIMIT });
        if (config.epoch !== epoch) return;
        if (matched === 1 && items.length === 1) {
          void config.runner.start(items[0]);
          return;
        }
        const box = $(results);
        box.replaceChildren();
        if (!items.length) {
          notify(results, `No matches for “${query}” in ${count(total)} ${many}. Try another name.`, 'warn');
          return;
        }
        const summary = matched > items.length
          ? `Showing the ${items.length} closest matches of ${count(matched)}. Narrow your search to see the rest.`
          : `${count(matched)} ${matched === 1 ? 'match' : 'matches'}.`;
        const indexHelp = `Filtered on this device from an index of ${count(total)} ${many}${snapshot(generatedAt)}.`;
        box.append(
          el('div', { class: 'field-row' }, [
            el('p', { class: 'rail-hint', text: summary }),
            el('button', {
              type: 'button', class: 'btn btn-g btn-icon has-tooltip',
              'aria-label': 'About these results',
              'data-tooltip': indexHelp, 'aria-describedby': `${config.prefix}-index-help`,
            }, [uiIcon('info')]),
          ]),
          el('span', { id: `${config.prefix}-index-help`, class: 'visually-hidden', text: indexHelp }),
        );
        announce(summary);
        for (const item of items) {
          box.append(el('div', { class: 'result' }, [
            el('div', { class: 'result-main' }, [
              el('div', { class: 'result-title', text: item.name }),
              el('div', { class: 'result-meta', text: item.issueCount == null ? 'An unknown number of comics' : comics(item.issueCount) }),
            ]),
            el('button', {
              type: 'button',
              class: 'btn btn-g',
              'aria-label': `Browse comics ${kind === 'creator' ? 'by' : 'in'} ${item.name}`,
              onclick: () => {
                config.focusResults = true;
                void config.runner.start(item);
              },
            }, 'Browse comics'),
          ]));
        }
      } catch (error) {
        if (config.epoch !== epoch) return;
        await reportBundledLoadFailure({
          report: results,
          failure: friendly(error),
          key: `${kind}-index-load`,
          subject: `${kind === 'series' ? 'series' : 'creator'} search`,
          retry: () => $(form).requestSubmit(),
          isCurrent: () => config.epoch === epoch && $(form).closest('.view')?.hidden === false,
        });
      }
    });
  }

  function addDestination() {
    const target = getState().lists[getActiveListId()];
    return target
      ? `Adding to: ${target.name}`
      : 'Adding to: new list';
  }

  function unresolvedRow(entry, cbl = null, outcome) {
    const cblText = cbl ? cblRowText(entry, cbl, outcome) : null;
    const title = cbl ? entry.title : sourceDisplayTitle(entry.title);
    const row = el('div', { class: 'result' });
    const meta = el('div', { class: 'result-meta', text: cblText?.meta ?? `Source line ${entry.line}, position ${entry.index + 1}: ${entry.reason ?? 'no issue link, search to resolve'}` });
    const main = el('div', { class: 'result-main' }, [
      el('div', { class: 'result-title', text: cblText?.title ?? title }),
      meta,
    ]);
    const button = el('button', {
      type: 'button', class: 'btn btn-g', 'aria-label': labelledName('Find match', title),
    }, 'Find match');
    button.addEventListener('click', async () => {
      const expected = importDraft.capture();
      button.disabled = true;
      try {
        const query = cbl ? cblIssueQuery(cbl) : title;
        const reply = query && cbl ? await search.cblIssues(query, { limit: 25 }) : null;
        const candidates = !query ? [] : cbl ? reply.items : await search.issues(query, { limit: 25 });
        if (!row.isConnected || (cbl && row.closest('[hidden]'))) return;
        if (!importDraft.isCurrent(expected)) {
          showImportResult({ ok: false, error: 'The draft changed while searching. Review the current source; that result was not applied.' });
          return;
        }
        if (cbl) {
          if (reply) {
            const next = candidates.length ? 'choice' : reply.partial ? 'incomplete' : 'empty';
            cblOutcomes.set(entry.index, next);
            cblFound.set(entry.index, candidates.slice(0, 8));
            lastDraftRender = null;
            renderImportDraft();
            const group = $('#import-report').querySelector(`[data-cbl-position="${entry.index + 1}"]`);
            (group.querySelector('[data-cbl-choices] .notice-warn') ?? group.querySelector('button')).focus();
            announce(cblRowText(entry, cbl, next).meta);
          } else announce(cblText.meta);
          return;
        }
        const resolved = resolveUniqueExact(title, candidates);
        if (resolved.status === 'resolved') {
          showImportResult(await importDraft.resolve(entry.index, resolved.match, expected));
          return;
        }
        const choices = el('div', { class: 'results' });
        const matches = resolved.matches.slice(0, 8);
        if (!matches.length) {
          row.append(el('p', {
            class: 'notice notice-warn',
            text: `No match for “${title}”. Entry saved. Try Find match later.`,
          }));
          announce(`No candidates found for ${title}.`);
          return;
        }
        choices.append(el('p', { class: 'rail-hint', text: `Pick the right comic for “${title}”:` }));
        for (const candidate of matches) choices.append(candidateRow(entry, title, candidate, expected));
        row.replaceChildren(choices);
      } catch (error) {
        if (cbl) {
          if (!row.isConnected || !importDraft.isCurrent(expected)) return;
          cblOutcomes.set(entry.index, 'incomplete');
          meta.textContent = cblRowText(entry, cbl, 'incomplete').meta;
        }
        button.disabled = false;
        // #1710: a blocked service error looks the same as being offline, so it must not blame the connection.
        const why = cbl && error?.name !== 'AbortError' ? CBL_UNFINISHED : friendly(error);
        row.append(el('p', { class: 'notice notice-error', text: why }));
        announce(why);
      } finally {
        button.disabled = false;
      }
    });
    row.append(main, button);
    return row;
  }

  function candidateRow(entry, title, candidate, expected) {
    return el('div', { class: 'result' }, [
      el('div', { class: 'result-main' }, [
        el('div', { class: 'result-title', text: candidate.title }),
        el('div', {
          class: 'result-meta',
          text: `${candidate.seriesName ?? ''}${candidate.onSale ? ` · ${releaseDateLabel(candidate.onSale)}` : ''}`,
        }),
      ]),
      el('button', {
        type: 'button',
        class: 'btn btn-g',
        'aria-label': labelledName('This one', `${candidate.title} for ${title}`),
        onclick: async (event) => {
          event.currentTarget.disabled = true;
          showImportResult(await importDraft.resolve(entry.index, candidate, expected));
        },
      }, 'This one'),
    ]);
  }

  // #1433: local suggestions and batch results ask for a choice; Cancel only hides them.
  function cblChoiceGroup(entry, title, candidates, { warn, onCancel }) {
    const expected = importDraft.capture();
    const group = el('div', { class: 'results', 'data-cbl-choices': String(entry.index) });
    group.append(el('p', { class: 'rail-hint', text: 'Pick the right comic' }));
    if (warn) group.append(el('p', { class: 'notice notice-warn', tabindex: '-1', text: CBL_WARNING }));
    for (const candidate of candidates) group.append(candidateRow(entry, title, candidate, expected));
    group.append(el('button', {
      type: 'button', class: 'btn btn-g', 'aria-label': labelledName('Cancel', title),
      onclick: () => {
        onCancel();
        const next = group.nextElementSibling ?? group.previousElementSibling;
        group.remove();
        next?.querySelector?.('button')?.focus();
      },
    }, 'Cancel'));
    return group;
  }

  function showImportResult(result) {
    const applied = importDraft.draft?.occurrences.filter((entry) => entry.applied) ?? [];
    const resolved = new Set(applied.map((entry) => entry.choice?.issueId ?? entry.issueId)).size;
    const added = result.added ?? 0;
    const cblDraft = isCblSource(importDraft.draft?.rawText);
    const waiting = importDraft.draft?.occurrences.filter((entry) => entry.issueId == null && !entry.choice).length ?? 0;
    const saved = added ? `${comics(added)} added in order.` : 'No comics added.';
    const existing = resolved > added ? ` ${resolved - added} already in the list.` : '';
    const unmatched = waiting ? ` ${waiting} ${waiting === 1 ? 'entry needs' : 'entries need'} a match. Choose Find match.` : '';
    const repeats = applied.length > resolved ? ' Repeated entries stay in the draft.' : '';
    importMessage = !result.ok ? result.error : cblDraft ? cblSummary(added, waiting)
      : `${saved}${existing} Draft saved.${unmatched}${repeats}`;
    if (result.ok && result.readerSaved && result.added > 0) {
      const transition = onNonEmptyListSave(result);
      importMessage = withSaveEducation(importMessage, transition);
      if (!cblDraft) hydrate(result.listId);
    }
    renderImportDraft();
    announce(importMessage);
    $('#import-report').focus();
  }

  function renderImportTarget() {
    const field = $('#import-text');
    const resuming = field.readOnly && field.value === displayedSource;
    $('#import-target').hidden = resuming || looksLikeCbl(field.value);
    $('#import-submit').hidden = resuming;
    if (resuming) return;
    const { lists } = getState();
    const id = getActiveListId();
    const target = Object.hasOwn(lists, id ?? '') ? lists[id] : null;
    $('#import-existing').hidden = !target;
    $('#import-existing-name').textContent = target?.name ?? '';
    if (!target) $('#import-new-list').checked = true;
  }

  function renderImportDraft() {
    if (!importDraft) return;
    const field = $('#import-text');
    const draft = importDraft.draft;
    const list = draft && isCblSource(draft.rawText) ? getState().lists[draft.destination.id] : null;
    const renderKey = [importDraft.capture(), importMessage, importDraft.error, field.value, list];
    if (lastDraftRender && renderKey.every((value, index) => value === lastDraftRender[index])) return;
    const dirty = Boolean(field.value && field.value !== displayedSource);
    const cbl = isCblSource(draft?.rawText) ? decodeCblSource(draft.rawText) : null;
    const display = cbl ? draft.occurrences.map((entry) => entry.title).join('\n') : draft?.rawText;
    if (draft && (!dirty || field.value === display.replace(/\r\n?/g, '\n'))) {
      field.value = display;
      displayedSource = field.value;
      field.readOnly = true;
    } else if (!draft) {
      if (field.readOnly && field.value === displayedSource) {
        field.value = '';
        displayedSource = '';
      }
      field.readOnly = false;
    }
    renderImportTarget();
    const box = $('#import-report');
    const stopFocused = Boolean(cblLookup) && cblLookup.stop === globalThis.document?.activeElement;
    const reviewFocused = globalThis.document?.activeElement?.name === 'cbl-review';
    box.replaceChildren();
    const message = importMessage || importDraft.error;
    lastDraftRender = [importDraft.capture(), importMessage, importDraft.error, field.value, list];
    if (message) box.append(el('p', { class: 'notice notice-warn', text: message }));
    if (!draft) return;
    box.append(el('p', {
      class: 'rail-hint',
      text: `Draft: ${draft.occurrences.length} ${draft.occurrences.length === 1 ? 'entry' : 'entries'} for ${draft.destination.name}. It stays until you discard it. Download it in Backup & settings.`,
    }));
    if (dirty && field.value !== display.replace(/\r\n?/g, '\n')) box.append(el('p', {
      class: 'notice notice-warn',
      text: isIosApp()
        ? 'This app also has unsaved text. It has not been replaced by the saved draft. Copy it before leaving.'
        : 'This tab also has unsaved text. It has not been replaced by the saved draft. Copy it before leaving.',
    }));
    box.append(el('button', {
      type: 'button', class: 'btn btn-g', text: 'Resume saved import',
      onclick: async () => showImportResult(await importDraft.resume()),
    }));
    box.append(el('button', {
      type: 'button', class: 'btn btn-g', text: 'Discard saved import draft',
      onclick: async (event) => {
        const button = event.currentTarget;
        const expected = importDraft.capture();
        button.disabled = true;
        const yes = await askConfirm({
          title: 'Discard this draft and its earlier copies?',
          body: draftSourceRemovalQuestion(isIos),
          confirmLabel: 'Discard draft',
          danger: true,
        });
        button.disabled = false;
        if (!yes) {
          if (button.isConnected) button.focus();
          return;
        }
        const result = await importDraft.discard(expected);
        if (result.ok && field.value === displayedSource) { field.value = ''; displayedSource = ''; }
        showImportResult(result.ok ? { ok: false, error: 'Import draft discarded. Saved comics are unchanged.' } : result);
      },
    }));
    if (cbl && cblIncarnation !== draft.incarnation) {
      cblIncarnation = draft.incarnation;
      cblFound = new Map();
      cblOutcomes = new Map();
      cblReviewView = null;
      cblDismissed.clear();
    }
    if (cbl && cblIndex?.incarnation !== draft.incarnation) loadCblIndex(draft, cbl.rows);
    const open = cbl && !draft.pending && !draft.paused;
    if (open && draft.occurrences.some((entry) => entry.issueId == null && !entry.choice)) {
      box.append(el('button', {
        type: 'button', class: 'btn btn-g', text: 'Search for more comics', 'data-cbl-search': '',
        disabled: Boolean(cblLookup), onclick: (event) => runBatchSearch(event.currentTarget),
      }));
    }
    // A late catalog load rerenders mid-search; the running search keeps its progress and Cancel.
    if (cblLookup?.shown) {
      box.append(cblLookup.progress);
      if (stopFocused) cblLookup.stop.focus();
    }
    const review = cbl && cblReviewPositions(draft, list);
    const settled = [];
    if (review) {
      if (!review.attention) cblReviewView = 'all';
      const active = cblReviewView ?? 'attention';
      box.append(el('p', { class: 'rail-hint', 'data-cbl-summary': '',
        text: `In list: ${review.saved} · Repeats: ${review.repeated} · To review: ${review.attention}` }));
      box.append(el('fieldset', { class: 'filters' }, [
        el('legend', { class: 'filter-legend', text: 'Review import' }),
        ...[['attention', 'Needs attention'], ['all', 'All positions']].map(([value, label]) => el('label', { class: 'fp' }, [
          el('input', { type: 'radio', name: 'cbl-review', value, checked: value === active,
            disabled: value === 'attention' && !review.attention, onchange: () => {
              cblReviewView = value;
              for (const row of settled) row.hidden = value !== 'all';
            } }),
          el('span', { text: label }),
        ])),
      ]));
      if (reviewFocused) box.querySelector('input[name="cbl-review"]:checked').focus();
    }
    for (const entry of draft.occurrences) {
      const position = entry.index + 1;
      const first = review?.firstPositions[entry.index];
      const group = cbl ? el('div', { 'data-cbl-position': String(position) }) : box;
      if (cbl) {
        box.append(group);
        if (first != null) {
          group.hidden = cblReviewView !== 'all';
          settled.push(group);
          group.append(el('p', { class: 'rail-hint', text: `Position ${position}: ${entry.title}. ${first === position ? 'In list' : `Repeat of position ${first}`}` }));
          continue;
        }
      }
      if (entry.issueId == null && !entry.choice && !draft.pending && !draft.paused) {
        const row = cbl?.rows[entry.index];
        const found = cbl && cblFound.get(entry.index);
        const local = cbl && cblIndex?.index && !cblDismissed.has(entry.index)
          ? matchCblCatalog(row, cblIndex.index, false).suggestions : [];
        group.append(unresolvedRow(entry, row, found?.length || local.length ? 'choice' : cblOutcomes.get(entry.index)));
        if (found?.length) {
          group.append(cblChoiceGroup(entry, entry.title, found, { warn: true, onCancel: () => cblFound.delete(entry.index) }));
        } else if (local.length) {
          group.append(cblChoiceGroup(entry, entry.title, local, { warn: false, onCancel: () => cblDismissed.add(entry.index) }));
        }
      }
      else group.append(el('p', {
        class: 'rail-hint',
        text: cbl ? `Position ${position}: ${entry.title}. Retained; Resume reviews pending work.`
          : `Position ${position} (line ${entry.line}): ${sourceDisplayTitle(entry.title)}. ${entry.applied ? 'In list' : 'Retained; Resume reviews pending work.'}`,
      }));
    }
  }

  // The bundled catalog is the app's own files; no outside service is asked while reopening.
  function loadCblIndex(draft, rows) {
    const incarnation = draft.incarnation;
    if (cblIndexLoading === incarnation) return;
    cblIndexLoading = incarnation;
    (async () => {
      let index;
      try {
        index = await loadCblCatalog(rows, await search.catalogLists());
      } catch {
        index = new Map();
      }
      if (cblIndexLoading !== incarnation) return;
      cblIndexLoading = null;
      if (importDraft.draft?.incarnation !== incarnation) return;
      cblIndex = { incarnation, index };
      if (index.size) {
        lastDraftRender = null;
        renderImportDraft();
      }
    })();
  }

  async function runBatchSearch(button) {
    if (cblLookup) return;
    const draft = importDraft.draft;
    const expected = importDraft.capture();
    const controller = new AbortController();
    button.disabled = true;
    const status = el('p', { class: 'rail-hint' });
    const stop = el('button', {
      type: 'button', class: 'btn btn-g', text: 'Cancel search', onclick: () => controller.abort(),
    });
    const progress = el('div', { 'data-cbl-progress': '' }, [status, stop]);
    const lookup = { controller, progress, stop, shown: false };
    cblLookup = lookup;
    let result;
    try {
      result = await runCblLookup(draft, {
        service: search.cblService,
        confirm: ({ baseUrl, queries }) => askConfirm({
          title: `Send these series and years to ${new URL(baseUrl).host}?`,
          body: `${CBL_CONSENT} ${queries.map(({ series, year }) => `${series} (${year})`).join('; ')}`,
          confirmLabel: 'Search',
        }).then((yes) => {
          if (yes) {
            lookup.shown = true;
            // The button may have been rebuilt while the consent question was open.
            const current = button.isConnected ? button : $('#import-report').querySelector?.('[data-cbl-search]');
            if (current) current.after(progress);
            else $('#import-report').append(progress);
            stop.focus();
          }
          return yes;
        }),
        isCurrent: () => importDraft.isCurrent(expected),
        signal: controller.signal,
        onProgress: ({ completed, total }) => {
          status.textContent = `Searched ${completed} of ${total} series.`;
          announce(status.textContent);
        },
      });
    } catch {
      result = { phase: 'failed', candidates: new Map(), outcomes: new Map() };
    } finally {
      cblLookup = null;
      progress.remove();
      button.disabled = false;
      lastDraftRender = null;
    }
    if (result.phase === 'stale') {
      showImportResult({ ok: false, error: 'The draft changed while searching. Review the current source; that result was not applied.' });
      return;
    }
    if (result.outcomes.size) {
      cblOutcomes = result.outcomes;
      cblFound = result.candidates;
    }
    const message = ['cancelled', 'empty'].includes(result.phase) ? null
      : result.phase === 'partial' ? CBL_LIMIT
        : ['failed', 'busy', 'unavailable'].includes(result.phase) ? (result.candidates.size ? CBL_FAILED_FOUND : CBL_FAILED)
          : !result.candidates.size ? CBL_EMPTY : null;
    lastDraftRender = null;
    if (message) {
      showImportResult({ ok: false, error: message });
      return;
    }
    renderImportDraft();
    $('#import-report').querySelector?.('[data-cbl-search]')?.focus();
  }

  async function importCbl(read) {
    if (importDraft.draft) {
      showImportResult({ ok: false, error: 'Resume your saved draft, or download and discard it before starting another.' });
      return;
    }
    const answer = await askSyncChoice({
      title: 'Only Marvel comics in this list?',
      body: 'Yes adds exact matches from Recap Page. If not or unsure, choose each match yourself.',
      loadLabel: 'Yes, only Marvel comics',
      keepLabel: 'No, or I\'m not sure',
      focusKeep: true,
    });
    if (answer === 'busy') {
      showImportResult({ ok: false, error: CBL_BUSY });
      return;
    }
    if (answer !== 'load' && answer !== 'keep') return;
    const marvelOnly = answer === 'load';
    let index;
    try {
      index = await loadCblCatalog(read.rows, await search.catalogLists());
    } catch {
      index = new Map();
    }
    const now = new Date();
    const source = {
      filename: read.filename, name: read.name, date: isoDay(now),
      description: cblSourceSentence(read, now),
    };
    const result = await importDraft.startCbl({ source, rows: read.rows, index, marvelOnly });
    if (importDraft.draft?.incarnation) cblIndex = { incarnation: importDraft.draft.incarnation, index };
    lastDraftRender = null;
    showImportResult(result);
  }

  async function importCblFile(file) {
    if (!file || importBusy) return;
    importMessage = '';
    importBusy = true;
    try {
      let read;
      try {
        read = await readCblFile(file);
      } catch {
        showImportResult({ ok: false, error: CBL_INVALID });
        return;
      }
      await importCbl(read);
    } finally {
      importBusy = false;
    }
  }

  function pickCblFile() {
    const input = $('#import-cbl-file');
    if (importBusy) {
      showImportResult({ ok: false, error: CBL_BUSY });
      return;
    }
    try {
      if (typeof input.showPicker === 'function') input.showPicker();
      else input.click();
    } catch (error) {
      showImportResult({ ok: false, error: error?.name === 'InvalidStateError' ? CBL_BUSY : CBL_PICKER_UNAVAILABLE });
    }
  }

  async function doImport() {
    if (importBusy) return;
    const field = $('#import-text');
    const text = pastedSource !== null && field.value === pastedSource.replace(/\r\n?/g, '\n')
      ? pastedSource : field.value;
    if (!text.trim()) {
      importValidation.fail('Paste a Reading List first.');
      return;
    }
    const resuming = (field.readOnly && field.value === displayedSource) || importDraft.draft?.rawText === text;
    if (!resuming && looksLikeCbl(text)) {
      importMessage = '';
      importBusy = true;
      try {
        let rows;
        try {
          rows = parseCbl(text);
        } catch {
          showImportResult({ ok: false, error: CBL_INVALID });
          return;
        }
        await importCbl({ filename: null, name: `Imported ${new Date().toLocaleDateString('en-US')}`, rows });
      } finally {
        importBusy = false;
      }
      return;
    }
    const { headings } = parseChecklist(text);
    const intoNew = $('#import-new-list').checked;
    importMessage = '';
    importBusy = true;
    try {
      showImportResult(resuming
        ? await importDraft.resume() : await importDraft.start(text, {
          listId: intoNew ? null : getActiveListId(),
          name: (intoNew ? headings[0] || `Imported ${new Date().toLocaleDateString()}` : DEFAULT_LIST_NAME).slice(0, MAX_NAME),
        }));
    } finally {
      importBusy = false;
    }
  }

  function clearManualMatch() {
    manualMatch = null;
    $('#manual-candidates').replaceChildren();
  }

  function factsSummary(facts) {
    const credits = facts.creators?.length ?? 0;
    return [
      facts.onSale ? `released ${releaseDateLabel(facts.onSale)}` : null,
      facts.pageCount ? `${facts.pageCount} pages` : null,
      credits ? `${credits} credit${credits === 1 ? '' : 's'}` : null,
    ].filter(Boolean).join(', ');
  }

  function acceptManualMatch(candidate) {
    const facts = {
      onSale: candidate.onSale,
      pageCount: candidate.pageCount,
      seriesName: candidate.seriesName,
      number: candidate.number,
      creators: candidate.creators.length ? candidate.creators : null,
    };
    manualMatch = { title: candidate.title, marvelIssueId: candidate.marvelIssueId, facts };
    $('#manual-title').value = candidate.title;
    const summary = factsSummary(facts);
    notify(
      '#manual-candidates',
      summary
        ? `Selected “${candidate.title}” from the wiki: ${summary}. It is not saved. Press Add comic to keep it.`
        : `Selected “${candidate.title}” from the wiki. Only the title was filled. It is not saved. Press Add comic to keep it.`,
      summary ? 'ok' : 'warn',
      '#manual-candidates',
      { label: 'Discard', onClick: () => { clearManualMatch(); announce('Details from the wiki discarded.'); } },
    );
    manualTitleValidation.clear();
    $('#manual-title').focus();
  }

  async function doManualLookup() {
    const phrase = $('#manual-title').value.trim();
    if (!phrase) {
      manualTitleValidation.fail('Type a title first, then look it up.');
      return;
    }
    const button = $('#btn-manual-lookup');
    button.disabled = true;
    clearManualMatch();
    try {
      const found = await lookupManual(phrase);
      if (!found.length) {
        notify(
          '#manual-candidates',
          'No match. Try “X-Men Vol 7 26” or add the comic without details.',
          'warn',
        );
        return;
      }
      const choices = el('div', { class: 'results' }, [
        el('p', { class: 'rail-hint', text: 'Pick a match, then choose Add comic to save it.' }),
      ]);
      for (const candidate of found) {
        choices.append(el('div', { class: 'result' }, [
          el('div', { class: 'result-main' }, [
            el('div', { class: 'result-title', text: candidate.title }),
            el('div', {
              class: 'result-meta',
              text: factsSummary(candidate) || 'No release date, page count or credits on that page',
            }),
          ]),
          el('button', {
            type: 'button',
            class: 'btn btn-g',
            'aria-label': labelledName('Use this', candidate.title),
            onclick: () => acceptManualMatch(candidate),
          }, 'Use this'),
        ]));
      }
      $('#manual-candidates').replaceChildren(choices);
      announce(`${found.length} match${found.length === 1 ? '' : 'es'} from the wiki. Pick the comic you meant.`);
    } catch (error) {
      notify(
        '#manual-candidates',
        `Could not reach the wiki, so nothing was filled in. ${friendly(error)} Nothing about your lists was sent, and your entry is unchanged.`,
        'error',
      );
    } finally {
      button.disabled = false;
    }
  }

  async function doManual() {
    const title = $('#manual-title').value.trim();
    const url = $('#manual-url').value.trim();
    if (!title) {
      manualTitleValidation.fail('A title is required.');
      return;
    }
    if (url && (!isSafeMarvelUrl(url) || isReaderUrl(url))) {
      manualUrlValidation.fail(isReaderUrl(url)
        ? 'This link can\'t be used. Use a comic details address or leave it blank.'
        : 'Enter a marvel.com link or leave this blank.');
      return;
    }
    const wikiId = manualMatch?.marvelIssueId ?? null;
    const issueId = issueIdFromUrl(url) ?? wikiId ?? -Date.now();
    if (manualMatch && getState().issues?.[issueId]) {
      const holders = Object.values(getState().lists ?? {})
        .filter((list) => list.itemIds?.includes(issueId))
        .map((list) => list.name)
        .filter(Boolean);
      notify(
        '#manual-report',
        holders.length
          ? `Already in ${holders.join(', ')}. Nothing changed.`
          : 'Already in your library. Nothing changed.',
        'warn',
      );
      return;
    }
    const digitalId = digitalIdFromUrl(url);
    const detail = manualDetailUrl(url, digitalId);
    const setup = ensureList(DEFAULT_LIST_NAME);
    const listId = setup.listId;
    if (!setup.ok) {
      notify('#manual-report', 'Could not create a list, so nothing was added.', 'error');
      return;
    }
    let added = 0;
    let skipped = 0;
    const filled = manualMatch ? factsSummary(manualMatch.facts) : '';
    const operation = await updateState((state) => {
      const result = addIssuesToList(state, listId, [{
        issueId,
        title,
        url: detail,
        digitalId,
        source: 'manual',
        hydrated: true,
        ...(manualMatch?.facts ?? {}),
      }], {});
      added = result.added;
      skipped = result.skipped;
      return result.state;
    });
    if (!operation.ok || added === 0) {
      notify(
        '#manual-report',
        operation.uncertain ? operation.error : skipped > 0
          ? `“${title}” is already in that list, so nothing was added.`
          : `“${title}” could not be added. Your other lists are unchanged.`,
        skipped > 0 ? 'warn' : 'error',
      );
      return;
    }
    if ($('#manual-title').value.trim() === title && $('#manual-url').value.trim() === url) {
      $('#manual-title').value = '';
      $('#manual-url').value = '';
      clearManualMatch();
    }
    const transition = onNonEmptyListSave({ ok: true, added, listId });
    notify(
      '#manual-report',
      withSaveEducation([
        `Added “${title}”.`,
        appLinkFor(issueId)
          ? 'Open in Marvel app opens this comic in the Marvel Comics app. It does not mark the comic read.'
          : null,
        filled ? `Filled from the wiki: ${filled}.` : null,
      ].filter(Boolean).join(' '), transition),
      'ok',
    );
  }

  function wire() {
    manualTitleValidation = wireFieldValidation({
      field: $('#manual-title'),
      reportId: 'manual-report',
      reportError: (message) => notify('#manual-report', message, 'warn'),
      invalidMessage: 'A title is required.',
    });
    manualUrlValidation = wireFieldValidation({
      field: $('#manual-url'),
      reportId: 'manual-report',
      reportError: (message) => notify('#manual-report', message, 'error'),
      invalidMessage: 'Enter a complete marvel.com comic details address, or leave it blank.',
    });
    for (const config of searches) {
      createBuilder(config);
      if (config.kind !== 'issue') wireNameSearch(config);
      attachClearButton({ el, input: $(config.input) });
    }
    refreshBuilders();
    // Published for the bar, which is fixed to the window and so cannot take the width of the card
    // it sits in, and for the page's scroll padding, which is what keeps a control that takes
    // keyboard focus from scrolling in under the bar. Both are kept when the bar hides, and the
    // styles that use them apply only while one shows. Back from an issue's details shows the page
    // with its bar and focuses a title in the same frame, before this hears of it, and with the
    // height dropped on the way out that title came back to rest under the bar. The width follows
    // the card alone, so this never resizes the box that reported.
    const bar = new ResizeObserver(() => {
      const root = document.documentElement;
      const shown = (node) => node.getClientRects().length > 0;
      const current = searches.find((config) => shown(config.builder.host.parentElement));
      if (!current) return;
      const card = current.builder.host.parentElement;
      const style = getComputedStyle(card);
      const width = card.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      root.style.setProperty('--comic-selection-width', `${width}px`);
      if (shown(current.builder.host)) {
        root.style.setProperty('--comic-selection-height', `${current.builder.host.getBoundingClientRect().height}px`);
      }
    });
    for (const config of searches) {
      bar.observe(config.builder.host);
      bar.observe(config.builder.host.parentElement);
    }
    globalThis.addEventListener('beforeunload', (event) => {
      if (!selected.size && $('#import-text').value === displayedSource && !importDraft?.recovery.length) return;
      event.preventDefault();
      event.returnValue = '';
    });
    $('#form-import').addEventListener('submit', (event) => { event.preventDefault(); doImport(); });
    $('#btn-import-cbl')?.addEventListener('click', pickCblFile);
    $('#import-cbl-file')?.addEventListener('change', async (event) => {
      const input = event.currentTarget;
      const [file] = input.files ?? [];
      input.value = '';
      await importCblFile(file);
    });
    $('#import-text').addEventListener('paste', (event) => {
      const field = event.currentTarget;
      if (!field.readOnly && field.selectionStart === 0 && field.selectionEnd === field.value.length) {
        pastedSource = event.clipboardData?.getData('text/plain') ?? null;
      } else pastedSource = null;
    });
    $('#import-text').addEventListener('input', (event) => {
      renderImportTarget();
      if (pastedSource !== null && event.currentTarget.value !== pastedSource.replace(/\r\n?/g, '\n')) pastedSource = null;
    });
    importValidation = wireFieldValidation({
      field: $('#import-text'), reportId: 'import-report',
      reportError: (message) => { importMessage = message; renderImportDraft(); },
      invalidMessage: 'Paste a Reading List first.',
    });
    $('#form-manual').addEventListener('submit', (event) => { event.preventDefault(); return doManual(); });
    $('#btn-manual-lookup').addEventListener('click', doManualLookup);
    $('#manual-title').addEventListener('input', () => {
      if (manualMatch && $('#manual-title').value.trim() !== manualMatch.title) {
        clearManualMatch();
        notify(
          '#manual-candidates',
          'The title changed, so the details from the wiki were dropped. Look it up again to fill them in.',
          'warn',
        );
      }
    });
  }

  // The Search tab carries the search card itself, so a reader types on the tab rather than after a
  // second choice (#1083). Moving the one card rather than copying it keeps one field, one set of
  // selected comics and one selection bar behind both the tab and the older issue search address.
  function placeSearchCard(name) {
    if (name !== 'add' && name !== 'add-search') return;
    const card = $('#search-results')?.closest('.add-page');
    const head = $(`#view-${name} > .head`);
    if (card && head && head.nextElementSibling !== card) head.after(card);
  }

  function enter(name) {
    placeSearchCard(name);
    const kind = name === 'add-series' ? 'series' : name === 'add-creator' ? 'creators' : null;
    if (kind) void warmNameIndex(kind);
    if (name === 'add-import' && importDraft && !importDraft.uncertain) {
      importDraft.load();
      importMessage = '';
      cblReviewView = null;
      lastDraftRender = null;
      renderImportDraft();
    }
  }

  function renderDestination() {
    const text = addDestination();
    for (const target of document.querySelectorAll('.add-target')) target.textContent = text;
    renderImportTarget();
    refreshBuilders();
    renderImportDraft();
  }

  return {
    cancelRoutedSeries, enter, lookupComics, openNamed, openSeriesById, renderDestination, wire,
  };
}
