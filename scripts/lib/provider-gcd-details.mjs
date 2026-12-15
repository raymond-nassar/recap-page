// Grand Comics Database details for a comic the provider lists but holds no details for.
//
// The owner route in owner-external-supplement.mjs fills only owner-confirmed rows, so a comic the
// provider matched but left without a cover, date or credits had no way to gain them. On 2026-12-14
// the owner chose to fill one such comic, Warlock Chronicles (1993) #8 (23490), with its release date
// and credits from a pinned Grand Comics Database record ("gcd=new_route_tonight"), crediting only its
// main story ("credits=main_story"). Constraint 2 was extended to reading its own marvel.com issue
// page for a cover address. Two reads found none, so the owner chose no cover, no label, and a note
// that names the database alone ("no_cover=note_without_cover, label=none").
//
// Everything is closed on purpose, to the guards the design review of 2026-12-14 set:
// - Only the exact bindings below can be recorded, and each must match the reviewed row at its
//   source position, so a record cannot drift onto another comic, list or position.
// - Only the release date and credits are added, and only where the provider left the comic without
//   a cover, date and credits. Never `mu`, `digitalId`, `seriesId` or `seriesName`: availability and
//   launch stay the provider's (constraints 6 and 7), and a list keeps exactly the series its own
//   provider record gave it, or none, so no series is ever invented.
// - No cover is added. The read that found none is recorded beside each row, so the absence is
//   evidence rather than an omission, and a cover would need a new decision and a new note.
// - Dates and credits are derived from the pinned record, never written here, so this file holds no
//   Grand Comics Database data of its own and stays under the MIT grant.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PROVIDER_GCD_SUPPLEMENT } from '../../src/js/lib/model.js';
import { GCD_ISSUE_URL, gcdSupplementFields, loadGcdRecords } from './gcd-issue-records.mjs';

export const PROVIDER_GCD_ROWS_PATH = 'scripts/data/owner-gcd/provider-rows.json';
export const PROVIDER_GCD_KIND = PROVIDER_GCD_SUPPLEMENT;
const WARLOCK_CHRONICLES_8 = Object.freeze({
  issueId: 23490,
  gcdIssueId: 54629,
  marvelIssueUrl: 'https://www.marvel.com/comics/issue/23490/warlock_chronicles_1993_8',
});
// The only rows the owner's decision covers. The creator list's row is in its source ledger.
export const PROVIDER_GCD_BINDINGS = Object.freeze([
  Object.freeze({ listId: 'adam-warlock-reading-order', sourcePosition: 168, ...WARLOCK_CHRONICLES_8 }),
  Object.freeze({ listId: 'thanos-reading-order', sourcePosition: 176, ...WARLOCK_CHRONICLES_8 }),
  Object.freeze({ listId: 'jim-starlins-cosmic-saga', sourcePosition: 152, ...WARLOCK_CHRONICLES_8 }),
]);
const FILE_KEYS = ['note', 'approvedBy', 'approvedAt', 'decisions', 'rows'];
const DECISIONS = ['gcd=new_route_tonight', 'credits=main_story', 'no_cover=note_without_cover', 'label=none'];
const ROW_KEYS = ['listId', 'sourcePosition', 'issueId', 'gcdIssueUrl', 'retrievedAt', 'coverRead'];
const READ_KEYS = ['url', 'retrievedAt', 'status', 'finalUrl', 'bodySha256', 'coverAddress'];

function sameKeys(value, keys, label) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), `${label} must be an object.`);
  assert.deepEqual(Object.keys(value).sort(), [...keys].sort(), `${label} has unsupported or missing fields.`);
}

function isoDate(value, label) {
  assert.match(value ?? '', /^\d{4}-\d{2}-\d{2}$/, `${label} must be a YYYY-MM-DD date.`);
  assert.equal(new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10), value, `${label} must be a calendar date.`);
}

export function bindingFor(row) {
  return PROVIDER_GCD_BINDINGS.find((binding) => binding.listId === row?.listId
    && binding.sourcePosition === row?.sourcePosition && binding.issueId === row?.issueId) ?? null;
}

// The reviewed row a record names, from the list's own mapping or a curated list's source ledger.
// A mapping's rows are the list's comics in order, so its row index is the comic's place in the list,
// which binds the position for a checklist that does not print source positions.
export function reviewedRowFor(listId, sourcePosition, root = process.cwd()) {
  for (const dir of ['cbh-mappings', 'owner-mappings']) {
    const file = path.join(root, 'scripts', 'data', dir, `${listId}.json`);
    if (fs.existsSync(file)) {
      const rows = JSON.parse(fs.readFileSync(file, 'utf8')).rows ?? [];
      const rowIndex = rows.findIndex((row) => row.sourcePosition === sourcePosition);
      return rowIndex < 0 ? null : { row: rows[rowIndex], rowIndex };
    }
  }
  const ledger = path.join(root, 'scripts', 'data', 'curated-source-ledgers', `${listId}.json`);
  if (fs.existsSync(ledger)) {
    const row = (JSON.parse(fs.readFileSync(ledger, 'utf8')).sourceRows ?? [])
      .find((candidate) => candidate.sourcePosition === sourcePosition);
    return row ? { row, rowIndex: null } : null;
  }
  return null;
}

// The Grand Comics Database names a series "Title (1993 series)"; Marvel names the issue
// "Title (1993) #8". The two must describe the same comic, or the record is another comic's.
function sameComic(record, reviewedTitle) {
  const series = String(record.seriesName).replace(/ series\)$/, ')');
  return `${series} #${record.number}` === reviewedTitle;
}

// Throws unless `row` is a complete record for one approved binding at its reviewed row.
// Returns the payload-shaped fields it adds.
export function validateProviderGcdRow(row, { reviewedRow, gcdFile = loadGcdRecords() } = {}) {
  const label = `Grand Comics Database details for ${row?.listId} position ${row?.sourcePosition}`;
  sameKeys(row, ROW_KEYS, label);
  const binding = bindingFor(row);
  assert.ok(binding, `${label}: issue ${row.issueId} at that position is not a binding the owner approved.`);
  isoDate(row.retrievedAt, `${label} retrieval`);

  assert.ok(reviewedRow, `${label}: no reviewed row at that position.`);
  assert.equal(Number(reviewedRow.selectedIssueId), binding.issueId, `${label}: the reviewed row holds a different comic.`);
  assert.equal(reviewedRow.resolutionStatus, 'exact', `${label}: the reviewed row is not an exact selection.`);
  assert.notEqual(reviewedRow.identityEvidenceKind, 'owner-confirmed-identity',
    `${label}: an owner-confirmed row takes the owner supplement route instead.`);
  assert.ok(!Object.hasOwn(reviewedRow, 'externalMetadataSupplement'), `${label}: the row already has a supplement.`);
  assert.equal(reviewedRow.marvelIssueUrl, binding.marvelIssueUrl, `${label}: the reviewed row names a different marvel.com page.`);

  const match = GCD_ISSUE_URL.exec(row.gcdIssueUrl ?? '');
  assert.ok(match && Number(match[1]) === binding.gcdIssueId, `${label}: must name Grand Comics Database issue ${binding.gcdIssueId}.`);
  const record = gcdFile.records.find((candidate) => candidate.gcdIssueId === binding.gcdIssueId);
  assert.ok(record, `${label}: no pinned Grand Comics Database record ${binding.gcdIssueId}.`);
  assert.ok(sameComic(record, reviewedRow.resolvedIssueTitle),
    `${label}: the pinned record is ${record.seriesName} #${record.number}, not ${reviewedRow.resolvedIssueTitle}.`);
  const { onSale, creators } = gcdSupplementFields(row.gcdIssueUrl, row.retrievedAt, gcdFile);

  // The note the owner approved names no cover, so the read on record must have found none.
  sameKeys(row.coverRead, READ_KEYS, `${label} cover read`);
  assert.equal(row.coverRead.url, binding.marvelIssueUrl, `${label}: the cover read must be of the comic's own marvel.com page.`);
  assert.equal(row.coverRead.finalUrl, binding.marvelIssueUrl, `${label}: the cover read was redirected.`);
  assert.equal(row.coverRead.status, 200, `${label}: the cover read did not succeed.`);
  assert.match(row.coverRead.bodySha256 ?? '', /^[0-9a-f]{64}$/, `${label}: the cover read needs its body hash.`);
  assert.ok(/^\d{4}-\d{2}-\d{2}T/.test(row.coverRead.retrievedAt ?? '') && !Number.isNaN(Date.parse(row.coverRead.retrievedAt)),
    `${label}: the cover read needs its time.`);
  assert.equal(row.coverRead.coverAddress, null, `${label}: a cover address needs its own decision and note.`);
  return { onSale, creators, metadataSourceKind: PROVIDER_GCD_KIND };
}

// Every recorded row, validated, as listId -> issueId -> { sourcePosition, fields }.
export function validateProviderGcdRows(file, { root = process.cwd(), gcdFile } = {}) {
  sameKeys(file, FILE_KEYS, 'Provider-row Grand Comics Database file');
  assert.equal(typeof file.note, 'string');
  assert.equal(file.approvedBy, 'raymond-nassar');
  isoDate(file.approvedAt, 'Provider-row approval');
  assert.deepEqual(file.decisions, DECISIONS);
  assert.ok(Array.isArray(file.rows), 'The file must hold a rows list.');
  const byList = new Map();
  for (const row of file.rows) {
    const reviewed = reviewedRowFor(row?.listId, row?.sourcePosition, root);
    const fields = validateProviderGcdRow(row, {
      reviewedRow: reviewed?.row, ...(gcdFile ? { gcdFile } : {}),
    });
    if (!byList.has(row.listId)) byList.set(row.listId, new Map());
    const list = byList.get(row.listId);
    assert.ok(!list.has(String(row.issueId)), `${row.listId} records issue ${row.issueId} twice.`);
    list.set(String(row.issueId), { sourcePosition: row.sourcePosition, rowIndex: reviewed.rowIndex, fields });
  }
  return byList;
}

// Whether a parsed checklist line is the one a record is bound to: by its printed source position,
// or, where the checklist prints none, by its place in the list, and only when the comic occurs once.
export function isBoundLine(entry, entries, bound) {
  if (entries.filter((other) => String(other.issueId) === String(entry.issueId)).length !== 1) return false;
  if (entry.sourceKey != null) return Number(entry.sourceKey) === bound.sourcePosition;
  return bound.rowIndex != null && entry.index === bound.rowIndex;
}

export function loadProviderGcdRows({ root = process.cwd(), gcdFile } = {}) {
  const file = JSON.parse(fs.readFileSync(path.join(root, PROVIDER_GCD_ROWS_PATH), 'utf8'));
  return validateProviderGcdRows(file, { root, gcdFile });
}

// Adds a record's fields to its vendored item. Only a provider-backed item the provider left without
// a cover, date and credits qualifies, and it keeps having no cover, which is what its note says. An
// item that already has details, including one this route already filled, is refused rather than
// overwritten, and so is a payload LICENSE does not name as share-alike, so CC BY-SA data never lands
// under the MIT grant. The provider's refusal, if any, stays recorded: it is still true, and it stops
// the app asking again.
export function withProviderGcdDetails(item, fields, { orderId, shareAlike }) {
  assert.ok(shareAlike, `${orderId}: issue ${item.issueId} has Grand Comics Database details, but LICENSE does not name its payload as share-alike.`);
  assert.ok(item.appViewer == null && item.issueId > 0 && item.identityEvidenceKind == null,
    `${orderId}: issue ${item.issueId} is not a provider-backed comic.`);
  assert.ok(item.metadataSourceKind == null && item.cover == null && item.onSale == null
    && (item.creators ?? []).length === 0,
  `${orderId}: issue ${item.issueId} already has details, so outside details would replace them.`);
  return {
    ...item,
    onSale: fields.onSale,
    creators: fields.creators.map(({ name, role }) => ({ name, role })),
    metadataSourceKind: fields.metadataSourceKind,
  };
}
