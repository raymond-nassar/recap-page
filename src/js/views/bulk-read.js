import { isRead } from '../lib/model.js';
import { canonicalReaderValue } from '../lib/listHistory.js';
import { KEY } from '../storage.js';

const NOTICE = 'bulk-read';

function listScope(state, id) {
  const list = state.lists[id];
  return list ? JSON.stringify([list.id, list.created, list.catalogId, list.itemIds]) : null;
}

function unreadIds(state, id) {
  return state.lists[id]?.itemIds.filter((issueId) => !isRead(state, issueId)) ?? [];
}

export function createBulkReadView({
  store, button, getListId, isCurrent, canSave, askConfirm, notify, clearNotice, reconcile, focusCurrentView, focusRetry,
}) {
  let pending = false;
  let undo = null;
  let settling = false;
  // Which of this owner's notices is on screen, so a Dismiss kept by an older notice can never
  // clear a newer one that has since taken the same key.
  let reported = 0;
  let shown = 0;

  function canWrite() {
    return !store.blocked && Boolean(store.storage) && canSave();
  }

  function holds(record) {
    return !store.blocked && store.seenToken === record.token
      && listScope(store.state, record.id) === record.scope;
  }

  function ended(record) {
    return `You can no longer undo marking all comics read in \u201c${record.name}\u201d. You can still mark comics unread in Full Reading List.`;
  }

  // Any later saved reading-data change ends the offer, including ones the reader did not make
  // here, such as opening another list or comic details arriving in the background. Ending it
  // silently made Undo vanish with no explanation (#957), so the ending is reported once, without
  // scrolling the page, and the record is cleared first so later paints cannot report it again.
  function withdraw() {
    const record = undo;
    undo = null;
    const focused = document.activeElement;
    report(ended(record), 'warn', null, { passive: true });
    if (focused && !focused.isConnected) focusCurrentView();
  }

  function render() {
    const control = button();
    control.disabled = !canWrite() || unreadIds(store.state, getListId()).length === 0;
    control.setAttribute('aria-disabled', String(pending || control.disabled));
    if (undo && !settling && !holds(undo)) withdraw();
  }

  function endUndo(record) {
    if (undo !== record) return;
    undo = null;
    report(ended(record), 'warn');
    focusCurrentView();
  }

  // An active offer's second control ends Undo rather than only closing the message, so it says
  // so. Every other notice gets a Dismiss that closes only itself and leaves any offer alone.
  function report(message, kind = 'error', action = null, { passive = false, end = null } = {}) {
    const id = ++reported;
    shown = id;
    notify('#app-report', message, kind, NOTICE, action, end
      ? { label: 'End undo', onClick: () => endUndo(end) }
      : {
        label: 'Dismiss',
        onClick: () => {
          if (shown === id) {
            shown = 0;
            clearNotice(NOTICE);
          }
          focusCurrentView();
        },
      }, { passive });
  }

  function save(updater) {
    const state = store.update(updater);
    if (!store.lastUpdateOk) return { ok: false, storeReported: !store.saveUncertain, error: store.lastError };
    let error;
    try {
      if (canonicalReaderValue(store.storage.getItem(KEY), state, store.seenToken)) return { ok: true, state };
      error = 'Saved progress did not match the requested change. The outcome could not be verified. Review your saved progress before trying again.';
    } catch {
      error = 'We couldn\'t confirm whether your progress was saved. Review your saved progress before trying again.';
    }
    // load() does not emit onChange. Repaint the adopted value or recovery state, not the
    // optimistic result that update() displayed before this verification failed.
    store.load();
    store.lastUpdateOk = false;
    reconcile();
    return { ok: false, error };
  }

  function offer(record, failed = false, error = null) {
    report(failed
      ? (error ?? 'Undo could not be saved. You can try again while your reading data is unchanged.')
      : `Marked ${record.ids.length} comic${record.ids.length === 1 ? '' : 's'} read in ${record.name}. Undo is available until your next saved reading-data change.`,
    failed ? 'error' : 'ok', {
      label: failed ? 'Try Undo again' : 'Undo mark all read',
      onClick: () => undoRead(record),
    }, { end: record });
  }

  function undoRead(record) {
    if (undo !== record || !holds(record)) {
      // A kept reference to an older offer must not end a newer one it never belonged to.
      if (undo && undo !== record) return;
      undo = null;
      report('That bulk change can no longer be undone. You can mark individual comics unread in the full Reading List.');
      focusCurrentView();
      return;
    }
    settling = true;
    let result;
    try {
      result = save((state) => {
        const read = { ...state.read };
        for (const id of record.ids) delete read[id];
        return { ...state, read };
      });
    } finally {
      settling = false;
    }
    if (!result.ok) {
      const retry = holds(record);
      if (retry) offer(record, true, result.error);
      else {
        undo = null;
        // A Store refusal wrote nothing; anything else could not be verified either way.
        report(result.storeReported
          ? `Undo could not be saved for \u201c${record.name}\u201d. You can no longer undo that Mark all read action.`
          : `We couldn't confirm whether Undo was saved for \u201c${record.name}\u201d. Undo is no longer available, so check your reading progress before making more changes.`);
      }
      render();
      if (retry) focusRetry();
      else focusCurrentView();
      return;
    }
    undo = null;
    report(`Undid marking ${record.ids.length} issue${record.ids.length === 1 ? '' : 's'} read in ${record.name}.`, 'ok');
    render();
    focusCurrentView();
  }

  async function markAllRead() {
    if (pending) return;
    const id = getListId();
    const state = store.state;
    const list = state.lists[id];
    const ids = unreadIds(state, id);
    if (!isCurrent() || !list || !canWrite() || !ids.length) {
      report('There are no unread comics to mark, or saving is paused. Review the current Reading List.');
      return;
    }
    const scope = listScope(state, id);
    pending = true;
    render();
    try {
      const yes = await askConfirm({
        title: `Mark all comics in \u201c${list.name}\u201d as read?`,
        body: `This marks ${ids.length} unread comic${ids.length === 1 ? '' : 's'} as read. Read progress is shared with every list containing those comics.`,
        confirmLabel: 'Mark all read',
      });
      if (!yes) return;
      if (!isCurrent() || getListId() !== id || !canWrite()
        || listScope(store.state, id) !== scope
        || JSON.stringify(unreadIds(store.state, id)) !== JSON.stringify(ids)) {
        report('The Reading List or its progress changed while the question was open. Review it and choose Mark all read again.');
        return;
      }
      const at = Date.now();
      const result = save((current) => {
        const read = { ...current.read };
        for (const issueId of ids) read[issueId] = at;
        return { ...current, read };
      });
      if (!result.ok) {
        report(result.storeReported ? 'No comics were marked read.' : result.error);
        return;
      }
      undo = { id, scope, ids, name: list.name, token: store.seenToken };
      offer(undo);
    } finally {
      pending = false;
      render();
      const control = button();
      if (isCurrent() && (document.activeElement === document.body
        || (document.activeElement === control && control.disabled))) {
        if (!control.disabled && control.checkVisibility()) control.focus();
        else focusCurrentView();
      }
    }
  }

  return { markAllRead, render };
}
