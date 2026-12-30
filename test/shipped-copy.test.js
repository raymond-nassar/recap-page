import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// BL-061 made Constraint 11 machine-checked by putting the rule in ESLint, which reads
// JavaScript and nothing else. Every word the app puts on screen that is not in a .js file
// was therefore green over a region no check looked at, which is the shape of defect this
// repository has been caught by before. This closes that gap for markup and styling.

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// `server.mjs:20` resolves the served root to src/, so src/ is what "shipped" means here.
// Walked rather than listed: the six files that exist today would be an enumeration someone
// has to keep complete, and a seventh added later is exactly what would be missed.
const SHIPPED = join(ROOT, 'src');

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (/\.(html|css)$/.test(e.name)) out.push(full);
  }
  return out;
}

// Comments are stripped because the rule this extends does the same. An em dash in a JS
// comment passes ESLint and an em dash in a JS string does not, measured by running both
// through it, so catching an HTML comment while ignoring a JS one would apply Constraint 11
// more strictly to markup than to the source it was written for. `index.html` carries 31
// HTML comments and `styles.css` 46, so the distinction decides real lines rather than
// hypothetical ones. Replaced with a newline rather than removed so line numbers survive.
function stripComments(text, file) {
  // Every edge case tried errs towards over-reporting, which is the safe direction here: an
  // unterminated marker matches nothing and so strips nothing, and choosing the pattern by
  // extension can only leave a comment standing. The one exception is an opener inside one
  // string literal closing against a marker in a later one, which would blank the copy
  // between them. No stylesheet here holds such a string.
  const pattern = file.endsWith('.html') ? /<!--[\s\S]*?-->/g : /\/\*[\s\S]*?\*\//g;
  return text.replace(pattern, (m) => m.replace(/[^\n]/g, ' '));
}

const DASH = /[\u2013\u2014]/;

test('current shipped identity and short attribution use Recap Page', () => {
  const html = readFileSync(join(SHIPPED, 'index.html'), 'utf8');
  const manifest = JSON.parse(readFileSync(join(SHIPPED, 'manifest.webmanifest'), 'utf8'));
  const main = readFileSync(join(SHIPPED, 'js', 'main.js'), 'utf8');
  const reading = readFileSync(join(SHIPPED, 'js', 'views', 'reading.js'), 'utf8');

  assert.match(html, /<title>Recap Page<\/title>/);
  assert.match(html, /<a href="#\/home" class="brand" data-view="home" aria-label="Home">/);
  assert.match(html, /<b class="lbl">Home<\/b>/);
  assert.match(html, /<h1 id="home-h" class="home-brand"><img class="home-wordmark home-wordmark--light"[^>]+alt="" aria-hidden="true"[^>]*\/><img class="home-wordmark home-wordmark--dark"[^>]+alt="" aria-hidden="true"[^>]*\/><span class="home-brand-text">Recap Page<\/span><\/h1>/);
  assert.doesNotMatch(html, /class="home-action"|Browse\. Choose\. Read\./);
  assert.match(html, /<h1 id="order-name">Recap Page<\/h1>/);
  assert.equal(manifest.name, 'Recap Page');
  assert.equal(manifest.short_name, 'Recap');
  assert.equal([...html.matchAll(/Comic details from marvel\.emreparker\.com</g)].length, 1);
  assert.match(
    html,
    /<footer class="app-footer">\s*<a href="#\/about"[^>]*data-view="about"[^>]*>[\s\S]*Unofficial fan project\. Comic details and links only\.[\s\S]*data-marvel-copyright/,
  );
  assert.match(main, /download\('recap-page-backup\.json'/);
  assert.match(reading, /textContent = 'Recap Page'/);
});

test('the compact footer opens About with every external source credit retained', () => {
  const html = readFileSync(join(SHIPPED, 'index.html'), 'utf8');
  const footer = html.match(/<footer class="app-footer">([\s\S]*?)<\/footer>/)?.[1];
  assert.ok(footer);
  assert.equal(footer.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    'Unofficial fan project. Comic details and links only. \u00a9 MARVEL');
  assert.match(footer, /aria-description="Read full disclaimers and credits"/);
  assert.doesNotMatch(footer, /https:\/\//);
  const about = html.slice(html.indexOf('id="view-about"'), html.indexOf('<footer class="app-footer">'));
  for (const [href, label] of [
    ['https://www.comicbookherald.com/', 'Comic Book Herald'],
    ['https://comicbookreadingorders.com/', 'Comic Book Reading Orders'],
    ['https://github.com/emreparker/marvel-comics', 'emreparker/marvel-comics'],
  ]) {
    assert.ok(about.includes(`<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`), label);
  }
});

// #831 named the page Search, and #924 renamed the last links to it that still said Add comics. A
// link that opens the page says so, and its accessible name begins with what it shows. An empty
// Reading List says what to search for (owner, 2026-12-28).
test('every link in the markup that opens Search is named Search', () => {
  const html = stripComments(readFileSync(join(SHIPPED, 'index.html'), 'utf8'), 'index.html');
  const links = [...html.matchAll(/<a\b([^>]*\bdata-view="add"[^>]*)>([\s\S]*?)<\/a>/g)];
  // The narrow Navigation menu, the side menu and an empty Reading List. An empty Library offers
  // only Browse Reading Lists since 2026-12-28, because Search is always in the menu.
  assert.ok(links.length >= 3, `expected the links that open Search, found ${links.length}`);
  for (const [, attributes, inner] of links) {
    const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    assert.ok(['Search', 'Search for comics'].includes(text), `a link to Search shows ${JSON.stringify(text)}`);
    const name = /\baria-label="([^"]*)"/.exec(attributes)?.[1];
    assert.ok(name === undefined || name.startsWith(text), `its name ${JSON.stringify(name)} must begin with Search`);
  }
});

test('no en or em dash reaches the screen through markup or styling', () => {
  const files = walk(SHIPPED);
  // A walk that finds nothing would pass this test while checking nothing at all.
  assert.ok(files.length >= 6, `expected the shipped surfaces to be found, got ${files.length}`);

  const offences = [];
  for (const file of files) {
    const lines = stripComments(readFileSync(file, 'utf8'), file).split(/\r?\n/);
    lines.forEach((line, i) => {
      if (DASH.test(line)) {
        offences.push(`${relative(ROOT, file).replace(/\\/g, '/')}:${i + 1}  ${line.trim()}`);
      }
    });
  }

  assert.deepEqual(offences, [], `Constraint 11: dash in shipped copy\n${offences.join('\n')}`);
});

// Scanning what is left after the comments go means every remaining construct is in scope,
// including the ones a rule written against text nodes would forget. A CSS `content` value
// puts a glyph on screen with no text node behind it at all, and `src/styles.css` already
// ships one, so it is copy by the only test that matters: the reader sees it.
test('the sweep covers attribute values and CSS content, not just text nodes', () => {
  const cases = [
    ['page.html', '<p title="a dash \u2014 here">ok</p>'],
    ['page.html', '<p>a dash \u2014 in a text node</p>'],
    ['page.css', '.x::before { content: "a dash \u2014 here"; }'],
  ];
  for (const [file, source] of cases) {
    assert.match(stripComments(source, file), DASH, `missed a dash in ${source}`);
  }
});

test('a dash inside a comment is not shipped copy', () => {
  assert.doesNotMatch(stripComments('<!-- a dash \u2014 here -->', 'page.html'), DASH);
  assert.doesNotMatch(stripComments('/* a dash \u2014 here */', 'page.css'), DASH);
  // Stripping must not swallow the code around it, or the check above would go quiet.
  assert.match(stripComments('<!-- c -->\n<p>\u2014</p>', 'page.html'), DASH);
});
