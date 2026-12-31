import {
  catalogGapLabels,
  collectionsLabel,
  depthLabel,
  readingTimeLabel,
} from '../lib/catalog.js';
import { labelledName } from '../lib/accname.js';
import { isRead, mainEventIds } from '../lib/model.js';
import { formatRoute, isPlainNavigation } from '../lib/route.js';
import { isIosApp } from '../lib/platform.js';
import { addContent, characterPageButtons, visitButton } from './shared/catalog-presentation.js';
import { uiIcon } from '../lib/uiIcon.js';
import { editionRelations } from '../lib/collectedEditions.js';
import {
  collectedEditionCredit, collectedEditionLabels,
} from './shared/collected-editions.js';
import { gcdDetailsCredit, hasGcdDetails } from './shared/details-credit.js';
import { tieInRatingCredit, tieInRatingLabels } from './shared/tie-in-ratings.js';
import { hasTieInRatings } from '../lib/tieInRatings.js';
import { offlineActionLabel, offlineStatusText } from './shared/offline-status.js';
import { SECTIONAL_GUIDE_COPY, previewRelatedGuideSteps, sectionalReadingRows } from '../lib/sectionalGuide.js';
import { sectionalStepRows } from './shared/sectional-reading.js';
import { eventBookRows, eventOrderControls, eventReadingLayout } from './shared/event-reading-order.js';

const ADD_TEXT = 'Add to library';
const OPEN_TEXT = 'Open list';

export function createPreviewView({
  isIos = isIosApp(),
  captureFocus,
  comparison,
  createIcon = uiIcon,
  el,
  elements,
  getState,
  isInLibrary,
  issueFocusAnchor,
  loadOrder,
  offlineContent,
  onAbandonCopy,
  onAdd,
  onAddCopy,
  onClose,
  onFollowSectional,
  onIssueLoadFailure,
  onOpen,
  paintCover,
  paintCreditedCover = null,
  presentation,
  restoreFocus,
}) {
  const justAdded = new Set();
  let loadToken = null;
  let previewList = null;
  let previewSession = null;
  let offlineState = null;
  let offlineController = null;
  let offlineControls = null;
  let lifecycleToken = {};

  const isCurrent = (session) => session?.token === lifecycleToken;

  function invalidate() {
    if (previewSession) onAbandonCopy?.(previewSession.list);
    offlineController?.abort();
    offlineController = null;
    offlineState = null;
    offlineControls = null;
    lifecycleToken = {};
    loadToken = null;
    previewList = null;
    previewSession = null;
    comparison?.set(null);
    justAdded.clear();
  }

  async function notifyClose(session) {
    if (!isCurrent(session)) return;
    const { lists, listOrder } = getState();
    const changed = session.lists !== lists || session.listOrder !== listOrder;
    if (session.notified && !changed) return;
    session.lists = lists;
    session.listOrder = listOrder;
    session.notified = true;
    const notificationToken = {};
    session.notificationToken = notificationToken;
    await onClose(session.list, {
      changed,
      isCurrent: () => {
        if (!isCurrent(session) || session.notificationToken !== notificationToken) return false;
        const current = getState();
        return current.lists === lists && current.listOrder === listOrder;
      },
    });
  }

  function addButton(list) {
    const inLibrary = isInLibrary(list.id);
    if (inLibrary) {
      // UX-12 (#830): once the list is saved, opening it is the next step, so it is the one primary
      // action and names where it goes, rather than a secondary "Open" beside the offline action.
      return el('a', {
        href: formatRoute({ view: 'read', listId: inLibrary.id }),
        class: 'btn',
        'aria-label': labelledName(OPEN_TEXT, list.name),
        dataset: { key: list.id, act: 'main' },
        onclick: (event) => {
          if (!isPlainNavigation(event)) return;
          event?.preventDefault();
          if (isCurrent(previewSession)) return onOpen(list, inLibrary, previewSession.mainEventOnly);
        },
      }, OPEN_TEXT);
    }
    return el('button', {
      type: 'button',
      class: 'btn',
      'aria-label': labelledName(ADD_TEXT, list.name),
      dataset: { key: list.id, act: 'main' },
      onclick: (event) => add(list, event.currentTarget),
    }, addContent(ADD_TEXT, createIcon));
  }

  function addControls(list) {
    const saved = isInLibrary(list.id);
    if (!saved) return [addButton(list)];
    const session = previewSession;
    const copy = session?.copyId ? getState().lists[session.copyId] : null;
    const copyAction = session?.missing && onAddCopy
      ? copy
        ? el('a', {
          href: formatRoute({ view: 'read', listId: copy.id }),
          class: 'btn btn-g',
          'aria-label': labelledName('Open updated copy', list.name),
          dataset: { key: list.id, act: 'open-copy' },
          onclick: (event) => {
            if (!isPlainNavigation(event)) return;
            event?.preventDefault();
            if (isCurrent(session)) return onOpen(list, copy);
          },
        }, 'Open updated copy')
        : el('button', {
          type: 'button',
          class: 'btn btn-g',
          disabled: Boolean(session.copyPending),
          'aria-label': labelledName('Add updated copy', list.name),
          dataset: { key: list.id, act: 'add-copy' },
          onclick: (event) => addCopy(list, event.currentTarget),
        }, 'Add updated copy')
      : null;
    // UX-12 (#830): a reader who has just added the list sees that it was added, and how many comics it
    // holds, until Preview closes rather than for a second and a half. It is a status inside the dialog
    // because the page's announcer is behind the modal: measured in Edge 156, the announcer is absent
    // from the accessibility tree while Preview is open, so the import's own announcement is not heard.
    const count = saved.itemIds?.length ?? 0;
    const copyCount = copy?.itemIds?.length ?? 0;
    return [addButton(list), copyAction, copy
      ? el('span', { class: 'rail-hint preview-added', role: 'status', text: `Added updated copy: ${copyCount} comic${copyCount === 1 ? '' : 's'}.` })
      : justAdded.has(list.id)
        ? el('span', { class: 'rail-hint preview-added', role: 'status', text: `Added to your Library: ${count} comic${count === 1 ? '' : 's'}.` })
        : el('span', { class: 'rail-hint', role: 'status', text: 'In library' })].filter(Boolean);
  }

  function syncOffline() {
    if (!offlineControls) return;
    const { action, cancel, status } = offlineControls;
    const state = offlineState?.state || 'idle';
    const label = offlineActionLabel(offlineState);
    action.textContent = label;
    action.setAttribute('aria-label', labelledName(label, previewList.name));
    action.dataset.state = state;
    action.disabled = state === 'checking' || state === 'preparing' || state === 'unsupported';
    cancel.hidden = state !== 'preparing';
    cancel.disabled = Boolean(offlineState?.cancelling);
    cancel.textContent = offlineState?.cancelling ? 'Cancelling...' : 'Cancel';
    status.textContent = offlineStatusText(offlineState, { isIos });
  }

  function createOfflineControls(list) {
    if (!elements().offline) return;
    offlineState = { state: 'checking' };
    const action = el('button', {
      type: 'button',
      class: 'btn btn-g',
      dataset: { act: 'offline' },
      onclick: () => { void prepareOffline(list); },
    });
    const cancel = el('button', {
      type: 'button',
      class: 'btn btn-g',
      hidden: true,
      onclick: cancelOffline,
    }, 'Cancel');
    const status = el('span', {
      class: 'rail-hint',
      role: 'status',
      'aria-live': 'polite',
    });
    offlineControls = { action, cancel, status };
    syncOffline();
    return [action, cancel, status];
  }

  function cancelOffline() {
    if (!offlineController || offlineState?.state !== 'preparing' || offlineState.cancelling) return;
    offlineState = { ...offlineState, cancelling: true };
    offlineController.abort();
    syncOffline();
  }

  async function checkOffline(list, session) {
    if (!offlineContent?.readiness || !offlineControls) {
      offlineState = {
        state: 'unsupported',
        error: `Offline preparation is not available in ${isIos ? 'this app' : 'this browser'}.`,
      };
      syncOffline();
      return;
    }
    const controller = new AbortController();
    offlineController = controller;
    let result;
    try {
      result = await offlineContent.readiness(list.id, { signal: controller.signal });
    } catch (error) {
      result = { ok: false, state: 'failed', error: error.message };
    }
    if (!isCurrent(session) || session.closed || offlineController !== controller) return;
    offlineController = null;
    offlineState = result;
    syncOffline();
  }

  async function prepareOffline(list) {
    const session = previewSession;
    if (!offlineContent?.prepare || !isCurrent(session) || session.closed
      || offlineController || offlineState?.state === 'preparing'
      || offlineState?.state === 'checking' || offlineState?.state === 'unsupported') return;
    const controller = new AbortController();
    offlineController = controller;
    offlineState = { state: 'preparing', progress: null };
    syncOffline();
    let result;
    try {
      result = await offlineContent.prepare(list.id, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!isCurrent(session) || session.closed || offlineController !== controller) return;
          offlineState = { state: 'preparing', progress };
          syncOffline();
        },
      });
    } catch (error) {
      result = { ok: false, state: 'failed', error: error.message };
    }
    if (!isCurrent(session) || session.closed || offlineController !== controller) return;
    offlineController = null;
    offlineState = result;
    syncOffline();
  }

  function syncAdd() {
    const nodes = elements();
    if (!previewList || !nodes.dialog.open) return;
    paintAdd(previewList);
  }

  function paintAdd(list) {
    const nodes = elements();
    const [primary, ...secondary] = addControls(list);
    const secondaryIsHeld = nodes.secondary.parentElement === nodes.add;
    nodes.add.replaceChildren(primary, ...(secondaryIsHeld ? [nodes.secondary] : []));
    nodes.secondary.replaceChildren(...secondary);
  }

  function returnFocus(held, fallback) {
    if (document.activeElement !== document.body) return;
    restoreFocus(held, { primary: 'main', fallback });
  }

  async function add(list, button) {
    const session = previewSession;
    if (!isCurrent(session) || session.closed) return;
    const nodes = elements();
    const held = captureFocus(nodes.dialog);
    justAdded.add(list.id);
    const listId = await onAdd(list, button, session.mainEventOnly);
    if (!isCurrent(session)) return;
    if (!listId) {
      justAdded.delete(list.id);
      if (!session.closed) {
        syncAdd();
        returnFocus(held);
      }
      return;
    }
    if (session.closed) {
      justAdded.delete(list.id);
      await notifyClose(session);
      return;
    }
    syncAdd();
    returnFocus(held);
  }

  async function addCopy(list, button) {
    const session = previewSession;
    if (!isCurrent(session) || session.closed || session.copyPending || !session.missing
      || !isInLibrary(list.id)) return;
    const held = captureFocus(elements().secondary);
    session.copyPending = true;
    button.disabled = true;
    const listId = await onAddCopy(list, button, {
      isCurrent: () => isCurrent(session) && !session.closed, mainEventOnly: session.mainEventOnly,
    });
    session.copyPending = false;
    if (!isCurrent(session)) return;
    if (session.closed) {
      if (listId) await notifyClose(session);
      return;
    }
    if (listId) session.copyId = listId;
    syncAdd();
    returnFocus(held, () => elements().secondary.querySelector(`[data-act="${listId ? 'open-copy' : 'add-copy'}"]`));
  }

  function paint(list) {
    const nodes = elements();
    previewList = list;
    nodes.heading.textContent = list.name;
    nodes.meta.textContent = [
      `${list.count} comic${list.count === 1 ? '' : 's'}`,
      ...catalogGapLabels(list),
      collectionsLabel(list),
      readingTimeLabel(list.count),
      depthLabel(list.depth),
    ].filter(Boolean).join(' · ');
    nodes.description.textContent = list.description || '';
    nodes.description.hidden = !list.description;
    const source = [
      presentation.readingNote?.(list),
      presentation.attributionLine(list),
      presentation.criticCredit?.(list),
      ...(list.universeIds?.length ? presentation.listUniverseLines(list) : []),
    ].filter(Boolean);
    nodes.source.replaceChildren(...source);
    const visit = [visitButton(el, list, createIcon), ...characterPageButtons(el, list, createIcon)].filter(Boolean);
    if (nodes.visit) {
      nodes.visit.replaceChildren(...visit);
      nodes.visit.hidden = !visit.length;
    }
    if (nodes.about) nodes.about.hidden = !list.description && !source.length;
    paintAdd(list);
    const offline = elements().offline;
    if (offline) {
      const [action, cancel, status] = createOfflineControls(list);
      offline.replaceChildren(action, cancel);
      // #830: the status reads just above the held actions, so it scrolls with the list.
      elements().offlineStatus?.replaceChildren(status);
    }
  }

  async function loadIssues(list, { position, preparedOrder } = {}) {
    const nodes = elements();
    nodes.body.replaceChildren(el('p', { class: 'rail-hint', text: 'Loading the comic list…' }));
    const token = {};
    loadToken = token;
    try {
      const order = preparedOrder ?? await loadOrder(list.file);
      if (loadToken !== token) return;
      const sectional = sectionalReadingRows(list.sectionalPart ?? list.readElsewherePart ?? list.relatedGuidePart, order.items);
      const eventLayout = eventReadingLayout(list.id, order.items);
      if ((list.sectionalPart && !sectional)
        || (position !== undefined && (!(sectional || eventLayout) || position > order.items.length))) {
        nodes.body.replaceChildren(el('p', { class: 'rail-hint', role: 'status', text: SECTIONAL_GUIDE_COPY.linkFailed }));
        return;
      }
      const saved = isInLibrary(list.id);
      const savedIds = Array.isArray(saved?.itemIds) ? new Set(saved.itemIds.map(String)) : null;
      const missing = savedIds ? order.items.filter((item) => !savedIds.has(String(item.issueId))).length : 0;
      previewSession.missing = missing;
      const held = captureFocus(nodes.dialog);
      syncAdd();
      returnFocus(held);
      const notice = missing ? [el('p', {
        class: 'rail-hint preview-saved-difference',
        role: 'status',
        text: `Your saved list is missing ${missing} comic${missing === 1 ? '' : 's'} shown here. `
          + 'Add an updated copy to keep both lists. The copy shares saved comic details, read progress, comic notes and ratings, '
          + "but not the saved list's order, list note, skipped comics, customized editions, completion date or enjoyment choice.",
      })] : [];
      // Read state is the shared one, so a comic read in another list, or at another of its
      // positions here, shows as read at every occurrence. The summary counts rows, repeats included,
      // so its total matches the numbered list beneath it.
      const readState = getState();
      const readHere = (item) => Boolean(readState?.read) && isRead(readState, item.issueId);
      const core = mainEventIds(list.id, order.items.map((item) => item.issueId));
      const session = previewSession;
      const toggle = core && el('button', {
        type: 'button', class: 'btn btn-g event-focus', text: 'Main event only',
        onclick: () => {
          if (loadToken !== token) return;
          session.mainEventOnly = !session.mainEventOnly;
          show('issue');
          toggle.focus();
        },
      });
      // A book link points into the full guide, including positions hidden by focus.
      if (toggle) session.mainEventOnly ??= position === undefined && saved?.mainEventOnly === true;
      const cover = (item, credit) => {
        if (!paintCover) return [];
        const img = el('img', { class: 'preview-cov-i', alt: '', loading: 'lazy', decoding: 'async' });
        const fallback = el('span', { class: 'preview-cov-f cover-fallback' });
        if (paintCreditedCover) paintCreditedCover(img, fallback, credit, item, 'portrait_incredible');
        else paintCover(img, fallback, item, 'portrait_incredible');
        return [el('span', { class: 'preview-cov', 'aria-hidden': true }, [img, fallback])];
      };
      // The cover is hidden from assistive technology, so its Comic Vine link sits with the title
      // rather than inside it, where it would be neither announced nor reachable.
      const coverCredit = () => (paintCreditedCover
        ? el('a', { class: 'cover-credit', target: '_blank', rel: 'noopener noreferrer', hidden: true })
        : null);
      const readMark = (item) => (readHere(item)
        ? [el('span', { class: 'preview-read' }, [el('span', { 'aria-hidden': true, text: '\u2713' }), ' Read'])]
        : []);
      const issueRow = (item, index) => {
        const credit = coverCredit();
        return el('li', sectional || eventLayout ? { dataset: { sectionalPosition: index } } : {}, [
          el('span', { class: 'pn', text: String(index) }),
          ...cover(item, credit),
          el('div', { class: 'preview-issue-info' }, [issueFocusAnchor(item, {
            context: { kind: 'order', id: list.id },
            surface: 'preview',
            className: 'preview-issue-link',
            children: item.title || 'Untitled comic',
          }), ...readMark(item), tieInRatingLabels(el, list.id, item), collectedEditionLabels(el, list.id, item),
          ...(credit ? [credit] : [])]),
        ]);
      };
      const credit = order.items.some((item) => editionRelations(list.id, item).length)
        ? [collectedEditionCredit(el)] : [];
      if (hasGcdDetails(order.items)) credit.push(gcdDetailsCredit(el));
      if (hasTieInRatings(list.id, order.items)) credit.push(tieInRatingCredit(el));
      const relatedSteps = previewRelatedGuideSteps(list.id);
      const related = relatedSteps.length
        ? [el('ul', { class: 'preview-list' }, sectionalStepRows(el, relatedSteps, {
          className: 'preview-group', guideId: list.id, onFollow: onFollowSectional,
        }))]
        : [];
      function show(mode, at, holdMode = false) {
        if (loadToken !== token) return false;
        const visible = core && session.mainEventOnly
          ? order.items.filter((item) => core.includes(item.issueId)) : order.items;
        if (toggle) {
          toggle.setAttribute('aria-pressed', String(session.mainEventOnly));
          nodes.heading.textContent = session.mainEventOnly ? list.groupName || list.name.replace(/: Event and tie-ins$/, '') : list.name;
          nodes.meta.textContent = [`${visible.length} comics${session.mainEventOnly ? '' : ' with tie-ins'}`,
            ...catalogGapLabels(list)].join(' · ');
        }
        const readCount = visible.filter(readHere).length;
        const readSummary = readCount
          ? [el('p', { class: 'preview-read-summary', text: `${readCount} of ${visible.length} read` })] : [];
        let rows;
        if (mode === 'book') {
          rows = eventBookRows(el, eventLayout, order.items, {
            catalogId: list.id, heading: 'h4', groupClass: 'preview-group', issueRow,
            openPosition: (target) => show('issue', target),
          });
        } else {
          rows = [];
          let shown = null;
          const addSteps = (steps = []) => rows.push(...sectionalStepRows(el, steps, {
            className: 'preview-group', heading: 'h4', guideId: list.id, onFollow: onFollowSectional,
          }));
          visible.forEach((item, index) => {
            if (sectional) addSteps(sectional.before.get(item.issueId));
            const edition = typeof item.collectedIn === 'string' ? item.collectedIn || null : null;
            if (edition !== shown) {
              shown = edition;
              rows.push(el('li', { class: 'preview-group' }, [el('h4', { text: edition || 'Individual comics' })]));
            }
            rows.push(issueRow(item, index + 1));
          });
          if (sectional) addSteps(sectional.after);
        }
        const controls = eventLayout && !session.mainEventOnly ? [eventOrderControls(el, mode, (chosen) => show(chosen, undefined, true), 'event-order-preview')] : [];
        nodes.body.replaceChildren(...notice, ...credit, ...related, ...controls, ...(toggle ? [toggle] : []), ...readSummary, el('ol', { class: 'preview-list' }, rows));
        if (at !== undefined) nodes.body.querySelector(`[data-sectional-position="${at}"] a`)?.focus();
        else if (holdMode) nodes.body.querySelector('[data-act="event-order"]')?.focus();
        return true;
      }
      show('issue', position);
      return order;
    } catch (error) {
      if (loadToken !== token) return;
      await onIssueLoadFailure({
        error,
        list,
        isCurrent: () => loadToken === token,
        retry: () => {
          if (loadToken === token) return startIssues(previewSession, { position });
        },
      });
    }
  }

  function startIssues(session, options) {
    session.orderPending = true;
    session.orderReady = loadIssues(session.list, options).finally(() => {
      session.orderPending = false;
    });
    return session.orderReady;
  }

  async function open(list, options) {
    invalidate();
    const state = getState();
    previewSession = {
      token: lifecycleToken,
      list,
      lists: state.lists,
      listOrder: state.listOrder,
      closed: false,
      notified: false,
      notificationToken: null,
    };
    const nodes = elements();
    if (nodes.about) nodes.about.open = false;
    nodes.paths.replaceChildren();
    nodes.paths.hidden = true;
    paint(list);
    nodes.dialog.showModal();
    void checkOffline(list, previewSession);
    const session = previewSession;
    const ready = startIssues(session, options);
    comparison?.set(list, (retry) => retry && !session.orderPending
      ? startIssues(session, { position: options?.position })
      : session.orderReady);
    await ready;
  }

  function wire() {
    const nodes = elements();
    nodes.close.addEventListener('click', () => nodes.dialog.close());
    nodes.dialog.addEventListener('click', (event) => {
      if (event.target !== nodes.dialog) return;
      const bounds = nodes.dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right
        || event.clientY < bounds.top || event.clientY > bounds.bottom) nodes.dialog.close();
    });
    nodes.dialog.addEventListener('close', async () => {
      if (nodes.dialog.open) return;
      const session = previewSession;
      previewSession = null;
      previewList = null;
      loadToken = null;
      comparison?.set(null);
      offlineController?.abort();
      offlineController = null;
      offlineState = null;
      offlineControls = null;
      justAdded.clear();
      if (session) {
        session.closed = true;
        onAbandonCopy?.(session.list);
      }
      await notifyClose(session);
    });
  }

  return {
    invalidate,
    open,
    currentList: () => previewList,
    syncAdd,
    wire,
  };
}
