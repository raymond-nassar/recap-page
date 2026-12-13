import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterMcuEditorialEntry } from './lib/mcu-editorial.mjs';
import { isDeepStrictEqual } from 'node:util';
import { addIssuesToList, createEmptyState, createList } from '../src/js/lib/model.js';
import { LIST_HISTORY_FORMAT, LIST_HISTORY_KEY } from '../src/js/lib/listHistory.js';
import { KEY } from '../src/js/storage.js';
import { waitForSavedPreviewLink } from './browser-owner-guide.mjs';

const readJson = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const fixture = readJson('../test/fixtures/mcu-prep-brand-new-day-vector.json');
const payload = readJson('../src/data/mcu_prep_spider_man_brand_new_day.json');
const { id, name, description, sourceUrl, groups } = afterMcuEditorialEntry(fixture);
const ownerCredit = 'Selected by raymond-nassar for MCU Prep';
const expected = [
  ...fixture.rows.slice(0, 13),
  [14, 59715, 'Venom Super Special (1995) #1', 1],
  ...fixture.rows.slice(13),
].map(([position, issueId, title, group]) => ({
  position, issueId, title, group: groups[group],
}));
assert.equal(expected.length, 20);
assert.deepEqual(payload.items.map((row) => row.issueId), expected.map((row) => row.issueId));
const priorId = 'brand-existing-spidey';
let seed = createList(createEmptyState(), { id: priorId, name: 'My previous Spidey list', note: 'Keep my list note' });
seed = addIssuesToList(seed, priorId, [{
  ...payload.items[0], collectedIn: 'My previous Coming Home section',
}]).state;
seed = { ...seed, read: { 3583: 123456 }, notes: { 3583: 'Keep my Spidey note' },
  overrides: { 3583: 'unavailable' } };
const historyText = JSON.stringify({
  format: LIST_HISTORY_FORMAT, version: 1,
  records: [{ listId: priorId, created: seed.lists[priorId].created, catalogId: null,
    completedAt: 123457, rating: 'up' }],
});

async function click(page, selector) {
  await page.waitForSelector(selector);
  await page.$eval(selector, (node) => node.click());
}

async function resize(page, width) {
  await page.setViewport({ width, height: 900 });
  await page.evaluate(() => new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function rendered(page, preview) {
  return page.$$eval(preview ? '#preview-body .preview-list > li' : '#rows > li', (nodes, isPreview) => {
    let group = null;
    const headings = [];
    const rows = [];
    for (const node of nodes) {
      const heading = node.querySelector(isPreview ? '.preview-group h4' : '.row-group .rg-name');
      if (heading) {
        group = heading.textContent.trim();
        headings.push(group);
        continue;
      }
      const issue = node.querySelector(isPreview ? '.preview-issue-link' : '.rt');
      if (issue) rows.push({
        position: isPreview ? Number(node.querySelector('.pn')?.textContent) : rows.length + 1,
        issueId: Number(issue.dataset.issueId), title: issue.textContent.trim(), group,
      });
    }
    return { rows, headings };
  }, preview);
}

function checkRows(t, label, actual) {
  t.check(label, JSON.stringify(actual.rows) === JSON.stringify(expected)
    && JSON.stringify(actual.headings) === JSON.stringify(groups), JSON.stringify(actual));
}

async function saved(page) {
  return page.evaluate((stateKey, historyKey, catalogId, previousId) => {
    const state = JSON.parse(localStorage.getItem(stateKey));
    const matches = Object.values(state.lists).filter((list) => list.catalogId === catalogId);
    const list = matches[0];
    return {
      matches: matches.length, listCount: state.listOrder.length,
      rows: (list?.itemIds ?? []).map((issueId, index) => ({
        position: index + 1, issueId, title: state.issues[issueId].title,
        group: list.collectedIn[issueId],
      })),
      priorList: state.lists[previousId],
      read: state.read[3583], note: state.notes[3583], override: state.overrides[3583],
      history: localStorage.getItem(historyKey),
      sharedIdentityCount: Object.keys(state.issues).filter((key) => key === '3583').length,
      globalCollection: Object.hasOwn(state.issues[3583], 'collectedIn'),
    };
  }, KEY, LIST_HISTORY_KEY, id, priorId);
}

function checkSaved(t, label, actual) {
  t.check(label, actual.matches === 1 && actual.listCount === 2
    && JSON.stringify(actual.rows) === JSON.stringify(expected)
    && isDeepStrictEqual(actual.priorList, seed.lists[priorId])
    && actual.read === 123456 && actual.note === 'Keep my Spidey note'
    && actual.override === 'unavailable' && actual.history === historyText
    && actual.sharedIdentityCount === 1 && !actual.globalCollection, JSON.stringify(actual));
}

export const brandNewDayActualData = {
  id: 'brand-new-day-actual-data',
  title: 'Brand New Day exact originals, source gap, owner copy and protected saved data',
  async run(page, t) {
    const errors = [];
    const external = [];
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.protocol.startsWith('http') && url.origin !== page.__origin) external.push(request.url());
    });
    await page.evaluateOnNewDocument((stateKey, existing, historyKey, history) => {
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
      if (!localStorage.getItem(stateKey)) localStorage.setItem(stateKey, JSON.stringify(existing));
      if (!localStorage.getItem(historyKey)) localStorage.setItem(historyKey, history);
      window.__mrtBlockExternal = true;
    }, KEY, seed, LIST_HISTORY_KEY, historyText);
    const card = `#marvel-on-screen-results [data-story="list:${id}"]`;
    for (const width of [1280, 360]) {
      await resize(page, width);
      await page.goto(`${page.__origin}/?catalog=actual#/home`, { waitUntil: 'load' });
      await page.waitForSelector('#home-primary-paths .home-path');
      await page.$eval('#home-more-paths', (node) => { node.open = true; });
      const homeGateway = '#view-home [data-category="marvel-on-screen"]';
      t.check(`Home exposes exactly one MCU Prep gateway at ${width}px`,
        await page.$$eval(homeGateway, (nodes) => nodes.length) === 1);
      await click(page, homeGateway);
      await page.waitForSelector(card);
      t.check(`Home finds Brand exactly once at ${width}px`,
        await page.$$eval(card, (nodes) => nodes.length) === 1);
      await click(page, '.brand[data-view="home"]');
      await click(page, '#view-home [data-category="marvel-on-screen"]');
      await page.waitForSelector(card);
      const facts = await page.$eval(card, (node) => ({
        name: node.querySelector('.catalog-card-title')?.textContent.trim(),
        text: node.textContent,
        source: node.querySelector('a[href*="/issues/705"]')?.href,
        sourceName: node.querySelector('a[href*="/issues/705"]')?.getAttribute('aria-label'),
        credit: Boolean(node.querySelector('.result-source')),
      }));
      // Owner, 2026-12-12 23:08: "hide all "Source: Recap Page" credits." The card carries no credit, and the
      // owner intake stays linked from the guide's Preview.
      t.check(`Browse finds one twenty-original Brand card with no Recap Page credit at ${width}px`,
        await page.$$eval(card, (nodes) => nodes.length) === 1
        && facts.name === name && facts.text.includes('20 comics')
        && facts.source === undefined && !facts.credit && !facts.text.includes('Source: Recap Page'), JSON.stringify(facts));
      await click(page, `${card} [data-act="preview"]`);
      await page.waitForFunction(() =>
        document.querySelectorAll('#preview[open] .preview-issue-link').length === 20);
      checkRows(t, `Preview keeps all originals and 6/8/6 groups at ${width}px`, await rendered(page, true));
      const preview = await page.evaluate(() => ({
        description: document.querySelector('#preview-desc')?.textContent.trim(),
        source: document.querySelector('#preview-source')?.textContent.trim(),
        sourceLink: document.querySelector('#preview-source a')?.href,
        confirmedIdentityCheckbox: [...document.querySelectorAll('#preview-body input, #preview-body [data-issue-id]')]
          .some((node) => node.dataset.issueId === '59715'),
        viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth,
      }));
      t.check(`Preview includes the confirmed identity and preserves whole-original qualification at ${width}px`,
        preview.description === description && preview.source.includes(ownerCredit)
        && preview.sourceLink === sourceUrl && preview.confirmedIdentityCheckbox, JSON.stringify(preview));
      t.check(`Preview has no horizontal overflow at ${width}px`,
        preview.scrollWidth <= preview.viewport, JSON.stringify(preview));
      if (width === 1280) await click(page, '#preview-close');
    }
    await click(page, '#preview-add [data-act="main"]');
    await waitForSavedPreviewLink(page, id);
    checkSaved(t, 'Import keeps twenty originals and all prior reader/history state', await saved(page));
    await click(page, '#preview-add [data-act="main"]');
    await page.waitForFunction((title) => !document.querySelector('#view-read')?.hidden
      && document.querySelector('#order-name')?.textContent.trim() === title, {}, name);
    await page.$eval('#full', (node) => { node.open = true; });
    await page.waitForFunction(() => document.querySelectorAll('#rows .row').length === 20);
    for (const width of [1280, 360]) {
      await resize(page, width);
      checkRows(t, `The opened Reading List keeps the original/collection vector at ${width}px`,
        await rendered(page, false));
      const layout = await page.evaluate(() => ({
        viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth,
      }));
      t.check(`The opened Reading List has no horizontal overflow at ${width}px`,
        layout.scrollWidth <= layout.viewport, JSON.stringify(layout));
    }
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction((title) =>
      document.querySelector('#order-name')?.textContent.trim() === title, {}, name);
    await page.$eval('#full', (node) => { node.open = true; });
    await page.waitForFunction(() => document.querySelectorAll('#rows .row').length === 20);
    checkRows(t, 'Reload keeps all twenty originals and the last FCBD original', await rendered(page, false));
    checkSaved(t, 'Reload preserves shared progress, notes, overrides, prior list and separate history', await saved(page));
    t.check('Brand journey uses only the isolated origin and reports no browser error',
      external.length === 0 && errors.length === 0, JSON.stringify({ external, errors }));
  },
};
