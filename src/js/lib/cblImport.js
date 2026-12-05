import { MAX_DESCRIPTION, MAX_NAME } from './model.js';
import { safeFile } from './catalog.js';

export const MAX_CBL_BYTES = 2_000_000;
export const MAX_CBL_BOOKS = 10_000;
const MAX_DEPTH = 32;
const SOURCE_PREFIX = '<!-- recap:cbl-import:1 -->\n';
const ROW_PREFIX = '- [ ] ';
const BAD_TEXT = /[<>\p{Cc}\p{Cf}\p{Cs}]/gu;
const YEAR = /^[1-9]\d{3}$/;
const DECLARATION = /^<\?xml\s+version\s*=\s*(["'])1\.0\1(?:\s+encoding\s*=\s*(["'])([-a-zA-Z0-9]+)\2)?(?:\s+standalone\s*=\s*(["'])(?:yes|no)\4)?\s*\?>/;
const MAX_FILENAME = 255;

const CONTINUATIONS = [
  [['Journey into Mystery', '1952'], ['Thor', '1966'], 126, 502], // https://comicvine.gamespot.com/journey-into-mystery/4050-1497/
  [['Strange Tales', '1951'], ['Doctor Strange', '1968'], 169, 183], // https://marvel.fandom.com/wiki/Strange_Tales_Vol_1
  [['Tales of Suspense', '1959'], ['Captain America', '1968'], 100, 454], // https://www.comichron.com/faq/legacynumberingatmarvel.html
  [['West Coast Avengers', '1985'], ['Avengers West Coast', '1989'], 47, 102], // https://comicvine.gamespot.com/west-coast-avengers/4050-3521/
];

export function decodeCbl(input) {
  const isText = typeof input === 'string';
  if (isText && input.length > MAX_CBL_BYTES) throw new RangeError('cbl-size');
  const bytes = isText ? new TextEncoder().encode(input) : input;
  if (!(bytes instanceof Uint8Array)) throw new TypeError('cbl-input');
  if (!bytes.length || bytes.length > MAX_CBL_BYTES) throw new RangeError('cbl-size');
  const [a, b] = bytes;
  const encoding = !isText && a === 0xff && b === 0xfe ? 'utf-16le'
    : !isText && a === 0xfe && b === 0xff ? 'utf-16be' : 'utf-8';
  const text = isText ? input.replace(/^\uFEFF/, '') : new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (/\0|\p{Cs}/u.test(text)) throw new TypeError('cbl-encoding');
  return { text, encoding: isText ? null : encoding };
}

function inspectXml(text, encoding) {
  const declaration = DECLARATION.exec(text);
  const declared = declaration?.[3]?.toLowerCase();
  if (declared != null && (!['utf-8', 'utf-16', 'utf-16le', 'utf-16be'].includes(declared)
    || (encoding && declared !== encoding && !(declared === 'utf-16' && encoding.startsWith('utf-16'))))) {
    throw new TypeError('cbl-encoding');
  }
  // Reject declarations before DOMParser sees them and bound the tree before constructing it.
  const bookTags = [];
  let depth = 0;
  for (let at = declaration?.[0].length ?? 0; (at = text.indexOf('<', at)) !== -1;) {
    const endMarker = text.startsWith('<!--', at) ? '-->' : text.startsWith('<![CDATA[', at) ? ']]>' : null;
    if (endMarker) {
      const end = text.indexOf(endMarker, at + (endMarker === '-->' ? 4 : 9));
      if (end === -1) throw new TypeError('cbl-xml');
      at = end + endMarker.length;
      continue;
    }
    if (text.startsWith('<!', at) || text.startsWith('<?', at)) throw new TypeError('cbl-declaration');
    const close = text[at + 1] === '/';
    const book = !close && text.startsWith('<Book', at) && /[\s/>]/.test(text[at + 5] ?? '');
    let lossy = false;
    let end = at + 1;
    for (; end < text.length && text[end] !== '>'; end += 1) {
      if (text[end] === '<') throw new TypeError('cbl-xml');
      if (text[end] !== '"' && text[end] !== "'") continue;
      const quoteEnd = text.indexOf(text[end], end + 1);
      if (quoteEnd === -1) throw new TypeError('cbl-xml');
      if (book && /[\r\n\t]/.test(text.slice(end + 1, quoteEnd))) lossy = true;
      end = quoteEnd;
    }
    if (end === text.length || (close && --depth < 0)) throw new TypeError('cbl-xml');
    if (!close && text[end - 1] !== '/' && ++depth > MAX_DEPTH) throw new RangeError('cbl-depth');
    if (book) {
      bookTags.push(lossy);
      if (bookTags.length > MAX_CBL_BOOKS) throw new RangeError('cbl-book-count');
    }
    at = end + 1;
  }
  if (depth !== 0) throw new TypeError('cbl-xml');
  return bookTags;
}

function clean(value, max = MAX_NAME) {
  return value == null ? '' : value.replace(BAD_TEXT, '').trim().slice(0, max).replace(/\p{Cs}/gu, '');
}

function onlyNamedChildren(node, name) {
  return [...node.children].filter((child) => child.nodeName === name && !child.namespaceURI);
}

export function parseCbl(input) {
  const { text, encoding } = decodeCbl(input);
  const bookTags = inspectXml(text, encoding);
  const document = new DOMParser().parseFromString(text, 'application/xml');
  const root = document.documentElement;
  const containers = onlyNamedChildren(root, 'Books');
  if (root.nodeName !== 'ReadingList' || root.namespaceURI || document.doctype || containers.length !== 1) {
    throw new TypeError('cbl-structure');
  }
  const books = onlyNamedChildren(containers[0], 'Book');
  if (!books.length || books.length !== bookTags.length || books.length !== containers[0].children.length) {
    throw new TypeError('cbl-books');
  }
  return books.map((book, index) => {
    const fields = ['Series', 'Number', 'Volume', 'Year', 'Publisher'].map((name) => book.getAttribute(name));
    const cleaned = fields.map((value) => clean(value));
    const [series, number, volume, issueYear, publisher] = cleaned;
    const start = YEAR.test(volume) ? volume : null;
    const year = YEAR.test(issueYear) ? issueYear : null;
    return {
      series, number, start, year,
      lossy: bookTags[index] || fields.some((value, i) => value != null && value !== cleaned[i])
        || !series || !number || Boolean((volume && !start) || (issueYear && !year)),
      nonMarvel: Boolean(publisher && !/^Marvel(?: Comics)?$/i.test(publisher)),
    };
  });
}

export function isCblSource(text) {
  return typeof text === 'string' && text.startsWith(SOURCE_PREFIX);
}

function boundedText(value, max) {
  return typeof value === 'string' && clean(value, max) === value;
}

export function cblFileListName(filename) {
  if (!boundedText(filename, MAX_FILENAME) || !/\.cbl$/i.test(filename) || /[\\/]/.test(filename)) {
    throw new TypeError('cbl-filename');
  }
  const name = clean(filename.slice(0, -4));
  if (!name) throw new TypeError('cbl-filename');
  return name;
}

export async function readCblFile(file) {
  const name = cblFileListName(file?.name);
  if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > MAX_CBL_BYTES) throw new RangeError('cbl-size');
  const rows = parseCbl(new Uint8Array(await file.arrayBuffer()));
  return { filename: file.name, name, rows };
}

export function encodeCblSource(source, rows) {
  const { filename, name, date, description } = source;
  if (!boundedText(name, MAX_NAME) || !name || !boundedText(description, MAX_DESCRIPTION) || !description
    || typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)
    || (filename !== null && cblFileListName(filename) !== name)) {
    throw new TypeError('cbl-provenance');
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_CBL_BOOKS) throw new RangeError('cbl-book-count');
  const encoded = rows.map(({ series, number, start, year, lossy, nonMarvel }) => {
    if (!boundedText(series, MAX_NAME) || !boundedText(number, MAX_NAME)
      || (start !== null && (typeof start !== 'string' || !YEAR.test(start)))
      || (year !== null && (typeof year !== 'string' || !YEAR.test(year)))
      || typeof lossy !== 'boolean' || typeof nonMarvel !== 'boolean' || ((!series || !number) && !lossy)) {
      throw new TypeError('cbl-row');
    }
    return `${ROW_PREFIX}${JSON.stringify([series, number, start, year, lossy, nonMarvel])}`;
  });
  return `${SOURCE_PREFIX}${JSON.stringify([filename, name, date, description])}\n${encoded.join('\n')}`;
}

export function decodeCblSource(rawText) {
  if (!isCblSource(rawText)) throw new TypeError('cbl-source');
  const [header, ...lines] = rawText.slice(SOURCE_PREFIX.length).split('\n', MAX_CBL_BOOKS + 2);
  if (!lines.length || lines.length > MAX_CBL_BOOKS) throw new RangeError('cbl-book-count');
  const [filename, name, date, description] = JSON.parse(header);
  const source = { filename, name, date, description };
  const rows = lines.map((line) => {
    if (!line.startsWith(ROW_PREFIX)) throw new TypeError('cbl-row');
    const [series, number, start, year, lossy, nonMarvel] = JSON.parse(line.slice(ROW_PREFIX.length));
    return { series, number, start, year, lossy, nonMarvel };
  });
  if (encodeCblSource(source, rows) !== rawText) throw new TypeError('cbl-source');
  return { source, rows };
}

export function cblIssueQuery({ series, number, lossy, nonMarvel }) {
  return series && number && !lossy && !nonMarvel ? cblSearchQuery(series, number) : null;
}

export function cblServiceChoice(raw) {
  const rawId = raw?.id ?? raw?.issueId;
  const issueId = typeof rawId === 'string' && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : rawId;
  const title = raw?.title;
  const seriesName = raw?.seriesName;
  const issueNumber = raw?.issueNumber ?? raw?.number;
  const number = typeof issueNumber === 'number' && Number.isFinite(issueNumber) ? String(issueNumber) : issueNumber;
  const onSale = raw?.onSaleDate ?? null;
  if (!Number.isSafeInteger(issueId) || issueId < 1
    || (raw.id != null && raw.issueId != null && String(raw.id) !== String(raw.issueId))
    || !title || !boundedText(title, MAX_NAME) || !number || !boundedText(number, MAX_NAME)
    || (seriesName != null && (!seriesName || !boundedText(seriesName, MAX_NAME)))
    || (onSale !== null && (!boundedText(onSale, MAX_NAME) || !/^[1-9]\d{3}-\d{2}-\d{2}/.test(onSale)))) {
    throw new TypeError('cbl-response-item');
  }
  return { issueId, title, number, seriesName: seriesName ?? null, onSale, source: 'cbl' };
}

export function cblRowTitle({ series, number, start }) {
  return [series || 'Untitled list', start && `(${start})`, number && `#${number}`].filter(Boolean).join(' ');
}

export function cblCandidateIdentity(issue) {
  if (!Number.isSafeInteger(issue?.issueId) || issue.issueId <= 0 || !issue.title || !issue.number) return null;
  const series = /^(.+) \(([1-9]\d{3})(?:\s*[-\u2013]\s*(?:\d{4}|present))?\)$/i.exec(issue.seriesName ?? '');
  if (!series) return null;
  const year = /^([1-9]\d{3})-\d{2}-\d{2}/.exec(issue.onSale ?? '')?.[1] ?? null;
  return { series: series[1], start: series[2], number: String(issue.number), year };
}

function catalogKey(series, number) {
  return JSON.stringify([series, number]);
}

function aliasesFor(row) {
  if (!/^[1-9]\d*$/.test(row.number)) return [];
  const number = Number(row.number);
  return CONTINUATIONS.flatMap(([[series, start], [next, nextStart], first, last]) => (
    row.series === series && row.start === start && number >= first && number <= last
      ? [{ series: next, start: nextStart }] : []
  ));
}

export function indexCblCatalog(items, { index = new Map(), wanted } = {}) {
  for (const issue of items) {
    const identity = cblCandidateIdentity(issue);
    if (!identity || issue.placeholder === true) continue;
    const key = catalogKey(identity.series, identity.number);
    if (wanted && !wanted.has(key)) continue;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push({ identity, issue });
  }
  return index;
}

export async function loadCblCatalog(rows, lists, { signal, fetchImpl = globalThis.fetch } = {}) {
  const wanted = new Set(rows.filter((row) => !row.lossy && !row.nonMarvel).flatMap((row) => (
    [row, ...aliasesFor(row)].map(({ series }) => catalogKey(series, row.number))
  )));
  const index = new Map();
  if (!wanted.size) return index;
  for (const file of new Set(lists.map((entry) => entry.file))) {
    if (!file || safeFile(file) !== file) throw new TypeError('cbl-catalog-file');
    signal?.throwIfAborted();
    const response = await fetchImpl(`./data/${file}`, { cache: 'no-cache', signal });
    if (!response.ok) throw new Error(`cbl-catalog-http-${response.status}`);
    const { items } = await response.json();
    if (!Array.isArray(items)) throw new TypeError('cbl-catalog-order');
    indexCblCatalog(items, { index, wanted });
  }
  return index;
}

export function matchCblCatalog(row, index, marvelOnly) {
  if (row.lossy || row.nonMarvel) return { automatic: null, suggestions: [] };
  const candidates = index.get(catalogKey(row.series, row.number)) ?? [];
  const exact = candidates.filter(({ identity }) => row.start === identity.start && (!row.year || row.year === identity.year));
  const aliases = aliasesFor(row).flatMap(({ series, start }) => (
    index.get(catalogKey(series, row.number)) ?? []
  ).filter(({ identity }) => identity.start === start && (!row.year || identity.year === row.year)));
  const matches = new Map();
  for (const { issue } of [...exact, ...candidates, ...aliases]) {
    if (!matches.has(issue.issueId)) matches.set(issue.issueId, { ...issue, source: 'curated' });
  }
  const ids = new Set(exact.map(({ issue }) => issue.issueId));
  const [id] = ids;
  return {
    automatic: marvelOnly && ids.size === 1 && !candidates.some(({ issue, identity }) => issue.issueId === id
      && (identity.start !== row.start || (row.year && identity.year && identity.year !== row.year)))
      ? matches.get(id) : null,
    suggestions: [...matches.values()].slice(0, 8),
  };
}

export function cblSearchQuery(series, numberOrYear) {
  // The service rejects punctuation such as hashes and apostrophes; A+X needs its plus.
  return `${series} ${numberOrYear}`.replace(/[^\p{L}\p{N}\s&+-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function cblReviewPositions(draft, list) {
  const members = new Set(list && list.created === draft.destination.created ? list.itemIds : []);
  const first = new Map();
  let repeated = 0;
  const firstPositions = draft.occurrences.map((entry) => {
    const id = entry.choice?.issueId ?? entry.issueId;
    if (!entry.applied || !members.has(id)) return null;
    if (first.has(id)) repeated += 1;
    else first.set(id, entry.index + 1);
    return first.get(id);
  });
  return { saved: first.size, repeated, attention: firstPositions.length - first.size - repeated, firstPositions };
}
