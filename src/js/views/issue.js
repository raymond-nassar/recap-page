import { labelledName } from '../lib/accname.js';
import { appLinkFor, paintSummaryLink } from '../lib/marvelComicsApp.js';
import { readerAction, readerName } from '../lib/readerDestination.js';
import { echoesTitle, issuePresentation, resolveIssueFocus } from '../lib/issueFocus.js';
import { isDeferred, isRead } from '../lib/model.js';
import { savedReaderIssue } from '../lib/temporaryReaderLink.js';
import { createReadingOptions, readingChoices } from './shared/reading-options.js';

// The fields that name a saved comic, the same ones the rating editor compares.
const comicIdentity = (issue) => issue
  ? JSON.stringify([issue.issueId, issue.title, issue.seriesName, issue.number])
  : null;

export function createIssueView({
  coverUrl,
  decorateResult,
  el,
  elements,
  fact,
  getApi,
  getState,
  otherGuides,
  loadCatalog,
  loadOrder,
  onRead,
  onToggleRead,
  onEditNote,
  onReaderContext = () => {},
  onStaleContext,
  paintBackground,
  paintCover,
  paintCreditedCover = null,
  renderBreadcrumbs,
  readerPresentation = (issue) => ({ launchable: !!issuePresentation(issue)?.launchable, temporary: false }),
  seriesOnly,
  detailsHint,
  issueUniverseLines,
}) {
  let activeLoad = null;
  let activeRoute = null;
  let currentResult = null;
  let savedReference = null;

  function issueContextText(context, issueId) {
    if (!context) return '';
    const deferred = context.kind === 'list' && isDeferred(getState(), context.id, issueId);
    const intent = deferred
      ? isRead(getState(), issueId) ? 'Read. Stays skipped if marked unread' : 'Skipped in this Reading List'
      : '';
    return [context.name, context.collectedIn, intent].filter(Boolean).join(' · ');
  }

  function paint(result) {
    const nodes = elements();
    const issue = result?.issue;
    if (currentResult !== result) {
      savedReference = result?.source === 'saved' ? savedReaderIssue(getState(), issue?.issueId) : null;
    }
    currentResult = result;
    onReaderContext(result?.issue ? result : null);
    otherGuides?.show(issue, editionCatalogId(result?.context));
    const retryable = !issue && activeRoute?.issueId > 0 && result?.failure === 'transient';
    const restoreFocus = !retryable && nodes.retry.ownerDocument?.activeElement === nodes.retry;
    nodes.retry.hidden = !retryable;
    nodes.retry.textContent = 'Retry';
    nodes.retry.removeAttribute('aria-disabled');
    nodes.retry.removeAttribute('aria-busy');
    function restoreRetryFocus() {
      if (restoreFocus) {
        nodes.heading.setAttribute('tabindex', '-1');
        nodes.heading.focus({ preventScroll: true });
      }
    }
    if (!issue) {
      nodes.savedActions.hidden = true;
      nodes.card.hidden = true;
      nodes.heading.textContent = 'Comic unavailable';
      nodes.context.textContent = '';
      nodes.universes.replaceChildren();
      nodes.universes.hidden = true;
      nodes.status.textContent = activeRoute?.issueId < 0
        ? 'This local comic is no longer in saved data or the bundled order named by the link.'
        : result?.failure === 'not-found'
          ? 'Comic search has no details for this comic.'
          : retryable
            ? 'Comic details could not be loaded. Check your connection or try again shortly. Your saved lists and progress are unchanged.'
            : 'Comic details could not be loaded. Your saved lists and progress are unchanged.';
      renderBreadcrumbs();
      restoreRetryFocus();
      return;
    }

    const context = result.context;
    const presentation = issuePresentation(issue, {
      description: detailsHint(issue),
    });
    nodes.heading.textContent = presentation.title;
    nodes.context.textContent = issueContextText(context, issue.issueId);
    nodes.status.textContent = result.contextStatus === 'stale'
      ? 'The list or bundled order in this link no longer contains this comic. Showing comic details without that context.'
      : '';
    nodes.card.hidden = false;
    const variant = issueCoverVariant(nodes.image);
    const shown = paintCreditedCover
      ? paintCreditedCover(nodes.image, nodes.fallback, nodes.coverCredit, issue, variant)
      : (paintCover(nodes.image, nodes.fallback, issue, variant), coverUrl(issue, variant));
    nodes.image.alt = shown ? `Cover of ${issue.title}` : '';
    nodes.series.textContent = seriesOnly(issue.seriesName);
    nodes.number.textContent = presentation.number;
    paintBackground(nodes.background, issue);
    nodes.byline.textContent = presentation.byline;
    nodes.byline.hidden = echoesTitle(presentation.byline, presentation.title);
    nodes.description.textContent = presentation.description;
    nodes.description.hidden = !presentation.description;
    nodes.facts.replaceChildren(...presentation.facts.map((item) => (
      fact(item.key, item.value, item.className, item.hint)
    )));
    const universeLines = issueUniverseLines(issue);
    nodes.universes.replaceChildren(...universeLines);
    nodes.universes.hidden = universeLines.length === 0;
    nodes.note.textContent = context?.note ?? '';
    nodes.note.hidden = !nodes.note.textContent;
    refreshReader();
    nodes.info.hidden = !presentation.detailUrl;
    if (presentation.detailUrl) {
      nodes.info.href = presentation.detailUrl;
      nodes.info.setAttribute('aria-label', `View on marvel.com: ${issue.title}`);
    } else {
      nodes.info.removeAttribute('href');
      nodes.info.removeAttribute('aria-label');
    }
    paintSummaryLink(nodes.summary, issue);
    renderBreadcrumbs();
    restoreRetryFocus();
  }

  async function render(route, { retry = false } = {}) {
    if (!route) return;
    activeLoad?.abort();
    const controller = new AbortController();
    activeLoad = controller;
    activeRoute = route;
    currentResult = null;
    savedReference = null;
    onReaderContext(null);
    otherGuides?.show(null);
    const nodes = elements();
    nodes.savedActions.hidden = true;
    nodes.card.hidden = true;
    nodes.heading.textContent = 'Loading comic details';
    nodes.context.textContent = '';
    nodes.status.textContent = 'Loading comic details…';
    nodes.retry.hidden = !retry;
    nodes.retry.textContent = retry ? 'Retrying…' : 'Retry';
    nodes.retry.setAttribute('aria-disabled', 'true');
    nodes.retry.setAttribute('aria-busy', 'true');
    let catalog = null;
    if (route.context?.kind === 'order') {
      try {
        catalog = await loadCatalog();
      } catch {
        catalog = null;
      }
      if (activeLoad !== controller || controller.signal.aborted) return;
    }
    try {
      const result = await resolveIssueFocus({
        issueId: route.issueId,
        context: route.context,
        state: getState(),
        catalog,
        loadOrder,
        api: getApi(),
        signal: controller.signal,
      });
      if (activeLoad !== controller || controller.signal.aborted) return;
      paint(decorateResult(result, { catalog, route }));
      if (result.contextStatus === 'stale' && route.context) {
        activeRoute = { ...route, context: null };
        onStaleContext(route);
      }
    } catch (error) {
      if (error?.name === 'AbortError' || activeLoad !== controller) return;
      paint({
        issue: null,
        source: 'unavailable',
        context: null,
        contextStatus: 'none',
        error,
      });
    } finally {
      if (activeLoad === controller) activeLoad = null;
    }
  }

  function cancel() {
    activeLoad?.abort();
    activeLoad = null;
    activeRoute = null;
    currentResult = null;
    savedReference = null;
    onReaderContext(null);
    otherGuides?.show(null);
    elements().retry.hidden = true;
    const nodes = elements();
    nodes.description.textContent = '';
    nodes.description.hidden = true;
    paintSummaryLink(nodes.summary, null);
  }

  function refreshReader() {
    if (!currentResult?.issue) return;
    const nodes = elements();
    const saved = currentSavedReference();
    const actionFocused = [nodes.markRead, nodes.editNote].includes(nodes.markRead.ownerDocument?.activeElement)
      && !nodes.savedActions.hidden;
    nodes.savedActions.hidden = !saved;
    nodes.markRead.textContent = saved && isRead(getState(), saved.issueId) ? 'Mark unread' : 'Mark read';
    nodes.editNote.textContent = saved && getState().notes[saved.issueId] ? 'Edit note' : 'Add note';
    for (const button of [nodes.markRead, nodes.editNote]) {
      button.setAttribute('aria-label', labelledName(button.textContent, currentResult.issue.title));
    }
    nodes.note.textContent = getState().notes[currentResult.issue.issueId] ?? '';
    nodes.note.hidden = !nodes.note.textContent;
    if (actionFocused && !saved) {
      nodes.heading.setAttribute('tabindex', '-1');
      nodes.heading.focus({ preventScroll: true });
    }
    nodes.context.textContent = issueContextText(currentResult.context, currentResult.issue.issueId);
    const focused = nodes.read.ownerDocument?.activeElement === nodes.read && nodes.read.getClientRects().length > 0;
    const { launchable } = readerPresentation(currentResult.issue, currentResult.source);
    const app = Boolean(appLinkFor(currentResult.issue));
    nodes.read.hidden = !launchable;
    nodes.read.textContent = readerAction(new Date(), { app });
    nodes.read.setAttribute('aria-label', readerName(currentResult.issue.title, new Date(), { app }));
    paintReadingOptions(launchable, app);
    if (focused && !launchable) {
      nodes.heading.setAttribute('tabindex', '-1');
      nodes.heading.focus({ preventScroll: true });
    }
  }

  // The bundled order names the reading list whose curated books a comic is collected in; a saved
  // list carries the order it was added from.
  function editionCatalogId(context) {
    if (context?.kind === 'order') return context.id;
    if (context?.kind === 'list') return getState().lists?.[context.id]?.catalogId ?? null;
    return null;
  }

  let options = null;

  function readingOptions() {
    if (!options) {
      const nodes = elements();
      options = createReadingOptions({
        el, root: nodes.readingOptions, toggle: nodes.readingOptionsToggle, list: nodes.readingOptionsList,
        onRead: (issue, event, choice) => {
          if (currentResult?.issue === issue) {
            onRead(issue, event, currentResult.source, event.currentTarget, choice);
          }
        },
        focusFallback: () => {
          nodes.heading.setAttribute('tabindex', '-1');
          nodes.heading.focus({ preventScroll: true });
        },
      });
    }
    return options;
  }

  function paintReadingOptions(launchable, app) {
    const issue = currentResult.issue;
    readingOptions().paint(issue, readingChoices(issue, editionCatalogId(currentResult.context), { launchable, app }));
  }

  function currentSavedReference() {
    if (currentResult?.source !== 'saved' || !savedReference) return null;
    const now = savedReaderIssue(getState(), currentResult.issue?.issueId);
    // Saved data is re-read into new objects after this view first paints: on every boot, when the
    // issue summary cleanup adopts the stored copy, and on a write from another tab. On a reload of a
    // saved comic's details that left Mark as read and Add note dead about 65ms after they appeared.
    // The same comic is followed to its new object; a different comic still withdraws them.
    if (now && now !== savedReference && comicIdentity(now) === comicIdentity(savedReference)) savedReference = now;
    return now === savedReference ? savedReference : null;
  }

  function wire() {
    const nodes = elements();
    for (const [button, action] of [[nodes.markRead, onToggleRead], [nodes.editNote, onEditNote]]) {
      button.addEventListener('click', async () => {
        const saved = currentSavedReference();
        const result = currentResult;
        if (!saved) return;
        await action(saved, () => currentResult === result && currentSavedReference() === saved);
        refreshReader();
      });
    }
    nodes.read.addEventListener('click', (event) => {
      if (currentResult?.issue) onRead(currentResult.issue, event, currentResult.source);
    });
    readingOptions().wire();
    nodes.retry.addEventListener('click', () => {
      if (activeLoad || !activeRoute || currentResult?.failure !== 'transient') return;
      return render(activeRoute, { retry: true });
    });
  }

  return {
    cancel,
    render,
    refreshReader,
    result: () => currentResult,
    wire,
  };
}

// #980: the phone layer shows this cover up to 320px wide, where the 300px portrait_uncanny image was
// stretched 1.6 to 2.6 times on the measured phones. That layer names Marvel's 500px detail image in a
// custom property, so the stylesheet that sizes the cover also picks its image. Desktop never loads
// that layer, so it keeps portrait_uncanny, as does any value other than detail.
export function issueCoverVariant(image) {
  const view = image?.ownerDocument?.defaultView;
  const named = view?.getComputedStyle?.(image)?.getPropertyValue('--issue-cover-variant').trim();
  return named === 'detail' ? 'detail' : 'portrait_uncanny';
}
