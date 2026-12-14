import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { issueIdsFromValue } from '../../scripts/lib/cbh-overlap.mjs';
import { buildReportForMapping, loadLibrarySnapshot } from '../../scripts/report-order-overlap.mjs';
import { registeredOwnerAdditionIds } from '../../scripts/lib/owner-guide-registry.mjs';
import { libraryDigestFor, withoutDiscoveryTags } from '../../scripts/lib/cbh-inventory.mjs';
import { depthRevisions } from '../../scripts/lib/classification-depth-revisions.mjs';
import { sourceCreditRevisions } from '../../scripts/lib/source-credit-revisions.mjs';
import { currentDescriptionLayers } from '../../scripts/lib/description-revisions.mjs';
import {
  beforeMcuEditorialEntry, beforeMcuEditorialManifest, beforeMcuEditorialPayloadText,
} from '../../scripts/lib/mcu-editorial.mjs';
import {
  beforeIdentityCatalogEntry, beforeIdentityEntry, beforeIdentityJson, beforeIdentityOrders, beforeIdentityPayload,
  identityRevisions,
} from './owner-identity-history.mjs';
import {
  amazingSpiderManGuideId, beforeAmazingSpiderManSupplementCatalogEntry,
  beforeAmazingSpiderManSupplementEntry, beforeAmazingSpiderManSupplementIssueIds,
  beforeAmazingSpiderManSupplementManifest, beforeAmazingSpiderManSupplementPayloadText,
} from './amazing-spider-man-history.mjs';
import {
  beforeWolverineCorrectionCatalogEntry, beforeWolverineCorrectionEntry,
  beforeWolverineCorrectionIssueIds, beforeWolverineCorrectionManifest,
  beforeWolverineCorrectionOrders, beforeWolverineCorrectionPayloadText,
} from './wolverine-correction-history.mjs';
import { beforeWinterSoldierCorrectionIssueIds, winterSoldierListId } from './winter-soldier-correction-history.mjs';
import { beforeUltimateSelectionIssueIds } from './ultimate-spider-man-selection-history.mjs';
import { beforeHickmanInterleaveIssueIds, beforeThorCorrectionIssueIds } from './reading-list-correction-history.mjs';
import { beforeIronManCoverCatalogEntry, beforeIronManCoverPayloadText } from './iron-man-cover-history.mjs';
import { beforeXmenFirstClassIssueIds } from './xmen-first-class-history.mjs';
import { beforeGalaCatalogEntry, beforeGalaIssueIds, beforeGalaText } from './gala-correction-history.mjs';
import {
  beforeEmperorDoomCatalogEntry, beforeEmperorDoomIssueIds, beforeEmperorDoomManifest, beforeEmperorDoomText,
} from './emperor-doom-history.mjs';
import { beforeTieInIssueIds, beforeTieInManifest } from './mcu-tie-in-history.mjs';
import {
  beforeUltimateIntroCatalogEntry, beforeUltimateIntroEntry, beforeUltimateIntroIssueIds,
  beforeUltimateIntroPayloadText,
} from './ultimate-marvel-intro-history.mjs';
import { beforeXmenEraManifest } from './xmen-era-history.mjs';
import {
  beforePublishedCorrectionCatalogEntry, beforePublishedCorrectionIssueIds, beforePublishedCorrectionManifest,
  beforePublishedCorrectionText,
} from './published-correction-history.mjs';
import { beforeFirstInstallmentManifest, beforeFirstInstallmentOrders } from './first-installment-history.mjs';
import { avengersSideTrimId, beforeAvengersSideTrimIssueIds } from './avengers-side-history.mjs';
import {
  beforeVenomChaptersCatalogEntry, beforeVenomChaptersIssueIds, beforeVenomChaptersManifest, beforeVenomChaptersOrders,
  beforeVenomChaptersPayloadFileText,
} from './venom-chapters-history.mjs';
import {
  beforeDeadpoolAdditionsCatalogEntry, beforeDeadpoolAdditionsIssueIds,
  beforeDeadpoolAdditionsManifest, beforeDeadpoolAdditionsOrders, beforeDeadpoolAdditionsPayloadFileText,
  deadpoolGuideId,
} from './deadpool-additions-history.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const curatedGuideRegistry = JSON.parse(readFileSync(
  new URL('../fixtures/curated-guide-additions.json', import.meta.url), 'utf8',
));
const registeredCuratedGuideIds = new Set(curatedGuideRegistry.guides.map(({ id }) => id));
const { sha256, ...evidence } = JSON.parse(readFileSync(
  new URL('../fixtures/reading-choice-history.json', import.meta.url), 'utf8',
));
if (createHash('sha256').update(JSON.stringify(evidence)).digest('hex') !== sha256
  || evidence.entries.length !== 13 || evidence.issueIds.length !== 89
  || new Set(evidence.entries.map(({ id }) => id)).size !== 13
  || new Set(evidence.issueIds).size !== 89
  || Object.keys(evidence.payloadEditorial).length !== 12
  || evidence.catalogEntries.length !== 13
  || new Set(evidence.catalogEntries.map(({ id }) => id)).size !== 13) {
  throw new Error('Historical reading choices do not match their captured source inputs.');
}
const entries = new Map(evidence.entries.map((entry) => [entry.id, entry]));
const catalogEntries = new Map(evidence.catalogEntries.map((entry) => [entry.id, entry]));
const { sha256: descriptionSha256, ...descriptionRevision } = JSON.parse(readFileSync(
  new URL('../fixtures/mcu-prep-description-refresh.json', import.meta.url), 'utf8',
));
if (createHash('sha256').update(JSON.stringify(descriptionRevision)).digest('hex') !== descriptionSha256
  || descriptionRevision.sourceCommit !== '1389e546de45b76844325cf149a6b7911829d360'
  || descriptionRevision.entries.length !== 10
  || new Set(descriptionRevision.entries.map(({ id }) => id)).size !== 10
  || new Set(descriptionRevision.entries.map(({ file }) => file)).size !== 10) {
  throw new Error('MCU description revision does not match its captured editorial change.');
}
const descriptions = new Map(descriptionRevision.entries.map((entry) => [entry.id, entry]));
const descriptionFiles = new Map(descriptionRevision.entries.map((entry) => [entry.file, entry]));
const { sha256: spiderSha256, ...spiderRevision } = JSON.parse(readFileSync(
  new URL('../fixtures/spider-man-best-of-saved.json', import.meta.url), 'utf8',
));
if (createHash('sha256').update(JSON.stringify(spiderRevision)).digest('hex') !== spiderSha256
  || spiderSha256 !== '9b5ad74db60d3b6f6dcf5437fbc6622e22e325a3aeaceb1297b84aae5b954d1c'
  || spiderRevision.sourceCommit !== '6454d4897ecbfa9a7af0207d83747b92e6ce08f5'
  || spiderRevision.payload.items.length !== 230
  || spiderRevision.currentIssueIds.length !== 233) {
  throw new Error('Spider-Man selection revision does not match its captured source inputs.');
}
const spiderOriginalIds = spiderRevision.payload.items.map((item) => String(item.issueId));
export const spiderManSelectionItemDelta = spiderRevision.currentIssueIds.length - spiderOriginalIds.length;
const tempDirs = new Set();
let snapshotPromise;
const capturedReviewLibraries = new Map();
let identityBaselineDepthEntries;

after(async () => {
  await Promise.all([...tempDirs].map((dir) => rm(dir, { recursive: true, force: true })));
});

function requireCurrentDescription(entry, revision) {
  if (entry.id !== revision.id) {
    throw new Error(`${revision.file}: MCU description identity does not match ${revision.id}`);
  }
  if (entry.description !== revision.after) {
    throw new Error(`${revision.id}: expected exact current description before historical reconstruction`);
  }
}

// A copy revision is not a new source approval. Replay only its exact, checked inverse.
export function historicalMcuDescriptionEntry(entry) {
  entry = beforeUltimateIntroEntry(entry);
  entry = withoutDiscoveryTags(beforeMcuEditorialEntry(entry));
  const file = entry.out ?? entry.file;
  const revision = descriptions.get(entry.id) ?? descriptionFiles.get(file);
  if (!revision) return entry;
  requireCurrentDescription(entry, revision);
  if (file !== revision.file
    || (Object.hasOwn(entry, 'out') && entry.out !== revision.file)
    || (Object.hasOwn(entry, 'file') && entry.file !== revision.file)) {
    throw new Error(`${revision.id}: MCU description payload identity does not match ${revision.file}`);
  }
  return { ...entry, description: revision.before };
}

export function historicalMcuDescriptionManifest(manifest) {
  manifest = beforeFirstInstallmentManifest(manifest);
  const original = beforeMcuEditorialManifest({
    ...manifest, lists: manifest.lists.map((entry) => beforeIdentityEntry(entry)),
  }, { restoreWithdrawal: true });
  return { ...original, lists: original.lists.map(historicalMcuDescriptionEntry) };
}

export function historicalMcuDescriptionPayloadText(file, text) {
  text = beforeUltimateIntroPayloadText(file, text);
  const current = JSON.parse(text);
  sourceCreditRevisions.assertLatest(current, file);
  text = `${JSON.stringify(sourceCreditRevisions.undo(current, file), null, 2)}\n`;
  text = `${JSON.stringify(beforeIdentityPayload(file, JSON.parse(text)), null, 2)}\n`;
  text = beforeMcuEditorialPayloadText(file, text);
  const revision = descriptionFiles.get(file);
  if (!revision) return text;
  requireCurrentDescription(JSON.parse(text), revision);
  const header = `  "description": ${JSON.stringify(revision.after)},`;
  const headers = text.match(/^ {2}"description": .+,\r?$/gm) ?? [];
  if (headers.length !== 1 || headers[0].replace(/\r$/, '') !== header) {
    throw new Error(`${file}: expected one exact top-level MCU description header`);
  }
  return text.replace(header, () => `  "description": ${JSON.stringify(revision.before)},`);
}

// A path naming a list that a reconstructed library leaves out was itself added after that review,
// so it leaves with the list, as libraryDigestExcludingOrders already drops it for CBH evidence.
// The owner pipeline differs: loadCurrentOwnerLibrary removes the guide under review from the lists
// but keeps every path, so owner reconstructions name that guide and its peers as present.
export function pathsWithinLists(paths, lists, presentIds = []) {
  if (!Array.isArray(paths)) return paths;
  const ids = new Set([...lists.map((entry) => entry.id), ...presentIds]);
  return paths.filter((entry) => (entry.steps ?? []).every((step) => ids.has(step)));
}

// Source approvals bind the original names and vectors, not the later catalog's renamed choices.
export function historicalReadingChoiceManifest(manifest) {
  manifest = beforeDeadpoolAdditionsManifest(depthRevisions.undoManifest(beforePublishedCorrectionManifest(
    beforeVenomChaptersManifest(beforeEmperorDoomManifest(manifest)))));
  manifest = beforeXmenEraManifest(beforeFirstInstallmentManifest(manifest));
  const beforeSupplement = {
    ...manifest, lists: manifest.lists.map((entry) =>
      beforeWolverineCorrectionEntry(beforeAmazingSpiderManSupplementEntry(entry))),
  };
  const lists = historicalMcuDescriptionManifest(beforeSupplement).lists
    .filter(({ id }) => id !== 'avengers-doomsday-secret-wars'
      && !registeredOwnerAdditionIds.includes(id) && !registeredCuratedGuideIds.has(id))
    .map((entry) => {
      if (entry.id === spiderRevision.manifestEntry.id) {
        // Discovery tags arrived after both captured contracts and are not part of either selection.
        const untagged = withoutDiscoveryTags(entry);
        if (JSON.stringify(untagged) !== JSON.stringify(spiderRevision.currentManifestEntry)
          && JSON.stringify(untagged) !== JSON.stringify(spiderRevision.manifestEntry)) {
          throw new Error('Spider-Man manifest differs from both captured selection contracts.');
        }
        return structuredClone(spiderRevision.manifestEntry);
      }
      return entries.has(entry.id) ? structuredClone(entries.get(entry.id)) : entry;
    });
  return {
    ...manifest,
    lists,
    ...(Object.hasOwn(manifest, 'paths') ? { paths: pathsWithinLists(manifest.paths, lists) } : {}),
  };
}

export function historicalReadingChoiceIssueIds(id, currentIds) {
  currentIds = beforeGalaIssueIds(id, beforeEmperorDoomIssueIds(id, currentIds));
  currentIds = beforePublishedCorrectionIssueIds(id, beforeVenomChaptersIssueIds(id, currentIds));
  if (id === 'ultimate-marvel-intro') return beforeUltimateIntroIssueIds(currentIds);
  if (id === 'xmen-claremont') return beforeXmenFirstClassIssueIds(currentIds);
  if (id === 'thor-best-of') return beforeThorCorrectionIssueIds(currentIds);
  if (id === 'hickman-full') return beforeHickmanInterleaveIssueIds(currentIds);
  if (id === avengersSideTrimId) return beforeAvengersSideTrimIssueIds(currentIds);
  if (id === 'ultimate-spider-man-reading-order') return beforeUltimateSelectionIssueIds(currentIds);
  if (id === 'wolverine-reading-order') return beforeWolverineCorrectionIssueIds(currentIds);
  if (id === winterSoldierListId) return beforeWinterSoldierCorrectionIssueIds(currentIds);
  if (id === amazingSpiderManGuideId) return beforeAmazingSpiderManSupplementIssueIds(currentIds);
  if (id === deadpoolGuideId) return beforeDeadpoolAdditionsIssueIds(currentIds);
  if (id === spiderRevision.manifestEntry.id) {
    const ids = currentIds.map(String);
    if (JSON.stringify(ids) !== JSON.stringify(spiderRevision.currentIssueIds)
      && JSON.stringify(ids) !== JSON.stringify(spiderOriginalIds)) {
      throw new Error('Spider-Man issue vector differs from both captured selection contracts.');
    }
    return [...spiderOriginalIds];
  }
  const identityOriginal = beforeIdentityOrders([{ id, issueIds: currentIds }])[0];
  if (identityOriginal.issueIds !== currentIds) return identityOriginal.issueIds;
  return id === 'hickman-minimal' ? evidence.issueIds.map(String) : currentIds;
}

export function historicalSpiderManSelectionLibraryDigest(manifest, orders, { presentIds = [] } = {}) {
  const revisions = new Map(depthRevisions.entries.map((entry) => [entry.id, entry]));
  manifest = {
    ...manifest,
    lists: manifest.lists.map((entry) => {
      const revision = revisions.get(entry.id);
      if (!revision || entry.depth !== revision.before) return depthRevisions.undoEntry(entry);
      identityBaselineDepthEntries ??= new Map(beforeIdentityJson(
        'src/data/curated-lists.json', 'f3a614417b22733cc68e15946e894fba8263454c',
      ).lists.map((item) => [item.id, item]));
      if (JSON.stringify(entry) !== JSON.stringify(identityBaselineDepthEntries.get(entry.id))) {
        throw new Error(`${entry.id}: historical depth entry differs from the captured identity baseline.`);
      }
      return entry;
    }),
  };
  manifest = beforeWolverineCorrectionManifest(beforeFirstInstallmentManifest(beforeDeadpoolAdditionsManifest(
    beforeVenomChaptersManifest(manifest))));
  orders = beforeWolverineCorrectionOrders(beforeFirstInstallmentOrders(beforeDeadpoolAdditionsOrders(
    beforeVenomChaptersOrders(orders))));
  manifest = {
    ...manifest,
    lists: manifest.lists.map((entry) => beforeIdentityEntry(beforeAmazingSpiderManSupplementEntry(entry))),
  };
  orders = beforeIdentityOrders(orders);
  const earlier = new Map(manifest.lists.filter((entry) =>
    entry.description === descriptions.get(entry.id)?.before).map((entry) => [entry.id, entry.description]));
  manifest = beforeMcuEditorialManifest({
    ...manifest,
    lists: manifest.lists.map((entry) => entry.description === descriptions.get(entry.id)?.before
      ? { ...entry, description: descriptions.get(entry.id).after } : entry),
  }, { restoreWithdrawal: true });
  manifest.lists = manifest.lists.map((entry) => earlier.has(entry.id)
    ? { ...entry, description: earlier.get(entry.id) } : entry);
  if (manifest.lists.some(({ id }) => id === 'marvel-multiverse')
    && !orders.some(({ id }) => id === 'marvel-multiverse')) {
    const payload = JSON.parse(readFileSync(new URL('../../src/data/marvel_multiverse.json', import.meta.url), 'utf8'));
    orders = [...orders, { id: payload.id, issueIds: issueIdsFromValue(payload) }]
      .sort((left, right) => left.id.localeCompare(right.id));
  }
  const recordedManifest = {
    ...manifest,
    lists: manifest.lists.map((entry) => {
      if (entry.id !== spiderRevision.manifestEntry.id) return entry;
      if (JSON.stringify(withoutDiscoveryTags(entry)) !== JSON.stringify(spiderRevision.currentManifestEntry)
        && JSON.stringify(withoutDiscoveryTags(entry)) !== JSON.stringify(spiderRevision.manifestEntry)) {
        throw new Error('Spider-Man manifest differs from both captured selection contracts.');
      }
      return structuredClone(spiderRevision.manifestEntry);
    }),
  };
  const recordedOrders = orders.map((entry) => ({
    ...entry,
    issueIds: [spiderRevision.manifestEntry.id, amazingSpiderManGuideId].includes(entry.id)
      ? historicalReadingChoiceIssueIds(entry.id, entry.issueIds) : entry.issueIds,
  }));
  if (Object.hasOwn(recordedManifest, 'paths')) {
    recordedManifest.paths = pathsWithinLists(recordedManifest.paths, recordedManifest.lists, presentIds);
  }
  return libraryDigestFor(recordedManifest, recordedOrders);
}

function capturedReviewLibrary(sourceCommit) {
  if (!/^[a-f0-9]{40}$/.test(sourceCommit)) throw new Error('Review library source commit is invalid.');
  if (capturedReviewLibraries.has(sourceCommit)) return capturedReviewLibraries.get(sourceCommit);
  const readAtReview = (file) => JSON.parse(execFileSync('git', [
    'show', `${sourceCommit}:${file}`,
  ], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
  const manifest = readAtReview('src/data/curated-lists.json');
  const catalog = readAtReview('src/data/catalog.json');
  const files = new Map(manifest.lists.map(({ id, out }) => [id, out]));
  for (const entry of catalog.lists) {
    if (files.has(entry.id) && files.get(entry.id) !== entry.file) {
      throw new Error(`Review payload differs between rosters for ${entry.id}.`);
    }
    files.set(entry.id, entry.file);
  }
  if (!files.has('marvel-multiverse')) files.set('marvel-multiverse', 'marvel_multiverse.json');
  const ids = new Set(files.keys());
  const orders = [...ids].sort().map((id) => {
    const file = files.get(id) ?? (id === 'marvel-multiverse' ? 'marvel_multiverse.json' : null);
    if (!file) throw new Error(`Review payload is missing for ${id}.`);
    const payload = readAtReview(`src/data/${file}`);
    return { id, issueIds: issueIdsFromValue(payload).map(String) };
  });
  const snapshot = { manifest, orders };
  capturedReviewLibraries.set(sourceCommit, snapshot);
  return snapshot;
}

export function capturedReviewLibraryDigest(orders, expectedDigest) {
  const orderIds = new Set(orders.map((entry) => String(entry.id ?? entry.orderId)));
  if (orderIds.size !== orders.length || !orderIds.size) {
    throw new Error('Recorded review library contains duplicate or missing peer IDs.');
  }
  if (!Array.isArray(identityRevisions.reviewLibrarySnapshots)) {
    throw new Error('Captured review library snapshots are missing.');
  }
  const review = identityRevisions.reviewLibrarySnapshots.find(({ libraryDigest }) =>
    libraryDigest === expectedDigest);
  if (!review) throw new Error(`Review library digest ${expectedDigest} has no captured source commit.`);
  const snapshot = capturedReviewLibrary(review.sourceCommit);
  const sourceIds = new Set(snapshot.orders.map(({ id }) => id));
  if (orderIds.has(review.excludedId) || [...orderIds].some((id) => !sourceIds.has(id))) {
    throw new Error('Recorded review peers differ from their captured source roster.');
  }
  const digest = libraryDigestFor({
    ...snapshot.manifest,
    lists: snapshot.manifest.lists.filter(({ id }) => orderIds.has(id)),
  }, snapshot.orders.filter(({ id }) => orderIds.has(id)));
  if (digest !== expectedDigest) {
    throw new Error(`Captured review library digest ${digest} differs from approved ${expectedDigest}.`);
  }
  return digest;
}

export function historicalReadingChoiceCatalogEntry(entry) {
  entry = beforeGalaCatalogEntry(beforeEmperorDoomCatalogEntry(entry));
  entry = beforeDeadpoolAdditionsCatalogEntry(depthRevisions.undoEntry(beforePublishedCorrectionCatalogEntry(
    beforeVenomChaptersCatalogEntry(entry))));
  entry = beforeUltimateIntroCatalogEntry(entry);
  entry = beforeIronManCoverCatalogEntry(beforeWolverineCorrectionCatalogEntry(entry));
  entry = beforeIdentityCatalogEntry(beforeAmazingSpiderManSupplementCatalogEntry(entry));
  if (entry.id === spiderRevision.manifestEntry.id) {
    if (entry.name !== spiderRevision.currentManifestEntry.name
      || entry.description !== spiderRevision.currentManifestEntry.description
      || entry.count !== spiderRevision.currentIssueIds.length) {
      throw new Error('Spider-Man catalog differs from the captured current selection.');
    }
    return structuredClone(spiderRevision.catalogEntry);
  }
  const original = historicalMcuDescriptionEntry(entry);
  return catalogEntries.has(entry.id) ? structuredClone(catalogEntries.get(entry.id)) : original;
}

export async function historicalReadingChoicePayloadText(file) {
  const sourcePath = path.resolve(root, file);
  const relative = path.relative(root, sourcePath);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error('Historical payload sources must remain inside the repository.');
  }
  const payloadFile = path.relative(path.join(root, 'src', 'data'), sourcePath);
  if (payloadFile === spiderRevision.manifestEntry.out) {
    const payload = JSON.parse(await readFile(sourcePath, 'utf8'));
    historicalReadingChoiceIssueIds(payload.id, issueIdsFromValue(payload));
    if (payload.name !== spiderRevision.currentManifestEntry.name
      || payload.description !== spiderRevision.currentManifestEntry.description) {
      throw new Error('Spider-Man payload differs from the captured current editorial selection.');
    }
    return `${JSON.stringify(spiderRevision.payload, null, 2)}\n`;
  }
  if (payloadFile === 'hickman_minimal.json') {
    throw new Error('The rewritten fast-track payload requires its original metadata, not only its historical vector.');
  }
  let text = beforeDeadpoolAdditionsPayloadFileText(payloadFile,
    beforePublishedCorrectionText(path.relative(root, sourcePath),
      beforeVenomChaptersPayloadFileText(payloadFile,
        beforeGalaText(sourcePath, beforeEmperorDoomText(sourcePath, await readFile(sourcePath, 'utf8'))))));
  text = beforeIronManCoverPayloadText(payloadFile, beforeWolverineCorrectionPayloadText(payloadFile, text));
  if (payloadFile === 'amazing_spider_man_reading_order_modern_marvel_era.json') {
    text = beforeAmazingSpiderManSupplementPayloadText(text);
  }
  text = historicalMcuDescriptionPayloadText(payloadFile, text);
  const editorial = evidence.payloadEditorial[payloadFile];
  if (!editorial) return text;
  for (const [field, value] of Object.entries(editorial)) {
    const header = new RegExp(`^  "${field}": .+,$`, 'm');
    if (!header.test(text)) throw new Error(`Missing historical payload header ${field} in ${file}`);
    text = text.replace(header, () => `  "${field}": ${JSON.stringify(value)},`);
  }
  return text;
}

export async function loadHistoricalReadingChoiceLibrary(options = {}) {
  if (options.manifestFile || options.payloadDir) return loadLibrarySnapshot(options);
  if (!snapshotPromise) {
    snapshotPromise = (async () => {
      const live = JSON.parse(await readFile(path.join(root, 'src', 'data', 'curated-lists.json'), 'utf8'));
      const manifest = historicalReadingChoiceManifest(live);
      const dir = await mkdtemp(path.join(os.tmpdir(), 'reading-choice-history-'));
      tempDirs.add(dir);
      const payloadDir = path.join(dir, 'payloads');
      const manifestFile = path.join(dir, 'manifest.json');
      await mkdir(payloadDir);
      await writeFile(manifestFile, `${JSON.stringify(manifest)}\n`);
      await Promise.all(manifest.lists.map(async (entry) => {
        const file = entry.out || `${entry.id}.json`;
        if (path.basename(file) !== file) throw new Error(`Unsafe historical payload filename: ${file}`);
        const payload = JSON.parse(await readFile(path.join(root, 'src', 'data', file), 'utf8'));
        const issueIds = historicalReadingChoiceIssueIds(entry.id, issueIdsFromValue(payload));
        await writeFile(path.join(payloadDir, file), `${JSON.stringify({ issueIds })}\n`);
      }));
      return { ...await loadLibrarySnapshot({ manifestFile, payloadDir }), manifestFile, payloadDir };
    })();
  }
  return snapshotPromise;
}

export async function loadBeforeAmazingSpiderManSupplementLibrary(currentManifest) {
  currentManifest = beforeDeadpoolAdditionsManifest(depthRevisions.undoManifest(
    beforePublishedCorrectionManifest(beforeVenomChaptersManifest(beforeEmperorDoomManifest(currentManifest)))));
  const manifest = beforeWolverineCorrectionManifest(beforeAmazingSpiderManSupplementManifest(
    beforeXmenEraManifest(beforeTieInManifest(beforeFirstInstallmentManifest(currentManifest)))));
  const dir = await mkdtemp(path.join(os.tmpdir(), 'amazing-spider-man-history-'));
  tempDirs.add(dir);
  const payloadDir = path.join(dir, 'payloads');
  await mkdir(payloadDir);
  await Promise.all(manifest.lists.map(async (entry) => {
    const file = entry.out || `${entry.id}.json`;
    if (path.basename(file) !== file) throw new Error(`Unsafe historical payload filename: ${file}`);
    const payload = JSON.parse(await readFile(path.join(root, 'src', 'data', file), 'utf8'));
    const current = beforePublishedCorrectionIssueIds(entry.id,
      beforeVenomChaptersIssueIds(entry.id, beforeGalaIssueIds(entry.id,
        beforeEmperorDoomIssueIds(entry.id, issueIdsFromValue(payload)))));
    const ids = beforeTieInIssueIds(entry.id, entry.id === deadpoolGuideId
      ? beforeDeadpoolAdditionsIssueIds(current) : current);
    const issueIds = entry.id === 'xmen-claremont' ? beforeXmenFirstClassIssueIds(ids)
      : entry.id === 'ultimate-spider-man-reading-order' ? beforeUltimateSelectionIssueIds(ids)
        : entry.id === amazingSpiderManGuideId ? beforeAmazingSpiderManSupplementIssueIds(ids)
          : entry.id === 'wolverine-reading-order' ? beforeWolverineCorrectionIssueIds(ids)
            : entry.id === 'thor-best-of' ? beforeThorCorrectionIssueIds(ids)
              : entry.id === 'hickman-full' ? beforeHickmanInterleaveIssueIds(ids)
                : entry.id === avengersSideTrimId ? beforeAvengersSideTrimIssueIds(ids)
                  : entry.id === winterSoldierListId ? beforeWinterSoldierCorrectionIssueIds(ids)
                    : entry.id === 'ultimate-marvel-intro' ? beforeUltimateIntroIssueIds(ids) : ids;
    await writeFile(path.join(payloadDir, file), `${JSON.stringify({ issueIds })}\n`);
  }));
  return { ...await loadLibrarySnapshot({ manifest, payloadDir }), payloadDir };
}

export async function loadBeforeWolverineCorrectionLibrary() {
  // This library predates the #1715 creator-name removal as well.
  const live = currentDescriptionLayers.undoManifest(beforePublishedCorrectionManifest(beforeVenomChaptersManifest(
    beforeEmperorDoomManifest(JSON.parse(await readFile(path.join(root, 'src', 'data', 'curated-lists.json'), 'utf8'))))));
  const manifest = beforeWolverineCorrectionManifest(beforeXmenEraManifest(beforeTieInManifest(
    beforeFirstInstallmentManifest(beforeDeadpoolAdditionsManifest(depthRevisions.undoManifest(live))))));
  const dir = await mkdtemp(path.join(os.tmpdir(), 'wolverine-history-'));
  tempDirs.add(dir);
  const payloadDir = path.join(dir, 'payloads');
  await mkdir(payloadDir);
  await Promise.all(manifest.lists.map(async (entry) => {
    const file = entry.out || `${entry.id}.json`;
    if (path.basename(file) !== file) throw new Error(`Unsafe historical payload filename: ${file}`);
    const payload = JSON.parse(await readFile(path.join(root, 'src', 'data', file), 'utf8'));
    const current = beforePublishedCorrectionIssueIds(entry.id,
      beforeVenomChaptersIssueIds(entry.id, beforeGalaIssueIds(entry.id,
        beforeEmperorDoomIssueIds(entry.id, issueIdsFromValue(payload)))));
    const ids = beforeTieInIssueIds(entry.id, entry.id === deadpoolGuideId
      ? beforeDeadpoolAdditionsIssueIds(current) : current);
    const issueIds = entry.id === 'xmen-claremont' ? beforeXmenFirstClassIssueIds(ids)
      : entry.id === 'ultimate-spider-man-reading-order' ? beforeUltimateSelectionIssueIds(ids)
        : entry.id === 'wolverine-reading-order' ? beforeWolverineCorrectionIssueIds(ids)
          : entry.id === 'thor-best-of' ? beforeThorCorrectionIssueIds(ids)
            : entry.id === 'hickman-full' ? beforeHickmanInterleaveIssueIds(ids)
              : entry.id === avengersSideTrimId ? beforeAvengersSideTrimIssueIds(ids)
                : entry.id === winterSoldierListId ? beforeWinterSoldierCorrectionIssueIds(ids)
                  : entry.id === 'ultimate-marvel-intro' ? beforeUltimateIntroIssueIds(ids) : ids;
    await writeFile(path.join(payloadDir, file), `${JSON.stringify({ issueIds })}\n`);
  }));
  return { ...await loadLibrarySnapshot({ manifest, payloadDir }), payloadDir };
}

export async function buildHistoricalReadingChoiceReport(mappingPath, peerPaths = [], options = {}) {
  const library = await loadHistoricalReadingChoiceLibrary(options);
  const historicalPath = async (file) => {
    const text = await readFile(file, 'utf8');
    const earlier = beforeGalaText(file, beforeEmperorDoomText(file, text));
    if (earlier === text) return file;
    const dir = await mkdtemp(path.join(os.tmpdir(), 'gala-mapping-history-'));
    tempDirs.add(dir);
    const target = path.join(dir, path.basename(file));
    await writeFile(target, earlier);
    return target;
  };
  return buildReportForMapping(await historicalPath(mappingPath), await Promise.all(peerPaths.map(historicalPath)), {
    ...options,
    manifestFile: library.manifestFile ?? options.manifestFile,
    payloadDir: library.payloadDir ?? options.payloadDir,
  });
}
