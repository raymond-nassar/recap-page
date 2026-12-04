// Converts a supplied .cbl reading list into owner intake Markdown. The rows come from the app's own
// importer, parseCbl, so the size, encoding, depth, book-count and field rules are the ones readers
// already get. Node has no DOMParser, so saxes stands in for it for the duration of one call.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { SaxesParser } from 'saxes';
import { cblFileListName, parseCbl } from '../../src/js/lib/cblImport.js';
import { parseOwnerMarkdown } from './owner-guide.mjs';

// The plain issue numbers intake reads directly. A number such as 1-5 would be read as a range and
// -1 or 1.MU not at all, so those positions are commented out instead of written.
const PLAIN_NUMBER = /^\d+(?:\.\d+)?$/;

const MESSAGES = {
  'cbl-filename': 'The file name must end in .cbl and contain no angle brackets or control characters.',
  'cbl-size': 'The file is empty or larger than 2,000,000 bytes.',
  'cbl-input': 'The file could not be read as bytes.',
  'cbl-encoding': 'The file is not valid UTF-8 or UTF-16 text, or its declared encoding does not match.',
  'cbl-declaration': 'The file contains a document type or processing instruction, which reading lists never need.',
  'cbl-xml': 'The file is not well-formed XML. Nothing was converted, even where some books were readable.',
  'cbl-depth': 'The file nests elements more than 32 levels deep.',
  'cbl-book-count': 'The file holds more than 10,000 books.',
  'cbl-structure': 'The file is not a reading list: it needs one ReadingList holding one Books section.',
  'cbl-books': 'The Books section is empty or holds something other than Book entries.',
};

export class CblIntakeError extends Error {
  constructor(code) {
    super(MESSAGES[code] ?? 'The file could not be converted.');
    this.code = code;
  }
}

class SaxesDomParser {
  parseFromString(source) {
    const parser = new SaxesParser({ xmlns: true, defaultXMLVersion: '1.0', forceXMLVersion: true, position: false });
    const document = { documentElement: null, doctype: null };
    const stack = [];
    parser.on('doctype', () => { document.doctype = {}; });
    parser.on('opentag', (tag) => {
      const { attributes } = tag;
      const element = {
        nodeName: tag.name,
        namespaceURI: tag.uri || null,
        children: [],
        getAttribute: (name) => (Object.hasOwn(attributes, name) ? attributes[name].value : null),
      };
      if (stack.length) stack.at(-1).children.push(element);
      else document.documentElement = element;
      stack.push(element);
    });
    parser.on('closetag', () => { stack.pop(); });
    // A browser keeps the books it read before an error later in the file. This tool deliberately
    // rejects the whole file instead, as the owner decided, so a damaged list is never half converted.
    try {
      parser.write(source).close();
    } catch {
      throw new TypeError('cbl-xml');
    }
    return document;
  }
}

export function readCblRows(bytes) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'DOMParser');
  globalThis.DOMParser = SaxesDomParser;
  try {
    return parseCbl(bytes);
  } catch (error) {
    throw new CblIntakeError(error?.message);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'DOMParser', previous);
    else delete globalThis.DOMParser;
  }
}

function skipReason(row) {
  if (row.nonMarvel) return 'publisher is not Marvel';
  if (!row.series) return 'no series';
  if (!row.number) return 'no issue number';
  if (!row.start) return 'no start year';
  if (row.lossy) return 'a field changed when read';
  if (!PLAIN_NUMBER.test(row.number)) return 'issue number is not a plain number';
  return null;
}

export function cblToIntakeMarkdown(bytes, filename) {
  try {
    cblFileListName(filename);
  } catch {
    throw new CblIntakeError('cbl-filename');
  }
  const rows = readCblRows(bytes);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const lines = [];
  const commented = [];
  rows.forEach((row, index) => {
    const position = index + 1;
    const line = `- ${row.series} (${row.start}) #${row.number}`;
    let reason = skipReason(row);
    if (!reason) {
      // Markdown emphasis or link syntax in a title would reach intake changed, so check the round trip.
      const [read] = parseOwnerMarkdown(line);
      if (read.title !== line.slice(2)) reason = 'title does not survive Markdown';
    }
    if (reason) {
      commented.push(position);
      const fields = JSON.stringify({ series: row.series, start: row.start, number: row.number });
      lines.push(`<!-- cbl position ${position} not written (${reason}): ${fields} -->`);
    } else {
      lines.push(line);
    }
  });
  const header = `<!-- cbl source ${JSON.stringify(path.basename(filename))} sha256 ${sha256}, `
    + `${rows.length} books, ${rows.length - commented.length} written, ${commented.length} commented -->`;
  return {
    markdown: `${[header, ...lines].join('\n')}\n`,
    sha256, books: rows.length, written: rows.length - commented.length, commented,
  };
}
