import {
  completionState,
  listProgress,
  orderStates,
  orderWord,
  deferredCount,
} from '../../lib/model.js';
import { shownName } from '../../lib/accname.js';
import { glanceShare } from '../../lib/progressGlance.js';
import { formatRoute, isPlainNavigation } from '../../lib/route.js';

export function createSavedListsPresenter({
  el,
  getState,
  openList,
  paintCover,
}) {
  function cover(list, state, indexes) {
    const cells = indexes.map((index) => {
      const issue = state.issues[list.itemIds[index]] ?? null;
      const img = el('img', { class: 'mosaic-i', alt: '', loading: 'lazy', decoding: 'async' });
      const fallback = el('span', { class: 'mosaic-f cover-fallback' });
      paintCover(img, fallback, issue, 'portrait_incredible');
      return el('span', { class: 'mosaic-c' }, [img, fallback]);
    });
    return el('span', { class: 'mosaic', 'aria-hidden': 'true' }, cells);
  }

  function bar(read, total) {
    return el('span', { class: 'pbar', 'aria-hidden': 'true' },
      el('i', { style: { width: glanceShare(read, total) } }));
  }

  function story(list) {
    return list.description ? [' ', el('span', { class: 'yours-story', text: list.description })] : [];
  }

  function shelfRow(list, state, read, total, deferred, shelf) {
    const library = shelf === 'library';
    const count = total ? `${read} of ${total} read${deferred ? ` · ${deferred} skipped` : ''}` : '';
    const status = !total ? 'No comics yet'
      : deferred && read + deferred === total ? 'Only skipped issues left'
        : library ? '' : read === total ? 'All comics read' : !read ? 'Not started' : '';
    return {
      label: shownName([list.name, status, count], 'Open this list'),
      children: [
        ...(total ? [cover(list, state, [0])] : []),
        el('span', { class: 'yours-name', text: list.name }),
        ...story(list),
        ...(status ? [' ', el('span', { class: 'shelf-status', text: status })] : []),
        ...(library && count ? [' ', el('span', { class: 'yours-count', text: count })] : []),
        ...(!library && !status ? [bar(read, total)] : []),
      ],
    };
  }

  function tile(list, state, read, total, deferred, options) {
    const count = `${read} / ${total}${deferred ? `. ${deferred} skipped` : ''}`;
    const status = options.status?.(state, list.id);
    const detail = options.detail?.(state, list.id);
    const stateKey = completionState(read, total);
    const badge = status === false ? null : status?.text ?? orderWord(stateKey);
    // White space between the pieces, which the tile's grid does not draw, keeps them separate words
    // for anything reading the tile's text, as the category cards do (#905).
    const children = [
      cover(list, state, [0, 1, 2]),
      el('span', { class: 'yours-name', text: list.name }),
      ...story(list),
      ' ',
      bar(read, total),
      el('span', { class: 'yours-count', text: count }),
      ' ',
      ...(badge === null ? [] : [el('span', {
        class: `badge${status ? ` ${status.className || ''}` : stateKey === 'done' ? ' badge-done' : stateKey === 'unstarted' ? ' badge-none' : ''}`,
        text: badge,
      })]),
      ...(detail ? [' ', el('span', { class: 'yours-detail', text: detail })] : []),
    ];
    return {
      label: shownName([list.name, count, badge, detail],
        `${read} of ${total} comic${total === 1 ? '' : 's'} read. Open this list`),
      children,
    };
  }

  function tiles(state, ids, options) {
    return ids.map((id) => {
      const list = state.lists[id];
      const { read, total } = listProgress(state, id);
      const deferred = deferredCount(state, id);
      const row = options.shelf
        ? shelfRow(list, state, read, total, deferred, options.shelf)
        : tile(list, state, read, total, deferred, options);
      return el('li', {}, el('a', {
        class: options.shelf ? 'shelf-row' : null,
        href: formatRoute({ view: 'read', listId: id }),
        'aria-label': row.label,
        ...(list.description ? { 'aria-description': list.description } : {}),
        onclick: (event) => {
          if (!isPlainNavigation(event)) return;
          event?.preventDefault();
          openList(id);
        },
      }, row.children));
    });
  }

  function writeSummary(section, state, ids, options) {
    if (options.shelf === 'home') return;
    const head = section.querySelector('.sec-h');
    const note = options.shelf === 'library' ? section.querySelector('details .sec-note')
      : head.querySelector('.sec-note')
      ?? head.appendChild(el('span', { class: 'sec-note' }));
    if (options.summary) {
      note.textContent = options.summary(state, ids);
      note.hidden = !note.textContent;
      return;
    }
    const summary = orderStates(ids.map((id) => listProgress(state, id)));
    // Counted in the app's own word for the thing (UX-25, #830).
    const parts = [`${summary.orders} ${summary.orders === 1 ? 'Reading List' : 'Reading Lists'}`];
    if (summary.active) parts.push(`${summary.active} in progress`);
    if (summary.done) parts.push(`${summary.done} finished`);
    if (summary.unstarted) parts.push(`${summary.unstarted} not started`);
    note.textContent = parts.join(' · ');
  }

  function render(section, results, options = {}) {
    const state = getState();
    const ids = options.ids ?? state.listOrder;
    section.hidden = ids.length === 0;
    if (section.hidden) return;
    writeSummary(section, state, ids, options);
    results.replaceChildren(...tiles(state, ids, options));
  }

  return { render };
}
