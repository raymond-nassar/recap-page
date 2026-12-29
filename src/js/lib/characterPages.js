// A character list can link the character's own page on Marvel.com, for a reader who wants a short
// introduction before starting (owner request, 2026-12-29). The addresses come from web search
// results and are never fetched by this project, so the check is on the address's shape alone: the
// two sections of Marvel.com the owner approved, one page in each, and nothing else.

const PAGE = /^https:\/\/www\.marvel\.com\/(?:characters|teams-and-groups)\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/in-comics)?$/;

// Ghost Rider names three riders. The cap keeps a row of buttons a row rather than a list.
export const CHARACTER_PAGES_MAX = 3;
export const CHARACTER_PAGE_NAME_MAX = 40;

function nameProblem(name) {
  return typeof name !== 'string' || !name || name !== name.trim()
    || name.length > CHARACTER_PAGE_NAME_MAX || /[\u2013\u2014]/.test(name);
}

// Returns why a record is refused, or null. Each entry is exactly a name and an address, so a page
// is never shown without the name its button says it is about.
export function characterPagesProblem(pages) {
  if (!Array.isArray(pages) || !pages.length || pages.length > CHARACTER_PAGES_MAX) {
    return `characterPages must list 1 to ${CHARACTER_PAGES_MAX} pages`;
  }
  const names = new Set();
  const urls = new Set();
  for (const page of pages) {
    if (!page || typeof page !== 'object' || Array.isArray(page)
      || Object.keys(page).some((key) => key !== 'name' && key !== 'url')) {
      return 'each character page must have exactly a name and a url';
    }
    if (nameProblem(page.name)) return 'a character page name must be short, trimmed text without dashes';
    if (typeof page.url !== 'string' || !PAGE.test(page.url)) {
      return 'a character page must be one Marvel.com character or team page';
    }
    if (names.has(page.name) || urls.has(page.url)) return 'a character page is listed twice';
    names.add(page.name);
    urls.add(page.url);
  }
  return null;
}

// The catalog's reading: a malformed record costs only its links, never the list.
export function characterPagesOf(list) {
  const pages = list?.characterPages;
  if (characterPagesProblem(pages)) return [];
  return pages.map(({ name, url }) => ({ name, url }));
}
