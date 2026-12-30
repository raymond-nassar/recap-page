import { listReadingProgress } from '../lib/model.js';
import { listHistoryIdentity, parseListHistory } from '../lib/listHistory.js';
import { uiIcon } from '../lib/uiIcon.js';
import { labelledName } from '../lib/accname.js';
import { wireFieldValidation } from './shared/field-validation.js';
import { HOME_CARDS, formatRoute, isPlainNavigation } from '../lib/route.js';
import { nearEnd as nearEndOf, similarLists } from '../lib/similarLists.js';
import { catalogCoverUrl, modernTimelineLists } from '../lib/catalog.js';

export const LIST_FEEDBACK_URL = 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=DQSIkWdsW0yxEjajBLZtrQAAAAAAAAAAAAMAAEys2uVUMkJLVFlNTUhaUFk0NERQQzYxT0xSSDAwVy4u';
export const PRIVATE_FEEDBACK_URL = 'https://github.com/raymond-nassar/recap-page/security/policy';

export function completionDate(timestamp) {
  return new Date(timestamp).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function createCompletionView({
  el,
  elements,
  getState,
  getView,
  getListId,
  history,
  renderSavedLists,
  openList,
  showView,
  loadCatalog,
  resolveRecommendations,
  previewRecommendation,
  showTimelineStop = null,
  askConfirm,
  backupFileRefusal,
  download,
  notify,
  announce,
  focusCurrentView,
  paintCoverUrl,
  createIcon = uiIcon,
  isIos = false,
}) {
  let enjoyed = false;
  let pendingAction = false;
  let restoring = false;
  let importGeneration = 0;
  let request = null;
  let feedbackOpener = null;
  let feedbackIdentity = null;
  let restoreFeedbackFocus = true;
  let historyValidation;
  // #874: the line the wrap-up opens with once every comic in the list is read. Made here, beside the
  // other nodes this view moves into place, so the reading view can play its moment by id.
  let cheer = null;
  const gateways = new Map();
  // #1060: "More like this" is worked out on the device from the bundled catalog, which this view
  // keeps once loaded. A failed load stays quiet until the reader asks for suggestions again.
  let similarCatalog = null;
  let similarLoad = null;
  let nextIds = new Set();

  function currentList() {
    const state = getState();
    const id = getListId();
    return Object.hasOwn(state.lists, id ?? '') ? state.lists[id] : null;
  }

  function capture() {
    const list = currentList();
    return { listId: list?.id, identity: listHistoryIdentity(list), view: getView() };
  }

  function currentAction(frame, result = {}) {
    const id = result.ok === true ? result.listId : frame.listId;
    const identity = result.ok === true ? result.identity : frame.identity;
    return frame.view === 'read' && getView() === 'read' && getListId() === id
      && typeof identity === 'string' && listHistoryIdentity(currentList()) === identity;
  }

  function closeFeedback({ restoreFocus = true } = {}) {
    restoreFeedbackFocus = restoreFocus;
    const dialog = elements().feedbackDialog;
    if (dialog.open) dialog.close();
  }

  function showFeedback(opener) {
    if (getView() !== 'read' || !currentList()) return;
    feedbackOpener = opener;
    feedbackIdentity = listHistoryIdentity(currentList());
    restoreFeedbackFocus = true;
    const dialog = elements().feedbackDialog;
    if (!dialog.open) dialog.showModal();
  }

  // The command that replaces the pressed one takes focus where it can be seen. On a narrow Android
  // screen Complete lives in the closed Reading List options sheet, and measured in the Android build in Edge
  // 155 on 2026-10-26 (#864), focusing it there left focus on the page after a successful Reopen. The
  // view heading takes focus instead, as it does when a refused save hides the pressed command.
  function focusReplacement(command) {
    if (command.checkVisibility?.() === false) focusCurrentView();
    else command.focus();
  }

  async function change(kind, rating = null, opener = null) {
    if (pendingAction || history.busy || getView() !== 'read' || !currentList()) return;
    const frame = capture();
    pendingAction = true;
    render();
    let result;
    try {
      result = kind === 'rate'
        ? await history.rate(frame.listId, rating)
        : await history[kind](frame.listId);
    } catch (error) {
      notify('#save-report', `The completion change could not finish (${error.message}). Retry reading completion history before making changes.`, 'error');
      return;
    } finally {
      pendingAction = false;
      render();
    }
    if (!result.ok || !currentAction(frame, result)) {
      if (!result.ok && currentAction(frame) && opener?.hidden) focusCurrentView();
    } else if (kind === 'complete') {
      announce('Reading List marked as completed. Comic progress and notes are unchanged.');
      focusReplacement(elements().reopen);
    } else if (kind === 'reopen') {
      announce('Reading List reopened. Comic progress and your enjoyment choice are unchanged.');
      focusReplacement(elements().complete);
    } else {
      announce(rating === 'up' ? 'Enjoyment saved: enjoyed.'
        : rating === 'down' ? 'Enjoyment saved: did not enjoy.' : 'Enjoyment choice cleared.');
    }
  }

  function cancelRecommendations() {
    request?.abort.abort();
    request = null;
    nextIds = new Set();
  }

  function finishedReading() {
    const list = currentList();
    if (getView() !== 'read' || !list) return false;
    const { read, total } = listReadingProgress(getState(), list.id);
    return history.isCompleted(getState(), list.id) || (total > 0 && read === total);
  }

  function suggestionCard(suggestion, act, catalog) {
    const label = suggestion.savedListId ? 'Open saved Reading List' : 'Preview Reading List';
    const entry = catalog.lists.find((candidate) => candidate.id === suggestion.catalogId);
    if (!entry) throw new Error('A suggested Reading List is missing from the catalog.');
    const image = el('img', { class: 'rcov-i', alt: '', loading: 'lazy', decoding: 'async' });
    const fallback = el('div', { class: 'rcov-f cover-fallback', 'aria-hidden': true });
    paintCoverUrl(image, fallback, catalogCoverUrl(entry), 0, entry.name);
    const href = suggestion.savedListId ? formatRoute({ view: 'read', listId: suggestion.savedListId }) : null;
    return el('li', { class: 'recommendation-card' }, [
      el('h3', { text: suggestion.name }),
      el('ul', { class: 'recommendation-reasons' }, suggestion.reasons.map((reason) => el('li', {
        text: reason.text,
      }))),
      el(href ? 'a' : 'button', {
        ...(href ? { href } : { type: 'button' }), class: 'btn btn-g',
        dataset: { recommendation: suggestion.catalogId },
        text: label,
        'aria-label': labelledName(label, suggestion.name),
        onclick: (event) => {
          if (href && !isPlainNavigation(event)) return;
          event?.preventDefault();
          act();
        },
      }),
      el('div', { class: 'rcov recommendation-cover' }, [image, fallback]),
    ]);
  }

  // The one Start reading card. A Timeline stop is named by its place, which the resolver already
  // counts, so the card and the Continue bar on the Timeline agree on the number.
  function startCard(suggestion, act, catalog) {
    const label = suggestion.savedListId ? 'Open this list' : 'Preview this list';
    const entry = catalog.lists.find((candidate) => candidate.id === suggestion.catalogId);
    if (!entry) throw new Error('A suggested Reading List is missing from the catalog.');
    const image = el('img', { class: 'rcov-i', alt: '', loading: 'lazy', decoding: 'async' });
    const fallback = el('div', { class: 'rcov-f cover-fallback', 'aria-hidden': true });
    paintCoverUrl(image, fallback, catalogCoverUrl(entry), 0, entry.name);
    const stop = suggestion.reasons.find((reason) => reason.type === 'modern-timeline');
    const sentence = (text) => (/[.!?]$/.test(text) ? text : `${text}.`);
    const line = stop
      ? `${Number.isInteger(stop.position) && Number.isInteger(stop.total) ? `Stop ${stop.position} of ${stop.total}: ` : ''}${suggestion.name}. Next on the Modern Timeline.`
      : [suggestion.name, ...suggestion.reasons.map((reason) => reason.text)].map(sentence).join(' ');
    const href = suggestion.savedListId ? formatRoute({ view: 'read', listId: suggestion.savedListId }) : null;
    return el('li', { class: 'recommendation-card recommendation-start' }, [
      el('p', { class: 'recommendation-line', text: line }),
      el(href ? 'a' : 'button', {
        ...(href ? { href } : { type: 'button' }), class: 'btn',
        dataset: { recommendation: suggestion.catalogId },
        text: label,
        'aria-label': labelledName(label, suggestion.name),
        onclick: (event) => {
          if (href && !isPlainNavigation(event)) return;
          event?.preventDefault();
          act();
        },
      }),
      el('div', { class: 'rcov recommendation-cover' }, [image, fallback]),
    ]);
  }

  // Browse Reading Lists stands beside the message when there is no card to start, and waits in
  // More when there is, so the card is the one obvious next step. One element, moved, so there is
  // never a second copy for a screen reader to meet.
  function placeBrowse(visible) {
    const nodes = elements();
    const home = visible ? nodes.recommendationActions : nodes.moreBody;
    if (!home || nodes.recommendationBrowse.parentElement === home) return;
    if (visible) home.append(nodes.recommendationBrowse);
    else home.insertBefore(nodes.recommendationBrowse, nodes.feedbackGuide);
  }

  function recommendationCurrent(held) {
    return request === held && !held.abort.signal.aborted
      && getView() === 'read' && getState() === held.state
      && listHistoryIdentity(currentList()) === held.identity
      && history.completionRevision === held.revision
      && finishedReading();
  }

  async function refreshRecommendations({ force = false } = {}) {
    const nodes = elements();
    const list = currentList();
    if (!list || !finishedReading()) {
      cancelRecommendations();
      nodes.recommendations.hidden = true;
      if (nodes.timelineBack) nodes.timelineBack.hidden = true;
      return;
    }
    if (!force && request && recommendationCurrent(request)) return request.promise;
    cancelRecommendations();
    const held = {
      state: getState(), identity: listHistoryIdentity(list),
      revision: history.completionRevision, abort: new AbortController(),
    };
    request = held;
    nodes.recommendations.hidden = false;
    // Hidden until the answer is known, so the heading never names a card that is not coming.
    nodes.recommendationHeading.hidden = true;
    nodes.suggestions.replaceChildren();
    nodes.recommendationStatus.textContent = 'Finding next reading...';
    nodes.recommendationStatus.hidden = false;
    nodes.recommendationRetry.hidden = true;
    if (nodes.timelineBack) nodes.timelineBack.hidden = true;
    held.promise = (async () => {
      try {
        const catalog = await loadCatalog();
        if (!recommendationCurrent(held)) return;
        similarCatalog = catalog;
        // Asked the way the resolver finds the next stop, not by whether the list has a year. Measured
        // on the bundled catalog on 2026-12-13, 89 of its 323 dated lists, Kree-Skrull War among them,
        // are not on the Modern Timeline, and the year alone gave each the Timeline heading and its
        // empty-continuation message in place of the suggestions the resolver had found.
        const timeline = modernTimelineLists(catalog.lists).some((entry) => entry.id === list.catalogId);
        if (nodes.timelineBack) nodes.timelineBack.hidden = !timeline;
        const result = await resolveRecommendations({
          catalog, state: held.state, sourceListId: list.id,
          isCompleted: (state, id) => history.isCompleted(state, id),
          signal: held.abort.signal,
        });
        if (!recommendationCurrent(held) || result.cancelled) return;
        // One card. On the Timeline only its next stop qualifies, so a same-writer list never stands
        // in for the stop the Continue bar will name; elsewhere the resolver's first find leads.
        const continuation = (timeline
          ? result.suggestions.find((suggestion) => suggestion.reasons.some((reason) => reason.type === 'modern-timeline'))
          : result.suggestions[0]) ?? null;
        const entry = continuation ? catalog.lists.find((candidate) => candidate.id === continuation.catalogId) : null;
        if (continuation && !entry) throw new Error('A suggested Reading List is missing from the catalog.');
        nodes.suggestions.replaceChildren(...(continuation ? [startCard(continuation, () => {
          if (!recommendationCurrent(held)) return;
          if (continuation.savedListId) openList(continuation.savedListId);
          else previewRecommendation(entry, continuation, catalog);
        }, catalog)] : []));
        nextIds = new Set(continuation ? [continuation.catalogId] : []);
        const failures = result.failures.map((failure) => failure.message);
        // The resolver looks only at stops after this one, so the last line never says every stop is
        // read: a stop skipped earlier may still be waiting, and Back to the Timeline shows it.
        const caughtUp = timeline && !continuation && failures.length === 0;
        nodes.recommendationHeading.textContent = caughtUp ? 'That was the last stop so far' : 'Start reading';
        nodes.recommendationHeading.hidden = !continuation && !caughtUp;
        nodes.recommendationStatus.textContent = failures.length
          ? `Some suggestions could not be checked. ${failures.join(' ')}`
          : caughtUp ? 'The Modern Timeline ends here for now. Browse Reading Lists to keep reading.'
            : continuation ? '' : 'We have no suggestion after this one yet. Browse Reading Lists to pick your next read.';
        nodes.recommendationStatus.hidden = !nodes.recommendationStatus.textContent;
        nodes.recommendationRetry.hidden = failures.length === 0;
        placeBrowse(!continuation);
      } catch {
        if (!recommendationCurrent(held)) return;
        nodes.recommendationHeading.hidden = true;
        nodes.suggestions.replaceChildren();
        nextIds = new Set();
        nodes.recommendationStatus.textContent = 'We could not look up what to read next. Try again, or browse Reading Lists.';
        nodes.recommendationStatus.hidden = false;
        nodes.recommendationRetry.hidden = false;
        placeBrowse(true);
      } finally {
        if (recommendationCurrent(held)) {
          held.settled = true;
          renderSimilar();
        }
      }
    })();
    return held.promise;
  }

  // #1060: up to three stories like this one, after any Reading Path next stop, once every comic is
  // read; and one quiet line as the reader nears the end. Ranked only by what the lists are like.
  function renderSimilar() {
    const nodes = elements();
    const list = currentList();
    const state = getState();
    const progress = getView() === 'read' && list ? listReadingProgress(state, list.id) : null;
    const completed = !!progress && history.isCompleted(state, list.id);
    const finished = completed || (!!progress && progress.total > 0 && progress.read === progress.total);
    const nearEnd = !finished && !!progress && nearEndOf(progress);
    // While Start reading is still resolving, its card is unknown, so a similar card could
    // repeat it; the section waits for it to settle rather than reshuffle in front of the reader.
    const waiting = finished && request && !request.settled;
    let picks = [];
    if ((finished && !waiting) || nearEnd) {
      if (similarCatalog) {
        picks = similarLists({
          catalog: similarCatalog, state, sourceListId: list.id,
          isCompleted: (current, id) => history.isCompleted(current, id),
          exclude: nextIds,
          limit: nearEnd ? 1 : undefined,
        });
      } else {
        similarLoad ??= Promise.resolve().then(() => loadCatalog()).then((catalog) => {
          similarCatalog = catalog;
          renderSimilar();
        }, () => {});
      }
    }
    const identity = listHistoryIdentity(list);
    const act = (suggestion) => () => {
      if (getView() !== 'read' || listHistoryIdentity(currentList()) !== identity) return;
      const entry = similarCatalog.lists.find((candidate) => candidate.id === suggestion.catalogId);
      if (suggestion.savedListId) openList(suggestion.savedListId);
      else if (entry) previewRecommendation(entry, suggestion, similarCatalog);
    };
    if (finished && !waiting) {
      nodes.similarSuggestions.replaceChildren(...picks.map((suggestion) => suggestionCard(suggestion, act(suggestion), similarCatalog)));
    } else if (!finished) {
      nodes.similarSuggestions.replaceChildren();
    }
    nodes.similar.hidden = !finished || waiting || picks.length === 0;
    // "If you liked this" reads oddly over picks for a reader who said they did not, and the answer is
    // already in the record this view reads, so the heading follows it.
    if (nodes.similarHeading) {
      nodes.similarHeading.textContent = list && history.getRecord(state, list.id)?.rating === 'down'
        ? 'Other lists to try' : 'If you liked this';
    }
    if (nearEnd && picks.length) {
      const [pick] = picks;
      nodes.similarHint.replaceChildren(
        'Nearly finished. For a similar story, try ',
        el('button', {
          type: 'button', class: 'btn btn-link',
          dataset: { similar: pick.catalogId },
          text: pick.name,
          onclick: act(pick),
        }),
      );
      nodes.similarHint.hidden = false;
    } else {
      nodes.similarHint.replaceChildren();
      nodes.similarHint.hidden = true;
    }
  }

  // UX-19 (#830): Mark as Completed sits in Reading List options while comics are queued, so Read comes before
  // it, and an empty list keeps it there. Once nothing is queued it moves beside the hero: into the
  // wrap-up when every comic is read, or into Nothing queued when the rest are deferred. It stays one
  // element, so the focus-while-saving contract of #858 and #864 holds in every home, and a move while
  // it holds focus hands focus to it again, or to the view heading where its new home is closed.
  function placeComplete({ read, total, queued }) {
    const nodes = elements();
    const home = queued > 0 || total === 0 ? nodes.listActions
      : read === total ? nodes.wrapupActions : nodes.deferredActions;
    if (nodes.complete.parentElement === home) return;
    const focused = nodes.complete.ownerDocument?.activeElement === nodes.complete;
    if (home === nodes.deferredActions) home.append(nodes.complete);
    else home.prepend(nodes.complete);
    if (focused) focusReplacement(nodes.complete);
  }

  function renderReading() {
    const nodes = elements();
    const list = currentList();
    const visible = getView() === 'read' && !!list;
    nodes.wrapup.hidden = !visible;
    if (!visible) {
      closeFeedback({ restoreFocus: false });
      return;
    }
    const record = history.getRecord(getState(), list.id);
    const completed = record?.completedAt != null;
    const { read, total, queued } = listReadingProgress(getState(), list.id);
    if (cheer) cheer.hidden = !(total > 0 && read === total);
    nodes.wrapup.hidden = !completed && !(total > 0 && read === total)
      && history.known && !history.writeUnavailable && !history.lastError;
    nodes.wrapup.classList.toggle('is-completed', completed);
    nodes.wrapupHeading.textContent = completed ? 'Reading List completed' : 'Wrap up this Reading List';
    nodes.status.textContent = !history.known ? history.lastError || 'Completion history is unavailable.'
      : history.writeUnavailable || history.lastError || '';
    nodes.status.hidden = !nodes.status.textContent;
    nodes.complete.hidden = completed;
    nodes.reopen.hidden = !completed;
    nodes.ratings.hidden = !completed;
    nodes.feedbackGuide.hidden = !completed;
    placeComplete({ read, total, queued });
    // #858, #864: the pressed command keeps keyboard focus while its save is in flight. Disabling it
    // did not: measured in Edge 155, a focused button disabled across a rendered frame sends focus to
    // the page for good, and the save spans frames whenever the history lock is not granted at once.
    // Nothing brought focus back after a refused save, and a second Enter on Complete then reached the
    // reading view's Read shortcut and opened the comic. aria-disabled still tells assistive
    // technology the command is unavailable, and change() ignores a press until the save settles. The
    // history store is busy for the whole save, so that counts as saving too. A history that cannot
    // save at all keeps the native disable. Complete hides itself when its save succeeds, and change()
    // focuses Reopen in that same task, so the hidden command never holds focus when the page paints.
    const saving = pendingAction || history.busy;
    for (const button of [nodes.complete, nodes.reopen, nodes.up, nodes.down]) {
      button.disabled = !saving && !history.canSave;
      if (saving) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
    }
    for (const [button, rating] of [[nodes.up, 'up'], [nodes.down, 'down']]) {
      button.setAttribute('aria-pressed', String(record?.rating === rating));
    }
    if (nodes.feedbackDialog.open && (!completed || feedbackIdentity !== listHistoryIdentity(list))) {
      closeFeedback();
    }
  }

  function renderCollection() {
    const nodes = elements();
    if (getView() !== 'completed') return;
    const counts = history.counts(getState());
    const ids = history.completedIds(getState(), { enjoyed });
    nodes.collectionCount.textContent = counts
      ? `${counts.completed} completed${counts.enjoyed ? `. ${counts.enjoyed} enjoyed` : ''}.`
      : 'Completion history is unavailable, not an empty collection.';
    // With nothing completed the page shows the shared empty state. Backup & settings is offered
    // only when the history cannot be read, the one case where that page can help (owner, 2026-12-28).
    const none = Boolean(counts) && !ids.length;
    nodes.collectionStatus.textContent = !counts
      ? `${history.lastError || 'Completion history could not be read.'} Open Backup & settings to retry or copy its saved value.`
      : none ? '' : 'Most recently completed first. Read and skipped counts remain actual comic progress.';
    nodes.collectionStatus.hidden = none;
    nodes.collectionEmpty.hidden = !none;
    nodes.collectionEmptyText.textContent = none
      ? enjoyed ? 'Lists you mark as enjoyed will show here.' : 'Reading Lists you finish will show here.'
      : '';
    nodes.collectionData.hidden = Boolean(counts);
    renderSavedLists(nodes.collectionSection, nodes.collectionResults, {
      ids,
      // Every card here says "Completed" with its date, so a separate badge only repeated it, and the
      // section count repeated the page's own total unless it differs (fourth review, D2, owner 2026-12-29).
      status: () => false,
      detail: (state, id) => {
        const record = history.getRecord(state, id);
        return `${record.rating === 'up' ? 'Enjoyed. ' : record.rating === 'down' ? 'Did not enjoy. ' : ''}Completed ${completionDate(record.completedAt)}`;
      },
      summary: () => (counts && ids.length === (enjoyed ? counts.enjoyed : counts.completed) ? ''
        : `${ids.length} ${ids.length === 1 ? 'list' : 'lists'}${enjoyed ? ' enjoyed' : ' completed'}`),
    });
  }

  function renderGateways() {
    const nodes = elements();
    const state = getState();
    const counts = history.counts(state);
    // Completed lists belong in the Library, not on Home (owner, 2026-12-12), so only Library gets one.
    for (const [name, parent, before] of [
      ['library', nodes.library, nodes.libraryYours],
    ]) {
      let gateway = gateways.get(name);
      if (!gateway) {
        const copy = el('p', { class: 'rail-hint' });
        // Home's reading-list categories, which the label promises (UX-15, #830).
        const browse = el('a', {
          id: `${name}-completed-browse`,
          class: 'btn',
          href: formatRoute({ view: 'home', at: HOME_CARDS }),
          text: 'Browse Reading Lists',
          onclick: (event) => {
            if (!isPlainNavigation(event)) return;
            event?.preventDefault();
            showView('home', { push: true, at: HOME_CARDS });
          },
        });
        const section = el('section', {
          id: `${name}-completed`, class: 'sec completion-gateway',
          'aria-labelledby': `${name}-completed-h`,
        }, [
          el('div', { class: 'sec-h' }, el('h2', { id: `${name}-completed-h`, text: 'Completed lists' })),
          copy,
          browse,
          el('a', {
            class: 'btn btn-g',
            href: formatRoute({ view: 'completed' }),
            text: 'View completed lists',
            onclick: (event) => {
              if (!isPlainNavigation(event)) return;
              event?.preventDefault();
              showView('completed', { push: true });
            },
          }),
        ]);
        parent.insertBefore(section, name === 'library' ? before.nextSibling : before);
        gateway = { section, copy, browse };
        gateways.set(name, gateway);
      }
      gateway.section.hidden = state.listOrder.length === 0 || counts?.completed === 0;
      gateway.browse.hidden = !counts || !state.listOrder.length
        || counts.completed !== state.listOrder.length;
      gateway.copy.textContent = counts
        ? `${counts.completed} completed Reading ${counts.completed === 1 ? 'List' : 'Lists'}. ${counts.enjoyed} enjoyed.${counts.completed === state.listOrder.length && counts.completed ? ' All your saved lists are completed; choose another when you are ready.' : ''}`
        : 'Completion history is unavailable. Open the collection or Backup & settings to check it.';
    }
  }

  function renderHistory() {
    const nodes = elements();
    const counts = history.counts(getState());
    nodes.historyStatus.textContent = !history.known ? history.lastError || 'Completion history could not be read.'
      : history.writeUnavailable || history.lastError || `${counts.completed} saved lists completed. ${counts.enjoyed} enjoyed. This history is private to ${isIos ? 'this app' : 'this browser'}.`;
    nodes.historyExport.disabled = !history.known || history.busy;
    nodes.historyRestore.disabled = restoring || history.busy || !!history.writeUnavailable || history.seenRaw === undefined;
    nodes.historyRetry.disabled = history.busy;
    if ((!history.known || history.writeUnavailable || history.lastError) && nodes.historyTroubleshooting) {
      nodes.historyTroubleshooting.open = true;
    }
  }

  function render() {
    renderReading();
    renderCollection();
    renderGateways();
    renderHistory();
    if (getView() !== 'data' && restoring) importGeneration += 1;
    const pending = refreshRecommendations();
    renderSimilar();
    return pending;
  }

  async function exportHistory(copy = false) {
    try {
      const text = copy ? history.exportStoredCopy() : history.exportBackup();
      const saved = await download(copy ? 'recap-page-completion-saved-copy.json' : 'recap-page-completion-history.json', text, 'application/json');
      if (saved) announce(saved === true
        ? copy ? 'Completion-history saved-value copy downloaded.' : 'Completion-history backup downloaded.'
        : isIos
          ? 'Completion-history file could not be saved in this app. Try again.'
          : 'Completion-history download requested. Check your browser\'s downloads to confirm it was saved.');
    } catch (error) {
      notify('#history-report', `Completion history could not be exported (${error.message}). Its saved value is unchanged.`, 'error');
    }
  }

  async function restoreHistory(event) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || restoring) return;
    const generation = ++importGeneration;
    const refusal = backupFileRefusal(file);
    if (refusal) {
      historyValidation.fail(refusal);
      input.value = '';
      return;
    }
    restoring = true;
    let cancelled = false;
    let replacementReached = false;
    renderHistory();
    try {
      const text = await file.text();
      parseListHistory(text);
      historyValidation.clear();
      if (generation !== importGeneration || getView() !== 'data') return;
      const yes = await askConfirm({
        title: 'Replace completion and enjoyment history?',
        body: 'This replaces completion dates and enjoyment choices only. Reading lists, notes and comic progress are unchanged. There is no automatic Undo; download a completion-history backup first to keep the current history.',
        confirmLabel: 'Restore completion history',
        danger: true,
      });
      if (!yes) cancelled = true;
      if (!yes || generation !== importGeneration || getView() !== 'data') return;
      replacementReached = true;
      const result = await history.restore(text);
      if (result.ok) notify('#history-report', 'Completion history restored. Reading data is unchanged.', 'ok');
    } catch (error) {
      if (replacementReached) notify('#history-report', 'We couldn\'t confirm whether your completion history was restored. Check your saved history before trying again.', 'error');
      else historyValidation.fail(`Completion history is unchanged. Choose a completion-history JSON backup from this app and try again. ${error.message}`);
    } finally {
      restoring = false;
      input.value = '';
      renderHistory();
      if ((cancelled || input.getAttribute('aria-invalid') === 'true') && generation === importGeneration && getView() === 'data'
        && input.isConnected && !input.disabled && !input.closest('[hidden]')) input.focus();
    }
  }

  function wire() {
    const nodes = elements();
    historyValidation = wireFieldValidation({
      field: nodes.historyRestore, reportId: 'history-report',
      reportError: (message) => notify('#history-report', message, 'error'),
      invalidMessage: 'Choose a completion-history JSON backup from this app.',
    });
    nodes.icons.replaceChildren(createIcon('thumb-up', 'gi'));
    nodes.downIcons.replaceChildren(createIcon('thumb-down', 'gi'));
    nodes.listActions.prepend(nodes.complete);
    cheer = el('p', { id: 'list-wrap-up-cheer', class: 'wrapup-cheer', hidden: true, text: 'All read!' });
    nodes.wrapup.prepend(cheer);
    nodes.readBody.prepend(nodes.wrapup);
    (nodes.backupHistory || nodes.dataSafety).append(nodes.historyControls);
    nodes.complete.addEventListener('click', () => { void change('complete', null, nodes.complete); });
    nodes.reopen.addEventListener('click', () => { void change('reopen', null, nodes.reopen); });
    for (const [button, rating] of [[nodes.up, 'up'], [nodes.down, 'down']]) {
      button.addEventListener('click', () => {
        const record = history.getRecord(getState(), getListId());
        void change('rate', record?.rating === rating ? null : rating, button);
      });
    }
    nodes.collectionOpen.addEventListener('click', (event) => {
      if (!isPlainNavigation(event)) return;
      event.preventDefault();
      showView('completed', { push: true });
    });
    nodes.feedbackGuide.addEventListener('click', () => showFeedback(nodes.feedbackGuide));
    nodes.feedbackClose.addEventListener('click', () => closeFeedback());
    nodes.feedbackDialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeFeedback();
    });
    nodes.feedbackDialog.addEventListener('close', () => {
      if (!restoreFeedbackFocus) return;
      if (feedbackOpener?.isConnected && !feedbackOpener.hidden && !feedbackOpener.closest('[hidden]')) feedbackOpener.focus();
      else focusCurrentView();
    });
    nodes.feedbackLink.href = LIST_FEEDBACK_URL;
    nodes.privateFeedbackLink.href = PRIVATE_FEEDBACK_URL;
    for (const radio of nodes.collectionFilters) {
      radio.addEventListener('change', () => { enjoyed = radio.value === 'enjoyed'; renderCollection(); });
    }
    nodes.recommendationRetry.addEventListener('click', () => {
      similarLoad = null;
      void refreshRecommendations({ force: true });
    });
    nodes.timelineBackLink?.addEventListener('click', (event) => {
      if (!isPlainNavigation(event) || !showTimelineStop) return;
      event.preventDefault();
      showTimelineStop();
    });
    nodes.recommendationBrowse.addEventListener('click', (event) => {
      if (!isPlainNavigation(event)) return;
      event.preventDefault();
      showView('home', { push: true, at: HOME_CARDS });
    });
    nodes.historyExport.addEventListener('click', () => { void exportHistory(); });
    nodes.historyCopy.addEventListener('click', () => { void exportHistory(true); });
    nodes.historyRetry.addEventListener('click', () => history.load());
    nodes.historyRestore.addEventListener('change', (event) => { void restoreHistory(event); });
  }

  return { wire, render, refreshRecommendations, cancel: cancelRecommendations, showFeedback };
}
