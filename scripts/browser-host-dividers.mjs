import { readFileSync } from 'node:fs';

const read = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const catalog = read('catalog.json');
const venom = catalog.lists.find((entry) => entry.id === 'venom-reading-order');
if (!venom?.hostDividers) throw new Error('The Venom fixture no longer carries host dividers');
const venomOrder = read(venom.file);
const LABELS = venom.hostDividers.dividers.map((divider) => divider.label);
// Mary Jane Watson starts at position 599, inside All-New Venom's edition, so that edition's
// heading must show again under her divider.
const SPLIT = venom.hostDividers.dividers.find((divider) => divider.beforePosition === 599);
if (!SPLIT || venomOrder.items[597].collectedIn !== venomOrder.items[598].collectedIn) {
  throw new Error('The Venom fixture no longer splits an edition at position 599');
}

export const hostDividers = {
  id: 'host-dividers',
  title: 'Venom shows who is under the symbiote above its edition headings, only on the published list',
  async run(page, t) {
    await page.setViewport({ width: 1280, height: 900 });
    const variant = { value: 'published' };
    await page.exposeFunction('__hostVariant', () => variant.value);
    await page.evaluateOnNewDocument((file) => {
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
      const real = window.fetch.bind(window);
      const chosen = window.__hostVariant();
      window.fetch = async (input, init) => {
        const response = await real(input, init);
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        if (await chosen !== 'rearranged' || url.pathname.split('/').at(-1) !== file) return response;
        const order = await response.json();
        [order.items[0], order.items[1]] = [order.items[1], order.items[0]];
        return new Response(JSON.stringify(order));
      };
    }, venom.file);

    const openSaved = async () => {
      await page.goto(`${page.__origin}/?catalog=actual#/preview/venom-reading-order`, { waitUntil: 'load' });
      await page.waitForSelector('#preview[open] #preview-body li');
      await page.$eval('#preview-add button[data-act="main"]', (button) => button.click());
      await page.waitForSelector('#preview-add a[data-act="main"]');
      await page.$eval('#preview-add a[data-act="main"]', (link) => link.click());
      await page.waitForSelector('#view-read:not([hidden]) li');
      await page.$eval('#full', (details) => { details.open = true; });
      // A filter chosen earlier in the scenario carries into the next saved copy, so reset it.
      await page.$eval('input[name="filter"][value="all"]', (radio) => radio.click());
      await page.waitForFunction(() => document.querySelectorAll('#rows li.row').length > 600, { timeout: 15000 });
    };
    const rowsState = () => page.evaluate(() => {
      const hosts = [...document.querySelectorAll('#rows .host-divider')];
      const editions = [...document.querySelectorAll('#rows .row-group:not(.host-divider) .rg-name')];
      return {
        labels: hosts.map((node) => node.querySelector('h3')?.textContent),
        hostTags: [...new Set(hosts.map((node) => node.querySelector('.host-name')?.tagName))],
        editionTags: [...new Set(editions.map((node) => node.tagName))],
        visibleHosts: hosts.every((node) => node.checkVisibility()),
        rows: document.querySelectorAll('#rows li.row').length,
      };
    });

    await openSaved();
    const published = await rowsState();
    t.check('the published list shows the 21 approved labels in order as level 3 headings',
      JSON.stringify(published.labels) === JSON.stringify(LABELS) && published.hostTags.join() === 'H3'
        && published.visibleHosts && published.rows === 643, JSON.stringify({ ...published, labels: published.labels.length }));
    t.check('its edition headings drop to level 4', published.editionTags.join() === 'H4', published.editionTags.join());

    const split = await page.evaluate((label, title) => {
      const divider = [...document.querySelectorAll('#rows .host-divider')]
        .filter((node) => node.textContent === label)[0];
      const edition = divider?.nextElementSibling;
      return {
        edition: edition?.querySelector('.rg-name')?.textContent ?? null,
        count: edition?.querySelector('.rg-count')?.textContent ?? null,
        first: edition?.nextElementSibling?.querySelector('.rt')?.textContent ?? null,
        expected: title,
      };
    }, SPLIT.label, venomOrder.items[598].title);
    t.check('an edition split by a host change shows its heading again under the new host',
      split.edition === venomOrder.items[598].collectedIn && split.first === split.expected
        && split.count === '0 of 10 read', JSON.stringify(split));

    const before = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
    for (const item of venomOrder.items.slice(0, 9)) {
      await page.$eval(`#rows button.cb[data-key="${item.issueId}"]`, (button) => button.click());
    }
    await page.$eval('input[name="filter"][value="read"]', (radio) => radio.click());
    await page.waitForFunction(() => document.querySelectorAll('#rows li.row').length === 9, { timeout: 5000 }).catch(() => {});
    const filtered = await rowsState();
    t.check('with the Read filter a divider shows only above a stretch that has visible comics',
      JSON.stringify(filtered.labels) === JSON.stringify([LABELS[0]]) && filtered.rows === 9, JSON.stringify(filtered));
    const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('mrt.state.v2')));
    const savedList = Object.values(saved.lists ?? {}).find((list) => list.catalogId === 'venom-reading-order');
    t.check('the dividers add nothing to the saved list',
      Boolean(before) && savedList && !JSON.stringify(saved).includes('Knull (no Venom host)')
        && !JSON.stringify(saved).includes('Cloned symbiote (later named Mania)')
        && !Object.keys(savedList).some((key) => /host|divider/i.test(key)), JSON.stringify(Object.keys(savedList ?? {})));

    variant.value = 'rearranged';
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await openSaved();
    const rearranged = await rowsState();
    t.check('a saved copy in a different order shows no dividers and keeps level 3 edition headings',
      rearranged.labels.length === 0 && rearranged.editionTags.join() === 'H3' && rearranged.rows === 643,
      JSON.stringify(rearranged));
  },
};
