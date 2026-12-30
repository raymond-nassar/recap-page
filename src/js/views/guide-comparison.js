import { InvalidGuideOrderError, compareGuideOrders } from '../lib/guideDiscovery.js';
import { foldName } from '../lib/nameIndex.js';

const MATCH_LIMIT = 10;
const COMIC_PAGE = 20;

function comicCount(count) {
  return count === 1 ? '1 comic' : `${count} comics`;
}

export function createGuideComparison({ el, getRoot, getDialog, loadCatalog, loadOrder, getState }) {
  let root;
  let dialog;
  let intro;
  let search;
  let choices;
  let searchStatus;
  let status;
  let actions;
  let result;
  let session = null;
  let pending = null;

  function set(list, getOrder) {
    if (!root) {
      if (!list) return;
      const host = getRoot();
      const modal = getDialog();
      if (!host || !modal) return;
      root = host;
      dialog = modal;
      intro = root.querySelector('.guide-compare-intro');
      search = root.querySelector('input');
      choices = root.querySelector('.guide-compare-choices');
      searchStatus = root.querySelector('.guide-compare-search-status');
      status = root.querySelector('[role="status"]:not(.guide-compare-search-status)');
      actions = root.querySelector('.guide-compare-actions');
      result = root.querySelector('.guide-compare-result');
      search.addEventListener('input', renderChoices);
      root.addEventListener('toggle', onToggle);
    }
    pending?.abort();
    pending = null;
    session = list ? { list, getOrder, catalog: null, result: null } : null;
    root.open = false;
    root.hidden = !session;
    search.value = '';
    intro.hidden = true;
    choices.replaceChildren();
    searchStatus.textContent = '';
    status.classList.remove('visually-hidden');
    status.textContent = '';
    actions.replaceChildren();
    result.replaceChildren();
  }

  function start() {
    pending?.abort();
    pending = new AbortController();
    return pending;
  }

  const current = (controller) => pending === controller && root.open && dialog.open;

  function retry(callback) {
    const button = el('button', { type: 'button', class: 'btn btn-g', onclick: callback }, 'Try again');
    actions.replaceChildren(button);
    return button;
  }

  function renderChoices() {
    if (!session?.catalog) return;
    const available = session.catalog;
    const words = foldName(search.value).split(' ').filter(Boolean);
    const related = session.list.group
      ? available.filter((guide) => guide.group === session.list.group) : [];
    const suggested = new Set(related.map(({ id }) => id));
    const matches = words.length
      ? available.filter(({ id, name }) => !suggested.has(id) && words.every((word) => foldName(name).includes(word)))
      : [];
    const matchesSuggested = words.length && related.some(({ name }) => words.every((word) => foldName(name).includes(word)));
    function group(heading, entries) {
      return [
        el('h3', { text: heading }),
        el('ul', {}, entries.map((guide) => el('li', {}, [
          el('span', { text: guide.name }),
          el('button', {
            class: 'btn btn-g', type: 'button', 'aria-label': `Compare with ${guide.name}`,
            onclick: (event) => compare(guide, { opener: event.currentTarget, moveFocus: event.detail === 0 }),
          }, 'Compare'),
        ]))),
      ];
    }
    choices.replaceChildren(
      ...(related.length ? group('Other versions of this guide', related) : []),
      ...(matches.length ? group('Matching guides', matches.slice(0, MATCH_LIMIT)) : []),
    );
    searchStatus.textContent = matches.length > MATCH_LIMIT
      ? 'Only the first 10 matches are shown. Add another word to narrow the list.'
      : words.length && !matches.length && !matchesSuggested ? 'No guides match that name. Try different words.' : '';
  }

  function comicGroup(title, comics, unread) {
    const count = el('p', { text: comicCount(comics.length) });
    const unreadCount = unread == null ? null : el('p', { text: `${unread} not marked read` });
    let detail = null;
    if (comics.length) {
      const list = el('ul');
      const more = el('button', {
        type: 'button', class: 'btn btn-g', 'aria-label': `Show more comics: ${title}`,
      }, 'Show more comics');
      const progress = el('p', { role: 'status' });
      let shown = 0;
      function appendPage(announce) {
        const rows = comics.slice(shown, shown + COMIC_PAGE)
          .map((comic) => el('li', { text: comic.title || 'Untitled comic' }));
        shown += rows.length;
        list.append(...rows);
        if (announce) progress.textContent = `Showing ${shown} of ${comics.length} comics.`;
        more.hidden = shown === comics.length;
        return rows[0];
      }
      detail = el('details', { class: 'setting-more' }, [el('summary', { text: 'Show comics' }), list, more, progress]);
      detail.addEventListener('toggle', () => {
        if (detail.open && shown === 0) appendPage(false);
      });
      more.addEventListener('click', () => {
        const first = appendPage(true);
        if (first) {
          first.setAttribute('tabindex', '-1');
          first.focus();
        }
      });
    }
    return el('div', {}, [el('h4', { text: title }), count, unreadCount, detail]);
  }

  function renderResult(firstGuide, secondGuide, comparison) {
    const { shared, firstOnly, secondOnly } = comparison;
    const heading = el('h3', { tabindex: '-1', text: 'Guide comparison' });
    const groups = shared.length || firstOnly.comics.length || secondOnly.comics.length
      ? [
        comicGroup('In both guides', shared),
        comicGroup(`Only in ${firstGuide.name}`, firstOnly.comics, firstOnly.unread),
        comicGroup(`Only in ${secondGuide.name}`, secondOnly.comics, secondOnly.unread),
      ] : [];
    const notes = [];
    for (const [guide, side] of [[firstGuide, firstOnly], [secondGuide, secondOnly]]) {
      if (side.hasGaps) notes.push(`We couldn't tell which comics some entries in ${guide.name} refer to, so they're not counted.`);
      if (side.hasLinkedSections) notes.push(`Comics that are only in sections linked from ${guide.name} aren't counted here.`);
    }
    if (!groups.length) notes.unshift('Neither guide has comics we can compare.');
    else if (!firstOnly.comics.length && !secondOnly.comics.length) notes.unshift('These guides include the same comics counted here.');
    result.replaceChildren(
      heading,
      el('p', { text: `${firstGuide.name} and ${secondGuide.name}` }),
      ...notes.map((text) => el('p', { text })),
      ...groups,
    );
    return heading;
  }

  async function compare(guide, { opener, moveFocus, retryOrder = false } = {}) {
    if (!session || !root.open || !dialog.open || session.selected === guide && pending) return;
    const held = session;
    const isRetry = actions.contains(opener);
    const controller = start();
    held.selected = guide;
    held.result = null;
    status.classList.remove('visually-hidden');
    status.textContent = 'Comparing guides.';
    if (isRetry && root.ownerDocument.activeElement === opener) root.querySelector('summary').focus();
    const focused = root.ownerDocument.activeElement;
    actions.replaceChildren();
    result.replaceChildren();
    let firstOrder;
    try {
      firstOrder = await held.getOrder(retryOrder);
      if (!current(controller)) return;
      if (!firstOrder) throw new Error('Preview order is unavailable');
      const secondOrder = await loadOrder(guide.file, { signal: controller.signal });
      if (!current(controller)) return;
      const state = getState();
      const comparison = compareGuideOrders(held.list, firstOrder, guide, secondOrder, state);
      held.result = { guide, firstOrder, secondOrder, read: state.read };
      const heading = renderResult(held.list, guide, comparison);
      status.classList.add('visually-hidden');
      status.textContent = 'Guide comparison';
      if (moveFocus && root.ownerDocument.activeElement === focused) {
        status.textContent = '';
        heading.focus();
      }
    } catch (error) {
      if (!current(controller)) return;
      console.warn('Guide comparison failed', error);
      status.textContent = "Couldn't compare these guides right now.";
      const retryFirst = !firstOrder || (error instanceof InvalidGuideOrderError && error.guideId === held.list.id);
      const button = retry((event) => compare(guide, {
        opener: event.currentTarget, moveFocus: event.detail === 0, retryOrder: retryFirst,
      }));
      if (moveFocus && root.ownerDocument.activeElement === focused) button.focus();
    } finally {
      if (pending === controller) pending = null;
    }
  }

  async function show({ refresh = false } = {}) {
    if (!session || pending || !root.open || !dialog.open) return;
    const held = session;
    if (held.catalog) {
      const state = getState();
      if (held.result && held.result.read !== state.read) {
        const { guide, firstOrder, secondOrder } = held.result;
        renderResult(held.list, guide, compareGuideOrders(held.list, firstOrder, guide, secondOrder, state));
        held.result.read = state.read;
      }
      return;
    }
    const controller = start();
    status.textContent = 'Loading guides.';
    actions.replaceChildren();
    try {
      const catalog = await loadCatalog({ refresh });
      if (!current(controller)) return;
      if (catalog.dropped || !catalog.lists.some(({ id }) => id === held.list.id)) {
        throw new Error('Comparison catalog is incomplete');
      }
      held.catalog = catalog.lists.filter(({ id }) => id !== held.list.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'en-US') || a.id.localeCompare(b.id, 'en-US'));
      intro.hidden = !held.catalog.length;
      status.textContent = held.catalog.length ? '' : "There isn't another guide to compare.";
      renderChoices();
    } catch (error) {
      if (!current(controller)) return;
      console.warn('Comparison catalog failed', error);
      status.textContent = "Couldn't load the guides for comparison.";
      retry((event) => {
        if (root.ownerDocument.activeElement === event.currentTarget) root.querySelector('summary').focus();
        return show({ refresh: true });
      });
    } finally {
      if (pending === controller) pending = null;
    }
  }

  function onToggle() {
    if (root.open) {
      void show();
    } else if (pending) {
      pending.abort();
      pending = null;
      status.textContent = '';
    }
  }
  return { set };
}
