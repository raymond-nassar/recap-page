// Publication facts the owner transcribed from Marvel's comic catalog for comics the metadata
// provider answered 404 for (#1760). The approval covers nine named comics in two named orders and
// nothing wider, so every rule below is a refusal rather than a default: a record applies only to a
// listed order, only to an issue the cache recorded as refused, and only with the closed field set.
// A record the provider does answer would be silently shadowed, so that throws instead.
import { readFile } from 'node:fs/promises';

const TOP_KEYS = ['note', 'source', 'sourceIssue', 'transcribedBy', 'received', 'orders', 'records'];
const RECORD_KEYS = ['issueId', 'seriesId', 'seriesName', 'onSale', 'pageCount', 'creators'];
const ROLES = new Set(['writer', 'penciler']);
const ON_SALE = /^\d{4}-\d{2}-\d{2}T00:00:00\+0000$/;

const sameKeys = (value, keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

export function parseOwnerTranscribedDetails(doc) {
  if (!sameKeys(doc, TOP_KEYS)) throw new Error('Owner-transcribed details have an unexpected shape');
  if (!Array.isArray(doc.orders) || !doc.orders.every((id) => typeof id === 'string' && id)) {
    throw new Error('Owner-transcribed details must name their orders');
  }
  const records = new Map();
  for (const record of doc.records ?? []) {
    if (!sameKeys(record, RECORD_KEYS)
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
    records.set(record.issueId, record);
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
