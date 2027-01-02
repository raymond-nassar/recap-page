import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import {
  EXCLUDED, IOS_ASSET_DIR, IOS_ICON_PATH, IOS_ICON_SIZE, PHONE_FILES, iosAppIcon, iosIndex, iosLauncher,
  prepareIos, readIosCloudClient, readIosFeatures, readIosIdentity,
} from '../scripts/prepare-ios.mjs';
import { createIosBridge, validateIosExport } from '../packaging/ios/web/bridge.js';
import { ABOUT_BUILD } from '../scripts/lib/release-identity.mjs';
import { CSP } from '../server.mjs';
import { rootTokens } from '../scripts/check-spacing.mjs';
import { paletteTokenFindings } from '../scripts/check-palette.mjs';
import { execFileSync } from 'node:child_process';
import {
  assertIosAppendOnly, assertIosCloudSource, candidateIdentity, checkIosHistory, iosReservation, iosUploadRecord, reserveIosBuild,
  sealIosArtifact, validateIosLedger, verifyIosUpload,
} from '../scripts/ios-release.mjs';
import { artifactRecord, iosBuild } from '../scripts/lib/release-identity.mjs';
import { createCloudBackupView } from '../src/js/views/cloud.js';

const ROOT = new URL('../', import.meta.url);
const path = (relativePath) => fileURLToPath(new URL(relativePath, ROOT));
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const terminationTests = read('packaging/ios/RecapPageTests/TerminationTests.swift');
const presentationTests = read('packaging/ios/RecapPageUITests/PresentationUITests.swift');
const launchTests = read('packaging/ios/RecapPageUITests/LaunchUITests.swift');
const debugSupport = read('packaging/ios/RecapPage/DebugSupport.swift');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const policyUrl = 'https://raymond-nassar.github.io/recap-page/privacy.html';
const project = read('packaging/ios/RecapPage.xcodeproj/project.pbxproj');

const initialIosLedger = () => ({ schemaVersion: 1, retiredThrough: 1, reservations: [] });
const iosSource = { productVersion: '4.2.0', sourceRevision: 'a'.repeat(40), sourceTree: 'b'.repeat(40) };

test('presentation probe routes open through existing navigation or a current hash destination', async () => {
  const html = read('src/index.html');
  const start = presentationTests.indexOf('const issueSearchRoute = {');
  const end = presentationTests.indexOf('const tokenNames = ', start);
  assert.ok(start >= 0 && end > start);
  const hashes = [];
  const probe = presentationTests.slice(start, end);
  await runInNewContext(`${probe}\n(async () => {
    for (const route of [...routes, issueSearchRoute]) await openRoute(route);
  })()`, {
    document: {
      querySelector: (selector) => {
        const view = /^\[data-view="([^"]+)"\]$/.exec(selector);
        return view && html.includes(`data-view="${view[1]}"`) ? { click() {} } : null;
      },
      getElementById: (id) => (html.includes(`id="${id}"`) ? { hidden: false } : null),
    },
    location: { set hash(value) { hashes.push(value); } },
    requestAnimationFrame: (fn) => fn(),
    setTimeout,
  });
  assert.deepEqual(hashes, ['#/add-search']);
});

test('iOS allocations reject reused, skipped, invalid and exhausted build numbers', () => {
  const first = reserveIosBuild(initialIosLedger(), iosSource);
  const second = reserveIosBuild(first, iosSource);
  assert.deepEqual(second.reservations.map((entry) => entry.buildNumber), [2, 3]);
  for (const number of [1, 2, 4, '3', 1.5, 10000]) {
    const bad = structuredClone(second);
    bad.reservations[1].buildNumber = number;
    assert.throws(() => validateIosLedger(bad), /increase/);
  }
  assert.throws(() => iosReservation(first, '02'), /invalid/);
  assert.throws(() => iosReservation(first, 3), /not reserved/);
  assert.throws(() => validateIosLedger({ ...first, secret: 'not permitted' }), /fields/);
  for (const field of ['productVersion', 'sourceRevision', 'sourceTree']) {
    assert.throws(() => reserveIosBuild(first, { ...iosSource, [field]: 'invalid' }), /source/);
  }
});

test('iOS append-only ledger rejects removal, reassignment, unsealing and changed seals', () => {
  const first = reserveIosBuild(initialIosLedger(), iosSource);
  const artifact = { name: 'RecapPage.ipa', bytes: 3, sha256: 'c'.repeat(64) };
  const record = { ...candidateIdentity(first.reservations[0]), artifact };
  const sealed = sealIosArtifact(first, record);
  assertIosAppendOnly(first, sealed);
  assertIosAppendOnly(sealed, reserveIosBuild(sealed, iosSource));
  assert.throws(() => assertIosAppendOnly(first, initialIosLedger()), /removed/);
  assert.throws(() => sealIosArtifact(sealed, record), /already sealed/);
  assert.throws(() => sealIosArtifact(first, { ...record, channel: 'development' }), /source mismatch/);
  assert.throws(() => sealIosArtifact(first, { ...record, unexpected: true }), /source mismatch/);
  assert.throws(() => assertIosAppendOnly(sealed, first), /rewritten/);
  for (const field of ['sourceRevision', 'sourceTree', 'productVersion']) {
    const bad = structuredClone(first);
    bad.reservations[0][field] = field === 'productVersion' ? '4.3.0' : 'd'.repeat(40);
    assert.throws(() => assertIosAppendOnly(first, bad), /rewritten/);
  }
  for (const [field, value] of [['name', 'Other.ipa'], ['bytes', 4], ['sha256', 'd'.repeat(64)]]) {
    const bad = structuredClone(sealed);
    bad.reservations[0].artifact[field] = value;
    assert.throws(() => assertIosAppendOnly(sealed, bad), /rewritten/);
  }
  for (const name of ['../RecapPage.ipa', 'RecapPage.zip']) {
    assert.throws(() => sealIosArtifact(first, { ...record, artifact: { ...artifact, name } }), /seal/);
  }
});

test('iOS upload verification refuses an unmerged seal, changed size, same-size digest change and renamed bytes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'recap-ios-seal-'));
  try {
    const ipa = join(directory, 'RecapPage.ipa');
    await writeFile(ipa, 'abc');
    const ledger = reserveIosBuild(initialIosLedger(), iosSource);
    const record = await artifactRecord(ipa, candidateIdentity(ledger.reservations[0]));
    const sealed = sealIosArtifact(ledger, record);
    await verifyIosUpload(ipa, record, sealed);
    await assert.rejects(verifyIosUpload(ipa, record, ledger), /merged seal/);
    await writeFile(ipa, 'abd');
    await assert.rejects(verifyIosUpload(ipa, record, sealed), /bytes or filename/);
    await writeFile(ipa, 'abcd');
    await assert.rejects(verifyIosUpload(ipa, record, sealed), /bytes or filename/);
    await writeFile(ipa, 'abc');
    const renamed = join(directory, 'Other.ipa');
    await writeFile(renamed, 'abc');
    await assert.rejects(verifyIosUpload(renamed, record, sealed), /bytes or filename/);
    await assert.rejects(verifyIosUpload(ipa, { ...record, sourceRevision: 'd'.repeat(40) }, sealed), /merged seal/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('committed iOS ledger history and current append preserve prior reservations', () => {
  checkIosHistory();
});

test('iOS export preflight refuses a source without OneDrive support but leaves old uploads and history valid', async () => {
  const root = await mkdtemp(join(tmpdir(), 'recap-ios-cloud-source-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const commit = () => {
    git('add', '.');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture');
    return git('rev-parse', 'HEAD');
  };
  try {
    git('init', '-q');
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    await mkdir(join(root, 'scripts', 'lib'), { recursive: true });
    await mkdir(join(root, 'packaging', 'ios'), { recursive: true });
    await writeFile(join(root, 'package.json'), '{"version":"4.2.0"}\n');
    await writeFile(join(root, 'scripts', 'lib', 'release-identity.mjs'), 'process.env.RECAP_IOS_BUILD_NUMBER;\n');
    await writeFile(join(root, 'scripts', 'prepare-ios.mjs'), 'export const oldPreparation = true;\n');
    const ledgerPath = join(root, 'packaging', 'ios', 'build-numbers.json');
    await writeFile(ledgerPath, JSON.stringify(initialIosLedger()));
    const oldSource = commit();
    const oldEntry = { ...iosSource, sourceRevision: oldSource, sourceTree: git('rev-parse', 'HEAD^{tree}') };
    await writeFile(ledgerPath, JSON.stringify(reserveIosBuild(initialIosLedger(), oldEntry)));
    commit();
    await writeFile(join(root, 'scripts', 'prepare-ios.mjs'), read('scripts/prepare-ios.mjs'));
    const capable = commit();
    git('update-ref', 'refs/remotes/origin/main', capable);
    assert.throws(() => assertIosCloudSource(oldEntry, 'export', { root }), /predates iOS OneDrive configuration/);
    assert.doesNotThrow(() => assertIosCloudSource(oldEntry, 'upload', { root }));
    assert.doesNotThrow(() => assertIosCloudSource({ ...oldEntry, sourceRevision: capable }, 'export', { root }));
    assert.doesNotThrow(() => checkIosHistory({ root }));
    const release = read('scripts/ios-release.mjs');
    const preflight = release.slice(release.indexOf('async function preflight()'), release.indexOf('function run('));
    assert.match(preflight, /assertMainSource\(entry\);\s*assertIosCloudSource\(entry, env\.IOS_MODE\);/);
    assert.ok(preflight.indexOf('assertIosCloudSource(') < preflight.indexOf('env.GITHUB_OUTPUT'),
      'source capability is checked before the job can offer approval');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('iOS upload receipts retain the seal and report upload plus exactly 90 days as an estimated expiry', () => {
  const entry = reserveIosBuild(initialIosLedger(), iosSource).reservations[0];
  const record = { ...candidateIdentity(entry),
    artifact: { name: 'RecapPage.ipa', bytes: 3, sha256: 'c'.repeat(64) } };
  const now = new Date('2026-10-29T08:00:00.000Z');
  const receipt = iosUploadRecord(record, '123', '124', now);
  assert.deepEqual(receipt, { ...record, exportRun: '123', uploadRun: '124',
    uploadedAt: '2026-10-29T08:00:00.000Z', expiresAt: '2027-01-27T08:00:00.000Z',
    expiryBasis: 'Upload plus 90 days; confirm the actual expiration in TestFlight after processing.' });
  assert.equal(new Date(receipt.expiresAt) - new Date(receipt.uploadedAt), 90 * 24 * 60 * 60 * 1000);
  assert.throws(() => iosUploadRecord(record, '../123', '124', now), /run identity/);
});

test('iOS history refuses rewriting a reservation even when the working ledger looks valid', async () => {
  const root = await mkdtemp(join(tmpdir(), 'recap-ios-history-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const ledgerPath = join(root, 'packaging', 'ios', 'build-numbers.json');
  const commit = () => {
    git('add', '.');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  };
  try {
    git('init', '-q');
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    await mkdir(join(root, 'packaging', 'ios'), { recursive: true });
    await mkdir(join(root, 'scripts', 'lib'), { recursive: true });
    await writeFile(join(root, 'package.json'), '{"version":"4.2.0"}\n');
    await writeFile(join(root, 'scripts', 'lib', 'release-identity.mjs'), 'process.env.RECAP_IOS_BUILD_NUMBER;\n');
    await writeFile(ledgerPath, JSON.stringify(initialIosLedger()));
    commit();
    const source = { productVersion: '4.2.0', sourceRevision: git('rev-parse', 'HEAD'),
      sourceTree: git('rev-parse', 'HEAD^{tree}') };
    const first = reserveIosBuild(initialIosLedger(), source);
    await writeFile(ledgerPath, JSON.stringify(first));
    commit();
    checkIosHistory({ root });
    await writeFile(ledgerPath, JSON.stringify(initialIosLedger()));
    assert.throws(() => checkIosHistory({ root }), /removed/);
    // A later valid-looking ledger cannot erase the earlier committed removal.
    commit();
    await writeFile(ledgerPath, JSON.stringify(first));
    commit();
    assert.throws(() => checkIosHistory({ root }), /removed/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('iOS history accepts a branch that merges main but still refuses a branch reservation that precedes its source', async () => {
  const root = await mkdtemp(join(tmpdir(), 'recap-ios-merge-main-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const ledgerPath = join(root, 'packaging', 'ios', 'build-numbers.json');
  const commit = (message) => {
    git('add', '.');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', message);
    return git('rev-parse', 'HEAD');
  };
  const sourceAt = (revision) => ({ productVersion: '4.2.0', sourceRevision: revision,
    sourceTree: git('rev-parse', `${revision}^{tree}`) });
  try {
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    await mkdir(join(root, 'packaging', 'ios'), { recursive: true });
    await mkdir(join(root, 'scripts', 'lib'), { recursive: true });
    await writeFile(join(root, 'package.json'), '{"version":"4.2.0"}\n');
    await writeFile(join(root, 'scripts', 'lib', 'release-identity.mjs'), 'process.env.RECAP_IOS_BUILD_NUMBER;\n');
    await writeFile(ledgerPath, JSON.stringify(initialIosLedger()));
    commit('Ledger');
    git('checkout', '-q', '-b', 'feature');
    await writeFile(join(root, 'feature.txt'), 'feature\n');
    commit('Feature work');
    // Main reserves a commit the branch does not contain, landed the way main lands one: first
    // parent after the source.
    git('checkout', '-q', 'main');
    await writeFile(join(root, 'main.txt'), 'main work\n');
    const mainWork = commit('Main work');
    await writeFile(ledgerPath, JSON.stringify(reserveIosBuild(initialIosLedger(), sourceAt(mainWork))));
    commit('Reserve');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    checkIosHistory({ root });
    git('checkout', '-q', 'feature');
    git('-c', 'commit.gpgsign=false', 'merge', '-q', '--no-ff', '-m', 'Merge main', 'main');
    assert.doesNotThrow(() => checkIosHistory({ root }), 'merging main does not re-judge main\'s reservations');

    // Main moves on; the branch, without merging that, reserves the newer main commit.
    git('checkout', '-q', 'main');
    await writeFile(join(root, 'later.txt'), 'later\n');
    const later = commit('Later main');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-q', 'feature');
    const ledger = validateIosLedger(JSON.parse(await readFile(ledgerPath, 'utf8')));
    await writeFile(ledgerPath, JSON.stringify(reserveIosBuild(ledger, sourceAt(later))));
    commit('Reserve ahead of the source');
    assert.throws(() => checkIosHistory({ root }), /merge-base --is-ancestor/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('iOS reservation CLI refuses pre-tooling sources, checks main membership and preserves existing locks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'recap-ios-reserve-'));
  const ledger = join(root, 'ledger.json');
  const repo = join(root, 'repo');
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
  const commit = () => {
    git('add', '.');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    return git('rev-parse', 'HEAD');
  };
  // A copy of the CLI resolves its repository root from its own location, so it reserves fixture commits.
  const execute = (...args) => execFileSync(process.execPath, [join(repo, 'scripts', 'ios-release.mjs'), ...args],
    { encoding: 'utf8', env: { ...process.env, RECAP_IOS_LEDGER: ledger }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await mkdir(join(repo, 'scripts', 'lib'), { recursive: true });
    git('init', '-q');
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    await writeFile(join(repo, 'package.json'), '{"version":"4.2.0"}\n');
    await writeFile(join(repo, 'scripts', 'lib', 'release-identity.mjs'), read('scripts/lib/release-identity.mjs'));
    await writeFile(join(repo, 'scripts', 'ios-release.mjs'), read('scripts/ios-release.mjs'));
    // Before the ledger lands, the source's own preparation cannot stamp a reserved identity.
    const preTooling = commit();
    await writeFile(ledger, JSON.stringify(initialIosLedger()));
    assert.throws(() => execute('reserve', preTooling), /predates iOS reservation support/);
    assert.deepEqual(JSON.parse(await readFile(ledger, 'utf8')), initialIosLedger());
    await mkdir(join(repo, 'packaging', 'ios'), { recursive: true });
    await writeFile(join(repo, 'packaging', 'ios', 'build-numbers.json'), JSON.stringify(initialIosLedger()));
    const main = commit();
    await writeFile(`${ledger}.lock`, 'fixture');
    assert.throws(() => execute('reserve', main), /EEXIST/);
    assert.equal(await readFile(`${ledger}.lock`, 'utf8'), 'fixture');
    assert.deepEqual(JSON.parse(await readFile(ledger, 'utf8')), initialIosLedger());
    await rm(`${ledger}.lock`);
    execute('reserve', main);
    execute('reserve', main);
    const reserved = validateIosLedger(JSON.parse(await readFile(ledger, 'utf8')));
    assert.deepEqual(reserved.reservations.map((item) => item.buildNumber), [2, 3]);
    assert.ok(reserved.reservations.every((item) => item.sourceRevision === main));
    await assert.rejects(readFile(`${ledger}.lock`), { code: 'ENOENT' });
    await assert.rejects(readFile(`${ledger}.next`), { code: 'ENOENT' });
    assert.throws(() => execute('reserve', main.slice(0, 8)), /Usage/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('iOS history refuses a committed reservation whose source predates reservation support', async () => {
  const root = await mkdtemp(join(tmpdir(), 'recap-ios-pretooling-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const ledgerPath = join(root, 'packaging', 'ios', 'build-numbers.json');
  const commit = () => {
    git('add', '.');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  };
  try {
    git('init', '-q');
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    // The shape of a main commit before the tooling: a version, an old iosBuild and no ledger.
    await mkdir(join(root, 'scripts', 'lib'), { recursive: true });
    await writeFile(join(root, 'package.json'), '{"version":"4.2.0"}\n');
    await writeFile(join(root, 'scripts', 'lib', 'release-identity.mjs'), 'export const iosBuild = 1;\n');
    commit();
    const source = { productVersion: '4.2.0', sourceRevision: git('rev-parse', 'HEAD'),
      sourceTree: git('rev-parse', 'HEAD^{tree}') };
    await mkdir(join(root, 'packaging', 'ios'), { recursive: true });
    await writeFile(ledgerPath, JSON.stringify(reserveIosBuild(initialIosLedger(), source)));
    assert.throws(() => checkIosHistory({ root }), /predates iOS reservation support/);
    commit();
    assert.throws(() => checkIosHistory({ root }), /predates iOS reservation support/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('reserved iOS preparation identity requires matching clean source and an unsealed reservation', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'recap-ios-source-'));
  const ledgerPath = join(directory, 'ledger.json');
  const root = join(directory, 'source');
  await mkdir(root);
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  try {
    git('init', '-q');
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    await writeFile(join(root, 'package.json'), '{"version":"4.2.0"}\n');
    git('add', 'package.json');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture');
    const source = { productVersion: '4.2.0', sourceRevision: git('rev-parse', 'HEAD'),
      sourceTree: git('rev-parse', 'HEAD^{tree}') };
    const ledger = reserveIosBuild(initialIosLedger(), source);
    await writeFile(ledgerPath, JSON.stringify(ledger));
    const built = await iosBuild({ root, number: '2', ledgerPath });
    assert.equal(built.buildNumber, 2);
    assert.deepEqual(built.identity, candidateIdentity(ledger.reservations[0]));
    for (const changed of [
      { ...ledger.reservations[0], sourceRevision: 'c'.repeat(40) },
      { ...ledger.reservations[0], sourceTree: 'c'.repeat(40) },
      { ...ledger.reservations[0], productVersion: '4.3.0' },
      { ...ledger.reservations[0], artifact: { name: 'a.ipa', bytes: 1, sha256: 'c'.repeat(64) } },
    ]) {
      await writeFile(ledgerPath, JSON.stringify({ ...ledger, reservations: [changed] }));
      await assert.rejects(iosBuild({ root, number: '2', ledgerPath }), /sealed or does not match/);
    }
    await writeFile(ledgerPath, JSON.stringify(ledger));
    await writeFile(join(root, 'package.json'), '{"version":"4.2.0","modified":true}');
    await assert.rejects(iosBuild({ root, number: '2', ledgerPath }), /clean source/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

let scratch;
let output;
let prepared;
let desktop;

async function filesUnder(directory, prefix = '') {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...await filesUnder(join(directory, entry.name), path));
    else found.push(path);
  }
  return found.sort();
}

// The app target is a synchronized folder group with no list of files of its own, so a Swift file
// added to its folder is compiled into the app with no project edit. The checks that read the app's
// code walk the same folder for the same reason. Each use asserts the walk found the files it names,
// so a walk that comes back empty fails instead of passing with nothing read.
const appSources = (await filesUnder(path('packaging/ios/RecapPage')))
  .filter((file) => file.endsWith('.swift'))
  .map((file) => ({ name: file.slice(0, -'.swift'.length), text: read(`packaging/ios/RecapPage/${file}`) }));

function appSwift() {
  assert.ok(appSources.some(({ name }) => name === 'DebugSupport'), 'the walk of the app folder found DebugSupport.swift');
  return appSources;
}

function appSource(name) {
  const source = appSwift().find((file) => file.name === name);
  assert.ok(source, `the walk of the app folder found ${name}.swift`);
  return source.text;
}

function prose(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

function yourData(html) {
  const match = html.match(/<h3>Your data<\/h3>([\s\S]*?)<h3>This build<\/h3>/);
  assert.ok(match, 'About must retain its Your data section');
  return match[1];
}

// Each build configuration's settings, by the configuration's object id.
function configurations(text) {
  const result = new Map();
  for (const match of text.matchAll(/([0-9A-F]{24}) \/\* (\w+) \*\/ = \{\s*isa = XCBuildConfiguration;\s*buildSettings = \{([\s\S]*?)\n\s*\};\s*name = (\w+);/g)) {
    result.set(match[1], { name: match[4], settings: match[3] });
  }
  return result;
}

function targetConfigurations(text, target) {
  const list = new RegExp(`/\\* Build configuration list for PBXNativeTarget "${target}" \\*/ = \\{[\\s\\S]*?buildConfigurations = \\(([\\s\\S]*?)\\);`).exec(text);
  assert.ok(list, `the project lists configurations for ${target}`);
  const all = configurations(text);
  return [...list[1].matchAll(/([0-9A-F]{24})/g)].map(([id]) => all.get(id));
}

const setting = (settings, name) => new RegExp(`\\b${name} = ("[^"]*"|[^;]+);`).exec(settings)?.[1].replace(/^"|"$/g, '');

before(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'recap-ios-assets-'));
  output = join(scratch, 'web');
  const featuresPath = join(scratch, 'icloud-off.json');
  await writeFile(featuresPath, JSON.stringify({ schemaVersion: 1, iCloudBackup: false }));
  prepared = await prepareIos(output, { featuresPath });
  desktop = await readFile(new URL('src/index.html', ROOT), 'utf8');
});

after(async () => {
  if (scratch) await rm(scratch, { recursive: true, force: true });
});

test('iOS preparation leaves out Android exclusions and the unused sign-in logos, copying the rest exactly', async () => {
  const android = /const EXCLUDED = new Set\(\[([^\]]+)\]\)/.exec(read('scripts/prepare-android.mjs'))?.[1];
  assert.ok(android, 'the Android exclusions are still a literal set');
  assert.deepEqual([...EXCLUDED].sort(), [...android.matchAll(/'([^']+)'/g)].map((match) => match[1])
    .concat('brands/ms-symbollockup_mssymbol_19.svg', 'brands/g-logo.png').sort());
  assert.equal(EXCLUDED.length, 7);
  const shared = await filesUnder(path('src'));
  const generated = new Set(await filesUnder(output));
  for (const path of shared) {
    if (EXCLUDED.includes(path)) {
      assert.ok(!generated.has(path), `${path} is left out`);
      continue;
    }
    assert.ok(generated.has(path), `${path} is bundled`);
    if (path === 'index.html' || path === 'open.html') continue;
    assert.deepEqual(await readFile(join(output, path)), await readFile(new URL(`src/${path}`, ROOT)), path);
  }
  for (const name of PHONE_FILES) {
    assert.deepEqual(await readFile(join(output, 'mobile', name)), await readFile(new URL(`packaging/android/web/${name}`, ROOT)), name);
  }
  for (const name of await readdir(new URL('packaging/ios/web', ROOT))) {
    assert.deepEqual(await readFile(join(output, 'ios', name)), await readFile(new URL(`packaging/ios/web/${name}`, ROOT)), name);
  }
});

// The element's range, or an empty range when the platform removes it.
function elementById(html, id) {
  const open = new RegExp(`<(\\w+)\\b[^>]*\\bid="${id}"`).exec(html);
  if (!open) return [0, 0];
  const tags = new RegExp(`<(/?)${open[1]}\\b[^>]*>`, 'g');
  tags.lastIndex = open.index;
  let depth = 0;
  for (let tag; (tag = tags.exec(html));) {
    depth += tag[1] ? -1 : 1;
    if (depth === 0) return [open.index, tags.lastIndex];
  }
  assert.fail(`#${id} is closed`);
}

test('the iOS page names Google only inside the cloud backup card, which offers it only on Windows and Android', async () => {
  const google = /\bGoogle(?: Drive)?\b/;
  assert.match('Sign in with Google', google);
  const page = (await readFile(join(output, 'index.html'), 'utf8')).replace(/<!--[\s\S]*?-->/g, ' ');
  const [start, end] = elementById(page, 'cloud-backup');
  for (const { index } of page.matchAll(new RegExp(google.source, 'g'))) {
    assert.ok(index > start && index < end, `"Google" at offset ${index} is outside the cloud backup card`);
  }
  assert.doesNotMatch(page.slice(0, start) + page.slice(end), /g-logo\.png/);
  assert.doesNotMatch(await readFile(join(output, 'open.html'), 'utf8'), google);
});

test('the iOS manifest lists every bundled file once with its exact digest', async () => {
  const listed = prepared.manifest.files.map(({ path }) => path);
  assert.equal(new Set(listed).size, listed.length);
  for (const name of ['data/collectedEditionCatalog.js', 'data/collectedEditionEvidence.js',
    'js/lib/collectedEditions.js', 'js/views/shared/collected-editions.js',
    'data/universeCatalog.js', 'js/lib/universeSchema.js', 'js/lib/universes.js',
    'data/marvelComicsAppLinks.js', 'data/marvelComicsAppMuIssues.js', 'js/lib/marvelComicsApp.js', 'js/lib/marvelComicsAppUrl.js',
    'data/comicVineCovers.js', 'js/lib/comicVineCover.js']) {
    assert.ok(listed.includes(name), name);
    assert.deepEqual(await readFile(join(output, name)), await readFile(new URL(`../src/${name}`, import.meta.url)), name);
  }
  const onDisk = (await filesUnder(output)).filter((path) => !['ios-assets.json', '.recap-ios-assets'].includes(path));
  assert.deepEqual([...listed].sort(), onDisk);
  for (const entry of prepared.manifest.files) {
    assert.equal(entry.sha256, sha256(await readFile(join(output, entry.path))), entry.path);
    // The native policy serves only plain paths, so a bundled name it would refuse is a broken page.
    assert.match(`/${entry.path}`, /^\/[A-Za-z0-9_./-]+$/, entry.path);
  }
  assert.equal(prepared.manifest.build.platform, 'ios');
});

test('an explicitly off iOS preview removes the iCloud card and does not install its adapter', async () => {
  const paths = await filesUnder(output);
  assert.ok(!paths.some((name) => /^ios\/(?:cloud\.js|icloudTransport\.js)$/.test(name)));
  assert.ok(!prepared.manifest.files.some(({ path }) => /^ios\/(?:cloud\.js|icloudTransport\.js)$/.test(path)));
  const entry = await readFile(join(output, 'ios', 'app.js'), 'utf8');
  assert.doesNotMatch(entry, /import\s+['"]\.\/cloud\.js['"]/);
  const page = await readFile(join(output, 'index.html'), 'utf8');
  assert.doesNotMatch(page, /id="cloud-backup"|btn-cloud-sign-in|btn-cloud-connect-icloud|Sign in with (Microsoft|Google)/);
});

test('the default iCloud build keeps only its own action, truthful storage copy and an ordered installer', async () => {
  assert.deepEqual(JSON.parse(read('packaging/ios/features.json')), { schemaVersion: 1, iCloudBackup: true });
  const preview = join(scratch, 'icloud-web');
  const result = await prepareIos(preview);
  const page = await readFile(join(preview, 'index.html'), 'utf8');
  assert.match(page, /id="cloud-backup" hidden/);
  assert.match(page, /id="btn-cloud-connect-icloud"[^>]*>Connect iCloud<\/button>/);
  assert.doesNotMatch(page, /btn-cloud-sign-in|Sign in with (Microsoft|Google)|OneDrive|Google Drive|recycle bin|Windows account/);
  assert.match(page, /Back up this device automatically/);
  assert.match(page, /older backups are deleted only after a newer backup has uploaded/);
  assert.match(page, /only if you turn on cloud backup/);
  const entry = await readFile(join(preview, 'ios', 'app.js'), 'utf8');
  assert.equal(entry, `import './cloud.js';\n${read('packaging/ios/web/app.js')}`);
  for (const name of ['cloud.js', 'icloudTransport.js']) {
    assert.deepEqual(await readFile(join(preview, 'ios', name)), await readFile(new URL(`packaging/ios/icloud-web/${name}`, ROOT)));
    assert.ok(result.manifest.files.some((item) => item.path === `ios/${name}`));
  }
  for (const asset of result.manifest.files) {
    assert.equal(asset.sha256, sha256(await readFile(join(preview, asset.path))), asset.path);
  }
  assert.equal(read('packaging/ios/RecapPage.xcodeproj/project.pbxproj'), project);
});

test('the prepared iCloud-only page wires through the main entry and connects without the removed sign-in buttons', async () => {
  const featuresPath = join(scratch, 'icloud-wiring.json');
  await writeFile(featuresPath, JSON.stringify({ schemaVersion: 1, iCloudBackup: true }));
  const preview = join(scratch, 'icloud-wiring-web');
  await prepareIos(preview, { featuresPath });
  const page = await readFile(join(preview, 'index.html'), 'utf8');
  const nodes = new Map([...page.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, {
    hidden: false, listeners: new Map(),
    addEventListener(type, action) { this.listeners.set(type, action); },
  }]));
  const entry = await readFile(join(preview, 'js', 'main.js'), 'utf8');
  const mapping = /const cloudBackupView = createCloudBackupView\(\{[\s\S]*?elements: \(\) => \(\{([\s\S]*?)\}\)/.exec(entry)?.[1];
  assert.ok(mapping, 'exercise the main entry point\'s own element mapping');
  const elements = () => Object.fromEntries([...mapping.matchAll(/(\w+): \$\('#([^']+)'\)/g)]
    .map(([, key, id]) => [key, nodes.get(id) ?? null]));
  assert.equal(elements().signIn, null);
  assert.equal(elements().signInGoogle, null);
  assert.ok(elements().connectICloud);
  const connected = [];
  const view = createCloudBackupView({
    elements, getModel: () => ({ shown: false }),
    onConnect: async (provider) => { connected.push(provider); },
  });
  view.wire();
  elements().connectICloud.listeners.get('click')();
  await Promise.resolve();
  assert.deepEqual(connected, ['icloud']);
});

test('a release-configured iOS build offers OneDrive beside iCloud, and only it carries the client identifier', async () => {
  const clientId = 'fixture-client-1113';
  const client = (providers) => JSON.stringify({ format: 'recap-page-cloud-client', version: 1, providers });
  const clientPath = join(scratch, 'ios-cloud-client.json');
  await writeFile(clientPath, client({ onedrive: { clientId, authority: 'consumers' } }));
  assert.equal(await readIosCloudClient(clientPath), clientId);
  assert.equal(await readIosCloudClient(undefined), null);
  assert.equal(await readIosCloudClient(''), null);
  await assert.rejects(readIosCloudClient('relative.json'), /absolute path/);
  await assert.rejects(readIosCloudClient(join(scratch, 'absent-client.json')), /could not be read/);
  const invalid = join(scratch, 'ios-cloud-client-invalid.json');
  for (const providers of [{ onedrive: { clientId, authority: 'common' } }, { onedrive: { clientId: ' ', authority: 'consumers' } }]) {
    await writeFile(invalid, client(providers));
    await assert.rejects(readIosCloudClient(invalid), (error) => !String(error.message).includes(clientId));
  }

  const preview = join(scratch, 'onedrive-web');
  const result = await prepareIos(preview, { cloudClientPath: clientPath });
  const config = JSON.parse(await readFile(join(preview, 'ios-config.json'), 'utf8'));
  assert.equal(config.oneDriveClientId, clientId);
  const page = await readFile(join(preview, 'index.html'), 'utf8');
  assert.match(page, /id="btn-cloud-sign-in"[^>]*>[\s\S]*?Sign in with Microsoft<\/button>/);
  assert.match(page, /id="btn-cloud-connect-icloud"[^>]*>Connect iCloud<\/button>/);
  assert.doesNotMatch(page, /btn-cloud-sign-in-google|Sign in with Google|g-logo\.png/);
  assert.match(page, /your own iCloud or OneDrive/);
  assert.match(page, /OneDrive keeps deleted ones in its recycle bin/);
  assert.match(page, /Recap Page's own folder in your OneDrive, the only part of it the app can reach/);
  assert.doesNotMatch(page, /Windows account|every browser profile/);
  assert.ok(result.manifest.files.some(({ path }) => path === 'brands/ms-symbollockup_mssymbol_19.svg'));
  assert.ok(!result.manifest.files.some(({ path }) => path === 'brands/g-logo.png'));

  // An ordinary build, the one every pull request and CI run makes, names no client and offers iCloud alone.
  const ordinary = join(scratch, 'ordinary-web');
  await prepareIos(ordinary, { cloudClientPath: undefined });
  assert.equal(JSON.parse(await readFile(join(ordinary, 'ios-config.json'), 'utf8')).oneDriveClientId, undefined);
  assert.doesNotMatch(await readFile(join(ordinary, 'index.html'), 'utf8'), /OneDrive|Sign in with Microsoft/);

  // OneDrive is a choice inside the cloud card, so it cannot ride a build that removed the card.
  const offPath = join(scratch, 'onedrive-icloud-off.json');
  await writeFile(offPath, JSON.stringify({ schemaVersion: 1, iCloudBackup: false }));
  await assert.rejects(prepareIos(join(scratch, 'onedrive-off-web'), { featuresPath: offPath, cloudClientPath: clientPath }),
    /rides the cloud backup build/);
  await writeFile(invalid, client({ onedrive: { clientId, authority: 'consumers' }, googledrive: { clientId, redirectUri: 'x' } }));
  await assert.rejects(prepareIos(join(scratch, 'onedrive-invalid-web'), { cloudClientPath: invalid }));
});

test('iOS feature configuration fails closed and preview overrides cannot enter a reserved release', async () => {
  const featuresPath = join(scratch, 'invalid-features.json');
  for (const invalid of [null, [], {}, { schemaVersion: 2, iCloudBackup: false },
    { schemaVersion: 1, iCloudBackup: 'true' }, { schemaVersion: 1, iCloudBackup: false, extra: true }]) {
    await writeFile(featuresPath, JSON.stringify(invalid));
    await assert.rejects(readIosFeatures(featuresPath), /unexpected fields/);
  }
  await writeFile(featuresPath, '{');
  await assert.rejects(readIosFeatures(featuresPath), SyntaxError);
  await assert.rejects(readIosFeatures(join(scratch, 'absent-features.json')), { code: 'ENOENT' });
  await writeFile(featuresPath, JSON.stringify({ schemaVersion: 1, iCloudBackup: true }));
  const previous = process.env.RECAP_IOS_BUILD_NUMBER;
  try {
    process.env.RECAP_IOS_BUILD_NUMBER = '6';
    await assert.rejects(prepareIos(join(scratch, 'release-preview'), { featuresPath }), /cannot be used for a reserved release/);
  } finally {
    if (previous === undefined) delete process.env.RECAP_IOS_BUILD_NUMBER;
    else process.env.RECAP_IOS_BUILD_NUMBER = previous;
  }
});

test('the generated Read launcher stylesheet is linked, hashed and served by the iOS app', async () => {
  const launcher = await readFile(join(output, 'open.html'), 'utf8');
  for (const copy of [
    '<title>Opening your comic - Recap Page</title>',
    '<h1 id="h">Opening your comic</h1>',
    '<p id="p" role="status" aria-live="polite" aria-atomic="true">One moment.</p>',
  ]) assert.ok(launcher.includes(copy), `iOS launcher must include ${copy}`);
  const sharedLink = launcher.indexOf('<link rel="stylesheet" href="./open.css" />');
  const iosLink = launcher.indexOf('<link rel="stylesheet" href="./ios/launcher.css" />');
  assert.ok(sharedLink >= 0 && iosLink > sharedLink, 'the iOS launcher overlay follows open.css');
  assert.equal(launcher.split('href="./ios/launcher.css"').length, 2, 'the overlay is linked once');

  const stylesheetPath = 'ios/launcher.css';
  const stylesheet = await readFile(join(output, stylesheetPath));
  assert.deepEqual(stylesheet, await readFile(new URL('packaging/ios/web/launcher.css', ROOT)));
  const entry = prepared.manifest.files.find(({ path }) => path === stylesheetPath);
  assert.ok(entry, 'the manifest allowlists the linked launcher stylesheet');
  assert.equal(entry.sha256, sha256(stylesheet), 'the manifest digest matches the generated stylesheet');
  assert.equal(entry.source, 'packaging/ios/web/launcher.css');

  assert.match(appSource('AppAssets'), /paths = Set\(manifest\.files\.map\(\\\.path\)\)/);
  const responder = appSource('AssetResponder');
  assert.match(responder, /assets\.paths\.contains\(path\)/);
  assert.match(responder, /Data\(contentsOf: assets\.root\.appendingPathComponent\(path\)/);
  assert.match(responder, /case "css": return "text\/css; charset=utf-8"/);
  assert.match(appSource('AppSchemeHandler'), /responder\.reply\(to: request\.url, method: request\.httpMethod\)/);
});

test('iOS native configuration is excluded from served paths even when the manifest lists it', () => {
  assert.match(appSource('AppAssets'), /paths = Set\(manifest\.files\.map\(\\\.path\)\)\.subtracting\(\["ios-config\.json"\]\)/);
  assert.match(appSource('AssetResponder'), /guard assets\.paths\.contains\(path\)/);
  const native = read('packaging/ios/RecapPageTests/AssetResponderTests.swift');
  assert.match(native, /func testNativeConfigurationIsNeverServed/);
  assert.match(native, /XCTAssertEqual\(responder\.reply[\s\S]*?statusCode, 404\)/);
});

test('iOS OneDrive claims the callback and cancels expiry before exchanging its code', () => {
  const source = appSource('OneDriveBackupHandler');
  const callback = source.slice(source.indexOf('private func signInReturned('), source.indexOf('private func finishSignIn('));
  assert.match(callback, /current\.epoch == attempt, !current\.claimed/);
  assert.match(callback, /case \.code\(let code\):\s*signIn\?\.claimed = true\s*signInTimer\?\.cancel\(\)\s*signInTimer = nil\s*Task \{ await self\.finishSignIn/);
  const native = read('packaging/ios/RecapPageTests/OneDriveBackupTests.swift');
  assert.match(native, /func testAClaimedCallbackSurvivesExpiryDuringTokenExchange/);
});

test('iOS OneDrive reads an answer at its redirect with the slash Microsoft adds, and at no other address', () => {
  const source = appSource('OneDriveAuthorization');
  const check = source.slice(source.indexOf('func answer('), source.indexOf('var params'));
  assert.match(check, /given == expected \|\| given == expected \+ "\/" else \{ return nil \}/);
  const native = read('packaging/ios/RecapPageTests/OneDriveBackupTests.swift');
  assert.match(native, /func testMicrosoftsSlashedAnswerConnects/);
  assert.match(native, /XCTAssertNil\(authorization\.answer\("\\\(redirect\)\/x\?code=abc&state=\\\(state\)"\)\)/);
  assert.match(native, /XCTAssertNil\(authorization\.answer\("\\\(redirect\)x\?code=abc&state=\\\(state\)"\)\)/);
});

test('the iOS page loads the phone layer and the iOS overlay after the shared styles, at the cover viewport', async () => {
  const page = await readFile(join(output, 'index.html'), 'utf8');
  assert.equal(page.split('viewport-fit=cover').length, 2);
  const styles = page.indexOf('href="./styles.css"');
  const phone = page.indexOf('href="./mobile/mobile.css"');
  const overlay = page.indexOf('href="./ios/ios.css"');
  assert.ok(styles > 0 && styles < phone && phone < overlay, 'shared styles, then the phone layer, then the overlay');
  assert.equal(page.split('<script type="module" src="./ios/app.js"></script>').length, 2);
  assert.doesNotMatch(page, /src="\.\/js\/app\.js"/);
  assert.doesNotMatch(desktop, /ios\/(?:ios\.css|app\.js)|viewport-fit/);
  const launcher = await readFile(join(output, 'open.html'), 'utf8');
  assert.equal(launcher.split('viewport-fit=cover').length, 2);
  const sharedLauncherStyles = launcher.indexOf('href="./open.css"');
  const iosLauncherStyles = launcher.indexOf('href="./ios/launcher.css"');
  assert.ok(sharedLauncherStyles > 0 && sharedLauncherStyles < iosLauncherStyles,
    'the iOS launcher overlay follows the shared launcher stylesheet');
  assert.equal(launcher.split('<link rel="stylesheet" href="./ios/launcher.css" />').length, 2);
  assert.match(launcher, /<script type="module" src="\.\/open\.js"><\/script>/);
  const launcherCss = read('packaging/ios/web/launcher.css');
  assert.deepEqual(paletteTokenFindings('packaging/ios/web/launcher.css', launcherCss), []);
  assert.match(launcherCss, /#fallback,\s*#return\s*\{[^}]*display:\s*flex;[^}]*width:\s*fit-content;[^}]*min-width:\s*var\(--target-touch,\s*48px\);[^}]*min-height:\s*var\(--target-touch,\s*48px\);[^}]*padding:\s*12px 8px;/s);
  assert.equal(rootTokens(read('src/styles.css')).get('--target-touch'), '48px');
  const iosCss = read('packaging/ios/web/ios.css');
  assert.match(iosCss, /:root\s+\.skip-link\s*\{[^}]*display:\s*inline-flex;[^}]*min-width:\s*var\(--target\);[^}]*min-height:\s*var\(--target\);/s);
  assert.match(iosCss, /:root\s+\.skip-link\s*\{[^}]*position:\s*fixed;[^}]*left:\s*0;[^}]*top:\s*0;[^}]*opacity:\s*0;[^}]*pointer-events:\s*none;/s);
  assert.match(iosCss, /\.skip-link:focus\s*\{[^}]*opacity:\s*1;[^}]*pointer-events:\s*auto;/s);
  const entry = await readFile(join(output, 'ios', 'app.js'), 'utf8');
  for (const match of entry.matchAll(/^import .* from '(\.\.\/[^']+)';$/gm)) {
    await assert.doesNotReject(readFile(join(output, 'ios', match[1])), `generated iOS import must resolve: ${match[1]}`);
  }
  assert.match(entry, /wireMobileUi\(\{ arrivalHeading \}\)/);
  assert.match(entry, /\['preview-offline', 'preview-offline-status'\]/);
  // The flag the shell sets before any page script runs after an ending is the one the page reads.
  assert.match(entry, /^if \(window\.recapIosRestarted === true\) \{$/m);
  assert.match(read('packaging/ios/RecapPage/WebViewController.swift'),
    /source: "window\.recapIosRestarted = true;", injectionTime: \.atDocumentStart, forMainFrameOnly: true/);
});

test('iOS About and its build report name an unreserved development build', async () => {
  const build = JSON.parse(await readFile(join(output, 'build-info.json'), 'utf8'));
  assert.equal(build.platform, 'ios');
  assert.equal(build.channel, 'development');
  assert.equal(build.packageVersion, 1);
  const page = await readFile(join(output, 'index.html'), 'utf8');
  assert.ok(page.includes(`ios 1; development; source ${build.sourceRevision}`));
  assert.ok(desktop.includes(ABOUT_BUILD));
});

test('iOS About states private app storage, device backups and what the requests carry', async () => {
  const page = await readFile(join(output, 'index.html'), 'utf8');
  const text = prose(yourData(page));
  assert.match(page, /<html lang="en" data-platform="ios">/);
  assert.match(text, /private storage inside this app on your iPhone or iPad/);
  assert.ok(text.includes('Your lists, progress and notes live in private storage inside this app on your iPhone or iPad, separate from Safari and from any desktop browser.'));
  assert.doesNotMatch(text, /Android|OneDrive|Microsoft/i);
  assert.match(text, /Deleting the app removes its private storage/);
  assert.match(page, /Your reading progress is saved privately in this app/);
  assert.doesNotMatch(page, /Your reading progress lives in this browser|Everything you save lives in this browser/);
  const blocked = page.match(/<section id="blocked-banner"[\s\S]*?<\/section>/)?.[0];
  assert.ok(blocked);
  assert.match(prose(blocked), /recovery copy cannot be kept in this app/);
  assert.doesNotMatch(prose(blocked), /browser/i);
  assert.match(text, /no account/i);
  assert.match(text, /no analytics or tracking/i);
  assert.match(text, /automatic service requests do not upload your saved lists, progress or notes/i);
  assert.match(text, /Backups of this device to iCloud or to a computer include this app's saved data/);
  assert.ok(text.includes('Deleting the app removes its private storage, and iOS can also clear it when the device is very low on storage, so export and keep a backup outside the app first.'));
  assert.ok(text.includes("An export gives the place you choose the file's contents, which can include progress and notes. Deleting the app does not remove exported files."));
  assert.ok(text.includes('If you test this app through TestFlight, Apple shares some information with the developer: crash reports, usage information such as your device model and how often you open the app, and any feedback you send. If you were invited by email, it can include your name and email address.'));
  assert.doesNotMatch(text, /progress and your notes are never sent anywhere/i);
  const sharedLinks = [...yourData(desktop).matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.equal(sharedLinks.length, 1, 'the shared web app has one explicit policy destination');
  assert.equal(sharedLinks[0][1], policyUrl);
  assert.match(sharedLinks[0][0], /target="_blank"/);
  assert.match(sharedLinks[0][0], /rel="noopener noreferrer"/);
  assert.match(sharedLinks[0][0], /referrerpolicy="no-referrer"/);
  const links = [...yourData(page).matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.equal(links.length, 1, 'iOS has one explicit policy destination');
  assert.equal(links[0][1], policyUrl);
  assert.match(links[0][0], /target="_blank"/);
  assert.match(links[0][0], /rel="noopener noreferrer"/);
  assert.match(links[0][0], /referrerpolicy="no-referrer"/);
  assert.equal(links[0][2], 'Privacy policy (opens in your browser)');
  assert.match(links[0][2], /opens in your browser/);
  const details = (html) => yourData(html).match(/<details class="setting-more">[\s\S]*?<\/details>/)?.[0];
  assert.ok(details(desktop));
  const requestDetails = details(page);
  assert.match(requestDetails, /What this device sends/);
  assert.match(prose(requestDetails), /What leaves this device is the ordinary business/);
  const requestText = prose(requestDetails);
  const readSentence = 'Open in Marvel app opens a comic directly in the Marvel Comics app. If there’s no direct link, use Find on Marvel Comics to open the website.';
  assert.equal(requestText.split(readSentence).length - 1, 1, 'the approved Read sentence appears exactly once');
  assert.doesNotMatch(requestText.replace(readSentence, ''), /Android|OneDrive|Microsoft|browser|cloud backup/i);
  // #1862: the owner removed the Comic Vine browser-recognition clause from the apps on 2026-12-29.
  const flatPage = page.replace(/\s+/g, ' ');
  assert.doesNotMatch(flatPage, /may recognize/);
  assert.ok(flatPage.includes('address and which cover was requested. Recap Page stores only the address'));
  assert.ok(requestText.replace(/\s+/g, ' ').includes('so those servers see which comics are on screen; switching cover art off'));
  const hasSplitWordComment = (html) => {
    let cursor = 0;
    while (true) {
      const start = html.indexOf('<!--', cursor);
      if (start === -1) return false;
      const previous = html.charAt(start - 1);
      cursor = start;
      do {
        const end = html.indexOf('-->', cursor + 4);
        if (end === -1) return false;
        cursor = end + 3;
      } while (html.startsWith('<!--', cursor));
      if (/\w/.test(previous) && /\w/.test(html.charAt(cursor))) return true;
    }
  };
  assert.equal(hasSplitWordComment('Win<!-- a comment --><!-- another comment -->dows'), true);
  assert.equal(hasSplitWordComment('Win<!-- a comment -->dows'), true);
  assert.equal(hasSplitWordComment('Win<!-- a comment --> dows'), false);
  assert.equal(hasSplitWordComment('Win<!-- a comment --> ! <!-- another comment -->dows'), false);
  assert.equal(hasSplitWordComment('<!-- a comment -->Windows'), false);
  assert.equal(hasSplitWordComment('Win<!-- a comment -->'), false);
  assert.equal(hasSplitWordComment('Win<!-- unclosed'), false);
  assert.equal(hasSplitWordComment(`0<!--${'--><!--'.repeat(10000)}`), false);
  assert.equal(hasSplitWordComment(page), false, 'HTML comments must not split visible words');
  const visiblePage = page.replace(/<!--[\s\S]*?-->/g, ' ');
  assert.doesNotMatch(visiblePage, /data-cloud-copy="on"|id="cloud-backup"/);
  assert.doesNotMatch(page, /id="app-window-invitation"|id="app-window-notice"|id="startup-consent"|#1412/,
    'the Windows app window invitation, notice and startup question stay off iOS');
  const visibleText = prose(visiblePage);
  const platformNames = /\b(?:Android|Windows|Edge|Google(?: Drive| Play)?|Microsoft Store|OneDrive|Microsoft)\b/;
  assert.doesNotMatch('the bottom edge and windows of time', platformNames);
  assert.match('install the app from Edge', platformNames);
  assert.match('save a copy to Google Drive', platformNames);
  assert.match('use Google sign-in', platformNames);
  assert.match('use Microsoft sign-in', platformNames);
  // The list-feedback dialog names the processor that actually receives a report. Only its two
  // exact sentences are exempt, each found once inside that dialog, so any other mention still fails.
  const feedbackProcessor = ['Microsoft Forms opens outside Recap Page.',
    'Microsoft processes your form visit and submitted report.'];
  const withoutFeedbackProcessor = (html) => {
    const dialog = html.match(/<dialog id="list-feedback"[\s\S]*?<\/dialog>/g);
    assert.equal(dialog?.length, 1, 'the iOS page keeps one list-feedback dialog');
    let exempt = dialog[0];
    for (const sentence of feedbackProcessor) {
      assert.equal(html.split(sentence).length, 2, `the exempt sentence appears once: ${sentence}`);
      assert.equal(exempt.split(sentence).length, 2, `the exempt sentence is inside the feedback dialog: ${sentence}`);
      exempt = exempt.replace(sentence, '');
    }
    return html.replace(dialog[0], exempt);
  };
  assert.match(withoutFeedbackProcessor(visiblePage.replace(feedbackProcessor[1], `${feedbackProcessor[1]} Sign in with Microsoft.`)), platformNames,
    'another Microsoft mention inside the feedback dialog still fails');
  assert.match(withoutFeedbackProcessor(visiblePage.replace('<h3>Your data</h3>', '<h3>Your data</h3><p>Microsoft account</p>')), platformNames,
    'a Microsoft mention outside the feedback dialog still fails');
  assert.throws(() => withoutFeedbackProcessor(visiblePage.replace(feedbackProcessor[0], `${feedbackProcessor[0]} ${feedbackProcessor[0]}`)),
    /appears once/);
  assert.doesNotMatch(withoutFeedbackProcessor(visiblePage), platformNames);
  assert.match(visibleText, /Your lists and progress save automatically in this app/);
  assert.match(visibleText, /This is app storage/);
  assert.doesNotMatch(visibleText, /This is browser storage/);
  assert.match(visibleText, /to protect your progress or move it to another device\./);
  assert.doesNotMatch(visibleText, /another another device/);
  assert.doesNotMatch(visibleText, /browser profile or computer\./);
  assert.match(visibleText, /The choice is stored in this app/);
  assert.match(visibleText, /Open Recap Page in its own window, using this app's saved progress/);
  assert.match(prose(blocked), /in this app, verify the downloaded file/);
  const localConnectionHelp = page.match(/<p id="local-connection-help"[\s\S]*?<\/p>/)?.[0];
  assert.ok(localConnectionHelp);
  assert.match(prose(localConnectionHelp), /Restart the app and check again/);
  assert.doesNotMatch(prose(localConnectionHelp), /Microsoft Store|browser/i);
  assert.match(visiblePage, /Close other copies of Recap Page before restoring/);
  assert.match(visiblePage, /Undo is offered once, until you close and reopen the app/);
  assert.doesNotMatch(visiblePage, /Close other Recap Page tabs before restoring|Undo is offered once, until you reload/);
});

test('iOS missing-data dismissal failure uses the owner-approved wording', () => {
  const entry = read('packaging/ios/web/app.js');
  assert.match(entry, /dismissalFailure: 'The missing-data notice could not be dismissed\. Try again\.'/);
});

test('iOS preparation refuses a changed shared entry, overlapping output and a directory it does not own', async () => {
  const build = prepared.manifest.build;
  const page = await readFile(new URL('src/index.html', ROOT), 'utf8');
  assert.doesNotThrow(() => iosIndex(page, build));
  for (const changed of [
    page.replace('<script type="module" src="./js/app.js"></script>', ''),
    page.replace('<link rel="stylesheet" href="./styles.css" />', '<link rel="stylesheet" href="./main.css" />'),
    page.replace('initial-scale=1" />', 'initial-scale=1, maximum-scale=1" />'),
    page.replace('</head>', '<script type="module" src="./js/app.js"></script></head>'),
  ]) {
    assert.throws(() => iosIndex(changed, build), /Shared index entry changed; iOS injection needs review/);
  }
  assert.throws(() => iosIndex(page.replace('<h3>Your data</h3>', '<h3>Data</h3>'), build), /Shared privacy introduction changed/);
  const readingProgress = 'Your reading progress lives in this browser, at this exact address, and is never sent anywhere.';
  assert.throws(() => iosIndex(page.replace(readingProgress, ''), build), /iOS static copy changed/);
  assert.throws(() => iosIndex(page.replace(readingProgress, `${readingProgress}${readingProgress}`), build), /iOS static copy changed/);
  assert.throws(() => iosIndex(page.replace('id="cloud-backup"', 'id="cloud-backup-removed"'), build), /iOS cloud backup card changed/);
  assert.throws(() => iosIndex(page.replace('data-cloud-copy="on"', 'data-cloud-copy="off"'), build), /iOS cloud copy changed/);
  const launcher = await readFile(new URL('src/open.html', ROOT), 'utf8');
  assert.match(iosLauncher(launcher), /<link rel="stylesheet" href="\.\/open\.css" \/>\s*<link rel="stylesheet" href="\.\/ios\/launcher\.css" \/>/);
  assert.throws(() => iosLauncher(launcher.replace('./open.js', './launch.js')), /Shared launcher entry changed/);
  assert.throws(() => iosLauncher(launcher.replace('</head>', '<link rel="stylesheet" href="./open.css" /></head>')), /Shared launcher entry changed/);
  assert.throws(() => iosLauncher(launcher.replace('</head>', '<link rel="stylesheet" href="./ios/launcher.css" /></head>')), /Shared launcher entry changed/);
  await assert.rejects(prepareIos(path('src/generated')), /overlap/);
  await assert.rejects(prepareIos(path('packaging/ios/web/generated')), /overlap/);
  const unowned = join(scratch, 'unowned');
  await mkdir(unowned);
  await writeFile(join(unowned, 'keep.txt'), 'not generated');
  await assert.rejects(prepareIos(unowned), /unowned/);
  assert.equal(await readFile(join(unowned, 'keep.txt'), 'utf8'), 'not generated');
});

test('the iOS configuration serves the identity file\'s origin with the shared security headers', async () => {
  const identity = await readIosIdentity();
  const config = JSON.parse(await readFile(join(output, 'ios-config.json'), 'utf8'));
  assert.equal(config.origin, identity.origin);
  assert.equal(config.scheme, identity.scheme);
  assert.equal(config.host, identity.host);
  assert.equal(config.securityHeaders['content-security-policy'], `${CSP}; frame-src 'none'; worker-src 'none'`);
  assert.equal(config.securityHeaders['x-content-type-options'], 'nosniff');
  assert.equal(config.health.path, '/__recap_page_health__');
  assert.deepEqual(config.health.headers, { 'X-Recap-Page-Server': '1' });
  assert.equal(relative(path('packaging/ios'), IOS_ASSET_DIR).split(sep).join('/'), 'build/generated/web');
  assert.match(project, /name = web; path = build\/generated\/web; sourceTree = SOURCE_ROOT;/);
});

test('every permanent iOS name agrees with the identity file', async () => {
  const identity = await readIosIdentity();
  assert.deepEqual(identity, JSON.parse(read('packaging/ios/identity.json')));
  assert.equal(identity.origin, 'recappage://localhost');
  for (const { name, settings } of targetConfigurations(project, 'RecapPage')) {
    assert.equal(setting(settings, 'PRODUCT_BUNDLE_IDENTIFIER'), identity.bundleIdentifier, name);
    assert.equal(setting(settings, 'IPHONEOS_DEPLOYMENT_TARGET'), identity.minimumOS, name);
    assert.equal(setting(settings, 'INFOPLIST_FILE'), 'RecapPage-Info.plist', name);
  }
  for (const target of ['RecapPageTests', 'RecapPageUITests']) {
    for (const { name, settings } of targetConfigurations(project, target)) {
      assert.ok(setting(settings, 'PRODUCT_BUNDLE_IDENTIFIER').startsWith(`${identity.bundleIdentifier}.`), `${target} ${name}`);
    }
  }
  const targets = [...project.matchAll(/IPHONEOS_DEPLOYMENT_TARGET = ([\d.]+);/g)].map((match) => match[1]);
  assert.ok(targets.length >= 2);
  assert.deepEqual([...new Set(targets)], [identity.minimumOS]);
  const plist = read('packaging/ios/RecapPage-Info.plist');
  assert.equal(/<key>CFBundleDisplayName<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1], identity.displayName);
  assert.doesNotMatch(plist, /UIRequiresFullScreen/);
  assert.match(plist, /<key>UIApplicationSupportsMultipleScenes<\/key>\s*<false\/>/);
  const ipadOrientations = /<key>UISupportedInterfaceOrientations~ipad<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(plist)?.[1];
  assert.ok(ipadOrientations, 'the iPad orientation list is explicit');
  assert.deepEqual([...ipadOrientations.matchAll(/<string>([^<]+)<\/string>/g)].map((match) => match[1]), [
    'UIInterfaceOrientationPortrait',
    'UIInterfaceOrientationPortraitUpsideDown',
    'UIInterfaceOrientationLandscapeLeft',
    'UIInterfaceOrientationLandscapeRight',
  ]);
  const assets = appSource('AppAssets');
  assert.equal(/static let permanentOrigin = "([^"]+)"/.exec(assets)?.[1], identity.origin);
});

test('the Xcode project holds the app and its two test targets, and no package of any kind', () => {
  assert.match(project, /objectVersion = 77;/);
  assert.doesNotMatch(project, /XCRemoteSwiftPackageReference|XCLocalSwiftPackageReference|XCSwiftPackageProductDependency/);
  for (const match of project.matchAll(/packageProductDependencies = \(([^)]*)\);/g)) assert.equal(match[1].trim(), '');
  const targets = [...project.matchAll(/isa = PBXNativeTarget;[\s\S]*?name = (\w+);[\s\S]*?productType = "([^"]+)";/g)]
    .map((match) => [match[1], match[2]]);
  assert.deepEqual(targets, [
    ['RecapPage', 'com.apple.product-type.application'],
    ['RecapPageTests', 'com.apple.product-type.bundle.unit-test'],
    ['RecapPageUITests', 'com.apple.product-type.bundle.ui-testing'],
  ]);
  const scheme = read('packaging/ios/RecapPage.xcodeproj/xcshareddata/xcschemes/RecapPage.xcscheme');
  for (const name of ['RecapPageTests', 'RecapPageUITests']) assert.match(scheme, new RegExp(`BlueprintName = "${name}"`));
});

// Apple's required-reason API categories, each with the calls in this app's Swift that would need a
// declared reason. A category the sources use and the manifest omits fails, and so does the reverse.
const REQUIRED_REASON = new Map([
  ['NSPrivacyAccessedAPICategoryUserDefaults', /\bUserDefaults\b|\bNSUserDefaults\b/],
  ['NSPrivacyAccessedAPICategoryFileTimestamp', /\b(?:creationDate|modificationDate|contentModificationDate|fileModificationDate|attributesOfItem|getattrlist|fstat|lstat)\b/],
  ['NSPrivacyAccessedAPICategorySystemBootTime', /\b(?:systemUptime|mach_absolute_time)\b/],
  ['NSPrivacyAccessedAPICategoryDiskSpace', /\b(?:volumeAvailableCapacity\w*|systemFreeSize|systemSize|statfs|statvfs)\b/],
  ['NSPrivacyAccessedAPICategoryActiveKeyboards', /\bactiveInputModes\b/],
]);

test('the privacy manifest declares exactly the required-reason APIs the app calls, and no tracking', () => {
  const manifest = read('packaging/ios/RecapPage/PrivacyInfo.xcprivacy');
  assert.match(manifest, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  assert.match(manifest, /<key>NSPrivacyTrackingDomains<\/key>\s*<array\/>/);
  assert.match(manifest, /<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
  const declared = [...manifest.matchAll(/<string>(NSPrivacyAccessedAPICategory\w+)<\/string>/g)].map((match) => match[1]).sort();
  const sources = appSwift();
  const used = [...REQUIRED_REASON].filter(([, pattern]) => sources.some(({ text }) => pattern.test(text)))
    .map(([category]) => category).sort();
  assert.deepEqual(declared, used);
});

// The line ranges inside `#if DEBUG` blocks, so a use of a Debug-only surface can be placed.
function debugLines(text) {
  const lines = text.split(/\r?\n/);
  const inside = new Set();
  const stack = [];
  lines.forEach((line, index) => {
    const directive = line.trim();
    if (/^#if\b/.test(directive)) stack.push(directive === '#if DEBUG');
    else if (/^#else\b/.test(directive) && stack.length) stack[stack.length - 1] = false;
    else if (/^#endif\b/.test(directive)) stack.pop();
    else if (stack.includes(true)) inside.add(index);
  });
  return { lines, inside };
}

// What has to stay in Debug builds: the Debug-only surfaces themselves, and any call that reaches a
// method by its name. WebKit's private test hooks are reached that way, and a private selector in the
// shipped binary is a use of non-public API, so the dynamic call and the private name are each held
// to Debug wherever they appear.
const DEBUG_ONLY = [
  ['a Debug-only surface', /DebugSupport|RECAP_PROBE|RECAP_ISOLATE|RECAP_IOS_|XCTest/],
  ['a method called by name', /\bNSSelectorFromString\b|\bperform\s*\(/],
  ['a private selector name', /"_[A-Za-z_][\w:]*"/],
];

test('Debug-only test surfaces and methods called by name cannot reach a Release build', () => {
  const debugSupport = appSource('DebugSupport').trim().split(/\r?\n/);
  assert.equal(debugSupport[0], '#if DEBUG', 'the whole file is inside one Debug block');
  assert.equal(debugSupport.at(-1), '#endif');
  assert.equal(debugSupport.filter((line) => /^\s*#endif\b/.test(line)).length, 1);
  let uses = 0;
  const outside = [];
  for (const { name, text } of appSwift().filter(({ name: file }) => file !== 'DebugSupport')) {
    const { lines, inside } = debugLines(text);
    lines.forEach((line, index) => {
      const kinds = DEBUG_ONLY.filter(([, pattern]) => pattern.test(line)).map(([kind]) => kind);
      if (!kinds.length) return;
      uses += 1;
      if (!inside.has(index)) outside.push(`${name}.swift line ${index + 1}: ${kinds.join(' and ')} outside #if DEBUG`);
    });
  }
  assert.deepEqual(outside, []);
  assert.ok(uses >= 3, `found ${uses} uses of the Debug-only surfaces, so this would barely check`);
  const all = configurations(project);
  const release = [...all.values()].filter(({ name }) => name === 'Release');
  const debug = [...all.values()].filter(({ name }) => name === 'Debug');
  assert.equal(release.length, 4);
  for (const { settings } of release) assert.doesNotMatch(settings, /\bDEBUG\b/, 'Release defines no DEBUG condition');
  assert.ok(debug.some(({ settings }) => setting(settings, 'SWIFT_ACTIVE_COMPILATION_CONDITIONS') === 'DEBUG $(inherited)'));
});

// Keep the conditional boundary even in an enabled build: the fake must never enter Release,
// and a future off build still needs a way to leave the real implementation out.
const ICLOUD_CONDITIONS = new Set(['#if DEBUG', '#if RECAP_ICLOUD', '#if RECAP_ICLOUD || DEBUG']);
const ICLOUD_USE = /\bICloud[A-Z]\w*|\biCloudFake\w*|\.cloud\b|\b(?:var|let) cloud\b|"cloud"|\bcloud\.handle\b/;

function iCloudLines(text) {
  const lines = text.split(/\r?\n/);
  const inside = new Set();
  const stack = [];
  lines.forEach((line, index) => {
    const directive = line.trim();
    if (/^#if\b/.test(directive)) stack.push(ICLOUD_CONDITIONS.has(directive));
    else if (/^#else\b/.test(directive) && stack.length) stack[stack.length - 1] = false;
    else if (/^#endif\b/.test(directive)) stack.pop();
    else if (stack.includes(true)) inside.add(index);
  });
  return { lines, inside };
}

test('a Release build without the iCloud switch compiles none of the iCloud backup code', () => {
  const files = appSwift().filter(({ name }) => name.startsWith('ICloud'));
  assert.deepEqual(files.map(({ name }) => name).sort(), ['ICloudBackupHandler', 'ICloudDocumentStore', 'ICloudFakeStore']);
  for (const { name, text } of files) {
    const lines = text.trim().split(/\r?\n/);
    const opening = name === 'ICloudFakeStore' ? '#if DEBUG' : '#if RECAP_ICLOUD || DEBUG';
    assert.equal(lines[0], opening, `${name}.swift opens inside its condition`);
    assert.equal(lines.at(-1), '#endif', `${name}.swift closes its condition last`);
    assert.equal(lines.filter((line) => /^\s*#endif\b/.test(line)).length, 1, `${name}.swift is one block`);
  }
  let uses = 0;
  const outside = [];
  for (const { name, text } of appSwift().filter(({ name: file }) => !file.startsWith('ICloud'))) {
    const { lines, inside } = iCloudLines(text);
    lines.forEach((line, index) => {
      if (!ICLOUD_USE.test(line)) return;
      uses += 1;
      if (!inside.has(index)) outside.push(`${name}.swift line ${index + 1} reaches iCloud backup outside its conditions`);
    });
  }
  assert.deepEqual(outside, []);
  assert.ok(uses >= 6, `found ${uses} uses of iCloud backup outside its own files, so this would barely check`);
  const store = appSource('ICloudDocumentStore');
  const identity = JSON.parse(read('packaging/ios/identity.json'));
  assert.ok(store.includes(`static let containerIdentifier = "${identity.iCloudContainer}"`), 'the store names the app\'s own container');
});

test('iCloud Documents signing and the public folder are wired only to the app configurations', () => {
  const app = targetConfigurations(project, 'RecapPage');
  assert.deepEqual(app.map(({ name }) => name).sort(), ['Debug', 'Release']);
  for (const { settings } of app) {
    assert.equal(setting(settings, 'CODE_SIGN_ENTITLEMENTS'), 'RecapPage-iCloud.entitlements');
    assert.equal(setting(settings, 'SWIFT_ACTIVE_COMPILATION_CONDITIONS'), '$(inherited) RECAP_ICLOUD');
  }
  for (const target of ['RecapPageTests', 'RecapPageUITests']) {
    for (const { settings } of targetConfigurations(project, target)) {
      assert.equal(setting(settings, 'CODE_SIGN_ENTITLEMENTS'), undefined);
      assert.equal(setting(settings, 'SWIFT_ACTIVE_COMPILATION_CONDITIONS'), undefined);
    }
  }
  const container = JSON.parse(read('packaging/ios/identity.json')).iCloudContainer;
  const entitlements = read('packaging/ios/RecapPage-iCloud.entitlements');
  assert.deepEqual([...entitlements.matchAll(/<key>([^<]+)<\/key>/g)].map(([, key]) => key).sort(), [
    'com.apple.developer.icloud-container-identifiers',
    'com.apple.developer.icloud-services',
    'com.apple.developer.ubiquity-container-identifiers',
  ]);
  for (const key of ['com.apple.developer.icloud-container-identifiers', 'com.apple.developer.ubiquity-container-identifiers']) {
    const values = new RegExp(`<key>${key.replaceAll('.', '\\.')}</key>\\s*<array>\\s*<string>([^<]+)</string>\\s*</array>`).exec(entitlements);
    assert.equal(values?.[1], container, `${key} grants exactly the permanent container`);
  }
  assert.match(entitlements, /<key>com\.apple\.developer\.icloud-services<\/key>\s*<array>\s*<string>CloudDocuments<\/string>\s*<\/array>/);
  const info = read('packaging/ios/RecapPage-Info.plist');
  const declaration = /<key>NSUbiquitousContainers<\/key>\s*<dict>([\s\S]*?)<\/dict>\s*<\/dict>/.exec(info)?.[1];
  assert.ok(declaration, 'one public container declaration exists');
  assert.deepEqual([...declaration.matchAll(/<key>([^<]+)<\/key>/g)].map(([, key]) => key), [
    container, 'NSUbiquitousContainerIsDocumentScopePublic', 'NSUbiquitousContainerName',
    'NSUbiquitousContainerSupportedFolderLevels',
  ]);
  assert.match(declaration, /<key>NSUbiquitousContainerIsDocumentScopePublic<\/key>\s*<true\/>/);
  assert.match(declaration, /<key>NSUbiquitousContainerName<\/key>\s*<string>Recap Page<\/string>/);
  assert.match(declaration, /<key>NSUbiquitousContainerSupportedFolderLevels<\/key>\s*<string>Any<\/string>/);
});

test('the Swift code reaches WebKit only through methods iOS 18 has', async () => {
  // Built with the iOS 26 SDK, WebKit's Swift refinements of its Objective-C methods live in
  // libswiftWebKit.dylib, which iOS 18 does not have. One call to them stopped the app at launch on
  // the iOS 18.5 Simulator, so the code calls the double-underscore Objective-C forms instead.
  const refined = [
    /(?<!\w)callAsyncJavaScript\s*\(/,
    /(?<!\w)evaluateJavaScript\s*\([^)]*\bin:/,
    /(?<!\w)(?:createPDF|createWebArchiveData)\s*\(/,
  ];
  let objectiveC = 0;
  for (const directory of ['RecapPage', 'RecapPageTests', 'RecapPageUITests']) {
    const files = (await filesUnder(path(`packaging/ios/${directory}`))).filter((name) => name.endsWith('.swift'));
    for (const file of files) {
      const text = read(`packaging/ios/${directory}/${file}`);
      objectiveC += (text.match(/\.__callAsyncJavaScript\(/g) ?? []).length;
      text.split(/\r?\n/).forEach((line, index) => {
        for (const pattern of refined) assert.doesNotMatch(line, pattern, `${directory}/${file} line ${index + 1}`);
      });
    }
  }
  assert.ok(objectiveC >= 2, `found ${objectiveC} Objective-C calls into the page, so this would barely check`);
});

test('the termination test fails visibly if the pinned WebKit hook is absent', () => {
  assert.match(terminationTests, /guard webView\.responds\(to: kill\) else \{\s*XCTFail\("The pinned WebKit is missing _killWebContentProcess; termination behavior was not exercised\."\)\s*return\s*\}/);
  assert.doesNotMatch(terminationTests, /XCTSkip(?:Unless|If)/);
});

test('iOS 18 waits allow a slow content-process launch and a home press that reaches suspension', () => {
  assert.match(terminationTests, /!document\.getElementById\('ios-report'\)\.hidden",\s*timeout: 90\)/);
  assert.match(launchTests, /writer\.state == \.runningBackground\s*\|\| writer\.state == \.runningBackgroundSuspended/);
});

test('T05 pins all six termination windows and the fifth journal-put recovery state', () => {
  assert.match(launchTests, /for afterBackground in \[false, true\] \{\s*for delayMs in \[0, 250, 750\]/);
  assert.match(launchTests, /observedHash == beforeHash \|\| observedHash == afterHash/);
  assert.match(debugSupport, /this\.name === 'journal' && journalPuts === 5/);
  assert.match(launchTests, /XCTAssertEqual\(beforeKill\["journalPhase"\] as\? String,\s*"applying"/);
  assert.match(launchTests, /XCTAssertEqual\(\s*beforeKill\["journalWrites"\] as\? Int,\s*2/);
  assert.match(launchTests, /XCTAssertEqual\(\s*recovered\["stateTableRow"\] as\? String,\s*"none or active \/ matching \/ anything else"/s);
});

test('the iOS overlay names only shared design tokens, never a raw color', () => {
  const css = read('packaging/ios/web/ios.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i);
  assert.doesNotMatch(css, /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*(?!var\()/i);
  // Color tokens are defined per theme rather than on :root, and are as shared as the rest.
  const shared = new Set([...rootTokens(read('src/styles.css')).keys(),
    ...[...read('src/styles.css').matchAll(/(--[-\w]+)\s*:/g)].map((match) => match[1])]);
  for (const [, name] of css.matchAll(/var\(\s*(--[-\w]+)/g)) {
    if (name !== '--ios-text-scale') assert.ok(shared.has(name), `${name} is a shared token`);
  }
});

test('iOS Dynamic Type scales only the shared text tokens and survives a WebKit process restart', () => {
  const sharedTypes = [...read('src/styles.css').matchAll(/^\s*(--t-[\w-]+):\s*([\d.]+)px;\s*$/gm)]
    .map(([, token, size]) => [token, Number(size)]);
  const css = read('packaging/ios/web/ios.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const scaledTypes = [...css.matchAll(/^\s*(--t-[\w-]+):\s*calc\(var\(--ios-text-scale\)\s*\*\s*([\d.]+)px\);\s*$/gm)]
    .map(([, token, size]) => [token, Number(size)]);
  assert.deepEqual(scaledTypes, sharedTypes, 'every shared type token is scaled from its unchanged default size');
  assert.match(css, /--ios-text-scale:\s*1\s*;/);
  const fieldFloor = /:root :is\(input:not\([^)]*\),\s*textarea\)\s*\{\s*font-size:\s*max\(16px,\s*var\(--t-body\)\);?\s*\}/;
  assert.doesNotMatch(css.replace(fieldFloor, ''), /\b(?:font-size|zoom)\s*:/,
    'only text fields have a size floor; root rem dimensions and page zoom stay unchanged');
  const controller = appSource('WebViewController');
  assert.match(controller, /UIFont\.preferredFont\(forTextStyle:\s*\.body,\s*compatibleWith:\s*traits\)\.pointSize/);
  assert.match(controller, /registerForTraitChanges\(\[UITraitPreferredContentSizeCategory\.self\]/);
  assert.match(controller, /root\.style\.setProperty\('--ios-text-scale'/);
  assert.match(controller, /removeAllUserScripts\(\)\s*installPageScripts\(in:\s*controller\)/,
    'the persistent app scripts are restored after the restart-only flag is removed');
  assert.match(controller, /webView\.topAnchor\.constraint\(equalTo:\s*guide\.topAnchor\)/);
  assert.match(controller, /webView\.leadingAnchor\.constraint\(equalTo:\s*guide\.leadingAnchor\)/);
  assert.match(controller, /webView\.trailingAnchor\.constraint\(equalTo:\s*guide\.trailingAnchor\)/);
  assert.match(controller, /contentInsetAdjustmentBehavior = \.never/);
});

test('iOS reinstalls its page scripts when the text size changes, so later loads keep it (#1030)', () => {
  const controller = appSource('WebViewController');
  const handler = controller.match(/func preferredContentSizeCategoryDidChange\(\) \{([\s\S]*?)\n {4}\}/);
  assert.ok(handler, 'the text size handler exists');
  assert.match(handler[1], /reinstallPageScripts\(in:\s*webView\)/);
  const helper = controller.match(/private func reinstallPageScripts\(in webView: WKWebView\) \{([\s\S]*?)\n {4}\}/);
  assert.ok(helper, 'the shared reinstall exists');
  assert.match(helper[1], /if restartNoticePending \{\s*controller\.addUserScript\(WKUserScript\(\s*source: "window\.recapIosRestarted = true;"/,
    'a text size change during a restart keeps the one-load restart flag');
  const native = read('packaging/ios/RecapPageTests/DynamicTypeReloadTests.swift');
  assert.match(native, /traitOverrides\.preferredContentSizeCategory = largest/);
  assert.match(native, /webView\.reload\(\)/);
  assert.match(native, /XCTAssertEqual\(page\["largest"\] as\? String, "true"/);
});

test('iOS largest-text Home reflow is scoped, observable and documented', () => {
  const css = read('packaging/ios/web/ios.css');
  const controller = appSource('WebViewController');
  const docs = read('docs/IOS.md');
  assert.match(css, /:root\[data-ios-largest-text="true"\]\s+#view-home > \.head\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/s);
  assert.match(css, /:root\[data-ios-largest-text="true"\]\s+#view-home #home-updates\s*\{[^}]*grid-column:\s*1;[^}]*grid-row:\s*2;[^}]*width:\s*100%;/s);
  assert.match(controller, /preferredContentSizeCategory\s*==\s*\.accessibilityExtraExtraExtraLarge/);
  assert.match(controller, /dataset\.iosLargestText/);
  assert.match(presentationTests, /gridTemplateColumnCount/);
  assert.match(presentationTests, /tracks\.split\(\/\\\\s\+\/\)\.length/);
  assert.match(presentationTests, /XCTAssertEqual\(homeHeader\["gridTemplateColumnCount"\] as\? Int,\s*1\)/);
  assert.match(presentationTests, /XCTAssertGreaterThanOrEqual\(skipLinkHeight,\s*44/);
  assert.match(docs, /largest accessibility[\s\S]*text size[\s\S]*Home\s+header/i);
});

test('the Read-sheet probe reports stylesheet loading, matching rules and target geometry', () => {
  const debug = appSource('DebugSupport');
  const readSheet = appSource('ReadSheetController');
  assert.match(debug, /static let readSheetStyleProbeScript/);
  assert.match(debug, /document\.styleSheets/);
  assert.match(debug, /element\.matches/);
  assert.match(debug, /getComputedStyle/);
  assert.match(debug, /static func recordReadSheetStyleProbe/);
  assert.match(readSheet, /func webView\(_ webView: WKWebView, didFinish navigation: WKNavigation!\)/);
  assert.match(readSheet, /DebugSupport\.readSheetStyleProbeEnabled/);
  assert.match(readSheet, /DebugSupport\.recordReadSheetStyleProbe/);
  assert.match(readSheet, /case \.openExternally:\s*#if DEBUG[\s\S]*?recordReadSheetStylesForTesting\(\)[\s\S]*?#endif/);
  assert.match(readSheet, /func webView\(_ webView: WKWebView, didFinish navigation: WKNavigation!\)[\s\S]*?recordReadSheetStylesForTesting\(\)/);
  assert.match(presentationTests, /readSheetStyleProbe\(of: app\)/);
  assert.match(presentationTests, /ios\/launcher\.css/);
  assert.match(presentationTests, /minHeight/);
  assert.match(presentationTests, /skipLinkMetrics\["lineHeight"\] as\? String,\s*"44px"/);
  assert.match(presentationTests, /computed\["lineHeight"\] as\? String,\s*"48px"/);
});

test('iOS presentation diagnostics use DOM target geometry and observed accessibility types', () => {
  assert.match(presentationTests, /let suffix = ", application status"/);
  assert.match(presentationTests, /reported\.hasSuffix\(suffix\)/);
  assert.match(presentationTests, /private func moreToggle\(of app: XCUIApplication\)/);
  assert.match(presentationTests, /route: "all"/);
  assert.match(presentationTests, /let skipLink = app\.links\.matching\(/);
  assert.match(presentationTests, /let skipTarget = try XCTUnwrap\(screen\["skipLink"\] as\? \[String: Any\]\)/);
  assert.match(presentationTests, /XCTAssertGreaterThanOrEqual\(skipLink\.frame\.height,\s*44/);
  assert.doesNotMatch(presentationTests, /skipLink\.frame\.width/);
  assert.match(presentationTests, /let manualLink = app\.links\.matching\(/);
  assert.match(presentationTests, /manualLink\.waitForExistence\(timeout: 30\)/);
  assert.match(presentationTests, /XCTAssertGreaterThanOrEqual\(manualLink\.frame\.height,\s*48/);
  assert.doesNotMatch(presentationTests, /manualLink\.frame\.width/);
  assert.match(presentationTests, /elements\[id\][\s\S]*?element\["height"\]/);
  assert.match(presentationTests, /return app\.descendants\(matching: \.any\)\.matching\(more\)\.firstMatch/);
  assert.match(presentationTests, /let close = app\.buttons\.matching\(NSPredicate\(format: "label == %@", "Close"\)\)\.firstMatch/);
  assert.doesNotMatch(presentationTests, /app\.buttons\["More"\]/);
  assert.doesNotMatch(presentationTests, /app\.buttons\["more-sheet-close"\]/);
});

test('T03 accessibility audit and More-sheet failures retain actionable diagnostics', () => {
  assert.match(presentationTests, /private func performAccessibilityAudit\(of app: XCUIApplication,[\s\S]*?issue\.compactDescription[\s\S]*?issue\.detailedDescription[\s\S]*?issue\.element\.debugDescription[\s\S]*?return false/);
  assert.match(presentationTests, /performAccessibilityAudit\(of: app, allowsPassiveGuard: true\)/);
  assert.match(presentationTests, /if !closeVisible\s*\{\s*print\("T03 More hierarchy after toggle tap:[\s\S]*?app\.debugDescription/);
});

test('iOS presentation checks retain comic-page WebKit accessibility under display contents', () => {
  assert.match(presentationTests, /func testComicPageRetainsNativeHeadingAndActionsAtBothTextSizes/);
  assert.match(presentationTests, /#\/issue\/2092\?order=house-of-m/);
  assert.match(presentationTests, /getComputedStyle\(card\)\.display/);
  assert.match(presentationTests, /XCTAssertEqual\(comic\["cardDisplay"\] as\? String, "contents"/);
  assert.match(presentationTests, /app\.webViews\.firstMatch\.buttons\.matching\(NSPredicate\(format: "label == %@", actionName\)\)/);
  assert.match(presentationTests, /"nativeHierarchy": app\.debugDescription/);

  const seed = presentationTests.match(/private static let savedComicSeed = #"""\s*\n([\s\S]*?)\n\s*"""#/);
  assert.ok(seed, 'the saved-comic fixture is present');
  const writes = [];
  runInNewContext(seed[1], { localStorage: { setItem: (key, value) => writes.push([key, JSON.parse(value)]) } });
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0], 'mrt.state.v2');
  const state = writes[0][1];
  assert.equal(state.issues['2092'].title, 'House of M (2005) #1');
  assert.deepEqual(state.lists['ios-progress'].itemIds, [2092]);
  assert.deepEqual(state.read, {});

  const comic = presentationTests.slice(
    presentationTests.indexOf('func testComicPageRetainsNativeHeadingAndActionsAtBothTextSizes()'),
    presentationTests.indexOf('func testDynamicTypeReflowsCoreScreensAtBothAppearances()'));
  assert.match(comic, /UIContentSizeCategory\.large, \.accessibilityExtraExtraExtraLarge/);
  assert.match(comic, /route: "comic", emptyHomeTest: true/);
  assert.match(comic, /XCTAssertFalse\(unsavedMarkRead\.exists/);
  assert.match(comic, /app\.terminate\(\)\s*app\.launchEnvironment\.removeValue\(forKey: "RECAP_IOS_RESTORE_TEST_SEED"\)\s*app\.launchEnvironment\["RECAP_IOS_SCREENSHOT_SEED"\] = Self\.savedComicSeed\s*app\.launch\(\)/);
  assert.match(comic, /revealNativeTarget\(markRead, in: app, precise: true\)/);
  assert.match(comic, /markRead\.tap\(\)[\s\S]*?markUnread\.waitForExistence\(timeout: 30\)/);
  assert.match(comic, /app\.terminate\(\)\s*app\.launchEnvironment\.removeValue\(forKey: "RECAP_IOS_SCREENSHOT_SEED"\)\s*app\.launch\(\)[\s\S]*?persistedMarkUnread\.waitForExistence\(timeout: 30\)/);
});

test('T03 audits the current empty list without exposing hidden progress or obsolete summaries', () => {
  const open = read('src/index.html').match(/id="btn-chero-open">([^<]+)</)[1];
  assert.ok(presentationTests.includes(`.containing(.link, identifier: "${open}: iOS presentation fixture")`));
  for (const [view, label] of [
    ['home', 'No comics yet.'],
    ['rated-comics', 'Choose Rate this comic in Comic details.'],
  ]) {
    assert.ok(read(`src/js/views/${view}.js`).includes(`'${label}'`));
    assert.ok(presentationTests.includes(`'${label}'`));
  }
  assert.doesNotMatch(presentationTests, /(?:home|library)-lists-summary/);
  assert.match(presentationTests, /XCTAssertEqual\(state\["emptyProgressHidden"\] as\? Bool, true/);
});

test('T03 accepts only complete passive-text hit-region proofs', () => {
  assert.doesNotMatch(presentationTests, /NSStringFromCGRect/);
  assert.match(presentationTests, /"nativeFrame": NSCoder\.string\(for: element\.frame\)/);
  assert.match(presentationTests, /"frame": NSCoder\.string\(for: link\.frame\)/);
  assert.match(presentationTests, /issue\.auditType == \.hitRegion/);
  assert.match(presentationTests, /element\.elementType == \.staticText/);
  assert.match(presentationTests, /domOwnerContainsNativeFrame\(nativeFrame, ownerFrame: domFrame, allowance: 2\)/);
  assert.match(presentationTests, /candidate\["label"\] as\? String == nativeLabel/);
  assert.match(presentationTests, /matches\.count == 1/);
  assert.match(presentationTests, /afterProof\["dom"\] as\? String == dom/);
  assert.match(presentationTests, /afterProof\["focus"\] as\? String == proof\["focus"\]/);
  assert.match(presentationTests, /settledProof\["dom"\] as\? String == proof\["dom"\]/);
  assert.match(presentationTests, /controls\.containing\(NSPredicate\(format: "label == %@", label\)\)/);
  assert.match(presentationTests, /NSPredicate\(format: "elementType IN %@", Self\.nativeControlTypes\.map \{ \$0\.rawValue \}\)/);
  assert.doesNotMatch(presentationTests, /\.containing\(\.staticText, identifier: nativeLabel\)/);
  assert.match(presentationTests, /candidate\["hitPoints"\] as\? \[\[String: Any\]\]/);
  assert.match(presentationTests, /nativeFrame\.contains\(point\)/);
  assert.match(presentationTests, /app\.coordinate\(withNormalizedOffset: \.zero\)\s*\.withOffset\(CGVector\(dx: point\.x, dy: point\.y\)\)\.tap\(\)/);
  assert.match(presentationTests, /settledMatches\.count == 1/);
  assert.match(presentationTests, /NSDictionary\(dictionary: settledMatches\[0\]\)\.isEqual\(NSDictionary\(dictionary: candidate\)\)/);
  assert.match(presentationTests, /NSDictionary\(dictionary: afterMatches\[0\]\)\.isEqual\(NSDictionary\(dictionary: candidate\)\)/);
  assert.match(debugSupport, /const hitPoints = hitRects\.flatMap/);
  assert.match(debugSupport, /const rect = element\.getBoundingClientRect\(\);/);
  assert.match(debugSupport, /return \[fragment\.y \+ fragment\.height \/ 2, fragment\.y \+ inset,/);
  assert.match(debugSupport, /document\.elementFromPoint\(point\.x, point\.y\)/);
  assert.match(presentationTests, /\.containing\(\.staticText, identifier: label\)\.firstMatch/);
  assert.match(presentationTests, /XCTAssertEqual\(unreviewedFindings,\s*0/);
  assert.match(presentationTests, /#sidebar #rail-reading/);
  assert.match(presentationTests, /const breadcrumbLabel = matchMedia\('\(min-width: 881px\)'\)\.matches \? \{/);
  for (const key of [
    'sidebar-app', 'home-next-caption', 'library-ratings-caption', 'current-breadcrumb',
  ]) {
    assert.ok(presentationTests.includes(`'${key}'`), `exact reviewed candidate ${key}`);
  }
  assert.match(presentationTests, /container\.frame\.contains\(element\.frame\)/);
  assert.match(presentationTests, /interactiveAncestor/);
  assert.match(presentationTests, /tabindex/);
  assert.match(presentationTests, /acceptPassiveFinding\(element, in: app, routeState: state\)/);
  assert.match(presentationTests, /after\["href"\] as\? String == before\["href"\] as\? String/);
  assert.match(presentationTests, /after\["view"\] as\? String == before\["view"\] as\? String/);
  assert.match(presentationTests, /afterProof\["focus"\] as\? String == proof\["focus"\]/);
  assert.match(presentationTests, /XCTAssertGreaterThanOrEqual\(toggleFrame\.width,\s*44/);
  assert.match(presentationTests, /XCTAssertGreaterThanOrEqual\(toggleFrame\.height,\s*44/);
  assert.match(presentationTests, /let toggleFrame = settledFrame\(of: toggle\)/);
  assert.match(presentationTests, /if !closeVisible && !close\.exists && toggle\.isHittable \{\s*print\("T03 More first tap left no sheet/);
  assert.match(presentationTests, /XCTAssertTrue\(closeVisible, "the More sheet is presented"\)/);
});

test('T03 retries only one finding-free XCTest audit timeout after a settled-route check', () => {
  assert.match(presentationTests, /for attempt in 0\.\.\.1/);
  assert.match(presentationTests, /observedFindings \+= 1/);
  assert.match(presentationTests, /failure\.domain == "com\.apple\.xcode\.xctest\.accessibilityAudit", failure\.code == -56/);
  assert.match(presentationTests, /let retry = attempt == 0 && observedFindings == 0 && allowsPassiveGuard/);
  assert.match(presentationTests, /record\("t03-accessibility-timeout"[\s\S]*?"retry": retry/);
  assert.match(presentationTests, /guard retry else \{ throw error \}/);
  assert.match(presentationTests, /waitForActiveView\(app, view: expectedView, route: expectedRoute\)/);
  assert.match(presentationTests, /record\("t03-accessibility-retry"/);
});

test('T03 ARIA association exceptions require hidden DOM controls and native AX absence, never label exceptions', () => {
  assert.match(debugSupport, /const hiddenAriaControl = control =>/);
  assert.match(debugSupport, /control\.getClientRects\(\)\.length !== 0/);
  assert.match(debugSupport, /control\.contains\(document\.activeElement\)/);
  assert.match(debugSupport, /getComputedStyle\(node\)\.display === 'none'/);
  assert.match(debugSupport, /hitRects, hitPoints, ariaControls/);
  assert.match(debugSupport, /referencedControls\(node\)/);
  assert.match(presentationTests, /private func ariaControlsAbsentFromNativeTree/);
  assert.match(presentationTests, /identifier == %@ OR label == %@/);
  assert.match(presentationTests, /ariaControlsAbsentFromNativeTree\(candidate, in: app\)/);
  assert.match(presentationTests, /func testPassiveGuardChecksHiddenARIAControlsWithoutExemptingLabels/);
  for (const name of ['hidden-button positive', 'visible-button negative', 'exposed-input negative', 'hidden-checkbox-label negative']) {
    assert.ok(presentationTests.includes(name), `association fixture ${name}`);
  }
});

test('T03 global interaction properties remain unreviewed after removal without changing native setter semantics', () => {
  assert.match(debugSupport, /const trackGlobalPropertyHandlers = target =>/);
  assert.match(debugSupport, /Object\.defineProperty\(target, name,/);
  assert.match(debugSupport, /descriptor\.set\.call\(this, value\)/);
  assert.match(debugSupport, /typeof descriptor\.get\.call\(this\) === 'function'[\s\S]*?unreviewedGlobalEver = true/);
  assert.match(debugSupport, /for \(const target of \[document, window\]\) trackGlobalPropertyHandlers\(target\)/);
  assert.match(presentationTests, /document\.onclick = handler;[\s\S]*?document\.onclick = previous;/);
  assert.match(presentationTests, /launch\(route: "guard-global-property"\)/);
  assert.match(presentationTests, /record\("t03-guard-property-history"/);
  assert.match(presentationTests, /property\["afterRemovalValid"\] as\? Bool, false/);
  assert.match(presentationTests, /property\["calls"\] as\? Int, 1/);
});

test('T03 fixtures settle inserted DOM before measuring passivity and legacy positives use the full guard', () => {
  assert.match(presentationTests, /const add = async[\s\S]*?configure\(wrapper, text\);\s*await nextFrame\(\)/);
  assert.match(presentationTests, /await add\('plain positive'/);
  assert.match(presentationTests, /querySelector\('#ios-aria-hidden-control'\)\.style\.display = 'none';\s*await nextFrame\(\)/);
  const legacy = presentationTests.slice(presentationTests.indexOf('private func verifyPassiveAuditTexts'),
    presentationTests.indexOf('private func freshPassiveState'));
  assert.match(legacy, /acceptPassiveFinding\(element, in: app, routeState: state\)/);
  assert.doesNotMatch(legacy, /element\.tap\(\)/);
});

test('T03 reveals each enumerated native target before demanding its unchanged in-viewport no-op proof', () => {
  const legacy = presentationTests.slice(presentationTests.indexOf('private func verifyPassiveAuditTexts'),
    presentationTests.indexOf('private func freshPassiveState'));
  assert.match(legacy, /try revealPassiveAuditTarget\(element, in: app\)[\s\S]*?acceptPassiveFinding\(element, in: app, routeState: state\)/);
  assert.doesNotMatch(legacy, /bottomClearance/);
  assert.match(presentationTests, /webFrame\.contains\(nativeFrame\)/);
});

test('T03 diagnoses reviewed text font and range geometry without relaxing text-point containment', () => {
  assert.match(presentationTests, /fontGeometry:/);
  assert.match(presentationTests, /fontBoundingBoxAscent/);
  assert.match(presentationTests, /actualBoundingBoxAscent/);
  assert.match(presentationTests, /rangeRects:/);
  assert.match(presentationTests, /nativeFrame\.contains\(point\) && webFrame\.contains\(point\)/);
});

test('T03 admits a fragment only through individually checked existing tap points and rejects full occlusion', () => {
  assert.match(debugSupport, /fragmentPoints\(clipped\)\.some\(pointHitsText\)/);
  assert.match(debugSupport, /fragmentPoints\(fragment\)\.filter\(pointHitsText\)/);
  assert.match(presentationTests, /name: 'partially occluded text', accepted:/);
  assert.match(presentationTests, /name: 'fully occluded text', rejected:/);
  assert.match(presentationTests, /XCTAssertEqual\(fixtures\.count, 14\)/);
});

test('T03 keeps the approved native owner bound separate and mutation-proves every edge', () => {
  assert.match(presentationTests, /domOwnerContainsNativeFrame\(nativeFrame, ownerFrame: domFrame, allowance: 2\)/);
  assert.match(presentationTests, /ownerFrame\.insetBy\(dx: -allowance, dy: -allowance\)\.contains\(nativeFrame\)/);
  assert.match(presentationTests, /CGRect\(x: 29, y: 336, width: 41, height: 78\)/);
  assert.match(presentationTests, /y: 316\.453125 \+ 20, width: 40\.55377197265625, height: 76/);
  assert.match(presentationTests, /let beyond = CGFloat\(2\.001\)/);
  for (const edge of ['left', 'right', 'top', 'bottom']) {
    assert.ok(presentationTests.includes(`("${edge}", CGRect(`), `boundary fixture for ${edge}`);
  }
  assert.match(presentationTests, /mutationOptions\.isStrict = true/);
  assert.match(presentationTests, /mutationOptions\.issueMatcher/);
  assert.match(presentationTests, /XCTExpectFailure\("The old one-point bound/);
  assert.match(presentationTests, /ownerFrame: owner, allowance: 1/);
  assert.match(presentationTests, /XCTExpectFailure\("An oversized bound/);
  assert.match(presentationTests, /ownerFrame: owner, allowance: 3/);
  assert.match(presentationTests, /nativeFrame\.contains\(point\) && webFrame\.contains\(point\)/);
  assert.match(presentationTests, /webFrame\.contains\(nativeFrame\)/);
});

test('T03 restores fail-fast before launching structural fixtures after expected boundary failures', () => {
  const structural = presentationTests.slice(
    presentationTests.indexOf('func testPassiveGuardRejectsStructuralAndGlobalNegativeFixtures()'),
    presentationTests.indexOf('func testPassiveGuardRejectsTooltipAndGlobalPointerDOMChangesAfterNativeTaps()'));
  assert.match(structural, /do \{\s*let previousContinuation = continueAfterFailure\s*continueAfterFailure = true/);
  assert.match(structural, /defer \{ continueAfterFailure = previousContinuation \}/);
  assert.match(structural, /"boundaries": boundaries,[\s\S]*?\]\)\s*\}\s*let app = launch\(route: "guard-structural"\)/);
});

test('T03 pins the native label before any guard tap instead of dereferencing a stale AX query afterward', () => {
  const guard = presentationTests.slice(presentationTests.indexOf('private func acceptPassiveFinding('),
    presentationTests.indexOf('private func performAccessibilityAudit('));
  assert.match(guard, /let nativeLabel = element\.label/);
  assert.equal((guard.match(/element\.label/g) || []).length, 1);
  assert.match(guard, /candidate\["label"\] as\? String == nativeLabel/);
  assert.match(guard, /"candidate": candidate, "nativeLabel": nativeLabel/);
});

test('T03 positions positive fixtures within the actual native navigation boundary', () => {
  const reveal = presentationTests.slice(presentationTests.indexOf('func revealNativeTarget('),
    presentationTests.indexOf('final class PresentationUITests'));
  assert.match(reveal, /if toggle\.exists && toggle\.frame\.minY < webView\.frame\.maxY \{\s*usableBottom = toggle\.frame\.minY/);
  assert.match(reveal, /\["Library", "Search"\], "Home", "Home"/);
  assert.match(reveal, /frame\.minY >= barBand && frame\.minY < usableBottom \{\s*usableBottom = frame\.minY/);
  assert.doesNotMatch(presentationTests, /bottomClearance/);
  const positiveReveal = presentationTests.slice(presentationTests.indexOf('private func passiveRevealFrame('),
    presentationTests.indexOf('private func verifyPassiveAuditTexts('));
  assert.match(positiveReveal, /let height = \(rect\["height"\] as\? NSNumber\)\?\.doubleValue/);
  assert.match(positiveReveal, /let reservedHeight = height \* webFrame\.width \/ viewport/);
  assert.match(positiveReveal, /height: webFrame\.height - reservedHeight/);
  assert.doesNotMatch(positiveReveal, /toggle|barBand|mobile-nav-hidden/);
  assert.match(positiveReveal, /for attempt in 0\.\.\.8 \{\s*settledFrame\(of: element\)\s*let state = try freshPassiveState\(of: app\)/);
  assert.match(positiveReveal, /if previousSign != 0 && sign != previousSign \{ gain \/= 2 \}/);
  assert.match(positiveReveal, /usableFrame\.contains\(targetFrame\)/);
  assert.match(positiveReveal, /guard attempt < 8 else \{\s*XCTFail/);
  assert.match(presentationTests, /try revealPassiveAuditTarget\(element, in: app\)/);
  const guard = presentationTests.slice(presentationTests.indexOf('private func acceptPassiveFinding('),
    presentationTests.indexOf('private func performAccessibilityAudit('));
  assert.doesNotMatch(guard, /revealNativeTarget|revealPassiveAuditTarget|thenDragTo|swipe/);
});

test('T03 reveals nearby passive text without an overshooting native drag', () => {
  const reveal = presentationTests.slice(presentationTests.indexOf('private func revealPassiveAuditTarget('),
    presentationTests.indexOf('func testPassiveRevealFrameReservesTheCompleteMeasuredBar()'));
  assert.match(reveal, /element\.isHittable && usableFrame\.contains\(targetFrame\)/);
  assert.match(reveal, /if abs\(displacement\) <= usableFrame\.height \/ 2 \{\s*start\.press\(forDuration: 0\.1, thenDragTo: end,\s*withVelocity: \.slow, thenHoldForDuration: 0\.2\)\s*\} else \{\s*start\.press\(forDuration: 0\.1, thenDragTo: end\)/);
});

test('T03 proves passive text inside the bottom bar tap search only after lifting it clear, then restores the top', () => {
  const auditStart = presentationTests.indexOf('private func performAccessibilityAudit(');
  const liftStart = presentationTests.indexOf('private static let bottomBarTapReach');
  const liftEnd = presentationTests.indexOf('func testBottomBarTapReachUsesTheMeasuredSEGeometry()');
  assert.ok(auditStart >= 0 && liftStart > auditStart && liftEnd > liftStart,
    'the bottom-bar lift follows the audit handler, outside the guard slice');
  const audit = presentationTests.slice(auditStart, liftStart);
  // The classifier keeps text the bar covers; a lift that fails is a failure, never an ordinary tap
  // that WebKit would send to the bar, as run 52531797334's SE did.
  assert.match(audit, /classifyBottomNavigationOcclusion\(element, in: app, routeState: routeState\)[\s\S]*?if let proved = try self\.acceptPassiveFindingClearOfBottomBar\(\s*element, in: app, routeState: routeState\) \{\s*if proved \{[\s\S]*?return true\s*\}\s*\} else if try self\.acceptPassiveFinding\(element, in: app, routeState: routeState\) \{/);
  const lift = presentationTests.slice(liftStart, liftEnd);
  assert.match(lift, /private static let bottomBarTapReach: CGFloat = 16\r?\n/);
  assert.match(lift, /textFrame\.maxY <= barTop else \{ return nil \}/);
  assert.match(lift, /\(proof\["scrollY"\] as\? NSNumber\)\?\.doubleValue == 0,/);
  assert.match(lift, /let navigation = proof\["navigationOcclusions"\] as\? \[String: Any\],/);
  // The lift stays inside the scroll where the page keeps its bar in view, so neither the bar nor
  // its class moves under the proof.
  assert.match(lift, /private static let bottomBarStaysWithin = 32\.0\r?\n/);
  assert.match(read('src/js/main.js'), /const y = Math\.max\(0, window\.scrollY\);[\s\S]*?if \(y <= 32 \|\| distance <= -16\) paint\(\);/);
  assert.match(lift, /let room = CGFloat\(Self\.bottomBarStaysWithin - scrolled\) \* scale\s*let travel = min\(needed \+ 24, room\)/);
  assert.match(lift, /withVelocity: \.slow, thenHoldForDuration: 0\.2\)/);
  assert.match(lift, /cleared = routeKept && barKept && \(remaining \?\? 1\) <= 0 && frame\.maxY <= barTop && element\.isHittable/);
  // The proof itself is unchanged, mutation check included.
  assert.match(lift, /if cleared \{\s*proved = try acceptPassiveFinding\(element, in: app, routeState: routeState\)\r?\n/);
  assert.doesNotMatch(lift, /checksDOMUnchanged/);
  assert.match(lift, /let atTop = afterY == 0 && afterX == scrollX/);
  assert.match(lift, /let unchanged = afterDOM == dom && afterClass == navigationClass && restoredFrame == textFrame/);
  assert.match(lift, /if proved \{\s*XCTAssertTrue\(restored,[\s\S]*?return cleared && proved && restored/);
});

test('phone-bar reveal avoids the added toggle query in wide native fixtures', () => {
  const reveal = presentationTests.slice(presentationTests.indexOf('func revealBottomBar('),
    presentationTests.indexOf('func revealNativeTarget('));
  assert.match(reveal, /let webView = app\.webViews\.firstMatch\s*[\s\S]*?guard webView\.frame\.width <= 880 else \{ return \}\s*let toggle = app\.descendants/);
});

test('first-run tile uses a precise native reveal without changing shared helper defaults', () => {
  const reveal = presentationTests.slice(presentationTests.indexOf('func revealNativeTarget('),
    presentationTests.indexOf('final class PresentationUITests'));
  assert.match(reveal, /precise: Bool = false/);
  assert.match(reveal, /if precise && abs\(displacement\) <= usableFrame\.height \/ 2 \{\s*start\.press\(forDuration: 0\.1, thenDragTo: end,\s*withVelocity: \.slow, thenHoldForDuration: 0\.2\)\s*\} else \{\s*start\.press\(forDuration: 0\.1, thenDragTo: end\)/);
  assert.match(reveal, /let frame = settledFrame\(of: element\)\s*if element\.isHittable && frame\.minY >= usableFrame\.minY\s*&& frame\.maxY <= usableBottom/);
  assert.match(reveal, /revealBottomBar\(in: app\)/);
  const firstRun = presentationTests.slice(
    presentationTests.indexOf('func testFirstRunHomeLinksHaveNativeTargetsAtDefaultAndLargestTextSizes()'),
    presentationTests.indexOf('private func assertNoSeparateTextTarget('));
  assert.match(firstRun, /revealNativeTarget\(link, in: app, precise: true\)/);
  assert.match(presentationTests, /revealNativeTarget\(scopePicker, in: app\)/);
  assert.match(launchTests, /revealNativeTarget\(finish, in: reader\)/);
});

test('T03 passive DOM digest stays strict about navigation visibility', () => {
  const digest = debugSupport.slice(debugSupport.indexOf('const domDigest = async () => {'),
    debugSupport.indexOf('window.__recapPassiveGuard = Object.freeze({'));
  assert.match(digest, /const clone = document\.documentElement\.cloneNode\(true\);/);
  assert.doesNotMatch(digest, /classList|mobile-nav-hidden|rail-header/);
});

test('the SE privacy scroll diagnostic skips unless its dedicated run opts in', () => {
  const start = presentationTests.indexOf('func testSEPrivacyScrollDiagnostic() throws {');
  const head = presentationTests.slice(start, presentationTests.indexOf('let app = launch(', start));
  assert.match(head, /guard ProcessInfo\.processInfo\.environment\["RECAP_RUN_SE_SCROLL_DIAGNOSTIC"\] == "1" else \{\s*throw XCTSkip\(/);
});

test('T03 positions a partially covered Data heading before its native audit', () => {
  const core = presentationTests.slice(
    presentationTests.indexOf('func testCoreScreensPassAccessibilityAuditsAtDefaultAndLargestTextSizes()'),
    presentationTests.indexOf('func testPassiveGuardChecksHiddenARIAControlsWithoutExemptingLabels()'));
  assert.match(core, /positionsDataAudit: UIDevice\.current\.userInterfaceIdiom == \.phone/);
  assert.match(core, /if name == "data" \{\s*try prepareDataAuditHeading\(in: app\)\s*\}[\s\S]*?try performAccessibilityAudit/);
  const preflight = presentationTests.slice(
    presentationTests.indexOf('private func partiallyOverlapsNavigation('),
    presentationTests.indexOf('func testCoreScreensPassAccessibilityAuditsAtDefaultAndLargestTextSizes()'));
  assert.match(presentationTests, /dataAuditPositioner\.setAttribute\('aria-label', 'Prepare Data audit'\)/);
  assert.match(preflight, /navigationFrame\.intersects\(nativeCrop\) && !navigationFrame\.contains\(nativeCrop\)/);
  assert.match(preflight, /guard partial else \{[\s\S]*?return\s*\}[\s\S]*?positioner\.tap\(\)/);
  assert.match(preflight, /XCTAssertFalse\(positioner\.exists, "an unneeded positioner is removed without a tap"/);
  assert.match(preflight, /XCTAssertEqual\(afterFocus, beforeFocus, "skipping positioning preserves the focused element"/);
  assert.match(preflight, /positioner\.tap\(\)/);
  assert.match(preflight, /XCTAssertFalse\(positioner\.exists, "the positioning control is removed before the audit"/);
  assert.match(preflight, /XCTExpectFailure\("Without positioning, the measured heading overlaps navigation"/);
  assert.match(preflight, /XCTAssertEqual\(after\["href"\] as\? String, before\["href"\] as\? String/);
  assert.match(preflight, /XCTAssertEqual\(afterFocus, beforeFocus, "positioning preserves the focused element"/);
  assert.match(preflight, /XCTAssertNil\(position\["error"\]/);
  assert.match(preflight, /XCTAssertTrue\(moved, "a partially covered native heading is positioned"/);
  assert.match(preflight, /XCTAssertLessThanOrEqual\(headingBottom, navigationTop/);
  assert.match(preflight, /XCTAssertGreaterThanOrEqual\(buttonTop, navigationTop/);
  assert.match(preflight, /XCTAssertGreaterThanOrEqual\(titleTop, 0/);
  assert.match(preflight, /let afterNavigation = try XCTUnwrap\(afterProof\["navigationOcclusions"\]/);
  assert.match(preflight, /XCTAssertFalse\(owners\.contains \{ \$0\["label"\] as\? String == "Reading data" \}/);
  assert.match(preflight, /record\("t03-data-audit-position"/);
  assert.match(presentationTests, /CGRect\(x: 29, y: 745, width: 332, height: 10\)/);
  assert.match(presentationTests, /CGRect\(x: 0, y: 753, width: 390, height: 91\)/);
  assert.match(presentationTests, /XCTAssertTrue\(partiallyOverlapsNavigation\(partialCrop/);
  assert.match(presentationTests, /XCTAssertFalse\(partiallyOverlapsNavigation\(fullyCoveredCrop/);
  assert.match(presentationTests, /XCTAssertFalse\(partiallyOverlapsNavigation\(clearCrop/);
});

function dataAuditPositionerHarness({
  headingTop = 698, headingBottom = 728, navigationTop = 706, navigationBottom = 797, missingAction = false,
  focusAfterRemoval = 'body',
} = {}) {
  const definition = presentationTests.match(/private static let dataAuditPositioner = #"""([\s\S]*?)"""#/);
  assert.ok(definition, 'the native test contains the positioning script');
  const listeners = new Map();
  const scrolls = [];
  let focusOptions = null;
  const rectangle = (value) => ({ toJSON: () => value });
  const heading = { getBoundingClientRect: () => rectangle({ top: headingTop, bottom: headingBottom }) };
  const navigation = { getBoundingClientRect: () => rectangle({ top: navigationTop, bottom: navigationBottom }) };
  const action = {
    closest: () => ({ querySelector: () => heading }),
    getBoundingClientRect: () => rectangle({ top: 736, bottom: 784 }),
  };
  const title = {
    isConnected: true,
    getBoundingClientRect: () => rectangle({ top: 76, bottom: 118 }),
    focus(options) { focusOptions = options; if (title.isConnected) document.activeElement = title; },
    blur() { document.activeElement = body; },
  };
  const body = { isConnected: true, append(element) { element.isConnected = true; }, focus() {} };
  const document = {
    activeElement: title,
    body,
    createElement() {
      return {
        isConnected: false,
        style: {},
        setAttribute() {},
        addEventListener(type, handler) { listeners.set(type, handler); },
        remove() {
          this.isConnected = false;
          if (document.activeElement === this) document.activeElement = focusAfterRemoval === 'title' ? title : body;
        },
      };
    },
    querySelector: () => navigation,
    getElementById(id) {
      if (id === 'btn-export-json') return missingAction ? null : action;
      if (id === 'data-h') return title;
      if (id === 'view-data') return { hidden: false };
      return null;
    },
  };
  const context = {
    document,
    window: { scrollBy: (_x, y) => scrolls.push(y) },
    getComputedStyle: () => ({ position: 'fixed' }),
    innerHeight: navigationBottom,
    scrollY: 0,
  };
  runInNewContext(`let dataAuditPosition = null;
    let dataAuditPositioner = null;
    let dataAuditGeometry = null;
    let dataAuditSynchronize = null;
    ${definition[1]}
    globalThis.fixture = {
      control: dataAuditPositioner,
      synchronize: (view) => dataAuditSynchronize?.(view, document.activeElement),
      result: () => dataAuditPosition,
    };`, context);
  return { ...context.fixture, document, listeners, scrolls, title, focusOptions: () => focusOptions };
}

test('T03 positioning restores the focused Data element without scrolling it', () => {
  for (const focusTiming of ['before-pointer', 'after-pointer', 'without-pointer', 'monitor-during-tap']) {
    const fixture = dataAuditPositionerHarness();
    fixture.synchronize('view-home');
    assert.equal(fixture.control.isConnected, true);
    assert.equal(fixture.control.hidden, true);
    fixture.synchronize('view-data');
    assert.equal(fixture.control.hidden, false);
    if (focusTiming !== 'after-pointer') fixture.document.activeElement = fixture.control;
    if (focusTiming !== 'without-pointer') fixture.listeners.get('pointerdown')?.();
    if (focusTiming === 'after-pointer') fixture.document.activeElement = fixture.control;
    if (focusTiming === 'monitor-during-tap') fixture.synchronize('view-data');
    fixture.listeners.get('click')();
    assert.equal(fixture.document.activeElement, fixture.title, 'the original Data focus is restored');
    assert.equal(fixture.focusOptions()?.preventScroll, true);
    assert.deepEqual(fixture.scrolls, [26]);
    assert.equal(fixture.control.isConnected, false);
    assert.equal(fixture.result()?.error, undefined);
  }
});

test('T03 positioning restores body focus even if removing the control focuses the heading', () => {
  const fixture = dataAuditPositionerHarness({ focusAfterRemoval: 'title' });
  fixture.document.activeElement = fixture.document.body;
  fixture.synchronize('view-data');
  fixture.listeners.get('pointerdown')?.();
  fixture.document.activeElement = fixture.control;
  fixture.listeners.get('click')();
  assert.equal(fixture.document.activeElement, fixture.document.body);
  assert.equal(fixture.result()?.error, undefined);
  assert.deepEqual(fixture.scrolls, [26]);
});

test('T03 refuses to position if the previous focus is no longer connected', () => {
  const fixture = dataAuditPositionerHarness();
  fixture.synchronize('view-data');
  fixture.title.isConnected = false;
  fixture.document.activeElement = fixture.control;
  fixture.listeners.get('click')();
  assert.match(fixture.result()?.error ?? '', /cannot restore the previous focus/);
  assert.deepEqual(fixture.scrolls, []);
  assert.equal(fixture.control.isConnected, false);
});

test('T03 removes the unneeded positioner without a tap or scroll', () => {
  for (const geometry of [
    { headingTop: 650, headingBottom: 680 },
    { headingTop: 719, headingBottom: 749 },
    { headingTop: 698, headingBottom: 728, navigationTop: 803, navigationBottom: 894 },
    { headingTop: 698, headingBottom: 728, navigationTop: 590, navigationBottom: 647 },
  ]) {
    const fixture = dataAuditPositionerHarness(geometry);
    fixture.synchronize('view-data');
    assert.equal(fixture.control.isConnected, false, 'clear or fully covered headings need no control');
    assert.equal(fixture.document.activeElement, fixture.title);
    assert.deepEqual(fixture.scrolls, []);
    assert.equal(fixture.result()?.error, undefined);
  }
  const missing = dataAuditPositionerHarness({ missingAction: true });
  missing.synchronize('view-data');
  assert.equal(missing.control.isConnected, false);
  assert.match(missing.result()?.error ?? '', /geometry/i);
});

test('T03 scrolls the measured Data heading clear without partly exposing the next action', () => {
  const definition = presentationTests.match(/const dataAuditScrollDistance = ([\s\S]*?\n\s*\});/);
  assert.ok(definition, 'the native audit uses the measured positioning calculation');
  const distance = runInNewContext(`(${definition[1]})`);
  const navigation = { top: 706, bottom: 797 };
  const heading = { top: 698, bottom: 728 };
  const button = { top: 736, bottom: 784 };
  const scroll = distance(navigation, heading, button, true, 797);
  assert.equal(scroll, 26);
  assert.ok(heading.bottom - scroll < navigation.top);
  assert.ok(button.top - scroll > navigation.top);
  assert.equal(distance(navigation, { top: 719, bottom: 749 }, button, true, 797), 0);
  assert.equal(distance(navigation, { top: 650, bottom: 680 }, button, true, 797), 0);
  assert.equal(distance(navigation, heading, button, false, 797), 0);
  assert.equal(distance(navigation, heading, button, true, 798), 0);
  assert.throws(() => distance(navigation, heading, { top: 729 }, true, 797), /clearance/);
});

test('T03 unmatched-text diagnostics retain actual Range fragments and the same sampled DOM hit targets', () => {
  assert.match(debugSupport, /textGeometry: texts\.map/);
  assert.match(debugSupport, /fragments: \[\.\.\.range\.getClientRects\(\)\]/);
  assert.match(debugSupport, /points: fragmentPoints\(fragment\)\.map/);
  assert.match(debugSupport, /ownerContains: element\.contains\(hit\)/);
  assert.match(debugSupport, /selector: path\(hit\)/);
});

test('T03 measures fixed bottom navigation occlusion separately from passive text ownership', () => {
  assert.match(debugSupport, /const navigationOcclusions = \(\) =>/);
  assert.match(debugSupport, /getComputedStyle\(navigation\)\.position !== 'fixed'/);
  assert.match(debugSupport, /navigationRect\.bottom !== innerHeight/);
  assert.match(debugSupport, /inNavigation: Boolean\(hit && sidebar\.contains\(hit\)\)/);
  assert.match(debugSupport, /ownerContains: element\.contains\(hit\)/);
  assert.match(debugSupport, /element\.closest\('#sidebar'\)/);
  assert.match(presentationTests, /navigationOcclusions: window\.__recapPassiveGuard\.navigationOcclusions\(\)/);
  assert.match(presentationTests, /private func classifyBottomNavigationOcclusion\(/);
  assert.match(presentationTests, /navigationFrame\.contains\(nativeCrop\)/);
  assert.match(presentationTests, /ownerFrame\.contains\(nativeCrop\)/);
  assert.match(presentationTests, /samples\.allSatisfy/);
  assert.match(presentationTests, /"t03-bottom-navigation-occlusion"/);
  const guard = presentationTests.slice(presentationTests.indexOf('private func acceptPassiveFinding('),
    presentationTests.indexOf('private func performAccessibilityAudit('));
  assert.doesNotMatch(guard, /classifyBottomNavigationOcclusion/);
});

test('T03 occlusion classification requires passivity, reachability and a live navigation check', () => {
  assert.doesNotMatch(debugSupport, /findingIsNavigation: false/);
  assert.match(debugSupport, /label, owner: path\(element\), passive: passive\(element\),/);
  assert.match(debugSupport, /ariaControls: associatedAriaControls\(element\),/);
  assert.match(debugSupport, /reachability: reachability\(element, ownerRect, navigationRect\),/);
  assert.match(debugSupport, /navigationTexts: navigationTexts\(sidebar, label\)/);
  assert.match(debugSupport, /reachable: blockers\.length === 0 && rect\.height <= navigationRect\.top && lift <= remaining/);
  assert.match(debugSupport, /style\.position === 'fixed' \|\| style\.position === 'sticky'/);
  const classifier = presentationTests.slice(
    presentationTests.indexOf('private func classifyBottomNavigationOcclusion('),
    presentationTests.indexOf('private func acceptPassiveFinding('));
  assert.match(classifier, /nativeControlOwnsText\(label: label, frame: nativeCrop, in: app\)/);
  assert.match(classifier, /navigationFrames\.contains \{ \$0\.intersects\(nativeCrop\) \}/);
  assert.match(classifier, /guard passive \|\| mutant == \.ignoresPassivity, reachable \|\| mutant == \.ignoresReachability,\s+ariaAbsent else/);
  assert.match(classifier, /"t03-bottom-navigation-occlusion-rejected"/);
  assert.match(classifier, /"t03-bottom-navigation-occlusion-changed"/);
  const guard = presentationTests.slice(presentationTests.indexOf('private func acceptPassiveFinding('),
    presentationTests.indexOf('private func performAccessibilityAudit('));
  assert.match(guard, /nativeControlOwnsText\(label: nativeLabel, frame: element\.frame, in: app\)/);
  assert.doesNotMatch(presentationTests, /app\.webViews\.firstMatch\.buttons, app\.webViews\.firstMatch\.links/);
  for (const type of ['checkBox', 'switch', 'radioButton', 'textField', 'slider', 'popUpButton', 'tab']) {
    assert.match(presentationTests, new RegExp(`\\.${type},`));
  }
});

test('T03 native occlusion fixtures keep above-bar crops and owner hits rejected and add live negatives', () => {
  assert.match(presentationTests, /"above-navigation"/);
  assert.match(presentationTests, /"owner-hit"/);
  assert.doesNotMatch(presentationTests, /"navigation-finding"/);
  assert.match(presentationTests, /"t03-bottom-navigation-fixtures"/);
  assert.match(presentationTests, /occlusion-mutant/);
  assert.match(presentationTests, /measuredCrop = CGRect\(x: 29, y: 766, width: 332, height: 10\)/);
  assert.match(presentationTests, /navigationFrame\.minY - 1/);
  assert.match(presentationTests, /findingIsNavigation/);
  assert.match(presentationTests, /sample\["ownerContains"\] as\? Bool == false/);
  const live = presentationTests.slice(
    presentationTests.indexOf('func testBottomNavigationOcclusionRejectsLiveInteractiveLabelUnreachableAndNavigationOwners()'),
    presentationTests.indexOf('func testPassiveGuardRejectsReviewedPointerdownThatChangesThePage()'));
  assert.match(live, /launch\(route: "guard-occlusion"\)/);
  for (const [name, mutant] of [['interactive owner', 'ignoresPassivity'], ['label-linked owner', 'ignoresPassivity'],
    ['unreachable owner', 'ignoresReachability'], ['navigation finding', 'ignoresNavigation']]) {
    assert.match(live, new RegExp(`\\("${name}", "Occ [a-z]+", \\.${mutant}\\)`));
  }
  assert.match(live, /options\.isStrict = true/);
  assert.match(presentationTests, /fixtureMode === 'guard-occlusion'/);
  assert.match(presentationTests, /<label for="ios-occlusion-check">Occ label<\/label>/);
  assert.match(presentationTests, /row\.children\[1\]\.addEventListener\('keydown'/);
  assert.match(presentationTests, /fixed\.style\.cssText = `position:fixed;/);
  assert.match(presentationTests, /sidebar\.append\(navigationText\)/);
});

test('T03 drives a reviewed pointerdown through the passive guard and sees the no-change tap reject it', () => {
  assert.match(presentationTests, /fixtureMode === 'guard-reviewed-pointer'/);
  assert.match(presentationTests, /document\.getElementById\('home-updates'\)/);
  const test = presentationTests.slice(
    presentationTests.indexOf('func testPassiveGuardRejectsReviewedPointerdownThatChangesThePage()'),
    presentationTests.indexOf('func testPassiveGuardRejectsTooltipAndGlobalPointerDOMChangesAfterNativeTaps()'));
  assert.match(test, /XCTAssertEqual\(reviewed\["globalValid"\] as\? Bool, true/);
  assert.match(test, /let accepted = try acceptPassiveFinding\(element, in: app, routeState: before\)/);
  assert.match(test, /XCTAssertNotEqual\(beforeDOM, afterDOM/);
  assert.match(test, /checksDOMUnchanged: false/);
  assert.match(test, /pointer-mutant/);
  assert.match(presentationTests, /afterProof\["dom"\] as\? String == dom \|\| !checksDOMUnchanged/);
});

test('T03 keeps full proof attachments with compact console summaries and records Close before its one tap', () => {
  assert.match(presentationTests, /summary: \[String: Any\]\? = nil/);
  assert.match(presentationTests, /JSONSerialization\.data\(withJSONObject: summary \?\? value/);
  assert.match(presentationTests, /let attachment = XCTAttachment\(string: json\)/);
  assert.match(presentationTests, /record\("t03-read-close-before-/);
  assert.match(presentationTests, /"hittable": close\.isHittable/);
  assert.match(presentationTests, /XCTWaiter\.wait\(for: \[closeReady\], timeout: 30\)[\s\S]*?close\.tap\(\)/);
});

test('iOS restore warnings stay visible as descriptions of real file controls, not passive exemptions', () => {
  const controller = appSource('WebViewController');
  assert.match(controller, /const input = document\.getElementById\(target\.htmlFor\)/);
  assert.match(controller, /input\?\.getAttribute\('aria-describedby'\)/);
  assert.match(controller, /target\.setAttribute\('aria-describedby', describedBy\)/);
  assert.match(controller, /restore-complete-hint[\s\S]*?restore-file-hint[\s\S]*?restore-history-hint/);
  assert.match(controller, /hint\.setAttribute\('aria-hidden', 'true'\)/);
  assert.match(debugSupport, /\[aria-labelledby\], \[aria-describedby\]/);
  assert.match(debugSupport, /control\.getAttribute\('aria-describedby'\)/);
});

test('T03 Read close diagnostics distinguish the action, callback, and UIKit completion', () => {
  const readSheet = read('packaging/ios/RecapPage/ReadSheetController.swift');
  const controller = appSource('WebViewController');
  const tests = read('packaging/ios/RecapPageUITests/PresentationUITests.swift');

  assert.match(readSheet, /recordReadSheetClose\("close-action-invoked"\)/);
  assert.match(readSheet, /recordReadSheetClose\("controller-close-requested"\)/);
  assert.match(controller, /recordReadSheetClose\("parent-close-callback"\)/);
  assert.match(controller, /recordReadSheetClose\("dismiss-requested"\)/);
  assert.match(controller, /recordReadSheetClose\("dismissal-completed"\)/);
  assert.match(debugSupport, /"readSheetCloseEvents": readSheetCloseEvents/);
  assert.ok(tests.includes('t03-read-close-\\(category.rawValue)'));
  assert.ok(tests.includes('closing Read dismisses its sheet; close recorder: \\(closeEvents)'));
});

test('the iOS token overlay matches the phone layer root specificity', () => {
  const phone = read('packaging/android/web/mobile.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const overlay = read('packaging/ios/web/ios.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(phone, /^:root\s*\{/m, 'the phone layer declares its tokens on :root');
  assert.match(overlay, /^:root\s*\{/m, 'the later iOS overlay must not lose token overrides to :root');
});

test('iOS hit-area text wrappers receive token-sized line boxes', () => {
  const overlay = read('packaging/ios/web/ios.css');
  const launcher = read('packaging/ios/web/launcher.css');
  assert.match(overlay, /:root \.skip-link\s*\{[^}]*line-height:\s*var\(--target\);[^}]*padding-block:\s*0;/s);
  assert.doesNotMatch(overlay, /reader-closure-faq/);
  assert.match(launcher, /#fallback,\s*#return\s*\{[^}]*line-height:\s*var\(--target-touch,\s*48px\);[^}]*padding-block:\s*0;/s);
});

test('iOS Back, Continue and Preview inline controls retain token-sized native line boxes', () => {
  const overlay = read('packaging/ios/web/ios.css');
  assert.match(overlay, /:root \.app-back\.quiet,\s*:root #preview-secondary :is\(button, a\)\s*\{[^}]*min-width:\s*var\(--target\);[^}]*min-height:\s*var\(--target\);[^}]*line-height:\s*max\(var\(--target\), 1\.5em\);/s);
  assert.match(overlay, /@media \(max-width: 620px\) \{\s*:root #chero-actions > :is\(button, a\) \{[^}]*min-width:\s*var\(--target\);[^}]*min-height:\s*var\(--target\);[^}]*line-height:\s*max\(var\(--target\), 1\.5em\);/s,
    'the phone card\'s inline quiet actions are target-sized only where they are inline');
  assert.match(overlay, /:root \.app-back > \.gi\s*\{\s*display:\s*none;/);
  assert.match(overlay, /:root \.app-back-label\s*\{\s*display:\s*inline;/);
  assert.match(overlay, /:root \.app-back::before\s*\{[^}]*content:\s*"\u2039"\s*\/\s*"";/s);
});

test('iOS actions expose their named parent and track hidden Back, Continue and Preview controls', () => {
  const controller = appSource('WebViewController');
  const script = controller.match(/private static let accessibleTargetScript = #"""([\s\S]*?)"""#/)[1];
  // Home's saved lists have no heading link since the owner restored the 6.0.0 layout.
  assert.doesNotMatch(script, /#home-yours \.sec-h a/);
  const visualChild = () => ({
    setAttribute(key, value) { this[key] = value; },
    getAttribute(key) { return this[key] ?? null; },
    append() {},
  });
  const makeControl = (id, name, hidden = false) => {
    const attributes = new Map([['aria-label', name]]);
    return {
      id, hidden, dataset: {}, innerText: name, childNodes: [],
      children: [visualChild()],
      matches: (selector) => selector.split(',').some((part) =>
        (id === 'back' && part.trim() === '.app-back')
          || (id === 'preview-copy' && part.trim() === '#preview-secondary button')
          || (id === 'preview-link' && part.trim() === '#preview-secondary a')
          || (id.startsWith('btn-chero-') && part.trim() === '#chero-actions button')),
      getAttribute: (key) => attributes.get(key) ?? null,
      setAttribute: (key, value) => attributes.set(key, value),
      removeAttribute: (key) => attributes.delete(key),
    };
  };
  const textControl = (selector, label) => {
    const control = makeControl('', label);
    control.selector = selector;
    control.removeAttribute('aria-label');
    control.children = [];
    control.childNodes = [{
      nodeType: 3, textContent: label,
      replaceWith(span) { control.children = control.childNodes = [span]; },
    }];
    return control;
  };
  const staticTargets = [
    textControl('#sidebar-nav a.ri[data-view="library"]', 'Library'),
    textControl('#library-yours summary', 'Library summary'),
    textControl('#view-data [data-settings-jump]', 'Other backups'),
    textControl('#resume-restored-draft', 'Resume saved import'),
  ];
  const controls = [
    makeControl('back', 'Back'),
    makeControl('btn-chero-read', 'Open in Marvel app', true),
    makeControl('btn-chero-done', 'Mark read', true),
    makeControl('btn-chero-open', 'Open list: fixture'),
    makeControl('btn-chero-deferred', 'Deferred comics', true),
    makeControl('preview-copy', 'Use updated copy', true),
    makeControl('preview-link', 'Open Reading List'),
  ];
  let refresh;
  runInNewContext(script, {
    document: {
      documentElement: {},
      createElement: visualChild,
      querySelectorAll: (selector) => [...staticTargets, ...controls].filter((control) =>
        selector.split(',').some((part) => part.trim() === (control.selector ?? `#${control.id}`)
          || (control.id === 'back' && part.trim() === '.app-back')
          || (control.id === 'preview-copy' && part.trim() === '#preview-secondary button')
          || (control.id === 'preview-link' && part.trim() === '#preview-secondary a'))),
    },
    Node: { TEXT_NODE: 3 },
    MutationObserver: class {
      constructor(callback) { refresh = callback; }
      observe(_root, options) { assert.deepEqual(Array.from(options.attributeFilter), ['hidden']); }
    },
  });
  for (const control of [...staticTargets, ...controls]) {
    const name = control.selector ?? control.id;
    assert.equal(control.dataset.iosAccessibleTarget, 'true', name);
    assert.equal(control.getAttribute('aria-label'), control.innerText, name);
    assert.equal(control.children[0]['aria-hidden'], 'true', name);
    assert.equal(control.getAttribute('aria-hidden'), control.hidden ? 'true' : null, name);
  }
  for (const control of controls.slice(1)) {
    control.hidden = !control.hidden;
    refresh();
    assert.equal(control.getAttribute('aria-hidden'), control.hidden ? 'true' : null, control.id);
    control.setAttribute('aria-label', `${control.innerText} updated`);
    refresh();
    assert.equal(control.getAttribute('aria-label'), `${control.innerText} updated`, control.id);
    control.children = [];
    const text = {
      nodeType: 3, textContent: control.innerText,
      replaceWith(element) {
        control.childNodes = [element];
        control.children = [element];
      },
    };
    control.childNodes = [text];
    refresh();
    assert.equal(control.children[0]['aria-hidden'], 'true', `${control.id} repainted label`);
    assert.notEqual(control.childNodes[0], text, `${control.id} has no standalone text node`);
  }
});

test('iOS ships without the edge-swipe back gesture and leaves no path that turns it on', () => {
  for (const name of ['WebViewController', 'IosBridgeHandler', 'NavigationCoordinator', 'DebugSupport']) {
    assert.doesNotMatch(appSource(name), /allowsBackForwardNavigationGestures|onBackGestureChange|back-gesture|BackGesture/, name);
  }
  for (const file of ['packaging/ios/web/app.js', 'packaging/ios/web/bridge.js']) {
    assert.doesNotMatch(read(file), /watchModalDialogs|back-gesture|back gesture/, file);
  }
  assert.doesNotMatch(presentationTests, /RECAP_IOS_BACK_GESTURE_DIAGNOSTICS|swipeBack|LeftEdgeSwipe/);
});

test('iOS Back is tested against real taps and app popstate restoration on secondary screens only', () => {
  const nativeTest = presentationTests.slice(
    presentationTests.indexOf('func testBackRestoresHashHistoryOnlyFromSecondaryScreensAtDefaultAndLargestTextSizes()'),
    presentationTests.indexOf('func testFirstRunHomeLinksHaveNativeTargetsAtDefaultAndLargestTextSizes()'));
  assert.ok(nativeTest.length > 0);
  assert.match(nativeTest, /link\.tap\(\)/);
  assert.match(nativeTest, /back\.tap\(\)/);
  assert.match(nativeTest, /metrics\["historyPops"\] as\? Int == initialPops \+ 1/);
  assert.match(presentationTests, /window\.__recapProbeDocument \?\?= crypto\.randomUUID\(\);/);
  assert.match(presentationTests, /documentToken: window\.__recapProbeDocument/);
  const tokenScript = presentationTests.match(/window\.__recapProbeDocument \?\?= crypto\.randomUUID\(\);/)[0];
  let sequence = 0;
  const crypto = { randomUUID: () => `document-${++sequence}` };
  const currentDocument = { window: {}, crypto };
  runInNewContext(tokenScript, currentDocument);
  const firstToken = currentDocument.window.__recapProbeDocument;
  runInNewContext(tokenScript, currentDocument);
  assert.equal(currentDocument.window.__recapProbeDocument, firstToken);
  const reloadedDocument = { window: {}, crypto };
  runInNewContext(tokenScript, reloadedDocument);
  assert.notEqual(reloadedDocument.window.__recapProbeDocument, firstToken);
  assert.match(nativeTest, /let documentToken = try XCTUnwrap\(home\["documentToken"\] as\? String\)/);
  assert.match(nativeTest, /metrics\["documentToken"\] as\? String == documentToken/);
  assert.doesNotMatch(presentationTests, /timeOrigin/);
  assert.match(nativeTest, /abs\(y - homeY\) <= 1 && abs\(x - homeX\) <= 1/);
  assert.match(nativeTest, /homeDepth, startDepth \+ 3/);
  assert.match(nativeTest, /start\["initialEntry"\]/);
  assert.match(presentationTests, /const launchView = await waitFor\(\(\) => document\.querySelector\('\.view:not\(\[hidden\]\)'\)\?\.id, 'launch view'\);\s+await nextFrame\(\);\s+initialEntry = \{/);
  assert.match(nativeTest, /"Home is a tab root and shows no Back"/);
  assert.match(nativeTest, /"Library is a tab root and shows no Back"/);
  assert.match(nativeTest, /"Search is a tab root and shows no Back"/);
  assert.match(nativeTest, /back\.frame\.midX, webView\.frame\.midX/);
  assert.match(nativeTest, /backStyle\["iconDisplay"\] as\? String, "none"/);
  assert.match(nativeTest, /XCTAssertNotEqual\(try XCTUnwrap\(backStyle\["labelDisplay"\] as\? String\), "none"\)/);
  assert.match(nativeTest, /XCTAssertGreaterThan\(try XCTUnwrap\(backStyle\["labelWidth"\] as\? Double\), 0\)/);
  assert.match(nativeTest, /XCTAssertGreaterThan\(try XCTUnwrap\(backStyle\["labelHeight"\] as\? Double\), 0\)/);
  assert.match(nativeTest, /backStyle\["labelInsideControl"\] as\? Bool, true/);
  assert.match(nativeTest, /backStyle\["chevronContent"\] as\? String\)\.contains/);
  assert.doesNotMatch(nativeTest, /XCTAssertEqual\(backStyle\["labelDisplay"\]/);
  assert.doesNotMatch(nativeTest, /evaluateJavaScript|history\.back\(|location\.hash\s*=/);
});

test('iOS web controls expose one accessible target without changing visible layout', () => {
  const controller = appSource('WebViewController');
  const tests = read('packaging/ios/RecapPageUITests/PresentationUITests.swift');

  assert.match(controller, /private static let accessibleTargetScript = #"""/);
  assert.match(controller, /source:\s*Self\.accessibleTargetScript,[\s\S]*?injectionTime:\s*\.atDocumentEnd/);
  assert.match(controller, /const selector = '\.skip-link, #fallback, #return, \.brand, #home-updates-toggle, #btn-home-browse, #btn-home-add'/);
  assert.match(controller, /new MutationObserver\(applyAccessibleTargets\)\.observe\(document\.documentElement,\s*\{ childList: true, subtree: true, attributes: true, attributeFilter: \['hidden'\] \}\)/);
  assert.match(controller, /target\.dataset\.iosAccessibleTarget === 'true'/);
  assert.match(controller, /target\.innerText \|\| target\.textContent/);
  assert.match(controller, /child\.setAttribute\('aria-hidden', 'true'\)/);
  assert.match(controller, /visualText\.setAttribute\('aria-hidden', 'true'\)/);
  assert.match(controller, /node\.replaceWith\(visualText\)/);
  assert.match(controller, /target\.setAttribute\('aria-label', label\)/);
  assert.match(tests, /app\.staticTexts\["Skip to main content"\]\.exists/);
  assert.match(tests, /app\.staticTexts\["Continue manually"\]\.exists/);
  assert.match(tests, /XCTAssertGreaterThanOrEqual\(skipLink\.frame\.height,\s*44/);
  assert.match(tests, /XCTAssertGreaterThanOrEqual\(manualLink\.frame\.height,\s*48/);
  assert.match(tests, /app\.staticTexts\["Home"\]\.exists/);
  assert.match(tests, /XCTAssertGreaterThanOrEqual\(brandLink\.frame\.height,\s*44/);
  assert.match(tests, /app\.staticTexts\["What's new"\]\.exists/);
  assert.match(tests, /NSPredicate\(format: "label BEGINSWITH\[c\] %@", "What's new"\)/);
  assert.match(tests, /XCTAssertGreaterThanOrEqual\(updatesToggle\.frame\.height,\s*44/);
  assert.match(tests, /func testFirstRunHomeLinksHaveNativeTargetsAtDefaultAndLargestTextSizes/);
  assert.match(tests, /func testHomeStartingPointLinkIsOneNativeTargetAtDefaultAndLargestTextSizes/);
  assert.match(tests, /let displacement = frame\.midY - usableFrame\.midY/);
  assert.match(tests, /press\(forDuration: 0\.1, thenDragTo: end\)/);
  for (const selector of ['#sidebar-nav a.ri[data-view=', '#btn-chero-open', '.app-footer > a[data-view=', '.home-guide-link',
    '#home-new-reader a[href="#/new-to-comics"]']) {
    assert.ok(controller.includes(selector), `reviewed parent control ${selector}`);
  }
  // The New to comics? Critic's Picks shortcut left Home when Critic's Picks began leading Explore.
  assert.ok(!controller.includes('.home-picks-link'), 'a removed Home shortcut is still adapted');
  assert.match(presentationTests, /"Critic's Picks\. Recommended by Comic Book Herald\."/);
});

test('iOS hidden Continue actions leave the native tree and return when shown', () => {
  const controller = appSource('WebViewController');
  for (const id of ['btn-chero-read', 'btn-chero-done', 'btn-chero-deferred']) {
    assert.ok(controller.includes(`#${id}`));
  }
  assert.match(controller, /if \(control\.hidden\) control\.setAttribute\('aria-hidden', 'true'\)/);
  assert.match(controller, /else control\.removeAttribute\('aria-hidden'\)/);
  assert.match(controller, /attributeFilter: \['hidden'\]/);
  assert.match(presentationTests, /"hiddenContinueActions"/);
  assert.match(presentationTests, /"hidden Continue actions have no native Button nodes"/);
});

test('native screen audits wait for the expected live DOM route after navigation', () => {
  assert.match(presentationTests, /private func waitForActiveView/);
  assert.match(presentationTests, /state\["view"\] as\? String == view/);
  assert.match(presentationTests, /state\["tick"\] as\? Int[\s\S]*?tick > previousTick/);
  assert.match(presentationTests, /state\["href"\] as\? String[\s\S]*?url\.fragment/);
  assert.match(presentationTests, /link\.tap\(\)[\s\S]*?waitForActiveView\(app, view: view, route: route\)/);
  assert.match(presentationTests, /waitForActiveView\(app, view: view, route: route\)[\s\S]*?verifyPassiveAuditTexts/);
});

test('iOS Library and Search controls retain one named parent target', () => {
  const controller = appSource('WebViewController');
  for (const selector of [
    '.breadcrumb a', '#library-rated-shelf .btn', '#view-library .search-hub-card',
    '#view-add .search-hub-card', '#view-add summary', '.mobile-link[data-view="add"]',
  ]) {
    assert.ok(controller.includes(selector), `reviewed parent control ${selector}`);
  }
  assert.match(read('packaging/ios/web/ios.css'), /:root \.breadcrumb a\s*\{[^}]*min-width:\s*var\(--target\);/s);
});

test('passive audit guard tracks events only from document start in Debug presentation builds', () => {
  const support = read('packaging/ios/RecapPage/DebugSupport.swift');
  const controller = read('packaging/ios/RecapPage/WebViewController.swift');
  assert.match(support, /static let passiveAuditTrackingScript = #"""/);
  assert.match(support, /EventTarget\.prototype\.addEventListener/);
  assert.match(support, /EventTarget\.prototype\.removeEventListener/);
  assert.match(support, /globalInventoryValid/);
  assert.match(support, /enclosingFunction/);
  assert.match(controller, /source: DebugSupport\.passiveAuditTrackingScript,\s*injectionTime: \.atDocumentStart/);
  const withoutDebug = controller.replace(/#if DEBUG[\s\S]*?#endif/g, '');
  assert.doesNotMatch(withoutDebug, /passiveAuditTrackingScript|__recapPassiveGuard/);
});

test('passive audit guard reviews every observed global listener that press feedback registers', async () => {
  const { wirePressFeedback } = await import('../src/js/lib/pressFeedback.js');
  const observedType = new RegExp(debugSupport.match(/const observedType = \/(.+)\/;/)[1]);
  const approved = [...debugSupport.match(/const approved = \[([\s\S]*?)\]\.map/)[1]
    .matchAll(/\['(\w+)', (true|false), (true|false|null), '([^']+)', '(\w+)'\]/g)]
    .map(([, type, capture, passive, script, fn]) => [type, 'document', capture, passive, 'false', script, fn].join(' '));
  assert.equal(new Set(approved).size, approved.length, 'the reviewed inventory has no duplicate rows');
  const registered = [];
  const target = (name) => ({
    hidden: false,
    addEventListener(type, _listener, options) {
      const frame = new Error().stack.split('\n').find((line) => !line.includes('addEventListener')
        && /\(file:\/\/.+:\d+:\d+\)$/.test(line));
      const [, fn, url] = frame.match(/at (?:Object\.)?(\S+) \((file:\/\/.+):\d+:\d+\)$/);
      const script = fileURLToPath(url).split(sep).join('/').replace(/^.*\/src(?=\/js\/)/, '');
      registered.push({ type, target: name, capture: Boolean(options?.capture),
        passive: options?.passive == null ? null : Boolean(options.passive), once: Boolean(options?.once), script, fn });
    },
  });
  wirePressFeedback({ document: target('document'), window: target('window') });
  const observed = registered.filter(({ type }) => observedType.test(type))
    .map((r) => [r.type, r.target, r.capture, r.passive, r.once, r.script, r.fn].join(' '));
  assert.deepEqual(observed.sort(), [
    'contextmenu document true true false /js/lib/pressFeedback.js wirePressFeedback',
    'pointercancel document true true false /js/lib/pressFeedback.js wirePressFeedback',
    'pointerdown document true true false /js/lib/pressFeedback.js wirePressFeedback',
    'pointermove document true true false /js/lib/pressFeedback.js wirePressFeedback',
    'pointerup document true true false /js/lib/pressFeedback.js wirePressFeedback',
  ]);
  for (const identity of observed) assert.ok(approved.includes(identity), `reviewed: ${identity}`);
  for (const identity of [
    'pointerdown document true true false /js/main.js boot',
    'keydown document true null false /js/main.js boot',
  ]) assert.ok(approved.includes(identity), `reviewed cloud activity: ${identity}`);
  assert.equal(approved.length, 22, 'docs/IOS.md describes twenty-two reviewed handlers');
});

test('iOS backup controls keep file label activation and full-sized native summary targets', () => {
  const webController = read('packaging/ios/RecapPage/WebViewController.swift');
  const iosCss = read('packaging/ios/web/ios.css');
  assert.match(webController, /#view-data summary/);
  assert.match(webController, /#view-data \.backup-restore-label/);
  assert.match(webController, /target\.matches\('\.backup-restore-label'\)[\s\S]*?setAttribute\('role', 'button'\)[\s\S]*?setAttribute\('tabindex', '0'\)/);
  assert.match(webController, /event\.key === 'Enter' \|\| event\.key === ' '[\s\S]*?target\.click\(\)/);
  assert.match(iosCss, /:root #view-data \.backup-restore-label\s*\{[^}]*min-height:\s*var\(--target\)[^}]*line-height:\s*max\(var\(--target\), 1\.5em\)/s);
  assert.doesNotMatch(webController, /label.*setAttribute\('aria-hidden'/);
});

test('iOS Search reuses the named label target and retains its visible field description', () => {
  const controller = appSource('WebViewController');
  const css = read('packaging/ios/web/ios.css');
  const html = read('src/index.html');
  assert.ok(controller.includes('#form-search label[for="search-q"]'));
  assert.match(controller, /target\.matches\('#form-search label\[for="search-q"\]'\)[\s\S]*?setAttribute\('role', 'button'\)[\s\S]*?setAttribute\('tabindex', '0'\)/);
  assert.match(controller, /for \(const id of \[[^\]]*'search-hint'[^\]]*\]\)[\s\S]*?describedBy\.split\(\/\\s\+\/\)\.includes\(id\)\) hint\.setAttribute\('aria-hidden', 'true'\)/);
  assert.match(css, /:root #form-search label\[for="search-q"\]\s*\{[^}]*min-height:\s*var\(--target\)[^}]*line-height:\s*max\(var\(--target\), 1\.5em\)/s);
  assert.match(html, /id="search-q"[^>]*aria-describedby="search-hint search-help"/);
  assert.match(html, /<p id="search-hint" class="rail-hint">Type to find lists, universes, series and creators\. Press Enter to search comics online\./);
  for (const selector of ['#search-browse .search-quiet-links a', '#library-add .search-quiet-links a']) {
    assert.ok(controller.includes(selector), `${selector} is a named iOS target`);
  }
  // The iPad audit flagged each dropdown caption as a separate small target (run 48054590051), so
  // the caption names the dropdown directly and leaves the accessibility tree.
  assert.match(controller, /querySelectorAll\('\.filter-select > label\[for\]'\)[\s\S]*?dropdown\.setAttribute\('aria-label', name\)[\s\S]*?caption\.setAttribute\('aria-hidden', 'true'\)/);
  // The newest iPhone audit flagged the "Source:" prefix as a small target; the link already says it.
  assert.match(controller, /\.result-source a\[aria-label\^="Source of "\][\s\S]*?\/\^Sources\?:\$\/[\s\S]*?prefix\.setAttribute\('aria-hidden', 'true'\)/);
  // The scope dropdown is already a native, labeled control. The target script names each match
  // from its text, which for a select would replace "Show results for" with every option.
  assert.doesNotMatch(controller, /#search-scopes?\b/, 'the scope dropdown keeps its own label');
});

test('iOS text fields prevent focus zoom without shrinking larger text or changing shared fields', () => {
  const css = read('packaging/ios/web/ios.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = css.match(/:root :is\(input:not\(([^)]*)\),\s*textarea\)\s*\{\s*font-size:\s*max\(16px,\s*var\(--t-body\)\);?\s*\}/);
  assert.ok(rule, 'every typed field and every textarea has the 16px floor');
  const excluded = [...rule[1].matchAll(/\[type="(\w+)"\]/g)].map(([, type]) => type);
  for (const typed of ['text', 'search', 'url', 'number', 'email', 'tel', 'password']) {
    assert.ok(!excluded.includes(typed), `${typed} fields keep the floor`);
  }
  for (const path of ['src/styles.css', 'packaging/android/web/mobile.css']) {
    assert.doesNotMatch(read(path), /font-size:\s*max\(16px,/);
  }
});

test('native typing zoom proof requires a real focus event and leaves selects unmeasured', () => {
  const body = presentationTests.slice(
    presentationTests.indexOf('func testEditableFieldsLeaveNoFocusZoomAfterTypingAndDismissal'),
    presentationTests.indexOf('func testReadSheetPassesAccessibilityAuditAtDefaultAndLargestTextSizes'),
  );
  assert.doesNotMatch(presentationTests, /field-select/);
  assert.match(presentationTests, /monitor\.dataset\.focusCount = '0';[\s\S]*?document\.addEventListener\('focus',[\s\S]*?event\.target\.id === fieldId[\s\S]*?monitor\.dataset\.focusCount = String\(Number\(monitor\.dataset\.focusCount\) \+ 1\);[\s\S]*?\}, true\);/);
  assert.match(presentationTests, /focusCount: Number\(monitor\.dataset\.focusCount \?\? 0\)/);
  assert.match(body, /field\.tap\(\)[\s\S]*?field\.typeText\("Secret"\)[\s\S]*?state\["focusCount"\][\s\S]*?count > 0 else \{ return false \}/);
  assert.match(body, /XCTAssertGreaterThan\(count, 0, "\\\(route\) actually received focus"\)/);
});

test('native Search test measures the box label and the scope dropdown at 44 points and audits both text sizes', () => {
  assert.doesNotMatch(presentationTests, /add-other-methods|moreMethods/);
  const body = presentationTests.slice(
    presentationTests.indexOf('func testSearchLabelAndScopesMeetTargetsAndPassAuditAtDefaultAndLargestTextSizes'),
    presentationTests.indexOf('func testReadSheetPassesAccessibilityAuditAtDefaultAndLargestTextSizes'),
  );
  assert.ok(body.length > 0);
  const searchProbe = presentationTests.match(/else if route == "search" \{([\s\S]*?)\} else if route == "all"/)?.[1];
  assert.ok(searchProbe, 'Search has its own probe setup');
  assert.match(searchProbe, /await openRoute\(routes\[0\]\);[\s\S]*await openRoute\(routes\.find\(\(\{ name \}\) => name === 'search'\)\);/,
    'Search renders Home first so every reviewed passive DOM node exists');
  assert.match(searchProbe, /screens\.push\(snapshot\('view-add'\)\)/);
  assert.ok(searchProbe.includes('\\(Self.searchAuditPreparation)'), 'the Search probe installs its focus-release target');
  assert.match(body, /for category in \[UIContentSizeCategory\.large, \.accessibilityExtraExtraExtraLarge\]/);
  // The value separates the select from its same-named caption wrapper in the measured iPad tree.
  assert.match(body, /let scopeName = "Show results for"\s*let scopePicker = app\.webViews\.firstMatch\.descendants\(matching: \.other\)\.matching\(NSPredicate\(\s*format: "label == %@ AND value == %@", scopeName, "Top"\)\)/);
  assert.doesNotMatch(body, /for scope in \[/, 'the six scope buttons are gone');
  assert.match(body, /scopes\["chosen"\] as\? String == "top"/);
  assert.match(presentationTests, /chosen: document\.getElementById\('search-scope'\)\?\.value/);
  assert.match(presentationTests, /getElementById\('search-scopes'\)\.addEventListener\('change'/);
  assert.match(body, /XCTAssertGreaterThanOrEqual\(labelTarget\.frame\.height, 44/);
  assert.match(body, /XCTAssertGreaterThanOrEqual\(scopePicker\.frame\.width, 44/);
  assert.match(body, /XCTAssertGreaterThanOrEqual\(scopePicker\.frame\.height, 44/);
  for (const setup of [
    'if route == "all" || route == "search" || route == "history" || route.hasPrefix("guard-")',
    'route == "all" || route == "search" || route.hasPrefix("guard-") ? Self.passiveAuditProbe',
  ]) {
    assert.ok(presentationTests.includes(setup), `Search runs the full passive guard: ${setup}`);
  }
  assert.match(body, /verifyPassiveAuditTexts\(in: app, homeVisible: false\)[\s\S]*?performAccessibilityAudit\(of: app, allowsPassiveGuard: true\)/);
  assert.match(body, /"reviewedPassiveCases": acceptedTexts\.map\(\\\.label\)/);
  assert.match(body, /app\.staticTexts\.matching\(NSPredicate\(format: "label == %@", source\.label\)\)\.count, 0/);
  assert.match(body, /XCTAssertGreaterThanOrEqual\(source\.frame\.width, 44/);
  assert.match(body, /XCTAssertGreaterThanOrEqual\(source\.frame\.height, 44/);
  assert.doesNotMatch(body, /revealNativeTarget\(heading, in: app\)/,
    'the fixed preparation target does not need a capped scroll back from the last source');
  assert.match(body, /prepareAudit\.tap\(\)[\s\S]*?NSPredicate\(format: "exists == false"\)[\s\S]*?XCTWaiter\.wait\(for: \[preparationRemoved\], timeout: 15\)/);
  assert.match(body, /let beforeProof = try freshPassiveState\(of: app\)[\s\S]*?beforeProof\["searchAuditPrepared"\] as\? Bool, true[\s\S]*?XCTAssertEqual\(removalResult, \.completed[\s\S]*?beforeProof\["focusIsControl"\] as\? Bool, false/);
  assert.match(presentationTests, /searchAuditPrepared: window\.__recapSearchAuditPrepared === true/);
  assert.match(presentationTests, /visual:\s*visualViewport && \{[^}]*scale:\s*visualViewport\.scale/s);
  assert.match(body, /beforeProof\["guard"\][\s\S]*?guardState\["viewport"\][\s\S]*?viewportState\["visual"\][\s\S]*?visual\["scale"\][\s\S]*?XCTAssertEqual\(scale, 1, accuracy: 0\.001,[\s\S]*?verifyPassiveAuditTexts/);
  assert.match(body, /guardState\["scrollY"\][\s\S]*?XCTAssertEqual\(scrollY, 0,[\s\S]*?verifyPassiveAuditTexts/,
    'the fresh passive sample proves that preparation returned the document to the top');
  assert.match(body, /visual\["offsetTop"\][\s\S]*?XCTAssertEqual\(offsetTop, 0,[\s\S]*?verifyPassiveAuditTexts/,
    'the fresh passive sample proves that the visual viewport is also at the top');
  assert.match(body, /"t03-search-scopes-/);
});

test('Search audit preparation blurs, returns to the top and removes its own target', () => {
  const script = presentationTests.match(/private static let searchAuditPreparation = #"""([\s\S]*?)"""#/)?.[1];
  assert.ok(script, 'Search has explicit test-only audit preparation');
  const listeners = new Map();
  let attached = false;
  const button = {
    style: {},
    setAttribute() {},
    addEventListener(type, handler) { listeners.set(type, handler); },
    remove() { attached = false; },
  };
  const document = {
    activeElement: null,
    createElement() { return button; },
    body: { append(node) { assert.equal(node, button); attached = true; } },
  };
  const window = {
    scrollY: 0,
    scrollTo(x, y) {
      assert.equal(document.activeElement, document.body, 'focus is released before scrolling');
      assert.equal(window.__recapSearchAuditPrepared, false, 'scrolling precedes the completion marker');
      assert.equal(x, 0);
      assert.equal(y, 0);
      window.scrollY = y;
    },
  };
  runInNewContext(script, { document, window });
  assert.equal(attached, true);
  assert.equal(window.__recapSearchAuditPrepared, false, 'preparation is not claimed before the click');
  for (const focused of [button, {}]) {
    attached = true;
    window.scrollY = 2048;
    window.__recapSearchAuditPrepared = false;
    document.activeElement = {
      ...focused,
      blur() { document.activeElement = document.body; },
    };
    listeners.get('click')();
    assert.equal(window.__recapSearchAuditPrepared, true, 'the page records that its click handler ran');
    assert.equal(document.activeElement, document.body, 'neither the preparer nor another control retains focus');
    assert.equal(window.scrollY, 0, 'preparation returns from deep large-text results without native drags');
    assert.equal(attached, false, 'no test-only target remains during the audit');
  }
});

test('native passive fixtures establish hidden and ambiguous geometry under the real CSP', () => {
  const fixtures = presentationTests.match(/private static let passiveGuardFixtures = #"""([\s\S]*?)"""#/)?.[1];
  assert.ok(fixtures);
  assert.doesNotMatch(fixtures, /style="/);
  assert.match(fixtures, /text\.style\.display = 'none'/);
  assert.match(fixtures, /getComputedStyle\(text\)\.display/);
  assert.match(fixtures, /text\.style\.cssText = 'position:fixed;top:200px;left:20px'/);
  assert.match(fixtures, /duplicateFirst\.getBoundingClientRect\(\)/);
  assert.match(fixtures, /duplicateSecond\.getBoundingClientRect\(\)/);
});

test('native journal recovery reveals its action above navigation before asking for confirmation', () => {
  assert.match(launchTests, /revealNativeTarget\(finish, in: reader\)[\s\S]*?finish\.tap\(\)/);
  const finishTitle = read('src/js/views/data.js').match(/title: '(Finish restore\?)'/)[1];
  assert.ok(launchTests.includes(`reader.staticTexts["${finishTitle}"]`));
  assert.match(launchTests, /"journal-fault-confirmation-missing"/);
});

test('largest-text data headings wrap and overflow diagnostics identify heading text', () => {
  const overlay = read('packaging/ios/web/ios.css');
  const tests = read('packaging/ios/RecapPageUITests/PresentationUITests.swift');
  const docs = read('docs/IOS.md');

  assert.match(overlay, /:root\[data-ios-largest-text="true"\]\s+#view-data \.setgroup > h2\s*\{[^}]*overflow-wrap:\s*anywhere;/s);
  assert.match(overlay, /:root\[data-ios-largest-text="true"\]\s+#view-data #opt-theme\s*\{[^}]*white-space:\s*normal;/s);
  assert.match(tests, /dataSectionHeadings/);
  assert.match(tests, /XCTAssertEqual\(themeSelect\["whiteSpace"\] as\? String,\s*"normal"/);
  assert.match(tests, /XCTAssertLessThanOrEqual\(.*?themeSelect\["scrollWidth"\].*?themeSelect\["clientWidth"\]/s);
  assert.match(tests, /text:\s*heading\.textContent\.trim\(\)/);
  assert.match(tests, /textContent\.trim\(\)\.replace\(\/\\\\s\+\/g,\s*' '\)\.slice\(0,\s*100\)/);
  assert.match(tests, /headings\.first \{ \$0\["text"\] as\? String == "Preferences" \}/);
  assert.match(tests, /XCTAssertEqual\(preferences\["overflowWrap"\] as\? String,\s*"anywhere"/);
  assert.match(tests, /XCTAssertLessThanOrEqual\(.*?preferences\["scrollWidth"\].*?preferences\["clientWidth"\]/s);
  assert.match(tests, /dataCardDiagnostics/);
  assert.match(tests, /widestDescendants/);
  assert.match(tests, /overflowingDescendants/);
  assert.match(tests, /minWidth:\s*style\.minWidth/);
  assert.match(tests, /whiteSpace:\s*style\.whiteSpace/);
  assert.match(tests, /matchingRules/);
  assert.match(tests, /selector:\s*rule\.selectorText/);
  assert.match(tests, /minWidth:\s*rule\.style\.minWidth/);
  assert.match(docs, /Backup &\s+settings section headings can wrap/i);
});

test('the iOS app icon is the web app mark drawn opaque from the same geometry', async () => {
  const committed = await readFile(IOS_ICON_PATH);
  assert.equal(committed.readUInt32BE(16), IOS_ICON_SIZE);
  assert.equal(committed.readUInt32BE(20), IOS_ICON_SIZE);
  assert.equal(committed[25], 2, 'color type 2 is RGB with no alpha channel, which iOS requires');
  assert.deepEqual(committed, iosAppIcon(), 'regenerate with node scripts/prepare-ios.mjs --icon');
  const catalog = JSON.parse(read('packaging/ios/RecapPage/Assets.xcassets/AppIcon.appiconset/Contents.json'));
  assert.deepEqual(catalog.images, [{ filename: 'AppIcon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }]);
});

test('the capacity probe lives where the unit test that runs it looks', () => {
  const testSource = read('packaging/ios/RecapPageTests/CapacityProbeTests.swift');
  assert.match(testSource, /appendingPathComponent\("probes\/capacity\.js"\)/);
  const probe = read('packaging/ios/probes/capacity.js');
  assert.match(probe, /^window\.recapCapacityProbe = async function recapCapacityProbe\(/m);
  assert.match(testSource, /ownerBytes = 1183 \* 1024/);
});

test('the restore target probe lives where the UI test that runs it looks', () => {
  const testSource = read('packaging/ios/RecapPageUITests/LaunchUITests.swift');
  assert.match(testSource, /appendingPathComponent\("probes\/restore-target\.js"\)/);
  assert.match(testSource, /func testCompleteRestoreAtTheCapacityTargetFitsInPlaceAndAfterARelaunch\(\)/);
  for (const phase of ['in-place', 'seed', 'relaunched']) {
    assert.match(testSource, new RegExp(`phase: '${phase}'`), phase);
  }
  const probe = read('packaging/ios/probes/restore-target.js');
  assert.match(probe, /^window\.recapRestoreTargetProbe = \(\(\) => \{$/m);
  assert.match(probe, /^ {2}return async function recapRestoreTargetProbe\(/m);
  assert.match(probe, /^ {2}const TARGET_CHARS = 1_633_400;/m);
  assert.match(probe, /for \(const prior of \['empty', 'saved', 'legacy-wide'\]\)/);
  assert.match(probe, /JSON\.stringify\(\{ writeToken: 'generated-legacy', \.\.\.model\.exportBackup\(state\) \}\)/);
  assert.match(probe, /if \(!raw\.includes\('\\u2019'\)\)/);
  assert.match(probe, /localStorage\.setItem\(storage\.KEY, raw\)/);
  assert.match(testSource, /XCTAssertEqual\(cases\.count, 6\)/);
  assert.match(testSource, /priorSaved: prior != "empty"/);
});

test('the restore target probe names why a journal check failed and waits for IndexedDB first (#1249)', async () => {
  const restoreEngine = await import('../src/js/lib/completeRestore.js');
  const window = {};
  runInNewContext(read('packaging/ios/probes/restore-target.js'), {
    window, location: { href: 'file:///probe/' }, URL, performance, crypto: webcrypto, setTimeout, clearTimeout,
  });
  const { observedJournal, journalReady } = window.recapRestoreTargetJournal;
  class FakeRequest extends EventTarget {
    fire(type) {
      this.dispatchEvent(new Event(type));
      this[`on${type}`]?.({});
    }
  }
  const database = (outcome) => ({
    objectStoreNames: { contains: () => true },
    close() {},
    transaction() {
      if (outcome === 'read-error') throw new Error('transaction unavailable');
      const gets = [];
      const tx = {
        objectStore: () => ({ get: () => { const get = { result: undefined }; gets.push(get); return get; } }),
      };
      setTimeout(() => {
        if (outcome === 'aborted-read') { tx.onabort(); return; }
        gets.at(-1).onsuccess?.();
        tx.oncomplete();
      }, 1);
      return tx;
    },
  });
  const factory = (outcome) => ({
    open() {
      if (outcome === 'throw-open') throw new Error('open failed');
      const request = new FakeRequest();
      queueMicrotask(() => {
        if (outcome === 'blocked-open') request.fire('blocked');
        else if (outcome === 'open-error') {
          request.error = { name: 'UnknownError' };
          request.fire('error');
        } else if (outcome === 'late-error') {
          setTimeout(() => {
            request.error = { name: 'UnknownError' };
            request.fire('error');
          }, 60);
        } else {
          request.result = database(outcome);
          // A deadline leaves the open to succeed after the app has given up on it.
          if (outcome === 'deadline') setTimeout(() => request.fire('success'), 60);
          else request.fire('success');
        }
      });
      return request;
    },
    deleteDatabase() {
      const request = new FakeRequest();
      queueMicrotask(() => request.fire('success'));
      return request;
    },
  });
  for (const outcome of [null, 'open-error', 'blocked-open', 'deadline', 'late-error', 'throw-open', 'aborted-read', 'read-error']) {
    const { journal, check } = observedJournal(restoreEngine, factory(outcome), { timeoutMs: 20 });
    if (outcome) await assert.rejects(journal.read());
    else assert.equal(await journal.read(), null);
    const observed = check();
    const expected = outcome === 'throw-open' ? 'open-error' : outcome === 'late-error' ? 'deadline' : outcome;
    assert.equal(observed.failure, expected, `${outcome ?? 'a readable journal'} is named`);
    assert.equal(observed.reads.length, 1);
    assert.equal(observed.reads[0].ok, outcome === null);
    if (outcome === 'open-error') assert.equal(observed.opens[0].error, 'UnknownError');
    if (outcome === 'deadline') {
      await new Promise((resolve) => setTimeout(resolve, 80));
      assert.equal(check().opens[0].events.map(({ type }) => type).join(), 'success', 'the late open is still recorded');
    }
    if (outcome === 'late-error') {
      await new Promise((resolve) => setTimeout(resolve, 80));
      assert.equal(check().failure, 'deadline', 'a late open error does not change the recorded cause');
      assert.equal(check().opens[0].error, 'UnknownError');
    }
    await journal.close();
  }
  const ready = await journalReady(factory(null));
  assert.equal(ready.ok, true);
  assert.equal(typeof ready.ms, 'number');
  const never = { open: () => new FakeRequest() };
  assert.deepEqual({ ...await journalReady(never, { limitMs: 20 }), ms: 0 }, { ms: 0, ok: false, reason: 'limit' });
  assert.equal((await journalReady(factory('blocked-open'))).reason, 'blocked');
  const blockedRemoval = {
    ...factory(null),
    deleteDatabase() {
      const request = new FakeRequest();
      queueMicrotask(() => request.fire('blocked'));
      return request;
    },
  };
  const notCleaned = await journalReady(blockedRemoval);
  assert.equal(notCleaned.ok, false);
  assert.equal(notCleaned.reason, 'cleanup-blocked');
  const timedWindow = {};
  let now = 0;
  runInNewContext(read('packaging/ios/probes/restore-target.js'), {
    window: timedWindow, location: { href: 'file:///probe/' }, URL,
    performance: { now: () => now }, crypto: webcrypto, setTimeout, clearTimeout,
  });
  const timed = await timedWindow.recapRestoreTargetJournal.journalReady({
    open() {
      const request = new FakeRequest();
      request.result = database(null);
      queueMicrotask(() => { now = 15; request.fire('success'); });
      return request;
    },
    deleteDatabase() {
      const request = new FakeRequest();
      queueMicrotask(() => { now = 115; request.fire('success'); });
      return request;
    },
  });
  assert.equal(timed.openMs, 15, 'database opening excludes the cleanup time');
  assert.equal(timed.ms, 115, 'the total wait includes cleanup');
  const probe = read('packaging/ios/probes/restore-target.js');
  assert.match(probe, /const journalReadiness = await journalReady\(indexedDB\);\r?\n {6}const relaunched/);
  assert.match(probe, /const journalReadiness = await journalReady\(indexedDB\);\r?\n {4}const cases = \[\];/);
  assert.match(probe, /journalCheck: check\(\),/);
  const testSource = read('packaging/ios/RecapPageUITests/LaunchUITests.swift');
  assert.match(testSource, /\(journal failure: \\\(check\)\)/);
});

test('a stuck probe cleanup does not hide a journal open deadline (#1249)', async () => {
  const restoreEngine = await import('../src/js/lib/completeRestore.js');
  const window = {};
  const data = new Map();
  const localStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
  };
  let cleanupMode = 'deadline';
  let restoreSucceeds = false;
  const indexedDB = {
    open: () => new EventTarget(),
    deleteDatabase() {
      const request = new EventTarget();
      if (cleanupMode === 'blocked') queueMicrotask(() => request.onblocked());
      if (cleanupMode === 'success') queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  runInNewContext(read('packaging/ios/probes/restore-target.js'), {
    window, location: { href: 'file:///probe/' }, URL, performance, crypto: webcrypto,
    setTimeout: (callback, ms) => setTimeout(callback, ms === 5000 ? 20 : ms),
    clearTimeout, localStorage, indexedDB, TextEncoder,
  });
  const model = {
    createEmptyState: () => ({ issues: {}, notes: {}, lists: [] }),
    exportBackup: (state) => ({ lists: state.lists }),
  };
  const complete = {
    captureCompleteBackup: async () => ({ text: 'backup', backup: { components: { reader: { lists: [] } } } }),
  };
  const engine = {
    RESTORE_MESSAGES: restoreEngine.RESTORE_MESSAGES,
    createRestoreJournal: (factory) => restoreEngine.createRestoreJournal(factory, { timeoutMs: 20 }),
    CompleteRestore: class {
      constructor({ journal }) { this.journal = journal; }
      async start() {}
      async restore() {
        if (restoreSucceeds) return { ok: true };
        try { await this.journal.read(); return { ok: true }; }
        catch { return { ok: false, error: 'could not check for a recovery copy' }; }
      }
      async releaseShared() {}
    },
  };
  const run = async () => {
    let timer;
    return Promise.race([
      window.recapRestoreTargetJournal.completeRestore(
        [{ KEY: 'reader', PRERESTORE_KEY: 'undo' }, model, complete, engine, { ...localStorage, open: async () => {} }],
        { targetChars: 0, cjk: false },
      ),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('the probe did not report its journal failure')), 10_000);
      }),
    ]).finally(() => clearTimeout(timer));
  };
  const result = await run();
  assert.equal(result.ok, false);
  assert.equal(result.journalCheck.failure, 'deadline');
  assert.equal(result.journalCleanup.ok, false);
  assert.equal(result.journalCleanup.reason, 'deadline');
  cleanupMode = 'blocked';
  restoreSucceeds = true;
  const blocked = await run();
  assert.equal(blocked.ok, false, 'a successful restore does not hide a cleanup failure');
  assert.equal(blocked.journalCleanup.reason, 'blocked');
  assert.match(blocked.error, /journal could not be removed \(blocked\)/);
  cleanupMode = 'success';
  const success = await run();
  assert.equal(success.ok, true);
  assert.equal(success.journalCleanup.ok, true);
});

test('iOS export validation mirrors Android for bounded text files and basenames', () => {
  const file = { filename: 'backup.json', type: 'application/json', text: 'saved bytes' };
  assert.doesNotThrow(() => validateIosExport(file));
  assert.doesNotThrow(() => validateIosExport({ filename: 'reading-list.md', type: 'text/markdown', text: '' }));
  for (const invalid of [
    { filename: '../secret.json' }, { filename: 'bad\\name.json' }, { filename: '.json' },
    { filename: 'backup.html' }, { filename: 'x'.repeat(181) + '.json' },
    { type: 'image/png' }, { text: null }, { text: '\u00e9'.repeat(17 * 1024 * 1024) },
  ]) assert.throws(() => validateIosExport({ ...file, ...invalid }));
});

test('iOS download waits for native confirmation and refuses a second pending export', async () => {
  let resolveNative;
  const messages = [];
  const reports = [];
  const host = { addEventListener() {} };
  const bridge = createIosBridge({
    host,
    native: { postMessage: (message) => { messages.push(message); return new Promise((resolve) => { resolveNative = resolve; }); } },
    report: (message) => reports.push(message),
  });
  let settled = false;
  const result = bridge.save({ filename: 'backup.json', type: 'application/json', text: '{"kept":true}' })
    .then((value) => { settled = true; return value; });
  assert.deepEqual(messages, [{
    v: 1, kind: 'save', id: 'save-1', filename: 'backup.json', type: 'application/json', text: '{"kept":true}',
  }]);
  assert.equal(await bridge.save({ filename: 'second.json', type: 'application/json', text: '{}' }), false);
  assert.equal(messages.length, 1);
  assert.equal(settled, false, 'a picker request is not a saved file');
  resolveNative({ v: 1, kind: 'save-result', id: 'save-1', status: 'saved' });
  assert.equal(await result, true);
  assert.match(reports.at(-1), /saved to the location you chose/);
});

test('the shipping iOS web view installs a reply-capable download handler', () => {
  const factory = appSource('WebViewFactory');
  const controller = appSource('WebViewController');
  const handler = appSource('IosBridgeHandler');
  assert.match(factory, /addScriptMessageHandler\(\s*bridgeHandler,\s*contentWorld:\s*\.page,\s*name:\s*IosBridgeHandler\.name/s);
  assert.match(controller, /IosBridgeHandler\(policy:\s*policy,\s*presenter:\s*self,\s*dataLossState:\s*dataLossState\)/);
  assert.match(handler, /WKScriptMessageHandlerWithReply/);
  assert.match(handler, /isTrustedPage\(/);
  assert.match(handler, /UIDocumentPickerViewController\(forExporting:\s*\[fileURL\],\s*asCopy:\s*true\)/);
  assert.match(handler, /case \.cancelled: status = "cancelled"/);
});

test('iOS external-link status does not promise a browser destination', () => {
  const entry = read('packaging/ios/web/app.js');
  assert.match(entry, /'Opening the link outside Recap Page\.'/);
  assert.match(entry, /'The link could not be opened\. Try again\.'/);
  assert.doesNotMatch(entry, /Opening the link in your browser|Check your browser and try again/);
});

test('the Read child is guarded before its launcher can navigate', () => {
  const controller = appSource('WebViewController');
  const childCreation = controller.slice(controller.indexOf('    func webView('), controller.indexOf('    private func presentNextReadSheet()'));
  const sheet = appSource('ReadSheetController');
  const initializer = sheet.slice(sheet.indexOf('    init('), sheet.indexOf('    required init'));
  assert.match(childCreation, /let child = WKWebView\(frame: \.zero, configuration: configuration\)/);
  assert.match(initializer, /super\.init[\s\S]*webView\.navigationDelegate = self[\s\S]*webView\.uiDelegate = self/);
  assert.match(sheet, /policy\.decideLauncher\(/);
  assert.match(sheet, /case \.openExternally:[\s\S]*return \.cancel/);
  assert.match(sheet, /WebViewFactory\.configure\(webView\)/);
});

test('iOS cancellation, failure, malformed replies and teardown never confirm an export', async () => {
  for (const status of ['cancelled', 'failed', 'unrecognized']) {
    const reports = [];
    const bridge = createIosBridge({
      host: { addEventListener() {} },
      native: { postMessage: async ({ id }) => ({ v: 1, kind: 'save-result', id, status, message: 'Provider unavailable.' }) },
      report: (message) => reports.push(message),
    });
    assert.equal(await bridge.save({ filename: 'backup.json', type: 'application/json', text: '{}' }), false);
    assert.match(reports.at(-1), /cancelled|not confirmed saved/);
  }

  let resolveNative;
  let pagehide;
  const reports = [];
  const bridge = createIosBridge({
    host: { addEventListener: (name, listener) => { if (name === 'pagehide') pagehide = listener; } },
    native: { postMessage: () => new Promise((resolve) => { resolveNative = resolve; }) },
    report: (message) => reports.push(message),
  });
  const result = bridge.save({ filename: 'backup.json', type: 'application/json', text: '{}' });
  pagehide();
  assert.equal(await result, false);
  resolveNative({ v: 1, kind: 'save-result', id: 'save-1', status: 'saved' });
  await Promise.resolve();
  assert.match(reports.at(-1), /interrupted|not confirmed saved/);
});
