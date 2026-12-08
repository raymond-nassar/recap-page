import { readFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const read = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const hickman = catalog.lists.find((entry) => entry.id === 'hickman-x-men');
const swords = catalog.lists.find((entry) => entry.id === 'x-of-swords');
if (!hickman || !swords) throw new Error('Missing related guide fixtures');
const hickmanOrder = read(hickman.file);
const LINK = 'Open the full X of Swords reading list';
const ANCHOR = 79950;
const position = hickmanOrder.items.findIndex((item) => item.issueId === ANCHOR) + 1;
if (position < 1) throw new Error('Hickman fixture no longer holds the anchor comic');
const issueIds = hickmanOrder.items.map((item) => item.issueId);
const related = { issueIds, links: [{ catalogId: 'x-of-swords', beforePosition: position, beforeIssueId: ANCHOR }] };

// The shipped catalog gains this record when the Hickman guide is re-vendored; until then the
// fixture supplies the same shape the build writes, so the reader path is proved on its own.
function fixtureFor(variant) {
  const order = structuredClone(hickmanOrder);
  let record = related;
  if (variant === 'rearranged') [order.items[0], order.items[1]] = [order.items[1], order.items[0]];
  if (variant === 'wrong-anchor') record = { ...related, links: [{ ...related.links[0], beforeIssueId: issueIds[0] }] };
  return {
    lists: [{ ...hickman, relatedGuides: record }, swords],
    orders: { [hickman.file]: order, [swords.file]: read(swords.file) },
  };
}

export const relatedGuide = {
  id: 'related-guide',
  title: 'Hickman X-Men links to the full X of Swords list just before the comic it was pinned to',
  async run(page, t) {
    await page.setViewport({ width: 1280, height: 900 });
    const variant = { value: 'matching' };
    await page.exposeFunction('__relatedFixture', () => fixtureFor(variant.value));
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
      const real = window.fetch.bind(window);
      const fixture = window.__relatedFixture();
      window.fetch = async (input, init) => {
        const { lists, orders } = await fixture;
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        if (url.pathname.endsWith('/catalog.json')) return new Response(JSON.stringify({ lists, paths: [] }));
        const file = url.pathname.split('/').at(-1);
        if (Object.hasOwn(orders, file)) return new Response(JSON.stringify(orders[file]));
        return real(input, init);
      };
    });

    const linkState = (scope) => page.evaluate((scope, text) => {
      const links = [...document.querySelectorAll(`${scope} a[data-act="guide-link"]`)];
      const link = links[0];
      const row = link?.closest('li');
      return {
        count: links.length,
        text: link?.textContent,
        visible: link?.checkVisibility() ?? false,
        next: row?.nextElementSibling?.textContent ?? '',
        isText: link?.textContent === text,
      };
    }, scope, LINK);
    const anchorTitle = hickmanOrder.items[position - 1].title;

    await page.goto(`${page.__origin}/#/preview/hickman-x-men`, { waitUntil: 'load' });
    await page.waitForSelector('#preview[open] #preview-body li');
    await page.waitForFunction(() => document.querySelector('#preview a[data-act="guide-link"]'), { timeout: 5000 }).catch(() => {});
    const preview = await linkState('#preview');
    t.check('Preview shows the approved link once, just before the pinned comic',
      preview.count === 1 && preview.isText && preview.visible && preview.next.includes(anchorTitle), JSON.stringify(preview));

    await page.$eval('#preview-add button[data-act="main"]', (button) => button.click());
    await page.waitForSelector('#preview-add a[data-act="main"]');
    await page.$eval('#preview-add a[data-act="main"]', (link) => link.click());
    await page.waitForSelector('#view-read:not([hidden]) li');
    await page.$eval('#full', (details) => { details.open = true; });
    await page.waitForFunction(() => document.querySelector('#rows a[data-act="guide-link"]'), { timeout: 5000 }).catch(() => {});
    const saved = await linkState('#rows');
    t.check('the matching saved list shows the same link before the same comic',
      saved.count === 1 && saved.isText && saved.visible && saved.next.includes(anchorTitle), JSON.stringify(saved));
    const before = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
    await page.$eval('#rows a[data-act="guide-link"]', (link) => link.click());
    await page.waitForFunction(() => document.querySelector('#preview[open] #preview-h')?.textContent.includes('X of Swords'), { timeout: 5000 })
      .then(() => true, () => false);
    const opened = await page.evaluate(() => document.querySelector('#preview[open] #preview-h')?.textContent ?? null);
    t.check('following the link opens the full X of Swords list', opened?.includes('X of Swords'), String(opened));
    t.check('following the link changes no saved progress',
      await page.evaluate(() => localStorage.getItem('mrt.state.v2')) === before);

    for (const name of ['rearranged', 'wrong-anchor']) {
      variant.value = name;
      await page.evaluate(() => localStorage.clear());
      await page.goto(`${page.__origin}/#/preview/hickman-x-men`, { waitUntil: 'load' });
      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector('#preview[open] #preview-body li');
      const state = await linkState('#preview');
      const items = await page.$$eval('#preview #preview-body li', (rows) => rows.length);
      t.check(`${name}: the list still opens but shows no link`, state.count === 0 && items > 0, JSON.stringify({ state, items }));
    }
  },
};
