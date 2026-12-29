import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  findApiKeys, findApiKeysInBuffer, findApiKeysInTrackedFiles,
} from '../scripts/lib/api-key-scan.mjs';

// Assembled here so this file never holds the shape it tests for: a literal fixture would be a
// tracked key-shaped value and fail the gate below.
const NAME = ['api', 'key'].join('_');
const HEX = Array.from({ length: 40 }, (_, i) => '0123456789abcdef'[(i * 7 + 3) % 16]).join('');
const ROOT = fileURLToPath(new URL('..', import.meta.url));

const FORMS = {
  'query string': `https://comicvine.gamespot.com/api/issues/?${NAME}=${HEX}&format=json`,
  'later query parameter': `/volumes/?format=json&${NAME}=${HEX}`,
  'unquoted assignment': `${NAME}=${HEX}`,
  'YAML or header style': `${NAME}: ${HEX}`,
  'double-quoted assignment': `const ${NAME} = "${HEX}";`,
  'single-quoted assignment': `${NAME} = '${HEX}'`,
  'JSON property': `{"${NAME}": "${HEX}"}`,
  'escaped JSON inside a string': `"{\\"${NAME}\\":\\"${HEX}\\"}"`,
  'HTML entity quotes': `&quot;${NAME}&quot;:&quot;${HEX}&quot;`,
  'percent-encoded address inside another': `next=%2Fapi%2F%3F${NAME}%3D${HEX}`,
  'double percent-encoded': `next=${NAME}%253D${HEX}`,
  'encoded underscore': `api%5Fkey%3D${HEX}`,
  'hyphenated name': `--api-key ${HEX}`,
  'camel-case name': `apiKey: '${HEX}'`,
  'error message': `Error: 401 https://comicvine.gamespot.com/api/issue/4000-1/?${NAME}=${HEX}`,
};

for (const [form, text] of Object.entries(FORMS)) {
  test(`finds a key in the ${form} form without repeating it`, () => {
    const findings = findApiKeys(text);
    assert.equal(findings.length, 1, text.replace(HEX, '<hex>'));
    assert.ok(!JSON.stringify(findings).includes(HEX));
  });
}

test('ignores values that are not a 40-character hex key', () => {
  for (const text of [
    `${NAME}=${HEX.slice(1)}`,
    `${NAME}=${HEX}0`,
    `${NAME}=[redacted]`,
    `${NAME}=YOUR_KEY_HERE`,
    `${NAME} is read from the environment`,
    `commit ${HEX}`,
  ]) assert.deepEqual(findApiKeys(text), [], text.replace(HEX, '<hex>'));
});

test('reports the line and column of each finding', () => {
  const findings = findApiKeys(`first\nsecond\n  ${NAME}=${HEX}\n`);
  assert.deepEqual(findings.map(({ line, column }) => ({ line, column })), [{ line: 3, column: 3 }]);
});

test('finds a key in a UTF-16 file, with or without a byte order mark', () => {
  const text = `log line\r\nGET /api/?${NAME}=${HEX}\r\n`;
  const little = Buffer.from(text, 'utf16le');
  const big = Buffer.from(little).swap16();
  for (const buffer of [little, Buffer.concat([Buffer.from([0xff, 0xfe]), little]),
    Buffer.concat([Buffer.from([0xfe, 0xff]), big]), big]) {
    assert.equal(findApiKeysInBuffer(buffer).length, 1);
  }
});

test('no tracked file holds a key-shaped value beside an api_key name', () => {
  const { scanned, findings } = findApiKeysInTrackedFiles(ROOT);
  assert.ok(scanned > 0);
  assert.deepEqual(findings.map(({ path, line, column }) => `${path}:${line}:${column}`), []);
});
