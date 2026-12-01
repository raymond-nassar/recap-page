import { issuePageUrl } from '../../src/js/lib/issuePageUrl.js';
import { taggedViewer } from '../../src/js/lib/marvelComicsAppUrl.js';

// These are the title, number and year rules used for the owner's first offline export import.
const HEADER = 'issue_id,series_id,series_title,title,issue_number,issue_sort,publication_date,url,sort_order';
const normalTitle = (text) => String(text).toLowerCase().replace(/\u2019/g, "'")
  .replace(/&/g, ' and ').replace(/^the\s+/, '').replace(/\bthe\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
const seriesBase = (text) => String(text || '').replace(/\s*\(\d{4}[^)]*\)\s*$/, '').trim();
const normalNumber = (text) => {
  const number = String(text).trim().replace(/^#/, '');
  return /^-?\d+$/.test(number) ? String(parseInt(number, 10)) : number.toLowerCase();
};
const key = (series, number) => `${normalTitle(series)}#${normalNumber(number)}`;

export function parseExportCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closed = false;
  const input = text.replace(/^\ufeff/, '');
  for (let i = 0; i < input.length; i += 1) {
    const c = input[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (input[i + 1] === '"') { field += '"'; i += 1; }
      else { quoted = false; closed = true; }
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(field);
      field = '';
      closed = false;
      if (c !== ',') {
        if (c === '\r' && input[i + 1] === '\n') i += 1;
        rows.push(row);
        row = [];
      }
    } else if (c === '"' && !field && !closed) {
      quoted = true;
    } else {
      if (closed || c === '"') throw new Error('Malformed export CSV quoting');
      field += c;
    }
  }
  if (quoted) throw new Error('Unclosed export CSV quote');
  if (field || row.length || closed) rows.push([...row, field]);
  if (rows.shift()?.join(',') !== HEADER) throw new Error('Unknown export CSV header');
  const headers = HEADER.split(',');
  const numbers = new Set();
  return rows.map((cells, i) => {
    if (cells.length !== headers.length) throw new Error(`Malformed export row ${i + 2}`);
    const record = Object.fromEntries(headers.map((name, at) => [name, cells[at]]));
    const date = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(record.publication_date);
    if (!/^[1-9]\d{0,8}$/.test(record.issue_id) || numbers.has(record.issue_id)
      || record.url !== `https://www.marvelcomicsapp.com/viewer/${record.issue_id}` || !date) {
      throw new Error(`Invalid export identity, viewer address or date at row ${i + 2}`);
    }
    const parsedDate = new Date(Date.UTC(+date[3], +date[1] - 1, +date[2]));
    if (parsedDate.getUTCFullYear() !== +date[3] || parsedDate.getUTCMonth() !== +date[1] - 1
      || parsedDate.getUTCDate() !== +date[2]) throw new Error(`Invalid export date at row ${i + 2}`);
    numbers.add(record.issue_id);
    return record;
  });
}

export function matchExportCsv(text, items, occurrences = items) {
  const index = new Map();
  const seen = new Set();
  for (const item of items) {
    if (!Number.isInteger(item.issueId) || item.issueId <= 0 || seen.has(item.issueId)) continue;
    seen.add(item.issueId);
    const k = key(seriesBase(item.seriesName), item.number);
    index.set(k, [...(index.get(k) ?? []), item]);
  }
  const records = parseExportCsv(text);
  const rows = records.map((record) => {
    const result = { status: 'unmatched', appLinks: [record.url] };
    const parsed = /^(.*?)\s*#\s*([^\s#]+)\s*$/.exec(`${seriesBase(record.series_title)} #${record.issue_number}`);
    if (!record.issue_number || !parsed) return result;
    const series = parsed[1].replace(/\s+Vol\.?\s*\d+\b/i, '').replace(/\s+/g, ' ').trim();
    const candidates = index.get(key(series, parsed[2])) ?? [];
    const year = +record.publication_date.slice(-4);
    const saleYear = (item) => /^(\d{4})/.exec(String(item.onSale ?? ''))?.[1];
    const exact = candidates.filter((item) => +saleYear(item) === year);
    if (exact.length === 1) return { ...result, status: 'exact', issueId: exact[0].issueId };
    if (exact.length > 1) return { ...result, status: 'ambiguous' };
    const shifted = candidates.filter((item) => +saleYear(item) + 1 === year
      && +String(item.onSale).slice(5, 7) >= 9);
    return shifted.length === 1
      ? { ...result, status: 'ambiguous', ambiguity: 'cover-year-shift', issueId: shifted[0].issueId }
      : result;
  });
  addDetailsSlugMatches(records, rows, occurrences);
  return rows;
}

const DETAILS_SLUG = /\/([a-z0-9][a-z0-9_-]*_\d{4}_(?:[1-9]\d*|0))\/?$/;
const EXPORT_SERIES = /^([a-z0-9]+(?:[ -][a-z0-9]+)*) \((\d{4})(?:\s*-\s*(?:\d{4})?)?\)$/i;
const ISSUE_NUMBER = /^(?:[1-9]\d*|0)$/;

function addToSet(map, key, value) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
}

function addDetailsSlugMatches(records, rows, occurrences) {
  const slugOwners = new Map();
  const itemsById = new Map();
  const tagged = new Set();
  for (const item of occurrences) {
    const viewer = taggedViewer(item);
    if (viewer) tagged.add(viewer);
    if (!Number.isSafeInteger(item.issueId) || item.issueId <= 0) continue;
    if (!itemsById.has(item.issueId)) itemsById.set(item.issueId, { items: [], slugs: new Set() });
    const evidence = itemsById.get(item.issueId);
    evidence.items.push(item);
    const slug = DETAILS_SLUG.exec(issuePageUrl(item.url, item.issueId) ?? '')?.[1];
    if (!slug) continue;
    evidence.slugs.add(slug);
    addToSet(slugOwners, slug, item.issueId);
  }

  const exportRowsBySlug = new Map();
  const exactViewers = new Map();
  records.forEach((record, i) => {
    const result = rows[i];
    if (result.status === 'exact') addToSet(exactViewers, result.issueId, record.issue_id);
    const series = EXPORT_SERIES.exec(record.series_title);
    if (!series || !ISSUE_NUMBER.test(record.issue_number)) return;
    const slug = `${series[1].toLowerCase().replaceAll(' ', '_')}_${series[2]}_${record.issue_number}`;
    addToSet(exportRowsBySlug, slug, i);
  });

  for (const [slug, ids] of slugOwners) {
    const hits = exportRowsBySlug.get(slug);
    if (ids.size !== 1 || hits?.size !== 1) continue;
    const [issueId] = ids;
    const { items, slugs } = itemsById.get(issueId);
    if (slugs.size !== 1) continue;
    const [i] = hits;
    const record = records[i];
    const result = rows[i];
    if (result.status === 'exact' || (result.status !== 'unmatched' && result.issueId !== issueId)
      || exactViewers.has(issueId) || tagged.has(record.issue_id)) continue;
    const exportYear = +record.publication_date.slice(-4);
    // The volume year in a slug is not its sale year. A distant known sale date is still evidence
    // against a match, such as a later edition cataloged under the original graphic novel slug.
    const contradicts = items.some((item) => {
      const year = /^(\d{4})/.exec(String(item.onSale ?? ''))?.[1];
      return (year && Math.abs(+year - exportYear) > 1)
        || (item.number != null && item.number !== '' && normalNumber(item.number) !== record.issue_number)
        || item.variant || item.variantLabel;
    });
    if (!contradicts) rows[i] = { status: 'exact', issueId, appLinks: result.appLinks, match: 'details-slug' };
  }
}
