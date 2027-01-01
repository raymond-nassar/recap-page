import { readFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const cases = [
  ['catalog', 'catalog', 'x-men-age-of-x', 'Comic Book Herald'],
  ['spotlights', 'spotlights', 'agents-of-atlas-reading-order', 'Comic Book Herald'],
  ['marvel-on-screen', 'marvel-on-screen', 'doctor-strange-multiverse-of-madness', 'Comic Book Herald'],
  ['age-early-modern', 'age-early-modern', 'muir-island-saga', 'Comic Book Reading Orders'],
  ['catalog', 'catalog', 'one-world-under-doom', 'Comic Book Herald',
    'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/one-world-under-doom/',
    'One World Under Doom Reading Order Checklist', 'Selected by raymond-nassar for Modern Timeline'],
  // Off the Modern Timeline since #1626, so it is found by its first genre on Genres.
  ['genres', 'genres', 'siege-dark-reign-prelude', 'Comic Book Herald',
    'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-13-siege-checklist/',
    'The Complete Issue by Issue Reading Order List', "Project-curated selection from Comic Book Herald's Dark Reign and Siege guides"],
  ['marvel-on-screen', 'marvel-on-screen', 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'Comic Book Herald',
    'https://www.comicbookherald.com/shang-chi-master-of-kung-fu-reading-order/',
    'Latest Additions:', "Compiled for this project from the owner's selected Comic Book Herald excerpt"],
  ['marvel-on-screen', 'marvel-on-screen', 'mcu-prep-doctor-strange-2016', 'Comic Book Herald',
    'https://www.comicbookherald.com/the-best-comics-to-read-with-doctor-strange-multiverse-of-madness/',
    null, 'Reading list selected by Recap Page team'],
  ['marvel-on-screen', 'marvel-on-screen', 'mcu-prep-ant-man-2015', 'Recap Page',
    null, null, 'Reading list selected by Recap Page team'],
];
const lists = cases.map(([, , id]) => {
  const list = catalog.lists.find((entry) => entry.id === id);
  if (!list) throw new Error(`Missing source credit fixture: ${id}`);
  return list;
});
// The Maker takes some comics from a second site, whose grant asks for credit and a link on the card.
const maker = catalog.lists.find((entry) => entry.id === 'the-maker-reading-order');
if (!maker?.picksSource) throw new Error('Missing two-source credit fixture: the-maker-reading-order');
lists.push(maker);
// No shipped list credits several sites yet, so a synthetic one proves the approved rendering: three
// credited sites in order, a reading note kept off cards, and a separate picks site still credited.
const multi = {
  ...maker,
  id: 'synthetic-multi-source',
  name: 'Synthetic Multi Source',
  sourceCredits: [
    { name: 'Comic Book Herald', url: maker.source },
    { name: 'UncannyXMen.net', url: 'https://uncannyxmen.net/story-arc/endangered-species' },
    { name: 'Comic Book Reading Orders', url: 'https://comicbookreadingorders.com/marvel/events/x-men-endangered-species-reading-order/' },
  ],
  readingNote: 'Endangered Species continues in the backup stories of the 16 comics after its one-shot. Their main stories are separate.',
  picksSource: 'https://www.cbr.com/synthetic-picks/',
};
lists.push(multi);
const orders = Object.fromEntries(lists.map((list) => [
  list.file, JSON.parse(readFileSync(new URL(`../src/data/${list.file}`, import.meta.url), 'utf8')),
]));

export const sourceCredits = {
  id: 'source-credits',
  title: 'reading-list sources are visible on cards, in Preview and in About',
  async run(page, t) {
    await page.evaluateOnNewDocument((fixtureLists, fixtureOrders) => {
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
      const real = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        if (url.pathname.endsWith('/catalog.json')) {
          return Promise.resolve(new Response(JSON.stringify({ lists: fixtureLists, paths: [] })));
        }
        const file = url.pathname.split('/').at(-1);
        if (Object.hasOwn(fixtureOrders, file)) {
          return Promise.resolve(new Response(JSON.stringify(fixtureOrders[file])));
        }
        return real(input, init);
      };
    }, lists, orders);

    for (const [route, surface, id, site, expectedUrl, expectedSection, expectedOrigin] of cases) {
      await page.goto(`${page.__origin}/#/${route}`, { waitUntil: 'load' });
      const list = lists.find((entry) => entry.id === id);
      if (route === 'genres') {
        await page.waitForSelector(`#genres-type option[value="${list.storyTypes[0]}"]`);
        await page.select('#genres-type', list.storyTypes[0]);
      }
      const card = `#${surface}-results [data-story="list:${id}"]`;
      await page.waitForSelector(card, { visible: true });
      if (site === 'Recap Page') {
        // Owner, 2026-12-12 23:08: "hide all "Source: Recap Page" credits." The card carries none, and
        // the Preview below still links the source.
        t.check(`${surface}: a Recap Page source leaves the card without a credit`,
          await page.$eval(card, (node) => !node.querySelector('.result-source') && !node.textContent.includes('Source: Recap Page')));
      } else {
        const source = await page.$eval(`${card} .result-source`, (node) => ({
          text: node.textContent,
          href: node.querySelector('a')?.href,
          visible: node.querySelector('a')?.checkVisibility(),
          disclosed: Boolean(node.querySelector('details')),
        }));
        t.check(`${surface}: concise source is visible without expanding, with the snapshot left to Preview`,
          source.visible && !source.disclosed && source.href === (expectedUrl ?? list.source)
          && source.text === `Source: ${site}`, JSON.stringify(source));
        await page.focus(`${card} .result-source a`);
        t.check(`${surface}: source is keyboard reachable`,
          await page.evaluate(() => document.activeElement.matches('.result-source a')));
      }
      await page.$eval(`${card} [data-act="preview"]`, (button) => button.click());
      await page.waitForSelector('#preview[open]');
      await page.$eval('#preview-about', (node) => { node.open = true; });
      const preview = await page.$eval('#preview-source', (node) => ({
        text: node.textContent,
        href: node.querySelector('a')?.href,
        visible: node.querySelector('a')?.checkVisibility(),
      }));
      t.check(`${surface}: Preview credits the source and section without a snapshot date`,
        preview.visible && preview.href === (expectedUrl ?? list.source)
        && preview.text.includes(expectedOrigin ?? list.sourceOrigin)
        && (!(expectedSection ?? list.sourceSection) || preview.text.includes(`Section: ${expectedSection ?? list.sourceSection}`))
        && (expectedUrl == null || expectedSection !== null || !preview.text.includes('Section:'))
        && !preview.text.includes('Snapshot taken'), JSON.stringify(preview));
      if (expectedUrl) {
        // The button sits outside About, so it is checked with About closed as well as open.
        const checkVisit = async (about, holder, surfaceName) => {
          for (const width of [1280, 390]) {
            await page.setViewport({ width, height: 900 });
            const visit = await page.$eval(about, (node, holder) => {
              const link = document.querySelector(holder).querySelector('.list-source-link');
              const box = link?.getBoundingClientRect();
              return {
                open: node.open, visible: link?.checkVisibility(),
                inAbout: Boolean(node.querySelector('.list-source-link')),
                text: link?.textContent, href: link?.href,
                target: link?.target, rel: link?.rel,
                fits: box && box.left >= 0 && box.right <= innerWidth,
              };
            }, holder);
            t.check(`${id}: ${surfaceName} at ${width}px shows Visit Comic Book Herald`,
              visit.visible && visit.fits && !visit.inAbout
              && visit.text === 'Visit Comic Book Herald' && visit.href === expectedUrl
              && visit.target === '_blank' && visit.rel === 'noopener noreferrer',
              JSON.stringify(visit));
          }
        };
        await checkVisit('#preview-about', '#preview-visit', 'Preview');
        await page.$eval('#preview-add button[data-act="main"]', (button) => button.click());
        await page.waitForSelector('#preview-add a[data-act="main"]');
        await page.$eval('#preview-add a[data-act="main"]', (link) => link.click());
        await page.waitForSelector('#view-read:not([hidden]) #order-visit .list-source-link');
        await checkVisit('#order-desc', '#order-visit', 'saved list');
        await page.$eval('#order-desc', (node) => { node.open = false; });
        await checkVisit('#order-desc', '#order-visit', 'saved list with About closed');
        continue;
      }
      await page.keyboard.press('Escape');
    }

    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`${page.__origin}/#/spotlights`, { waitUntil: 'load' });
    const makerCard = `#spotlights-results [data-story="list:${maker.id}"]`;
    await page.waitForSelector(makerCard, { visible: true });
    const linksOf = (node) => [...node.querySelectorAll('a')].map((link) => {
      const box = link.getBoundingClientRect();
      return {
        text: link.textContent, href: link.href, target: link.target, rel: link.rel,
        label: link.getAttribute('aria-label'),
        fits: link.checkVisibility() && box.left >= 0 && box.right <= innerWidth,
      };
    });
    const twoSites = (links) => links.length === 2
      && links[0].text === 'Comic Book Herald' && links[0].href === maker.source
      && links[1].text === 'Comic Book Reading Orders' && links[1].href === maker.picksSource
      && links[1].label === `Picks for ${maker.name}: Comic Book Reading Orders`
      && links.every((link) => link.fits && link.target === '_blank' && link.rel === 'noopener noreferrer');
    for (const width of [1280, 390, 360]) {
      await page.setViewport({ width, height: 900 });
      const credit = await page.$eval(`${makerCard} .result-source`, (node, fn) => ({
        text: node.textContent, links: new Function(`return (${fn})`)()(node),
        overflow: document.documentElement.scrollWidth > innerWidth,
      }), linksOf.toString());
      t.check(`${width}px: two-source card names and links both sites without overflow`,
        credit.text === 'Source: Comic Book Herald, with picks from Comic Book Reading Orders'
        && twoSites(credit.links) && !credit.overflow, JSON.stringify(credit));
    }
    await page.setViewport({ width: 1280, height: 900 });
    await page.focus(`${makerCard} .result-source a`);
    await page.keyboard.press('Tab');
    t.check('two-source card: the second site link is the next keyboard stop',
      await page.evaluate((href) => document.activeElement.matches('.result-source a')
        && document.activeElement.href === href, maker.picksSource));
    await page.$eval(`${makerCard} [data-act="preview"]`, (button) => button.click());
    await page.waitForSelector('#preview[open]');
    await page.$eval('#preview-about', (node) => { node.open = true; });
    const makerPreview = await page.$eval('#preview-source', (node, fn) => ({
      text: node.textContent, links: new Function(`return (${fn})`)()(node),
    }), linksOf.toString());
    t.check('two-source Preview keeps full attribution and links both sites',
      makerPreview.text.startsWith(`Source: ${maker.sourceOrigin}, with picks from Comic Book Reading Orders`)
      && !makerPreview.text.includes('Snapshot taken')
      && makerPreview.links[0].href === maker.source && makerPreview.links[1].href === maker.picksSource
      && makerPreview.links.slice(0, 2).every((link) => link.fits && link.target === '_blank' && link.rel === 'noopener noreferrer'),
      JSON.stringify(makerPreview));
    await page.keyboard.press('Escape');

    const multiCard = `#spotlights-results [data-story="list:${multi.id}"]`;
    const multiHrefs = [...multi.sourceCredits.map((credit) => credit.url), multi.picksSource];
    const multiLinks = (links) => links.length === 4
      && JSON.stringify(links.map((link) => link.href)) === JSON.stringify(multiHrefs)
      && links.slice(0, 3).every((link, i) => link.text === multi.sourceCredits[i].name
        && link.label === `Source of ${multi.name}: ${multi.sourceCredits[i].name}`)
      && links[3].label === `Picks for ${multi.name}: ${links[3].text}`
      && links.every((link) => link.fits && link.target === '_blank' && link.rel === 'noopener noreferrer');
    const multiText = 'Sources: Comic Book Herald, UncannyXMen.net, Comic Book Reading Orders, with picks from ';
    for (const width of [1280, 360]) {
      await page.setViewport({ width, height: 900 });
      await page.waitForSelector(multiCard, { visible: true });
      const credit = await page.$eval(multiCard, (card, fn, note) => ({
        text: card.querySelector('.result-source').textContent,
        links: new Function(`return (${fn})`)()(card.querySelector('.result-source')),
        note: card.textContent.includes(note),
        overflow: document.documentElement.scrollWidth > innerWidth,
      }), linksOf.toString(), multi.readingNote);
      t.check(`${width}px: multi-source card links every credited site and the picks site, with no reading note`,
        credit.text.startsWith(multiText) && multiLinks(credit.links) && !credit.note && !credit.overflow,
        JSON.stringify(credit));
    }
    await page.setViewport({ width: 1280, height: 900 });
    await page.$eval(`${multiCard} [data-act="preview"]`, (button) => button.click());
    await page.waitForSelector('#preview[open]');
    const multiAbout = (holder) => page.$eval(holder, (node, fn, note) => {
      const credit = node.querySelector('.result-source');
      const first = node.firstElementChild;
      return {
        first: first?.className, firstText: first?.textContent,
        noteCount: [...node.querySelectorAll('.list-reading-note')].filter((p) => p.textContent === note).length,
        visible: first?.checkVisibility(),
        text: credit?.textContent, links: credit ? new Function(`return (${fn})`)()(credit) : [],
      };
    }, linksOf.toString(), multi.readingNote);
    const aboutOk = (about) => about.first === 'rail-hint list-reading-note' && about.firstText === multi.readingNote
      && about.noteCount === 1 && about.visible && about.text.startsWith(multiText) && multiLinks(about.links);
    await page.$eval('#preview-about', (node) => { node.open = true; });
    const preview = await multiAbout('#preview-source');
    const description = await page.$eval('#preview-desc', (node) => node.textContent).catch(() => '');
    t.check('multi-source Preview shows the reading note first, apart from the plot description, then every credit',
      aboutOk(preview) && !description.includes(multi.readingNote), JSON.stringify(preview));
    await page.$eval('#preview-add button[data-act="main"]', (button) => button.click());
    await page.waitForSelector('#preview-add a[data-act="main"]');
    await page.$eval('#preview-add a[data-act="main"]', (link) => link.click());
    await page.waitForFunction((note) => [...document.querySelectorAll('#view-read:not([hidden]) #order-source .list-reading-note')]
      .some((node) => node.textContent === note), {}, multi.readingNote);
    await page.$eval('#order-desc', (node) => { node.open = true; });
    const saved = await multiAbout('#order-source');
    const catalogId = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('mrt.state.v2')).lists)
      .map((list) => list.catalogId));
    t.check('saved multi-source list looks up its catalog entry for the note and every credit',
      aboutOk(saved) && catalogId.includes(multi.id), JSON.stringify({ saved, catalogId }));

    await page.goto(`${page.__origin}/#/catalog`, { waitUntil: 'load' });
    await page.waitForSelector('#catalog-results .catalog-card');
    t.check('the approved off-timeline Siege prelude is absent from the Modern Timeline',
      await page.$$eval('#catalog-results [data-story="list:siege-dark-reign-prelude"]', (nodes) => nodes.length) === 0);
    for (const width of [1280, 640, 360]) {
      await page.setViewport({ width, height: 900 });
      t.check(`${width}px: card source remains visible without horizontal clipping`,
        await page.$eval('#catalog-results .result-source a', (node) => {
          const box = node.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth && node.checkVisibility();
        }));
      await page.$eval('.app-footer [data-view="about"]', (button) => button.click());
      await page.waitForSelector('#view-about:not([hidden])');
      const layout = await page.evaluate(() => {
        const footer = document.querySelector('.app-footer');
        const about = document.querySelector('#view-about');
        const links = [
          'https://www.comicbookherald.com/',
          'https://comicbookreadingorders.com/',
          'https://github.com/emreparker/marvel-comics',
        ].map((href) => [...about.querySelectorAll('a')].find((link) => link.href === href)).filter(Boolean);
        const fits = (node) => {
          const box = node.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth && node.checkVisibility();
        };
        return {
          links: links.map((link) => ({ text: link.textContent, href: link.href, target: link.target, rel: link.rel })),
          text: footer.textContent.replace(/\s+/g, ' ').trim(),
          expected: `Unofficial fan project. Comic details and links only. \u00a9 ${new Date().getFullYear()} MARVEL`,
          fits: links.length === 3 && links.every(fits),
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      t.check(`${width}px: footer has only the short attribution and opens About`,
        layout.text === layout.expected && await page.$eval('#about-h', (node) => document.activeElement === node),
        JSON.stringify(layout));
      t.check(`${width}px: About credits all external providers with safe links`,
        JSON.stringify(layout.links.map(({ text, href }) => [text, href])) === JSON.stringify([
          ['Comic Book Herald', 'https://www.comicbookherald.com/'],
          ['Comic Book Reading Orders', 'https://comicbookreadingorders.com/'],
          ['emreparker/marvel-comics', 'https://github.com/emreparker/marvel-comics'],
        ]) && layout.links.every((link) => link.target === '_blank' && link.rel === 'noopener noreferrer'),
        JSON.stringify(layout.links));
      t.check(`${width}px: source links wrap without horizontal overflow`,
        layout.fits && !layout.overflow, JSON.stringify(layout));
      await page.evaluate(() => { location.hash = '#/catalog'; });
      await page.waitForSelector('#catalog-results .catalog-card', { visible: true });
    }

    // Source checkouts omit the unbroken revision that expanded the packaged About page.
    const buildLabel = 'android 3000002; development; source 2997ac444933e92250d1e7910d8f8dddc55e7b21.';
    const profiles = [
      { width: 360, body: 24, theme: 'light' },
      { width: 320, body: 32, theme: 'dark' },
      { width: 412, body: 24, theme: 'system' },
      { width: 1280, body: 14, theme: 'dark', desktop: true },
    ];
    for (const profile of profiles) {
      const label = `About ${profile.width}px/${profile.body}px ${profile.theme}`;
      await page.setViewport({ width: profile.width, height: 900, isMobile: !profile.desktop });
      await page.emulateMediaFeatures([
        { name: 'prefers-color-scheme', value: 'light' },
        { name: 'prefers-reduced-motion', value: 'reduce' },
      ]);
      await page.goto(`${page.__origin}/?about-reflow=${profile.width}#/about`, { waitUntil: 'load' });
      await page.waitForSelector('#view-about:not([hidden])');
      await page.evaluate(({ body, theme, desktop }, buildLabel) => {
        const root = document.documentElement;
        root.removeAttribute('style');
        if (theme === 'system') root.removeAttribute('data-theme');
        else root.dataset.theme = theme;
        const ramp = desktop ? [12, 14, 18, 20, 28, 40] : [14, 16, 18, 20, 28, 32];
        const names = ['--t-caption', '--t-body', '--t-body-lg', '--t-subtitle', '--t-title', '--t-title-lg'];
        names.forEach((name, index) => root.style.setProperty(name, `${ramp[index] * body / ramp[1]}px`));
        document.querySelector('#about-build').textContent = buildLabel;
        document.querySelector('#view-about details').open = false;
      }, profile, buildLabel);
      await page.evaluate(() => document.fonts.ready);

      for (const expanded of [false, true]) {
        if (expanded) {
          await page.focus('#view-about summary');
          await page.keyboard.press('Enter');
        }
        const geometry = await page.evaluate(() => {
          const root = document.documentElement, about = document.querySelector('#view-about');
          const viewport = visualViewport, clipped = [];
          const walker = document.createTreeWalker(about, NodeFilter.SHOW_TEXT);
          let ranges = 0;
          while (walker.nextNode()) {
            const node = walker.currentNode;
            if (!node.textContent.trim() || !node.parentElement.checkVisibility()) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const box of range.getClientRects()) {
              if (!box.width || !box.height) continue;
              ranges++;
              if (box.left < viewport.offsetLeft - 1 || box.right > viewport.offsetLeft + viewport.width + 1) {
                clipped.push(node.textContent.trim().slice(0, 80));
              }
              for (let parent = node.parentElement; parent; parent = parent.parentElement) {
                const style = getComputedStyle(parent), edge = parent.getBoundingClientRect();
                if (/(hidden|clip)/.test(style.overflowX) && (box.left < edge.left - 1 || box.right > edge.right + 1)) {
                  clipped.push(`clipping ancestor: ${parent.tagName}`);
                }
              }
            }
          }
          return {
            root: root.clientWidth, scroll: root.scrollWidth, inner: innerWidth,
            visual: viewport.width, scale: viewport.scale, ranges, clipped,
            body: parseFloat(getComputedStyle(document.body).fontSize),
            build: document.querySelector('#about-build').textContent,
            open: about.querySelector('details').open,
            rows: about.querySelectorAll('.keys tr').length,
            rootOverflow: getComputedStyle(root).overflowX,
            bodyOverflow: getComputedStyle(document.body).overflowX,
          };
        });
        t.check(`${label}, disclosure ${expanded ? 'open' : 'closed'}: requested viewport and text size retained`,
          geometry.root === profile.width && Math.abs(geometry.visual - profile.width) <= 1
          && geometry.scale === 1 && geometry.body === profile.body && geometry.open === expanded,
          JSON.stringify(geometry));
        t.check(`${label}, disclosure ${expanded ? 'open' : 'closed'}: all About text fits without root clipping`,
          geometry.scroll <= geometry.root + 1 && geometry.inner === geometry.root
          && geometry.ranges > 20 && geometry.clipped.length === 0
          && !/(hidden|clip)/.test(geometry.rootOverflow) && !/(hidden|clip)/.test(geometry.bodyOverflow)
          && geometry.build === buildLabel && geometry.rows === 3, JSON.stringify(geometry));
      }
      await page.focus('#view-about a');
      t.check(`${label}: provider link keeps keyboard focus and its indicator`,
        await page.$eval('#view-about a', (node) => document.activeElement === node
          && node.matches(':focus-visible') && getComputedStyle(node).outlineStyle !== 'none'));
    }
  },
};
