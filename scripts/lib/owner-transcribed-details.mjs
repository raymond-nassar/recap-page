// Publication facts the owner transcribed from Marvel's comic catalog for comics the metadata
// provider answered 404 for (#1760). The approval covers nine named comics in two named orders and
// nothing wider, so every rule below is a refusal rather than a default: a record applies only to a
// listed order, only to an issue the cache recorded as refused, and only with the closed field set.
// A record the provider does answer would be silently shadowed, so that throws instead.
import { readFile } from 'node:fs/promises';

import { allowedCoverUrl, COVER_IMAGE_HOST, coverNamesItsImage } from '../../src/js/lib/coverHost.js';

const TOP_KEYS = ['note', 'source', 'sourceIssue', 'transcribedBy', 'received', 'orders', 'records'];
const RECORD_KEYS = ['issueId', 'seriesId', 'seriesName', 'onSale', 'pageCount', 'creators'];
const ROLES = new Set(['writer', 'penciler']);
const ON_SALE = /^\d{4}-\d{2}-\d{2}T00:00:00\+0000$/;

const sameKeys = (value, keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

const MARVEL_CDN = 'cdn.marvel.com';
const HEADER_KEYS = ['content-type', 'content-length', 'etag', 'last-modified', 'location'];
const CHECK_KEYS = ['url', 'checkedAt', 'method', 'status', 'headers', 'bodyRead'];

// The owner supplied one cover address per comic (#1760). A publisher address is kept exactly as
// supplied, because it is the image. A Marvel CDN address is kept only as the same file on the
// pinned host, and only with the two header-only answers that showed the two hosts serve one image
// (status, type, length and tag alike), so the stored directory is evidence rather than a guess.
function parseCover(cover, issueId) {
  const fail = () => { throw new Error(`Owner-transcribed record ${issueId} has an unusable cover`); };
  if (!cover || typeof cover !== 'object' || Array.isArray(cover)) fail();
  if (typeof cover.path !== 'string' || allowedCoverUrl(cover.path) !== cover.path) fail();
  if (coverNamesItsImage(cover.path)) {
    if (!sameKeys(cover, ['supplied', 'path']) || cover.supplied !== cover.path) fail();
    return cover.path;
  }
  if (!sameKeys(cover, ['supplied', 'path', 'headerChecks'])) fail();
  let supplied;
  try { supplied = new URL(cover.supplied); } catch { fail(); }
  const base = new URL(cover.path).pathname;
  if (supplied.protocol !== 'https:' || supplied.host !== MARVEL_CDN || supplied.search || supplied.hash
    || !supplied.pathname.startsWith(`${base}/`) || !/^[a-z_]+\.jpg$/.test(supplied.pathname.slice(base.length + 1))) fail();
  const twin = `https://${COVER_IMAGE_HOST}${supplied.pathname}`;
  const checks = cover.headerChecks;
  if (!Array.isArray(checks) || checks.length !== 2
    || checks[0]?.url !== supplied.href || checks[1]?.url !== twin
    || !checks.every((c) => sameKeys(c, CHECK_KEYS) && c.method === 'HEAD' && c.status === 200
      && c.bodyRead === false && sameKeys(c.headers, HEADER_KEYS) && c.headers.location === null
      && /^image\//.test(c.headers['content-type']))
    || !['content-type', 'content-length', 'etag'].every((k) => checks[0].headers[k] && checks[0].headers[k] === checks[1].headers[k])) {
    fail();
  }
  return cover.path;
}

export function parseOwnerTranscribedDetails(doc) {
  if (!sameKeys(doc, TOP_KEYS)) throw new Error('Owner-transcribed details have an unexpected shape');
  if (!Array.isArray(doc.orders) || !doc.orders.every((id) => typeof id === 'string' && id)) {
    throw new Error('Owner-transcribed details must name their orders');
  }
  const records = new Map();
  for (const record of doc.records ?? []) {
    const keys = record && typeof record === 'object' && Object.hasOwn(record, 'cover') ? [...RECORD_KEYS, 'cover'] : RECORD_KEYS;
    if (!sameKeys(record, keys)
      || !Number.isInteger(record.issueId) || !Number.isInteger(record.seriesId)
      || typeof record.seriesName !== 'string' || !record.seriesName.trim()
      || typeof record.onSale !== 'string' || !ON_SALE.test(record.onSale)
      || !Number.isInteger(record.pageCount) || record.pageCount <= 0
      || !Array.isArray(record.creators) || !record.creators.length
      || !record.creators.every((c) => sameKeys(c, ['name', 'role'])
        && typeof c.name === 'string' && c.name.trim() && ROLES.has(c.role))) {
      throw new Error(`Owner-transcribed record ${record?.issueId} is malformed`);
    }
    if (records.has(record.issueId)) throw new Error(`Owner-transcribed record ${record.issueId} is duplicated`);
    records.set(record.issueId, { ...record, cover: keys === RECORD_KEYS ? null : parseCover(record.cover, record.issueId) });
  }
  return { orders: new Set(doc.orders), records };
}

export async function loadOwnerTranscribedDetails(path) {
  return parseOwnerTranscribedDetails(JSON.parse(await readFile(path, 'utf8')));
}

// Returns the provider-shaped detail for each refused entry the file covers in this order, and
// throws when the file and the cache disagree about which comics need it.
export function transcribedDetailsFor(details, orderId, entries, refused) {
  const applied = new Map();
  if (!details.orders.has(orderId)) return applied;
  for (const entry of entries) {
    const record = details.records.get(entry.issueId);
    if (!record) continue;
    if (!refused.has(entry.issueId)) {
      throw new Error(`${orderId}: issue ${entry.issueId} has provider details, so its transcribed record must be removed`);
    }
    applied.set(entry.issueId, {
      seriesId: record.seriesId,
      seriesName: record.seriesName,
      onSaleDate: record.onSale,
      pageCount: record.pageCount,
      creators: record.creators.map(({ name, role }) => ({ name, role })),
      // The provider's own shape, so vendoring stores it the way it stores every other cover.
      ...(record.cover ? { cover: { path: record.cover, extension: 'jpg' } } : {}),
    });
  }
  return applied;
}

// After every listed order that was vendored in this run, each record must have been used once.
export function assertTranscribedDetailsConsumed(details, vendoredOrderIds, usedIds) {
  if (![...details.orders].every((id) => vendoredOrderIds.has(id))) return;
  const unused = [...details.records.keys()].filter((id) => !usedIds.has(id));
  if (unused.length) throw new Error(`Owner-transcribed records were not used: ${unused.join(', ')}`);
}
