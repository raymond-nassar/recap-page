import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { prepareAndroid } from './prepare-android.mjs';
import { sourceIdentity, assertSourceUnchanged } from './lib/release-identity.mjs';
import { KEY } from '../src/js/storage.js';
import { framedText, installCloudFixture, prepareCloudView, dismissListingNotice, openListingScreen } from './listing-fixtures.mjs';
import {
  ORIGIN, FIXTURE_API, VIEWPORT, SCREENS, sha256, shellPath, previewResponse, completedHealthProbe,
  screenState, playIcon, featureGraphic, inspectAsset, previewManifest,
} from './play-assets.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TOOLING = ['scripts/build-icons.mjs', 'scripts/play-assets.mjs', 'scripts/capture-play-assets.mjs',
  'scripts/prepare-android.mjs', 'scripts/lib/release-identity.mjs', 'scripts/listing-fixtures.mjs', 'package.json', 'server.mjs'];

function assertCleanAudit(failures) {
  if (failures.length) throw new Error(`Play preview failed: ${failures.join('; ')}`);
}

async function installPreview(page, shell, headers, failures, fixtureResponses, usedPaths, screen) {
  await page.setViewport(VIEWPORT);
  await page.setCacheEnabled(false);
  await page.setBypassServiceWorker(true);
  await page.setOfflineMode(true);
  await page.setRequestInterception(true);
  page.on('request', async (request) => {
    try {
      const { fixture, ...response } = previewResponse(request.url(), request.method(), shell);
      if (fixture) fixtureResponses[fixture] = (fixtureResponses[fixture] ?? 0) + 1;
      else usedPaths.add(new URL(request.url()).pathname.slice(1) || 'index.html');
      await request.respond({ ...response, headers: { ...headers, ...response.headers, 'cache-control': 'no-store' } });
    } catch (error) {
      failures.push(error.message);
      if (!request.isInterceptResolutionHandled()) {
        await request.abort('blockedbyclient').catch((abortError) => failures.push(abortError.message));
      }
    }
  });
  page.on('pageerror', (error) => failures.push(`page error: ${error.message}`));
  page.on('requestfailed', (request) => {
    const response = request.response();
    const error = request.failure()?.errorText;
    // Edge reports ERR_ABORTED after a fulfilled bodyless 204, with offline mode both on and off.
    // Only the named health response with its verified identity is a completed probe, not a failure.
    if (completedHealthProbe(request.url(), error, response?.status(), response?.headers())) return;
    failures.push(`request failed: ${request.url()} (${error})`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') failures.push(`browser error: ${message.text()}`);
  });
  await installCloudFixture(page);
  await page.evaluateOnNewDocument((key, state, apiBase, theme) => {
    localStorage.clear();
    localStorage.setItem(key, JSON.stringify(state));
    localStorage.setItem('mrt.settings', JSON.stringify({
      covers: false, theme, filter: 'all', apiBase,
    }));
    window.__playPreviewViolations = [];
    window.open = () => {
      window.__playPreviewViolations.push('reader or popup requested');
      throw new Error('Readers and popups are disabled during Play previews');
    };
    window.addEventListener('securitypolicyviolation', () => window.__playPreviewViolations.push('blocked CSP request'));
  }, KEY, screenState(screen), FIXTURE_API, screen.theme ?? 'light');
}

async function captureScreen(page, screen, output) {
  await openListingScreen(page, ORIGIN, screen, { waitUntil: 'networkidle0', timeout: 15000 });
  await page.waitForSelector(`#${screen.view}:not([hidden])`, { timeout: 10000 });
  await page.waitForFunction((texts) => texts.every((text) => document.body.innerText.includes(text)), { timeout: 10000 }, screen.text);
  await prepareCloudView(page, screen.view);
  await dismissListingNotice(page, screen.dismissNotice);
  await page.evaluate(async (scroll) => {
    const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await document.fonts.ready;
    if (scroll) {
      const anchor = document.querySelector(scroll);
      anchor.scrollIntoView({ block: 'start' });
      // A reader brings the hidden navigation back by scrolling up a little, so go just past the
      // card and return to it, a frame apart so the app sees each move as a scroll of its own.
      // Scroll offsets are whole pixels, so a heading at 1,946.6px landed at 1,947 and sat 0.4px
      // above the frame, failing the heading audit; rounding down keeps all of it in view.
      const target = Math.floor(anchor.getBoundingClientRect().top + scrollY);
      await frames();
      scrollTo(0, target + 24);
      await frames();
      scrollTo(0, target);
      await frames();
    } else scrollTo(0, 0);
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
    document.activeElement?.blur();
  }, screen.scroll);
  const framed = await page.evaluate(framedText);
  const missing = screen.text.filter((part) => !framed.includes(part));
  const audit = await page.evaluate((view, key, expectedState, headingSelector) => {
    const visible = document.querySelector('.view:not([hidden])');
    const heading = visible?.querySelector(headingSelector ?? 'h1');
    const bar = document.querySelector('.rail-header')?.getBoundingClientRect();
    const text = document.body.innerText;
    const settings = JSON.parse(localStorage.getItem('mrt.settings'));
    const state = JSON.parse(localStorage.getItem(key));
    const sameData = ['issues', 'read', 'overrides', 'notes', 'lists', 'listOrder', 'active', 'schemaVersion']
      .every((field) => JSON.stringify(state[field]) === JSON.stringify(expectedState[field]));
    return {
      view: visible?.id === view,
      heading: Boolean(heading && heading.getBoundingClientRect().top >= 0 && heading.getBoundingClientRect().bottom <= innerHeight),
      // The capture emulates a phone, and there Edge widens innerWidth to fit an overflowing page:
      // at the capture viewport a 1,360px page reported an innerWidth of 1,360, so comparing with it
      // passed. The root's client width stays the 360px screen width.
      noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      // The phone's bottom navigation hides while the page scrolls down and slides back on the way
      // up. Scrolled to the reading card, the capture caught it in its hidden state with its slide
      // still running, and 600 ms later it was wholly off screen, so the image depended on timing.
      navigation: Boolean(bar && !document.querySelector('.rail-header.mobile-nav-hidden')
        && bar.top >= 0 && bar.bottom <= document.documentElement.clientHeight + 0.5),
      // Route entry uses fill-mode both, so its finished animation remains in this list.
      settled: document.getAnimations().every((animation) => animation.playState === 'finished'),
      android: Boolean(document.querySelector('script[src="./android/app.js"]')
        && document.querySelector('link[href="./android/mobile.css"]')),
      coversOff: settings.covers === false,
      sameData,
      safeImages: [...document.images].every((image) => !image.getAttribute('src') || (
        new URL(image.src).origin === location.origin && ['/icons/icon.svg', '/icons/wordmark.svg', '/icons/wordmark-dark.svg', '/brands/ms-symbollockup_mssymbol_19.svg', '/brands/g-logo.png'].includes(new URL(image.src).pathname)
      )),
      privateTextAbsent: !/[A-Za-z]:[\\/]+Users[\\/]+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/i.test(text),
      noBlockedRequests: window.__playPreviewViolations.length === 0,
      truthfulCloudCopy: !/Your progress and your notes are never sent anywhere|and is never sent anywhere/.test(text),
    };
  }, screen.view, KEY, screenState(screen), screen.heading);
  audit.text = missing.length === 0;
  if (screen.control) audit.control = await page.evaluate(playControlInFrame, screen.control);
  if (Object.values(audit).some((value) => value !== true)) {
    throw new Error(`${screen.file} pre-capture audit failed: ${JSON.stringify(audit)}; not in the frame: ${JSON.stringify(missing)}`);
  }
  const bytes = Buffer.from(await page.screenshot({ type: 'png', fullPage: false, omitBackground: false }));
  const record = inspectAsset(screen.file, bytes);
  await writeFile(join(output, screen.file), bytes);
  return record;
}

export function playControlInFrame(selector) {
  const control = document.querySelector(selector);
  const box = control?.getBoundingClientRect();
  const navigation = document.querySelector('.rail-header')?.getBoundingClientRect();
  return Boolean(box && navigation && box.width > 0 && box.height > 0
    && box.left >= 0 && box.right <= document.documentElement.clientWidth
    && box.top >= 0 && box.bottom <= navigation.top);
}

export async function capturePlayAssets() {
  const driver = resolve(process.env.MRT_PUPPETEER || join(homedir(), '.mrt-scratch', 'node_modules', 'puppeteer-core', 'lib', 'puppeteer', 'puppeteer-core.js'));
  const edge = process.env.MRT_EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const driverRelative = relative(ROOT, driver);
  if (!isAbsolute(driverRelative) && driverRelative !== '..' && !driverRelative.startsWith(`..${sep}`)) {
    throw new Error('Use an external puppeteer-core entry file, not a repository dependency');
  }
  for (const [name, file] of [['external puppeteer-core (MRT_PUPPETEER)', driver], ['installed Edge (MRT_EDGE)', edge]]) {
    try {
      await access(file, constants.R_OK);
    } catch (error) {
      throw new Error(`Missing ${name}; no Play preview was generated`, { cause: error });
    }
  }
  const puppeteer = (await import(pathToFileURL(driver).href)).default;
  const work = await mkdtemp(join(tmpdir(), 'recap-play-preview-'));
  let output;
  let browser;
  let completed = false;
  try {
    const prepared = await prepareAndroid(join(work, 'android'));
    const source = sourceIdentity();
    const shell = new Map();
    const inputs = new Map();
    for (const entry of prepared.manifest.files.filter(({ path }) => shellPath(path))) {
      const bytes = await readFile(join(prepared.directory, entry.path));
      if (sha256(bytes) !== entry.sha256) throw new Error('Generated Android shell changed before capture');
      shell.set(entry.path, bytes);
      inputs.set(entry.source, entry.sourceSha256);
    }
    for (const file of TOOLING) inputs.set(file, sha256(await readFile(join(ROOT, file))));
    const androidManifestSha256 = sha256(await readFile(join(prepared.directory, 'android-assets.json')));
    browser = await puppeteer.launch({
      executablePath: edge, headless: true, userDataDir: join(work, 'profile'),
      args: ['--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-background-networking'],
    });
    await mkdir(join(ROOT, 'dist'), { recursive: true });
    output = await mkdtemp(join(ROOT, 'dist', 'play-assets-preview-'));
    const files = [];
    for (const [file, bytes] of [['icon-preview.png', playIcon()], ['feature-preview.png', featureGraphic()]]) {
      files.push(inspectAsset(file, bytes));
      await writeFile(join(output, file), bytes);
    }
    const fixtureResponses = {};
    const usedPaths = new Set();
    for (const screen of SCREENS) {
      const context = await browser.createBrowserContext();
      try {
        const page = await context.newPage();
        const failures = [];
        await installPreview(page, shell, prepared.config.securityHeaders, failures, fixtureResponses, usedPaths, screen);
        try {
          files.push(await captureScreen(page, screen, output));
        } catch (error) {
          assertCleanAudit(failures);
          throw new Error(`${screen.file}: ${error.message}; framed text: ${(await page.evaluate(framedText)).slice(0, 2400)}`, { cause: error });
        }
        assertCleanAudit(failures);
      } finally {
        await context.close();
      }
    }
    if (!usedPaths.has('android/app.js') || !usedPaths.has('android/mobile.css')) {
      throw new Error('The generated Android entry and stylesheet were not used');
    }
    assertSourceUnchanged(source);
    for (const [path, expected] of inputs) {
      if (sha256(await readFile(join(ROOT, path))) !== expected) throw new Error(`Capture source changed: ${path}`);
    }
    const manifest = previewManifest({
      source: {
        ...source,
        files: [...inputs].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([path, hash]) => ({ path, sha256: hash })),
      },
      androidManifestSha256, rendererVersion: await browser.version(), files, fixtureResponses,
    });
    for (const file of files) {
      const inspected = inspectAsset(file.file, await readFile(join(output, file.file)));
      if (JSON.stringify(inspected) !== JSON.stringify(file)) throw new Error('Written asset differs from audited bytes');
    }
    await writeFile(join(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    completed = true;
    return { output, manifest };
  } finally {
    try {
      if (browser) await browser.close();
    } finally {
      if (!completed && output) await rm(output, { recursive: true, force: true });
      await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length > 2) throw new Error('play:assets takes no arguments; use MRT_EDGE and MRT_PUPPETEER for existing tools');
  const { output } = await capturePlayAssets();
  console.log(`Unapproved Play previews written to ${output}. Desktop Edge, not native Android or release acceptance.`);
}
