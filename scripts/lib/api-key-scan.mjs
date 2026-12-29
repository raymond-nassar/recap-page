// The owner's Comic Vine key (#1862) is a 40-character lowercase hex value that may only ever live in
// the maintainer's environment. This finds that shape beside an api_key name in any tracked file, in
// each form a request address, an error message, a JSON cache, an HTML page or a log can carry it,
// and reports where without repeating the value. It reads the working copy of every tracked file,
// whatever its size or type, because the history scanner in check-publication.mjs skips large and
// binary blobs and only knows quoted assignments, and a key in a query string is neither.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Quotes as they appear raw, backslash-escaped inside JSON or a string, as HTML entities, or
// percent-encoded inside another address.
const QUOTE = String.raw`(?:\\*["'\x60]|&quot;|&#34;|&#x22;|%22|%27)`;
// `=` and `:` raw, percent-encoded once or twice, or a plain space as on a command line.
const SEPARATOR = String.raw`(?:=|:|%3[dDaA]|%253[dDaA]|&#61;|[ \t]+)`;
const NAME = String.raw`api(?:_|-|%5[fF]|%255[fF])?key`;
const PATTERN = new RegExp(
  String.raw`${NAME}${QUOTE}*[ \t]*${SEPARATOR}[ \t]*${QUOTE}*[ \t]*([0-9a-f]{40})(?![0-9a-f])`,
  'gi',
);

const masked = (text, value) => text.split(value).join('<40 hex characters>');

export function findApiKeys(text) {
  const findings = [];
  for (const match of text.matchAll(PATTERN)) {
    const before = text.slice(0, match.index);
    const line = before.split('\n').length;
    const column = match.index - before.lastIndexOf('\n');
    findings.push({ line, column, form: masked(match[0], match[1]) });
  }
  return findings;
}

function utf16be(buffer) {
  const swapped = Buffer.from(buffer);
  swapped.swap16();
  return swapped.toString('utf16le');
}

// A file written by PowerShell or a Windows tool can be UTF-16, where every ASCII character is
// followed by a NUL and a byte-level search for the name finds nothing.
export function findApiKeysInBuffer(buffer) {
  const texts = [buffer.toString('utf8')];
  const even = buffer.subarray(0, buffer.length - (buffer.length % 2));
  if (buffer[0] === 0xfe && buffer[1] === 0xff) texts.push(utf16be(even));
  else if (buffer.includes(0)) texts.push(even.toString('utf16le'), utf16be(even));
  const seen = new Set();
  const findings = [];
  for (const text of texts) {
    for (const finding of findApiKeys(text)) {
      const id = `${finding.line}:${finding.column}:${finding.form}`;
      if (!seen.has(id)) {
        seen.add(id);
        findings.push(finding);
      }
    }
  }
  return findings;
}

export function findApiKeysInTrackedFiles(root) {
  const paths = execFileSync('git', ['ls-files', '-z'], { cwd: root, maxBuffer: 64 * 1024 * 1024 })
    .toString('utf8').split('\0').filter(Boolean);
  const findings = [];
  for (const path of paths) {
    let buffer;
    try {
      buffer = readFileSync(join(root, path));
    } catch {
      // Deleted in the working copy but not yet in the index, or a submodule directory.
      continue;
    }
    for (const finding of findApiKeysInBuffer(buffer)) findings.push({ path, ...finding });
  }
  return { scanned: paths.length, findings };
}
