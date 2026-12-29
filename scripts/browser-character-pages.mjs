import { readFileSync } from 'node:fs';

// The record stays empty until the owner approves the button names, so the check gives House of M,
// the fastest catalog fixture, three pages of its own. They are never opened: constraint 2 rules out
// loading marvel.com, and the check fails if the page asks for it.
const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const FIXTURE = 'house-of-m';
const OTHER = catalog.lists.find((list) => list.id !== FIXTURE && !list.characterPages
  && list.count > 0 && list.count <= 60 && /^https:\/\/(www\.)?comicbookherald\.com\//.test(list.source ?? ''));
if (!catalog.lists.some((list) => list.id === FIXTURE) || !OTHER) throw new Error('The character page fixtures are missing');
const PAGES = [
  { name: 'Johnny Blaze', url: 'https://www.marvel.com/characters/ghost-rider-johnny-blaze/in-comics' },
  { name: 'Danny Ketch', url: 'https://www.marvel.com/characters/ghost-rider-danny-ketch/in-comics' },
  { name: 'Robbie Reyes', url: 'https://www.marvel.com/characters/ghost-rider-robbie-reyes' },
];
const LABELS = PAGES.map(({ name }) => `About ${name} on Marvel.com`);

export const characterPages = {
  id: 'character-pages',
  title: 'A character list links each character\'s Marvel.com page, even with no Visit button, without loading it',
  async run(page, t) {
    await page.setViewport({ width: 1280, height: 900 });
    const marvel = [];
    page.on('request', (request) => {
      if (/^https?:\/\/([a-z0-9-]+\.)*marvel\.com\//.test(request.url())) marvel.push(request.url());
    });
    await page.evaluateOnNewDocument((id, pages) => {
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
      const real = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const response = await real(input, init);
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        if (url.pathname.split('/').at(-1) !== 'catalog.json') return response;
        const data = await response.json();
        data.lists = data.lists.map((list) => (list.id === id ? { ...list, characterPages: pages } : list));
        return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
      };
    }, FIXTURE, PAGES);

    const readVisit = (selector) => page.$eval(selector, (node) => [...node.children].map((link) => {
      const box = link.getBoundingClientRect();
      const row = node.getBoundingClientRect();
      return {
        tag: link.tagName, cls: link.className, text: link.textContent.trim(), label: link.getAttribute('aria-label'),
        href: link.getAttribute('href'), target: link.target, rel: link.rel,
        glyph: Boolean(link.querySelector('svg.list-visit-glyph[aria-hidden="true"]')),
        visible: link.checkVisibility(), inside: box.left >= row.left - 0.5 && box.right <= row.right + 0.5,
        top: Math.round(box.top), height: box.height,
      };
    }));
    // House of M has no source, so since the website link moved to About this app it has no Visit button,
    // and its character links must show on their own.
    const matches = (links) => links.length === 3
      && JSON.stringify(links.map((link) => [link.tag, link.text, link.label, link.href, link.target, link.rel]))
        === JSON.stringify(PAGES.map(({ url }, at) => ['A', LABELS[at], `${LABELS[at]} (opens in your browser)`, url,
          '_blank', 'noopener noreferrer']))
      && links.every((link) => link.visible && link.glyph && link.inside && link.cls.startsWith('btn btn-g '));

    await page.goto(`${page.__origin}/?catalog=actual#/preview/${FIXTURE}`, { waitUntil: 'load' });
    await page.waitForSelector('#preview[open] #preview-visit .list-character-link');
    const preview = await readVisit('#preview-visit');
    t.check('the preview shows one link per character in order, with no Visit button for a list without a source', matches(preview), JSON.stringify(preview));

    await page.$eval('#preview-add button[data-act="main"]', (button) => button.click());
    await page.waitForSelector('#preview-add a[data-act="main"]');
    await page.$eval('#preview-add a[data-act="main"]', (link) => link.click());
    await page.waitForSelector('#view-read:not([hidden]) #order-visit .list-character-link');
    const saved = await readVisit('#order-visit');
    t.check('the saved list shows the same links', matches(saved), JSON.stringify(saved));

    await page.focus('#order-visit > a:first-child');
    const order = [];
    order.push(await page.evaluate(() => document.activeElement.textContent.trim()));
    for (let step = 1; step < PAGES.length; step += 1) {
      await page.keyboard.press('Tab');
      order.push(await page.evaluate(() => document.activeElement.textContent.trim()));
    }
    t.check('Tab moves through each character link in order', JSON.stringify(order) === JSON.stringify(LABELS),
      JSON.stringify(order));

    const state = await page.evaluate(() => localStorage.getItem('mrt.state.v2') ?? '');
    t.check('nothing about the links is saved with the list', state.includes(FIXTURE) && !state.includes('marvel.com/characters'),
      `saved ${state.length} characters`);

    await page.setViewport({ width: 360, height: 800 });
    await page.waitForFunction(() => matchMedia('(max-width: 700px)').matches);
    const phone = await readVisit('#order-visit');
    const overflow = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
    t.check('on a phone the links wrap inside the row rather than widening the page',
      matches(phone) && overflow <= 0 && new Set(phone.map((link) => link.top)).size > 1
        && phone.every((link) => link.height >= 44), JSON.stringify({ overflow, phone }));
    await page.setViewport({ width: 1280, height: 900 });

    await page.goto(`${page.__origin}/?catalog=actual#/preview/${OTHER.id}`, { waitUntil: 'load' });
    await page.waitForSelector('#preview[open] #preview-visit a');
    const other = await readVisit('#preview-visit');
    t.check('a list with no character pages keeps its single Visit button', other.length === 1
      && !other[0].cls.includes('list-character-link'), JSON.stringify({ id: OTHER.id, other }));

    t.check('no page on marvel.com was requested', marvel.length === 0, JSON.stringify(marvel));
  },
};
