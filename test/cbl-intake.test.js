import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { cblToIntakeMarkdown } from '../scripts/lib/cbl-intake.mjs';
import { parseOwnerMarkdown } from '../scripts/lib/owner-guide.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const book = (attributes) => `<Book ${Object.entries(attributes).map(([key, value]) => `${key}="${value}"`).join(' ')}/>`;
const list = (...books) => `<?xml version="1.0" encoding="utf-8"?>\n<ReadingList><Name>Fixture</Name><Books>${books.join('')}</Books></ReadingList>`;

test('a .cbl converts in order to intake lines, keeping every unwritable position as a comment', () => {
  const xml = list(
    book({ Series: 'Fantastic Four', Number: '48', Volume: '1961', Year: '1966', Publisher: 'Marvel' }),
    book({ Series: 'Batman', Number: '1', Volume: '1940', Publisher: 'DC Comics' }),
    book({ Series: 'Thor', Number: '1', Volume: 'unknown' }),
    book({ Series: 'Avengers', Number: '1-5', Volume: '1963' }),
    book({ Series: 'Thunderbolts', Number: '-1', Volume: '1997' }),
    book({ Series: '**Bold**', Number: '2', Volume: '2001' }),
    book({ Series: 'Silver Surfer', Number: '1', Volume: '1968', Publisher: 'Marvel Comics' }),
  );
  const bytes = Buffer.from(xml, 'utf8');
  const result = cblToIntakeMarkdown(bytes, 'Galactus.cbl');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  assert.equal(result.markdown, [
    `<!-- cbl source "Galactus.cbl" sha256 ${sha256}, 7 books, 2 written, 5 commented -->`,
    '- Fantastic Four (1961) #48',
    '<!-- cbl position 2 not written (publisher is not Marvel): {"series":"Batman","start":"1940","number":"1"} -->',
    '<!-- cbl position 3 not written (no start year): {"series":"Thor","start":null,"number":"1"} -->',
    '<!-- cbl position 4 not written (issue number is not a plain number): {"series":"Avengers","start":"1963","number":"1-5"} -->',
    '<!-- cbl position 5 not written (issue number is not a plain number): {"series":"Thunderbolts","start":"1997","number":"-1"} -->',
    '<!-- cbl position 6 not written (title does not survive Markdown): {"series":"**Bold**","start":"2001","number":"2"} -->',
    '- Silver Surfer (1968) #1',
    '',
  ].join('\n'));
  assert.deepEqual(result.commented, [2, 3, 4, 5, 6]);
  assert.deepEqual(parseOwnerMarkdown(result.markdown).map(({ title }) => title),
    ['Fantastic Four (1961) #48', 'Silver Surfer (1968) #1']);
});

test('a file whose XML breaks after a complete Books section is rejected whole', () => {
  const xml = '<ReadingList><Books><Book Series="Known" Number="1" Volume="2020"/></Books><Extra a="&#x0;"/></ReadingList>';
  assert.throws(() => cblToIntakeMarkdown(Buffer.from(xml), 'Broken.cbl'),
    { code: 'cbl-xml', message: /not well-formed XML\. Nothing was converted/ });
});

test('the converter reads UTF-16 with a byte order mark under the importer rules', () => {
  const xml = list(book({ Series: 'Daredevil', Number: '1', Volume: '1964' }));
  const bytes = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xml.replace('utf-8', 'utf-16'), 'utf16le')]);
  assert.match(cblToIntakeMarkdown(bytes, 'Horn.cbl').markdown, /\n- Daredevil \(1964\) #1\n$/);
});

test('the command writes a new file only and explains a rejected list in plain words', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cbl-intake-'));
  try {
    const cbl = path.join(dir, 'One.cbl');
    const out = path.join(dir, 'one.md');
    writeFileSync(cbl, list(book({ Series: 'Hulk', Number: '1', Volume: '1962' })));
    const script = path.join(ROOT, 'scripts', 'cbl-to-intake.mjs');
    execFileSync(process.execPath, [script, cbl, out], { stdio: 'pipe' });
    assert.match(readFileSync(out, 'utf8'), /\n- Hulk \(1962\) #1\n$/);
    const again = spawnSync(process.execPath, [script, cbl, out], { encoding: 'utf8' });
    assert.equal(again.status, 1);
    assert.match(again.stderr, /already exists/);
    writeFileSync(cbl, '<ReadingList><Books></Books></ReadingList>');
    const empty = spawnSync(process.execPath, [script, cbl, path.join(dir, 'two.md')], { encoding: 'utf8' });
    assert.equal(empty.status, 1);
    assert.match(empty.stderr, /Books section is empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
