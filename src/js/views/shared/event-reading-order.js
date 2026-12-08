import { eventReadingOrders, retainedEventReadingOrders } from '../../../data/eventReadingOrders.js';
import { READING_ORDERS } from '../../lib/readingOrderChoices.js';
import { formatRoute, isPlainNavigation } from '../../lib/route.js';

export function eventReadingLayout(catalogId, items) {
  if (!Object.hasOwn(eventReadingOrders, catalogId) || !Array.isArray(items)) return null;
  const retained = Object.hasOwn(retainedEventReadingOrders, catalogId) ? retainedEventReadingOrders[catalogId] : [];
  return [eventReadingOrders[catalogId], ...retained].find((layout) => layout.issueOrder.length === items.length
    && items.every(({ issueId }, index) => issueId === layout.issueOrder[index])) ?? null;
}

// A labelled native select, matching the app's other page-narrowing dropdowns. The two choices keep
// their published labels and order, and choosing the shown one again changes nothing.
export function eventOrderControls(el, mode, choose, id = 'event-order') {
  const select = el('select', {
    id,
    dataset: { act: 'event-order' },
    onchange: () => { if (select.value !== mode) choose(select.value); },
  }, Object.entries(READING_ORDERS).map(([order, { label }]) => el('option', {
    value: order, selected: mode === order, text: label,
  })));
  select.value = mode;
  return el('div', { class: 'rated-field filter-select order-select' }, [
    el('label', { for: id, text: 'Reading order' }),
    select,
  ]);
}

export function eventBookRows(el, layout, items, {
  catalogId, heading, groupClass, issueRow, openPosition, issueContext = null,
}) {
  const titleRow = (title, tag = heading) => el('li', { class: groupClass }, [el(tag, { text: title })]);
  // A retained layout numbers the comics of an older saved copy, so its positions no longer name
  // the same comics in the current guide's Preview. Measured on the 79-comic Road copy, 66 of 67
  // Preview addresses failed the reader: 23 opened a different comic and 43 fell past the end of
  // the current Preview. Its links address the comic itself instead.
  const current = layout === eventReadingOrders[catalogId];
  const positionLink = (position, label) => el('a', {
    href: current
      ? formatRoute({ view: 'new-to-comics', previewId: catalogId, previewPosition: position })
      : formatRoute({ view: 'issue', issueId: items[position - 1].issueId, context: issueContext }),
    dataset: { act: 'event-position', key: position },
    onclick: (event) => {
      if (!isPlainNavigation(event)) return;
      if (openPosition(position)) event.preventDefault();
    },
  }, label);
  const rows = [];
  for (const phase of layout.phases) {
    if (phase.title) rows.push(titleRow(phase.title));
    for (const { title, position, positions, references } of phase.steps) {
      if (title) rows.push(positions
        ? titleRow(title, phase.title ? (heading === 'h3' ? 'h4' : 'h5') : heading)
        : el('li', { class: `${groupClass} rail-hint`, text: title }));
      for (const index of positions ?? (position ? [position] : [])) {
        rows.push(issueRow(items[index - 1], index));
      }
      for (const index of references ?? []) {
        rows.push(el('li', { class: groupClass }, [positionLink(index, items[index - 1].title)]));
      }
    }
  }
  const links = layout.linked.map((position) => el('li', {}, [
    positionLink(position, `${position}. ${items[position - 1].title}`),
  ]));
  rows.push(el('li', { class: groupClass }, [
    el('details', { open: true }, [
      el('summary', { text: READING_ORDERS.issue.label }),
      el('ul', {}, links),
    ]),
  ]));
  return rows;
}
