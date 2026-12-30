import { isExactGuideComic, otherGuidesForComic } from '../lib/guideDiscovery.js';
import { formatRoute, isPlainNavigation } from '../lib/route.js';

export function createOtherGuides({ el, getRoot, loadIndex, loadCatalog, isSaved, openPreview, browseHref }) {
  let root;
  let summary;
  let status;
  let results;
  let session = null;
  let request = null;

  function show(comic, currentGuideId) {
    const exact = isExactGuideComic(comic);
    if (!root) {
      if (!exact) return;
      root = getRoot();
      if (!root) return;
      summary = root.querySelector('summary');
      status = root.querySelector('[role="status"]');
      results = root.querySelector('.other-guide-results');
      root.addEventListener('toggle', onToggle);
    }
    request = null;
    session = exact ? { comic, currentGuideId } : null;
    root.open = false;
    root.hidden = !session;
    status.textContent = '';
    results.replaceChildren();
  }

  async function load({ refresh = false, opener = null, returnId = null, isCurrent = () => true } = {}) {
    if (!session || !root.open || request) return;
    const held = session;
    const token = {};
    request = token;
    const current = () => request === token && root.open && session === held && isCurrent();
    if (opener && root.ownerDocument.activeElement === opener) summary.focus();
    status.textContent = 'Looking for other guides.';
    status.classList.remove('visually-hidden');
    results.replaceChildren();
    try {
      const [index, catalog] = await Promise.all([loadIndex({ refresh }), loadCatalog({ refresh })]);
      if (!current()) return;
      const guides = otherGuidesForComic(held.comic, index, catalog, {
        currentGuideId: held.currentGuideId, isSaved,
      });
      if (guides.length) {
        const links = guides.map((guide) => el('a', {
          href: formatRoute({ view: 'new-to-comics', previewId: guide.id }),
          'aria-label': `Preview ${guide.name}`,
          onclick: (event) => {
            if (!isPlainNavigation(event)) return;
            event.preventDefault();
            openPreview(guide.id);
          },
        }, guide.name));
        results.replaceChildren(el('ul', {}, links.map((link) => el('li', {}, link))));
        status.classList.add('visually-hidden');
        status.textContent = guides.length === 1 ? '1 other guide found.' : `${guides.length} other guides found.`;
        if (returnId) {
          const target = links[guides.findIndex(({ id }) => id === returnId)] ?? summary;
          await new Promise((resolve) => requestAnimationFrame(resolve));
          if (current() && root.ownerDocument.activeElement === summary) target.focus();
        }
      } else {
        status.textContent = 'No other guides to preview for this comic. You can keep reading or browse for guides.';
        results.replaceChildren(el('a', { class: 'btn btn-g', href: browseHref }, 'Browse guides'));
      }
    } catch (error) {
      if (!current()) return;
      console.warn('Other guide lookup failed', error);
      status.textContent = "Couldn't find other guides right now.";
      results.replaceChildren(el('button', {
        type: 'button', class: 'btn btn-g',
        onclick: (event) => load({ refresh: true, opener: event.currentTarget }),
      }, 'Try again'));
    } finally {
      if (request === token) request = null;
    }
  }

  function onToggle() {
    if (!root.open) {
      request = null;
      return;
    }
    void load();
  }

  return {
    show,
    restore(id, isCurrent) {
      if (!session || !isCurrent()) return;
      root.open = true;
      summary.focus();
      return load({ returnId: id, isCurrent });
    },
  };
}
