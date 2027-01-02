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

  function shelfRow(list, state, read, total, deferred) {
    const count = total ? `${read} of ${total} read${deferred ? ` · ${deferred} skipped` : ''}` : '';
    const status = !total ? 'No comics yet'
      : deferred && read + deferred === total ? 'Only skipped issues left' : '';
    return {
      label: shownName([list.name, list.description, status, count], 'Open this list'),
      children: [
        ...(total ? [cover(list, state, [0])] : []),
        el('span', { class: 'yours-name', text: list.name }),
        ...story(list),
        ...(status ? [' ', el('span', { class: 'shelf-status', text: status })] : []),
        ...(count ? [' ', el('span', { class: 'yours-count', text: count })] : []),
      ],
    };
  }

  // A whole percent for Home's cards. It is rounded, except that a list with anything read never
  // shows 0% and a list with anything left never shows 100%, so the figure cannot claim either end
  // early. An empty list has nothing to divide by and shows 0%.
  function wholeShare(read, total) {
    if (!total) return '0%';
    const share = Math.round((read / total) * 100);
    return `${read && !share ? 1 : read < total && share === 100 ? 99 : share}%`;
  }

  // The owner's Home card (2027-01-01): covers, title, a thin bar and the percent, nothing more.
  function compactCard(list, state, read, total) {
    const share = wholeShare(read, total);
    return {
      label: shownName([list.name, share], 'Open this list'),
      children: [
        cover(list, state, [0, 1, 2]),
        el('span', { class: 'yours-name', text: list.name }),
        ' ',
        bar(read, total),
        el('span', { class: 'yours-count', text: share }),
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
      label: shownName([list.name, list.description, count, badge, detail],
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
        ? shelfRow(list, state, read, total, deferred)
        : options.compact ? compactCard(list, state, read, total)
          : tile(list, state, read, total, deferred, options);
      return el('li', {}, el('a', {
        class: options.shelf ? 'shelf-row' : null,
        href: formatRoute({ view: 'read', listId: id }),
        'aria-label': row.label,
        onclick: (event) => {
          if (!isPlainNavigation(event)) return;
          event?.preventDefault();
          openList(id);
        },
      }, row.children));
    });
  }

  function writeSummary(section, state, ids, options) {
    const head = section.querySelector('.sec-h');
    const note = options.shelf ? section.querySelector('details .sec-note')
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
    // Home's heading gives the count alone, as its cards give no state (owner, 2027-01-01).
    if (!options.compact) {
      if (summary.active) parts.push(`${summary.active} in progress`);
      if (summary.done) parts.push(`${summary.done} finished`);
      if (summary.unstarted) parts.push(`${summary.unstarted} not started`);
    }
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
