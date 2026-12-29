import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { labelledName, labelWords, shownName } from '../src/js/lib/accname.js';
import {
  catalogCoverUrl, catalogEntryKey, defaultPath, eraSections, filterBySpotlightKind, firstSentence, groupCatalog,
  modernTimelineEntries, modernTimelineFeaturedCard, modernTimelineLists, parseCatalog, searchCatalog,
  shelfLists, sortSpotlightStories, sourceLabel, titleMatchesFirst, sourceLink, storyYear,
} from '../src/js/lib/catalog.js';
import { createEmptyState } from '../src/js/lib/model.js';
import { KEY } from '../src/js/storage.js';
import { modernTimelinePosition } from '../src/js/views/catalog.js';
import { creditsOnlyOwnSite } from '../src/js/views/shared/catalog-presentation.js';
import { ROOT, sourceIdentity } from './lib/release-identity.mjs';

const AMAZING = 'amazing-spider-man-reading-order-modern-marvel-era';

function timelineYearShape(catalog) {
  const lists = modernTimelineLists(catalog.lists);
  const placements = (catalog.sectionalGroups ?? []).filter((placement) => !placement.retired)
    .map((placement) => ({ ...placement, lists: placement.options.map((option) => option.list) }));
  const placed = new Set(placements.flatMap((placement) => placement.lists.map((list) => list.id)));
  const sections = eraSections([
    ...modernTimelineEntries(lists).filter((story) => !story.lists.some((list) => placed.has(list.id))),
    ...placements,
  ]);
  const shape = [];
  let previous = null;
  for (const section of sections) {
    if (!Number.isInteger(section.from) || !Number.isInteger(section.to)) continue;
    if (previous !== null) {
      for (let year = previous + 1; year < section.from; year++) shape.push({ year, empty: true, gap: true });
    }
    const populated = new Set(section.stories.map(storyYear));
    for (let year = section.from; year <= section.to; year++) {
      shape.push({ year, empty: !populated.has(year), gap: false });
    }
    previous = section.to;
  }
  return shape;
}

function measuredYearShape(nodes) {
  return nodes.map((node) => ({ year: Number(node.year.match(/\d{4}/)?.[0]), empty: node.empty, gap: node.gap }));
}

async function syntheticEmptyYear(page, rawCatalog, primary, check, route) {
  const fixture = {
    ...rawCatalog,
    lists: rawCatalog.lists.filter((list) => list.timeline !== 2000
      && !(list.timeline >= 2012 && list.timeline <= 2014)),
  };
  const expected = timelineYearShape(parseCatalog(fixture));
  assert.ok(expected.some((node) => node.year === 2000 && node.empty && !node.gap),
    'Synthetic catalog must exercise an internal empty year through the real renderer');
  assert.deepEqual(expected.filter((node) => node.gap).map((node) => node.year), [2012, 2013, 2014],
    'Synthetic catalog must exercise the inter-era gap separately from an internal empty year');
  const progress = await page.evaluate((key) => localStorage.getItem(key), KEY);
  const textTokens = await page.evaluate(() => Object.fromEntries(
    ['--t-caption', '--t-body', '--t-body-lg', '--t-subtitle', '--t-title', '--t-title-lg']
      .map((name) => [name, document.documentElement.style.getPropertyValue(name)]),
  ));
  const script = await page.evaluateOnNewDocument((catalog) => {
    const fetch = window.fetch;
    window.fetch = async (...args) => {
      const response = await fetch(...args);
      return new URL(response.url).pathname.endsWith('/catalog.json')
        ? new Response(JSON.stringify(catalog), { status: 200, headers: { 'Content-Type': 'application/json' } })
        : response;
    };
  }, fixture);
  try {
    await page.reload({ waitUntil: 'networkidle0' });
    await route(page, 'catalog');
    await page.evaluate((tokens) => {
      document.documentElement.dataset.theme = 'dark';
      for (const [name, value] of Object.entries(tokens)) document.documentElement.style.setProperty(name, value);
    }, textTokens);
    await page.waitForSelector(primary);
    await page.evaluate(() => document.fonts.ready);
    const item = await geometry(page, primary);
    check(item.android && item.body === 32 && item.theme === 'dark',
      'M11: synthetic years use the same dark Android 200 percent text profile');
    check(isDeepStrictEqual(measuredYearShape(item.nodes), expected),
      'M11: synthetic catalog renders the exact populated, internal empty and inter-era gap years');
    check(!item.overflow && item.nodes.every((node) => Math.abs(node.dot - node.rail) <= 2
      && node.dotRight <= node.textLeft && (node.stemRight === null || node.stemRight < node.textLeft)),
    'M11: synthetic normal, empty and gap markers align with the rail and clear text at 200 percent');
    await page.evaluate(() => {
      const marker = [...document.querySelectorAll('#catalog-results .timeline-era .timeline-year-marker.is-empty')]
        .find((node) => node.querySelector('.visually-hidden')?.textContent === '2000, no Reading Lists');
      if (!marker) throw new Error('Synthetic internal empty-year marker is missing');
      marker.parentElement.dataset.syntheticEmptyYear = '2000';
    });
    const ax = await accessibleCard(page, '[data-synthetic-empty-year="2000"]');
    check(ax.some((node) => node.role === 'StaticText' && node.name === '2000, no Reading Lists')
      && !ax.some((node) => ['heading', 'button', 'link'].includes(node.role)),
    'M11: synthetic empty year has its truthful accessible name and no reading action');
    check(await page.evaluate((key) => localStorage.getItem(key), KEY) === progress,
      'M11: synthetic empty-year layout does not write reading progress');
  } finally {
    await page.removeScriptToEvaluateOnNewDocument(script.identifier);
    await page.reload({ waitUntil: 'networkidle0' });
    await route(page, 'catalog');
    await page.waitForSelector(primary);
  }
}

// No shipped list credits several sites yet, so a synthetic one shows that three credited sites, a
// separate picks site and a reading note stay readable on a phone at large text.
async function syntheticMultiSource(page, rawCatalog, primary, check, route, click) {
  const maker = rawCatalog.lists.find((list) => list.id === 'the-maker-reading-order');
  assert.ok(maker, 'Synthetic multi-source card needs The Maker as its base');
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
  const hrefs = [...multi.sourceCredits.map((credit) => credit.url), multi.picksSource];
  const progress = await page.evaluate((key) => localStorage.getItem(key), KEY);
  const script = await page.evaluateOnNewDocument((catalog) => {
    const fetch = window.fetch;
    window.fetch = async (...args) => {
      const response = await fetch(...args);
      return new URL(response.url).pathname.endsWith('/catalog.json')
        ? new Response(JSON.stringify(catalog), { status: 200, headers: { 'Content-Type': 'application/json' } })
        : response;
    };
  }, { ...rawCatalog, lists: [...rawCatalog.lists, multi] });
  const credits = (holder) => page.$eval(holder, (node) => {
    const line = node.querySelector('.result-source');
    const box = line?.getBoundingClientRect();
    return {
      text: line?.textContent,
      note: node.querySelector('.list-reading-note')?.textContent ?? null,
      first: node.firstElementChild?.className,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      links: [...(line?.querySelectorAll('a') ?? [])].map((link) => {
        const rects = [...link.getClientRects()];
        return {
          href: link.href, target: link.target, rel: link.rel,
          inside: rects.length > 0 && rects.every((rect) => rect.left >= box.left - 1 && rect.right <= box.right + 1),
        };
      }),
    };
  });
  const linked = (item) => JSON.stringify(item.links.map((link) => link.href)) === JSON.stringify(hrefs)
    && item.links.every((link) => link.inside && link.target === '_blank' && link.rel === 'noopener noreferrer')
    && item.text.startsWith('Sources: Comic Book Herald, UncannyXMen.net, Comic Book Reading Orders, with picks from ')
    && !item.overflow;
  try {
    await page.reload({ waitUntil: 'networkidle0' });
    await route(page, 'spotlights');
    const card = `#view-spotlights .catalog-card[data-story="${catalogEntryKey(multi)}"]`;
    await page.waitForSelector(card);
    await page.evaluate(() => document.fonts.ready);
    const onCard = await credits(card);
    check(linked(onCard) && onCard.note === null,
      `M12: synthetic multi-source card links all four sites inside its box, without the reading note ${JSON.stringify(onCard)}`);
    await click(page, `${card} [data-act="preview"]`);
    await page.waitForSelector('#preview[open]');
    const inPreview = await credits('#preview-source');
    check(linked(inPreview) && inPreview.note === multi.readingNote && inPreview.first === 'rail-hint list-reading-note',
      `M12: synthetic multi-source Preview leads with the reading note and links all four sites ${JSON.stringify(inPreview)}`);
    await click(page, '#preview-close');
    check(await page.evaluate((key) => localStorage.getItem(key), KEY) === progress,
      'M12: synthetic multi-source card does not write reading progress');
  } finally {
    await page.removeScriptToEvaluateOnNewDocument(script.identifier);
    await page.reload({ waitUntil: 'networkidle0' });
    await route(page, 'spotlights');
    await page.waitForSelector(primary);
  }
}
export const catalogCardProfiles = [
  ...[320, 360, 412].map((width, index) => ({
    id: `M0${index + 1}`, width, height: width === 320 ? 740 : width === 360 ? 800 : 915,
    route: 'age-silver', list: AMAZING, theme: 'light',
  })),
  ...[320, 360, 412].map((width, index) => ({
    id: `M0${index + 4}`, width, height: width === 320 ? 740 : width === 360 ? 800 : 915,
    route: 'spotlights', list: AMAZING, theme: 'dark', image: width === 412,
  })),
  ...[320, 360, 412].map((width, index) => ({
    id: `M0${index + 7}`, width, height: width === 320 ? 740 : width === 360 ? 800 : 915,
    route: 'genres', list: 'ultimate-marvel-intro', theme: 'light',
  })),
  { id: 'M10', width: 360, height: 800, route: 'age-silver', list: AMAZING, theme: 'dark', textScale: 1.5 },
  { id: 'M11', width: 320, height: 740, route: 'catalog', theme: 'dark', textScale: 2 },
  { id: 'M12', width: 412, height: 915, route: 'spotlights', list: 'xmen-claremont-era', theme: 'light', textScale: 2 },
  { id: 'M13', width: 360, height: 800, route: 'genres', list: 'hickman-minimal', theme: 'dark', textScale: 1.5 },
  { id: 'M14', width: 800, height: 360, route: 'age-silver', list: AMAZING, theme: 'light' },
  { id: 'M15', width: 1280, height: 900, route: 'catalog', theme: 'light' },
  { id: 'M16', width: 1280, height: 900, route: 'catalog', theme: 'light', desktop: true },
];

async function geometry(page, selector) {
  return page.$eval(selector, (card) => {
    const box = (node) => {
      const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const main = card.querySelector('.catalog-card-main');
    const style = getComputedStyle(main);
    const mainBox = box(main);
    const left = mainBox.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    const right = mainBox.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
    const title = card.querySelector('.catalog-card-title');
    const art = card.querySelector('.ocard-art');
    const parts = [...card.querySelector('.catalog-card-text').children].map((node) => {
      const bounds = box(node);
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const broken = [], clipped = [];
      let words = 0;
      while (walker.nextNode()) {
        const text = walker.currentNode;
        if (text.parentElement.closest('details:not([open])') && !text.parentElement.closest('summary')) continue;
        for (const match of text.textContent.matchAll(/[A-Za-z]+/g)) {
          const range = document.createRange();
          range.setStart(text, match.index);
          range.setEnd(text, match.index + match[0].length);
          const rects = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
          if (!rects.length) continue;
          words++;
          if (new Set(rects.map((rect) => Math.round(rect.top))).size > 1) broken.push(match[0]);
          if (rects.some((rect) => rect.left < bounds.left - 1 || rect.right > bounds.right + 1)) {
            clipped.push(match[0]);
          }
        }
      }
      return {
        className: node.className, text: node.textContent, hidden: node.hidden,
        bounds, words, broken, clipped, font: parseFloat(getComputedStyle(node).fontSize),
      };
    });
    const label = art.querySelector('.ofs');
    const range = document.createRange();
    range.selectNodeContents(label);
    const labelWordWidths = [...label.textContent.matchAll(/[A-Za-z]+/g)].map((match) => {
      const word = document.createRange();
      word.setStart(label.firstChild, match.index);
      word.setEnd(label.firstChild, match.index + match[0].length);
      return word.getBoundingClientRect().width;
    });
    const marker = card.querySelector('.timeline-position-current');
    const flow = card.closest('.timeline-flow');
    const nodes = flow ? [...flow.querySelectorAll('.timeline-year-marker')].map((node) => {
      const bounds = box(node);
      const dot = getComputedStyle(node, '::after'), stem = getComputedStyle(node, '::before');
      const rail = getComputedStyle(flow, '::before');
      const outerWidth = (css) => parseFloat(css.width) + (css.boxSizing === 'border-box' ? 0
        : parseFloat(css.paddingLeft) + parseFloat(css.paddingRight)
          + parseFloat(css.borderLeftWidth) + parseFloat(css.borderRightWidth));
      const dotWidth = outerWidth(dot);
      const translate = dot.transform === 'none' ? 0 : new DOMMatrixReadOnly(dot.transform).m41;
      return {
        year: node.textContent.trim(), empty: node.classList.contains('is-empty'),
        gap: !node.closest('.timeline-era'),
        rail: box(flow).left + parseFloat(rail.left) + outerWidth(rail) / 2,
        dot: bounds.left + parseFloat(dot.left) + dotWidth / 2 + translate,
        dotRight: bounds.left + parseFloat(dot.left) + dotWidth + translate,
        dotWidth, dotBoxSizing: dot.boxSizing,
        dotCssWidth: parseFloat(dot.width), dotTranslation: translate,
        dotLeft: bounds.left + parseFloat(dot.left),
        dotBorders: [parseFloat(dot.borderLeftWidth), parseFloat(dot.borderRightWidth)],
        dotPadding: [parseFloat(dot.paddingLeft), parseFloat(dot.paddingRight)],
        stemRight: stem.display === 'none' ? null : bounds.left + parseFloat(stem.left) + parseFloat(stem.width),
        textLeft: bounds.left,
      };
    }) : [];
    return {
      story: card.dataset.story, title: title.textContent, card: box(card), main: mainBox,
      content: { left, right, width: right - left }, art: box(art), titleBox: box(title),
      composition: { display: style.display, wrap: style.flexWrap,
        text: getComputedStyle(card.querySelector('.catalog-card-text')).display },
      marker: marker ? box(marker) : null, parts, nodes,
      label: { text: label.textContent, width: label.clientWidth, scroll: label.scrollWidth,
        lines: new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size,
        widestWord: Math.max(0, ...labelWordWidths) },
      actions: [...card.querySelectorAll('.catalog-card-actions button')].map((node) => ({
        ...box(node), text: node.textContent, key: node.dataset.key, act: node.dataset.act,
      })),
      preview: (() => {
        const node = card.querySelector('.catalog-card-title [data-act="preview"]');
        return node ? { ...box(node), key: node.dataset.key, name: node.getAttribute('aria-label') } : null;
      })(),
      source: card.querySelector('.result-source a')?.getAttribute('href') ?? null,
      body: parseFloat(getComputedStyle(document.body).fontSize),
      theme: document.documentElement.dataset.theme,
      android: !!document.querySelector('link[href="./android/mobile.css"]'),
      // Phone emulation widens innerWidth to fit an overflowing page, up to four times the screen.
      // Against the stylesheet from before the 2026-10-24 card fix, comparing with innerWidth reported
      // overflow only at M11; the root's client width, which stays the screen width, reports it at
      // every phone case from M01 to M13.
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });
}

async function accessibleCard(page, selector) {
  const client = await page.createCDPSession();
  try {
    const { root } = await client.send('DOM.getDocument');
    const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    const { node } = await client.send('DOM.describeNode', { nodeId });
    const { nodes } = await client.send('Accessibility.getFullAXTree');
    const byId = new Map(nodes.map((entry) => [entry.nodeId, entry]));
    const article = nodes.find((entry) => entry.backendDOMNodeId === node.backendNodeId);
    assert.ok(article, `Article must exist in accessibility tree: ${selector}`);
    const walk = (entry) => [
      ...(!entry.ignored && entry.name?.value ? [{ role: entry.role.value, name: entry.name.value }] : []),
      ...(entry.childIds ?? []).flatMap((id) => walk(byId.get(id))),
    ];
    return walk(article);
  } finally {
    await client.detach();
  }
}

async function captureCard(page, selector, profile) {
  if (!process.env.MRT_ANDROID_SCREENSHOTS || process.argv.some((arg) => arg.startsWith('--catalog-mutation='))) return;
  const clip = await page.$eval(selector, (card) => {
    const box = card.getBoundingClientRect();
    const year = card.closest('.timeline-year-row')?.getBoundingClientRect();
    const flow = card.closest('.timeline-flow')?.getBoundingClientRect();
    const x = Math.max(0, flow?.left ?? box.left);
    const y = Math.max(0, (year?.top ?? box.top) + scrollY);
    return { x, y, width: Math.min(innerWidth, box.right) - x, height: box.bottom + scrollY - y };
  });
  await mkdir(process.env.MRT_ANDROID_SCREENSHOTS, { recursive: true });
  await page.screenshot({ path: join(process.env.MRT_ANDROID_SCREENSHOTS, `${profile.id}-catalog.png`), clip });
}

function placeholderCases(catalog) {
  const stories = groupCatalog(catalog.lists);
  const position = modernTimelinePosition(createEmptyState(), groupCatalog(modernTimelineLists(catalog.lists)), {
    dropped: catalog.dropped,
  });
  assert.equal(position.kind, 'current', 'Placeholder fixture requires an intact current timeline position');
  const featured = modernTimelineFeaturedCard(catalog.lists, 'catalog');
  assert.ok(featured, 'Placeholder fixture requires the existing setup guide');
  const current = stories.find((story) => story.key === position.storyKey);
  assert.ok(current, 'Placeholder fixture requires the helper-selected current story');
  const cases = [
    { story: current, compactSource: 'Recap Page', position },
    { story: groupCatalog([featured])[0], compactSource: null, featured: true },
    ...[
      ['revolutionary-war', 'Comic Book Herald'],
      ['marvel-knights-to-planet-x-62', 'Recap Page'],
    ].map(([id, compactSource]) => {
      const story = stories.find((entry) => entry.lists.some((list) => list.id === id));
      assert.ok(story, `Placeholder fixture missing: ${id}`);
      return { story, compactSource };
    }),
  ].map((entry) => ({
    ...entry,
    list: defaultPath(entry.story),
    selector: `${entry.featured ? '#modern-timeline-feature' : '#catalog-results'} .catalog-card[data-story="${entry.story.key}"]`,
  }));
  for (const entry of cases) {
    assert.equal(Boolean(sourceLink(entry.list)), Boolean(entry.compactSource),
      `${entry.list.id}: linked versus plain-text fixture provenance must remain intentional`);
  }
  return cases;
}

async function placeholderAX(page, cases, path) {
  const client = await page.createCDPSession();
  try {
    const raw = await client.send('Accessibility.getFullAXTree');
    await writeFile(path, `${JSON.stringify(raw, null, 2)}\n`);
    const { root } = await client.send('DOM.getDocument');
    const dom = [];
    for (const entry of cases) {
      const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector: entry.selector });
      assert.ok(nodeId, `Placeholder DOM fixture missing: ${entry.selector}; raw AX retained at ${path}`);
      const { node } = await client.send('DOM.describeNode', { nodeId, depth: -1, pierce: true });
      const fallback = await client.send('DOM.querySelector', { nodeId, selector: '.cover-fallback' });
      assert.ok(fallback.nodeId, `${entry.list.id}: fallback DOM fixture missing; raw AX retained at ${path}`);
      const described = await client.send('DOM.describeNode', { nodeId: fallback.nodeId, depth: -1, pierce: true });
      dom.push({ selector: entry.selector, card: node, fallback: described.node });
    }
    await writeFile(path, `${JSON.stringify({ ...raw, dom }, null, 2)}\n`);
    const byId = new Map(raw.nodes.map((node) => [node.nodeId, node]));
    const walk = (node) => {
      assert.ok(node, `Incomplete AX traversal; raw response retained at ${path}`);
      return [node, ...(node.childIds ?? []).flatMap((id) => walk(byId.get(id)))];
    };
    const backendIds = (node) => [
      node.backendNodeId,
      ...[...(node.children ?? []), ...(node.pseudoElements ?? []), ...(node.shadowRoots ?? [])]
        .flatMap(backendIds),
    ];
    return dom.map((entry) => {
      const article = raw.nodes.find((node) => node.backendDOMNodeId === entry.card.backendNodeId);
      assert.ok(article, `Card absent from actual AX: ${entry.selector}; raw response retained at ${path}`);
      // Generated initials can have their own AX descendants below a pseudo-element's DOM identity.
      const fallbackIds = new Set(backendIds(entry.fallback));
      const decorative = new Set(raw.nodes.filter((node) => fallbackIds.has(node.backendDOMNodeId))
        .flatMap(walk).map((node) => node.nodeId));
      const card = walk(article);
      return {
        exposed: card.filter((node) => decorative.has(node.nodeId) && !node.ignored),
        meaningful: card.filter((node) => !decorative.has(node.nodeId) && !node.ignored
          && node.name?.value && node.role?.value !== 'InlineTextBox')
          .map((node) => ({
            role: node.role.value, name: node.name.value,
            properties: (node.properties ?? []).filter((prop) => ['level', 'expanded', 'current', 'disabled'].includes(prop.name))
              .map((prop) => ({ name: prop.name, value: prop.value.value })),
          })),
        fallbackBackendIds: [...fallbackIds],
      };
    });
  } finally {
    await client.detach();
  }
}

async function placeholderKeyboard(page, selector) {
  const controls = 'a[href], button, summary, [tabindex]';
  const identify = (node) => ({
    story: node.closest('.catalog-card')?.dataset.story ?? null,
    tag: node.tagName, role: node.getAttribute('role') ?? ({
      A: 'link', BUTTON: 'button', SUMMARY: 'DisclosureTriangle',
    }[node.tagName] ?? null),
    id: node.id, key: node.dataset.key ?? null, act: node.dataset.act ?? null,
    name: node.getAttribute('aria-label') ?? node.textContent.trim(),
    href: node.getAttribute('href'), decorative: !!node.closest('.cover-fallback'),
  });
  const expected = await page.$eval(selector, (card, query) => [...card.querySelectorAll(query)]
    .filter((node) => node.tabIndex >= 0 && !node.disabled && node.getClientRects().length
      && getComputedStyle(node).visibility !== 'hidden')
    .map((node) => ({
      story: card.dataset.story, tag: node.tagName,
      role: node.getAttribute('role') ?? ({ A: 'link', BUTTON: 'button', SUMMARY: 'DisclosureTriangle' }[node.tagName] ?? null),
      id: node.id, key: node.dataset.key ?? null, act: node.dataset.act ?? null,
      name: node.getAttribute('aria-label') ?? node.textContent.trim(),
      href: node.getAttribute('href'), decorative: !!node.closest('.cover-fallback'),
    })), controls);
  assert.ok(expected.length, `${selector}: keyboard fixture has no visible controls`);
  await page.$eval(selector, (card, query) => [...card.querySelectorAll(query)]
    .find((node) => node.tabIndex >= 0 && !node.disabled && node.getClientRects().length
      && getComputedStyle(node).visibility !== 'hidden').focus(), controls);
  const readFocus = async () => {
    const handle = await page.evaluateHandle(() => document.activeElement);
    try { return await handle.evaluate(identify); }
    finally { await handle.dispose(); }
  };
  const forward = [await readFocus()];
  for (let i = 0; i < expected.length; i++) {
    await page.keyboard.press('Tab');
    forward.push(await readFocus());
  }
  const reverse = [await readFocus()];
  await page.keyboard.down('Shift');
  try {
    for (let i = 0; i <= expected.length; i++) {
      await page.keyboard.press('Tab');
      reverse.push(await readFocus());
    }
  } finally {
    await page.keyboard.up('Shift');
  }
  return { expected, forward, reverse };
}

async function catalogPlaceholderAccessibility({ page, profile, catalog, rawCatalog, check, route, click }) {
  assert.ok(['M11', 'M16'].includes(profile.id)
    && isDeepStrictEqual(profile, catalogCardProfiles.find((entry) => entry.id === profile.id)),
  'Placeholder AX proof is bounded to existing M11 and M16');
  assert.ok(!process.argv.some((arg) => arg.startsWith('--catalog-mutation='))
    && !process.argv.includes('--catalog-interactions-only'), 'Placeholder AX proof cannot be mixed with another proof mode');
  const output = process.env.MRT_CATALOG_EVIDENCE;
  const screenshots = process.env.MRT_ANDROID_SCREENSHOTS;
  assert.ok(output && screenshots, 'Placeholder AX proof requires raw-evidence and screenshot directories');
  const baseline = process.env.MRT_CATALOG_BASELINE
    ? JSON.parse(await readFile(join(process.env.MRT_CATALOG_BASELINE, `${profile.id}-placeholder.json`), 'utf8'))
    : null;
  const cases = placeholderCases(catalog);
  const primary = cases[0].selector;
  const digest = (value) => createHash('sha256').update(value).digest('hex');
  const canonical = await readFile(new URL('../src/js/views/shared/catalog-presentation.js', import.meta.url));
  const evidence = {
    profile, browser: await page.browser().version(), source: sourceIdentity(), runtimeSha256: digest(canonical),
    requestedViewport: page.viewport(),
    proofSha256: digest(await readFile(new URL(import.meta.url))),
    diffSha256: digest(execFileSync('git', ['diff', 'HEAD', '--', 'src', 'scripts', 'packaging'], { cwd: ROOT })),
    catalogSha256: digest(JSON.stringify(rawCatalog)), states: [],
  };
  await mkdir(output, { recursive: true });
  const persist = () => writeFile(join(output, `${profile.id}-placeholder.json`), `${JSON.stringify(evidence, null, 2)}\n`);
  await persist();
  const progress = await page.evaluate((key) => localStorage.getItem(key), KEY);
  assert.equal(progress, null, 'Placeholder fixture requires a fresh synthetic empty library');
  await route(page, 'data');
  await page.select('#opt-theme', profile.theme);
  assert.equal(await page.$eval('#opt-covers', (node) => node.checked), false,
    'Placeholder fixture must start with covers disabled');

  for (const [state, covers] of [['off', false], ['on', true], ['off-again', false]]) {
    await route(page, 'data');
    if (await page.$eval('#opt-covers', (node) => node.checked) !== covers) await click(page, '#opt-covers');
    await route(page, 'catalog');
    // The setup guide waits behind a closed "Earlier stories (optional)" summary on the Modern
    // Timeline (owner, 2026-12-29), so a reader opens it before its card is on screen.
    await page.evaluate(() => {
      const disclosure = document.querySelector('#modern-timeline-feature .setup-guide-disclosure');
      if (disclosure) disclosure.open = true;
    });
    for (const entry of cases) {
      await page.waitForSelector(entry.selector, { visible: true });
      if (covers && catalogCoverUrl(entry.list)) {
        await page.$eval(`${entry.selector} img`, async (image) => {
          image.scrollIntoView();
          await image.decode();
        });
      }
    }
    await page.evaluate(async () => {
      await document.fonts.ready;
      document.activeElement?.blur();
      scrollTo(0, 0);
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    const rawPath = join(output, `${profile.id}-${state}-raw-ax.json`);
    const ax = await placeholderAX(page, cases, rawPath);
    const snapshot = {
      state, rawPath, cards: [],
      viewport: await page.evaluate(() => {
        const root = document.documentElement;
        const visual = window.visualViewport;
        return {
          width: innerWidth, height: innerHeight, dpr: devicePixelRatio,
          root: { clientWidth: root.clientWidth, clientHeight: root.clientHeight,
            scrollWidth: root.scrollWidth, scrollHeight: root.scrollHeight },
          visual: visual ? { width: visual.width, height: visual.height, scale: visual.scale,
            offsetLeft: visual.offsetLeft, offsetTop: visual.offsetTop } : null,
        };
      }),
    };
    for (const [index, entry] of cases.entries()) {
      snapshot.cards.push({
        ...await geometry(page, entry.selector), ...ax[index],
        appearance: await page.$eval(entry.selector, (card) => ({
          ariaHidden: card.querySelector('.cover-fallback').getAttribute('aria-hidden'),
          fallbackVisible: card.querySelector('.cover-fallback').getClientRects().length > 0,
          imageVisible: card.querySelector('img').getClientRects().length > 0,
          imageDecoded: card.querySelector('img').complete && card.querySelector('img').naturalWidth > 0,
          imageAlt: card.querySelector('img').alt,
          current: card.getAttribute('aria-current'),
        })),
      });
    }
    if (state !== 'off-again') {
      await captureCard(page, primary, { ...profile, id: `${profile.id}-${state}` });
      snapshot.image = `${profile.id}-${state}-catalog.png`;
      snapshot.imageSha256 = digest(await readFile(join(screenshots, snapshot.image)));
    }
    evidence.states.push(snapshot);
    await persist();
    for (const [index, entry] of cases.entries()) {
      snapshot.cards[index].keyboard = await placeholderKeyboard(page, entry.selector);
      await persist();
    }
    if (!evidence.servedSha256) {
      const served = await page.evaluate(async (desktop) => {
        const read = async (path) => {
          const response = await fetch(path);
          if (!response.ok) throw new Error(`Missing proof input: ${path} (${response.status})`);
          return response.text();
        };
        return {
          runtime: await read('/js/views/shared/catalog-presentation.js'),
          build: desktop ? null : await read('/build-info.json'),
          manifest: desktop ? null : await read('/android-assets.json'),
        };
      }, !!profile.desktop);
      evidence.servedSha256 = digest(served.runtime);
      evidence.build = served.build === null ? null : JSON.parse(served.build);
      evidence.assetManifestSha256 = served.manifest === null ? null : digest(served.manifest);
      await persist();
    }

    const name = `${profile.id} ${state}`;
    check(evidence.servedSha256 === evidence.runtimeSha256, `${name}: served runtime equals canonical source`);
    check(evidence.requestedViewport.width === profile.width && evidence.requestedViewport.height === profile.height
      && snapshot.viewport.root.clientWidth === profile.width && snapshot.viewport.root.clientHeight === profile.height
      && snapshot.viewport.visual?.width === profile.width && snapshot.viewport.visual.height === profile.height
      && snapshot.viewport.visual.scale === 1 && snapshot.viewport.dpr === 1,
    `${name}: exact requested, root-client and visual viewport with unit scale and DPR`);
    check(await page.$eval('#opt-covers', (node) => node.checked) === covers,
      `${name}: real Settings cover control owns the transition`);
    check(await page.evaluate((key) => localStorage.getItem(key), KEY) === progress,
      `${name}: catalog, settings and keyboard navigation do not write reading progress`);
    if (baseline) {
      check(isDeepStrictEqual(profile, baseline.profile) && evidence.catalogSha256 === baseline.catalogSha256
        && evidence.browser === baseline.browser, `${name}: paired proof uses the same browser, profile and catalog fixture`);
    }
    const previous = baseline?.states.find((entry) => entry.state === state);
    if (baseline) assert.ok(previous, `${name}: complete retained baseline required`);
    if (previous) check(isDeepStrictEqual(snapshot.viewport, previous.viewport)
      && isDeepStrictEqual(evidence.requestedViewport, baseline.requestedViewport),
    `${name}: requested, inner, root-scroll and visual viewport evidence is unchanged`);
    if (snapshot.image && previous) {
      check(snapshot.image === previous.image && snapshot.imageSha256 === previous.imageSha256,
        `${name}: matched primary-card PNG bytes are identical`);
    }
    for (const [index, entry] of cases.entries()) {
      const item = snapshot.cards[index];
      const label = `${name} ${entry.list.id}`;
      const meaningful = item.meaningful;
      const title = entry.story.name ?? entry.list.name;
      const description = firstSentence(entry.list.description);
      const metadata = `${entry.list.count} comic${entry.list.count === 1 ? '' : 's'}`;
      const preview = shownName([title], 'Preview');
      const sourceName = entry.compactSource
        ? `Source of ${entry.list.name}: ${entry.compactSource}` : sourceLabel(entry.list);
      const expected = [
        // The whole timeline's count sits under the page heading, not on the card (owner, 2026-12-29).
        ...(entry.position ? [['StaticText', 'YOU ARE HERE']] : []),
        ['heading', preview], ['button', preview], ['StaticText', description], ['StaticText', metadata],
        ...(creditsOnlyOwnSite(entry.list) ? [] : [[entry.compactSource ? 'link' : 'StaticText', sourceName]]),
        ['button', labelledName('Add to library', entry.list.name)],
      ];
      const positions = expected.map(([role, text]) => meaningful.findIndex((node) => node.role === role
        && (text === 'YOU ARE HERE' ? node.name.toUpperCase() === text : node.name === text)));
      check(item.exposed.length === 0,
        `${label}: decorative fallback exposes no AX content (${item.exposed.map((node) => node.name?.value ?? node.role?.value).join(', ')})`);
      check(item.appearance.ariaHidden === 'true', `${label}: fallback has explicit aria-hidden=true`);
      check(positions.every((at, i) => at >= 0 && (!i || at > positions[i - 1])),
        `${label}: exact meaningful names, provenance roles and reading order are retained`);
      check(meaningful.filter((node) => node.role === 'heading' && node.name === preview).length === 1
        && !meaningful.some((node) => node.role === 'image'),
      `${label}: one real heading and decorative image semantics`);
      check(item.source === (creditsOnlyOwnSite(entry.list) ? null : sourceLink(entry.list))
        && !item.parts.find((part) => part.className === 'result-source')?.text.includes('Snapshot taken'),
      `${label}: exact source destination retained, with the snapshot left to Preview`);
      check(item.appearance.current === (entry.position ? 'step' : null),
        `${label}: current-position semantics retained`);
      const loadedCover = covers && Boolean(catalogCoverUrl(entry.list));
      check(item.appearance.fallbackVisible === !loadedCover && item.appearance.imageVisible === loadedCover
        && (!loadedCover || item.appearance.imageDecoded) && item.appearance.imageAlt === '',
      `${label}: original fixture cover and visible fallback follow Settings`);
      check(item.android === !profile.desktop && item.body === (profile.desktop ? 14 : 16 * (profile.textScale ?? 1))
        && item.theme === profile.theme, `${label}: actual entry, theme and CSS text-token profile`);
      check(isDeepStrictEqual(item.keyboard.forward.slice(0, -1), item.keyboard.expected)
        && isDeepStrictEqual(item.keyboard.reverse.slice(1, -1), [...item.keyboard.expected].reverse())
        && [...item.keyboard.forward, ...item.keyboard.reverse].every((node) => !node.decorative),
      `${label}: real Tab and Shift+Tab traverse all card controls without decorative stops`);
      if (previous) {
        const old = previous.cards.find((card) => card.story === item.story);
        assert.ok(old, `${label}: paired card baseline required`);
        check(isDeepStrictEqual(item.meaningful, old.meaningful), `${label}: complete meaningful AX projection unchanged`);
        check(isDeepStrictEqual(item.keyboard, old.keyboard), `${label}: exact keyboard identities and boundary controls unchanged`);
        check(['card', 'main', 'content', 'art', 'titleBox', 'composition', 'marker', 'parts', 'nodes', 'label', 'actions']
          .every((key) => isDeepStrictEqual(item[key], old[key])), `${label}: exact card geometry and visible text unchanged`);
      }
    }
  }
  check(evidence.states[1].cards[0].appearance.imageDecoded
    && evidence.states[1].cards[0].appearance.imageVisible, `${profile.id}: cover-on actually decodes the primary original-SVG fixture`);
  const preview = `${primary} [data-act="preview"]`;
  await page.focus(preview);
  await click(page, preview);
  await page.waitForSelector('#preview[open]');
  check(await page.$eval('#preview-desc', (node, text) => node.textContent === text, cases[0].list.description),
    `${profile.id}: Preview retains full description`);
  await click(page, '#preview-close');
  await page.waitForSelector('#preview:not([open])');
  check(await page.$eval(preview, (node) => document.activeElement === node),
    `${profile.id}: Preview close restores the exact card action`);
  check(await page.evaluate((key) => localStorage.getItem(key), KEY) === progress,
    `${profile.id}: Preview does not mark progress`);
  console.log(`CATALOG PLACEHOLDER ${profile.id}: ${evidence.states.length} raw AX captures, 2 saved images; evidence ${output}`);
}

async function withoutCatalogComposition(page, selector) {
  const saved = await page.evaluate(() => {
    const sheet = [...document.styleSheets].find((entry) => entry.href?.endsWith('/android/mobile.css'));
    const index = [...sheet.cssRules].findIndex((rule) => rule instanceof CSSMediaRule
      && rule.conditionText === '(max-width: 700px)'
      && rule.cssText.includes('.catalog-card-text'));
    if (index === -1) return null;
    const css = sheet.cssRules[index].cssText;
    sheet.deleteRule(index);
    return { index, css };
  });
  assert.ok(saved, 'Only the new catalog composition block may be removed for the paired measurement');
  try {
    return await geometry(page, selector);
  } finally {
    await page.evaluate(({ index, css }) => {
      const sheet = [...document.styleSheets].find((entry) => entry.href?.endsWith('/android/mobile.css'));
      sheet.insertRule(css, index);
    }, saved);
  }
}

// M11 is the one 200 per cent case on a 320px phone, where MCU Prep once overflowed to 409px.
async function searchFieldReflow(page, profile, check, route) {
  for (const [width, height] of [[320, 740], [360, 800]]) {
    await page.setViewport({ width, height, isMobile: true, hasTouch: true });
    await route(page, 'genres');
    await page.waitForSelector('#genres-choices select', { visible: true });
    const genres = await page.$eval('#genres-choices', async (node) => {
      await document.fonts.ready;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const root = document.documentElement;
      const parts = [...node.querySelectorAll('label, select')].map((part) => {
        const { left, right, width: size } = part.getBoundingClientRect();
        return { left, right, width: size, text: part.tagName === 'LABEL' ? part.textContent : part.value };
      });
      return { scroll: root.scrollWidth, client: root.clientWidth,
        font: parseFloat(getComputedStyle(document.body).fontSize), parts };
    });
    check(genres.font === 16 * profile.textScale && genres.parts.length === 4,
      `${profile.id} Genres at ${width}px: both labelled controls keep the profile's text size`);
    check(genres.scroll <= genres.client + 1
      && genres.parts.every((part) => part.width > 0 && part.left >= -1 && part.right <= genres.client + 1),
    `${profile.id} Genres at ${width}px: labels and dropdowns stay on screen ${JSON.stringify(genres)}`);
    for (const [view, form] of [['marvel-on-screen', '.mcu-prep-search'], ['young-readers', '#form-young-readers-search']]) {
      await route(page, view);
      const selector = `#view-${view} ${form}`;
      await page.waitForSelector(`${selector} input[type="search"]`, { visible: true });
      const fit = await page.$eval(selector, async (node) => {
        await document.fonts.ready;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const root = document.documentElement;
        const parts = [node, node.querySelector('label'), node.querySelector('.field-row'), node.querySelector('input')];
        return {
          scroll: root.scrollWidth, client: root.clientWidth,
          font: parseFloat(getComputedStyle(parts[1]).fontSize),
          parts: parts.map((part) => {
            const { left, right, width: size } = part.getBoundingClientRect();
            return { left, right, width: size };
          }),
        };
      });
      const name = `${profile.id} ${view} search at ${width}px`;
      check(fit.font === 16 * profile.textScale, `${name}: label keeps the profile's text size (${fit.font}px)`);
      check(fit.scroll <= fit.client + 1, `${name}: no document overflow (${fit.scroll}/${fit.client})`);
      check(fit.parts.every((part) => part.width > 0 && part.left >= -1 && part.right <= fit.client + 1),
        `${name}: form, label, field row and input stay on screen ${JSON.stringify(fit.parts)}`);
    }
  }
}

async function spotlightInteractions(page, catalog, check, click) {
  const mine = shelfLists(catalog.lists, 'spotlights');
  // Since 2026-09-30, phone widths reach sort and guide kind only inside the Filters and sort sheet,
  // so the in-page radios this step clicked were never visible at M05's 360px and it timed out.
  await click(page, '#android-spotlight-options');
  await page.waitForSelector('#android-spotlight-sheet[open]', { timeout: 5000 });
  // Sort and Show are dropdowns now, so the sheet holds one select each rather than radios.
  await page.select('select[name="spotlights-sort"]', 'popularity');
  await page.select('select[name="spotlights-kind"]', 'complete-guide');
  await click(page, '#android-spotlight-sheet .android-sheet-header button');
  await page.waitForFunction(() => document.querySelector('#android-spotlight-sheet')?.open === false, { timeout: 5000 });
  await page.type('#spotlights-q', 'Spider');
  // Lists named for the search come before lists that only carry it as a tag, popularity within each.
  const expected = titleMatchesFirst(sortSpotlightStories(groupCatalog(searchCatalog(filterBySpotlightKind(mine, 'complete-guide'), 'Spider')), 'popularity'), 'Spider').map((story) => story.key);
  assert.ok(expected.length > 0);
  const actual = await page.evaluate(() => ({
    query: document.querySelector('#spotlights-q').value,
    kind: document.querySelector('select[name="spotlights-kind"]').value,
    sort: document.querySelector('select[name="spotlights-sort"]').value,
    keys: [...document.querySelectorAll('#spotlights-results .catalog-card')].map((node) => node.dataset.story),
  }));
  console.log(`CATALOG M05 interaction before wait: ${JSON.stringify({ expected, actual })}`);
  await page.waitForFunction((keys) => JSON.stringify([...document.querySelectorAll('#spotlights-results .catalog-card')]
    .map((node) => node.dataset.story)) === JSON.stringify(keys), {}, expected);
  check(true, 'M05: real kind, popularity and search preserve expected ordered keys');
  console.log(`CATALOG M05 interaction: ${JSON.stringify(expected)}`);
}

async function readingOptionInteractions(page, primary, catalog, check, click, route) {
  const button = `${primary} [data-act="preview"]`;
  const selected = catalog.lists.find((list) => list.id === 'hickman-full');
  // Since 2026-10-03 each reading has its own card and Preview offers no reading choice, so the
  // alternative reading is added from its own card instead of being chosen inside Preview.
  const selectedCard = `#view-genres .catalog-card[data-story="${catalogEntryKey(selected)}"]`;
  const requests = [], failures = [];
  const onRequest = (request) => {
    if (new URL(request.url()).pathname.startsWith('/data/')) requests.push(request.url());
  };
  const onFailure = (request) => failures.push({ url: request.url(), error: request.failure()?.errorText });
  page.on('request', onRequest);
  page.on('requestfailed', onFailure);
  try {
    await page.focus(button);
    await click(page, button);
    await page.waitForSelector('#preview[open]');
    const first = catalog.lists.find((list) => list.id === 'hickman-minimal');
    check(await page.$eval('#preview-desc', (node, text) => node.textContent === text, first.description),
      'M13: full Preview description remains accessible');
    check(await page.$eval('#preview-source', (node, credit) => node.textContent.includes(credit), first.sourceOrigin),
      'M13: full Preview provenance retained');
    // #928: the Android app runs no service worker, so its Preview offers no offline copy and says nothing
    // about one. Checked here as well as in the confirmations mode because this owner runs on every pull request.
    const offline = await page.$eval('#preview', (node) => ({
      elements: [...document.querySelectorAll('#preview-offline, #preview-offline-status')].map((found) => found.id),
      actions: node.querySelectorAll('[data-act="offline"]').length,
      words: /offline|service worker/i.test(node.innerText),
    }));
    check(!offline.elements.length && !offline.actions && !offline.words,
      `M13: the Android app's Preview offers no offline copy and says nothing about one ${JSON.stringify(offline)}`);
    await click(page, '#preview-close');
    await page.waitForSelector('#preview:not([open])');
    const add = `${selectedCard} [data-act="import"][data-key="${selected.id}"]:not([disabled])`;
    await page.waitForSelector(add);
    check(await page.$eval(button, (node) => document.activeElement === node), 'M13: Preview close restores card action focus');
    console.log(`CATALOG M13 before Add: ${JSON.stringify(await page.$eval(add, (node, key) => ({
      key: node.dataset.key, act: node.dataset.act, disabled: node.disabled, route: location.hash,
      stateAbsent: localStorage.getItem(key) === null,
      dialogs: [...document.querySelectorAll('dialog[open]')].map((dialog) => dialog.id),
    }), KEY))}; file=${selected.file}`);
    const response = page.waitForResponse((result) => (
      new URL(result.url()).pathname === `/data/${selected.file}`
    ), { timeout: 5000 });
    const [result] = await Promise.all([response, click(page, add)]);
    const order = await result.json();
    check(result.ok() && Array.isArray(order.items) && order.items.length > 0,
      'M13: exact selected local catalog file loaded for Add');
    console.log(`CATALOG M13 Add response: ${JSON.stringify({
      path: new URL(result.url()).pathname, status: result.status(), name: order.name, items: order.items.length,
    })}`);
    await page.waitForFunction((id, key) => {
      const raw = localStorage.getItem(key);
      if (raw === null) return false;
      return Object.values(JSON.parse(raw).lists).some((list) => list.catalogId === id);
    }, { timeout: 5000 }, selected.id, KEY);
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
    const imported = Object.values(saved.lists).find((list) => list.catalogId === selected.id);
    check(imported.name === order.name && JSON.stringify(imported.itemIds)
      === JSON.stringify([...new Set(order.items.map((item) => item.issueId))])
      && Object.keys(saved.read).length === 0, 'M13: Add preserves exact selected issue order without marking read');
    await route(page, 'genres');
    await page.waitForSelector('#genres-type option[value="science-fiction"]');
    await page.select('#genres-type', 'science-fiction');
    await page.waitForSelector(`${selectedCard} [data-act="open"][data-key="${selected.id}"]`);
    check(true, 'M13: selected reading option adds exact list and becomes Open');
  } catch (error) {
    console.error('CATALOG M13 diagnostic', JSON.stringify({
      expected: { key: selected.id, file: selected.file }, requests, failures,
      actual: await page.evaluate(({ key, card }) => ({
        route: location.hash,
        state: localStorage.getItem(key) === null ? null
          : Object.values(JSON.parse(localStorage.getItem(key)).lists).map((list) => ({ name: list.name, catalogId: list.catalogId })),
        dialogs: [...document.querySelectorAll('dialog[open]')].map((node) => ({ id: node.id, text: node.textContent.slice(0, 800) })),
        reports: [...document.querySelectorAll('.report, #android-report')].map((node) => node.textContent).filter(Boolean),
        actions: [...document.querySelectorAll(`${card} button`)]
          .map((node) => ({ key: node.dataset.key, act: node.dataset.act, disabled: node.disabled, text: node.textContent })),
      }), { key: KEY, card: selectedCard }),
    }));
    throw error;
  } finally {
    page.off('request', onRequest);
    page.off('requestfailed', onFailure);
  }
}

export async function catalogCardReadability({
  page, viewport: profile, catalog: rawCatalog, check: reportCheck, route, click, placeholderAx = false,
}) {
  const catalog = parseCatalog(rawCatalog);
  const check = (passed, message) => {
    if (!passed) console.log(`FAIL ${message}`);
    reportCheck(passed, message);
  };
  if (placeholderAx) {
    await catalogPlaceholderAccessibility({ page, profile, catalog, rawCatalog, check, route, click });
    return;
  }
  const prefix = profile.id;
  const compact = !profile.desktop && profile.width <= 700;
  const scale = profile.textScale ?? 1;
  const stories = groupCatalog(catalog.lists);
  // Cards are keyed per reading since 2026-10-03, so a grouped reading's story key matches nothing.
  const selectorFor = (id) => {
    const list = catalog.lists.find((entry) => entry.id === id);
    assert.ok(list, `Real catalog fixture missing: ${id}`);
    return `#view-${profile.route} .catalog-card[data-story="${catalogEntryKey(list)}"]`;
  };
  await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, profile.theme);
  await route(page, profile.route);
  if (profile.route === 'genres') {
    await page.waitForSelector('#genres-type option[value="science-fiction"]');
    await page.select('#genres-type', 'science-fiction');
  }
  await page.waitForSelector(`#view-${profile.route} .catalog-card`);
  if (process.argv.includes('--catalog-interactions-only')) {
    assert.ok(['M05', 'M13'].includes(profile.id), 'Interaction-only continuation must name its aimed-at case');
    if (profile.id === 'M05') await spotlightInteractions(page, catalog, check, click);
    else await readingOptionInteractions(page, selectorFor(profile.list), catalog, check, click, route);
    return;
  }
  const primary = profile.list ? selectorFor(profile.list)
    : '#catalog-results .catalog-card[aria-current="step"]';
  await page.waitForSelector(primary);
  await page.evaluate(() => document.fonts.ready);
  const mutation = process.argv.find((arg) => arg.startsWith('--catalog-mutation='))?.split('=')[1];
  if (mutation) {
    assert.ok(['side-column', 'double-gutter'].includes(mutation), 'Unknown catalog mutation');
    assert.equal(profile.id, mutation === 'side-column' ? 'M02' : 'M01', 'Mutation must run only its aimed-at case');
    await page.evaluate((kind) => {
      const sheet = [...document.styleSheets].find((entry) => entry.href?.endsWith('/android/mobile.css'));
      if (kind === 'side-column') {
        sheet.insertRule('.catalog-card-main { flex-wrap: nowrap !important; }', sheet.cssRules.length);
        sheet.insertRule('.catalog-card-text { display: block !important; }', sheet.cssRules.length);
      } else {
        sheet.insertRule('.timeline-era .timeline-year-row { padding-left: var(--space-9) !important; }', sheet.cssRules.length);
      }
    }, mutation);
  }
  if (profile.image) {
    await page.$eval(primary, async (card) => {
      document.body.classList.remove('nocovers');
      const image = card.querySelector('.ocard-art img');
      image.src = new URL('/__catalog-cover.svg', location.href).href;
      image.style.removeProperty('display');
      card.querySelector('.cover-fallback').classList.remove('show');
      await image.decode();
    });
    check(await page.$eval(primary, (card) => {
      const image = card.querySelector('img');
      return image.complete && image.naturalWidth > 0 && image.getClientRects().length > 0
        && card.querySelector('.cover-fallback').getClientRects().length === 0;
    }), `${prefix}: decoded original test image geometry, fallback hidden`);
  }

  const selectors = [primary];
  if (profile.route === 'age-silver' && compact && await page.$(selectorFor('xmen-silver-age'))) {
    selectors.push(selectorFor('xmen-silver-age'));
  }
  if (profile.route === 'genres' && profile.list !== 'hickman-minimal') selectors.push(selectorFor('hickman-minimal'));
  if (profile.id === 'M11') selectors.push(
    '#modern-timeline-feature .catalog-card',
    selectorFor('revolutionary-war'), selectorFor('marvel-knights-to-planet-x-62'),
    selectorFor('realm-of-kings'), selectorFor('fall-of-the-hulks'),
  );
  if (profile.id === 'M12') selectors.push(selectorFor('ultimate-spider-man-reading-order'));
  const evidence = [];
  // Opens the closed "Earlier stories (optional)" summary so the setup card can be measured.
  await page.evaluate(() => {
    const disclosure = document.querySelector('#modern-timeline-feature .setup-guide-disclosure');
    if (disclosure) disclosure.open = true;
  });
  for (const selector of selectors) {
    await page.waitForSelector(selector);
    const item = await geometry(page, selector);
    const list = catalog.lists.find((entry) => entry.id === item.actions[0]?.key);
    assert.ok(list, `${prefix}: action identifies a real list`);
    const story = stories.find((entry) => entry.key === item.story);
    const title = story?.name ?? list.name;
    const desc = item.parts.find((part) => part.className === 'catalog-card-desc');
    const meta = item.parts.find((part) => part.className === 'catalog-card-meta');
    const source = item.parts.find((part) => part.className === 'result-source');
    const name = `${prefix} ${list.id}`;
    // The title is the card's Preview (UX-11, #830), named by the title it shows and then by what it
    // does. Add is its first other action and a visible Preview (E4.9) its second.
    const previewName = shownName([title], 'Preview');
    check(item.card.width > 0 && item.art.width > 0 && item.actions.length === 2
      && item.actions[1].act === 'preview' && item.actions[1].key === item.story
      && item.preview?.key === item.story && item.preview.name === previewName, `${name}: real complete card exists`);
    check(item.android === !profile.desktop && item.body === (profile.desktop ? 14 : 16 * scale)
      && item.theme === profile.theme, `${name}: actual entry, theme and text-token scale`);
    check(item.title === title && desc.text === firstSentence(list.description)
      && meta.text === `${list.count} comic${list.count === 1 ? '' : 's'}`,
    `${name}: exact title, description and count retained, with no gap notes`);
    if (list.id === 'fall-of-the-hulks') {
      check(desc.text.includes('MODOK one-shot is not included'), `${name}: omitted comic is disclosed before Add`);
    }
    check(item.source === (creditsOnlyOwnSite(list) ? null : sourceLink(list)) && !source?.text.includes('Snapshot taken'),
      `${name}: source destination retained, with the snapshot date left to Preview`);
    check(!item.overflow, `${name}: no document overflow`);
    for (const part of item.parts.filter((entry) => !entry.hidden && entry.bounds.width)) {
      check(part.words > 0 && part.clipped.length === 0, `${name}: ${part.className} text remains inside its own box ${JSON.stringify(part.clipped)}`);
      if (part.className !== 'result-source') check(part.broken.length === 0,
        `${name}: ${part.className} ordinary words stay whole ${JSON.stringify(part.broken)}`);
      if (compact && part.className !== 'catalog-card-title') {
        check(Math.abs(part.bounds.left - item.content.left) <= 1
          && Math.abs(part.bounds.right - item.content.right) <= 1,
        `${name}: AC01 ${part.className} spans usable inner width (${part.bounds.width}/${item.content.width})`);
      }
    }
    check(item.actions.every((button) => button.width >= 48 && button.height >= (profile.desktop ? 44 : 48))
      && item.preview.width >= (profile.desktop ? 24 : 48) && item.preview.height >= (profile.desktop ? 24 : 48),
    `${name}: action hit areas retained`);
    if (compact) {
      const timeline = item.nodes.length > 0;
      check(item.card.width >= profile.width - 32 - (timeline ? 32 : 0) - 1,
        `${name}: AC02 only one timeline inset (${item.card.width})`);
      check(desc.bounds.top >= Math.max(item.art.bottom, item.titleBox.bottom) - 1,
        `${name}: prose starts below artwork/title`);
      check(Math.abs(item.art.top - item.titleBox.top) <= 1
        || (item.titleBox.top >= item.art.bottom - 1 && Math.abs(item.titleBox.width - item.content.width) <= 1),
      `${name}: title shares header or reflows at full width`);
      if (item.marker) check(item.marker.bottom <= Math.min(item.art.top, item.titleBox.top) + 1,
        `${name}: position marker precedes artwork/title`);
      check(Math.abs(item.art.height / item.art.width - 1.5) < .01, `${name}: original 2:3 artwork geometry`);
      if (!profile.image) check(item.label.scroll <= item.label.width + 1, `${name}: decorative label has no horizontal clipping`);
      if (timeline) {
        check(item.nodes.length > 0 && item.nodes.every((node) => Math.abs(node.dot - node.rail) <= 2
          && node.dotRight <= node.textLeft && (node.stemRight === null || node.stemRight < node.textLeft)),
        `${name}: normal/empty/gap year markers align with rail and clear text`);
        const years = item.nodes.map((node) => Number(node.year.match(/\d{4}/)?.[0]));
        check(years.every((year, index) => Number.isInteger(year) && (!index || year > years[index - 1])),
          `${name}: chronological year headings retained`);
      }
    }
    const ax = await accessibleCard(page, selector);
    // The heading takes its name from the Preview button it holds.
    const ordered = [
      ...(item.marker ? [ax.findIndex((node) => node.name.toLowerCase() === 'you are here')] : []),
      ax.findIndex((node) => node.role === 'heading' && node.name === previewName),
      ax.findIndex((node) => node.role === 'button' && node.name === previewName),
      ax.findIndex((node) => node.role === 'StaticText' && node.name === desc.text),
      ax.findIndex((node) => node.role === 'StaticText' && node.name === meta.text),
      ...(creditsOnlyOwnSite(list) ? [] : [ax.findIndex((node) => item.source
        ? node.role === 'link' && node.name.startsWith(`Source of ${list.name}:`)
        : node.role === 'StaticText' && node.name === sourceLabel(list))]),
      ...item.actions.map((action) => ax.findIndex((node) => node.role === 'button' && node.name.startsWith(labelWords(action.text)))),
    ];
    check(ordered.every((index, at) => index >= 0 && (!at || index > ordered[at - 1]))
      && !ax.some((node) => node.role === 'image'), `${name}: meaningful accessibility order and empty-image-alt semantics`);
    if (process.env.MRT_CATALOG_BASELINE && Number(profile.id.slice(1)) <= 13) {
      const previous = JSON.parse(await readFile(join(process.env.MRT_CATALOG_BASELINE, `${prefix}.json`), 'utf8'))
        .find((entry) => entry.story === item.story);
      assert.ok(previous, `${name}: retained baseline is required, not silently skipped`);
      const leading = (nodes) => {
        const beforeHeading = nodes.slice(0, nodes.findIndex((node) => node.role === 'heading'))
          .filter((node) => node.role !== 'InlineTextBox');
        const marker = beforeHeading.findIndex((node) => node.name.toLowerCase() === 'you are here');
        return marker < 0 ? [] : beforeHeading.slice(marker);
      };
      check(JSON.stringify(leading(ax)) === JSON.stringify(leading(previous.ax)),
        `${name}: meaningful current-marker prefix is unchanged`);
    }
    evidence.push({ ...item, ax });
  }
  if (profile.id === 'M02') {
    check(await page.$eval(`${primary} .catalog-card-desc`, (node) => {
      const wasHidden = node.hidden;
      try { node.hidden = true; return node.getClientRects().length === 0; }
      finally { node.hidden = wasHidden; }
    }), `${prefix}: hidden description retains zero layout rectangles`);
  }
  if (profile.id === 'M11') {
    const expected = timelineYearShape(catalog);
    check(isDeepStrictEqual(measuredYearShape(evidence[0].nodes), expected),
      `${prefix}: actual populated, empty and inter-era gap years match the current catalog`);
    evidence.push({ actualYearShape: expected });
  }
  await captureCard(page, primary, profile);
  if (['M14', 'M15'].includes(profile.id)) {
    const before = await withoutCatalogComposition(page, primary), after = evidence[0];
    check(['card', 'art', 'titleBox', 'content'].every((key) => ['width', 'height']
      .filter((axis) => axis in before[key]).every((axis) => Math.abs(before[key][axis] - after[key][axis]) <= 1)),
    `${prefix}: wide geometry matches paired measurement with only new catalog CSS removed`);
    evidence.push({ pairedWithoutCatalogComposition: before });
  }
  if (profile.desktop) {
    check(!evidence[0].android && evidence[0].art.width === 92
      && evidence[0].composition.display === 'flex' && evidence[0].composition.wrap === 'nowrap'
      && evidence[0].composition.text === 'block'
      && Math.abs(evidence[0].parts.find((part) => part.className === 'catalog-card-desc').bounds.left - evidence[0].art.right - 12) <= 1,
    `${prefix}: actual desktop keeps original artwork and side-column geometry`);
  }
  if (process.env.MRT_CATALOG_EVIDENCE) {
    await mkdir(process.env.MRT_CATALOG_EVIDENCE, { recursive: true });
    await writeFile(join(process.env.MRT_CATALOG_EVIDENCE, `${prefix}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
  }
  console.log(`CATALOG ${prefix}: ${JSON.stringify(evidence.filter((item) => item.story).map((item) => ({
    story: item.story, card: item.card.width, height: item.card.height,
    prose: item.parts.find((part) => part.className === 'catalog-card-desc').bounds.width,
    art: item.art.width, label: item.label, body: item.body,
  })))}`);

  if (profile.id === 'M03' && !mutation) {
    for (const width of [700, 701]) {
      await page.setViewport({ width, height: 900, isMobile: true, hasTouch: true });
      const item = await geometry(page, primary);
      check(!item.overflow, `${prefix}: ${width}px breakpoint has no overflow`);
      check(width === 700
        ? Math.abs(item.parts.find((part) => part.className === 'catalog-card-desc').bounds.width - item.content.width) <= 1
        : item.art.width === 92, `${prefix}: ${width}px expected compact boundary`);
    }
  }
  if (profile.id === 'M05' && !mutation) {
    await spotlightInteractions(page, catalog, check, click);
  }
  if (profile.id === 'M11' && !mutation) {
    await searchFieldReflow(page, profile, check, route);
    await syntheticEmptyYear(page, rawCatalog, primary, check, route);
  }
  if (profile.id === 'M13' && !mutation) {
    await readingOptionInteractions(page, primary, catalog, check, click, route);
  }
  if (profile.id === 'M12' && !mutation) {
    await syntheticMultiSource(page, rawCatalog, primary, check, route, click);
  }
}
