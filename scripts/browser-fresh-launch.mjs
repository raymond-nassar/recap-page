// Lane 3 of the December 2026 update. The owner found every launch opening a Reading List, sometimes
// one untouched for weeks, and asked for Home instead, on fresh launches only: a reload, a return
// from the comic reader and a link to a list keep the page they name. The Modern Timeline's sections
// now reach past Fresh Start.
import { readFileSync } from 'node:fs';
import { createEmptyState, createList, addIssuesToList, exportBackup } from '../src/js/lib/model.js';

const KEY = 'mrt.state.v2';
const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const entry = catalog.lists.find((list) => list.id === 'house-of-m');
const order = JSON.parse(readFileSync(new URL(`../src/data/${entry.file}`, import.meta.url), 'utf8'));

function fixture() {
  let state = createList(createEmptyState(), { id: 'resume', name: order.name, description: order.description, catalogId: entry.id });
  state = addIssuesToList(state, 'resume', order.items).state;
  return exportBackup(state);
}

const settle = (page) => page.evaluate(() => new Promise((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(resolve));
}));
const shown = (page) => page.evaluate(() => ({
  hash: location.hash,
  home: !document.querySelector('#view-home').hidden,
  read: !document.querySelector('#view-read').hidden,
}));

export const freshLaunchHome = {
  id: 'fresh-launch-home',
  title: 'a fresh launch opens Home, while a reload, a return and a list link keep their page',
  async run(page, t) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewport({ width: 1280, height: 900 });
    await page.evaluateOnNewDocument((initial, key) => {
      if (location.protocol === 'about:') return;
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial));
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
      window.open = () => null;
      const real = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        return url.origin === location.origin ? real(input, init)
          : Promise.reject(new TypeError('Fresh launch fixture blocks external requests'));
      };
    }, fixture(), KEY);

    await page.goto(`${page.__origin}/`, { waitUntil: 'load' });
    await page.waitForFunction(() => location.hash !== '');
    await settle(page);
    const fresh = await shown(page);
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).active, KEY);
    const resume = await page.$eval('#home-continue', (node) => !node.hidden && node.textContent.includes('House of M'))
      .catch(() => false);
    t.check('a fresh launch with a saved active list opens Home, and Home offers that list',
      fresh.home && !fresh.read && fresh.hash.startsWith('#/home') && saved === 'resume' && resume, JSON.stringify({ fresh, saved, resume }));

    await page.evaluate(() => { location.hash = '#/read/resume'; });
    await page.waitForFunction(() => !document.querySelector('#view-read').hidden);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => !document.querySelector('#view-read').hidden);
    await settle(page);
    const reloaded = await shown(page);
    t.check('a reload keeps the Reading List it was on', reloaded.read && reloaded.hash === '#/read/resume', JSON.stringify(reloaded));

    // What the page sees when the reader comes back from the comic reader or from another app.
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await settle(page);
    const returned = await shown(page);
    t.check('a return to the app keeps the Reading List on screen', returned.read && returned.hash === '#/read/resume', JSON.stringify(returned));

    await page.goto('about:blank');
    await page.goto(`${page.__origin}/#/read/resume`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.querySelector('#view-read').hidden);
    const linked = await shown(page);
    t.check('a link to a Reading List opens that list', linked.read && linked.hash === '#/read/resume', JSON.stringify(linked));
    t.check('no page errors', errors.length === 0, errors.join('; '));
  },
};

export const timelineSectionsPastFreshStart = {
  id: 'timeline-sections-past-fresh-start',
  title: 'the Modern Timeline section jump reaches past Fresh Start and lands on a visible marker',
  async run(page, t) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewport({ width: 1280, height: 900 });
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
      window.__mrtBlockExternal = true;
    });
    await page.goto(`${page.__origin}/?catalog=actual#/catalog`, { waitUntil: 'load' });
    await page.waitForSelector('#catalog-results .catalog-card', { visible: true });
    // S2 (owner, 2026-12-12): the Timeline's filters start in a closed Filters disclosure, opened as a reader would.
    await page.evaluate(() => {
      const panel = document.querySelector('#catalog-filter-panel');
      if (panel && !panel.open) panel.querySelector('summary').click();
    });
    await page.waitForSelector('#catalog-section-jump', { visible: true });
    const sections = await page.$$eval('#catalog-section-jump option', (options) => options.map((option) => option.textContent.trim()));
    t.check('the section jump reaches past Fresh Start', sections.at(-1)?.startsWith('Fresh Start Part 2')
      && sections.at(-2)?.startsWith('Fresh Start Part 1'), JSON.stringify(sections.slice(-3)));
    await page.select('#catalog-section-jump', 'entry:fresh-start-2');
    await page.focus('#catalog-section-jump');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    const landed = await page.evaluate(() => {
      const node = document.activeElement;
      const box = node?.getBoundingClientRect();
      return { id: node?.id, text: node?.textContent.trim(), onScreen: Boolean(box && box.top >= 0 && box.bottom <= innerHeight) };
    });
    t.check('the Fresh Start Part 2 jump lands with focus on its visible marker',
      landed.id === 'timeline-section-fresh-start-2' && landed.onScreen, JSON.stringify(landed));
    t.check('no page errors', errors.length === 0, errors.join('; '));
  },
};
