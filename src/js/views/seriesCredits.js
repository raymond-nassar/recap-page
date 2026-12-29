// Advanced search: one series shown as a whole-volume table of writers and story artists, with
// a writer filter and an artist filter. The logic lives in lib/seriesCredits.js; this module only
// draws it and runs one load at a time.

import {
  ROW_STATUS, filterRows, hasActiveFilters, loadSeriesCredits, nameOptions,
} from '../lib/seriesCredits.js';
import { attachClearButton } from './shared/clear-field.js';

// Wording approved by the owner on 2026-12-07, as shown in the Advanced search proposal. Every
// string a reader can see lives here, so a later wording change stays in one place.
export const COPY = Object.freeze({
  seriesLabel: 'Series name',
  find: 'Find series',
  noSeries: (q) => `No series matches \u201c${q}\u201d.`,
  seriesFailed: 'The series list could not be opened. Try again.',
  choose: (name) => `Show ${name}`,
  issueCount: (n) => (n == null ? '' : ` (${n.toLocaleString()} comic${n === 1 ? '' : 's'})`),
  listing: 'Getting the list of issues.',
  loading: (done, total) => `Checking credits: ${done.toLocaleString()} of ${total.toLocaleString()} issues.`,
  cancel: 'Stop',
  tryAgain: 'Try again',
  complete: (n) => `All ${n.toLocaleString()} issues loaded.`,
  cancelled: 'Stopped. This table is incomplete.',
  stopped: 'The comics service stopped responding. This table is incomplete.',
  shortList: 'The service did not list every issue in this series. This table is incomplete.',
  someFailed: (n) => `${n.toLocaleString()} issue${n === 1 ? '' : 's'} could not be checked. This table is incomplete.`,
  listFailed: 'The issues in this series could not be loaded. Try again.',
  emptySeries: 'This series has no issues listed.',
  writerFilter: 'Writer',
  artistFilter: 'Artist',
  anyone: 'Anyone',
  include: 'Includes',
  exclude: 'Excludes',
  clear: 'Clear filters',
  cleared: 'Filters cleared. Showing every issue.',
  caption: (name) => `Issues of ${name}`,
  issue: 'Issue',
  writers: 'Writer',
  artists: 'Artist',
  notRecorded: 'Not recorded',
  notLoaded: 'Not checked yet',
  failed: 'Could not load',
  matchesCaption: (n) => `${n.toLocaleString()} matching issue${n === 1 ? '' : 's'}`,
  noMatches: 'No comics match these filters.',
  unknownCaption: (n) => `${n.toLocaleString()} issue${n === 1 ? '' : 's'} missing the credit needed to check`,
});

export function statusText(result) {
  if (!result) return '';
  if (result.outcome === 'failed') return COPY.listFailed;
  if (result.outcome === 'complete') return result.rows.length ? COPY.complete(result.rows.length) : COPY.emptySeries;
  if (result.cancelled) return COPY.cancelled;
  if (result.error) return COPY.stopped;
  if (result.failedCount) return COPY.someFailed(result.failedCount);
  return COPY.shortList;
}

function cellText(row, field) {
  if (row.status === ROW_STATUS.pending) return COPY.notLoaded;
  if (row.status === ROW_STATUS.failed) return COPY.failed;
  return row[field]?.join(', ') ?? COPY.notRecorded;
}

export function createSeriesCreditsPanel({ host, el, search, announce = () => {} }) {
  let series = null;
  let controller = null;
  let result = null;
  let generation = 0;
  const filters = { writer: { name: '', mode: 'include' }, artist: { name: '', mode: 'include' } };

  const seriesField = el('input', { id: 'series-credits-q', type: 'search', autocomplete: 'off', spellcheck: 'false' });
  const findForm = el('form', { class: 'series-credits-find', role: 'search' }, [
    el('label', { for: 'series-credits-q', text: COPY.seriesLabel }),
    el('div', { class: 'series-credits-row' }, [seriesField, el('button', { type: 'submit', class: 'btn btn-p', text: COPY.find })]),
  ]);
  const choices = el('div', { class: 'series-credits-choices' });
  const heading = el('h3', { id: 'series-credits-h', tabindex: '-1', hidden: true });
  const progress = el('progress', { class: 'series-credits-progress', hidden: true });
  const status = el('p', { class: 'rail-hint series-credits-status', role: 'status' });
  const stopButton = el('button', { type: 'button', class: 'btn btn-g', text: COPY.cancel, hidden: true });
  const retryButton = el('button', { type: 'button', class: 'btn btn-g', text: COPY.tryAgain, hidden: true });
  const filterBox = el('div', { class: 'series-credits-filters', hidden: true });
  const tables = el('div', { class: 'series-credits-tables' });

  const filterControl = (key, label) => {
    const who = el('select', { id: `series-credits-${key}`, 'data-filter': key });
    const mode = el('select', { id: `series-credits-${key}-mode`, 'aria-label': `${label}: ${COPY.include} or ${COPY.exclude}` }, [
      el('option', { value: 'include', text: COPY.include }),
      el('option', { value: 'exclude', text: COPY.exclude }),
    ]);
    who.addEventListener('change', () => { filters[key].name = who.value; renderTables(); });
    mode.addEventListener('change', () => { filters[key].mode = mode.value; renderTables(); });
    const group = el('div', { class: 'series-credits-filter' }, [
      el('label', { for: `series-credits-${key}`, text: label }),
      el('div', { class: 'series-credits-row' }, [mode, who]),
    ]);
    return { group, who, mode };
  };
  const writer = filterControl('writer', COPY.writerFilter);
  const artist = filterControl('artist', COPY.artistFilter);
  const clearButton = el('button', { type: 'button', class: 'btn btn-g', text: COPY.clear });
  filterBox.append(writer.group, artist.group, clearButton);

  host.replaceChildren(findForm, choices, heading, progress, status,
    el('div', { class: 'series-credits-actions' }, [stopButton, retryButton]), filterBox, tables);
  attachClearButton({ el, input: seriesField });

  function fillSelect(control, names, key) {
    const keep = filters[key].name;
    control.who.replaceChildren(
      el('option', { value: '', text: COPY.anyone }),
      ...names.map((name) => el('option', { value: name, text: name })),
    );
    filters[key].name = names.includes(keep) ? keep : '';
    control.who.value = filters[key].name;
  }

  function table(rows, caption) {
    return el('table', { class: 'series-credits-table' }, [
      el('caption', { text: caption }),
      el('thead', {}, el('tr', {}, [
        el('th', { scope: 'col', text: COPY.issue }),
        el('th', { scope: 'col', text: COPY.writers }),
        el('th', { scope: 'col', text: COPY.artists }),
      ])),
      el('tbody', {}, rows.map((row) => el('tr', { 'data-issue': row.issueId ?? '' }, [
        el('th', { scope: 'row', text: row.number ? `#${row.number}` : row.title }),
        el('td', { class: row.writers ? '' : 'series-credits-missing', text: cellText(row, 'writers') }),
        el('td', { class: row.artists ? '' : 'series-credits-missing', text: cellText(row, 'artists') }),
      ]))),
    ]);
  }

  function renderTables() {
    const rows = result?.rows ?? [];
    if (!rows.length) { tables.replaceChildren(); return; }
    const view = filterRows(rows, filters);
    clearButton.disabled = !hasActiveFilters(filters);
    if (!view.filtered) {
      tables.replaceChildren(table(view.matches, COPY.caption(series.name)));
      return;
    }
    const parts = [view.matches.length
      ? table(view.matches, COPY.matchesCaption(view.matches.length))
      : el('p', { class: 'rail-hint', text: COPY.noMatches })];
    if (view.unknown.length) parts.push(table(view.unknown, COPY.unknownCaption(view.unknown.length)));
    tables.replaceChildren(...parts);
  }

  function showResult() {
    const loaded = (result?.rows ?? []).filter((row) => row.status === ROW_STATUS.loaded);
    fillSelect(writer, nameOptions(loaded, 'writers'), 'writer');
    fillSelect(artist, nameOptions(loaded, 'artists'), 'artist');
    filterBox.hidden = loaded.length === 0;
    progress.hidden = true;
    stopButton.hidden = true;
    retryButton.hidden = result.outcome === 'complete';
    status.textContent = statusText(result);
    renderTables();
  }

  async function load() {
    if (!series) return;
    controller?.abort();
    controller = new AbortController();
    const mine = ++generation;
    const { signal } = controller;
    result = null;
    tables.replaceChildren();
    filterBox.hidden = true;
    retryButton.hidden = true;
    stopButton.hidden = false;
    progress.hidden = false;
    progress.removeAttribute('value');
    status.textContent = COPY.listing;
    const outcome = await loadSeriesCredits({
      api: search,
      seriesId: series.id,
      signal,
      onProgress: ({ phase, loaded, total }) => {
        if (mine !== generation || phase !== 'credits') return;
        progress.max = Math.max(total, 1);
        progress.value = loaded;
        // The status line is a polite live region, so it is updated in steps of a tenth rather than
        // on every issue, which would queue one announcement per request.
        if (loaded === 0 || loaded === total || loaded % Math.max(1, Math.ceil(total / 10)) === 0) {
          status.textContent = COPY.loading(loaded, total);
        }
      },
    });
    if (mine !== generation) return;
    controller = null;
    result = outcome;
    showResult();
  }

  async function find(event) {
    event.preventDefault();
    const q = seriesField.value.trim();
    if (!q) return;
    let reply;
    try {
      reply = await search.series(q, { limit: 8 });
    } catch {
      choices.replaceChildren(el('p', { class: 'rail-hint', role: 'alert', text: COPY.seriesFailed }));
      return;
    }
    if (!reply.items.length) {
      choices.replaceChildren(el('p', { class: 'rail-hint', role: 'status', text: COPY.noSeries(q) }));
      return;
    }
    choices.replaceChildren(el('ul', { class: 'series-credits-list' }, reply.items.map((item) => el('li', {}, el('button', {
      type: 'button',
      class: 'btn btn-g',
      'data-series': item.id,
      text: `${COPY.choose(item.name)}${COPY.issueCount(item.issueCount)}`,
      onclick: () => choose(item),
    })))));
  }

  function choose(item) {
    series = { id: item.id, name: item.name };
    filters.writer.name = '';
    filters.artist.name = '';
    writer.mode.value = filters.writer.mode = 'include';
    artist.mode.value = filters.artist.mode = 'include';
    choices.replaceChildren();
    heading.textContent = item.name;
    heading.hidden = false;
    heading.focus();
    void load();
  }

  findForm.addEventListener('submit', find);
  stopButton.addEventListener('click', () => controller?.abort());
  retryButton.addEventListener('click', () => { void load(); });
  clearButton.addEventListener('click', () => {
    filters.writer.name = '';
    filters.artist.name = '';
    writer.who.value = '';
    artist.who.value = '';
    renderTables();
    announce(COPY.cleared);
  });

  return {
    // Leaving the page stops a load in progress; the rows fetched so far stay cached.
    stop: () => controller?.abort(),
  };
}
