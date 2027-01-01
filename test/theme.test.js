import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { THEMES, DEFAULT_THEME, themeAttribute, normaliseTheme, themeColorScheme, themeColors, applyThemeMeta } from '../src/js/lib/theme.js';
import { HOME_CATEGORIES, PUBLISHING_CATEGORIES, isPublishingCategoryLeaf } from '../src/js/lib/catalog.js';
import {
  PAIRS, STANDALONE_PAIRS, KNOWN, SURFACES, BODY, parseHex, parseColour, luminance, ratio,
  tokensIn, checkAll, unresolved, passingReport, resolveSurface, discoverPaintInventory,
  inventoryFindings, standaloneFindings, equalityFindings, paintOccurrences, paletteTokenFindings,
  sourceFindings, CATEGORY_CARDS, ERA_TILES,
} from '../scripts/check-palette.mjs';
import { rootTokens, resolveTokens } from '../scripts/check-spacing.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, ...rel.split('/')), 'utf8');
const css = read('src/styles.css');

const DARK = ':root, :root[data-theme="dark"]';
const LIGHT_ATTR = ':root[data-theme="light"]';
const LIGHT_MEDIA = ':root:not([data-theme="dark"])';

test('launcher standalone palette follows every explicit and system theme without weakening paint ownership', () => {
  const source = read('src/open.css');
  const tokens = ['--bg', '--text', '--muted', '--blue'];
  const rows = [];
  for (const selector of [DARK, LIGHT_ATTR, LIGHT_MEDIA]) {
    const local = tokensIn(source, selector);
    const shared = tokensIn(css, selector);
    for (const token of tokens) {
      const expected = shared.get(token);
      const actual = local.get(token) ?? null;
      const ok = expected === actual;
      console.log(`UX11-UNIT ${JSON.stringify({ owner: 'theme', selector, token, expected, actual, ok })}`);
      rows.push(ok);
    }
  }
  assert.ok(rows.every(Boolean), 'Every standalone token must match its explicit or system palette');
  assert.equal(STANDALONE_PAIRS.length, 12);
  assert.deepEqual(standaloneFindings(source), []);
});

test('native fields and path selects share the scoped Field typography and target contract', () => {
  assert.match(css, /select, input\[type="search"\], input\[type="text"\], input\[type="url"\] \{[^}]*min-height: var\(--target\);[^}]*font: inherit;[^}]*font-size: var\(--t-body\)/);
  assert.equal(rootTokens(css).get('--target'), '44px');
});

test('shared styled selects supply their own token surface and readable text in every theme', () => {
  const rule = css.match(/#view-data select, \.setting select,[^{]+\{([^}]+)\}/)[1];
  assert.match(rule, /background-color: var\(--card-2\)/);
  assert.match(rule, /color: var\(--text\)/);
  for (const selector of [DARK, LIGHT_ATTR, LIGHT_MEDIA]) {
    const tokens = tokensIn(css, selector);
    assert.ok(ratio(parseHex(tokens.get('--text')), parseHex(tokens.get('--card-2'))) >= BODY);
  }
});

test('a static card\'s padding reset leaves a select its shared field padding', () => {
  // The !important reset beat the shared select padding, and the Theme label sat on its border.
  assert.match(css, /\.card-static > \*:not\(select\) \{ padding: 0 !important; \}/);
  assert.doesNotMatch(css, /\.card-static > \* \{/);
  assert.match(read('src/index.html'), /<div class="card card-static setting">[\s\S]{0,200}<select id="opt-theme"/);
});

test('the native ask dialog authors viewport bounds and vertical scroll without replacing its controls', () => {
  // #830: the bounds and the scroll are the dialog shell's, which every question shares with Preview.
  assert.match(css, /\.ask, \.preview \{[^}]*max-height: calc\(100dvh - 2rem\); overflow-y: auto/);
  assert.match(read('src/index.html'), /<textarea id="ask-area" rows="5"/);
});

test('checked read foreground clears both themes without changing the shared palette or other debts', () => {
  assert.match(css, /\.row\.is-read \.cb \{[^}]*color: var\(--bg\)/);
  assert.ok(PAIRS.some(([fg, bg, floor, where]) => fg === '--bg' && bg === '--teal'
    && floor === 3 && where === 'the tick inside a checked read checkbox'));
  assert.deepEqual(KNOWN, [], 'nothing is recorded below the floor since UX-27 outlined the progress bars');
  for (const [selector, teal, bg] of [[DARK, '#3fcfbb', '#111117'], [LIGHT_ATTR, '#12695f', '#fafaff']]) {
    const tokens = tokensIn(css, selector);
    assert.equal(tokens.get('--teal'), teal);
    assert.equal(tokens.get('--bg'), bg);
    assert.equal(tokens.get('--on-accent'), '#fff');
    assert.ok(ratio(parseHex(bg), parseHex(teal)) >= 3);
  }
});

// Comments are blanked rather than removed so every offset still lines up with the original text.
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));

// The last token block is the light palette inside the media query, so the search for stray
// literals begins after that whole @media block closes. Counting braces is what gets this right:
// taking the first `}` after the selector lands inside the media query and leaves half the token
// declarations in scope, which is how this test first reported four tokens as stray literals.
function endOfTokenBlocks(text) {
  const src = stripComments(text);
  const at = src.indexOf(LIGHT_MEDIA);
  assert.ok(at > 0, 'the media-query light block is no longer where this test looks for it');
  const open = src.lastIndexOf('@media', at);
  let depth = 0;
  for (let i = src.indexOf('{', open); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  throw new Error('the media-query light block is unclosed');
}

test('the three offered themes are system, dark and light', () => {
  assert.deepEqual(THEMES, ['system', 'dark', 'light']);
});

test('system writes no data-theme attribute at all', () => {
  // Writing data-theme="system" would match neither the dark selector nor the light one, so the
  // page would fall through to the bare `:root` defaults and strand itself on dark while the
  // control said it was following the system. Absence is what lets the media query decide.
  assert.equal(themeAttribute('system'), null);
});

test('an explicit theme writes its own name', () => {
  assert.equal(themeAttribute('dark'), 'dark');
  assert.equal(themeAttribute('light'), 'light');
});

test('an unrecognised theme is treated as system rather than written through', () => {
  // A value that reaches here from an older or hand-edited settings blob must not become a
  // data-theme nobody styles.
  assert.equal(themeAttribute('midnight'), null);
  assert.equal(themeAttribute(''), null);
  assert.equal(themeAttribute(undefined), null);
});

test('normalising is what turns an unknown stored theme into the default', () => {
  assert.equal(normaliseTheme('light'), 'light');
  assert.equal(normaliseTheme('midnight'), DEFAULT_THEME);
  assert.equal(normaliseTheme(undefined), DEFAULT_THEME);
  assert.equal(normaliseTheme(null), DEFAULT_THEME);
  assert.equal(DEFAULT_THEME, 'system');
});

test('main.js normalises the stored theme on the way in and on the way from the control', () => {
  // Both entry points have to go through the same normalisation, or a value rejected at one gets
  // in at the other. main.js cannot be imported here because it reads `document` at module scope,
  // so this reads it the way library.test.js does.
  const src = read('src/js/main.js');
  assert.match(src, /theme:\s*normaliseTheme\(raw\.theme\)/, 'loadSettings no longer normalises');
  assert.match(src, /settings\.theme\s*=\s*normaliseTheme\(next\)/, 'setTheme no longer normalises');
  assert.match(src, /theme:\s*settings\.theme/, 'saveSettings no longer persists the theme');
});

test('the settings control offers exactly the themes the code accepts', () => {
  // A fourth option in the markup would be silently normalised back to system on selection, and a
  // missing one would be unreachable.
  //
  // The element is matched by its id rather than by its whole opening tag. Written as an exact tag
  // this went red the first time the control was given a class, which says nothing about the themes
  // on offer and is the one thing this test is not about. What still has to hold is that the control
  // is a select and that its values are the accepted set, and both of those are still asserted.
  const html = read('src/index.html');
  const select = html.match(/<select\b[^>]*\bid="opt-theme"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(select, 'the theme control is no longer a select this test can read');
  const values = [...select[1].matchAll(/value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(values, THEMES);
});

// #834 (UX-28). An installed browser app paints its title bar in the page's theme colour rather than the
// manifest's, taken from the first `theme-color` tag whose media query matches. The tags are read from
// the markup here the way the browser reads them: every meta element, by its own attributes.
function themeColorTags(html) {
  const tags = (text) => [...text.matchAll(/<meta\b[^>]*>/g)]
    .map(([tag]) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])))
    .filter((attributes) => attributes.name === 'theme-color');
  const head = tags(html.slice(0, html.indexOf('</head>')));
  assert.equal(tags(html).length, head.length, 'a theme-color tag sits outside the head');
  return head.map(({ content, media }) => ({ color: content, media }));
}

test('the app and its launch page carry a theme-color tag per scheme, in that scheme\'s page background', () => {
  // Dark first: a browser that ignores `media` takes the first tag, and dark is what the page and the
  // manifest wear when nothing says otherwise. Each colour is the page background of its own scheme in
  // every block that declares it, the launch page's own stylesheet included.
  for (const [path, sheet] of [['src/index.html', css], ['src/open.html', read('src/open.css')]]) {
    const tags = themeColorTags(read(path));
    assert.deepEqual(tags.map(({ media }) => themeColorScheme(media)), ['dark', 'light'], `${path} tag schemes`);
    for (const { color, media } of tags) {
      const selectors = themeColorScheme(media) === 'dark' ? [DARK] : [LIGHT_ATTR, LIGHT_MEDIA];
      for (const selector of selectors) {
        assert.equal(color, tokensIn(css, selector).get('--bg'), `${path} ${media} is not --bg in ${selector}`);
        assert.equal(color, tokensIn(sheet, selector).get('--bg'), `${path} ${media} is not its own sheet's --bg in ${selector}`);
      }
    }
  }
});

test('each theme-color tag keeps its own colour on system, and every tag takes an explicit theme\'s', () => {
  const tags = themeColorTags(read('src/index.html'));
  const own = tags.map(({ color }) => color);
  const dark = tokensIn(css, DARK).get('--bg');
  const light = tokensIn(css, LIGHT_ATTR).get('--bg');
  assert.deepEqual(themeColors('system', tags), own);
  assert.deepEqual(themeColors('dark', tags), [dark, dark]);
  assert.deepEqual(themeColors('light', tags), [light, light]);
  // Anything unrecognised follows the system, as the attribute does, and so does a theme the head has
  // no tag for: the tags keep the colours somebody wrote rather than taking none.
  for (const theme of ['midnight', '', undefined, null]) assert.deepEqual(themeColors(theme, tags), own);
  assert.deepEqual(themeColors('light', tags.slice(0, 1)), own.slice(0, 1));
  assert.equal(themeColorScheme('(prefers-color-scheme: light)'), 'light');
  assert.equal(themeColorScheme(' ( prefers-color-scheme : dark ) '), 'dark');
  for (const media of ['screen', '(prefers-color-scheme: light) and (min-width: 1px)', '', null, undefined]) {
    assert.equal(themeColorScheme(media), null, `${media} names a scheme`);
  }
});

test('applying a theme rewrites the head\'s tags and puts each tag\'s own colour back on system', () => {
  // A stand-in head built from the real markup. The first write is an explicit theme, so the original
  // colour of the tag it overwrites can only come back from what was kept before that write.
  const node = (attributes) => ({
    attributes: { ...attributes },
    getAttribute(key) { return this.attributes[key] ?? null; },
    setAttribute(key, value) { this.attributes[key] = String(value); },
  });
  const scheme = node({ name: 'color-scheme', content: 'dark light' });
  const colors = themeColorTags(read('src/index.html')).map(({ color, media }) => node({ name: 'theme-color', content: color, media }));
  const doc = {
    querySelector: (selector) => (selector === 'meta[name="color-scheme"]' ? scheme : null),
    querySelectorAll: (selector) => (selector === 'meta[name="theme-color"]' ? colors : []),
  };
  const contents = () => [scheme.getAttribute('content'), ...colors.map((tag) => tag.getAttribute('content'))];
  const [dark, light] = [DARK, LIGHT_ATTR].map((selector) => tokensIn(css, selector).get('--bg'));
  applyThemeMeta('light', doc);
  assert.deepEqual(contents(), ['light', light, light]);
  applyThemeMeta('dark', doc);
  assert.deepEqual(contents(), ['dark', dark, dark]);
  applyThemeMeta('system', doc);
  assert.deepEqual(contents(), ['dark light', dark, light]);
  applyThemeMeta('light', doc);
  applyThemeMeta('midnight', doc);
  assert.deepEqual(contents(), ['dark light', dark, light]);
  assert.deepEqual(colors.map((tag) => tag.getAttribute('media')), ['(prefers-color-scheme: dark)', '(prefers-color-scheme: light)']);
  // A page without the tags is left alone rather than failing.
  assert.doesNotThrow(() => applyThemeMeta('light', { querySelector: () => null, querySelectorAll: () => [] }));
});

test('the app and its launch page write their theme tags through the one shared writer', () => {
  // main.js cannot be imported here (see above), so its wiring is read from the source. The launch
  // page's is exercised for real in new-ultimate-launch.test.js.
  const main = read('src/js/main.js');
  assert.match(main, /function applyThemeSetting\(\) \{[^}]*applyThemeMeta\(settings\.theme\);/, 'applyThemeSetting no longer writes the head');
  assert.doesNotMatch(main, /meta\[name="(?:color-scheme|theme-color)"\]/, 'main.js writes a theme tag of its own again');
  const open = read('src/open.js');
  assert.match(open, /applyThemeMeta\(settings\.theme\);/, 'the launch page no longer writes its head');
  assert.doesNotMatch(open, /meta\[name="(?:color-scheme|theme-color)"\]/, 'open.js writes a theme tag of its own again');
});

// The app UI review found spaced-out capitals on small labels and 700 to 900 weights the strongest
// remaining tells of a generated look. Artwork keeps its own: the cover fallbacks, the rail initial
// and the All read cheer are drawn letters, not interface text.
const ARTWORK_TYPE = new Set([
  '.ri .init', '.fallback .fs', '.fallback .fn', '.tile .tf .s', '.tile .tf .n', '.row .rf',
  '.ocard-art .of .ofs', '.rcov-f', '.cover-fallback.cover-fallback::before, .cover-fallback.cover-fallback::after',
  '.wrapup-cheer',
]);
test('interface text is never set in tracked capitals or above weight 600', () => {
  const offenders = [];
  for (const file of ['src/styles.css', 'packaging/android/web/mobile.css']) {
    for (const [, selector, body] of read(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const name = selector.replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/\s+/g, ' ');
      if (ARTWORK_TYPE.has(name)) continue;
      if (/text-transform:\s*uppercase/.test(body)) offenders.push(`${file} ${name}: uppercase`);
      for (const [, weight] of body.matchAll(/font-weight:\s*(\d+|bold(?:er)?)/g)) {
        if (!/^\d+$/.test(weight) || Number(weight) > 600) offenders.push(`${file} ${name}: weight ${weight}`);
      }
      if (/font-size:\s*var\(--t-caption\)/.test(body) && /letter-spacing:\s*\.\d/.test(body)) {
        offenders.push(`${file} ${name}: tracked caption`);
      }
    }
  }
  assert.deepEqual(offenders, []);
  assert.match(css, /\nh1, h2 \{ letter-spacing: -\.015em; \}/, 'h3 and smaller keep normal tracking');
});

test('the two light token blocks declare exactly the same tokens', () => {
  // The light palette is written out twice on purpose: once for the explicit override and once
  // inside the prefers-color-scheme query, because the module is deferred and a JS-only
  // resolution would paint dark and then flip. Duplication is the right call there and a
  // liability everywhere else, so this is the test that makes it safe to keep.
  const attr = tokensIn(css, LIGHT_ATTR);
  const media = tokensIn(css, LIGHT_MEDIA);
  assert.deepEqual([...media.keys()].sort(), [...attr.keys()].sort());
  for (const [name, value] of attr) {
    assert.equal(media.get(name), value, `${name} differs between the two light blocks`);
  }
});

test('every token the dark theme declares, the light theme declares too', () => {
  // A token missing from one palette silently falls through to the other's value, which is how a
  // dark surface colour ends up painted on a light page.
  const dark = tokensIn(css, DARK);
  const light = tokensIn(css, LIGHT_ATTR);
  const missing = [...dark.keys()].filter((k) => !light.has(k));
  assert.deepEqual(missing, [], `the light theme does not declare ${missing.join(', ')}`);
});

test('no rule outside the token blocks names a literal colour', () => {
  // The whole point of the refactor: a literal colour in a rule is a colour that cannot follow a
  // theme. The token blocks are where literals belong, so the search starts after the last of
  // them, and comments are stripped first because several of them quote the very hex values the
  // refactor removed.
  const body = stripComments(css).slice(endOfTokenBlocks(css));
  const literals = [...body.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*[\d.]|\bhsla?\(\s*[\d.]/g)];
  assert.deepEqual(literals.map((m) => m[0]), [], 'a rule still carries a literal colour');
});

test('the production inventory discovers every tracked paint occurrence and rejects unowned additions', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' });
  const calls = [];
  const runGit = (command, args, options) => {
    calls.push({ command, args, options });
    return `${tracked.trim()}\nsrc/new-paints.css\n`;
  };
  const readSource = (path) => {
    if (path === 'src/new-paints.css') return '.new { color: #010203; }';
    const source = read(path);
    if (path === 'src/styles.css') {
      return source.replace('  --line: #2a2a37;', '  --line: #2a2a37;\n  --line: #2a2a37;');
    }
    return path === 'src/open.css' ? `${source}\n.existing-file-new-paint { color: #040506; }\n` : source;
  };
  const inventory = discoverPaintInventory({ runGit, readSource });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, 'git');
  assert.deepEqual(calls[0].args, ['ls-files']);
  assert.equal(calls[0].options.cwd, ROOT);
  assert.ok(inventory.sources.has('src/new-paints.css'));
  const findings = inventoryFindings(inventory).map((finding) => finding.message);
  assert.ok(findings.some((message) => message.includes('src/new-paints.css paints a colour but has no watcher')));
  assert.ok(findings.some((message) => message.includes('src/open.css') && message.includes('#040506') && message.includes('no watcher consumes it')));
  assert.ok(findings.some((message) => message.includes('src/styles.css') && message.includes('::2::--line') && message.includes('no watcher consumes it')));
  assert.ok(inventoryFindings({ sources: new Map(), occurrences: [] })
    .some((finding) => finding.message.includes('is watched as a colour source but no longer paints a colour')));
  // A provider logo is owned only as its owner published it (#810, OD-12): the real one raises nothing, and
  // the same file with one square recoloured is owned no longer.
  const logo = 'src/brands/ms-symbollockup_mssymbol_19.svg';
  assert.ok(!findings.some((message) => message.includes(logo)), 'the logo as Microsoft published it');
  const recoloured = discoverPaintInventory({ runGit, readSource: (path) => (path === logo ? read(path).replace('#f25022', '#f25023') : readSource(path)) });
  assert.ok(inventoryFindings(recoloured).some((finding) => finding.message.includes(`${logo}|`) && finding.message.includes('no watcher consumes it')));

  assert.throws(
    () => discoverPaintInventory({ runGit: () => { throw new Error('git failed'); }, readSource }),
    /git failed/,
  );
  assert.deepEqual(paintOccurrences('src/data/example.json', '{"title":"Example #123"}'), []);
  assert.deepEqual(paintOccurrences('src/comment.css', '/* color: #010203; */'), []);
});

test('every standalone launch-page literal is measured in an actual contrast pair', () => {
  assert.deepEqual(standaloneFindings(read('src/open.css')), []);
  const measured = STANDALONE_PAIRS.map(([foreground, background]) => (
    ratio(parseHex(foreground), parseHex(background)).toFixed(2)
  ));
  assert.deepEqual(measured.slice(0, 5), ['16.87', '6.08', '8.77', '8.77', '17.76']);
  assert.equal(measured.length, 12);
  STANDALONE_PAIRS.forEach(([foreground, background, floor, where], index) => {
    const actual = ratio(parseHex(foreground), parseHex(background));
    console.log(`UX11-PALETTE ${JSON.stringify({ where, floor, actual, ok: actual >= floor })}`);
    assert.ok(actual >= floor, `Standalone pair ${index} must clear its actual floor`);
  });

  const changed = `${read('src/open.css')}\n.extra { color: #010203; background: #111117; }\n`;
  const findings = standaloneFindings(changed).map((finding) => finding.message);
  assert.ok(findings.some((message) => message.includes('#010203') && message.includes('not used by a launch-page contrast pair')));
  assert.ok(findings.some((message) => message.includes('.extra::background|#111117') && message.includes('not used by a launch-page contrast pair')));
  const weakPair = [[
    '#f2f2f8', '#9191a4', 4.5, 'a deliberately weak fixture', 'body::color', 'p::color',
  ]];
  assert.ok(standaloneFindings(read('src/open.css'), weakPair)
    .some((finding) => finding.message.includes('below the 4.5:1 floor')));
});

test('iOS launcher paint declarations use shared palette tokens rather than literal colors', () => {
  const path = 'packaging/ios/web/launcher.css';
  assert.deepEqual(paletteTokenFindings(path, '#fallback { min-width: var(--target); }'), []);
  const literalHex = paletteTokenFindings(path, '#fallback { color: #010203; }');
  assert.ok(literalHex.some((finding) => finding.includes('must use a shared palette token')));
  assert.ok(literalHex.some((finding) => finding.includes('contains a raw colour')));
  const literalName = paletteTokenFindings(path, '#fallback { color: red; }');
  assert.ok(literalName.some((finding) => finding.includes('must use a shared palette token')));
  assert.deepEqual(paletteTokenFindings(path, '#fallback { color: var(--blue); }'), []);
  const integrated = sourceFindings({ sources: new Map(), occurrences: [] }, css, '#fallback { color: red; }');
  assert.ok(integrated.some((finding) => finding.message.includes(`${path} #fallback color must use a shared palette token`)));
});

test('manifest page colours and first-paint ring strokes equal their dark theme tokens', () => {
  const inventory = discoverPaintInventory();
  assert.deepEqual(equalityFindings(inventory, css), []);
  const cases = [
    ['src/manifest.webmanifest', '"background_color": "#111117"', '"background_color": "#010203"', /background_color is #010203, not --bg/],
    ['src/manifest.webmanifest', '"theme_color": "#111117"', '"theme_color": "#010203"', /theme_color is #010203, not --bg/],
    ['src/index.html', 'class="ring-track" cx="22" cy="22" r="19" fill="none" stroke="#2a2a37"', 'class="ring-track" cx="22" cy="22" r="19" fill="none" stroke="#010203"', /\.ring-track::stroke is #010203, not --line/],
    ['src/index.html', 'class="ring-arc" id="ring-arc" cx="22" cy="22" r="19" fill="none" stroke="#b694ec"', 'class="ring-arc" id="ring-arc" cx="22" cy="22" r="19" fill="none" stroke="#010203"', /#ring-arc::stroke is #010203, not --accent-text/],
  ];

  for (const [path, before, after, expected] of cases) {
    const source = inventory.sources.get(path);
    assert.ok(source.includes(before), `${path} no longer contains the equality fixture`);
    const changed = source.replace(before, after);
    const sources = new Map(inventory.sources);
    sources.set(path, changed);
    const occurrences = [
      ...inventory.occurrences.filter((paint) => paint.path !== path),
      ...paintOccurrences(path, changed),
    ];
    const findings = equalityFindings({ sources, occurrences }, css).map((finding) => finding.message);
    assert.ok(findings.some((message) => expected.test(message)), `${path} disagreement was not reported`);
  }

  assert.ok(equalityFindings(inventory, ':root { --bg: nope; }')
    .some((finding) => finding.message.includes('--bg is not a plain hex colour')));
  const missing = {
    sources: inventory.sources,
    occurrences: inventory.occurrences.filter((paint) => paint.owner !== 'theme_color'),
  };
  assert.ok(equalityFindings(missing, css)
    .some((finding) => finding.message.includes('expected exactly one')));
});

test('relative luminance follows the WCAG curve at both ends', () => {
  assert.equal(luminance([255, 255, 255]), 1);
  assert.equal(luminance([0, 0, 0]), 0);
});

test('black on white is the maximum contrast ratio of 21', () => {
  assert.equal(Math.round(ratio([0, 0, 0], [255, 255, 255]) * 100) / 100, 21);
});

test('contrast is symmetric, so pair order cannot change a verdict', () => {
  const a = ratio([18, 21, 27], [251, 252, 254]);
  const b = ratio([251, 252, 254], [18, 21, 27]);
  assert.equal(a, b);
});

test('shorthand and longhand hex parse to the same colour', () => {
  assert.deepEqual(parseHex('#fff'), [255, 255, 255]);
  assert.deepEqual(parseHex('#ffffff'), [255, 255, 255]);
  assert.equal(parseHex('not a colour'), null);
});

test('every measured pair names a real place it is rendered', () => {
  // A pair with no rendering site is a number that can drift unnoticed, and a floor met by a
  // combination the app never shows is not a floor.
  for (const [fg, bg, floor, where] of PAIRS) {
    assert.match(fg, /^--/);
    // A background is a token or one of the declared surfaces, and nothing else. Without this the
    // background field would accept any string, and a typo would become a surface that silently
    // fails to resolve rather than a pair that is measured.
    assert.ok(bg.startsWith('--') || Object.hasOwn(SURFACES, bg), `${fg} on ${bg} names neither a token nor a declared surface`);
    assert.ok(floor === 4.5 || floor === 3, `${fg} on ${bg} has an unexpected floor`);
    assert.ok(where && where.length > 8, `${fg} on ${bg} does not say where it is rendered`);
  }
});

test('a declared surface resolves to what the browser resolves it to', () => {
  // The two surfaces this file computes are the two it cannot read, so agreeing with itself proves
  // nothing. These six values were sampled from the painted pixels of the real app in Edge at
  // 1280x900, the rail on the catalog view and the banner reached by writing unreadable bytes into
  // the storage key before load. Pinning them is what stops the arithmetic being quietly replaced
  // by something that merely passes.
  const expected = {
    'the selected rail item': { dark: '#1f1f24', light: '#dfdfe5' },
    'the unreadable-data banner': { dark: '#2d2220', light: '#f1eae1' },
    // Sampling matters most here. `getComputedStyle` returns `rgba(255,255,255,0.06)` for this
    // button: the value before compositing, so reading it back would have confirmed the stylesheet
    // and not the render.
    'the ghost button on the unreadable-data banner': { dark: '#392f2d', light: '#e3dcd4' },
  };
  const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  for (const [selector, theme] of [[DARK, 'dark'], [LIGHT_ATTR, 'light']]) {
    const tokens = tokensIn(css, selector);
    for (const [name, byTheme] of Object.entries(expected)) {
      const { colour, message } = resolveSurface(name, tokens);
      assert.ok(colour, `${name} did not resolve in the ${theme} theme: ${message}`);
      assert.equal(hex(colour), byTheme[theme], `${name} resolves differently from the browser in the ${theme} theme`);
    }
  }
});

test('every declared surface is one a pair actually renders on', () => {
  // The same rule the pair list lives by. A surface nothing is drawn on is a computation nobody
  // checks, and it would keep passing after the rule that painted it was deleted.
  for (const name of Object.keys(SURFACES)) {
    assert.ok(PAIRS.some(([, bg]) => bg === name), `${name} is declared but no pair is rendered on it`);
  }
});

test('the category cards on Home take different hues in every theme', () => {
  // #872: MCU Prep, Marvel Ages and Reading paths all wore the brand purple of Modern Timeline. Hues
  // are compared as OKLCH angles, so two purples a few units apart cannot pass as two colours. Every
  // category remains at least 30 degrees from every other category, including Genres. The one
  // exception is the owner's choice of gold for Critic's Picks on 2026-12-31, measured 7.6 degrees
  // from the Genres amber in the dark theme and 7.0 in the light one. The owner kept the gold for that
  // one pair only, as the medal, the lead position and the full-width card tell the two apart.
  const channel = new Map([...css.matchAll(/\.home-path\[data-category="([\w-]+)"\] \{([^}]*)\}/g)]
    .map(([, key, body]) => [key, body.match(/--home-path-line: var\((--[\w-]+)\)/)?.[1]])
    .filter(([, token]) => token));
  const fallback = css.match(/\.home-path \{\s*--home-path-line: var\((--[\w-]+)\);/)[1];
  const hue = ([r, g, b]) => {
    const [lr, lg, lb] = [r, g, b].map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const bAxis = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    return (Math.atan2(bAxis, a) * 180 / Math.PI + 360) % 360;
  };
  assert.equal(HOME_CATEGORIES.length, 9);
  const nearPair = new Set(['critics-picks:genres']);
  for (const selector of [DARK, LIGHT_ATTR, LIGHT_MEDIA]) {
    const tokens = tokensIn(css, selector);
    const cards = HOME_CATEGORIES.map(({ key }) => {
      const token = channel.get(key) ?? fallback;
      const colour = parseColour(tokens.get(token) ?? '');
      assert.ok(colour, `${key} takes ${token}, which is not a colour in ${selector}`);
      return { key, token, hue: hue(colour) };
    });
    for (const [index, first] of cards.entries()) {
      for (const second of cards.slice(index + 1)) {
        const apart = Math.abs(first.hue - second.hue);
        const floor = nearPair.has(`${first.key}:${second.key}`) ? 5 : 30;
        assert.ok(Math.min(apart, 360 - apart) >= floor,
          `${first.key} and ${second.key} are ${Math.min(apart, 360 - apart).toFixed(0)} degrees apart in ${selector}`);
      }
    }
  }
});

test('the palette gate measures the tint and icon ink each category card actually paints', () => {
  // A pair measured on a colour the card no longer paints is a number that can drift unnoticed, so
  // the gate's list is read against the stylesheet card by card, in Home's own order.
  const declared = (key) => css.match(new RegExp(`\\.home-path\\[data-category="${key}"\\] \\{([^}]*)\\}`))?.[1] ?? '';
  const fallback = css.match(/\.home-path \{\s*--home-path-line: var\((--[\w-]+)\);/)[1];
  HOME_CATEGORIES.forEach(({ key }, index) => {
    const [, channel, ink] = CATEGORY_CARDS[index];
    const line = declared(key).match(/--home-path-line: var\((--[\w-]+)\)/)?.[1] ?? fallback;
    assert.equal(line, channel, `${key} is tinted from ${line}, but the gate measures ${channel}`);
    assert.equal(declared(key).match(/--home-path-ink: var\((--[\w-]+)\)/)?.[1] ?? line, ink,
      `${key} draws its icon in another colour than the gate measures`);
  });
  assert.match(css, /\.home-path-icon \{[^}]*color: var\(--home-path-ink, rgb\(var\(--home-path-line\)\)\);/);
});

test('category cards restore the bounded hue wash without a lift on hover', () => {
  const rule = (selector) => css.match(new RegExp(`\\n${selector.replace(/[.:]/g, (c) => `\\${c}`)} \\{([^}]*)\\}`))?.[1] ?? '';
  assert.match(rule('.home-path'), /background:\s*linear-gradient\(145deg, rgb\(var\(--home-path-line\) \/ 13%\), transparent 8rem\),\s*var\(--card\);/);
  assert.match(rule('.home-path:hover'), /background:\s*linear-gradient\(145deg, rgb\(var\(--home-path-line\) \/ 19%\), transparent 8\.5rem\),\s*var\(--card-2\);/);
  assert.match(rule('.home-path:hover'), /border-color: rgb\(var\(--home-path-line\) \/ 68%\);/);
  assert.doesNotMatch(rule('.home-path') + rule('.home-path:hover'), /transform/);
  assert.match(rule('.home-path::before'), /height: 4px;\s*background: rgb\(var\(--home-path-line\)\);/);
  // Every card and era tile icon is measured at the wash's first stop, where it is strongest.
  const share = (selector) => Number(rule(selector).match(/linear-gradient\(145deg, rgb\(var\(--home-path-line\) \/ (\d+)%/)[1]) / 100;
  for (const [surface, channel] of [...CATEGORY_CARDS.map(([card, line]) => [card, line]), ...ERA_TILES.map(([, tile, line]) => [tile, line])]) {
    assert.deepEqual(SURFACES[surface], { layer: channel, fraction: share('.home-path'), on: '--card', css: `${channel} at 13% over the card` });
    assert.deepEqual(SURFACES[`${surface} on hover`],
      { layer: channel, fraction: share('.home-path:hover'), on: '--card-2', css: `${channel} at 19% over the raised card` });
  }
});

test('every category card icon is measured on its own tint, so its colour cannot dim unnoticed', () => {
  assert.equal(CATEGORY_CARDS.length, HOME_CATEGORIES.length);
  for (const [card, , ink] of CATEGORY_CARDS) {
    assert.ok(PAIRS.some(([fg, bg, floor]) => fg === ink && bg === card && floor === 3), `${card} at rest`);
    assert.ok(PAIRS.some(([fg, bg, floor]) => fg === ink && bg === `${card} on hover` && floor === 3), `${card} on hover`);
  }
  // A channel triple is read as a colour rather than skipped: dimming one toward its card is a finding.
  const declaration = '--azure-line: 115 183 247;';
  assert.ok(css.includes(declaration), 'the dark azure channel moved; this fixture needs its new value');
  const dimmed = unresolved(css.replace(declaration, '--azure-line: 52 64 92;')).fresh;
  assert.deepEqual(dimmed.map(({ themeName, fgName, bgName }) => `${themeName}:${fgName}:${bgName}`),
    ['dark:--azure-line:the MCU Prep card', 'dark:--azure-line:the MCU Prep card on hover',
      'dark:--azure-line:the Marvel NOW! tile', 'dark:--azure-line:the Marvel NOW! tile on hover']);
});

// OKLab is the perceptual space the era accents were chosen in (#875). Distances and hue angles there
// follow what the eye sees closely enough for a test to say whether two accents look alike.
function oklab([r, g, b]) {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}
function oklch(colour) {
  const [L, a, b] = oklab(colour);
  return { L, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 };
}
const hueApart = (p, q) => Math.min(Math.abs(p - q), 360 - Math.abs(p - q));
const eraColour = (tokens, channel) => {
  const colour = parseColour(tokens.get(channel) ?? '');
  assert.ok(colour, `${channel} is not a colour`);
  return colour;
};

test('each Marvel era tile is tinted from the channel the palette gate measures for it', () => {
  // #875. The stylesheet decides what an era tile paints and the gate decides what it measures, so the
  // two are read against each other era by era, and every period that can be a tile is listed.
  const leaves = PUBLISHING_CATEGORIES.filter(isPublishingCategoryLeaf).map(({ key }) => key);
  assert.deepEqual(ERA_TILES.map(([key]) => key), leaves);
  for (const [key, tile, channel] of ERA_TILES) {
    const painted = css.match(new RegExp(`\\.home-path\\[data-category="${key}"\\] \\{ --home-path-line: var\\((--[\\w-]+)\\); \\}`))?.[1];
    assert.equal(painted, channel, `${key} is tinted from ${painted}, but the gate measures ${channel}`);
    assert.ok(PAIRS.some(([fg, bg, floor]) => fg === channel && bg === tile && floor === 3), `${tile} at rest`);
    assert.ok(PAIRS.some(([fg, bg, floor]) => fg === channel && bg === `${tile} on hover` && floor === 3), `${tile} on hover`);
  }
  // Dimming an era's channel toward its tile is a finding, in the theme it was dimmed in and no other.
  // Critic's Picks shares the gold channel, so its card is reported with the tile.
  const declaration = '  --gold-line: 141 109 5;';
  assert.ok(css.includes(declaration), 'the light gold channel moved; this fixture needs its new value');
  const dimmed = unresolved(css.replace(declaration, '  --gold-line: 214 196 140;')).fresh;
  assert.deepEqual(dimmed.map(({ themeName, fgName, bgName }) => `${themeName}:${fgName}:${bgName}`),
    ["light:--gold-line:the Critic's Picks card", "light:--gold-line:the Critic's Picks card on hover",
      'light:--gold-line:the Golden Age tile', 'light:--gold-line:the Golden Age tile on hover']);
});

test('each Marvel era tile wears an accent apart from every other era in its list, in every theme', () => {
  // #875. A period with no Reading List is left out of its list, so any two eras in a list can end up
  // side by side, and every pair is compared rather than only today's neighbours. Distance is taken in
  // OKLab rather than as a hue angle, because bronze differs from gold mostly in lightness and silver
  // has next to no hue. 0.06 is the 30 degrees #872 set between Home's hues, at the palette's usual
  // chroma of about 0.12.
  const channel = new Map(ERA_TILES.map(([key, , token]) => [key, token]));
  const lists = [null, 'modern'].map((parent) => PUBLISHING_CATEGORIES
    .filter((category) => category.parent === parent && isPublishingCategoryLeaf(category))
    .map(({ key }) => key));
  for (const selector of [DARK, LIGHT_ATTR, LIGHT_MEDIA]) {
    const tokens = tokensIn(css, selector);
    for (const list of lists) {
      for (const [index, first] of list.entries()) {
        for (const second of list.slice(index + 1)) {
          const [p, q] = [first, second].map((key) => oklab(eraColour(tokens, channel.get(key))));
          const apart = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
          assert.ok(apart >= 0.06, `${first} and ${second} are ${apart.toFixed(3)} apart in ${selector}`);
        }
      }
    }
  }
});

test('the four ages named for metals read as gold, silver, bronze and copper in every theme', () => {
  // #875. Silver is the one era with next to no hue. The other three are warm, between red and yellow,
  // and keep the order the metals have: gold the yellowest and copper the reddest, with bronze a
  // darker, duller relative of gold.
  for (const selector of [DARK, LIGHT_ATTR, LIGHT_MEDIA]) {
    const tokens = tokensIn(css, selector);
    const [gold, silver, bronze, copper] = ['--gold-line', '--silver-line', '--bronze-line', '--copper-line']
      .map((token) => oklch(eraColour(tokens, token)));
    assert.ok(silver.C <= 0.03, `silver carries a hue in ${selector}: ${JSON.stringify(silver)}`);
    for (const [name, metal] of Object.entries({ gold, bronze, copper })) {
      assert.ok(metal.C >= 0.07 && metal.h >= 30 && metal.h <= 100,
        `${name} is not a warm metal in ${selector}: ${JSON.stringify(metal)}`);
    }
    assert.ok(gold.h > bronze.h && bronze.h > copper.h, `the metals' hues are out of order in ${selector}`);
    assert.ok(bronze.L < gold.L && bronze.C < gold.C, `bronze is not darker and duller than gold in ${selector}`);
  }
});

test('no Marvel era wears the red kept for errors and danger', () => {
  // #875. Every era with a hue keeps at least 20 degrees of it from each danger token's. Copper is the
  // nearest, on the orange side.
  for (const selector of [DARK, LIGHT_ATTR, LIGHT_MEDIA]) {
    const tokens = tokensIn(css, selector);
    const danger = ['--red-line', '--red-fg', '--red-fg-2'].map((token) => oklch(eraColour(tokens, token)).h);
    for (const [key, , channel] of ERA_TILES) {
      const accent = oklch(eraColour(tokens, channel));
      if (accent.C < 0.03) continue;
      for (const hue of danger) {
        assert.ok(hueApart(accent.h, hue) >= 20,
          `${key} is ${hueApart(accent.h, hue).toFixed(1)} degrees from a danger red in ${selector}`);
      }
    }
  }
});

test('the recovery banner gives its two actions different weights, and gates the one it quietened', () => {
  // The banner tells the reader to download a copy first and then start fresh. Two identical
  // buttons cannot carry that order, and the destructive one is the wrong one to make equally
  // loud, so the ghost class on it is load bearing rather than cosmetic.
  const html = read('src/index.html');
  const actions = html.match(/<div class="blocked-actions">([\s\S]*?)<\/div>/);
  assert.ok(actions, 'the blocked banner no longer has an actions row');
  const classOf = (id) => {
    const m = actions[1].match(new RegExp(`<button[^>]*id="${id}"`));
    assert.ok(m, `${id} is not in the banner's actions`);
    return actions[1].match(new RegExp(`class="([^"]*)"[^>]*id="${id}"`))?.[1] ?? '';
  };
  assert.ok(!classOf('btn-download-salvage').includes('btn-g'), 'the safe action was made a ghost, so the banner now points at the destructive one');
  assert.ok(classOf('btn-start-fresh').includes('btn-g'), 'both banner buttons are primary again, so the order the paragraph states is not shown');

  // The pair list is written by hand, so it can drift from the rule it claims to measure. Reading
  // the declaration back is what stops an edit changing the colour while the gate goes on
  // measuring the old one and reporting a pass.
  const rule = css.match(/\.blocked \.btn-g\s*\{([^}]*)\}/);
  assert.ok(rule, 'the scoped border rule is gone, so the button is back on the token that measures 2.44:1 on this surface');
  const declared = rule[1].match(/border-color:\s*var\((--[\w-]+)\)/);
  assert.ok(declared, '.blocked .btn-g no longer takes its border colour from a token');
  const gated = PAIRS.filter(([, bg]) => bg === 'the ghost button on the unreadable-data banner');
  assert.ok(
    gated.some(([fg]) => fg === declared[1]),
    `the stylesheet borders the banner ghost with ${declared[1]} but the gate measures ${gated.map(([fg]) => fg).join(' and ')}`,
  );

  // The label is read, so it is measured against the body floor rather than the control floor. It
  // is checked the same way round as the border, off the declaration, because a pair quietly
  // deleted from the list is how the button that was made quieter stops being measured at all.
  const base = css.match(/\n\.btn-g\s*\{([^}]*)\}/);
  assert.ok(base, 'the ghost button rule is gone');
  const label = base[1].match(/color:\s*var\((--[\w-]+)\)/);
  assert.ok(label, '.btn-g no longer takes its text colour from a token');
  assert.ok(
    gated.some(([fg, , floor]) => fg === label[1] && floor === BODY),
    `the banner ghost is labelled in ${label[1]}, which is not measured against the ${BODY}:1 body floor on that surface`,
  );
});

test('a surface may be built on another surface, and a cycle is a finding rather than a crash', () => {
  // The ghost button on the banner is a tint over a tint, which the first version of this could not
  // express: it read the base as a token and nothing else. Resolving one level deep would have
  // measured that button against the panel and reported a contrast it never has.
  const tokens = tokensIn(css, DARK);
  const nested = SURFACES['the ghost button on the unreadable-data banner'];
  assert.equal(nested.on, 'the unreadable-data banner', 'the ghost button is no longer built on a surface');
  assert.ok(!nested.on.startsWith('--'), 'the base is a token, so this no longer proves nesting works');

  // The nesting is what makes the difference, so measure it rather than assert it resolves. Against
  // the panel the answer would be a different colour entirely.
  const onSurface = resolveSurface('the ghost button on the unreadable-data banner', tokens).colour;
  const banner = resolveSurface('the unreadable-data banner', tokens).colour;
  const panel = parseColour(tokens.get('--panel'));
  const tint = parseColour(tokens.get('--tint-base'));
  const overPanel = tint.map((v, i) => Math.round(v * nested.fraction + panel[i] * (1 - nested.fraction)));
  assert.notDeepEqual(onSurface, overPanel, 'the ghost button resolves as though the banner were not there');
  const between = onSurface.every((v, i) => (v - banner[i]) * (tint[i] - banner[i]) >= 0);
  assert.ok(between, 'the ghost button does not sit between the banner and the tint laid over it');

  // A hand written list can name two surfaces in terms of each other. That has to report as the
  // authoring mistake it is rather than run the stack out, which reads as a crash in the gate and
  // sends the next reader looking for a bug in the arithmetic instead of a typo in the list.
  const cyclic = {
    a: { layer: '--tint-base', fraction: 0.5, on: 'b', css: 'a test fixture' },
    b: { layer: '--tint-base', fraction: 0.5, on: 'a', css: 'a test fixture' },
  };
  const loop = resolveSurface('a', tokens, new Set(), cyclic);
  assert.ok(loop.message, 'a surface defined in terms of itself resolved to a colour');
  assert.match(loop.message, /defined in terms of itself/);
});

test('a surface built from a missing token is a finding, not a skip', () => {
  // The same rule a missing token follows. A surface that cannot be resolved has to fail loudly,
  // because the alternative is a pair that stops being measured with nobody deciding that it should.
  // Proved by removing the token rather than by asserting the code path exists.
  //
  // Which surfaces that breaks is derived rather than listed, because a surface can inherit the
  // dependency from the one it is built on. Naming them here instead would be a list to keep
  // complete, and it would pass while a newly tinted surface went quietly unchecked.
  const dependsOnTint = (name) => {
    const surface = SURFACES[name];
    if (!surface) return false;
    return surface.layer === '--tint-base' || dependsOnTint(surface.on);
  };
  const affected = Object.keys(SURFACES).filter(dependsOnTint);
  assert.ok(affected.length > 0, 'no surface is built on --tint-base, so this proves nothing');

  const without = css.replace(/--tint-base:\s*[^;]+;/g, '');
  const findings = checkAll(without).filter((f) => /cannot be resolved/.test(f.message));
  assert.ok(findings.length > 0, 'removing --tint-base left every pair on the tinted surface silently unmeasured');
  assert.ok(findings.every((f) => affected.includes(f.bgName)), 'the finding names a surface that does not depend on the removed token');
  for (const name of affected) {
    assert.ok(findings.some((f) => f.bgName === name), `${name} depends on --tint-base but resolved without it`);
  }
});

test('a bare rgb triple parses as a colour, and an out-of-range one does not', () => {
  // `--tint-base` is the only token declared this way, because it is only ever used inside
  // `rgb(... / n%)`. Accepting it is what lets a tinted surface resolve; accepting `300 0 0` would
  // let a typo resolve to a colour no browser would paint.
  assert.deepEqual(parseColour('255 255 255'), [255, 255, 255]);
  assert.deepEqual(parseColour('0 0 0'), [0, 0, 0]);
  assert.deepEqual(parseColour('#d43333'), [212, 51, 51]);
  assert.equal(parseColour('300 0 0'), null);
  assert.equal(parseColour('255 255'), null);
  assert.equal(parseColour('not a colour'), null);
});

test('the recorded below-floor pairs are exactly the pairs that measure below it', () => {
  // Both halves matter. A new failure is the obvious one. A recorded pair that has since been
  // raised is the one that keeps the list from outliving its debt.
  const { fresh, fixed } = unresolved(css);
  assert.deepEqual(fresh.map((f) => f.key), [], 'a new pair is below the contrast floor');
  assert.deepEqual(fixed, [], 'a recorded pair now meets the floor and should be removed from KNOWN');
});

test('every recorded pair reports its current ratio, not just its existence', () => {
  // The docs claim the ratio is printed on every CI run, and for a while that was false: the number
  // was reachable only under a `--report` flag no CI step passes, so a green run named recorded pairs
  // recorded and never said what they measured. A ratio nobody sees cannot be noticed drifting, and
  // these are the pairs most likely to move, since the gate stays green anywhere below the floor.
  //
  // This spawns the gate rather than calling into it, because the claim is about what a run prints.
  // The first version of this test asserted on `unresolved`'s return shape, one level below the
  // claim, and review found the mutation that escaped it: delete the print loop and its destructure
  // and the suite stayed green while the claim went false again.
  const out = execFileSync(process.execPath, [join(ROOT, 'scripts', 'check-palette.mjs')], { encoding: 'utf8' });
  const { recorded } = unresolved(css);
  assert.equal(recorded.length, KNOWN.length, 'a recorded pair reports no measurement');
  for (const f of recorded) {
    assert.equal(typeof f.ratio, 'number', `${f.fgName} on ${f.bgName} reports no ratio`);
    assert.ok(f.where, `${f.fgName} on ${f.bgName} reports no place it is rendered`);
    const line = out.split(/\r?\n/).find((l) => l.includes(`${f.fgName} on ${f.bgName} (${f.themeName})`));
    assert.ok(line, `the gate never prints ${f.fgName} on ${f.bgName} in the ${f.themeName} theme`);
    // The measured value, not merely the shape of one. Review found that checking only the shape let a
    // constant pass, which would print a fixed number for a pair that had drifted and defeat the whole
    // reason the ratio is printed.
    assert.ok(line.includes(`${f.ratio.toFixed(2)}:1`), `${line.trim()} does not carry its own measured ratio of ${f.ratio.toFixed(2)}:1`);
    assert.match(line, /^\s+\d+\.\d\d:1\s/, `${line.trim()} carries no measured ratio`);
    assert.ok(line.includes(f.where), `${f.fgName} on ${f.bgName} is printed without the place it is drawn`);
  }
});

test('the passing report refuses a stylesheet that is not passing', () => {
  // `passingReport` is exported, so its precondition can no longer live in the order of statements
  // inside `main()`. Review found the earlier version hardcoded "0 new" and built its list from the
  // recorded keys alone, so called directly on a broken stylesheet it returned a clean-looking report
  // for a tree with fresh failures in it. Flattening every colour to one grey makes every pair 1:1.
  const flattened = css.replace(/#[0-9a-fA-F]{3,8}\b/g, '#808080');
  const { fresh } = unresolved(flattened);
  assert.ok(fresh.length > 0, 'the flattened stylesheet was supposed to fail, so this proves nothing');
  assert.equal(passingReport(flattened), null, 'a report was produced for a stylesheet with fresh failures');
  assert.ok(passingReport(css), 'the real stylesheet passes and must still produce a report');
});

test('the recorded pairs are all non-text boundaries, never body text', () => {
  // Recording a body-text pair would be waiving readability, which is not a trade this list is
  // allowed to make. Every entry has to be a 3:1 boundary, not a 4.5:1 text pair.
  for (const key of KNOWN) {
    const [theme, fg, bg] = key.split(':');
    assert.ok(['dark', 'light'].includes(theme), `${key} names no theme`);
    const pair = PAIRS.find((p) => p[0] === fg && p[1] === bg);
    assert.ok(pair, `${key} is not one of the measured pairs`);
    assert.equal(pair[2], 3, `${key} is body text and must not be recorded as accepted`);
  }
});

test('a control boundary is measured against every surface it is drawn on, not just one', () => {
  // The pair list was measured in Edge against what the app actually paints, and three of the
  // surfaces it found were not the ones the list originally named. A checkbox in a row sits on the
  // page rather than on a card, a hero button sits on a card rather than on the page, and a text
  // input's border has that input's own fill on its inner side. Measuring one surface and calling
  // the boundary done is how a token passes the gate and still disappears somewhere on screen.
  //
  // `--rail-bar-line` is here for the same reason: the per-list bar's outline is drawn on the rail and,
  // for the list that is open, on the selected rail item, and UX-27 measured both, in both themes. It
  // replaced the trough token, which was listed on a card and on the rail after review found a real
  // degradation hidden on the second.
  //
  // `--accent` and `--track-2` were added later still, by review of BL-067, and their absence is what
  // let that change gate the cover-art switch's off state while leaving the on state of the same
  // control on the same background unmeasured. This assertion is the thing that was supposed to
  // force the question and could not, because it said nothing about the two tokens the change was
  // about. A foreground that gains a surface without this line moving is the defect, so the line
  // moves with it deliberately.
  // `--accent` gained three more surfaces in BL-069, and two of them are not tokens. That is the point
  // of listing them here: the rail carries the brand mark and the focused skip link, the selected
  // rail item carries the accent bar that marks the current destination, and the unreadable-data
  // banner carries both of its buttons. None of the three was measured anywhere before, so `--accent`
  // could have gone invisible on any of them without this file moving.
  // `--teal` gained `--card-2` when the reading path put a "Start here" badge on a catalog row.
  // The gap is the whole reason this line is here: the badge reused `.pill-ok`'s exact two values,
  // so it looked covered by the two green pairs already recorded, and neither of them is the
  // surface a catalog row actually draws. Reusing a colour is not the same as reusing a
  // measurement, and a review found this one rather than the gate.
  // `--red-fg` gained `--bg` and `--card-2` when the brand moved off red: danger text on the page
  // had been gated through the brand token that used to share the hue, and once the two separated
  // that pair covered nothing danger was actually drawn on. The salvage row's Remove button, which
  // is danger on a raised card, had never been measured at all.
  // `--teal` gained the Character spotlights card's tint at rest and on hover in #873, when it became
  // that card's icon in both themes; the card's own shared channel measured 1.60:1 on the light hover.
  // `--logo-fill` gained `--card` when the wrap-up card began opening with a line in the masthead's
  // treatment once every comic in a list is read (#874): the same colour, drawn on a card rather than
  // on the page.
  // That line then moved to its own --cheer-fill (#1208), so --logo-fill is back to the page alone:
  // the light theme draws the line in the wordmark's purple, which is not the masthead colour.
  // `--line-2` gained `--rail` when the narrow More sheet (#836) was drawn on the rail's own surface:
  // its Close button is a bordered ghost button there, and no pair had measured that boundary on the
  // rail before.
  const surfaces = (fg) => PAIRS.filter((p) => p[0] === fg).map((p) => p[1]).sort();
  assert.deepEqual(surfaces('--line-2'), ['--bg', '--card', '--card-2', '--rail']);
  assert.deepEqual(surfaces('--cb-line'), ['--bg', '--card']);
  assert.deepEqual(surfaces('--rail-bar-line'), ['--rail', 'the selected rail item']);
  assert.deepEqual(surfaces('--teal'), ['--bg', '--card', '--card-2', 'the Character spotlights card', 'the Character spotlights card on hover']);
  assert.deepEqual(surfaces('--red-fg'), ['--bg', '--card', '--card-2']);
  assert.deepEqual(surfaces('--logo-fill'), ['--bg']);
  assert.deepEqual(surfaces('--cheer-fill'), ['--card']);
  assert.deepEqual(surfaces('--accent'), ['--bg', '--card', '--card-2', '--rail', 'the selected rail item', 'the unreadable-data banner']);
  assert.deepEqual(surfaces('--track-2'), ['--bg']);
  assert.deepEqual(surfaces('--on-accent'), ['--accent', '--track-2']);
  assert.deepEqual(surfaces('--bg'), ['--teal']);
});

// Every class this app puts on something a reader operates, found by reading the markup and the
// renderer rather than by listing them here. Both sources are needed: the toolbar buttons are
// authored in index.html, while the rows are built in main.js and the Reading view.
function interactiveClasses() {
  const found = new Set();
  const add = (attr) => {
    for (const token of attr.replace(/\$\{[^}]*\}/g, ' ').split(/\s+/)) {
      if (token) found.add(token);
    }
  };
  const TAGS = 'button|input|select|textarea|a|summary';
  for (const m of read('src/index.html').matchAll(new RegExp(`<(?:${TAGS})\\s[^>]*class="([^"]*)"`, 'g'))) add(m[1]);
  // el('button', { class: '...' }) and its backticked form. The object literal is matched lazily up
  // to the class key, so other attributes before it do not have to be anticipated.
  const RENDERER_SOURCES = ['src/js/main.js', 'src/js/views/reading.js'];
  for (const path of RENDERER_SOURCES) {
    for (const m of read(path).matchAll(new RegExp(`el\\(\\s*'(?:${TAGS})'\\s*,\\s*\\{[^{}]*?class:\\s*(?:'([^']*)'|\`([^\`]*)\`)`, 'g'))) add(m[1] ?? m[2]);
  }
  return found;
}

test('nothing a reader operates is bordered with the ungated hairline token', () => {
  // `--line` carries no floor because it is decoration. That is a claim, and this is what stops it
  // rotting: it cross-references the rules that draw a border in `--line` against the classes the
  // markup and the renderer actually put on a button, an input or a link.
  //
  // The browser pass cannot cover this on its own, which review proved. `.rnote` is `border: 0`
  // until `.has-note` is set, so a fixture with no notes saved never painted it, and the one
  // control still on `--line` was invisible to a scan of what is rendered. A rule that paints only
  // in a state no fixture reaches needs a check that reads rules rather than pixels.
  const interactive = interactiveClasses();
  assert.ok(interactive.has('quiet'), 'the class scan found no toolbar buttons, so it is not reading the markup');
  assert.ok(interactive.has('rnote'), 'the class scan found no rendered controls, so it is not reading the row renderer');

  const offenders = [];
  for (const rule of stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const [, selector, body] = rule;
    if (!/border[a-z-]*:[^;]*var\(--line\)/.test(body)) continue;
    for (const cls of selector.matchAll(/\.([\w-]+)/g)) {
      if (interactive.has(cls[1])) offenders.push(`${selector.trim().split('\n').pop().trim()} borders .${cls[1]}`);
    }
  }
  assert.deepEqual(offenders, [], 'a control is bordered with --line, which carries no contrast floor');
});

test('UX-27 every progress bar is outlined at 3:1 where it is drawn, and its fill clears the same surfaces', () => {
  // A trough could not clear 3:1 against a card and still read as the empty part of the bar, so its
  // four pairs stayed recorded below the floor. Each bar is now an outline the fill paints
  // over, as #902 drew the glance bar, so every term that carries the bar's value is a gated pair.
  const rule = (selector) => stripComments(css).match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';
  for (const [selector, line] of [['.pbar', '--line-2'], ['.ri .bar', '--rail-bar-line']]) {
    const body = rule(selector);
    assert.match(body, new RegExp(`box-shadow: inset 0 0 0 var\\(--stroke-1\\) var\\(${line}\\);`), `${selector} is not outlined in ${line}`);
    assert.doesNotMatch(body, /background:/, `${selector} still paints a trough`);
  }
  assert.doesNotMatch(css, /--track[;:)\s]/, 'the trough token is gone, with its pairs');
  const drawnOn = { '--line-2': ['--card', '--card-2'], '--rail-bar-line': ['--rail', 'the selected rail item'] };
  for (const [line, surfaces] of Object.entries(drawnOn)) {
    for (const surface of [...surfaces]) {
      for (const fg of [line, '--accent']) {
        const pair = PAIRS.find(([f, b]) => f === fg && b === surface);
        assert.ok(pair, `${fg} is not measured on ${surface}, where a progress bar is drawn`);
        assert.equal(pair[2], 3);
      }
    }
  }
  // One value per theme, chosen on #830: the boundary token's in dark, and `--muted`'s in light, where
  // `--line-2` measured 2.63:1 on the selected rail item.
  const themed = (selector) => tokensIn(css, selector);
  assert.equal(themed(DARK).get('--rail-bar-line'), themed(DARK).get('--line-2'));
  assert.equal(themed(LIGHT_ATTR).get('--rail-bar-line'), themed(LIGHT_ATTR).get('--muted'));
});

test('both themes carry a colour-scheme declaration', () => {
  // Without it the browser paints its own form controls and scrollbars for the wrong theme, which
  // is the one part of the page CSS custom properties cannot reach.
  assert.match(css, /:root,\s*:root\[data-theme="dark"\][^}]*color-scheme:\s*dark/s);
  assert.match(css, /:root\[data-theme="light"\][^}]*color-scheme:\s*light/s);
});

test('every pair resolves in both themes, so nothing is skipped unmeasured', () => {
  // check() reports a missing token as a finding rather than skipping it, so an empty findings list
  // here means every pair in both themes was genuinely measured. The count is derived rather than
  // written down, because a figure in a comment is one more thing to keep in step with the list.
  const findings = checkAll(css);
  const unresolvable = findings.filter((f) => /not defined|not a plain hex/.test(f.message));
  assert.deepEqual(unresolvable.map((f) => f.message), []);
});

// A minimum names its target token since #827, so the declaration is read through the tokens of the
// shared :root block and still measured in pixels.
function declaredPixelMinHeight(selector) {
  const rule = stripComments(css).match(new RegExp(`(?:^|\\})\\s*${selector}\\s*\\{([^}]*)\\}`));
  assert.ok(rule, `${selector} has no rule`);
  const declaration = resolveTokens(rule[1], rootTokens(css)).match(/(?:^|;)\s*min-height:\s*([\d.]+)px\s*(?:;|$)/);
  assert.ok(declaration, `${selector} has no pixel minimum height`);
  return Number(declaration[1]);
}

test('pills are kept for chips: Visit takes the button shape and a list card states its progress in words', () => {
  const radius = (selector) => css.match(new RegExp(`\\n${selector} \\{[^}]*border-radius: (var\\(--[\\w-]+\\))`))?.[1];
  assert.equal(radius('\\.btn:is\\(\\.list-source-link, \\.list-character-link\\)'), radius('\\.btn'));
  assert.match(css, /\.btn:is\(\.list-source-link, \.list-character-link\) \{[^}]*color: var\(--blue\); border-color: var\(--blue\)/,
    'Visit and the Marvel.com links keep the blue the owner asked for');
  assert.match(css, /\.yours \.badge \{ justify-self: start; border: 0; border-radius: 0; padding: 0;/);
  const home = read('src/index.html');
  assert.match(home, /<a href="#\/new-to-comics" class="btn primary" id="home-find-start" data-view="new-to-comics">/,
    'the starting point is one size with Critic\'s Picks beside it');
  assert.doesNotMatch(css, /#home-new-reader \.btn \.gi/, 'no rule draws a divider inside the button');
});

test('the MCU Prep release order select wears the shared select style', () => {
  const list = css.match(/\n(#view-data select, \.setting select,[^{]+)\{/)[1];
  const hover = css.match(/\n(#view-data select:hover,[^{]+)\{/)[1];
  assert.ok(list.includes('.mcu-prep-sort select'));
  assert.ok(hover.includes('.mcu-prep-sort select:hover'));
  assert.doesNotMatch(css, /\n\.mcu-prep-sort select \{/, 'no second, native-arrow copy of the select style');
});

test('the quiet button has a minimum height of at least 24 pixels', () => {
  assert.ok(declaredPixelMinHeight('\\.quiet') >= 24);
});

test('the file input has a minimum height of at least 24 pixels', () => {
  assert.ok(declaredPixelMinHeight('input\\[type="file"\\]') >= 24);
});

test('the checkbox row has a minimum height of at least 24 pixels', () => {
  assert.ok(declaredPixelMinHeight('\\.checkbox') >= 24);
});

// The note and rating controls in every reading row measured 23px tall and passed 2.5.8 only on
// the spacing exception, so one pixel of drift would have failed it.
test('the reading row note and rating controls meet the minimum target by themselves', () => {
  for (const selector of ['.rnote', '.rrate']) {
    const body = new RegExp(`\\n\\${selector} \\{([^}]*)\\}`).exec(css)?.[1];
    assert.ok(body, `${selector} has its own rule`);
    assert.match(body, /min-height: var\(--target\);/, `${selector} uses the full touch target`);
  }
});

// On a phone the wordmark sat above a notice and the hero; owner-approved S3 makes it smaller there.
test('the Home wordmark is smaller on a phone than anywhere else', () => {
  const phone = /@media \(max-width: 600px\) \{\s*#view-home \.home-brand \{ width: min\(100%, (\d+)px\); \}/.exec(css);
  assert.ok(phone, 'the phone rule sizes the wordmark');
  assert.ok(Number(phone[1]) <= 160, `phone wordmark is ${phone[1]}px wide`);
});
