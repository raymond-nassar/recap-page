import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// #1785: Marvel Unlimited shut down in December 2026 and the owner retired its record, badges,
// override choices and wording from every current reading surface. Earlier tests pin the
// surfaces one string at a time; this sweep is what notices a new one. Saved dates and
// overrides are deliberately kept in saved data, so only shipped text is checked here.

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RETIRED = [/\bUnlimited\b/, /\bMU\b/, /\bavailability (still )?shows as\b/i];

// Unreachable compatibility modules, which #1785 leaves alone: their display exports are
// checked below to have no shipped caller, so their strings cannot reach a reader.
const UNREACHABLE = new Set(['src/js/lib/availability.js', 'src/js/lib/temporaryReaderLink.js']);

function files(dir, extensions) {
  const out = [];
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...files(path, extensions));
    else if (extensions.some((ext) => entry.name.endsWith(ext))) out.push(path);
  }
  return out;
}

function shippedScripts() {
  return [
    ...files('src/js', ['.js']), 'src/open.js', 'src/sw.js',
    ...files('packaging/android/web', ['.js']), ...files('packaging/ios/web', ['.js']),
  ];
}

function code(path) {
  return readFileSync(join(ROOT, path), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
}

function hits(text) {
  return text.split('\n').filter((line) => RETIRED.some((pattern) => pattern.test(line)));
}

test('shipped pages name no retired Marvel Unlimited record or wording', () => {
  for (const path of ['src/index.html', 'src/open.html', 'src/manifest.webmanifest']) {
    const text = readFileSync(join(ROOT, path), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    assert.deepEqual(hits(text), [], path);
  }
});

test('shipped scripts name no retired Marvel Unlimited record or wording', () => {
  for (const path of shippedScripts()) {
    if (UNREACHABLE.has(path)) continue;
    assert.deepEqual(hits(code(path)), [], path);
  }
});

test('the retired record labels and reader-link refusals have no shipped caller', () => {
  const callers = shippedScripts().filter((path) => !UNREACHABLE.has(path)).map((path) => [path, code(path)]);
  for (const [path, text] of callers) {
    const imported = [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'[^']*availability\.js'/g)]
      .flatMap((match) => match[1].split(',').map((name) => name.trim()));
    assert.deepEqual(imported.filter((name) => ['LABELS', 'SHORT', 'RECORD_HEADING', 'RECORD_NOTE', 'describe'].includes(name)),
      [], `${path} shows the retired availability record`);
    assert.doesNotMatch(text, /parseTemporaryReaderLink|\.use\(/, `${path} reaches the retired reader-link refusals`);
  }
});

test('no shipped list description names the retired service', () => {
  const offenders = [];
  const visit = (value, path) => {
    if (Array.isArray(value)) value.forEach((item) => visit(item, path));
    else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if (key === 'description' && typeof child === 'string'
          && /Marvel Unlimited|\bUnlimited (dates?|records?|readers?|links?)\b/.test(child)) {
          offenders.push(`${path}: ${child}`);
        } else visit(child, path);
      }
    }
  };
  for (const path of files('src/data', ['.json'])) {
    visit(JSON.parse(readFileSync(join(ROOT, path), 'utf8')), relative(ROOT, join(ROOT, path)));
  }
  assert.deepEqual(offenders, []);
});
