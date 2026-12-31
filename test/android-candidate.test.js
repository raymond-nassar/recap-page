import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import {
  ENVIRONMENT, OFFICIAL_ID, PROTOTYPE_ID, REPOSITORY, PACKET, digest,
  validateInvocation, resolveCandidateInput, resolveNativeMode, executionContext, protectionPolicy, requireApproval, eligibleReservation,
  requireUnusedCode, candidateNeverStarted, CANDIDATE_JOBS, requireSourceAncestry, sourceCommand, checkRecord, assertFiles, checkAssets, noNative,
  verifyNativeReport, withPrivateDirectory, certificateFingerprint, execute, verifyPolicyResource, verifyDexDefinitions,
} from '../scripts/android-candidate.mjs';
import { reserveAndroidBuild, sourceIdentity, artifactRecord, verifyArtifact } from '../scripts/lib/release-identity.mjs';
import { NATIVE_METHODS } from '../scripts/check-android-instrumentation.mjs';

const sha = 'a'.repeat(40);
const tree = 'b'.repeat(40);
const hash = 'c'.repeat(64);
const source = { sourceRevision: sha, sourceTree: tree, productVersion: '3.1.0' };
const identity = () => ({ schemaVersion: 1, productVersion: '3.1.0', platform: 'android',
  packageVersion: 3000003, channel: 'candidate', sourceRevision: sha, sourceTree: tree, sourceDirty: false });
const emptyLedger = () => ({ schemaVersion: 1, retiredThrough: 3000002, reservations: [] });
function invocation(mode = 'Candidate', path = '.github/workflows/android-release-candidate.yml') {
  return {
    input: { mode, sourceSha: sha, ledgerSha: mode === 'Candidate' ? 'd'.repeat(40) : '',
      code: mode === 'Candidate' ? '3000003' : '', highWater: mode === 'Candidate' ? '0' : '',
      evidence: mode === 'Candidate' ? `https://github.com/${REPOSITORY}/issues/578#issuecomment-123` : '' },
    context: { repository: REPOSITORY, event: 'workflow_dispatch', defaultBranch: 'main', ref: 'refs/heads/main',
      sha, workflowSha: sha, workflowRef: `${REPOSITORY}/${path}@refs/heads/main`, runId: 123, attempt: 1,
      actor: 'initiator', triggeringActor: 'initiator', rehearsalFlag: true, emulatorFlag: false, rehearsalSourceSha: sha },
    run: { id: 123, event: 'workflow_dispatch', head_sha: sha, head_branch: 'main',
      run_attempt: 1, workflow_id: 42, path },
  };
}
function environment() {
  return {
    name: ENVIRONMENT, id: 12, can_admins_bypass: false,
    deployment_branch_policy: { custom_branch_policies: true, protected_branches: false },
    protection_rules: [{ type: 'required_reviewers', prevent_self_review: false,
      reviewers: [{ type: 'User', reviewer: { id: 7, type: 'User' } }] }],
  };
}
const branches = () => ({ total_count: 1, branch_policies: [{ name: 'main', type: 'branch' }] });
const approve = () => [{ environments: [{ id: 12 }], state: 'approved', user: { id: 7, type: 'User', login: 'reviewer' } }];

test('manual caller identity makes CI rehearsal-only even when Candidate inputs are forged', () => {
  for (const [mode, path] of [['Candidate', '.github/workflows/android-release-candidate.yml'],
    ['Rehearsal', '.github/workflows/ci.yml']]) {
    const value = invocation(mode, path);
    assert.doesNotThrow(() => validateInvocation(value.input, value.context, value.run));
  }
  for (const change of [
    (v) => { v.context.event = 'push'; },
    (v) => { v.context.ref = 'refs/heads/feature'; },
    (v) => { v.run.head_sha = 'e'.repeat(40); },
    (v) => { v.context.attempt = v.run.run_attempt = 2; },
    (v) => { v.input.highWater = '3000003'; },
    (v) => { v.input.code = '2100000001'; },
    (v) => { v.input.sourceSha = 'main'; },
  ]) {
    const v = invocation();
    change(v);
    assert.throws(() => validateInvocation(v.input, v.context, v.run));
  }
  const forged = invocation('Candidate', '.github/workflows/ci.yml');
  assert.throws(() => validateInvocation(forged.input, forged.context, forged.run), /CI cannot sign/);
  const both = invocation('Rehearsal', '.github/workflows/ci.yml');
  both.context.emulatorFlag = true;
  assert.throws(() => validateInvocation(both.input, both.context, both.run), /exclusive/);
  both.context.emulatorFlag = false;
  both.input.code = '3000003';
  assert.throws(() => validateInvocation(both.input, both.context, both.run), /must not receive/);
  const current = invocation('Rehearsal', '.github/workflows/ci.yml');
  Object.assign(current.context, { nativeMode: 'rehearsal', rehearsalFlag: false, rehearsalSourceSha: '' });
  current.input.sourceSha = '';
  assert.doesNotThrow(() => validateInvocation(current.input, current.context, current.run));
  current.context.nativeMode = 'debug';
  assert.throws(() => validateInvocation(current.input, current.context, current.run), /exclusive/);
});

test('candidate derives the reserved application source rather than the executing tooling revision', () => {
  const v = invocation();
  const ledger = reserveAndroidBuild(emptyLedger(), source);
  v.context.workflowSha = 'e'.repeat(40);
  const input = { ...v.input, sourceSha: '', ledgerSha: '' };
  const resolved = resolveCandidateInput(input, v.context, ledger);
  assert.equal(resolved.sourceSha, source.sourceRevision);
  assert.notEqual(resolved.sourceSha, v.context.workflowSha);
  assert.equal(resolved.ledgerSha, v.context.workflowSha);
  assert.deepEqual(resolveCandidateInput(v.input, v.context, ledger), v.input,
    'Fully pinned source and ledger callers retain their checked pins');
  for (const patch of [{ code: '3000004' }, { sourceSha: v.context.workflowSha }]) {
    assert.throws(() => resolveCandidateInput({ ...input, ...patch }, v.context, ledger));
  }
  const sealed = structuredClone(ledger);
  sealed.reservations[0].artifact = { name: 'recap-page-android.aab', bytes: 1, sha256: hash };
  assert.throws(() => resolveCandidateInput(input, v.context, sealed), /unsealed/);
  const rehearsal = invocation('Rehearsal');
  rehearsal.input.sourceSha = '';
  assert.equal(resolveCandidateInput(rehearsal.input, rehearsal.context, null).sourceSha, sha);
  for (const patch of [{ sourceSha: 'd'.repeat(40) }, { code: '3000003' }, { ledgerSha: sha },
    { highWater: '0' }, { evidence: v.input.evidence }]) {
    assert.throws(() => validateInvocation({ ...rehearsal.input, ...patch }, rehearsal.context, rehearsal.run));
  }
});

test('native mode resolves raw dispatch inputs and rejects mixed or orphan legacy intent', async () => {
  const root = await mkdtemp(join(tmpdir(), 'recap-native-mode-'));
  const path = join(root, 'event.json');
  const environment = { GITHUB_EVENT_PATH: path, GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_SHA: sha, GITHUB_WORKFLOW_SHA: sha };
  try {
    for (const [inputs, expected] of [
      [{}, 'none'], [{ native_mode: 'none' }, 'none'], [{ native_mode: 'debug' }, 'debug'],
      [{ native_mode: 'rehearsal' }, 'rehearsal'], [{ android_emulator: 'true' }, 'debug'],
      [{ android_rehearsal: true, android_rehearsal_source_sha: sha }, 'rehearsal'],
      [{ native_mode: 'none', android_rehearsal: 'true', android_emulator: 'false', android_rehearsal_source_sha: sha }, 'rehearsal'],
    ]) {
      await writeFile(path, JSON.stringify({ inputs }));
      assert.deepEqual(resolveNativeMode(await executionContext(environment)),
        { mode: expected, sourceSha: expected === 'rehearsal' ? sha : '' });
    }
    for (const inputs of [
      { native_mode: 'unknown' }, { android_emulator: 'yes' },
      { android_rehearsal: true, android_emulator: true, android_rehearsal_source_sha: sha },
      { native_mode: 'debug', android_emulator: true },
      { native_mode: 'rehearsal', android_rehearsal: true, android_rehearsal_source_sha: sha },
      { android_rehearsal_source_sha: sha }, { native_mode: 'rehearsal', android_rehearsal_source_sha: sha },
      { android_rehearsal: true }, { android_rehearsal: true, android_rehearsal_source_sha: 'main' },
      { android_rehearsal: true, android_rehearsal_source_sha: 'd'.repeat(40) },
    ]) {
      await writeFile(path, JSON.stringify({ inputs }));
      const awaitedContext = await executionContext(environment);
      assert.throws(() => resolveNativeMode(awaitedContext));
    }
    await writeFile(path, JSON.stringify({ inputs: { native_mode: 'rehearsal' } }));
    const current = await executionContext(environment);
    assert.throws(() => resolveNativeMode({ ...current, sha: 'd'.repeat(40) }));
    assert.throws(() => resolveNativeMode({ ...current, event: 'push' }));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('protection requires actual no-bypass human review and exact main-only deployment policy', () => {
  const policy = protectionPolicy(environment(), branches());
  assert.equal(policy.environmentId, 12);
  assert.equal(policy.preventSelfReview, false);
  for (const modify of [
    (env) => { delete env.can_admins_bypass; },
    (env) => { env.can_admins_bypass = true; },
    (env) => { env.protection_rules[0].prevent_self_review = true; },
    (env) => { delete env.protection_rules[0].prevent_self_review; },
    (env) => { env.protection_rules[0].reviewers[0].type = 'Team'; },
    (env) => { env.protection_rules = []; },
    (env) => { env.deployment_branch_policy = null; },
  ]) {
    const env = environment();
    modify(env);
    assert.throws(() => protectionPolicy(env, branches()));
  }
  assert.throws(() => protectionPolicy(environment(), { total_count: 1, branch_policies: [{ name: '*', type: 'branch' }] }));
  assert.throws(() => protectionPolicy(environment(), { total_count: 1, branch_policies: [{ name: 'main', type: 'tag' }] }));
  const recreated = environment();
  recreated.id = 13;
  assert.notEqual(protectionPolicy(recreated, branches()).sha256, policy.sha256);
});

test('policy restoration without the actual current-run environment approval is not authorization', () => {
  const policy = protectionPolicy(environment(), branches());
  const { context } = invocation();
  assert.equal(requireApproval(approve(), policy, context).approved, true);
  assert.equal(requireApproval(approve(), policy,
    { ...context, actor: 'reviewer', triggeringActor: 'reviewer' }).approved, true,
  'The listed human owner may manually approve their own dispatched run');
  assert.equal(requireApproval([{ ...approve()[0], user: { id: 7, type: 'User', login: 'initiator' } }], policy, context).approved, true);
  for (const history of [[], null, [{ ...approve()[0], state: 'rejected' }],
    [{ ...approve()[0], state: 'waiting' }],
    [{ ...approve()[0], environments: [{ id: 13 }] }],
    [{ ...approve()[0], user: { id: 7, type: 'Bot', login: 'reviewer' } }],
    [{ ...approve()[0], user: null }],
    [{ ...approve()[0], user: { id: 8, type: 'User', login: 'reviewer' } }],
    [...approve(), ...approve()]]) {
    assert.throws(() => requireApproval(history, policy, context));
  }
  assert.throws(() => requireApproval([{ ...approve()[0], user: { id: 8, type: 'User', login: 'initiator' } }], policy, context),
    /listed authorized human/, 'Matching the actor does not authorize an unlisted reviewer');
  assert.throws(() => requireApproval(approve(), policy, { ...context, attempt: 2 }));
});

test('source ancestry and current ledger prevent stale seals without losing later reservations', async () => {
  const selected = reserveAndroidBuild(emptyLedger(), source);
  const later = reserveAndroidBuild(selected, source);
  assert.equal(eligibleReservation(selected, later, source, '3000003').versionCode, 3000003);
  const sealed = structuredClone(later);
  sealed.reservations[0].artifact = { name: 'recap-page-android.aab', bytes: 1, sha256: hash };
  assert.throws(() => eligibleReservation(selected, sealed, source, '3000003'), /sealed/);
  assert.throws(() => eligibleReservation(selected, later, { ...source, sourceTree: sha }, '3000003'), /selected source/);
  assert.equal(later.reservations.length, 2);
  assert.equal(selected.reservations[0].artifact, null);
  const root = await mkdtemp(join(tmpdir(), 'recap-candidate-ancestry-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe', encoding: 'utf8' }).trim();
  try {
    git('init', '--quiet');
    const commits = [];
    for (const label of ['source', 'ledger', 'tooling']) {
      await writeFile(join(root, label), label);
      git('add', '.');
      git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false',
        'commit', '--quiet', '-m', label);
      commits.push(git('rev-parse', 'HEAD'));
    }
    requireSourceAncestry(root, commits[0], commits[1], commits[2], commits[2]);
    assert.throws(() => requireSourceAncestry(root, commits[2], commits[1], commits[2], commits[2]),
      /git failed/, 'All commits are on main, but selected source must precede the ledger');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('consumed candidate attempts are rejected and incomplete bounded history never passes', async () => {
  await requireUnusedCode(async () => ({ total_count: 1,
    workflow_runs: [{ id: 123, display_title: 'Android Candidate code 3000003 source a' }] }), '3000003', 123);
  await assert.rejects(requireUnusedCode(async () => ({ total_count: 1,
    workflow_runs: [{ id: 122, display_title: 'Android Candidate code 3000003 source a' }] }), '3000003', 123), /earlier dispatch/);
  await assert.rejects(requireUnusedCode(async () => ({ total_count: 2,
    workflow_runs: [{ id: 123, display_title: 'Android Candidate code 3000003 ledger b' },
      { id: 122, display_title: 'Android Candidate code 3000003 ledger a' }] }), '3000003', 123), /earlier dispatch/);
  await assert.rejects(requireUnusedCode(async () => ({ total_count: 0, workflow_runs: [] }),
    '3000003', 123), /does not include this run/);
  let reads = 0;
  await assert.rejects(requireUnusedCode(async () => { reads += 1; return { total_count: 301, workflow_runs: [] }; },
    '3000003', 123), /bounded read/);
  assert.equal(reads, 3);
});

test('a Candidate code is freed only when GitHub records that the earlier candidate job never got a runner', async () => {
  const workflow = await readFile(new URL('../.github/workflows/android-release-candidate.yml', import.meta.url), 'utf8');
  const lines = workflow.split(/\r?\n/);
  for (const name of Object.values(CANDIDATE_JOBS)) assert.ok(lines.includes(`    name: ${name}`), name);
  const producer = await readFile(new URL('../scripts/android-candidate.mjs', import.meta.url), 'utf8');
  assert.match(producer, /input\.code, context\.runId, \(id\) => github\(`\$\{prefix\}\/actions\/runs\/\$\{id\}\/jobs\?filter=all&per_page=100`\)\);/);
  const run = { id: 122, status: 'completed', conclusion: 'cancelled', run_attempt: 1,
    display_title: 'Android Candidate code 3000036 ledger a' };
  const job = (name, extra) => ({ name, run_id: 122, run_attempt: 1, status: 'completed', ...extra });
  const preflightJob = job(CANDIDATE_JOBS.preflight, { conclusion: 'success', runner_id: 7, runner_name: 'GitHub Actions 7', steps: [{}] });
  const rehearsal = job(CANDIDATE_JOBS.rehearsal, { conclusion: 'skipped', runner_id: null, runner_name: null, steps: [] });
  const candidate = job(CANDIDATE_JOBS.candidate, { conclusion: 'cancelled', runner_id: 0, runner_name: '', steps: [] });
  const record = (...jobs) => ({ total_count: jobs.length, jobs });
  const never = record(preflightJob, rehearsal, candidate);
  const history = (...runs) => async () => ({ total_count: runs.length + 1,
    workflow_runs: [{ id: 123, display_title: 'Android Candidate code 3000036 ledger b' }, ...runs] });
  const reader = (jobs) => async (id) => { assert.equal(id, 122); return jobs; };

  assert.equal(candidateNeverStarted(run, never), true);
  await requireUnusedCode(history(run), '3000036', 123, reader(never));
  const refusedByPreflight = { ...run, conclusion: 'failure' };
  const skipped = record({ ...preflightJob, conclusion: 'failure' }, rehearsal,
    { ...candidate, conclusion: 'skipped', runner_id: null, runner_name: null });
  await requireUnusedCode(history(refusedByPreflight), '3000036', 123, reader(skipped));
  await assert.rejects(requireUnusedCode(history(run), '3000036', 123), /earlier dispatch/);

  for (const [label, candidateRun, jobs] of [
    ['candidate got a runner', run, record(preflightJob, rehearsal, { ...candidate, runner_id: 9, runner_name: 'GitHub Actions 9' })],
    ['runner id without a name', run, record(preflightJob, rehearsal, { ...candidate, runner_id: 9 })],
    ['runner name without an id', run, record(preflightJob, rehearsal, { ...candidate, runner_name: 'GitHub Actions 9' })],
    ['candidate ran a step', run, record(preflightJob, rehearsal, { ...candidate, steps: [{}] })],
    ['candidate failed', run, record(preflightJob, rehearsal, { ...candidate, conclusion: 'failure' })],
    ['candidate still waiting', { ...run, status: 'waiting', conclusion: null }, record(preflightJob, rehearsal, { ...candidate, status: 'waiting', conclusion: null })],
    ['rerun', { ...run, run_attempt: 2 }, never],
    ['job from a rerun', run, record(preflightJob, rehearsal, { ...candidate, run_attempt: 2 })],
    ['job from another run', run, record(preflightJob, rehearsal, { ...candidate, run_id: 121 })],
    ['run says success', { ...run, conclusion: 'success' }, never],
    ['runner fields omitted', run, record(preflightJob, rehearsal, (({ runner_id: _runnerId, runner_name: _runnerName, ...rest }) => rest)(candidate))],
    ['incomplete record', run, { total_count: 4, jobs: never.jobs }],
    ['no candidate job', run, record(preflightJob, rehearsal)],
    ['two candidate jobs', run, record(preflightJob, candidate, candidate)],
    ['unknown extra job', run, record(preflightJob, rehearsal, candidate, { ...candidate, name: 'other' })],
    ['no record', run, undefined],
  ]) {
    assert.equal(candidateNeverStarted(candidateRun, jobs), false, label);
    await assert.rejects(requireUnusedCode(history(candidateRun), '3000036', 123, reader(jobs)), /earlier dispatch/, label);
  }
});

test('source-rooted CLI survives different tooling commits and intervening development control', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'recap-candidate-root-'));
  try {
    const roots = [join(scratch, 'app'), join(scratch, 'tooling')];
    for (const [index, root] of roots.entries()) {
      await mkdir(join(root, 'scripts', 'lib'), { recursive: true });
      for (const name of ['android-release.mjs', 'lib/release-identity.mjs']) {
        await cp(new URL(`../scripts/${name}`, import.meta.url), join(root, 'scripts', name));
      }
      await writeFile(join(root, 'package.json'), JSON.stringify({ type: 'module', version: '3.1.0', fixture: index }));
      const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe', encoding: 'utf8' }).trim();
      git('init', '--quiet');
      git('add', '.');
      git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false',
        'commit', '--quiet', '-m', 'Synthetic candidate source');
    }
    const root = roots[0];
    const pin = { ...sourceIdentity(root), productVersion: '3.1.0' };
    const ledger = join(scratch, 'ledger.json');
    await writeFile(ledger, JSON.stringify(reserveAndroidBuild(emptyLedger(), pin)));
    const options = { code: '3000003', ledger };
    const chosen = JSON.parse(sourceCommand(root, 'version', [], options));
    assert.equal(chosen.identity.sourceRevision, pin.sourceRevision);
    assert.throws(() => sourceCommand(roots[1], 'version', [], options), /failed/);
    assert.equal(JSON.parse(sourceCommand(root, 'version', [])).identity.channel, 'development');
    assert.equal(JSON.parse(sourceCommand(root, 'version', [], options)).identity.channel, 'candidate');
    const bundle = join(scratch, 'recap-page-android.aab');
    const record = join(scratch, 'record.json');
    await writeFile(bundle, 'Not a real AAB; identity CLI fixture only.');
    sourceCommand(root, 'record', [bundle, record], options);
    checkRecord(JSON.parse(await readFile(record, 'utf8')), chosen.identity);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('only exact candidate identity and the complete public allowlist may be retained', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'recap-candidate-output-'));
  try {
    for (const name of PACKET) await writeFile(join(scratch, name), 'fixture');
    await assertFiles(scratch, PACKET);
    const path = join(scratch, 'recap-page-android.aab');
    const record = await artifactRecord(path, identity());
    checkRecord(record, identity());
    assert.throws(() => checkRecord({ ...record, channel: 'development' }, identity()), /development/);
    assert.throws(() => checkRecord({ ...record, sourceRevision: tree }, identity()), /differs/);
    await writeFile(join(scratch, 'upload.p12'), 'not a key');
    await assert.rejects(assertFiles(scratch, PACKET), /extra/);
    await writeFile(path, 'tampered');
    await assert.rejects(verifyArtifact(path, record), /changed/);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('only the exact approved Play services DEX classes and packages are accepted', async () => {
  const inventory = (await readFile(new URL('../scripts/android/google-play-services-classes.txt', import.meta.url), 'utf8'))
    .trimEnd().split(/\r?\n/);
  assert.equal(inventory.length, 5060);
  const row = (kind, name) => `${kind} d 0\t0\t0\t${name}`;
  const base = [row('P', '<TOTAL>'), row('P', PROTOTYPE_ID), row('C', `${PROTOTYPE_ID}.MainActivity`)];
  const approved = [...base, row('P', 'androidx.core'), ...inventory.map((name) => row('C', name))];
  assert.doesNotThrow(() => verifyDexDefinitions(approved.join('\n')));
  assert.doesNotThrow(() => verifyDexDefinitions(approved.join('\n'), { playServices: true }));
  assert.throws(() => verifyDexDefinitions(approved.join('\n'), { playServices: false }));
  assert.throws(() => verifyDexDefinitions(base.join('\n'), { playServices: true }));
  assert.doesNotThrow(() => verifyDexDefinitions(base.join('\n'), { playServices: false }));
  assert.throws(() => verifyDexDefinitions([...approved, row('C', 'androidx.core.UnapprovedByRecap')].join('\n')));
  assert.throws(() => verifyDexDefinitions([...approved, row('P', 'androidx.core.unapproved')].join('\n')));
  assert.throws(() => verifyDexDefinitions([...approved, row('F',
    `${PROTOTYPE_ID}.MainActivity androidx.core.UnapprovedByRecap field`)].join('\n')));
  assert.throws(() => verifyDexDefinitions(approved.slice(0, -1).join('\n')));
});

test('Play services manifest and DEX profiles follow the selected source', async () => {
  const { playServicesSourceProfile, assertPlayServicesManifest } = await import('../scripts/android-candidate.mjs');
  assert.equal(typeof playServicesSourceProfile, 'function');
  assert.equal(typeof assertPlayServicesManifest, 'function');
  const legacy = 'dependencies { }';
  const approved = "dependencies { implementation 'com.google.android.gms:play-services-auth:22.0.0' }";
  assert.equal(playServicesSourceProfile(legacy), false);
  assert.equal(playServicesSourceProfile(approved), true);
  assert.throws(() => playServicesSourceProfile(approved.replace('22.0.0', '22.1.0')));
  assert.throws(() => playServicesSourceProfile(approved + approved));
  assert.throws(() => playServicesSourceProfile("implementation 'com.google.android.gms:play-services-auth'"));
  assert.doesNotThrow(() => assertPlayServicesManifest({ verified: true, playServices: true }, true));
  assert.doesNotThrow(() => assertPlayServicesManifest({ verified: true, playServices: false }, false));
  assert.throws(() => assertPlayServicesManifest({ verified: true, playServices: false }, true));
  assert.throws(() => assertPlayServicesManifest({ verified: true, playServices: true }, false));
  assert.throws(() => assertPlayServicesManifest({ verified: true }, true));
});

test('R8 output is checked through its mapping only when the release source minifies (#1672)', async () => {
  const { releaseShrinkProfile, assertBundleMapping, R8_MAPPING_ENTRY } = await import('../scripts/android-candidate.mjs');
  const inventory = (await readFile(new URL('../scripts/android/google-play-services-classes.txt', import.meta.url), 'utf8'))
    .trimEnd().split(/\r?\n/);
  const row = (kind, name) => `${kind} d 0\t0\t0\t${name}`;
  const owner = 'androidx.core.app.NotificationCompatBuilder';
  const mapped = [row('P', '<TOTAL>'), row('P', 'android'), row('P', 'android.app'), row('P', PROTOTYPE_ID),
    row('C', `${PROTOTYPE_ID}.MainActivity`), row('C', 'android.app.AppComponentFactory'),
    ...inventory.slice(0, 3).map((name) => row('C', name)), row('C', owner),
    row('C', `${owner}$$ExternalSyntheticApiModelOutline4`),
    row('C', 'androidx.fragment.app.SpecialEffectsController$Operation$LifecycleImpact$EnumUnboxingSharedUtility'),
    row('M', `${owner} void androidx.core.app.NotificationCompatBuilder.build()`),
    row('F', `${owner} ${owner} ${owner}$$InternalSyntheticLambda$1$${'a'.repeat(64)}$1.f$0`)];
  assert.ok(inventory.includes(owner) && inventory.includes('androidx.fragment.app.SpecialEffectsController$Operation$LifecycleImpact'));
  assert.doesNotThrow(() => verifyDexDefinitions(mapped.join('\n'), { playServices: true, mapped: true }));
  assert.throws(() => verifyDexDefinitions(mapped.join('\n'), { playServices: true }));
  assert.throws(() => verifyDexDefinitions(mapped.join('\n'), { playServices: false, mapped: true }), /profiles differ/);
  for (const extra of [row('C', 'androidx.core.UnapprovedByRecap$$ExternalSyntheticLambda0'),
    row('C', 'android.app.Activity'), row('C', `${PROTOTYPE_ID}.NativeIntegrationTest`),
    row('M', `${owner} void androidx.core.UnapprovedByRecap.build()`), row('P', 'android.content')]) {
    assert.throws(() => verifyDexDefinitions([...mapped, extra].join('\n'), { playServices: true, mapped: true }));
  }
  assert.throws(() => verifyDexDefinitions(mapped.join('\n'), { playServices: true, mapped: 'yes' }), /explicit/);

  const build = (minify, resources = minify) => `android {\n    buildTypes {\n        release {\n`
    + `            debuggable false\n            minifyEnabled ${minify}\n            shrinkResources ${resources}\n`
    + '        }\n    }\n}\n';
  assert.equal(releaseShrinkProfile(build(true)), true);
  assert.equal(releaseShrinkProfile(build(false).replace(/\n/g, '\r\n')), false);
  assert.throws(() => releaseShrinkProfile(build(true, false)), /alike/);
  assert.throws(() => releaseShrinkProfile(build(true).replace('            shrinkResources true\n', '')), /alike/);
  assert.throws(() => releaseShrinkProfile('android { }'), /release build type/);
  const files = [{ name: 'base/manifest/AndroidManifest.xml' }];
  assert.doesNotThrow(() => assertBundleMapping(files, false));
  assert.throws(() => assertBundleMapping(files, true), /must carry exactly one/);
  assert.doesNotThrow(() => assertBundleMapping([...files, { name: R8_MAPPING_ENTRY }], true));
  assert.throws(() => assertBundleMapping([...files, { name: R8_MAPPING_ENTRY }], false), /must not carry/);
});

test('the release harness must find every class it names in itself, the shrunk app or the platform (#1672)', async () => {
  const { assertHarnessResolves, jarClassNames } = await import('../scripts/android-candidate.mjs');
  const row = (status, name) => `C ${status} 0\t0\t0\t${name}`;
  const harness = [row('d', 'androidx.test.runner.AndroidJUnitRunner'), row('r', 'androidx.tracing.Trace'),
    row('r', 'android.app.Instrumentation'), row('r', 'a.b'), row('r', 'int[]'), row('r', 'kotlin.Unit[][]'),
    row('r', 'androidx.test.runner.AndroidJUnitRunner[]'), row('r', 'java.beans.Introspector'),
    row('d', 'androidx.test.internal.runner.package-info'),
    'M r 0\t0\t0\tandroidx.tracing.Trace void beginSection(java.lang.String)'].join('\n');
  const platform = new Set(['android.app.Instrumentation']);
  const app = (...names) => names.map((name) => row('d', name)).join('\n');
  assert.doesNotThrow(() => assertHarnessResolves(harness, app('androidx.tracing.Trace', 'a.b', 'kotlin.Unit'), platform));
  // Rehearsal 47004227608: R8 removed androidx.tracing.Trace from the app and the runner crashed at startup.
  assert.throws(() => assertHarnessResolves(harness, app('a.b', 'kotlin.Unit'), platform),
    /names 1 classes the app and platform do not define: androidx\.tracing\.Trace$/);
  assert.throws(() => assertHarnessResolves(harness, app('androidx.tracing.Trace', 'a.b'), platform), /kotlin\.Unit$/);
  assert.throws(() => assertHarnessResolves(`${harness}\n${row('r', 'java.beans.XMLEncoder')}`,
    app('androidx.tracing.Trace', 'a.b', 'kotlin.Unit'), platform), /java\.beans\.XMLEncoder$/);
  assert.throws(() => assertHarnessResolves(harness, app('androidx.tracing.Trace', 'a.b', 'kotlin.Unit'), new Set()),
    /platform classes are missing/);
  assert.throws(() => assertHarnessResolves(harness, '', platform), /base APK DEX defines no classes/);
  assert.throws(() => assertHarnessResolves(`${harness}\n${row('x', 'a.c')}`, app('a.b'), platform), /unexpected status/);
  assert.throws(() => assertHarnessResolves(`${harness}\n${row('r', 'a b')}`, app('a.b'), platform), /malformed/);

  const entry = (name) => {
    const bytes = Buffer.from(name);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(bytes.length, 28);
    return Buffer.concat([header, bytes]);
  };
  const jar = (names, count = names.length) => {
    const directory = Buffer.concat(names.map(entry));
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(count, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(4, 16);
    return Buffer.concat([Buffer.alloc(4), directory, end]);
  };
  assert.deepEqual([...jarClassNames(jar(['android/', 'android/app/Instrumentation.class', 'android/R$id.class']))],
    ['android.app.Instrumentation', 'android.R$id']);
  assert.throws(() => jarClassNames(jar(['a.class', 'b.class'], 3)), /malformed|out of bounds|size mismatch/);
  assert.throws(() => jarClassNames(jar(['a.class', 'b.class']), 1), /out of bounds/);
  assert.throws(() => jarClassNames(Buffer.alloc(30)), /no central directory/);
});

test('actual asset bytes, source hashes, fixed origin and exact inventory are checked', async () => {
  const mainClass = `${PROTOTYPE_ID}.MainActivity`;
  const nestedClass = `${mainClass}$Chrome`;
  const dexRow = (kind, payload, status = 'd') => `${kind} ${status} 0\t0\t0\t${payload}`;
  const dexRows = [dexRow('P', '<TOTAL>'), dexRow('P', 'io'), dexRow('P', PROTOTYPE_ID),
    dexRow('C', mainClass), dexRow('C', nestedClass),
    dexRow('F', `${mainClass} android.os.Handler handler`),
    dexRow('M', `${mainClass} void onCreate(android.os.Bundle)`),
    dexRow('F', `${nestedClass} boolean popup`), dexRow('M', `${nestedClass} void <init>()`)];
  assert.doesNotThrow(() => verifyDexDefinitions(dexRows.join('\n')),
    'Typed field and method payloads must be checked by their declared class owners');
  for (const name of ['foreign.Library', `${PROTOTYPE_ID}Extra.MainActivity`, `${PROTOTYPE_ID}.NativeIntegrationTest`,
    `${PROTOTYPE_ID}.FixtureDocumentProvider`, `${PROTOTYPE_ID}.FixtureMetadataServer`, 'androidx.core.Library']) {
    assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('C', name)].join('\n')));
  }
  assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('P', 'java.lang')].join('\n')), /package/);
  const foreignClasses = Array.from({ length: 12 }, (_, index) => `unapproved.example.Library${index}`);
  const foreignInventory = [...dexRows, 'P d 7\t11\t80\tunapproved',
    ...foreignClasses.map((name) => dexRow('C', name)),
    dexRow('C', 'unapproved.example.Referenced', 'r'),
    `C d 9007199254740992\t0\t0\tunapproved.example.InvalidMetrics`,
    dexRow('C', 'unapproved.example.Invalid PRIVATE_CLASS_PAYLOAD'),
    dexRow('M', 'unapproved.example.Library0 void PRIVATE_METHOD(PRIVATE_PARAMETER)'),
    dexRow('F', 'unapproved.example.Library0 java.lang.String PRIVATE_FIELD')].join('\n');
  assert.throws(() => verifyDexDefinitions(foreignInventory), (error) => {
    assert.ok(error.message.startsWith('Android candidate: foreign DEX package hierarchy'));
    const match = error.message.match(/; dexDefinition=(\{.*\})$/);
    assert.ok(match, 'A rejected package must identify its bounded declared class context');
    const detail = JSON.parse(match[1]);
    assert.equal(detail.kind, 'P');
    assert.equal(detail.status, 'd');
    assert.deepEqual(detail.metrics, { definitions: 7, references: 11, bytes: 80 });
    assert.equal(detail.nameShape, 'qualified');
    assert.equal(detail.namespaceRelation, 'foreign');
    assert.equal(detail.identifier, 'unapproved');
    assert.equal(detail.classCount, 12);
    assert.deepEqual(detail.classes, [...foreignClasses].sort().slice(0, 8));
    assert.doesNotMatch(error.message, /PRIVATE_/);
    return true;
  });
  assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('C', 'com.example.Foreign'),
    dexRow('C', 'com.example.Foreign$Nested')].join('\n')), (error) => {
    const detail = JSON.parse(error.message.match(/; dexDefinition=(\{.*\})$/)[1]);
    assert.equal(detail.kind, 'C');
    assert.equal(detail.identifier, 'com.example.Foreign');
    assert.equal(detail.classCount, 2);
    assert.deepEqual(detail.classes, ['com.example.Foreign', 'com.example.Foreign$Nested']);
    return true;
  });
  for (const name of ['com/PRIVATE_URI', 'com.\u001bPRIVATE_CONTROL', `com.${'x'.repeat(201)}`]) {
    assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('P', name)].join('\n')), (error) => {
      const detail = JSON.parse(error.message.match(/; dexDefinition=(\{.*\})$/)[1]);
      assert.equal(detail.identifier, null);
      assert.equal(detail.identifierSha256, digest(name));
      assert.ok(['invalid', 'overlong'].includes(detail.nameShape));
      assert.doesNotMatch(error.message, /PRIVATE_/);
      return true;
    });
  }
  assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('F', 'foreign.Library int value')].join('\n')), /owner/);
  assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('F', 'foreign.Library int PRIVATE_FIELD_PAYLOAD')].join('\n')), (error) => {
    assert.ok(error.message.includes('owner') && !error.message.includes('dexDefinition='));
    assert.doesNotMatch(error.message, /PRIVATE_/);
    return true;
  });
  assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('M', `${PROTOTYPE_ID}.Missing void method()`)].join('\n')), /owner/);
  assert.throws(() => verifyDexDefinitions(dexRows.filter((line) => line !== dexRow('C', mainClass)).join('\n')), /MainActivity/);
  for (const status of ['r', 'x', 'k']) {
    assert.throws(() => verifyDexDefinitions(dexRows.map((line) => line === dexRow('C', mainClass)
      ? dexRow('C', mainClass, status) : line).join('\n')), /status/);
  }
  for (const malformed of ['Z d 0\t0\t0\tunknown', `C d -1\t0\t0\t${mainClass}`,
    `C d 0\t0\twrong\t${mainClass}`, `C d 9007199254740992\t0\t0\t${mainClass}`,
    dexRow('M', mainClass), `${dexRow('C', mainClass)} extra`, dexRow('C', 'int'),
    dexRow('F', `${mainClass} int field\tunexpected`), 'PRIVATE_HEADER']) {
    assert.throws(() => verifyDexDefinitions([...dexRows, malformed].join('\n')));
  }
  assert.throws(() => verifyDexDefinitions(''), /row count/);
  assert.throws(() => verifyDexDefinitions(dexRows.slice(1).join('\n')), /aggregate root/);
  assert.throws(() => verifyDexDefinitions([...dexRows, dexRows[0]].join('\n')), /duplicate/);
  assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('C', mainClass)].join('\n')), /duplicate/);
  assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('P', `${PROTOTYPE_ID}.empty`)].join('\n')), /no declared class/);
  assert.throws(() => verifyDexDefinitions(dexRows.join('\n') + '\u001b'), /control/);
  assert.throws(() => verifyDexDefinitions([...dexRows, dexRow('F', `${mainClass} ${'x'.repeat(4097)}`)].join('\n')), /bound/);
  const { derivedSdkContext, assertCodeFreeConfig, assertGeneratedSplitsSource, BUNDLETOOL } = await import('../scripts/android-candidate.mjs');
  assert.equal(typeof derivedSdkContext, 'function', 'Bind derived SDK expectations to the reviewed tool and device profile');
  const device = { sdkVersion: 36, screenDensity: 420, supportedAbis: ['x86_64'], supportedLocales: ['en-US'] };
  assert.equal(derivedSdkContext(BUNDLETOOL.sha256, device), 'bundletool-1.18.3-api36');
  for (const changed of [{ ...device, sdkVersion: 35 }, { ...device, supportedAbis: ['arm64-v8a'] },
    { ...device, screenDensity: 480 }, { ...device, expectedMinSdk: 32 }]) {
    assert.throws(() => derivedSdkContext(BUNDLETOOL.sha256, changed));
  }
  assert.throws(() => derivedSdkContext('0'.repeat(64), device));
  assert.equal(typeof assertGeneratedSplitsSource, 'function');
  assertGeneratedSplitsSource([{ name: 'base/res/xml/backup_rules.xml' }],
    ['xml', 'values', 'values-v27', 'values-night', 'values-night-v27']);
  assert.throws(() => assertGeneratedSplitsSource([{ name: 'base/res/xml/splits0.xml' }], ['xml', 'values']), /collision/);
  assert.throws(() => assertGeneratedSplitsSource([], ['values-fr']), /resource profile/);
  assertCodeFreeConfig([{ name: 'AndroidManifest.xml' }, { name: 'resources.arsc' }]);
  for (const name of ['classes.dex', 'classes2.dex', 'classes10.dex']) {
    assert.throws(() => assertCodeFreeConfig([{ name }]), /must not contain DEX/);
  }
  const verifierSource = await readFile(new URL('../scripts/android-candidate.mjs', import.meta.url), 'utf8');
  assert.match(verifierSource, /java\('SPLIT_MANIFEST',[^\n]+version\.versionName, 'apk', derivedContext,/);
  assert.match(verifierSource, /java\('BASE_APK_POLICY_MANIFEST',[\s\S]*?version\.versionName,\s*'app', derivedContext,/);
  assert.match(verifierSource, /java\('BASE_APK_SPLITS_XML', 'generated-splits', baseManifestPath,[\s\S]*?\.\.\.splitManifestPaths\)/);
  noNative([{ name: 'base/assets/recap/js/lib/model.js', elf: false }]);
  for (const entry of [{ name: 'base/lib/x86_64/library.so', elf: false },
    { name: 'lib/x86_64/library.so', elf: false }, { name: 'base/assets/disguised', elf: true }]) {
    assert.throws(() => noNative([entry]), /native library/);
  }
  const scratch = await mkdtemp(join(tmpdir(), 'recap-candidate-assets-'));
  try {
    const root = join(scratch, 'source');
    const generated = join(scratch, 'generated');
    const assets = join(scratch, 'assets');
    const extracted = join(assets, 'recap');
    await mkdir(join(root, 'src'), { recursive: true });
    await mkdir(generated);
    await writeFile(join(root, 'src', 'sample.js'), 'fixture');
    const files = [
      { path: 'sample.js', sha256: digest('fixture'), source: 'src/sample.js', sourceSha256: digest('fixture') },
      { path: 'android-config.json', sha256: digest('{"origin":"http://127.0.0.1:8787","version":"3.1.0"}') },
      { path: 'build-info.json', sha256: digest(JSON.stringify(identity())) },
    ];
    await writeFile(join(generated, 'sample.js'), 'fixture');
    await writeFile(join(generated, 'android-config.json'), '{"origin":"http://127.0.0.1:8787","version":"3.1.0"}');
    await writeFile(join(generated, 'build-info.json'), JSON.stringify(identity()));
    await writeFile(join(generated, '.recap-android-assets'), 'owned fixture');
    await writeFile(join(generated, 'android-assets.json'), JSON.stringify({ build: identity(), files }));
    await mkdir(extracted, { recursive: true });
    for (const name of [...files.map((file) => file.path), 'android-assets.json']) {
      await cp(join(generated, name), join(extracted, name));
    }
    assert.equal((await checkAssets(extracted, generated, root, identity(), 'AAB')).files, 4);
    assert.equal((await checkAssets(extracted, generated, root, identity(), 'base-APK')).files, 4);
    const admission = [];
    for (const stage of ['AAB', 'base-APK']) {
      await writeFile(join(assets, 'unlisted-fixture.txt'), 'unlisted sibling asset');
      let rejected = false;
      try {
        await checkAssets(extracted, generated, root, identity(), stage);
      } catch (error) {
        assert.match(error.message, new RegExp(`${stage}.*extra=1 \\[unlisted-fixture\\.txt\\]`));
        rejected = true;
      } finally {
        await rm(join(assets, 'unlisted-fixture.txt'));
      }
      admission.push([stage, rejected]);
    }
    let configRejected = false;
    try {
      assertCodeFreeConfig([{ name: 'AndroidManifest.xml' }, { name: 'assets/unlisted-fixture.txt' }]);
    } catch (error) {
      assert.match(error.message, /configuration APK must not contain assets/);
      configRejected = true;
    }
    admission.push(['configuration', configRejected]);
    assert.deepEqual(admission, [['AAB', true], ['base-APK', true], ['configuration', true]],
      'Every actual artifact helper must reject assets outside its complete generated inventory');
    await writeFile(join(extracted, 'sample.js'), 'changed');
    await assert.rejects(checkAssets(extracted, generated, root, identity(), 'AAB'), /differs/);
    await writeFile(join(extracted, 'sample.js'), 'fixture');
    await rm(join(extracted, 'sample.js'));
    await assert.rejects(checkAssets(extracted, generated, root, identity(), 'AAB'),
      /AAB.*missing=1 \[recap\/sample\.js\].*extra=0/);
    await writeFile(join(extracted, 'sample.js'), 'fixture');
    await writeFile(join(extracted, 'extra.txt'), 'unlisted');
    await assert.rejects(checkAssets(extracted, generated, root, identity(), 'base-APK'),
      /base-APK.*missing=0.*extra=1 \[recap\/extra\.txt\]/);
    await rm(join(extracted, 'extra.txt'));
    await writeFile(join(extracted, '.recap-android-assets'), 'owned fixture');
    await assert.rejects(checkAssets(extracted, generated, root, identity(), 'AAB'),
      /AAB.*extra=1 \[recap\/\.recap-android-assets\]/);
    await rm(join(extracted, '.recap-android-assets'));
    const longName = `0-${'x'.repeat(159)}`;
    for (const name of [longName, '1 unsafe', 'a.txt', 'b.txt', 'c.txt', 'd.txt']) {
      await writeFile(join(extracted, name), 'unlisted');
    }
    await assert.rejects(checkAssets(extracted, generated, root, identity(), 'AAB'), (error) => {
      assert.match(error.message, /extra=6 \[\[unreportable-name\], \[unreportable-name\], recap\/a\.txt, recap\/b\.txt, recap\/c\.txt\]/);
      assert.ok(!error.message.includes(longName) && !error.message.includes('1 unsafe'));
      assert.ok(!error.message.includes('d.txt') && !error.message.includes(extracted));
      return true;
    });
    assert.equal(await readFile(join(generated, '.recap-android-assets'), 'utf8'), 'owned fixture');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('derived ART profiles must exactly match the same selected AAB metadata', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'recap-candidate-profiles-'));
  try {
    const generated = join(scratch, 'generated');
    const assets = join(scratch, 'apk', 'assets');
    const extracted = join(assets, 'recap');
    const bundle = join(scratch, 'selected-bundle');
    const metadata = join(bundle, 'BUNDLE-METADATA', 'com.android.tools.build.profiles');
    await mkdir(generated);
    await mkdir(extracted, { recursive: true });
    await mkdir(metadata, { recursive: true });
    await mkdir(join(assets, 'dexopt'));
    const files = [];
    for (const [path, content] of [
      ['build-info.json', JSON.stringify(identity())],
      ['android-config.json', '{"origin":"http://127.0.0.1:8787","version":"3.1.0"}'],
    ]) {
      files.push({ path, sha256: digest(content) });
      await writeFile(join(generated, path), content);
      await writeFile(join(extracted, path), content);
    }
    const manifest = JSON.stringify({ build: identity(), files });
    await writeFile(join(generated, 'android-assets.json'), manifest);
    await writeFile(join(extracted, 'android-assets.json'), manifest);
    for (const name of ['baseline.prof', 'baseline.profm']) {
      await writeFile(join(metadata, name), `selected AAB ${name}`);
      await cp(join(metadata, name), join(assets, 'dexopt', name));
    }
    const verify = () => checkAssets(extracted, generated, scratch, identity(), 'base-APK', bundle);
    assert.equal((await verify()).files, 3);
    for (const name of ['baseline.prof', 'baseline.profm']) {
      await writeFile(join(assets, 'dexopt', name), 'different profile');
      await assert.rejects(verify(), /baseline profile differs from selected AAB/);
      await rm(join(assets, 'dexopt', name));
      await assert.rejects(verify(), /missing=1/);
      await cp(join(metadata, name), join(assets, 'dexopt', name));
      await rm(join(metadata, name));
      await assert.rejects(verify(), /extra=1/);
      await cp(join(assets, 'dexopt', name), join(metadata, name));
    }
    await assert.rejects(checkAssets(extracted, generated, scratch, identity(), 'base-APK'), /extra=2/);
    await assert.rejects(checkAssets(extracted, generated, scratch, identity(), 'AAB', bundle), /extra=2/);
    await writeFile(join(assets, 'dexopt', 'other.prof'), 'unapproved');
    await assert.rejects(verify(), /extra=1 \[dexopt\/other\.prof\]/);
    const verifier = await readFile(new URL('../scripts/android-candidate.mjs', import.meta.url), 'utf8');
    assert.match(verifier, /'base-APK',\s*join\(work, 'bundle'\)\)/,
      'The production caller must bind the profiles to the selected AAB extraction');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('the D8 nest-access marker class is accepted only in its exact empty, owned shape', () => {
  const owner = `${PROTOTYPE_ID}.CloudAuthorization`;
  const marker = `${owner}-IA`;
  const dexRow = (kind, payload, definitions = 0, references = 0) => `${kind} d ${definitions}\t${references}\t36\t${payload}`;
  const base = [dexRow('P', '<TOTAL>'), dexRow('P', PROTOTYPE_ID), dexRow('C', `${PROTOTYPE_ID}.MainActivity`)];
  const inventory = (...rows) => [...base, ...rows].join('\n');
  // The 4.3.0 failure named this class only by digest; pin that it is the shape accepted here.
  assert.equal(digest(marker), '6c148c872e88edcc50ec426168bb0f7317fba6414c653e1876c78160b69d2673');
  assert.doesNotThrow(() => verifyDexDefinitions(inventory(dexRow('C', owner), dexRow('C', marker))));
  assert.doesNotThrow(() => verifyDexDefinitions(inventory(dexRow('C', marker), dexRow('C', owner))),
    'The owner may follow its marker in the inventory');
  assert.throws(() => verifyDexDefinitions(inventory(dexRow('C', marker))), /access marker has no declared owner/);
  assert.throws(() => verifyDexDefinitions(inventory(dexRow('C', `${PROTOTYPE_ID}.Missing-IA`), dexRow('C', owner))),
    /access marker has no declared owner/);
  assert.throws(() => verifyDexDefinitions(inventory(dexRow('C', owner), dexRow('C', `${owner}$-IA`))),
    /access marker has no declared owner/);
  assert.throws(() => verifyDexDefinitions(inventory(dexRow('C', owner), dexRow('C', marker, 1))), /foreign or malformed/);
  assert.throws(() => verifyDexDefinitions(inventory(dexRow('C', owner), dexRow('C', marker, 0, 1))), /foreign or malformed/);
  assert.throws(() => verifyDexDefinitions(inventory(dexRow('C', owner), dexRow('C', marker), dexRow('C', marker))), /duplicate/);
  assert.throws(() => verifyDexDefinitions(inventory(dexRow('C', owner), dexRow('C', marker),
    dexRow('M', `${marker} void <init>()`))), /malformed DEX member row/);
  assert.throws(() => verifyDexDefinitions(inventory(dexRow('C', owner), dexRow('C', marker),
    dexRow('F', `${marker} int value`))), /malformed DEX member row/);
  for (const name of [`${owner}$-CC`, `${owner}-CC`, `${owner}-EL`, `${owner}-IB`, `${owner}-IA-IA`, `${owner}-ia`,
    `${owner}-IAx`, `${PROTOTYPE_ID}-IA`, `${PROTOTYPE_ID}Extra.CloudAuthorization-IA`,
    'foreign.Library-IA', '-IA']) {
    assert.throws(() => verifyDexDefinitions(inventory(dexRow('C', owner), dexRow('C', name))),
      /foreign or malformed DEX class definition/, name);
  }
});

test('native proof binds the suite and lifecycle executions to exact installed bytes and non-reseeding probes', () => {
  const target = (packageName, uid) => ({ packageName, uid, appHashes: [hash], harnessHash: hash, signerSha256: hash });
  const control = { official: target(OFFICIAL_ID, 10001), prototype: target(PROTOTYPE_ID, 10002) };
  const phases = [...NATIVE_METHODS.map((method) => ['suite', method]),
    ...['restart-seed', 'restart-probe', 'official-seed', 'prototype-seed', 'official-probe', 'prototype-probe']
      .map((phase) => [phase, 'startupAndPersistence'])];
  const report = {
    schemaVersion: 1, interfaceVersion: 1, synthetic: true,
    device: { sdk: 36, abi: 'x86_64', width: 1080, height: 2400, density: 420,
      webViewVersion: '133.0.6943.137', externalNetworkBlocked: true },
    executions: phases.map(([phase, method]) => ({
      ...control[phase.startsWith('prototype') ? 'prototype' : 'official'],
      phase, method, status: 'passed', tests: 1, skipped: 0, stateMatched: true, settingsMatched: true, storageCleared: false,
    })),
  };
  verifyNativeReport(report, control);
  for (const change of [
    (r) => { r.executions.pop(); },
    (r) => { r.executions.find((entry) => entry.phase === 'official-probe').storageCleared = true; },
    (r) => { r.executions.find((entry) => entry.phase === 'official-probe').appHashes = ['f'.repeat(64)]; },
    (r) => { r.executions.find((entry) => entry.phase === 'official-probe').phase = 'official-seed'; },
    (r) => { r.executions[0].skipped = 1; },
    (r) => { r.device.externalNetworkBlocked = false; },
  ]) {
    const changed = structuredClone(report);
    change(changed);
    assert.throws(() => verifyNativeReport(changed, control));
  }
});

test('private signing scratch is removed on child failure and refuses unknown cleanup scope', async () => {
  const original = childProcess.execFileSync;
  const privateText = 'PRIVATE_SECRET_VALUE /private/keystore.p12 PRIVATE_ALIAS';
  let failure;
  let calls = 0;
  childProcess.execFileSync = () => { calls += 1; throw failure; };
  syncBuiltinESMExports();
  try {
    const cases = [
      { status: 7, signal: null, stderr: 'MANIFEST_SDK\n', exit: '7', signalName: 'none', code: 'MANIFEST_SDK' },
      { status: null, signal: 'SIGTERM', stderr: 'VERIFICATION_FAILED\n', exit: 'unknown', signalName: 'SIGTERM', code: 'VERIFICATION_FAILED' },
      { status: 256, signal: 'PRIVATE_SIGNAL', stderr: 'PRIVATE_UNKNOWN_CODE\n', exit: 'unknown', signalName: 'unrecognized', code: 'unclassified' },
      { status: 0, signal: null, stderr: 'MANIFEST_SDK /private/keystore.p12\n', exit: 'unknown', signalName: 'none', code: 'unclassified' },
      { status: 1, signal: null, stderr: '\u001b[31mMANIFEST_SDK\u001b[0m\n', exit: '1', signalName: 'none', code: 'unclassified' },
      { status: 2, signal: null, stderr: `${privateText}\nMANIFEST_SDK\n`, exit: '2', signalName: 'none', code: 'MANIFEST_SDK' },
      { status: 3, signal: null, stderr: `${'x'.repeat(4097)}\nMANIFEST_SDK\n`, exit: '3', signalName: 'none', code: 'unclassified' },
    ];
    for (const value of cases) {
      failure = Object.assign(new Error(privateText), {
        status: value.status, signal: value.signal, stderr: Buffer.from(value.stderr),
        stdout: Buffer.from(privateText), path: '/private/keystore.p12', spawnargs: [privateText],
      });
      assert.throws(() => execute('java', [privateText], { env: { PRIVATE_ENV: privateText } }, 'AAB_MANIFEST'), (error) => {
        assert.equal(error.message, `Android candidate: inspection AAB_MANIFEST failed; exit=${value.exit}; signal=${value.signalName}; code=${value.code}. Raw tool output was not retained.`);
        assert.doesNotMatch(error.message, /PRIVATE_|\/private\//);
        assert.ok([...error.message].every((character) => {
          const code = character.codePointAt(0);
          return code > 31 && (code < 127 || code > 159);
        }));
        return true;
      });
      assert.throws(() => execute('java', ['certificate', privateText]), (error) => {
        assert.equal(error.message, "Android candidate: java failed; check this stage's approved inputs. Raw tool output was not retained.");
        return true;
      });
    }
    failure = { status: 1, signal: null, stderr: Buffer.from('MANIFEST_SDK\n') };
    assert.throws(() => execute('java', ['-jar', privateText], {}, 'AAB_STRUCTURE'), (error) => {
      assert.equal(error.message, 'Android candidate: inspection AAB_STRUCTURE failed; exit=1; signal=none; code=unclassified. Raw tool output was not retained.');
      return true;
    });
    const sdkShape = { kind: 'apk', configSplit: true, splitOrdinal: 2, usesSdkCount: 1, minSdk: '21', targetSdk: 'absent' };
    const sdkBase = 'Android candidate: inspection SPLIT_MANIFEST failed; exit=1; signal=none; code=MANIFEST_SDK';
    const sdkFailure = (projection) => {
      failure = { status: 1, signal: null, stderr: Buffer.from(`SDK_SHAPE ${projection}\nMANIFEST_SDK\n`) };
      return () => execute('java', [privateText], {}, 'SPLIT_MANIFEST');
    };
    assert.throws(sdkFailure(JSON.stringify(sdkShape)), (error) => {
      assert.equal(error.message, `${sdkBase}; sdk=${JSON.stringify(sdkShape)}. Raw tool output was not retained.`);
      return true;
    });
    for (const invalid of [
      { ...sdkShape, kind: 'PRIVATE_KIND' },
      { ...sdkShape, configSplit: 'true' },
      { ...sdkShape, splitOrdinal: 32 },
      { ...sdkShape, splitOrdinal: null },
      { ...sdkShape, usesSdkCount: -1 },
      { ...sdkShape, usesSdkCount: 100001 },
      { ...sdkShape, minSdk: '/private/keystore.p12' },
      { ...sdkShape, targetSdk: '\u001b[31m36' },
      { ...sdkShape, targetSdk: '10000' },
      { ...sdkShape, privateAlias: privateText },
    ]) {
      assert.throws(sdkFailure(JSON.stringify(invalid)), (error) => {
        assert.equal(error.message, `${sdkBase}. Raw tool output was not retained.`);
        return true;
      });
    }
    assert.throws(sdkFailure('not JSON PRIVATE_SECRET_VALUE'), (error) => {
      assert.equal(error.message, `${sdkBase}. Raw tool output was not retained.`);
      return true;
    });
    assert.throws(sdkFailure(JSON.stringify(sdkShape).replace('{"kind":', '{"kind":"apk","kind":')), (error) => {
      assert.equal(error.message, `${sdkBase}. Raw tool output was not retained.`);
      return true;
    });
    const appShape = { kind: 'app', configSplit: false, splitOrdinal: null, usesSdkCount: 0, minSdk: 'absent', targetSdk: 'absent' };
    failure = { status: 1, signal: null, stderr: Buffer.from(`SDK_SHAPE ${JSON.stringify(appShape)}\nMANIFEST_SDK\n`) };
    assert.throws(() => execute('java', [], {}, 'AAB_MANIFEST'), (error) => {
      assert.equal(error.message, `Android candidate: inspection AAB_MANIFEST failed; exit=1; signal=none; code=MANIFEST_SDK; sdk=${JSON.stringify(appShape)}. Raw tool output was not retained.`);
      return true;
    });
    failure = { status: 1, signal: null, stderr: Buffer.from('SPLIT_IDENTITY\n') };
    assert.throws(() => execute('java', [], {}, 'SPLIT_MANIFEST'), (error) => {
      assert.equal(error.message, 'Android candidate: inspection SPLIT_MANIFEST failed; exit=1; signal=none; code=SPLIT_IDENTITY. Raw tool output was not retained.');
      return true;
    });
    for (const code of ['GENERATED_SPLITS_METADATA', 'GENERATED_SPLITS_RESOURCE', 'GENERATED_SPLITS_XML', 'GENERATED_SPLITS_MAPPING']) {
      failure = { status: 1, signal: null, stderr: Buffer.from(`${code}\n`) };
      assert.throws(() => execute('java', [], {}, 'BASE_APK_SPLITS_XML'), (error) => {
        assert.equal(error.message, `Android candidate: inspection BASE_APK_SPLITS_XML failed; exit=1; signal=none; code=${code}. Raw tool output was not retained.`);
        return true;
      });
    }
    const config = (cleartext) => ({ namespace: 'none', attributes: 1, children: 0, textKind: 'empty',
      cleartext, cleartextNamespace: 'none' });
    const domain = (value) => ({ namespace: 'none', attributes: 1, children: 0, textKind: 'text',
      includeSubdomains: 'false', includeNamespace: 'none', value });
    const expectedNetwork = { root: 'network-security-config', namespace: 'none', attributes: 0,
      children: 2, textKind: 'blank', baseCount: 1, domainConfigCount: 1, base: config('false'),
      domainConfig: { ...config('true'), children: 2, textKind: 'blank' }, domainCount: 2,
      domains: [domain('loopback'), domain('localhost')] };
    const projection = { expected: expectedNetwork, actual: { ...expectedNetwork, base: config('true') } };
    const networkError = (value, stage = 'BASE_APK_NETWORK_RULES', code = 'RESOURCE_POLICY_MISMATCH') => {
      failure = { status: 1, signal: null, stderr: Buffer.from(`NETWORK_SHAPE ${JSON.stringify(value)}\n${code}\n`) };
      return () => execute('java', [privateText], {}, stage);
    };
    assert.throws(networkError(projection), (error) => {
      assert.equal(error.message, `Android candidate: inspection BASE_APK_NETWORK_RULES failed; exit=1; signal=none; code=RESOURCE_POLICY_MISMATCH; network=${JSON.stringify(projection)}. Raw tool output was not retained.`);
      return true;
    });
    for (const actual of [
      { ...expectedNetwork, root: 'PRIVATE_ROOT' },
      { ...expectedNetwork, namespace: '/private/path' },
      { ...expectedNetwork, children: 17 },
      { ...expectedNetwork, base: { ...config('false'), cleartext: '\u001b[31mtrue' } },
      { ...expectedNetwork, domains: [domain('PRIVATE_DOMAIN'), domain('localhost')] },
      { ...expectedNetwork, domains: Array(5).fill(domain('loopback')) },
      { ...expectedNetwork, privateAlias: privateText },
    ]) {
      assert.throws(networkError({ expected: expectedNetwork, actual }), (error) => {
        assert.equal(error.message, 'Android candidate: inspection BASE_APK_NETWORK_RULES failed; exit=1; signal=none; code=RESOURCE_POLICY_MISMATCH. Raw tool output was not retained.');
        return true;
      });
    }
    failure = { status: 1, signal: null, stderr: Buffer.from('NETWORK_SHAPE not-json PRIVATE_SECRET_VALUE\nRESOURCE_POLICY_MISMATCH\n') };
    assert.throws(() => execute('java', [], {}, 'BASE_APK_NETWORK_RULES'), (error) => {
      assert.ok(!error.message.includes('PRIVATE_') && !error.message.includes('network='));
      return true;
    });
    const duplicateProjection = JSON.stringify(projection).replace('{"expected":', '{"expected":null,"expected":');
    failure = { status: 1, signal: null, stderr: Buffer.from(`NETWORK_SHAPE ${duplicateProjection}\nRESOURCE_POLICY_MISMATCH\n`) };
    assert.throws(() => execute('java', [], {}, 'BASE_APK_NETWORK_RULES'), (error) => {
      assert.ok(!error.message.includes('network='));
      return true;
    });
    assert.throws(networkError(projection, 'BASE_APK_BACKUP_RULES'), (error) => {
      assert.ok(!error.message.includes('network='));
      return true;
    });
    assert.throws(networkError(projection, 'BASE_APK_NETWORK_RULES', 'VERIFICATION_FAILED'), (error) => {
      assert.ok(!error.message.includes('network='));
      return true;
    });
    const before = calls;
    assert.throws(() => execute('java', [], {}, 'PRIVATE_STAGE'), /unknown inspection stage/);
    assert.throws(() => execute('java', ['certificate', privateText], {}, 'AAB_MANIFEST'), /secret-bearing commands/);
    assert.throws(() => execute('jarsigner', [privateText], {}, 'AAB_ARCHIVE'), /secret-bearing commands/);
    assert.throws(() => execute('apksigner', ['sign', privateText], {}, 'SPLIT_SIGNATURE'), /secret-bearing commands/);
    assert.equal(calls, before);
    childProcess.execFileSync = () => ' verified\n';
    syncBuiltinESMExports();
    assert.equal(execute('java', [], {}, 'AAB_MANIFEST'), 'verified');
    // Rehearsal 47042635977 stopped at "unknown inspection stage" because these were unlisted.
    for (const stage of ['BASE_APK_DEX_RAW', 'RELEASE_HARNESS_DEX']) {
      assert.equal(execute('apkanalyzer', ['dex', 'packages'], {}, stage), 'verified');
    }
  } finally {
    childProcess.execFileSync = original;
    syncBuiltinESMExports();
  }
  const observerRoot = await mkdtemp(join(tmpdir(), 'recap-network-observer-'));
  const oldAndroidHome = process.env.ANDROID_HOME;
  process.env.ANDROID_HOME = join(observerRoot, 'synthetic-sdk');
  const compiled = [
    'E: network-security-config (line=1)',
    '    E: base-config (line=2)',
    '      A: cleartextTrafficPermitted=false',
    '    E: domain-config (line=3)',
    '      A: cleartextTrafficPermitted=true',
    '        E: domain (line=4)',
    '          A: includeSubdomains=false',
    "            T: '127.0.0.1'",
    '        E: domain (line=5)',
    '          A: includeSubdomains=false',
    "            T: 'localhost'",
  ].join('\n') + '\n';
  try {
    const cases = [
      { text: compiled, status: 'observed', hosts: ['loopback', 'localhost'] },
      { text: compiled.replaceAll('T:', 'C:'), status: 'observed', hosts: ['loopback', 'localhost'] },
      { text: compiled.split('\n').filter((line) => !line.includes('T:')).join('\n'), status: 'observed', hosts: ['absent', 'absent'] },
      { text: 'not an XML tree', status: 'unsupported' },
      { text: compiled.replace('127.0.0.1', 'PRIVATE_DOMAIN.invalid')
        .replace('      A: cleartextTrafficPermitted=false', '      A: PRIVATE_ATTRIBUTE="PRIVATE_VALUE"\n      A: cleartextTrafficPermitted=false')
        + '    E: PRIVATE_ELEMENT (line=9)\n', status: 'observed', hosts: ['other', 'localhost'], unknowns: true },
      { text: compiled.replace('localhost', '\u001b[31mPRIVATE_CONTROL'), status: 'unsupported' },
      { text: compiled.repeat(20), status: 'unsupported' },
      { text: 'x'.repeat(32769), status: 'unsupported' },
      { text: compiled, status: 'observer-failed', observerFailure: true },
    ];
    for (const [index, value] of cases.entries()) {
      const work = join(observerRoot, String(index));
      await mkdir(work);
      const apk = join(work, 'same-derived-base.apk');
      let observerCalls = 0;
      childProcess.execFileSync = (file, args) => {
        if (file === 'java') {
          assert.equal(args[1], 'network-resource');
          assert.equal(observerCalls, 1, 'Canonical validation must consume the independent compiled tree');
          assert.equal(args[2], join(work, 'network-compiled-tree.raw.txt'));
          throw Object.assign(new Error(privateText), { status: 1, stderr: Buffer.from('RESOURCE_POLICY_MISMATCH\n') });
        }
        observerCalls += 1;
        assert.equal(basename(file), 'aapt2');
        assert.ok(file.includes(join('build-tools', '35.0.0')));
        assert.deepEqual(args, ['dump', 'xmltree', '--file', 'res/xml/network_security_config.xml', apk]);
        if (value.observerFailure) throw new Error(privateText);
        return Buffer.from(value.text);
      };
      syncBuiltinESMExports();
      await assert.rejects(verifyPolicyResource('BASE_APK_NETWORK_RULES', 'decoded.xml', 'source.xml', apk, work), (error) => {
        if (value.observerFailure) {
          assert.equal(error.message, 'Android candidate: authoritative compiled network read failed; raw tool output was not retained.');
          return true;
        }
        assert.ok(error.message.startsWith('Android candidate: inspection BASE_APK_NETWORK_RULES failed; exit=1; signal=none; code=RESOURCE_POLICY_MISMATCH.'));
        const match = error.message.match(/ Compiled network observer: (\{.*\})$/);
        assert.ok(match, 'The original failure must include a separately classified observer outcome');
        const observation = JSON.parse(match[1]);
        assert.equal(observation.status, value.status);
        if (value.hosts) assert.deepEqual(observation.domains.map((domain) => domain.value), value.hosts);
        if (value.unknowns) {
          assert.equal(observation.otherElements, 1);
          assert.equal(observation.unknownAttributes, 1);
        }
        assert.doesNotMatch(error.message, /PRIVATE_|\/private\//);
        return true;
      });
      assert.equal(observerCalls, 1);
      if (!value.observerFailure) assert.equal(await readFile(join(work, 'network-compiled-tree.raw.txt'), 'utf8'), value.text);
    }
    for (const [stage, code] of [['BASE_APK_BACKUP_RULES', 'RESOURCE_POLICY_MISMATCH'],
      ['BASE_APK_NETWORK_RULES', 'VERIFICATION_FAILED']]) {
      let attempts = 0;
      const work = join(observerRoot, stage);
      await mkdir(work);
      childProcess.execFileSync = (file) => {
        attempts += 1;
        if (file !== 'java') return Buffer.from(compiled);
        throw Object.assign(new Error(privateText), { status: 1, stderr: Buffer.from(`${code}\n`) });
      };
      syncBuiltinESMExports();
      await assert.rejects(verifyPolicyResource(stage, 'decoded.xml', 'source.xml', 'same.apk', work), (error) => {
        assert.ok(error.message.includes(`code=${code}`) && !error.message.includes('Compiled network observer'));
        return true;
      });
      assert.equal(attempts, stage === 'BASE_APK_NETWORK_RULES' ? 2 : 1);
    }
    let successCalls = 0;
    childProcess.execFileSync = (file) => { successCalls += 1; return file === 'java' ? '{"verified":true}' : Buffer.from(compiled); };
    syncBuiltinESMExports();
    assert.equal(await verifyPolicyResource('BASE_APK_NETWORK_RULES', 'decoded.xml', 'source.xml', 'same.apk', observerRoot),
      '{"verified":true}');
    assert.equal(successCalls, 2);
  } finally {
    childProcess.execFileSync = original;
    syncBuiltinESMExports();
    if (oldAndroidHome === undefined) delete process.env.ANDROID_HOME;
    else process.env.ANDROID_HOME = oldAndroidHome;
    await rm(observerRoot, { recursive: true, force: true });
  }
  const scratch = await mkdtemp(join(tmpdir(), 'recap-candidate-cleanup-'));
  try {
    await assert.rejects(withPrivateDirectory(scratch, 'upload-secret', async (directory) => {
      await writeFile(join(directory, 'keystore'), 'synthetic material only');
      throw new Error('deliberate signer failure');
    }), /deliberate signer failure/);
    assert.deepEqual(await readdir(scratch), []);
    await assert.rejects(withPrivateDirectory(scratch, '..', async () => {}), /unknown/);
    assert.throws(() => certificateFingerprint(''), /missing/);
    assert.equal(certificateFingerprint('AA:'.repeat(31) + 'AA'), 'aa'.repeat(32));
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
