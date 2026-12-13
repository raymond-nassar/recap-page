import { formatRoute } from '../../lib/route.js';

// Home's category definitions name their glyphs by the font codes they were first drawn from; the
// sprite names them by subject. Shared so a section's Explore link and its Home card cannot drift apart.
export const CATEGORY_ICONS = Object.freeze({
  E736: 'timeline',
  E77B: 'characters',
  E714: 'screen',
  E7BE: 'reader',
  E81C: 'ages',
  E8EC: 'story-types',
});

export function categoryIcon(icon) {
  return CATEGORY_ICONS[icon] ?? icon;
}

// The Explore link a page sits under, or null when the page belongs to no section of Home. A single
// universe sits under Universes and a publishing period under Marvel Ages, as their breadcrumbs say.
// Critic's Picks, Library links and Find a starting point are Home shortcuts with no Explore row,
// so Home stays their parent.
export function exploreSectionFor(view, { sections, periods = [] }) {
  if (sections.some(({ route }) => route === view)) return view;
  if (view === 'universe' && sections.some(({ route }) => route === 'universes')) return 'universes';
  if (periods.some(({ route }) => route === view) && sections.some(({ route }) => route === 'marvel-ages')) return 'marvel-ages';
  return null;
}

export function exploreItems({ el, createIcon, sections }) {
  return sections.map((category) => el('li', { dataset: { section: category.key } }, el('a', {
    href: formatRoute({ view: category.route }),
    class: 'ri',
    dataset: { view: category.route },
  }, [
    createIcon(categoryIcon(category.icon), 'gi'),
    el('span', { class: 'lbl', text: category.heading }),
  ])));
}

// The rows are built once, before navigation is wired, and only shown or hidden afterwards, so a row
// keeps the click handling every rail link gets. A section Home hides for having no Reading Lists is
// hidden here by the same rule.
export function showAvailableSections(list, available) {
  const keys = new Set(available.map(({ key }) => key));
  for (const item of list.children) item.hidden = !keys.has(item.dataset.section);
}
