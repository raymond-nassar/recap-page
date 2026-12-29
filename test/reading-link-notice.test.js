import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readerClosureNotice } from '../src/js/lib/readerDestination.js';

const BEFORE = new Date(2026, 11, 6, 23, 59, 59, 999);
const AFTER = new Date(2026, 11, 7);

// #1601: the approved notice, byte for byte, curly apostrophe included.
const APPROVED = 'Open in Marvel app opens a comic directly in the Marvel Comics app. If there’s no direct link, use Find on Marvel Comics to open the website.';

test('Home no longer shows the reading link notice, and About and privacy keep its sentence', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /reader-closure-|Dismiss reading link notice/);
  assert.doesNotMatch(html, /reader-closure-faq|Marvel's FAQ/);
  // Owner, 2026-12-28: "Remove it from Home, keep it in About and Privacy".
  assert.equal(html.replace(/\s+/g, ' ').split(APPROVED).length - 1, 2);
});

test('the app-link notice is the one approved text on both sides of December 7', () => {
  assert.equal(readerClosureNotice(BEFORE), APPROVED);
  assert.equal(readerClosureNotice(AFTER), APPROVED);
  assert.equal(readerClosureNotice(), APPROVED);
  assert.doesNotMatch(APPROVED, /Unlimited|December/);
});
