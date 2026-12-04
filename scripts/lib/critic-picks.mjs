// Strict reading of scripts/data/critic-picks.json, the owner-approved record of which catalog lists
// a best-of page picked (owner decision Q60, 2026-12-03). The vendor run refuses a malformed file
// rather than dropping an entry, because a quietly missing credit looks exactly like a list nobody
// picked. Only the site, the page title, its address and the day it was read are recorded; none of
// the page's write-up is copied.

const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function exactString(value) {
  return typeof value === 'string' && value.length > 0 && value === value.trim();
}

function httpsPage(value) {
  if (!exactString(value)) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseCriticPicks(raw) {
  const errors = [];
  const pages = new Map();
  if (!isObject(raw) || !isObject(raw.pages) || !isObject(raw.lists)) {
    throw new Error('critic picks must have a pages object and a lists object');
  }
  const urls = new Set();
  for (const [key, page] of Object.entries(raw.pages)) {
    const at = (message) => errors.push(`page ${key}: ${message}`);
    if (!KEY.test(key)) at('key must be lowercase words joined by hyphens');
    if (!isObject(page)) {
      at('must be an object');
      continue;
    }
    if (!exactString(page.site)) at('site must be a trimmed, non-empty string');
    if (!exactString(page.title)) at('title must be a trimmed, non-empty string');
    if (/[\u2013\u2014]/.test(page.title ?? '')) at('title must not contain an em or en dash');
    if (!httpsPage(page.url)) at('url must be an https page');
    else if (urls.has(page.url)) at('url is already recorded under another key');
    else urls.add(page.url);
    if (!DAY.test(page.retrieved ?? '') || Number.isNaN(Date.parse(`${page.retrieved}T00:00:00Z`))) {
      at('retrieved must be a YYYY-MM-DD date');
    }
    pages.set(key, { site: page.site, title: page.title, url: page.url });
  }
  const used = new Set();
  const lists = new Map();
  for (const [id, keys] of Object.entries(raw.lists)) {
    const at = (message) => errors.push(`list ${id}: ${message}`);
    if (!Array.isArray(keys) || !keys.length) {
      at('must name at least one page');
      continue;
    }
    if (new Set(keys).size !== keys.length) at('names a page twice');
    const unknown = keys.filter((key) => !pages.has(key));
    if (unknown.length) at(`names unknown pages: ${unknown.join(', ')}`);
    for (const key of keys) used.add(key);
    lists.set(id, keys.filter((key) => pages.has(key)).map((key) => ({ ...pages.get(key) })));
  }
  const unused = [...pages.keys()].filter((key) => !used.has(key));
  if (unused.length) errors.push(`pages no list names: ${unused.join(', ')}`);
  if (errors.length) throw new Error(`critic picks are not valid:\n${errors.join('\n')}`);
  return lists;
}

// Every named list must exist in the catalog being written, so a renamed or retired list fails the
// run instead of losing its credit in silence.
export function applyCriticPicks(entries, picks) {
  const ids = new Set(entries.map((entry) => entry.id));
  const missing = [...picks.keys()].filter((id) => !ids.has(id));
  if (missing.length) throw new Error(`critic picks name lists the catalog does not have: ${missing.join(', ')}`);
  return entries.map((entry) => {
    const recommendedBy = picks.get(entry.id);
    if (!recommendedBy) return entry;
    // Beside the source credit it sits with on the page, and only on a picked list, so every other
    // entry keeps its exact bytes.
    return Object.fromEntries(Object.entries(entry).flatMap(([key, value]) => (key === 'source'
      ? [['recommendedBy', recommendedBy], [key, value]]
      : [[key, value]])));
  });
}
