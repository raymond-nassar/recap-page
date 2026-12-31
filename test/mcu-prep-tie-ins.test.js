import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { addIssuesToList, createEmptyState, createList, markRead, setIssueNote } from '../src/js/lib/model.js';
import { KEY, Store } from '../src/js/storage.js';
import { appLinkFor } from '../src/js/lib/marvelComicsApp.js';
import { buildComparisonReport } from '../scripts/lib/cbh-overlap.mjs';
import { loadCurrentOwnerLibrary } from '../scripts/lib/owner-current-library.mjs';
import {
  beforeTieInChecklist, beforeTieInPayload, tieInChecklistAtApproval, tieInManifestAtApproval, tieInOrdersAtApproval,
  tieInPayloadAtApproval, tieInRevisions,
} from './helpers/mcu-tie-in-history.mjs';
import { beforeIdentityJson } from './helpers/owner-identity-history.mjs';
import { reviewed2025Pairs } from './helpers/reviewed-2025-viewer-links.mjs';
import { laterReviewedIds } from './helpers/current-reading-library.mjs';

const read = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const digest = (ids) => createHash('sha256').update(JSON.stringify(ids)).digest('hex');
const heading = 'Official MCU tie-ins';

// Written out independently of the revision record, so editing the record and a payload together
// to admit another comic still fails. Each row is the complete original vector's length and digest
// on the baseline, then the exact additions in reading order.
const expected = [
  ['mcu-prep-iron-man-2008', 16, '87753dfe488390f94792aa96a87aa13ccb2f6290999fdcdef84b044f82a3e761', [29613, 29967]],
  ['mcu-prep-the-incredible-hulk-2008', 13, 'c13d46166e995897c8158af06ae74f6ccce6cb69ab0d2accabc85999359139ad', [63378]],
  ['mcu-prep-iron-man-2-2010', 29, 'c9ccc10a14367f280eb694fd1e3e3aba86b29709479c81bc1cb91559c62ab7ce',
    [32406, 32408, 32410, 36442, 44053, 45164]],
  ['mcu-prep-thor-2011', 14, '201243e084283e9d8e88dcabb42d9fe882296ee04682b81d3b3005c9656a59c3', [46303, 46304]],
  ['mcu-prep-captain-america-the-first-avenger-2011', 4,
    '16d7b1d828171fff3df06f6c019a90a42a3dc392885e56a100bc8d253f132912', [48313, 48314]],
  ['mcu-prep-the-avengers-2012', 15, '06f2965f57c106415a26c7ed259f9e3ff9001530fafc2a7b1eed2adef5880bc5',
    [43003, 43004, 43005, 52202, 52203]],
  ['mcu-prep-iron-man-3-2013', 24, '3347c7173e402d3e07518cdc7addb2bb0a72d842ffc60dbf32d9809c09113382',
    [42669, 42670, 57724, 57725]],
  ['mcu-prep-thor-the-dark-world-2013', 14, '74e6ad572a2f9fc653a8cfbc0d55916660916de5b2fc47ea6cac48ea086a2b30',
    [42667, 42668, 63981, 64212]],
  ['mcu-prep-captain-america-the-winter-soldier-2014', 18,
    'c8fb14222049e6ef98dbf81bc83841f4e79135868edaee751cca8bfb2a4bce80', [58287, 58211]],
  ['mcu-prep-ant-man-2015', 22, '943d7177f237f7c71d9800a5bae9f4c5d5bcf6c78ddfc9d6b0eeef0c69e4c8ad',
    [52196, 52198, 66444, 66693]],
  ['mcu-prep-captain-america-civil-war-2016', 23, '6c3bfa09b684b729337efa6869e406224191ece3bd79416636f6bd6db5ee4868',
    [61300, 61301, 65916]],
  ['mcu-prep-black-panther-2018', 54, '378fdc66c136947fcfd8c1b733ca0722d8030632dcfebccd3067094f8808d64d', [64930, 65084]],
  ['mcu-prep-avengers-infinity-war-endgame', 19, '6733138250cdd482d3d34ed27c6983082ae8743a36b477106887df3280dd04f2',
    [65916, 66287, 71574, 71575, 74050]],
  ['mcu-prep-doctor-strange-2016', 18, '144021e3ba9416216cae87bce3578045828c5b02b56aa228a997d5c1c3809243', [57945, 57947]],
  ['mcu-prep-guardians-of-the-galaxy', 28, '46ce28e9a41a3dd2b7a9eafbee240e5ac14b50e05becd6586963b387cee55760',
    [49059, 49060, 60666, 60667]],
];

test('tie-in additions extend fifteen MCU Prep guides as an unchanged prefix plus the exact recorded suffix', () => {
  assert.equal(tieInRevisions.baselineCommit, 'ad0360073ed8d2c16f6736e5813f6655c984c30d');
  assert.equal(tieInRevisions.heading, heading);
  assert.deepEqual(tieInRevisions.credit, {
    before: 'Selected by raymond-nassar for MCU Prep',
    after: 'Reading list selected by Recap Page team',
  });
  assert.deepEqual(tieInRevisions.guides.map(({ id, originalCount, originalIssueIdsSha256, additionIssueIds }) =>
    [id, originalCount, originalIssueIdsSha256, additionIssueIds]), expected);
  for (const [id, originalCount, originalDigest, additions] of expected) {
    const revision = tieInRevisions.guides.find((guide) => guide.id === id);
    const payload = read(revision.file);
    const ids = payload.items.map(({ issueId }) => issueId);
    assert.equal(digest(ids.slice(0, originalCount)), originalDigest, id);
    assert.deepEqual(ids.slice(originalCount), additions, id);
    assert.equal(new Set(ids).size, ids.length, `${id} lists a comic twice`);
    assert.ok(payload.items.slice(0, originalCount).every(({ collectedIn }) => collectedIn !== heading));
    assert.equal(payload.sourceOrigin, tieInRevisions.credit.after, id);
    assert.equal(beforeTieInPayload(payload, revision).sourceOrigin, tieInRevisions.credit.before, id);
  }
  assert.equal(expected.flatMap(([, , , additions]) => additions).length, 48);
});

test('pinned historical approvals permit browser startup without Git history', (t) => {
  const registry = beforeIdentityJson('scripts/data/owner-deliveries.json', tieInRevisions.baselineCommit);
  const original = Object.fromEntries(registry.guides.map(({ id, contract }) => {
    const approval = beforeIdentityJson(contract, tieInRevisions.baselineCommit);
    assert.equal(approval.id, id);
    assert.match(approval.approvalDigest, /^[a-f0-9]{64}$/);
    return [id, approval.approvalDigest];
  }));
  assert.deepEqual(tieInRevisions.preExtensionApprovalDigests, original);

  const objects = mkdtempSync(join(tmpdir(), 'mrt-tie-in-objects-'));
  t.after(() => rmSync(objects, { recursive: true, force: true }));
  const env = {
    ...process.env, GIT_OBJECT_DIRECTORY: objects, GIT_ALTERNATE_OBJECT_DIRECTORIES: '',
  };
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  const probe = spawnSync('git', ['cat-file', '-e', tieInRevisions.baselineCommit], { cwd, env, encoding: 'utf8' });
  assert.equal(probe.error, undefined);
  assert.notEqual(probe.status, 0, 'The fixture must not have access to the historical commit.');
  const run = spawnSync(process.execPath, ['scripts/browser-check.mjs', '--diagnostic=not-a-mode'], {
    cwd, env, encoding: 'utf8', timeout: 60000,
  });
  assert.equal(run.error, undefined);
  // Both the old eager cutoff and an argument refusal exit 1. Only the refusal is printed after every
  // scenario has registered, so it must be the whole of stderr and the baseline must go unnamed.
  assert.equal(run.status, 1, run.stderr);
  assert.ok(!run.stderr.includes(tieInRevisions.baselineCommit), run.stderr);
  assert.equal(run.stderr.trim(), 'FAIL diagnostic=context-export-isolation stage=arguments');
});

test('current Civil War and Infinity War guides both retain the reviewed shared issue', async () => {
  const civilId = 'mcu-prep-captain-america-civil-war-2016';
  const infinityId = 'mcu-prep-avengers-infinity-war-endgame';
  const { manifest, orders } = await loadCurrentOwnerLibrary('__tie-in-current-review__');
  const civil = orders.find(({ orderId }) => orderId === civilId);
  const infinity = orders.find(({ orderId }) => orderId === infinityId);
  const civilPayload = read('mcu_prep_captain_america_civil_war_2016.json');
  const infinityPayload = read('mcu_prep_avengers_infinity_war_endgame.json');
  assert.deepEqual(civilPayload.items.find(({ issueId }) => issueId === 65916),
    infinityPayload.items.find(({ issueId }) => issueId === 65916));
  assert.deepEqual(
    (({ digitalId, mu }) => ({ digitalId, mu }))(civilPayload.items.find(({ issueId }) => issueId === 65916)),
    { digitalId: 47122, mu: '2018-07-30T00:00:00+0000' },
  );
  assert.equal(civil.issueIds.filter((id) => Number(id) === 65916).length, 1);
  assert.equal(infinity.issueIds.filter((id) => Number(id) === 65916).length, 1);
  for (const [candidate, payload, peer] of [
    [civil, civilPayload, infinity], [infinity, infinityPayload, civil],
  ]) {
    const contract = JSON.parse(readFileSync(
      new URL(`./fixtures/owner-delivery/${candidate.orderId}.json`, import.meta.url), 'utf8',
    ));
    const markdown = readFileSync(new URL(`../src/data/orders/${candidate.orderId}.md`, import.meta.url), 'utf8');
    assert.ok(!tieInPayloadAtApproval(payload, contract).items.some(({ issueId }) => issueId === 65916));
    assert.ok(!tieInOrdersAtApproval([peer], contract)[0].issueIds.some((id) => Number(id) === 65916));
    assert.ok(!tieInChecklistAtApproval(candidate.orderId, markdown, contract).includes('/65916/'));
    const oldManifest = tieInManifestAtApproval(manifest, contract);
    for (const [id, originalCount] of expected) {
      const old = oldManifest.lists.find((entry) => entry.id === id);
      assert.equal(old.expect, originalCount, id);
      assert.equal(old.sourceOrigin, tieInRevisions.credit.before, id);
    }
    for (const currentApproval of [null, { ...contract, approvalDigest: 'f'.repeat(64) }]) {
      const currentPayload = tieInPayloadAtApproval(payload, currentApproval);
      const currentPeer = tieInOrdersAtApproval([peer], currentApproval);
      assert.strictEqual(tieInManifestAtApproval(manifest, currentApproval), manifest);
      for (const [id, originalCount, , additions] of expected) {
        const entry = manifest.lists.find((item) => item.id === id);
        assert.equal(entry.expect, originalCount + additions.length, id);
        assert.equal(entry.sourceOrigin, tieInRevisions.credit.after, id);
      }
      assert.equal(currentPayload.items.filter(({ issueId }) => issueId === 65916).length, 1);
      assert.equal(currentPeer[0].issueIds.filter((id) => Number(id) === 65916).length, 1);
      assert.ok(tieInChecklistAtApproval(candidate.orderId, markdown, currentApproval).includes('/65916/'));
      const [comparison] = buildComparisonReport({
        candidateIds: currentPayload.items.map(({ issueId }) => issueId), orders: currentPeer,
      }).comparisons;
      assert.equal(comparison.relationship, 'partial');
      assert.equal(comparison.sharedCount, 1);
      assert.deepEqual(comparison.sharedIds, ['65916']);
    }
  }
});

test('historical expectations refuse a changed count or payload identity', () => {
  const contract = JSON.parse(readFileSync(
    new URL('./fixtures/owner-delivery/mcu-prep-captain-america-civil-war-2016.json', import.meta.url), 'utf8',
  ));
  const manifest = read('curated-lists.json');
  for (const change of [
    (entry) => { entry.expect--; },
    (entry) => { entry.out = 'another_payload.json'; },
  ]) {
    const modified = structuredClone(manifest);
    change(modified.lists.find((entry) => entry.id === contract.id));
    assert.throws(() => tieInManifestAtApproval(modified, contract));
    assert.strictEqual(tieInManifestAtApproval(modified, null), modified);
  }
});

test('First Vengeance keeps its four places in the First Avenger guide and is not added again', () => {
  const ids = read('mcu_prep_captain_america_the_first_avenger_2011.json').items.map(({ issueId }) => issueId);
  assert.deepEqual(ids.slice(0, 4), [38423, 38428, 38825, 38824]);
  assert.deepEqual(ids.slice(4), [48313, 48314]);
});

test('tie-in reader links keep the exact matched viewers and preserve every earlier approval', () => {
  const links = JSON.parse(readFileSync(new URL('../scripts/data/marvel-comics-app-links/links.json', import.meta.url), 'utf8'));
  const mu = JSON.parse(readFileSync(new URL('../scripts/data/marvel-comics-app-links/mu-issues.json', import.meta.url), 'utf8'));
  const additions = new Set(expected.flatMap(([, , , ids]) => ids));
  const selected = links.links.filter(({ issueId }) => additions.has(issueId));
  assert.deepEqual(selected.map(({ issueId, viewer }) => [issueId, viewer]), [
    [29613, 14402], [29967, 14407], [32406, 14605], [32408, 14609], [32410, 14613],
    [36442, 15123], [42669, 17018], [42670, 17019], [43003, 16475], [43004, 16476],
    [43005, 16481], [44053, 16750], [45164, 16748], [46303, 17089], [46304, 36670],
    [48313, 17468], [48314, 17471], [49059, 17804], [49060, 17802], [52196, 12305],
    [52198, 12307], [52202, 12199], [52203, 12207], [57724, 27973], [57725, 27975],
    [57945, 28413], [57947, 28418], [58211, 27978], [58287, 27979], [61300, 28905],
    [61301, 28907], [63378, 29325], [63981, 29327], [64212, 29328], [64930, 29468],
    [65084, 29476], [65916, 29563], [66287, 29564], [66444, 29611], [66693, 29615],
    [71574, 30260], [71575, 30261], [74050, 30263],
  ]);
  assert.ok(selected.every(({ basis, source }) =>
    basis === 'exact' && source === 'continuity-guide-discord-2026-11-19'));
  // The X-Men era delivery added these three links independently; keeping them out of the frozen
  // set lets the digest still prove that no earlier link moved under either change.
  const xmenEra = new Map([[12363, 6891], [19872, 19401], [23510, 19719]]);
  assert.ok([...xmenEra].every(([issueId, viewer]) => !additions.has(issueId)
    && links.links.some((link) => link.issueId === issueId && link.viewer === viewer)));
  const reviewed2025 = new Map(reviewed2025Pairs);
  assert.equal(digest(reviewed2025Pairs), 'c37466b019ec7ee51a0612db07e74db0f3873a0c4eeabb10f47c06f3f2a883f5');
  assert.ok([...reviewed2025.keys()].every((issueId) => !additions.has(issueId) && !xmenEra.has(issueId)));
  assert.deepEqual(links.links.filter(({ issueId }) => reviewed2025.has(issueId)),
    reviewed2025Pairs.map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  const reviewedViewers = new Set(reviewed2025.values());
  assert.ok(links.links.every(({ issueId, viewer }) => reviewed2025.has(issueId) || !reviewedViewers.has(viewer)));
  // Combined-branch correction: the Wolverine guide correction added these 18 reviewed viewers
  // independently of the 2025 links. Written out rather than read from its ledger, so the frozen
  // digest below still proves that no earlier link moved under either change.
  const wolverine18 = new Map([
    [16114, 9350], [16144, 21447], [16507, 21448], [16508, 21449], [17243, 21450], [17379, 21451],
    [17619, 21452], [20664, 21456], [20859, 21454], [20994, 21455], [21206, 21453], [21350, 21459],
    [21531, 21457], [21962, 21458], [22284, 21460], [22492, 21462], [22896, 21463], [23103, 21461],
  ]);
  assert.ok([...wolverine18].every(([issueId, viewer]) => !additions.has(issueId) && !xmenEra.has(issueId)
    && !reviewed2025.has(issueId) && links.links.filter((link) => link.issueId === issueId).length === 1
    && links.links.some((link) => link.issueId === issueId && link.viewer === viewer
      && link.basis === 'exact' && link.source === 'continuity-guide-discord-2026-11-19')));
  const fcbd = 52986;
  assert.ok(!additions.has(fcbd) && !xmenEra.has(fcbd) && !reviewed2025.has(fcbd) && !wolverine18.has(fcbd));
  assert.deepEqual(links.links.filter(({ issueId, viewer }) => issueId === fcbd || viewer === 12467), [{
    issueId: fcbd, viewer: 12467, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
  }]);
  const modernTimeline189 = new Set([
    5242, 5544, 5666, 5804, 5967, 6002, 6030, 6111, 6129, 6192, 6267,
    6290, 6340, 13431, 13433, 13475, 15813, 15814, 15854, 15879, 15889, 15931,
    15964, 15988, 15999, 16006, 16149, 16173, 16174, 16183, 16189, 16569, 16570,
    16596, 16597, 17653, 20665, 20698, 20860, 20890, 20995, 21022, 21023, 21207,
    21237, 21351, 21379, 21532, 21556, 21731, 21751, 21752, 21963, 21987, 22286,
    22311, 22312, 22493, 22516, 22898, 22923, 22924, 23104, 23121, 23599, 23615,
    23760, 23958, 24158, 25289, 25290, 25291, 25292, 25293, 25294, 51198, 51199,
    51200, 51201, 51208, 51211, 51212, 51213, 51214, 51538, 51539, 51573, 51574,
    51575, 51576, 51579, 51580, 51712, 51714, 51715, 51716, 51802, 51803, 51804,
    51808, 51810, 51811, 51812, 51835, 51837, 51838, 51839, 51840, 51935, 51936,
    51937, 51938, 51939, 51947, 51948, 51949, 51950, 51961, 51971, 51972, 51973,
    51974, 51975, 51994, 51996, 51997, 51998, 51999, 52055, 52056, 52057, 52058,
    52059, 52072, 52074, 52075, 52076, 52240, 52241, 52242, 52243, 52303, 52307,
    52308, 52309, 52327, 52328, 52329, 52330, 52333, 52335, 52336, 52337, 52338,
    52486, 52487, 52488, 52489, 52575, 52578, 52579, 52580, 52593, 52595, 52596,
    52597, 52824, 52825, 52826, 52827, 52891, 52892, 52893, 52894, 52968, 52971,
    52972, 52973, 52974, 53702, 53704, 53705, 53706, 54775, 54777, 54778, 55847,
    56004, 57531,
  ]);
  const modernLinks = links.links.filter(({ issueId }) => modernTimeline189.has(issueId));
  assert.equal(modernLinks.length, 189);
  assert.equal(digest(modernLinks.map(({ issueId, viewer }) => [issueId, viewer])),
    '9806b905fe4c769b52845adc9b872c8a040d314538931ca7a99948498590bd72');
  assert.ok(modernLinks.every(({ issueId, basis, source }) => !additions.has(issueId) && !xmenEra.has(issueId)
    && !reviewed2025.has(issueId) && !wolverine18.has(issueId) && issueId !== fcbd
    && basis === 'exact' && source === 'continuity-guide-discord-2026-11-19'));
  const earlyTimelineIds = new Set([
    55527, 55528, 55529, 55530, 55531, 55532, 55533, 55534, 55535, 56035, 56036, 56037, 56038,
    56078, 56079, 56080, 56081, 56082, 56172, 56173, 56174, 56589, 56590, 56591, 56592, 56593,
    57069, 57869, 57870, 57871, 58224, 58225, 58226, 59606, 59607, 59608, 59609, 59610, 59611,
    59613, 59614, 59615, 60380, 60574, 64259, 64285,
  ]);
  const earlyLinks = links.links.filter(({ issueId }) => earlyTimelineIds.has(issueId));
  assert.equal(earlyLinks.length, 46);
  assert.equal(digest(earlyLinks), 'aa4a537b84c15d3bdc0629567f536d442cd25e1188f09d1d016314cd220ef73f');
  const empyreViewers = new Map([[82353, 32598], [88625, 32628], [88626, 32630], [88627, 32631], [88648, 32637]]);
  const empyreLinks = links.links.filter(({ issueId }) => empyreViewers.has(issueId));
  assert.deepEqual(empyreLinks, [...empyreViewers].map(([issueId, viewer]) => ({
    issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
  })));
  const thorViewers = new Map([[33576, 15215], [33577, 15216], [33578, 15218], [33579, 15210]]);
  assert.deepEqual(links.links.filter(({ issueId }) => thorViewers.has(issueId)),
    [...thorViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'maintainer-supplied', source: 'maintainer-issue-1618',
    })));
  const armageddonViewers = new Map([
    [130523, 36959], [132862, 25698],
    [134097, 36240], [134098, 36241], [134099, 36383], [134100, 36862], [134101, 36924],
    [134111, 25621], [134112, 36190], [134113, 25623], [134114, 36192], [135239, 25669],
  ]);
  assert.deepEqual(links.links.filter(({ source }) => source === 'maintainer-issue-1427'),
    [...armageddonViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'maintainer-supplied', source: 'maintainer-issue-1427',
    })));
  // The Acts of Vengeance refresh matched exactly the 22 viewers its link sweep selected; the
  // Krakoa phases added 254 more. Neither may touch an earlier approval.
  const actsViewers = new Map([
    [6933, 3723], [7746, 3986], [7747, 3991], [9496, 6419], [9497, 6424], [10426, 7022], [10427, 7019],
    [10428, 7020], [11738, 6074], [12269, 35940], [12744, 7121], [12746, 7120], [18939, 20202],
    [18950, 20205], [18952, 20203], [67808, 26472], [67809, 26476], [67810, 26474], [67811, 26473],
    [69322, 10449], [69749, 10597], [69750, 10598],
  ]);
  assert.deepEqual(links.links.filter(({ issueId }) => actsViewers.has(issueId)),
    [...actsViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  const krakoaIds = new Set(read('catalog.json').lists.filter(({ id }) => id.startsWith('krakoa-'))
    .flatMap(({ file }) => read(file).items.map(({ issueId }) => issueId)));
  const krakoaAdded = new Set([
    [76729, 76734], [76759, 76760], 76762, [76764, 76768], [76795, 76796], [76798, 76800], [78388, 78392],
    78653, [78659, 78660], [78663, 78667], [78725, 78728], [78731, 78735], 83413, [83415, 83418], 85940,
    [85942, 85943], [85947, 85949], 90087, 90125, [90127, 90130], [90133, 90137], [90139, 90144],
    [91389, 91391], [91508, 91509], 91511, 91514, [91516, 91517], 91779, [93028, 93037], 93039,
    [93041, 93043], 93349, [93351, 93353], [94090, 94093], [94095, 94096], [94098, 94099], [94101, 94105],
    [94681, 94684], [95838, 95842], [95890, 95891], [95895, 95896], 96229, [96886, 96888], [96891, 96893],
    98421, [98423, 98425], [98427, 98429], 98481, [98683, 98687], [98689, 98694], 102235, 102237,
    [102277, 102278], 102280, 102282, 102284, 102286, 102288, [102290, 102291], [102293, 102294], 102296,
    [102524, 102526], [102960, 102964], [103023, 103027], [103483, 103487], 105332, [105334, 105337],
    105945, 106449, 106868, [106870, 106873], 107016, [107018, 107020], 107150, [107152, 107155], 107218,
    107252, [107254, 107257], 107380, [107386, 107389], 107618, [107620, 107623], 107630, [107632, 107634],
    108967, [109761, 109773], [109775, 109779], [109816, 109817], 110810, 111680, 112645, [112647, 112649],
    113502, [115100, 115103],
  ].flatMap((id) => Array.isArray(id)
    ? Array.from({ length: id[1] - id[0] + 1 }, (_, n) => id[0] + n) : [id]));
  assert.ok([...krakoaAdded].every((id) => krakoaIds.has(id)));
  const krakoaLinks = links.links.filter(({ issueId }) => krakoaAdded.has(issueId));
  assert.equal(krakoaLinks.length, 254);
  assert.equal(digest(krakoaLinks.map(({ issueId, viewer }) => [issueId, viewer])),
    '03c76683b5b46366dca486b76498cf12721a58c2bd82c470b32254714ba1cf2d');
  assert.ok(krakoaLinks.every(({ basis, source, match }) =>
    basis === 'exact' && source === 'continuity-guide-discord-2026-11-19' && match === undefined));
  // The full Avengers Disassembled and Siege lists (#1626) added these 12 exact viewers on the
  // combined refresh; one Siege comic, 25887, has none yet and is pending below.
  const fullListViewers = new Map([
    [514, 278], [595, 279], [801, 280], [893, 281], [24925, 22847], [24926, 22850], [30192, 14372],
    [30193, 14376], [30194, 14377], [30195, 14375], [30384, 14047], [35053, 14647],
  ]);
  const fullListIds = new Set(['avengers_disassembled_tie_ins.json', 'siege_tie_ins.json']
    .flatMap((file) => read(file).items.map(({ issueId }) => issueId)));
  assert.ok([...fullListViewers.keys()].every((id) => fullListIds.has(id)));
  assert.deepEqual(links.links.filter(({ issueId }) => fullListViewers.has(issueId)),
    [...fullListViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // Issue 1257 resolved ten Wolverine source gaps to these provider comics; the refresh linked
  // each to the viewer the guide's own source position names.
  const wolverine1257Viewers = new Map([[14037, 7369], [14048, 7368], [14059, 7371], [14070, 7372],
    [14081, 7370], [14092, 7373], [14103, 7376], [30235, 14668], [46728, 17272], [49245, 17611]]);
  assert.deepEqual(links.links.filter(({ issueId }) => wolverine1257Viewers.has(issueId)),
    [...wolverine1257Viewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // The Maker's refresh linked thirteen of its comics to the viewer each guide position names.
  const makerViewers = new Map([[46568, 16029], [46569, 16031], [46570, 16036], [46571, 16033],
    [46572, 16035], [46573, 16041], [49129, 17845], [49130, 17850], [49131, 17851], [49132, 17852],
    [49133, 17854], [49134, 17861], [50576, 17791]]);
  const makerIds = new Set(read('the_maker_reading_order.json').items.map(({ issueId }) => issueId));
  assert.ok([...makerViewers.keys()].every((id) => makerIds.has(id)));
  assert.deepEqual(links.links.filter(({ issueId }) => makerViewers.has(issueId)),
    [...makerViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // The owner's Modern Timeline additions linked these 45 comics to the viewer each guide position
  // names; six more of their comics have no exact viewer yet and are pending below.
  const modernAdditionFiles = [
    'black_panther_reign_at_dusk.json', 'captain_america_stand.json',
    'captain_marvel_in_pursuit_of_flight.json', 'captain_marvel_re_entry.json',
    'daredevil_hell_breaks_loose.json', 'deadpool_blood_bond.json', 'doctor_strange_life.json',
    'fantastic_four_hickman.json', 'fantastic_four_whatever_happened.json', 'immortal_hulk.json',
    'immortal_thor_all_weather.json', 'imperial.json', 'incredible_hulk_age_of_monsters.json',
    'iron_man_stark_roxxon_war.json', 'miles_morales_straight_out_of_brooklyn.json',
    'moon_knight_fist_of_khonshu.json', 'ms_marvel_new_mutant.json', 'sabretooth_war.json',
    'scarlet_witch_last_door.json', 'spider_gwen_ghost_spider.json', 'storm_earths_mightiest.json',
    'the_8_deaths_of_spider_man.json', 'x_manhunt.json', 'x_men_age_of_revelation.json',
  ];
  const modernAdditionIds = new Set(modernAdditionFiles.flatMap((file) => read(file).items.map(({ issueId }) => issueId)));
  const modernAdditionViewers = new Map([
    [104804, 35247], [104805, 35248], [104806, 35249], [104807, 35252], [105842, 35413],
    [110358, 23429], [110359, 23427], [110360, 23431], [110361, 23433], [110362, 23434],
    [110363, 23432], [114906, 23925], [114907, 23923], [114908, 23929], [114909, 23928],
    [114910, 23933], [114934, 24562], [114935, 24569], [114936, 24570], [114937, 24573],
    [114938, 36080], [115077, 23996], [115079, 23998], [115081, 23995], [115082, 36035],
    [115083, 24007], [115294, 24423], [115390, 24326], [115432, 24296], [116571, 24352],
    [120387, 36077], [120388, 24507], [120389, 24506], [120390, 36078], [120392, 24510],
    [128406, 25260], [130533, 25339], [130536, 25399], [130539, 36147], [130542, 25341],
    [130545, 25342], [130548, 25381], [130551, 25357], [130554, 25361], [130564, 25364],
    [130567, 25396], [130570, 25386], [130581, 25406], [130584, 25403],     [130701, 25369],
  ]);
  assert.equal(modernAdditionViewers.size, 50);
  assert.ok([...modernAdditionViewers.keys()].every((id) => modernAdditionIds.has(id)));
  assert.deepEqual(links.links.filter(({ issueId }) => modernAdditionViewers.has(issueId)),
    [...modernAdditionViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // The three Comic Book Herald best-of page lists linked these 52 comics on the offline refresh;
  // seven more of their comics have no exact viewer yet and are pending below.
  const cbhPageFiles = [
    'the_25_essential_trades_to_marvel_comics_from_1961_to_2000.json',
    'the_55_best_marvel_comics_of_the_1980s.json', 'the_best_marvel_cosmic_stories_of_all_time.json',
  ];
  const cbhPageIds = new Set(cbhPageFiles.flatMap((file) => read(file).items.map(({ issueId }) => issueId)));
  const cbhPageViewers = new Map([
    [7169, 3121], [7170, 3130], [7171, 3127], [8143, 3489], [10985, 7213], [10986, 7223],
    [10987, 7224], [10988, 7226], [10989, 7214], [10990, 7218], [10991, 7217], [10992, 7219],
    [10993, 7221], [10994, 7220], [10995, 7222], [10996, 7225], [11684, 6019], [12723, 7029],
    [19788, 19557], [21096, 19359], [21097, 19365], [21098, 19364], [21099, 19368], [21100, 19370],
    [21101, 19367], [21102, 19369], [21103, 19372], [21104, 19371], [21105, 19373], [21106, 19374],
    [21107, 19357], [21108, 19377], [21109, 19375], [21110, 19376], [21111, 19380], [21112, 19378],
    [21113, 19379], [21114, 19383], [21115, 19381], [21116, 19384], [21117, 19382], [21118, 19358],
    [21119, 19386], [21120, 19387], [21121, 19356], [21122, 19361], [21123, 19362], [21124, 19360],
    [21125, 19363], [21126, 19366], [21133, 19388], [21134, 19395],
  ]);
  assert.equal(cbhPageViewers.size, 52);
  assert.ok([...cbhPageViewers.keys()].every((id) => cbhPageIds.has(id)));
  assert.deepEqual(links.links.filter(({ issueId }) => cbhPageViewers.has(issueId)),
    [...cbhPageViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // #1760: five exact matches and the owner's four Ultimate Spider-Man links for the Critic's Picks
  // additions. #18 and #21 came on 5 December 2026, after their old catalog numbers proved to lead
  // to no reader link.
  const ownerSupplied = new Set([113895, 113898, 113900, 113901]);
  const criticPickViewers = new Map([[106436, 35565], [106437, 35566], [106438, 35567], [106439, 35729],
    [112131, 23978], [113895, 23747], [113898, 23750], [113900, 23756], [113901, 23763]]);
  assert.deepEqual(links.links.filter(({ issueId }) => criticPickViewers.has(issueId)),
    [...criticPickViewers].map(([issueId, viewer]) => (ownerSupplied.has(issueId)
      ? { issueId, viewer, basis: 'maintainer-supplied', source: 'maintainer-issue-1760' }
      : { issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19' })));
  // Every comic in the six Critic's Picks lists opens directly through the resolver Read uses.
  const criticPickFiles = ['aliens_vs_avengers', 'doom_2024', 'fantastic_four_by_ryan_north',
    'the_ultimates_by_deniz_camp', 'ultimate_spider_man_2024', 'x_men_red_2022'];
  const criticPickRows = criticPickFiles.flatMap((file) => read(`${file}.json`).items);
  assert.equal(criticPickRows.length, 104);
  assert.deepEqual(criticPickRows.filter((issue) => !/\/viewer\/\d+$/.test(appLinkFor(issue) ?? ''))
    .map(({ issueId }) => issueId), []);
  // Only 105 links are new: the other matched Spotlight comics already had exact viewers.
  const spotlightGuides = new Set(['blade', 'carnage', 'daredevil', 'ghost-rider', 'hawkeye', 'hulk',
    'kang', 'loki', 'magneto', 'moon-knight', 'sinister-six', 'venom', 'wolverine'].map((id) => `${id}-best-of`));
  const spotlightIds = new Set(read('catalog.json').lists.filter(({ id }) => spotlightGuides.has(id))
    .flatMap(({ file }) => read(file).items.map(({ issueId }) => issueId)));
  const spotlightAdded = new Set([
    4491, 4815, 5104, 5133, 5258, 5288, 5596, 5713, 5849, 5898, 7001, 8719, 8720, 8721,
    14153, 14154, 14155, 14156, 14157, 14158, 14160, 14161, 14162, 14163, 14165, 14166, 14167,
    14168, 14169, 14171, 14172, 14173, 14174, 14176, 14177, 14178, 20566, 21976, 22301, 22507,
    22641, 22652, 22663, 22674, 22685, 22696, 22707, 22913, 23113, 33841, 33843, 33844, 33848,
    38758, 38759, 38760, 38761, 38762, 38763, 42276, 42277, 49488, 49495, 49502, 49509, 49516,
    49520, 49524, 49528, 49532, 49535, 53529, 54907, 56601, 56603, 56604, 56605, 56606, 56607,
    56608, 56609, 56610, 56611, 56612, 56613, 61364, 61365, 61366, 61585, 62506, 74823, 74824,
    74825, 74826, 74827, 74828, 76985, 76986, 76987, 76988, 77668, 93311, 93312, 93313, 93314,
  ]);
  const spotlightLinks = links.links.filter(({ issueId }) => spotlightAdded.has(issueId));
  assert.equal(spotlightLinks.length, 105);
  assert.ok(spotlightLinks.every(({ issueId }) => spotlightIds.has(issueId)));
  assert.equal(digest(spotlightLinks), '300e1a6c2b100a72e8c95c09fd63b72919f4396a0b360d771f305c6b129cd338');
  // 5.3.0: the reading-link refresh after the final catalog rebuild matched 164 comics in the
  // release's 28 new guides and item F's corrected guides against the approved export, and left 29
  // pending. They are new, so every earlier pin below stays as it was. Power Pack #27 is the one
  // slug match among them, and Iron Man (1968) #5 to #7 were already listed but first matched here.
  const release530Guides = new Set([
    'fear-itself', 'avengers-vs-x-men', 'age-of-ultron', 'infinity', 'wolverine-1982',
    'silver-surfer-thanos-quest', 'weapon-x-1991', 'hulk-future-imperfect-1992', 'wolverine-1988-100',
    'inhumans-1998', 'avengers-ultron-unlimited', 'decimation', 'original-sin', 'daredevil-by-frank-miller',
    'fantastic-four-by-john-byrne', 'new-avengers-2004-by-brian-michael-bendis',
    'new-avengers-2010-by-brian-michael-bendis', 'punisher-by-garth-ennis',
    'ultimate-comics-spider-man-by-brian-michael-bendis', 'ultimate-spider-man-by-brian-michael-bendis',
    'age-of-apocalypse-selected-stories', 'captain-america-by-ed-brubaker', 'thor-by-walt-simonson',
    'new-avengers-2013-by-jonathan-hickman', 'silver-surfer-by-dan-slott', 'hawkeye-by-matt-fraction',
    'new-x-men-by-grant-morrison', 'daredevil-by-brian-michael-bendis',
    'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order', 'xmen-claremont-era',
    'wolverine-best-of',
  ]);
  const release530Ids = new Set(read('catalog.json').lists.filter(({ id }) => release530Guides.has(id))
    .flatMap(({ file }) => read(file).items.map(({ issueId }) => issueId)));
  assert.equal(release530Guides.size, 31);
  const release530Viewers = new Set([
    149, 150, 151, 258, 259, 271, 273, 1975, 2417, 2419, 3004, 3046, 3064, 3123, 3150, 3348, 3372, 3424, 3425,
    3486, 3542, 3543, 3897, 3948, 3950, 4029, 4075, 4077, 4107, 4187, 4189, 15874, 20646, 20837, 20975, 21183,
    21333, 21512, 21715, 21942, 22271, 22479, 28482, 29768, 29769, 29770, 29771, 29794, 29795, 29796, 32788,
    32789, 32792, 32793, 36490, 36498, 36503, 36504, 37046, 37051, 38380, 38381, 38382, 38385, 38386, 38387,
    38388, 38389, 38390, 38391, 38392, 38393, 38444, 38445, 38446, 38447, 38448, 38449, 38452, 38453, 38493,
    38494, 38496, 38565, 38567, 38569, 38570, 38578, 38860, 38861, 38862, 38863, 38941, 38942, 38948, 38949,
    38967, 38968, 38969, 38979, 39002, 39003, 39004, 39005, 39700, 39902, 39953, 39954, 39955, 39956, 39958,
    40153, 40390, 40391, 40392, 40394, 40395, 40396, 40397, 40733, 40734, 40735, 40746, 40978, 41349, 41350,
    41351, 42490, 45878, 45882, 45883, 47145, 47343, 47355, 47394, 47395, 47396, 48007, 48008, 48009, 48010,
    48510, 48511, 48512, 48513, 48560, 48561, 48617, 48618, 48619, 48620, 48621, 49317, 49349, 49350, 49776,
    49777, 49778, 50900, 50901, 50902, 50903, 50904, 50906,
  ]);
  const release530Links = links.links.filter(({ issueId }) => release530Viewers.has(issueId));
  assert.equal(release530Links.length, 164);
  assert.ok(release530Links.every(({ issueId, basis, source }) => release530Ids.has(issueId)
    && basis === 'exact' && source === 'continuity-guide-discord-2026-11-19'));
  assert.equal(digest(release530Links.map(({ issueId, viewer }) => [issueId, viewer])),
    'e66907a22cc155a7d0a03008be6e2cdf8b89a884a0277c700cbde78bbf0794f5');
  assert.deepEqual(release530Links.filter(({ match }) => match === 'details-slug')
    .map(({ issueId, viewer }) => [issueId, viewer]), [[40978, 13329]]);
  const slugLinks = links.links.filter(({ issueId, match }) => match === 'details-slug' && !release530Viewers.has(issueId));
  assert.equal(slugLinks.length, 738);
  assert.equal(digest(slugLinks.map(({ issueId, viewer }) => [issueId, viewer])),
    'b0b340b06b2e08d59ef3859ffb84cc98f335a5282f0c93b969b9c069e4d098c1');
  assert.ok(slugLinks.every(({ basis, source }) =>
    basis === 'exact' && source === 'continuity-guide-discord-2026-11-19'));
  const slugIds = new Set(slugLinks.map(({ issueId }) => issueId));
  // 2026-12-07: nine comics whose first catalog appearance had a blank series, Avengers (1963) #1
  // among them, matched the approved export once later appearances filled the gap. They are new
  // links, not changes to the earlier ones held below.
  const blankFirstAppearance = new Set([5783, 5948, 6101, 6213, 6951, 7332, 13461, 13507, 15843]);
  const blankLinks = links.links.filter(({ issueId }) => blankFirstAppearance.has(issueId));
  assert.deepEqual(blankLinks.map(({ issueId, viewer }) => [issueId, viewer]).sort((a, b) => a[0] - b[0]), [
    [5783, 2433], [5948, 2436], [6101, 2435], [6213, 2437], [6951, 2536],
    [7332, 2549], [13461, 9937], [13507, 21499], [15843, 9938],
  ]);
  // 5.4.0: the reading-link refresh after the Modern Timeline lead-ups matched these 42 of their
  // comics against the approved export. They are new, so every earlier pin stays as it was.
  const leadUpFiles = ['avengers_before_infinity.json', 'avengers_road_to_time_runs_out.json',
    'avengers_time_runs_out.json', 'thor_before_war_of_the_realms.json', 'venom_before_absolute_carnage.json',
    'eternals_before_judgment_day.json', 'venom_before_king_in_black.json', 'uncanny_avengers_before_axis.json',
    'hercules_before_chaos_war.json', 'skrulls_before_empyre.json'];
  const leadUpIds = new Set(leadUpFiles.flatMap((file) => read(file).items.map(({ issueId }) => issueId)));
  const leadUpViewers = new Map([
    [21175, 21898], [21324, 21899], [21505, 21897], [21707, 21901], [21935, 21903], [22264, 21900],
    [22470, 21902], [22867, 21904], [23079, 21905], [23570, 21906], [23740, 21910], [23930, 21907],
    [24137, 21908], [25429, 21909], [25430, 21911], [25431, 21912], [25433, 21913], [25434, 21917],
    [25435, 21914], [25436, 21916], [25437, 21919], [30722, 14466], [30723, 14467], [32961, 14640],
    [32962, 14646], [32965, 14643], [32967, 14644], [46512, 16809], [46513, 16810], [46514, 16811],
    [47781, 16815], [50583, 17948], [74557, 30500], [74559, 30502], [74560, 30498], [74561, 30505],
    [74562, 30503], [77219, 32691], [78632, 35898], [93038, 33417], [95677, 33462], [95678, 33918],
  ]);
  assert.equal(leadUpViewers.size, 42);
  assert.ok([...leadUpViewers.keys()].every((id) => leadUpIds.has(id)));
  assert.deepEqual(links.links.filter(({ issueId }) => leadUpViewers.has(issueId)),
    [...leadUpViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // 5.4.0: the reading-link refresh after the eleven 2020s lead-ups and the King in Black Venom
  // chapters matched these 33 of their comics against the approved export. They are new, so every
  // earlier pin stays as it was.
  const leadUp2020sFiles = ['krakoa_before_x_of_swords.json', 'krakoa_before_inferno.json',
    'krakoa_before_fall_of_the_house_of_x.json', 'daredevil_before_devils_reign.json',
    'avengers_before_heroes_reborn.json', 'doctor_strange_before_the_death_of_doctor_strange.json',
    'guardians_of_the_galaxy_before_the_last_annihilation.json', 'spider_man_and_madelyne_pryor_before_dark_web.json',
    'spider_man_before_gang_war.json', 'blade_and_moon_knight_before_blood_hunt.json',
    'doctor_doom_before_one_world_under_doom.json', 'king_in_black.json'];
  const leadUp2020sIds = new Set(leadUp2020sFiles.flatMap((file) => read(file).items.map(({ issueId }) => issueId)));
  const leadUp2020sViewers = new Map([
    [77443, 31294], [77444, 31295], [77445, 31296], [77446, 31293], [77447, 31298], [83369, 34884],
    [83371, 34881], [83372, 34882], [83373, 34887], [83374, 34885], [84357, 31306], [84358, 31307],
    [84359, 31308], [84360, 31309], [84361, 31314], [84362, 31312], [85648, 31332], [89764, 31339],
    [89765, 31338], [89766, 31341], [89767, 31342], [93040, 32586], [99643, 34753], [106957, 35709],
    [106960, 35327], [106961, 35328], [106962, 35331], [106963, 35330], [106964, 35710], [106965, 35336],
    [106966, 35335], [106967, 35338], [106968, 35340],
  ]);
  assert.equal(leadUp2020sViewers.size, 33);
  assert.ok([...leadUp2020sViewers.keys()].every((id) => leadUp2020sIds.has(id)));
  assert.deepEqual(links.links.filter(({ issueId }) => leadUp2020sViewers.has(issueId)),
    [...leadUp2020sViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  const lastRites = 114387;
  assert.ok(leadUp2020sIds.has(lastRites));
  assert.deepEqual(links.links.filter(({ issueId }) => issueId === lastRites), [{
    issueId: lastRites, viewer: 23332, basis: 'maintainer-supplied', source: 'maintainer-issue-1821',
  }]);
  // The owner supplied Queen in Black: Thor's viewer on 2026-12-29 after confirming the comic.
  const queenInBlackThor = 135830;
  assert.deepEqual(links.links.filter(({ issueId }) => issueId === queenInBlackThor), [{
    issueId: queenInBlackThor, viewer: 36355, basis: 'maintainer-supplied', source: 'maintainer-issue-1543',
  }]);
  // The offline refresh after the Marvel Ages and Busiek guides (5.4.0) matched 49 of their comics
  // to exact viewers from the owner's export; every one belongs to those nine new payloads.
  const marvelAgesFiles = ['age_of_apocalypse.json', 'heroes_reborn_1996_cbro.json', 'infinity_crusade.json',
    'infinity_gauntlet.json', 'infinity_war.json', 'maximum_carnage.json', 'over_the_edge.json',
    'siege_of_darkness.json', 'avengers_by_kurt_busiek.json'];
  const marvelAgesIds = new Set(marvelAgesFiles.flatMap((file) => read(file).items.map(({ issueId }) => issueId)));
  const marvelAgesViewers = new Map([
    [7836, 20843], [7837, 20852], [7838, 20853], [7839, 20854], [7841, 20844], [7842, 20845],
    [7843, 20847], [7844, 20846], [7845, 20848], [7846, 20849], [7847, 20850], [7848, 20851],
    [12184, 7324], [12185, 7325], [14326, 20396], [14327, 20394], [17751, 20856], [17752, 20864],
    [17753, 20866], [17754, 20865], [17756, 20857], [17757, 20855], [17758, 20858], [17759, 20859],
    [17760, 20860], [17761, 20861], [17762, 20862], [17763, 20863], [22679, 20301], [22680, 20299],
    [66234, 26991], [68435, 26576], [68436, 26577], [73587, 26597], [77215, 30990], [78162, 30983],
    [79129, 10763], [80283, 30985], [80298, 30998], [81740, 30996], [83794, 35660], [84081, 31249],
    [84082, 31248], [84083, 31250], [84084, 31251], [84085, 31252], [84086, 31253], [91781, 32926],
    [91782, 32928],
  ]);
  assert.equal(marvelAgesViewers.size, 49);
  assert.ok([...marvelAgesViewers.keys()].every((id) => marvelAgesIds.has(id)));
  assert.deepEqual(links.links.filter(({ issueId }) => marvelAgesViewers.has(issueId)),
    [...marvelAgesViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // The refresh after the four 5.4.0 creator runs matched 8 of their comics to exact viewers from the
  // owner's export: the Thor comics the owner's links bound, which no earlier list held.
  const creatorRunFiles = ['hulk_by_peter_david.json', 'jim_starlins_cosmic_saga.json',
    'fantastic_four_by_mark_waid.json', 'thor_by_jason_aaron.json'];
  const creatorRunIds = new Set(creatorRunFiles.flatMap((file) => read(file).items.map(({ issueId }) => issueId)));
  const creatorRunViewers = new Map([
    [48850, 16816], [48851, 16818], [48852, 16819], [48853, 16820], [48854, 16822], [48855, 16824],
    [48856, 16826], [52821, 12389],
  ]);
  assert.ok([...creatorRunViewers.keys()].every((id) => creatorRunIds.has(id)));
  assert.deepEqual(links.links.filter(({ issueId }) => creatorRunViewers.has(issueId)),
    [...creatorRunViewers].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // The refresh after the 6.0.0 spotlight batch and Queen in Black matched 1,462 comics to exact
  // viewers: 1,456 only the batch holds, and six Deadpool comics that Civil War to Secret Invasion
  // already listed with no viewer until the Deadpool spotlight brought them into the match. The
  // refresh after Miracleman matched one more, Miracleman (2022) #0.
  const batchOnly = new Set(laterReviewedIds.flatMap((batchId) => read(read('catalog.json').lists
    .find((entry) => entry.id === batchId).file).items.map(({ issueId }) => issueId)));
  for (const entry of read('catalog.json').lists) {
    if (laterReviewedIds.includes(entry.id)) continue;
    for (const { issueId } of read(entry.file).items) batchOnly.delete(issueId);
  }
  const deadpoolCivilWar = new Map([[16461, 9351], [16462, 9354], [17220, 9355], [17350, 9353], [17590, 9357],
    [20644, 9356]]);
  assert.deepEqual(links.links.filter(({ issueId }) => deadpoolCivilWar.has(issueId)),
    [...deadpoolCivilWar].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // The owner's Secret Wars (2015) table lifted 25 holds through a reviewed published correction,
  // and the offline export supplied exactly one viewer for each.
  const secretWarsLifted = new Map([[51403, 12565], [51405, 12569], [51406, 12568], [51407, 12571],
    [51408, 12572], [51855, 12611], [51856, 12615], [51857, 12616], [51858, 12617], [52466, 12697],
    [52467, 36659], [52964, 12574], [52965, 12579], [52966, 12581], [52967, 12580], [52977, 12588],
    [52978, 12589], [52979, 12585], [52980, 12594], [53633, 12644], [53634, 12648], [53635, 12649],
    [56003, 12548], [56306, 12549], [56326, 27294]]);
  assert.deepEqual(links.links.filter(({ issueId }) => secretWarsLifted.has(issueId)),
    [...secretWarsLifted].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  // The Marvel NOW! 2.0 delivery put Tony Stark: Iron Man on the timeline, and the offline export
  // matched exactly one viewer for each of these twelve; #12 and #13 already read in an event.
  const tonyStarkIronMan = new Map([[69957, 29875], [69959, 29878], [69961, 29879], [69962, 29880],
    [69963, 29881], [69964, 29883], [69965, 29884], [69966, 29882], [69967, 29886], [69968, 29887],
    [69969, 29885], [70798, 29889]]);
  assert.deepEqual(links.links.filter(({ issueId }) => tonyStarkIronMan.has(issueId)),
    [...tonyStarkIronMan].map(([issueId, viewer]) => ({
      issueId, viewer, basis: 'exact', source: 'continuity-guide-discord-2026-11-19',
    })));
  const release550Viewers = links.links.filter(({ issueId }) => batchOnly.has(issueId));
  const wrongVolume1864 = new Map([
    { issueId: 56214, viewer: 12286, basis: 'exact', pages: [7, 50, 91, 93, 96, 98, 119] },
    { issueId: 56215, viewer: 12288, basis: 'exact', pages: [7, 50, 91, 93, 96, 98, 119] },
    { issueId: 76790, viewer: 30317, basis: 'exact', pages: [17, 32, 125] },
    { issueId: 76791, viewer: 30318, basis: 'exact', pages: [17, 32, 125] },
    { issueId: 76792, viewer: 30319, basis: 'exact', pages: [17, 32, 125] },
  ].map((link) => [link.issueId, link]));
  assert.ok([...wrongVolume1864.keys()].every((issueId) => links.links
    .find((link) => link.issueId === issueId).source === 'maintainer-issue-1864'));
  // The refresh after the 20 essentials stops matched one more, Black Panther (2016) #172.
  assert.equal(release550Viewers.length, 1456 + 1 + 1);
  assert.ok(release550Viewers.some(({ issueId, viewer }) => issueId === 66906 && viewer === 28220));
  assert.ok(release550Viewers.every(({ basis, source }) => basis === 'exact'
    && source === 'continuity-guide-discord-2026-11-19'));
  const previous = links.links.filter(({ issueId }) => !slugIds.has(issueId)
    && !additions.has(issueId) && !xmenEra.has(issueId)
    && !reviewed2025.has(issueId) && !wolverine18.has(issueId) && issueId !== fcbd
    && !modernTimeline189.has(issueId) && !earlyTimelineIds.has(issueId) && !empyreViewers.has(issueId)
    && !thorViewers.has(issueId) && !armageddonViewers.has(issueId)
    && !actsViewers.has(issueId) && !krakoaAdded.has(issueId)
    && !fullListViewers.has(issueId) && !wolverine1257Viewers.has(issueId) && !makerViewers.has(issueId)
    && !modernAdditionViewers.has(issueId) && !cbhPageViewers.has(issueId) && !criticPickViewers.has(issueId)
    && !spotlightAdded.has(issueId) && !blankFirstAppearance.has(issueId) && !release530Viewers.has(issueId)
    && !leadUpViewers.has(issueId) && !leadUp2020sViewers.has(issueId) && issueId !== lastRites
    && issueId !== queenInBlackThor
    && !marvelAgesViewers.has(issueId) && !creatorRunViewers.has(issueId)
    && !batchOnly.has(issueId) && !deadpoolCivilWar.has(issueId) && !secretWarsLifted.has(issueId)
    && !tonyStarkIronMan.has(issueId))
    // #1864 corrected five wrong-volume links through the maintainer route, so the frozen digest is
    // checked against their exported records while the new test in marvel-comics-app-links pins
    // the corrections.
    .map((link) => wrongVolume1864.get(link.issueId) ?? link);
  assert.equal(previous.length, 17663);
  assert.equal(digest(previous), '0bec147ce327f7287cd5d6a02f6c303295a5f51c78da9f43a9a3be6e981d219f');
  const { unapprovedIssueIds: currentPending, ...frozenMu } = mu;
  // Six Acts comics and two Krakoa comics have no exact viewer yet; they are pending, not dropped.
  const actsPending = [13797, 13799, 42738, 42740, 42741, 42742];
  const krakoaPending = [102434, 102435];
  assert.ok(actsPending.every((id) => read('acts_of_vengeance.json').items.some(({ issueId }) => issueId === id)));
  assert.ok(krakoaPending.every((id) => krakoaIds.has(id)));
  const fullListPending = [25887];
  assert.ok(fullListPending.every((id) => fullListIds.has(id)));
  const modernAdditionPending = [110203, 110204, 110205, 110206, 124604, 126386];
  assert.ok(modernAdditionPending.every((id) => modernAdditionIds.has(id)));
  const cbhPagePending = [13776, 13777, 13778, 13779, 57668, 57669, 57670];
  assert.ok(cbhPagePending.every((id) => cbhPageIds.has(id)));
  const spotlightPending = [5429, 65025, 74189];
  assert.ok(spotlightPending.every((id) => spotlightIds.has(id)));
  const release530Pending = [
    3209, 3417, 3532, 3980, 3983, 4373, 17203, 20016, 20017, 20018, 20019, 28550, 38521, 39750, 39751, 39752,
    42491, 42492, 47073, 47849, 47850, 50993, 50994, 50995, 81743, 126993, 126994, 126995, 126996,
  ];
  assert.ok(release530Pending.every((id) => release530Ids.has(id) && !release530Viewers.has(id)));
  const hellfireGalaPending = [115803];
  assert.ok(hellfireGalaPending.every((id) => leadUp2020sIds.has(id)));
  // Four comics in the Marvel Ages and Busiek guides have no exact viewer yet; pending, not dropped.
  const marvelAgesPending = [10061, 10062, 13860, 77246];
  assert.ok(marvelAgesPending.every((id) => marvelAgesIds.has(id) && !marvelAgesViewers.has(id)));
  const laterPending = new Set([
    ...actsPending, ...krakoaPending, ...fullListPending, ...modernAdditionPending, ...cbhPagePending, ...spotlightPending,
    ...release530Pending, ...hellfireGalaPending, ...marvelAgesPending,
    // Comics only the 6.0.0 batch holds that have no exact viewer yet; pending, not dropped.
    ...currentPending.filter((id) => batchOnly.has(id)),
  ]);
  assert.ok([...laterPending].every((id) => currentPending.includes(id)
    && !links.links.some(({ issueId }) => issueId === id) && !mu.issueIds.includes(id)));
  // World War Hulk Prologue: World Breaker #1 left the pending list when it gained its viewer on
  // 2026-12-07, the six Civil War to Secret Invasion Deadpool comics left it in 6.0.0, and so did
  // the 25 Secret Wars (2015) comics whose holds the owner's table lifted, so they are restored here
  // to reconstruct the earlier approval.
  const unapprovedIssueIds = [...currentPending.filter((id) => !laterPending.has(id)), 13507,
    ...deadpoolCivilWar.keys(), ...secretWarsLifted.keys()].sort((a, b) => a - b);
  assert.ok(!currentPending.includes(13507));
  assert.ok([...deadpoolCivilWar.keys(), ...secretWarsLifted.keys()].every((id) => !currentPending.includes(id)));
  // Only these reviewed comics moved from MU to direct viewers; reconstruct the earlier approval
  // rather than replacing its digest with one that could hide an unrelated edit.
  assert.equal(new Set(mu.issueIds).size, mu.issueIds.length);
  assert.deepEqual(mu.issueIds, [...mu.issueIds].sort((a, b) => a - b));
  assert.ok(mu.issueIds.every((issueId) => !reviewed2025.has(issueId) && issueId !== fcbd));
  const previousMu = {
    ...frozenMu, issueIds: [...mu.issueIds, ...reviewed2025.keys(), fcbd].sort((a, b) => a - b),
  };
  assert.equal(digest(previousMu), '9fc9fe6d314b2786e16c6b6772e0104091efaa6defd59142b91f5521388e4e55');
  const legacyIds = new Set([...mu.issueIds, ...mu.excludedIssueIds]);
  // Recover the pre-slug pending set without overwriting the earlier delivery's evidence.
  const upgradedPending = [...slugIds].filter((id) => !legacyIds.has(id));
  assert.equal(upgradedPending.length, 136);
  assert.ok(unapprovedIssueIds.every((id) => !slugIds.has(id)));
  const previousPending = [...unapprovedIssueIds, ...upgradedPending].sort((a, b) => a - b);
  const installmentRows = read('catalog.json').lists.filter(({ id }) =>
    id === 'world-war-hulk' || id === 'secret-wars-2015-event-tie-ins' || /^civil-war-to-secret-invasion-part-\d+$/.test(id))
    .flatMap(({ file }) => read(file).items);
  const installmentIds = new Set(installmentRows.map(({ issueId }) => issueId));
  const modernPending = previousPending.filter((id) => installmentIds.has(id));
  assert.equal(digest(modernPending), 'cc476d8503549aa3411db8603c92dba8a122ba5fa08c65a2ba1c017fa8499725');
  assert.ok([55543, 57864, 57866, 57868, 57875].every((id) => !earlyTimelineIds.has(id) && !mu.issueIds.includes(id)));
  const empyrePending = new Set([
    77220, 85304, 86495, 86496, 86497, 87440, 88624, 88628, 88629, 88630, 88631, 88667,
  ]);
  const empyreIds = new Set(read('empyre.json').items.map(({ issueId }) => issueId));
  assert.deepEqual(previousPending.filter((id) => empyreIds.has(id)), [...empyrePending]);
  assert.ok([...empyrePending].every((id) => !mu.issueIds.includes(id) && !empyreViewers.has(id)));
  assert.deepEqual(previousPending.filter((id) => !installmentIds.has(id) && !empyrePending.has(id)), [
    17293, 42667, 42668, 51951, 51955, 55498, 55499, 55543, 57864, 57866, 57868, 57875,
    60666, 60667, 62843, 101513, 101520, 129237,
  ]);
  // These were held without an address until the owner's table lifted them; each now carries its
  // supplied Marvel.com page and its exact viewer, and none is held anywhere in the installments.
  assert.equal(installmentRows.filter(({ findOnly }) => findOnly === true).length, 0);
  const lifted = installmentRows.filter(({ issueId }) => secretWarsLifted.has(issueId));
  assert.equal(lifted.length, 25);
  const linked = new Set([...links.links.map(({ issueId }) => issueId), ...mu.issueIds]);
  assert.ok(lifted.every(({ issueId, url }) => url === `https://www.marvel.com/comics/issue/${issueId}/`
    && linked.has(issueId) && unapprovedIssueIds.includes(issueId)));
  for (const id of [42667, 42668, 60666, 60667]) {
    assert.ok(!links.links.some(({ issueId }) => issueId === id));
    assert.ok(!mu.issueIds.includes(id));
  }
});

test('existing saved MCU lists and shared reading progress survive the new catalog copies', () => {
  for (const revision of tieInRevisions.guides) {
    const payload = read(revision.file);
    const original = beforeTieInPayload(payload, revision);
    const curated = (items) => items.map((item) => ({ ...item, source: 'curated' }));
    let state = createList(createEmptyState(), { id: 'saved', name: payload.name, catalogId: revision.id });
    state = addIssuesToList(state, 'saved', curated(original.items)).state;
    state = createList(state, { id: 'other', name: 'Another list' });
    const shared = payload.items[revision.originalCount];
    state = addIssuesToList(state, 'other', curated([shared])).state;
    state = markRead(state, original.items[0].issueId, true, 123456);
    state = markRead(state, shared.issueId, true, 123457);
    state = setIssueNote(state, original.items[0].issueId, 'Keep my place');
    state = setIssueNote(state, shared.issueId, 'Already read');
    const values = new Map([[KEY, JSON.stringify(state)]]);
    const storage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    };
    const store = new Store({ storage });
    const initialBytes = storage.getItem(KEY);
    const loaded = store.load();
    assert.equal(storage.getItem(KEY), initialBytes, `${revision.id}: load must not rewrite saved data`);
    const saved = structuredClone(loaded.lists.saved);
    const progress = structuredClone(loaded.read);
    const notes = structuredClone(loaded.notes);
    const expectedIds = [...original.items.map(({ issueId }) => issueId), ...revision.additionIssueIds];
    const importCopy = (input, items, listId) => addIssuesToList(
      createList(input, { id: listId, name: payload.name, catalogId: revision.id }), listId, curated(items),
    ).state;
    const oldOnly = importCopy(loaded, original.items, 'baseline-only');
    assert.throws(() => assert.deepEqual(oldOnly.lists['baseline-only'].itemIds, expectedIds),
      undefined, `${revision.id}: the pre-extension copy must not satisfy the completed vector`);
    store.update((current) => importCopy(current, payload.items, 'new-copy'));
    assert.equal(store.lastUpdateOk, true, revision.id);
    const reloaded = new Store({ storage }).load();
    assert.deepEqual(reloaded.lists.saved, saved, revision.id);
    assert.deepEqual(reloaded.read, progress, revision.id);
    assert.deepEqual(reloaded.notes, notes, revision.id);
    assert.deepEqual(reloaded.lists['new-copy'].itemIds, expectedIds, revision.id);
    for (const id of revision.additionIssueIds) {
      assert.equal(reloaded.lists['new-copy'].collectedIn[id], heading, revision.id);
    }
  }
});

test('the tie-in inverse refuses an omitted, extra, reordered or altered comic', () => {
  const revision = tieInRevisions.guides.find(({ id }) => id === 'mcu-prep-the-avengers-2012');
  const payload = read(revision.file);
  const changed = (edit) => {
    const copy = structuredClone(payload);
    edit(copy);
    return copy;
  };
  assert.doesNotThrow(() => beforeTieInPayload(payload, revision));
  assert.throws(() => beforeTieInPayload(changed((copy) => {
    copy.items.pop();
    copy.count--;
  }), revision));
  assert.throws(() => beforeTieInPayload(changed((copy) => {
    copy.items.push({ ...copy.items.at(-1), issueId: 1 });
    copy.count++;
  }), revision));
  assert.throws(() => beforeTieInPayload(changed((copy) => {
    const tail = copy.items.splice(-2);
    copy.items.push(tail[1], tail[0]);
  }), revision));
  assert.throws(() => beforeTieInPayload(changed((copy) => {
    [copy.items[0], copy.items[1]] = [copy.items[1], copy.items[0]];
  }), revision));
  assert.throws(() => beforeTieInPayload(changed((copy) => {
    copy.items[3].title = `${copy.items[3].title} (edited)`;
  }), revision));
  assert.throws(() => beforeTieInPayload(changed((copy) => {
    copy.items.at(-1).collectedIn = 'Another heading';
  }), revision));
  assert.throws(() => beforeTieInPayload(changed((copy) => {
    copy.sourceOrigin = tieInRevisions.credit.before;
  }), revision), /current credit/);
});

// Vendoring rebuilds each payload from its checklist, so the additions must live there too or the
// next vendor run would quietly drop them. The old checklist must survive as an exact text prefix.
test('each checklist keeps its original text and lists exactly the payload additions under the heading', () => {
  const lf = (value) => value.replace(/\r\n/g, '\n');
  const manifest = read('curated-lists.json').lists;
  for (const [id, originalCount, , additions] of expected) {
    const { sourceFile } = manifest.find((entry) => entry.id === id);
    const current = lf(readFileSync(new URL(`../src/data/orders/${sourceFile}`, import.meta.url), 'utf8'));
    const original = lf(execFileSync('git', ['show', `${tieInRevisions.baselineCommit}:src/data/orders/${sourceFile}`],
      { encoding: 'utf8' }));
    assert.ok(current.startsWith(original.trimEnd()), `${id}: the original checklist text must be unchanged`);
    const { entries, unresolved } = parseChecklist(current);
    assert.deepEqual(unresolved, []);
    assert.deepEqual(parseChecklist(original).entries, entries.slice(0, originalCount), id);
    assert.deepEqual(entries.slice(originalCount).map(({ issueId, section }) => [Number(issueId), section]),
      additions.map((issueId) => [issueId, heading]), id);
    const payload = read(tieInRevisions.guides.find((guide) => guide.id === id).file);
    assert.deepEqual(entries.map(({ issueId }) => Number(issueId)), payload.items.map(({ issueId }) => issueId), id);
  }
});

test('the checklist inverse refuses an extra, missing, reordered or altered line', () => {
  const id = 'mcu-prep-the-avengers-2012';
  const markdown = readFileSync(new URL(`../src/data/orders/${id}.md`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const lines = markdown.trimEnd().split('\n');
  const extra = lines.at(-1).replace('52203', '52204');
  assert.doesNotThrow(() => beforeTieInChecklist(id, markdown));
  assert.throws(() => beforeTieInChecklist(id, `${markdown}${extra}\n`));
  assert.throws(() => beforeTieInChecklist(id, `${lines.slice(0, -1).join('\n')}\n`));
  assert.throws(() => beforeTieInChecklist(id, `${[...lines.slice(0, -2), lines.at(-1), lines.at(-2)].join('\n')}\n`));
  const first = lines.findIndex((line) => line.startsWith('- [ ]'));
  assert.throws(() => beforeTieInChecklist(id, markdown.replace(lines[first], lines[first].replace('- [ ]', '- [x]'))));
  assert.throws(() => beforeTieInChecklist(id, markdown.replace('## Official MCU tie-ins', '## Tie-ins')));
});

test('browser owner scenarios expect the complete current guide, including exact tie-in additions', async () => {
  const { ownerGuideExpectedRows, ownerGuideSavedCopyItems } = await import('../scripts/browser-owner-guide.mjs');
  assert.equal(typeof ownerGuideExpectedRows, 'function');
  for (const [id, originalCount, , additions] of expected) {
    const revision = tieInRevisions.guides.find((guide) => guide.id === id);
    const contract = JSON.parse(readFileSync(new URL(`./fixtures/owner-delivery/${id}.json`, import.meta.url), 'utf8'));
    const payload = read(revision.file);
    const rows = ownerGuideExpectedRows(contract, payload);
    assert.deepEqual(rows.map(({ issueId }) => issueId), payload.items.map(({ issueId }) => issueId), id);
    assert.deepEqual(rows.slice(originalCount).map(({ issueId }) => issueId), additions, id);
    assert.ok(rows.slice(originalCount).every(({ group }) => group === heading), id);
    assert.deepEqual(ownerGuideSavedCopyItems(payload, contract).map(({ issueId }) => issueId),
      payload.items.slice(0, originalCount)
        .filter((item) => item.identityEvidenceKind !== 'owner-confirmed-identity')
        .map(({ issueId }) => issueId), id);
    const changed = structuredClone(payload);
    changed.items.push(structuredClone(changed.items.at(-1)));
    assert.throws(() => ownerGuideExpectedRows(contract, changed), /tie-in additions/, id);
    const future = { ...contract, approvalDigest: 'f'.repeat(64) };
    assert.throws(() => ownerGuideExpectedRows(future, payload), /current guide/, id);
    const futureGroup = future.groups.length;
    future.groups = [...future.groups, heading];
    future.rows = [
      ...future.rows,
      ...payload.items.slice(originalCount).map((item, index) =>
        [originalCount + index + 1, item.issueId, item.title, futureGroup]),
    ];
    assert.deepEqual(ownerGuideExpectedRows(future, payload), rows, id);
    assert.deepEqual(ownerGuideSavedCopyItems(payload, future),
      payload.items.filter((item) => item.identityEvidenceKind !== 'owner-confirmed-identity'), id);
  }
});
