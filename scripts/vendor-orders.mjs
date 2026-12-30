// Build-time vendoring of curated reading orders.
// Reads the curated-list manifest (src/data/curated-lists.json), loads each markdown order,
// and enriches every issue with the fields the app needs (digitalId, seriesId, onSale,
// unlimitedDate), writing pinned JSON plus the catalog manifest into src/data/.
//
// An order is loaded either from `sourceUrl` over https or from `sourceFile`, a checklist kept
// in src/data/orders/. Adding a curated list is a manifest edit only, with no change to this
// script or to the app.
//
// Run manually:  npm run vendor
// One list only: npm run vendor -- --only=new-ultimate-universe
//
// `--only` exists because re-vendoring every order to add one costs hundreds of API calls and
// rewrites the snapshot date on files that did not change. Orders that are skipped keep their
// existing pinned JSON, and their catalog entries are rebuilt from it so catalog.json stays
// complete rather than silently losing the lists that were not rebuilt.
//
// The output is committed so importing a curated order needs zero network access at runtime,
// and so we are not exposed to upstream `main` changing under us.

import {
  readFile, readdir, writeFile, mkdir, rename, rm,
} from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJsonFetcher } from './lib/fetch-json.mjs';
import { lookupIssues } from './lib/lookup-issues.mjs';
import { eventReadingOrders } from '../src/data/eventReadingOrders.js';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { taggedViewer, appViewerFromUrl } from '../src/js/lib/marvelComicsAppUrl.js';
import { parseCatalog } from '../src/js/lib/catalog.js';
import { readElsewherePart, relatedGuidePart, sectionalReadingRows } from '../src/js/lib/sectionalGuide.js';
import { hostDividerPart } from '../src/js/lib/hostDividers.js';
import { parseManifest } from '../src/js/lib/curated.js';
import { parseIssueNumber, reconcileIssueTitleNumber } from './lib/issue-number.mjs';
import { RateLimiter } from '../src/js/lib/limiter.js';
import { placeholderId } from './lib/placeholder-id.mjs';
import { legacyIdentityChecked, legacyIdentityKeyFor, repairWolverineTitles } from './lib/wolverine-title-repairs.mjs';
import { countOrderGaps } from '../src/js/lib/model.js';
import { borrowedSupplement, supplementItemFields } from './lib/owner-external-supplement.mjs';
import { APPROVED_OWNER_ADDITIONS, ownerAdditionNoteProblems } from './lib/cbh-owner-additions.mjs';
import { GCD_SUPPLEMENT_KINDS } from '../src/js/lib/model.js';
import { GCD_LICENSED_FILES } from './lib/gcd-issue-records.mjs';
import { isBoundLine, loadProviderGcdRows, withProviderGcdDetails } from './lib/provider-gcd-details.mjs';
import {
  RATED_GUIDE_INDEX_FILE,
  buildRatedGuideIndex,
  serializeRatedGuideIndex,
} from '../src/js/lib/ratedComics.js';
import {
  buildChapterFamily,
  buildChildOverlapEvidence,
  readingOrderSubjects,
  validateChapterLedger,
  validateStorylinesChildren, chapterFile,
} from './lib/chapter-orders.mjs';
import {
  buildSectionalFamily, buildSectionalStorylines, checkReusedStorylines, sectionalPartFile,
  sectionalStorylineFile, sectionalStorylinePositions,
} from './lib/sectional-orders.mjs';
import { sourceCreditRevisions } from './lib/source-credit-revisions.mjs';
import {
  assertFindOnlySourcePositions, digestCanonicalJson, validateApprovalDigest, validateMappingDigest,
} from './lib/cbh-inventory.mjs';
import { findOnlyChecklistTitle } from './lib/cbh-checklist-title.mjs';
import { loadReviewedVendorFields, parseReviewedVendorFields } from './lib/reviewed-vendor-fields.mjs';
import { applyCriticPicks, parseCriticPicks } from './lib/critic-picks.mjs';
import { applyCharacterPages, parseCharacterPages } from './lib/character-pages.mjs';
import {
  assertTranscribedDetailsConsumed, loadOwnerTranscribedDetails, transcribedDetailsFor,
} from './lib/owner-transcribed-details.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://marvel.emreparker.com/v1';
const MANIFEST = join(ROOT, 'src', 'data', 'curated-lists.json');
const DATA_DIR = join(ROOT, 'src', 'data');
const ORDERS_DIR = join(DATA_DIR, 'orders');
const SCRIPT_DATA_DIR = join(ROOT, 'scripts', 'data');

// A manifest that cannot be read in full is a maintainer error: vendoring the valid subset
// would quietly ship a catalog missing a list nobody noticed was broken.
async function loadOrders() {
  const raw = JSON.parse(await readFile(MANIFEST, 'utf8'));
  const { entries, paths, errors } = parseManifest(raw);
  if (errors.length) {
    throw new Error(`curated-lists.json is not valid:\n  - ${errors.join('\n  - ')}`);
  }
  if (!entries.length) throw new Error('curated-lists.json defines no reading lists');
  // The app's manifest parser keeps only the fields the app reads, and a recorded writer is a
  // catalog field alone, so it is carried over here rather than taught to the shipped parser.
  const recordedWriters = new Map((raw.lists ?? [])
    .filter((list) => Object.hasOwn(list ?? {}, 'writers'))
    .map((list) => [list.id, list.writers]));
  for (const entry of entries) {
    if (recordedWriters.has(entry.id)) entry.writers = recordedWriters.get(entry.id);
  }
  return { entries, paths, sectionalGuides: raw.sectionalGuides };
}

// Vendoring hammers the metadata service harder than the app does, so use a stricter
// limiter here to stay clear of its burst cap while still keeping the run deterministic.
const { getJson } = createJsonFetcher({
  maxAttempts: 10,
  limiter: new RateLimiter({
    concurrency: 1,
    windows: [
      { max: 10, ms: 60_000 },
      { max: 5, ms: 10_000 },
    ],
  }),
});

async function getText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

// An order comes from exactly one place; the manifest has already guaranteed which.
async function loadOrderText(order) {
  if (order.sourceFile) return readFile(join(ORDERS_DIR, order.sourceFile), 'utf8');
  return getText(order.sourceUrl);
}

// Owner-approved outside details for owner-confirmed comics live on the reviewed mapping, beside
// their per-field provenance, so this is the only place vendoring may read them from. A list with
// no owner mapping, or no supplemented row, gets an empty map and vendors exactly as before.
async function loadOwnerSupplements(order) {
  let mapping;
  try {
    mapping = JSON.parse(await readFile(join(SCRIPT_DATA_DIR, 'owner-mappings', `${order.id}.json`), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return { supplements: new Map(), ownMappedIds: new Set() };
    throw error;
  }
  const supplements = new Map();
  const ownMappedIds = new Set();
  for (const row of mapping.rows ?? []) {
    if (row.selectedIssueId != null) ownMappedIds.add(String(row.selectedIssueId));
    if (!Object.hasOwn(row, 'externalMetadataSupplement')) continue;
    supplements.set(String(row.selectedIssueId), supplementItemFields(row));
  }
  return { supplements, ownMappedIds };
}

// Every reviewed owner mapping, read once, so a list reusing an owner-confirmed comic can borrow
// the details another list's review already published for it. See borrowedSupplement.
async function loadAllOwnerMappings() {
  const dir = join(SCRIPT_DATA_DIR, 'owner-mappings');
  const names = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort();
  const mappings = [];
  for (const name of names) {
    const mapping = JSON.parse(await readFile(join(dir, name), 'utf8'));
    mappings.push({ listId: name.slice(0, -'.json'.length), rows: mapping.rows ?? [] });
  }
  return mappings;
}

// A Find-only comic is authored as a plain checklist line because its source recorded no issue
// address, so parsing alone sees an unresolved title. Its reviewed mapping still holds the exact
// provider id, and that id is restored here before metadata lookup so the comic is hydrated and
// saved under its real identity rather than a placeholder. Because the mapping alone names that
// identity, it must be this order's approved mapping with an intact digest and a relationship
// approval bound to that same digest and packet, and every listed row must match exactly one
// URL-less line whose parsed title equals the authored one at its source occurrence.
//
// An approved published correction can lift a hold (`lifts`, issue id to address, from the route
// table only an approved plan unlocks). The reviewed mapping still lists that position, so the
// restorer accepts it as the exact linked line the correction wrote, and only then: every comic the
// table names must be lifted to precisely its address, so a vendor run reproduces the corrected
// guide rather than refusing it, and a half-reverted checklist is refused rather than mixed.
export function restoreFindOnlyEntries(orderId, parsedOrder, mapping, lifts = null) {
  const findOnly = mapping ? assertFindOnlySourcePositions(mapping) : [];
  if (findOnly.length === 0) return parsedOrder;
  assertApprovedFindOnlyMapping(orderId, mapping);
  const rows = new Map(mapping.rows.map((row) => [row.sourcePosition, row]));
  const restored = [];
  const remaining = [];
  const listed = new Set(findOnly.map(String));
  let entries = parsedOrder.entries;
  if (lifts) {
    const liftedKeys = new Set();
    entries = parsedOrder.entries.map((entry) => {
      if (!listed.has(entry.sourceKey)) return entry;
      const row = rows.get(Number(entry.sourceKey));
      if (!lifts.has(row.selectedIssueId) || entry.issueId !== row.selectedIssueId
        || entry.url !== lifts.get(row.selectedIssueId) || entry.title !== findOnlyChecklistTitle(row)
        || liftedKeys.has(entry.sourceKey)) {
        throw new Error(`${orderId}: lifted source occurrence ${entry.sourceKey} differs from its approved correction`);
      }
      liftedKeys.add(entry.sourceKey);
      return { ...entry, heldLift: true };
    });
    const unlifted = findOnly.filter((position) => lifts.has(rows.get(position).selectedIssueId)
      && !liftedKeys.has(String(position)));
    if (unlifted.length || liftedKeys.size !== lifts.size) {
      throw new Error(`${orderId}: source occurrences ${unlifted.join(', ')} are not lifted as its approved correction requires`);
    }
    for (const key of liftedKeys) listed.delete(key);
  }
  for (const entry of parsedOrder.unresolved) {
    if (!listed.has(entry.sourceKey)) {
      remaining.push(entry);
      continue;
    }
    const row = rows.get(Number(entry.sourceKey));
    if (entry.url != null || entry.title !== findOnlyChecklistTitle(row)
      || restored.some((item) => item.sourceKey === entry.sourceKey)) {
      throw new Error(`${orderId}: Find-only source occurrence ${entry.sourceKey} differs from its reviewed mapping`);
    }
    restored.push({
      issueId: row.selectedIssueId, title: entry.title, url: null, findOnly: true, read: entry.read,
      index: entry.index, section: entry.section, sourceKey: entry.sourceKey,
    });
  }
  const missing = findOnly.filter((position) => listed.has(String(position))
    && !restored.some((item) => item.sourceKey === String(position)));
  if (missing.length) {
    throw new Error(`${orderId}: Find-only source occurrences ${missing.join(', ')} are not plain checklist lines`);
  }
  return {
    ...parsedOrder,
    entries: [...entries, ...restored].sort((a, b) => a.index - b.index),
    unresolved: remaining,
  };
}

function assertApprovedFindOnlyMapping(orderId, mapping) {
  const review = mapping.relationshipReview;
  if (mapping.id !== orderId || mapping.reviewStatus !== 'approved' || !review
    || review.mappingDigest !== mapping.mappingDigest || review.packetDigest !== mapping.packetDigest) {
    throw new Error(`${orderId}: Find-only rows need this order's approved mapping and relationship review`);
  }
  validateMappingDigest(mapping);
  validateApprovalDigest(review, orderId);
}

async function loadCbhMapping(order) {
  try {
    return JSON.parse(await readFile(join(SCRIPT_DATA_DIR, 'cbh-mappings', `${order.id}.json`), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function loadDateCorrections(order, entries) {
  let ledger;
  try {
    ledger = JSON.parse(await readFile(join(SCRIPT_DATA_DIR, 'curated-source-ledgers', `${order.id}.json`), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return new Map();
    throw error;
  }
  const corrections = ledger.source?.dateCorrections;
  if (corrections === undefined) return new Map();
  const factualLedger = { ...ledger };
  delete factualLedger.ledgerDigest;
  delete factualLedger.relationshipReview;
  if (ledger.id !== order.id || ledger.ledgerDigest !== digestCanonicalJson(factualLedger) || !Array.isArray(corrections)) {
    throw new Error(`Invalid date correction ledger for ${order.id}`);
  }
  const dateIsValid = (date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(date)
    && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  const result = new Map();
  for (const correction of corrections) {
    const { issueId, providerDate, correctedDate, wikiUrl, independentSource } = correction;
    if (!Number.isSafeInteger(issueId) || issueId <= 0 || result.has(issueId)
      || !dateIsValid(providerDate) || !dateIsValid(correctedDate) || providerDate === correctedDate
      || !/^https:\/\/[^ ]+\?oldid=\d+$/u.test(wikiUrl ?? '')
      || !/^https:\/\/[^ ]+$/u.test(independentSource ?? '')
      || !entries.some((entry) => entry.issueId === issueId
        && entry.identityEvidenceKind !== 'owner-confirmed-identity')) {
      throw new Error(`Invalid date correction for ${order.id}, issue ${issueId}`);
    }
    result.set(issueId, correction);
  }
  return result;
}

async function loadPartitionLedgers(orders) {
  const ledgers = new Map();
  for (const order of orders.filter((entry) => entry.partitionFile)) {
    const ledger = validateChapterLedger(JSON.parse(
      await readFile(join(SCRIPT_DATA_DIR, order.partitionFile), 'utf8'),
    ));
    if (ledger.parentId !== order.id) {
      throw new Error(`${order.partitionFile} belongs to "${ledger.parentId}", not "${order.id}"`);
    }
    validateStorylinesChildren(order, ledger);
    ledgers.set(order.id, ledger);
  }
  return ledgers;
}

function parseOnly(argv) {
  const ids = new Set();
  for (const arg of argv) {
    if (!arg.startsWith('--only=')) continue;
    for (const id of arg.slice('--only='.length).split(',')) {
      if (id.trim()) ids.add(id.trim());
    }
  }
  return ids;
}

function parseMetadataCache(argv) {
  const matches = argv.filter((arg) => arg.startsWith('--metadata-cache='));
  if (matches.length === 0) return null;
  if (matches.length > 1) throw new Error('Use --metadata-cache once');
  const cacheDir = matches[0].slice('--metadata-cache='.length).trim();
  if (!cacheDir) throw new Error('--metadata-cache must name a cache directory');
  return resolve(cacheDir);
}

function cacheKey(url) {
  return createHash('sha256').update(url, 'utf8').digest('hex');
}

function assertCachedMetadata(record, id, url) {
  if (!record || typeof record !== 'object') {
    throw new Error(`Cached metadata for issue ${id} is not an object`);
  }
  if (record.url !== url || record.urlSha256 !== cacheKey(url)) {
    throw new Error(`Cached metadata for issue ${id} does not match its request URL`);
  }
  if (record.status === 404) {
    if (Object.hasOwn(record, 'body') || Object.hasOwn(record, 'bodySha256')) {
      throw new Error(`Cached metadata for issue ${id} 404 must have no metadata body`);
    }
    if (record.error !== `404 ${url}`
      || typeof record.fetchedAt !== 'string'
      || !Number.isFinite(Date.parse(record.fetchedAt))) {
      throw new Error(`Cached metadata for issue ${id} is not a recorded 404 for its request URL`);
    }
    return null;
  }
  if (record.status !== 200 || !record.body || typeof record.body !== 'object'
    || Array.isArray(record.body)) {
    throw new Error(`Cached metadata for issue ${id} is not a successful JSON response or settled 404`);
  }
  if (!Number.isInteger(record.body.id) || record.body.id !== id) {
    throw new Error(`Cached metadata for issue ${id} does not identify that exact issue`);
  }
  if (record.bodySha256 !== cacheKey(JSON.stringify(record.body))) {
    throw new Error(`Cached metadata for issue ${id} has an invalid body digest`);
  }
  for (const field of ['title', 'issueNumber', 'detailUrl', 'seriesId', 'seriesName']) {
    if (record.body[field] == null || String(record.body[field]).trim() === '') {
      throw new Error(`Cached metadata for issue ${id} has no ${field}`);
    }
  }
  return record.body;
}

export async function loadCachedMetadata(ids, cacheDir) {
  if (new Set(ids).size !== ids.length) {
    throw new Error('Cache-only metadata requires each requested issue exactly once');
  }
  const metadata = await Promise.all(ids.map(async (id) => {
    const url = `${API}/issues/${id}`;
    const file = join(cacheDir, `${cacheKey(url)}.json`);
    let record;
    try {
      record = JSON.parse(await readFile(file, 'utf8'));
    } catch (error) {
      throw new Error(`Cached metadata for issue ${id} could not be read from ${file}`, {
        cause: error,
      });
    }
    return [id, assertCachedMetadata(record, id, url), record];
  }));
  const meta = new Map(metadata.filter(([, body]) => body !== null));
  const refused = new Set(metadata.filter(([, body]) => body === null).map(([id]) => id));
  if (meta.size + refused.size !== ids.length) {
    throw new Error('Cache-only metadata did not establish a one-to-one issue set');
  }
  return { meta, refused, records: new Map(metadata.map(([id, , record]) => [id, record])) };
}

async function cleanupArtifacts(paths) {
  const results = await Promise.allSettled(paths.map((artifact) => rm(artifact, { force: true })));
  return results
    .filter((result) => result.status === 'rejected')
    .map((result) => result.reason);
}

async function restoreOutput(output) {
  if (output.backedUp) {
    await rm(output.path, { force: true });
    await rename(output.backupPath, output.path);
    output.restored = true;
  } else if (output.replaced) {
    await rm(output.path, { force: true });
    output.restored = true;
  }
}

export async function writeOutputsAtomically(outputs, { replaceFile = rename, restoreFile = restoreOutput, cleanup = cleanupArtifacts } = {}) {
  const staged = outputs.map((output) => ({
    ...output,
    tempPath: `${output.path}.tmp-${process.pid}-${randomUUID()}`,
    backupPath: `${output.path}.backup-${process.pid}-${randomUUID()}`,
    backedUp: false,
    replaced: false,
    restored: false,
  }));
  let retainBackups = false;
  let outcomeError = null;
  try {
    const writes = await Promise.allSettled(
      staged.map((output) => writeFile(output.tempPath, output.content, 'utf8')),
    );
    const writeErrors = writes
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason);
    if (writeErrors.length) {
      throw new AggregateError(writeErrors, 'Vendor output staging failed');
    }

    for (const output of staged) {
      // Renames commit one file at a time. Keeping the old file beside its replacement lets a
      // later failed commit return every final output to the exact pre-vendoring state.
      try {
        await rename(output.path, output.backupPath);
        output.backedUp = true;
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
      await replaceFile(output.tempPath, output.path);
      output.replaced = true;
    }
  } catch (error) {
    const restores = await Promise.allSettled(
      [...staged].reverse().map((output) => restoreFile(output)),
    );
    const restoreErrors = restores
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason);
    if (restoreErrors.length) {
      retainBackups = true;
      outcomeError = new AggregateError(
        [error, ...restoreErrors],
        `Vendor output commit failed and recovery was incomplete: ${error.message}`,
        { cause: error },
      );
    } else {
      outcomeError = error;
    }
  }
  const artifacts = staged.map((output) => output.tempPath);
  if (!retainBackups) artifacts.push(...staged.map((output) => output.backupPath));
  const cleanupErrors = await cleanup(artifacts);
  if (cleanupErrors.length) {
    const cause = outcomeError ?? cleanupErrors[0];
    const message = outcomeError
      ? `Vendor output commit failed and temporary cleanup also failed: ${outcomeError.message}`
      : 'Vendor output commit succeeded but temporary cleanup failed';
    throw new AggregateError(
      outcomeError ? [outcomeError, ...cleanupErrors] : cleanupErrors,
      message,
      { cause },
    );
  }
  if (outcomeError) throw outcomeError;
}

// Marvel's metadata occasionally carries a doubled space inside a title, as in
// "King In Black: Black Panther  (2021) #1". The extra space is not data, and pinning it verbatim
// makes it read as our typo rather than theirs, so internal whitespace is collapsed on ingest.
// Typographic dashes are normalized too because issue titles are shipped surface copy.
//
// It is applied to titles resolved from the API, never to a placeholder's title: that string is
// the input to placeholderId(), so rewriting it would change the id and silently reset the
// reader's progress on that entry.
//
// Scope it to titles and series names. Marvel's `description` is their prose, and it double-spaces
// after sentences on purpose; collapsing that would rewrite their copy to no reader's benefit, and
// unlike a title it is not a field anything matches, sorts or searches on. Since BL-130 the field
// is no longer vendored at all, so a sweep for doubled spaces in src/data no longer finds any in a
// description. The 47 it does find are series names out of the index, which a different generator
// writes. Neither fact is a reason to widen this function: the placeholder-title hazard above is
// unchanged and is the one that would cost a reader their progress.
export function cleanText(s) {
  return String(s ?? '').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
}

// Marvel's CDN serves http:// in the API payload but supports https. Normalise so covers
// are not blocked as mixed content if the app is ever served over https.
function coverBase(cover) {
  if (!cover?.path || !cover?.extension) return null;
  return { path: String(cover.path).replace(/^http:/, 'https:'), ext: cover.extension };
}

export function providerIssueIdsFor(entries) {
  for (const entry of entries) {
    if (entry.appViewer != null && (!taggedViewer(entry) || appViewerFromUrl(entry.url) !== entry.appViewer)) {
      throw new Error('Service-only comic has conflicting identity or provider metadata');
    }
  }
  return [...new Set(entries
    .filter((entry) => entry.identityEvidenceKind !== 'owner-confirmed-identity' && !taggedViewer(entry))
    .map((entry) => entry.issueId))];
}

export function vendorIssueItem(entry, detail, {
  orderId, supplement, correction, refused = false,
} = {}) {
  const viewer = taggedViewer(entry);
  if (entry.appViewer != null) {
    if (!viewer || appViewerFromUrl(entry.url) !== viewer
      || Object.keys(detail).length || supplement || correction || refused) {
      throw new Error('Service-only comic has conflicting identity or provider metadata');
    }
    return {
      issueId: entry.issueId, appViewer: viewer, title: cleanText(entry.title),
      number: parseIssueNumber(entry.title), url: entry.url,
      seriesId: null, seriesName: null, onSale: null, mu: null, digitalId: null,
      cover: null, description: null, pageCount: null, creators: [],
      ...(entry.section ? { collectedIn: cleanText(entry.section) } : {}),
    };
  }
  const ownerConfirmed = entry.identityEvidenceKind === 'owner-confirmed-identity';
  const metadataTitle = cleanText(detail.title ?? entry.title);
  const metadataNumber = parseIssueNumber(metadataTitle);
  const number = parseIssueNumber(entry.title) ?? metadataNumber;
  if (correction && ![correction.providerDate, correction.correctedDate]
    .includes(typeof detail.onSaleDate === 'string' ? detail.onSaleDate.slice(0, 10) : null)) {
    throw new Error(`Unexpected provider date for ${orderId}, issue ${entry.issueId}`);
  }
  return {
    issueId: entry.issueId,
    title: reconcileIssueTitleNumber(metadataTitle, metadataNumber, number),
    number,
    // A lifted hold keeps the address the owner supplied and the approved correction pinned, so a
    // vendor run reproduces the corrected guide instead of swapping in the provider's page address.
    url: entry.findOnly === true ? null : (entry.heldLift === true ? entry.url : (detail.detailUrl ?? entry.url)),
    ...(entry.findOnly === true ? { findOnly: true } : {}),
    seriesId: detail.seriesId ?? null,
    seriesName: detail.seriesName == null ? null : cleanText(detail.seriesName),
    onSale: correction ? `${correction.correctedDate}T00:00:00+0000`
      : (supplement ? supplement.onSale : (detail.onSaleDate ?? null)),
    mu: detail.unlimitedDate ?? null,
    digitalId: detail.digitalId ?? null,
    cover: supplement ? supplement.cover : coverBase(detail.cover),
    // Not vendored, deliberately. This is the one copied field that is Marvel's own prose
    // reproduced verbatim rather than a fact about a publication, which is why the provenance
    // record names it as the field to look at hardest. Dropping it removed 151,840 characters
    // across 798 of 1,473 records and cost one sentence on one screen: the field reached the
    // interface through a single consumer, and `synopsisFallback` already answered for its
    // absence for the 675 records that never had one. The lookup above still requests it, and
    // `npm run contract` still asserts the service returns it, so this stays reversible by
    // changing this one line back rather than by rebuilding anything.
    description: null,
    pageCount: supplement ? supplement.pageCount : (detail.pageCount ?? null),
    creators: supplement ? supplement.creators.map((c) => ({ name: c.name, role: c.role })) : (Array.isArray(detail.creators)
      ? detail.creators.filter((c) => /writer|penciler|artist/i.test(c.role ?? '')).map((c) => ({ name: c.name, role: c.role }))
      : []),
    // The one thing this run learned that the item cannot otherwise show. An issue the
    // service answered 404 for is recorded here as refused, so the app is reading what the
    // lookup was told instead of inferring it from every field being empty. Written only
    // when it is true, so an order with nothing refused re-vendors with no per-item change
    // at all. The file still differs, because generatedAt is a fresh wall clock on every
    // run, so an empty diff is not the thing to check a run against.
    ...(refused || ownerConfirmed ? { detailsRefused: true } : {}),
    ...(ownerConfirmed ? { identityEvidenceKind: 'owner-confirmed-identity' } : {}),
    // Which outside sources filled an owner-confirmed comic is recorded on the mapping row;
    // the item carries only the closed kind, so the app can say truthfully where the cover
    // and credits came from while every provider field stays null.
    ...(supplement ? { metadataSourceKind: supplement.metadataSourceKind } : {}),
    // The collected edition this issue belongs to, taken from the checklist's own
    // sub-headings. It is the curator's grouping, not Marvel's: the metadata API carries
    // no collection record for anything published after 2023, so there is nothing
    // upstream to derive it from. Omitted entirely for an order with no sub-headings, so
    // the orders that predate trade orders re-vendor to the same items they had before.
    ...(entry.section ? { collectedIn: cleanText(entry.section) } : {}),
  };
}

export function applyVendorPayloadRevisions(payload, output) {
  return repairWolverineTitles(sourceCreditRevisions.apply(payload, output));
}

// The card art for a reading order. `coverIssueId` names the issue an order should be
// recognised by; without one the first issue in reading order that has art stands in, which
// is the issue a reader would open first anyway. Either way the image is Marvel's own
// metadata for an issue that is actually in the order, never a hand-picked promotional
// image, so nothing here is scraped and the attribution stays truthful.
function catalogCover(order, payload) {
  const items = payload.items ?? [];
  if (order.coverIssueId != null) {
    const named = items.find((i) => i.issueId === order.coverIssueId);
    // A silent fallback here would pin art for an issue the curator did not choose and give
    // no sign that the reference had gone stale.
    if (!named) throw new Error(`${order.id}: coverIssueId ${order.coverIssueId} is not an issue in this order`);
    if (!named.cover) throw new Error(`${order.id}: coverIssueId ${order.coverIssueId} has no cover in Marvel's metadata`);
    return { coverIssueId: named.issueId, cover: named.cover };
  }
  const first = items.find((i) => i?.cover?.path && i?.cover?.ext);
  return first ? { coverIssueId: first.issueId, cover: first.cover } : { coverIssueId: null, cover: null };
}

// The source positions a list leaves to the lists that tell them, keyed by position (#1594, C1).
function readElsewhereDestinations(order) {
  return new Map((order.readElsewhere ?? [])
    .flatMap(({ catalogId, positions }) => positions.map((at) => [at, catalogId])));
}

// The catalog records the comics such a list keeps, in order, and where each other source position
// is read, so a reader's copy can show where the rest went without loading another list.
function readElsewhereEntry(order, payload) {
  const record = {
    issueIds: payload.items.map((item) => item.issueId),
    groups: order.readElsewhere.map(({ catalogId, positions }) => ({ catalogId, positions: [...positions] })),
  };
  readElsewherePart(record);
  return record;
}

// A related link is pinned to the reviewed comics on both ends: the vector of the list it sits in,
// the comic it comes before, and the vector of the list it opens. Any change to either list stops
// the build here, so a link is revalidated rather than carried silently onto different comics.
export function relatedGuidesEntry(order, payload, payloadById) {
  const issueIds = payload.items.map((item) => item.issueId);
  if (digestCanonicalJson(issueIds) !== order.relatedGuides.sourceVectorDigest) {
    throw new Error(`${order.id} comics changed since its related links were reviewed`);
  }
  const links = order.relatedGuides.links.map(({ catalogId, beforePosition, beforeIssueId, destinationVectorDigest }) => {
    const destination = (payloadById.get(catalogId)?.items ?? []).map((item) => item.issueId);
    if (!destination.length || digestCanonicalJson(destination) !== destinationVectorDigest) {
      throw new Error(`${order.id} related list ${catalogId} changed since it was reviewed`);
    }
    if (!destination.includes(beforeIssueId)) {
      throw new Error(`${order.id} related list ${catalogId} does not hold comic ${beforeIssueId}`);
    }
    return { catalogId, beforePosition, beforeIssueId };
  });
  const record = { issueIds, links };
  relatedGuidePart(record);
  return record;
}

// Host dividers are pinned to the comics the owner approved them against, the same way: any change
// to the list stops the build here, so a host's name is re-approved rather than carried onto other
// comics.
export function hostDividersEntry(order, payload) {
  const issueIds = payload.items.map((item) => item.issueId);
  if (digestCanonicalJson(issueIds) !== order.hostDividers.sourceVectorDigest) {
    throw new Error(`${order.id} comics changed since its host dividers were approved`);
  }
  const record = {
    issueIds,
    dividers: order.hostDividers.dividers.map(({ beforePosition, beforeIssueId, label }) => ({ beforePosition, beforeIssueId, label })),
  };
  hostDividerPart(record);
  return record;
}

export async function parseSourceOrder(order) {
  const md = await loadOrderText(order);
  const mapping = await loadCbhMapping(order);
  // Loaded here rather than at the top: the correction route imports this module.
  const { approvedHeldLifts } = await import('./lib/published-corrections.mjs');
  const parsedOrder = restoreFindOnlyEntries(
    order.id,
    legacyIdentityChecked(order.id, parseChecklist(md, { legacyIdentityKeys: true })),
    mapping,
    approvedHeldLifts(order.id, ROOT),
  );
  return { parsedOrder, mapping };
}

// A list read partly elsewhere keeps every other source position, in order, and each position it
// leaves must be a comic the named list really holds, so no source position is ever dropped.
async function checkReadElsewhere(order, payloadById) {
  const { parsedOrder } = await parseSourceOrder(order);
  const source = [
    ...parsedOrder.entries.map((entry) => ({ at: entry.index, issueId: entry.issueId })),
    ...parsedOrder.unresolved.map((line) => ({
      at: line.index, issueId: placeholderId(order.id, legacyIdentityKeyFor(line) ?? line.title, line.sourceKey),
    })),
  ].sort((a, b) => a.at - b.at).map((row) => row.issueId);
  const destinations = readElsewhereDestinations(order);
  const kept = source.filter((_, index) => !destinations.has(index + 1));
  const published = (payloadById.get(order.id)?.items ?? []).map((item) => item.issueId);
  if (kept.length !== published.length || kept.some((issueId, index) => issueId !== published[index])) {
    throw new Error(`${order.id} does not publish exactly the source positions it keeps`);
  }
  for (const [at, catalogId] of destinations) {
    const held = (payloadById.get(catalogId)?.items ?? []).some((item) => item.issueId === source[at - 1]);
    if (at > source.length || !held) {
      throw new Error(`${order.id} position ${at} is not a comic in ${catalogId}`);
    }
  }
}

// The writers a list is mostly by, so a finished list can suggest another by the same writer
// without the device loading every order to find out (#1060). Derived from the payload's own
// credits, like the issue count, and kept to writers credited on at least a quarter of its issues:
// a crossover credits dozens of writers once each, and naming them all would link every event to
// every other.
//
// Credits from the Grand Comics Database are left out. Its data is CC BY-SA 4.0 and is kept to the
// few files the LICENSE names, and the catalog is not one of them; the floor still counts every
// issue, so those issues weigh against a writer rather than vanishing from the denominator.
export function catalogWriters(payload) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const counts = new Map();
  for (const item of items) {
    if (GCD_SUPPLEMENT_KINDS.has(item?.metadataSourceKind)) continue;
    const names = new Set((Array.isArray(item?.creators) ? item.creators : [])
      .filter((credit) => credit?.role === 'writer' && typeof credit.name === 'string' && credit.name.trim())
      .map((credit) => credit.name.trim()));
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const floor = Math.max(1, Math.ceil(items.length / 4));
  return [...counts]
    .filter(([, count]) => count >= floor)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'))
    .slice(0, 3)
    .map(([name]) => name);
}

// A creator run names its writer even where the provider does not credit one: John Byrne is
// credited as writer on 6 of his 68 Fantastic Four issues and Garth Ennis on 7 of 49 Punisher
// issues, under the quarter floor, and a creator run with no writers empties the Creators page.
// So a manifest may record them, and only a list that does is affected.
export function catalogEntryWriters(order, payload) {
  if (!Object.hasOwn(order ?? {}, 'writers')) return catalogWriters(payload);
  const { writers } = order;
  if (!Array.isArray(writers) || !writers.length
    || !writers.every((name) => typeof name === 'string' && name.trim() === name && name)) {
    throw new Error(`${order.id} records writers that are not a list of names`);
  }
  return [...writers];
}

// The other bundled lists each list wholly contains, so a finished list never suggests one the
// reader has just read every issue of, without the device loading every order to find out (#1060).
// Derived from the pinned payloads, like the writers. A list that holds the source and more stays
// a fair suggestion, so only full containment counts, and an order with no issues contains nothing.
export function catalogContains(payloadById) {
  const rosters = [...payloadById].map(([id, payload]) => [id, new Set(
    (Array.isArray(payload?.items) ? payload.items : []).map((item) => item?.issueId).filter((value) => value != null),
  )]);
  const contains = new Map();
  for (const [id, roster] of rosters) {
    const inside = rosters
      .filter(([other, otherRoster]) => other !== id && otherRoster.size > 0 && otherRoster.size <= roster.size
        && [...otherRoster].every((issueId) => roster.has(issueId)))
      .map(([other]) => other);
    if (inside.length) contains.set(id, inside);
  }
  return contains;
}

export function validateVendoredCatalog(catalog, payloadById, { ownerAdditionApprovals = APPROVED_OWNER_ADDITIONS } = {}) {
  const [noteProblem] = ownerAdditionNoteProblems(catalog.lists ?? [], ownerAdditionApprovals);
  if (noteProblem) throw new Error(`${noteProblem}; catalog.json not written`);
  const checked = parseCatalog(catalog, { warn: () => {} });
  if (checked.dropped) throw new Error(`${checked.dropped} catalog entries are not valid; catalog.json not written`);
  if (checked.invalidMetadata?.length) {
    const named = checked.invalidMetadata.map(({ id, field }) => `${id} ${field}`).join(', ');
    throw new Error(`Catalog metadata is not valid (${named}); catalog.json not written`);
  }
  const ids = new Set(checked.lists.map(({ id }) => id));
  for (const { lists } of checked.sectionalGroups ?? []) {
    for (const list of lists) {
      const payload = payloadById.get(list.id);
      if (payload?.id !== list.id || !Array.isArray(payload.items)
        || !sectionalReadingRows(list.sectionalPart, payload.items)) {
        throw new Error(`${list.id} payload does not match its sectional source order; catalog.json not written`);
      }
      for (const step of list.sectionalPart.steps) {
        if (step.kind === 'guide-link' && !ids.has(step.catalogId)) {
          throw new Error(`${list.id} has no catalog destination for ${step.catalogId}; catalog.json not written`);
        }
      }
    }
  }
}

// Derived from the payload rather than restated, so the issue count a reader sees before
// importing can never drift from the file they will actually import.
function catalogEntry(order, payload) {
  const writers = catalogEntryWriters(order, payload);
  const characters = !order.characters?.length && Object.hasOwn(eventReadingOrders, order.id)
    ? readingOrderSubjects(payload.items)
    : order.characters ?? [];
  const { coverIssueId, cover } = catalogCover(order, payload);
  const {
    placeholders, empty, ownerConfirmed, ownerSupplemented, ownerGcdSupplemented,
  } = countOrderGaps(payload);
  return {
    id: order.id,
    file: order.out,
    name: order.name,
    description: order.description,
    type: order.type,
    depth: order.depth,
    ...(order.storylines === true ? { storylines: true } : {}),
    ...(order.type === 'character-run' ? { spotlightKind: order.spotlightKind } : {}),
    // Written only when a list has one, so every catalog entry that predates the field keeps
    // its exact bytes.
    ...(order.audience ? { audience: order.audience } : {}),
    ...(Object.hasOwn(order, 'universeIds') ? { universeIds: order.universeIds } : {}),
    ...(Object.hasOwn(order, 'universeScopes') ? { universeScopes: order.universeScopes } : {}),
    ...(order.storyTypes ? { storyTypes: order.storyTypes } : {}),
    ...(order.tones ? { tones: order.tones } : {}),
    ...(writers.length ? { writers } : {}),
    count: payload.count,
    placeholderCount: placeholders,
    emptyRecordCount: empty,
    ...(ownerConfirmed ? { ownerConfirmedIdentityCount: ownerConfirmed } : {}),
    // A subset of the count above, written only when nonzero so older entries keep their bytes.
    ...(ownerSupplemented ? { ownerSupplementedCount: ownerSupplemented } : {}),
    // A subset of that, for the comics whose details carry the Grand Comics Database licence.
    ...(ownerGcdSupplemented ? { ownerGcdSupplementedCount: ownerGcdSupplemented } : {}),
    // Derived from the payload for the same reason the issue count is: a number the reader
    // sees before importing must come from the file they will actually import. Orders that are
    // not divided into collected editions report 0, which the catalog renders as nothing.
    collections: Number.isInteger(payload.collections) ? payload.collections : 0,
    ...(order.readElsewhere ? { readElsewhere: readElsewhereEntry(order, payload) } : {}),
    characters,
    keywords: order.keywords ?? [],
    group: order.group,
    groupName: order.groupName,
    variant: order.variant,
    // An editorial judgement recorded in curated-lists.json, not inferred: true means the
    // order opens the story it tells, so it assumes no prior reading.
    beginner: order.beginner === true,
    // Also editorial: the year this order's reading starts, which is what the catalog is
    // ordered by. Null for an order that ranges across the timeline instead of sitting on it.
    timeline: Number.isInteger(order.timeline) ? order.timeline : null,
    coverIssueId,
    cover,
    source: payload.source,
    ...(Object.hasOwn(order, 'sourceCredits') ? { sourceCredits: order.sourceCredits } : {}),
    ...(Object.hasOwn(order, 'readingNote') ? { readingNote: order.readingNote } : {}),
    ...(order.picksSource ? { picksSource: order.picksSource } : {}),
    ...(payload.sourceSection ? { sourceSection: payload.sourceSection } : {}),
    sourceOrigin: payload.sourceOrigin,
    sourceLicense: payload.sourceLicense,
    updatedAt: payload.generatedAt,
  };
}

async function main() {
  const { entries: orders, paths, sectionalGuides } = await loadOrders();
  const args = process.argv.slice(2);
  const only = parseOnly(args);
  const metadataCacheDir = parseMetadataCache(args);
  const reviewedFields = parseReviewedVendorFields(args);
  if (reviewedFields && (metadataCacheDir || only.size !== 1 || args.includes('--catalog-only'))) {
    throw new Error('--reviewed-fields requires one explicit --only source and cannot share another metadata mode');
  }
  const partitionLedgers = await loadPartitionLedgers(orders);
  const sectionalById = new Map((sectionalGuides ?? []).map((guide) => [guide.id, guide]));
  const generatedFiles = [...partitionLedgers].flatMap(([parentId, ledger]) => {
    const parent = orders.find((order) => order.id === parentId);
    return ledger.chapters.map((_, index) => chapterFile(parent.out, index + 1));
  });
  const childParents = new Map();
  for (const [id, guide] of sectionalById) {
    const parent = orders.find((order) => order.id === id);
    if (!Array.isArray(guide.parts) || !guide.parts.length) throw new Error(`${id} has no sectional parts`);
    for (const [index] of guide.parts.entries()) {
      childParents.set(`${id}-part-${index + 1}`, id);
      generatedFiles.push(sectionalPartFile(parent.out, index + 1));
    }
    if (guide.storylines !== undefined) {
      for (const { listId, own } of sectionalStorylinePositions(guide)) {
        if (!own) continue;
        childParents.set(listId, id);
        generatedFiles.push(sectionalStorylineFile(parent.out, id, listId));
      }
    }
  }
  const allOrderFiles = [...orders.map((order) => order.out), ...generatedFiles];
  if (new Set(allOrderFiles).size !== allOrderFiles.length) throw new Error('Vendor orders share an output file');
  sourceCreditRevisions.validateOrders(orders, [...generatedFiles, 'catalog.json', RATED_GUIDE_INDEX_FILE]);
  for (const [parentId, ledger] of partitionLedgers) {
    for (const chapter of ledger.chapters) childParents.set(chapter.id, parentId);
  }
  // The catalog carries editorial metadata — descriptions, keywords, beginner, the cover
  // issue — that changes without any reading order changing. Rebuilding it from the pinned
  // files costs no API calls and leaves every order's snapshot date alone, so an editorial
  // edit is not a reason to re-fetch several hundred issues.
  const catalogOnly = args.includes('--catalog-only');
  if (catalogOnly && only.size) {
    throw new Error('--catalog-only rebuilds every catalog entry from the pinned files, so it cannot be combined with --only');
  }
  if (metadataCacheDir && (catalogOnly || only.size === 0)) {
    throw new Error('--metadata-cache requires an --only target and cannot rebuild catalog-only');
  }
  const selectedParents = new Set();
  for (const id of only) {
    const parentId = orders.some((order) => order.id === id) ? id : childParents.get(id);
    // A typo here would otherwise vendor nothing and look like a success. Generated children
    // resolve to their one partition parent so a catalog id is also a usable maintenance target.
    if (!parentId) {
      throw new Error(`--only names "${id}", which is not a list in curated-lists.json`);
    }
    selectedParents.add(parentId);
  }
  const targets = catalogOnly
    ? []
    : (only.size ? orders.filter((order) => selectedParents.has(order.id)) : orders);
  if (metadataCacheDir && targets.length !== 1) {
    throw new Error('--metadata-cache requires exactly one source order');
  }
  if (metadataCacheDir && targets.some((order) => !order.sourceFile)) {
    throw new Error('--metadata-cache requires a local sourceFile and never fetches source pages');
  }
  if (reviewedFields && (!targets[0]?.sourceFile || !only.has(targets[0].id))) {
    throw new Error('--reviewed-fields requires its exact local source order and never fetches source pages');
  }
  if (catalogOnly) console.log('Rebuilding catalog.json from the pinned order files; no issues are re-fetched.');
  else if (only.size) console.log(`Vendoring ${targets.length} of ${orders.length} source orders; the rest keep their pinned files.`);

  const parsed = [];
  for (const order of targets) {
    const { parsedOrder, mapping } = await parseSourceOrder(order);
    const { entries, unresolved } = parsedOrder;
    console.log(`${order.id}: ${entries.length} issues, ${unresolved.length} unresolved`);
    parsed.push({ order, parsedOrder, mapping });
  }

  const ids = providerIssueIdsFor(parsed.flatMap(({ parsedOrder }) => parsedOrder.entries));
  if (ids.length) {
    console.log(reviewedFields ? `Validating the reviewed offline fields for ${ids.length} unique issues...` : metadataCacheDir
      ? `Reading ${ids.length} unique issues from the metadata cache only...`
      : `Hydrating ${ids.length} unique issues (rate limited, expect a few minutes)...`);
  }

  const { meta, refused, expectedCovers } = reviewedFields
    ? await loadReviewedVendorFields(reviewedFields, { ...parsed[0], root: ROOT, loadResponses: loadCachedMetadata })
    : metadataCacheDir
      ? await loadCachedMetadata(ids, metadataCacheDir)
      : await lookupIssues(ids, {
        getJson,
        url: (id) => `${API}/issues/${id}`,
        onProgress: ({ done, total, id, refused: wasRefused }) => {
          if (wasRefused) console.warn(`  ! issue ${id}: upstream holds no record of it (404)`);
          if (done % 25 === 0) console.log(`  ${done}/${total}`);
        },
      });
  if (metadataCacheDir) {
    for (const id of refused) console.warn(`  ! issue ${id}: upstream holds no record of it (404)`);
  }

  const generatedAt = new Date().toISOString();
  const allOwnerMappings = await loadAllOwnerMappings();
  const summary = [];
  const catalogById = new Map();
  const payloadByCatalogId = new Map();
  const families = new Map();
  const outputs = [];
  const derivedPaths = new Set([join(DATA_DIR, RATED_GUIDE_INDEX_FILE)]);
  const sectionalParents = new Map();
  // A storyline's added comic copies its details from a pinned list that still holds it, so a
  // storyline is rebuilt from committed files alone.
  const storylineLenders = new Map();
  for (const guide of sectionalGuides ?? []) {
    for (const storyline of guide.storylines ?? []) {
      for (const { detailsFrom } of storyline?.additions ?? []) {
        const lender = orders.find((candidate) => candidate.id === detailsFrom);
        if (!lender || storylineLenders.has(detailsFrom)) continue;
        storylineLenders.set(detailsFrom, JSON.parse(await readFile(join(DATA_DIR, lender.out), 'utf8')));
      }
    }
  }
  const addCatalogOutputs = (order, parsedOrder, payload, { writeChildren = true } = {}) => {
    const ledger = partitionLedgers.get(order.id);
    const sectional = sectionalById.get(order.id);
    if (!ledger && !sectional) {
      catalogById.set(order.id, [catalogEntry(order, payload)]);
      payloadByCatalogId.set(order.id, payload);
      return;
    }
    const family = sectional ? null : buildChapterFamily({
      order,
      parsed: parsedOrder,
      parentPayload: payload,
      ledger,
      existingPathIds: paths.map((entry) => entry.id),
    });
    if (family) families.set(order.id, family);
    const children = family?.children ?? [
      ...buildSectionalFamily({ order, parentPayload: payload, guide: sectional }),
      ...buildSectionalStorylines({ order, parentPayload: payload, guide: sectional, lenders: storylineLenders }),
    ];
    if (sectional) sectionalParents.set(order.id, payload);
    for (const child of children) {
      if (writeChildren || sectional) {
        derivedPaths.add(join(DATA_DIR, child.order.out));
        outputs.push({
          path: join(DATA_DIR, child.order.out),
          content: `${JSON.stringify(child.payload, null, 2)}\n`,
        });
      }
      payloadByCatalogId.set(child.order.id, child.payload);
    }
    catalogById.set(
      order.id,
      children.map((child) => catalogEntry(child.order, child.payload)),
    );
  };

  const transcribedDetails = await loadOwnerTranscribedDetails(join(SCRIPT_DATA_DIR, 'owner-transcribed-marvel-details.json'));
  const transcribedUsed = new Set();
  const providerGcd = loadProviderGcdRows({ root: ROOT });
  for (const { order, parsedOrder } of parsed) {
    const { entries, unresolved } = parsedOrder;
    const transcribed = transcribedDetailsFor(transcribedDetails, order.id, entries, refused);
    let missingDigital = 0;
    let missingCover = 0;
    const { supplements, ownMappedIds } = await loadListSupplements(order, entries);
    const dateCorrections = await loadDateCorrections(order, entries);
    const borrowed = [];
    // The licence list, not a flag in the order, decides which payloads may hold share-alike details,
    // so the data and the LICENSE paragraph that carves it out cannot drift apart.
    const shareAlike = GCD_LICENSED_FILES.includes(`src/data/${order.out}`);
    const supplementFor = (issueId) => {
      const own = supplements.get(String(issueId));
      if (own) return own;
      const result = borrowedSupplement(issueId, { ownMappedIds, mappings: allOwnerMappings, shareAlike });
      if (result.reason === 'borrowed' || result.reason === 'conflict') borrowed.push({ issueId, ...result });
      return result.supplement;
    };

    const providerRows = providerGcd.get(order.id) ?? new Map();
    const providerUsed = new Set();
    const issueItems = entries.map((e) => {
      const ownerConfirmed = e.identityEvidenceKind === 'owner-confirmed-identity';
      const d = ownerConfirmed || taggedViewer(e) ? {}
        : (transcribed.get(e.issueId) ?? meta.get(e.issueId) ?? {});
      if (transcribed.has(e.issueId)) transcribedUsed.add(e.issueId);
      let item = vendorIssueItem(e, d, {
        orderId: order.id,
        supplement: ownerConfirmed ? supplementFor(e.issueId) : undefined,
        correction: dateCorrections.get(e.issueId),
        refused: refused.has(e.issueId),
      });
      const providerRow = providerRows.get(String(e.issueId));
      if (providerRow) {
        // Bound to one line, so a second occurrence of the comic, or a moved one, stops the run
        // instead of gaining or losing details unseen.
        if (!isBoundLine(e, entries, providerRow)) {
          throw new Error(`${order.id}: issue ${e.issueId} at line ${e.index} does not match its Grand Comics Database record`);
        }
        providerUsed.add(e.issueId);
        item = withProviderGcdDetails(item, providerRow.fields, { orderId: order.id, shareAlike });
      }
      if (expectedCovers?.has(e.issueId)) {
        const cover = expectedCovers.get(e.issueId);
        if (cover.path !== item.cover?.path || cover.ext !== item.cover?.ext) {
          throw new Error(`${order.id}: issue ${e.issueId} did not preserve the reviewed published cover`);
        }
      }
      if (item.digitalId == null) missingDigital += 1;
      if (!item.cover) missingCover += 1;
      return { at: e.index, item };
    });
    if (providerUsed.size !== providerRows.size) {
      throw new Error(`${order.id}: a Grand Comics Database record names a comic this list does not hold at its position`);
    }

    const placeholderItems = unresolved.map((u) => ({
      at: u.index,
      item: {
        issueId: placeholderId(order.id, legacyIdentityKeyFor(u) ?? u.title, u.sourceKey),
        title: u.title,
        number: parseIssueNumber(u.title),
        url: u.url ?? null,
        seriesId: null,
        seriesName: null,
        onSale: null,
        mu: null,
        digitalId: null,
        cover: null,
        description: null,
        pageCount: null,
        creators: [],
        placeholder: true,
        ...(u.section ? { collectedIn: cleanText(u.section) } : {}),
      },
    }));

    // Reading order is the point of these files, so resolved and unresolved lines are merged
    // back into the sequence they were written in rather than appended in a lump.
    // A position read elsewhere is left out here and recorded in the catalog with the list that
    // holds it. Only a resolved comic can be, since a title alone could not be found in another list.
    const elsewhere = readElsewhereDestinations(order);
    const merged = [...issueItems, ...placeholderItems].sort((a, b) => a.at - b.at);
    if ([...elsewhere.keys()].some((at) => at > merged.length || merged[at - 1].item.placeholder)) {
      throw new Error(`${order.id} reads a missing or unresolved source position elsewhere`);
    }
    const items = merged.filter((_, index) => !elsewhere.has(index + 1)).map((x) => x.item);

    // How many collected editions the order is divided into. Counted from the items rather
    // than from the headings, because a heading with no issues under it is not a book a reader
    // can read, and the catalog states this number next to the issue count.
    const collections = order.sectionKind === 'reading-blocks'
      ? 0
      : new Set(items.map((i) => i.collectedIn).filter(Boolean)).size;

    const dupes = new Set();
    const seenIds = new Set();
    for (const it of items) {
      if (seenIds.has(it.issueId)) dupes.add(it.issueId);
      seenIds.add(it.issueId);
    }
    if (dupes.size) {
      console.warn(`  ! ${order.id}: ${dupes.size} duplicate issue id(s) in the order; importing will collapse them: ${[...dupes].join(', ')}`);
    }
    for (const entry of borrowed) {
      if (entry.reason === 'borrowed') console.log(`  ${order.id}: issue ${entry.issueId} borrows its details from ${entry.lenders.join(', ')}`);
      else console.warn(`  ! ${order.id}: issue ${entry.issueId} stays bare; ${entry.lenders.join(', ')} hold different details`);
    }

    const payload = applyVendorPayloadRevisions({
      id: order.id,
      name: order.name,
      description: order.description,
      source: order.sourcePage,
      ...(order.sourceSection ? { sourceSection: order.sourceSection } : {}),
      ...(order.sectionKind ? { sectionKind: order.sectionKind } : {}),
      sourceOrigin: order.sourceOrigin,
      sourceLicense: order.sourceLicense,
      generatedAt,
      apiBase: API,
      count: items.length,
      collections,
      placeholders: placeholderItems.length,
      unresolved,
      items,
    }, order.out);

    outputs.push({
      path: join(DATA_DIR, order.out),
      content: `${JSON.stringify(payload, null, 2)}\n`,
    });
    summary.push({
      file: order.out,
      count: items.length,
      expected: order.expect ?? items.length,
      placeholders: placeholderItems.length,
      missingDigital,
      missingCover,
    });
    addCatalogOutputs(order, parsedOrder, payload);
  }
  assertTranscribedDetailsConsumed(transcribedDetails, new Set(parsed.map(({ order }) => order.id)), transcribedUsed);

  // Lists we did not rebuild still have to appear in the catalog, so their entries are derived
  // from the pinned file already on disk. Omitting them would make --only quietly delete lists.
  for (const order of orders) {
    if (catalogById.has(order.id)) continue;
    const path = join(DATA_DIR, order.out);
    let payload;
    try {
      payload = JSON.parse(await readFile(path, 'utf8'));
    } catch (err) {
      throw new Error(`${order.id} was skipped but has no pinned ${order.out} to reuse (${err.message}); run without --only`, { cause: err });
    }
    const revised = sourceCreditRevisions.apply(payload, order.out);
    if (revised !== payload) {
      outputs.push({ path, content: `${JSON.stringify(revised, null, 2)}\n` });
      payload = revised;
    }
    const parsedOrder = order.partitionFile
      ? parseChecklist(await loadOrderText(order))
      : null;
    addCatalogOutputs(order, parsedOrder, payload, { writeChildren: catalogOnly });
  }

  const assembled = applyCharacterPages(applyCriticPicks(
    orders.flatMap((order) => catalogById.get(order.id)),
    parseCriticPicks(JSON.parse(await readFile(join(SCRIPT_DATA_DIR, 'critic-picks.json'), 'utf8'))),
  ), parseCharacterPages(JSON.parse(await readFile(join(SCRIPT_DATA_DIR, 'character-pages.json'), 'utf8'))));
  const containsById = catalogContains(new Map(assembled.map((entry) => [entry.id, payloadByCatalogId.get(entry.id)])));
  // Beside the writers, ahead of the count, and only on a list that contains another, so every
  // other entry keeps its exact bytes.
  const catalog = assembled.map((entry) => (containsById.has(entry.id)
    ? Object.fromEntries(Object.entries(entry).flatMap(([key, value]) => (key === 'count'
      ? [['contains', containsById.get(entry.id)], [key, value]]
      : [[key, value]])))
    : entry)).map((entry) => {
    // Added once every payload is known, because a link is checked against the list it opens too.
    // Only a list that has one gains the key, so every other entry keeps its exact bytes.
    const order = orders.find((candidate) => candidate.id === entry.id);
    const linked = order?.relatedGuides
      ? { ...entry, relatedGuides: relatedGuidesEntry(order, payloadByCatalogId.get(entry.id), payloadByCatalogId) }
      : entry;
    return order?.hostDividers
      ? { ...linked, hostDividers: hostDividersEntry(order, payloadByCatalogId.get(entry.id)) }
      : linked;
  });
  const catalogData = {
    lists: catalog,
    ...(sectionalGuides === undefined ? {} : {
      sectionalGuides: sectionalGuides.map(({ id, name, year, retired, storylines, layout, parts }) => ({
        id, name, year,
        // Written only on a retired guide, so a guide still shown in parts keeps its exact bytes.
        ...(retired === true ? { retired: true } : {}),
        ...(storylines === undefined ? {} : {
          storylines: storylines.map((entry) => entry.id ?? entry.catalogId),
        }),
        layout, parts: parts.map(({ first, last, issueIds }) => ({ first, last, issueIds })),
      })),
    }),
  };
  for (const guide of sectionalGuides ?? []) {
    checkReusedStorylines({ guide, parentPayload: sectionalParents.get(guide.id), payloadById: payloadByCatalogId });
  }
  for (const order of orders.filter((candidate) => candidate.readElsewhere)) {
    await checkReadElsewhere(order, payloadByCatalogId);
  }
  validateVendoredCatalog(catalogData, payloadByCatalogId);
  const outputGeneratedAt = catalogOnly
    ? catalog.reduce((latest, entry) => (
      entry.updatedAt && entry.updatedAt > latest ? entry.updatedAt : latest
    ), '') || generatedAt
    : generatedAt;
  const generatedPaths = [...families.values()].map((family) => family.path);
  for (const family of families.values()) {
    const peers = [...payloadByCatalogId].map(([id, payload]) => ({ id, payload }));
    const overlap = buildChildOverlapEvidence({ family, peers, generatedAt: outputGeneratedAt });
    derivedPaths.add(join(SCRIPT_DATA_DIR, family.ledger.overlapFile));
    outputs.push({
      path: join(SCRIPT_DATA_DIR, family.ledger.overlapFile),
      content: `${JSON.stringify(overlap, null, 2)}\n`,
    });
  }
  outputs.push({
    path: join(DATA_DIR, 'catalog.json'),
    content: `${JSON.stringify({
      generatedAt: outputGeneratedAt,
      ...catalogData,
      paths: [...paths, ...generatedPaths],
    }, null, 2)}\n`,
  });
  // Derived in the same batch as the catalog it describes, so the two can never be committed out
  // of step: a malformed guide throws here and nothing at all is written.
  outputs.push({
    path: join(DATA_DIR, RATED_GUIDE_INDEX_FILE),
    content: serializeRatedGuideIndex(buildRatedGuideIndex(catalog, payloadByCatalogId)),
  });
  const outputPaths = outputs.map((output) => output.path);
  if (new Set(outputPaths).size !== outputPaths.length) {
    throw new Error('Vendor outputs contain duplicate file paths');
  }
  // Keep platform line endings and historical timestamps when derived content did not change.
  for (const output of outputs) {
    if (!derivedPaths.has(output.path)) continue;
    let existing;
    try {
      existing = await readFile(output.path, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    let oldValue;
    try {
      oldValue = JSON.parse(existing);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      console.warn(`Replacing invalid derived output ${output.path}: ${error.message}`);
      continue;
    }
    const newValue = JSON.parse(output.content);
    if (output.path.startsWith(`${SCRIPT_DATA_DIR}`)) {
      delete oldValue.generatedAt;
      delete newValue.generatedAt;
    }
    if (JSON.stringify(oldValue) === JSON.stringify(newValue)) output.content = existing;
  }
  await mkdir(DATA_DIR, { recursive: true });
  await mkdir(SCRIPT_DATA_DIR, { recursive: true });
  await writeOutputsAtomically(outputs);

  if (summary.length) console.table(summary);
  const bad = summary.filter((s) => s.count !== s.expected);
  if (bad.length) {
    console.warn('WARNING: counts differ from the plan\u2019s expected values:', bad);
  }
}

// A curated list has no owner mapping, so an owner-confirmed comic that only its own reviewed ledger
// publishes carries its owner-approved outside details on that ledger row instead (#1821). They are
// read only from a ledger whose digest is intact, checked by the same rule as a mapping row, and
// only for the checklist line the owner-confirmed marker names at that row's position and address,
// so a supplement can neither reach a provider-backed comic nor sit unused while the comic ships bare.
export function curatedLedgerSupplements(orderId, ledger, entries) {
  const supplements = new Map();
  const rows = (ledger?.sourceRows ?? []).filter((row) => Object.hasOwn(row, 'externalMetadataSupplement'));
  if (rows.length === 0) return supplements;
  const factual = { ...ledger };
  delete factual.ledgerDigest;
  delete factual.relationshipReview;
  if (ledger.id !== orderId || ledger.ledgerDigest !== digestCanonicalJson(factual)) {
    throw new Error(`${orderId}: a ledger supplement needs this order's ledger with an intact digest`);
  }
  for (const row of rows) {
    const id = String(row.selectedIssueId);
    const fields = supplementItemFields(row);
    const lines = entries.filter((entry) => String(entry.issueId) === id);
    if (supplements.has(id) || lines.length !== 1
      || lines[0].identityEvidenceKind !== 'owner-confirmed-identity'
      || Number(lines[0].sourceKey) !== row.sourcePosition || lines[0].url !== row.marvelIssueUrl) {
      throw new Error(`${orderId}: ledger supplement for issue ${id} does not match one owner-confirmed checklist line`);
    }
    supplements.set(id, fields);
  }
  return supplements;
}

async function loadListSupplements(order, entries) {
  const own = await loadOwnerSupplements(order);
  let ledger = null;
  try {
    ledger = JSON.parse(await readFile(join(SCRIPT_DATA_DIR, 'curated-source-ledgers', `${order.id}.json`), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  for (const [id, fields] of curatedLedgerSupplements(order.id, ledger, entries)) {
    if (own.supplements.has(id)) throw new Error(`${order.id}: issue ${id} has a supplement in both its mapping and its ledger`);
    own.supplements.set(id, fields);
    own.ownMappedIds.add(id);
  }
  return own;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
