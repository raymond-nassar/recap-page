import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';

const workflow = readFileSync(new URL('../.github/workflows/wack.yml', import.meta.url), 'utf8');
const runner = readFileSync(new URL('../scripts/run-wack.ps1', import.meta.url), 'utf8');

test('native startup text prints with its existing painter and retains normal control behavior', () => {
  const source = readFileSync(new URL('../packaging/windows/native/Launcher.cpp', import.meta.url), 'utf8');
  const adapter = source.match(/LRESULT CALLBACK textProcedure\([\s\S]*?\n\}/)?.[0];
  assert.ok(adapter, 'stock startup labels need an explicit print-client adapter');
  assert.match(adapter, /if \(message == WM_PRINTCLIENT\) return DefSubclassProc\(window, WM_PAINT, wparam, 0\);/);
  assert.match(adapter, /if \(message == WM_NCDESTROY\) RemoveWindowSubclass\(window, textProcedure, id\);/);
  assert.match(adapter, /return DefSubclassProc\(window, message, wparam, lparam\);/);
  assert.match(source, /for \(const auto control : \{ app->status, app->footer \}\)\s*recap::require\(SetWindowSubclass\(control, textProcedure, 1, 0\),/);
  const proof = readFileSync(new URL('./native/StartupTests.cpp', import.meta.url), 'utf8');
  assert.match(proof, /PrintWindow\(window, memory, PW_CLIENTONLY\)/);
  assert.match(proof, /check\(evidence->footerInk >= 64 && right - left >= 16 && bottom - top >= 4,/);
});

function topLevelMap(source, key) {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((line) => line === `${key}:`);
  assert.notEqual(start, -1, `${key} top-level map is missing`);
  const entries = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line && !line.startsWith(' ')) break;
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const pair = /^ {2}([A-Za-z0-9_-]+):\s*(\S+)\s*$/.exec(line);
    assert.ok(pair, `${key} contains an unreadable entry: ${line}`);
    entries.push([pair[1], pair[2]]);
  }
  return Object.fromEntries(entries);
}

test('WACK and installed proof run when package behavior changes', () => {
  assert.match(workflow, /^ {2}workflow_dispatch:\s*$/m);
  assert.match(workflow, /^ {2}pull_request:\s*$/m);
  const paths = workflow.match(/ {4}paths:\r?\n((?: {6}- .+\r?\n)+)/)?.[1] ?? '';
  assert.deepEqual(
    [...paths.matchAll(/ {6}- (.+)/g)].map((match) => match[1]),
    [
      '.github/workflows/wack.yml',
      '.github/workflows/microsoft-store-release.yml',
      'tools/browser-proof/**',
      'LICENSE',
      'package.json',
      'packaging/windows/**',
      'server.mjs',
      'host/**',
      'src/**',
      'scripts/inspect-msix.mjs',
      'scripts/build-native-launcher.ps1',
      'scripts/lib/native-launcher.mjs',
      'scripts/lib/startup-contract.mjs',
      'scripts/lib/cloud-client.mjs',
      'scripts/lib/release-identity.mjs',
      'scripts/release-cloud-client.mjs',
      'scripts/msix-proof.mjs',
      'scripts/native-startup-proof.ps1',
      'scripts/pack-msix.mjs',
      'scripts/pack-windows.mjs',
      'scripts/run-wack.ps1',
      'scripts/test-wack-report.ps1',
      'scripts/wack-report.ps1',
      'test/msix-packaging.test.js',
      'test/cloud-config.test.js',
      'test/release-cloud-client.test.js',
      'test/microsoft-store-release.test.js',
      'test/native/**',
      'test/server-contract.test.js',
      'test/startup-contract.test.js',
      'test/wack-workflow.test.js',
    ],
  );
  assert.doesNotMatch(workflow, /pull_request_target|schedule:|^ {2}push:/m);
});

test('WACK uses the supported no-cost x64 host and least privilege', () => {
  assert.match(workflow, /runs-on: windows-2022/);
  assert.match(workflow, /runner: windows-11-arm/);
  assert.match(workflow, /runs-on: \$\{\{ matrix\.runner \}\}/);
  assert.deepEqual(topLevelMap(workflow, 'permissions'), { contents: 'read' });
  assert.match(workflow, /^ {2}WINAPP_CLI_TELEMETRY_OPTOUT: '1'\s*$/m);
  assert.match(workflow, /releases\/download\/v0\.6\.0\/winappcli-x64\.zip/);
  assert.match(workflow, /F6DC42E3B4E4709C8F617003008E2CFDD9A51735E04E7170D60EDDA258DB78A8/);
  assert.ok(workflow.indexOf('Get-FileHash') < workflow.indexOf('Expand-Archive'));
  assert.ok(workflow.indexOf('Expand-Archive') < workflow.indexOf('winapp.exe'));
  assert.doesNotMatch(workflow, /setup-WinAppCli/);
  assert.doesNotMatch(workflow, /id-token:|packages: write|contents: write/);
  const protectedSecrets = [...workflow.matchAll(/secrets\.([A-Z_]+)/g)].map((match) => match[1]);
  assert.deepEqual(protectedSecrets, Array(3).fill('RECAP_ONEDRIVE_CLIENT_ID'));
  assert.match(runner, /PROCESSOR_ARCHITECTURE -ne 'AMD64'/);
  assert.match(runner, /SessionId/);
  assert.match(runner, /10\.0\.20348/);
});

test('only explicit main release preparation exposes the protected package configuration', () => {
  const gate = "github.event_name == 'workflow_dispatch' && inputs.release_preparation == true && github.ref == 'refs/heads/main'";
  const secretExpression = `${gate} && secrets.RECAP_ONEDRIVE_CLIENT_ID || ''`;
  const jobs = [...workflow.matchAll(/^ {2}([a-z][a-z-]*):\r?$/gm)];
  const jobSource = (name) => {
    const index = jobs.findIndex((match) => match[1] === name);
    assert.notEqual(index, -1, `${name} job is missing`);
    return workflow.slice(jobs[index].index, jobs[index + 1]?.index ?? workflow.length);
  };
  assert.equal((workflow.match(/secrets\.RECAP_ONEDRIVE_CLIENT_ID/g) ?? []).length, 3);
  for (const name of ['certify', 'installed']) {
    const source = jobSource(name);
    const expressions = [...source.matchAll(/RECAP_ONEDRIVE_CLIENT_ID: (\$\{\{[^\r\n]*\}\})/g)];
    assert.deepEqual(expressions.map((match) => match[1]), [`\${{ ${secretExpression} }}`], name);
    const environment = source.match(/^ {4}environment: \$\{\{ (.+) \}\}/m)?.[1];
    assert.equal(environment, `${gate} && 'microsoft-store-production' || ''`, name);
    for (const event of ['workflow_dispatch', 'pull_request']) {
      for (const ref of ['refs/heads/main', 'refs/heads/feature']) {
        for (const preparation of [true, false]) {
          const enabled = event === 'workflow_dispatch' && ref === 'refs/heads/main' && preparation;
          const context = {
            github: { event_name: event, ref }, inputs: { release_preparation: preparation },
            secrets: { RECAP_ONEDRIVE_CLIENT_ID: 'synthetic-protected-value' },
          };
          assert.equal(runInNewContext(environment, context), enabled ? 'microsoft-store-production' : '', name);
          assert.equal(runInNewContext(expressions[0][1].slice(4, -3), context),
            enabled ? 'synthetic-protected-value' : '', name);
        }
      }
    }
  }
  const preparation = jobSource('preparation');
  assert.deepEqual(
    [...preparation.matchAll(/RECAP_ONEDRIVE_CLIENT_ID: (\$\{\{[^\r\n]*\}\})/g)].map((match) => match[1]),
    ['${{ secrets.RECAP_ONEDRIVE_CLIENT_ID }}'],
  );
  assert.match(preparation, /^ {4}environment: microsoft-store-production\r?$/m);
  assert.equal((workflow.match(/environment: \$\{\{/g) ?? []).length, 2);
  assert.match(workflow, /\$env:GITHUB_REF -ne 'refs\/heads\/main'/);
});

test('the supported Windows job executes parser fixtures before certification', () => {
  const ordinary = workflow.slice(workflow.indexOf('\n  certify:'));
  const fixtures = ordinary.indexOf('run: ./scripts/test-wack-report.ps1');
  const builds = [...ordinary.matchAll(/node scripts\/release-cloud-client\.mjs windows-msix/g)].map((match) => match.index);
  const inspections = [...ordinary.matchAll(
    /run: npm run msix:inspect -- --structural/g,
  )].map((match) => match.index);
  const certification = ordinary.indexOf('./scripts/run-wack.ps1');
  const installedProof = ordinary.indexOf('npm run msix:prove --');
  assert.ok(fixtures > 0, 'the executable PowerShell fixture suite is not run');
  assert.ok(certification > fixtures, 'certification runs before its parser fixture suite');
  assert.equal(builds.length, 2, 'each proof lane should build one package set');
  assert.equal(inspections.length, 2, 'each proof lane should inspect one package set');
  assert.ok(
    builds[0] < inspections[0] && inspections[0] < certification,
    'WACK consumes packages before structural inspection',
  );
  assert.ok(
    builds[1] < inspections[1] && inspections[1] < installedProof,
    'installed proof consumes packages before structural inspection',
  );
  assert.match(runner, /\. \(Join-Path \$PSScriptRoot 'wack-report\.ps1'\)/);
});

test('WACK builds exact clean package inputs at the canonical version', () => {
  assert.doesNotMatch(workflow, /c5cd22f4351265a9429230572149d72494eb515e/);
  assert.match(workflow, /git diff --exit-code --/);
  for (const input of [
    'LICENSE',
    'packaging/windows',
    'scripts/pack-msix.mjs',
    'scripts/pack-windows.mjs',
    'server.mjs',
    'src',
  ]) {
    assert.match(workflow, new RegExp(input.replaceAll('.', '\\.')));
  }
  // The cloud backup host ships in the package, so a change to it is a dirty input too. Checked inside
  // the command, because the bare word also appears in loopback addresses.
  assert.match(workflow, /git diff --exit-code --[^\n]*\n(?:\s+[\w./-]+ `\r?\n)*?\s+host `\r?\n/);
  assert.doesNotMatch(workflow, /RecapPage_2\.0\.0\.0/);
  assert.match(workflow, /\$storeVersion = "\$appVersion\.0"/);
  assert.match(workflow, /id: package-paths/);
  assert.match(workflow, /steps\.package-paths\.outputs\.x64/);
  assert.match(workflow, /steps\.package-paths\.outputs\.bundle/);
  assert.match(workflow, /steps\.package-paths\.outputs\.certificate/);
});

test('WACK proof lanes upload no package, certificate, installer, or raw report', () => {
  const uploads = [...workflow.matchAll(/ {6}- name: Transfer only[\s\S]*?(?=\n {6}- name:|\n {2}[a-z])/g)]
    .map((match) => match[0]);
  assert.equal(uploads.length, 2);
  for (const upload of uploads) {
    assert.match(upload, /path: \|\r?\n {12}dist\/native-(?:launcher|proof)\/build\.json/);
    assert.doesNotMatch(upload, /msix|\.cer|\.pfx|\.log|\.xml|\.bmp|\.png|\*\*/i);
  }
  assert.doesNotMatch(workflow, /cache\/save|gh release|store upload/i);
  assert.doesNotMatch(workflow, /\.pfx|winsdksetup/);
  assert.equal((workflow.match(/Invoke-WebRequest/g) ?? []).length, 4);
  assert.match(workflow, /if: always\(\)/);
  assert.match(workflow, /Get-AppxPackage -Name PanelStackLabs\.RecapPage/);
  assert.match(workflow, /Cert:\\LocalMachine\\TrustedPeople/);
  assert.match(workflow, /'\.\/dist'/);
  assert.match(workflow, /Remove-Item -LiteralPath \$path -Recurse -Force/);
  assert.match(runner, /Remove-Item -LiteralPath \$reportRoot -Recurse -Force/);
  assert.doesNotMatch(runner, /Get-Content -LiteralPath .*(stdout|stderr)/);
  assert.match(workflow, /tools\/browser-proof/);
  assert.match(workflow, /npm ci --prefix \$root --ignore-scripts/);
  assert.doesNotMatch(workflow, /npm install .*puppeteer-core/);
  assert.match(workflow, /--scenario=certification-functionality/);
  assert.match(workflow, /--scenario=busy-port-refusal/);
  assert.match(workflow, /--scenario=update-state-continuity/);
  assert.match(workflow, /npm run msix:inspect -- --structural/);
  assert.match(workflow, /runner: windows-11-arm/);
  const installedCleanup = workflow.match(
    /- name: Remove installed proof material[\s\S]*?shell: (.+)\r?\n/,
  )?.[1];
  assert.equal(installedCleanup, 'powershell');
  assert.match(runner, /Data\.Contains\('WackRejectedSummary'\)/);
  assert.match(runner, /WACK rejected summary: \$safeSummary/);
  assert.match(runner, /throw \$primaryFailure/);
});

test('N1 mutation resolves verifier dependencies inside the copied header tree', () => {
  const proof = readFileSync(new URL('../scripts/native-startup-proof.ps1', import.meta.url), 'utf8');
  const fixture = readFileSync(new URL('./native/ServerVerifierTests.h', import.meta.url), 'utf8');
  assert.match(fixture, /^#include "ServerOwnership\.h"/m);
  assert.doesNotMatch(fixture, /#include "\.\.\/\.\.\/packaging/);
  assert.match(proof, /@\('Launcher\.cpp', 'StartupProcess\.h', 'StartupProtocol\.h', 'ServerOwnership\.h'\)/);
  assert.match(proof, /\$compile = [^\r\n]*StartupTests\.cpp[^\r\n]*iphlpapi\.lib ws2_32\.lib wbemuuid\.lib/);
});

test('native producer outputs and job deadlines bind every package consumer', () => {
  assert.match(workflow, /run: \.\/scripts\/build-native-launcher\.ps1 -IncludeProofTools/);
  assert.match(workflow, /run: \.\/scripts\/native-startup-proof\.ps1 -Negatives/);
  assert.equal((workflow.match(/^ {4}needs: native$/gm) ?? []).length, 3);
  assert.equal((workflow.match(/MRT_NATIVE_SHA256:/g) ?? []).length, 3);
  assert.match(workflow, /MRT_NATIVE_PROOF_SHA256: \$\{\{ needs\.native\.outputs\.proof_sha256 \}\}/);
  assert.match(workflow, /native-startup-proof\.ps1 -Architecture '\$\{\{ matrix\.architecture \}\}'/);
  const jobs = workflow.slice(workflow.search(/^jobs:\r?$/m))
    .split(/(?=^ {2}[a-z][\w-]*:)/m).slice(1);
  assert.deepEqual(jobs.map((job) => /^ {2}([\w-]+):/.exec(job)?.[1]), ['native', 'certify', 'installed', 'preparation', 'browser-diagnostic', 'pwa-probe']);
  assert.doesNotMatch(jobs.at(-1), /^ {4}environment:|secrets\./m, 'the app window measurement never reaches a protected environment or a secret');
  assert.doesNotMatch(jobs.at(-1), /release-cloud-client|release_preparation == true/, 'the measured package is never a release build');
  assert.match(jobs.at(-1), /if: \$\{\{ always\(\) \}\}[\s\S]*Remove-ItemProperty -Path 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Edge' -Name 'WebAppInstallForceList'/,
    'the forced browser install policy is removed even when the measurement fails');
  assert.match(workflow, /native_only:\r?\n {8}description: .+\r?\n {8}type: boolean\r?\n {8}required: false\r?\n {8}default: false/);
  assert.match(workflow, /diagnostic_only:\r?\n {8}description: .+\r?\n {8}type: boolean\r?\n {8}required: false\r?\n {8}default: false/);
  const predicate = "!(github.event_name == 'workflow_dispatch' && (inputs.native_only == true || inputs.diagnostic_only == true))";
  for (const job of jobs.slice(1, 3)) {
    const expression = job.match(/^ {4}if: \$\{\{ (.+) \}\}\r?$/m)?.[1];
    assert.equal(expression, predicate);
    for (const [event, inputs, expected] of [
      ['workflow_dispatch', { native_only: true }, false],
      ['workflow_dispatch', { native_only: false }, true],
      ['workflow_dispatch', { diagnostic_only: true }, false],
      ['workflow_dispatch', { native_only: false, diagnostic_only: false }, true],
      ['workflow_dispatch', { native_only: true, diagnostic_only: true }, false],
      ['workflow_dispatch', {}, true],
      ['pull_request', { native_only: true }, true],
      ['pull_request', { diagnostic_only: true }, true],
      ['pull_request', { native_only: true, diagnostic_only: true }, true],
      ['pull_request', {}, true],
    ]) {
      assert.equal(runInNewContext(expression, { github: { event_name: event }, inputs }), expected);
    }
    assert.match(jobs[0], /\$env:GITHUB_EVENT_NAME -eq 'workflow_dispatch' -and\r?\n\s*\$env:NATIVE_ONLY -eq 'true' -and \$env:DIAGNOSTIC_ONLY -eq 'true'/);
    assert.ok(jobs[0].indexOf('Reject conflicting manual diagnostic modes') < jobs[0].indexOf('Build both native targets'));
    const nativeStep = (name) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return jobs[0].match(new RegExp(` {6}- name: ${escaped}\\r?\\n[\\s\\S]*?(?=\\r?\\n {6}- name:|$)`))?.[0] ?? '';
    };
    const diagnostic = "github.event_name == 'workflow_dispatch' && inputs.diagnostic_only == true";
    const consoleDiagnostic = `${diagnostic} && !(inputs.diagnostic_target == 'handles' || inputs.diagnostic_target == 'f01-smoke')`;
    const handleDiagnostic = `${diagnostic} && inputs.diagnostic_target == 'handles'`;
    for (const name of [
      'Install the checksum-verified diagnostic package tool',
      'Build one diagnostic package set',
      'Inspect the diagnostic package set',
      'Acquire both native and WACK diagnostic facts',
    ]) {
      assert.equal(nativeStep(name).match(/if: \$\{\{ (.+) \}\}/)?.[1], consoleDiagnostic);
    }
    const handleStep = nativeStep('Acquire the focused handle diagnostic');
    assert.equal(handleStep.match(/if: \$\{\{ (.+) \}\}/)?.[1], handleDiagnostic);
    assert.match(handleStep, /native-startup-proof\.ps1 -Diagnostic -DiagnosticTarget handles/);
    assert.doesNotMatch(handleStep, /msix:pack|msix:inspect|run-wack|-Negatives/);
    assert.match(jobs[0], /\$env:DIAGNOSTIC_TARGET -in @\('handles', 'f01-smoke'\) -and \$env:DIAGNOSTIC_ONLY -ne 'true'/);
    const smokeStep = nativeStep('Run bounded F01 and wrapper smoke');
    assert.equal(smokeStep.match(/if: \$\{\{ (.+) \}\}/)?.[1], `${diagnostic} && inputs.diagnostic_target == 'f01-smoke'`);
    assert.match(smokeStep, /timeout-minutes: 6/);
    assert.match(smokeStep, /-DiagnosticTarget f01-smoke/);
    assert.doesNotMatch(smokeStep, /msix:pack|msix:inspect|run-wack|-Negatives/);
    for (const [event, inputs, expectedConsole, expectedHandle] of [
      ['workflow_dispatch', { diagnostic_only: true }, true, false],
      ['workflow_dispatch', { diagnostic_only: true, diagnostic_target: 'console-wack' }, true, false],
      ['workflow_dispatch', { diagnostic_only: true, diagnostic_target: 'handles' }, false, true],
      ['workflow_dispatch', { diagnostic_only: true, diagnostic_target: 'f01-smoke' }, false, false],
      ['workflow_dispatch', { diagnostic_only: false, diagnostic_target: 'handles' }, false, false],
      ['pull_request', { diagnostic_only: true, diagnostic_target: 'handles' }, false, false],
    ]) {
      const context = { github: { event_name: event }, inputs };
      assert.equal(runInNewContext(consoleDiagnostic, context), expectedConsole);
      assert.equal(runInNewContext(handleDiagnostic, context), expectedHandle);
    }
    assert.equal(nativeStep('Prove startup negatives and reviewed placement').match(/if: \$\{\{ (.+) \}\}/)?.[1], `!(${diagnostic})`);
    const acquisition = nativeStep('Acquire both native and WACK diagnostic facts');
    assert.equal((acquisition.match(/\btry \{/g) ?? []).length, 2);
    assert.equal((acquisition.match(/\bcatch \{/g) ?? []).length, 2);
    assert.ok(acquisition.indexOf('-Diagnostic') < acquisition.indexOf('./scripts/run-wack.ps1'));
    assert.ok(acquisition.indexOf('$failures.Count') > acquisition.indexOf('./scripts/run-wack.ps1'));
    assert.match(acquisition, /throw \[AggregateException\]/);
    assert.doesNotMatch(workflow, /continue-on-error/);
  }
  const browserMode = {
    diagnostic_target: 'ordinary-browser', diagnostic_only: true,
    native_only: false, release_preparation: false,
  };
  const contextMode = { ...browserMode, diagnostic_target: 'ordinary-browser-context-isolation' };
  const completionMode = { ...browserMode, diagnostic_target: 'ordinary-browser-download-completion' };
  const exportMode = { ...browserMode, diagnostic_target: 'ordinary-browser-export-acceptance' };
  const recoveryMode = { ...browserMode, diagnostic_target: 'ordinary-browser-recovery-completion' };
  const ratingsMode = { ...browserMode, diagnostic_target: 'ordinary-browser-ratings-acceptance' };
  const interactionMode = { ...browserMode, diagnostic_target: 'ordinary-browser-interaction-acceptance' };
  assert.match(workflow, /options: \[console-wack, handles, f01-smoke, ordinary-browser, ordinary-browser-context-isolation, ordinary-browser-download-completion, ordinary-browser-export-acceptance, ordinary-browser-recovery-completion, ordinary-browser-ratings-acceptance, ordinary-browser-interaction-acceptance\]/);
  const selected = (event, inputs) => jobs.filter((job) => {
    const expression = job.match(/^ {4}if: \$\{\{ (.+) \}\}\r?$/m)?.[1];
    assert.ok(expression, 'each lane has an explicit route');
    return runInNewContext(expression, { github: { event_name: event }, inputs });
  }).map((job) => /^ {2}([\w-]+):/.exec(job)[1]);
  for (const [event, inputs, expected] of [
    ['workflow_dispatch', browserMode, ['browser-diagnostic']],
    ['workflow_dispatch', contextMode, ['browser-diagnostic']],
    ['workflow_dispatch', completionMode, ['browser-diagnostic']],
    ['workflow_dispatch', exportMode, ['browser-diagnostic']],
    ['workflow_dispatch', recoveryMode, ['browser-diagnostic']],
    ['workflow_dispatch', ratingsMode, ['browser-diagnostic']],
    ['workflow_dispatch', interactionMode, ['browser-diagnostic']],
    ['workflow_dispatch', {}, ['native', 'certify', 'installed', 'pwa-probe']],
    ['workflow_dispatch', { release_preparation: true }, ['native', 'certify', 'installed', 'preparation']],
    ['workflow_dispatch', { diagnostic_only: true, diagnostic_target: 'handles' }, ['native']],
    ['pull_request', browserMode, ['native', 'certify', 'installed']],
    ['pull_request', contextMode, ['native', 'certify', 'installed']],
    ['pull_request', completionMode, ['native', 'certify', 'installed']],
    ['pull_request', exportMode, ['native', 'certify', 'installed']],
    ['pull_request', recoveryMode, ['native', 'certify', 'installed']],
    ['pull_request', ratingsMode, ['native', 'certify', 'installed']],
    ['pull_request', interactionMode, ['native', 'certify', 'installed']],
  ]) assert.deepEqual(selected(event, inputs), expected);
  const modes = [browserMode, contextMode, completionMode, exportMode, recoveryMode, ratingsMode, interactionMode];
  const invalidModes = modes.flatMap((mode) => [
    { ...mode, diagnostic_only: false },
    { ...mode, native_only: true },
    { ...mode, release_preparation: true },
    { ...mode, diagnostic_only: false, release_preparation: true },
  ]);
  for (const inputs of invalidModes) {
    const active = selected('workflow_dispatch', inputs);
    assert.ok(active.includes('browser-diagnostic') && active.includes('native'));
    assert.ok(!active.includes('preparation'), 'invalid browser mode must not prepare a release');
  }
  const guard = (job) => job.match(/ {8}run: \|\r?\n([\s\S]*?)(?=\r?\n {6}-)/)?.[1].replace(/^ {10}/gm, '');
  const browserGuard = guard(browserDiagnostic);
  const nativeGuard = guard(jobs[0]);
  assert.ok(browserGuard && nativeGuard);
  assert.ok(browserDiagnostic.indexOf(browserGuard.trim().split('\n')[0])
    < browserDiagnostic.indexOf('actions/checkout@'));
  if (process.platform === 'win32') {
    const cases = [...modes, ...invalidModes].map((inputs, index) => `
      $env:DIAGNOSTIC_TARGET = '${inputs.diagnostic_target}';
      $env:DIAGNOSTIC_ONLY = '${inputs.diagnostic_only}';
      $env:NATIVE_ONLY = '${inputs.native_only}';
      $env:RELEASE_PREPARATION = '${inputs.release_preparation}';
      $rejected = $false;
      try { & { ${browserGuard} } } catch { $rejected = $true }
      if ($rejected -ne $${index >= modes.length}) { throw 'Browser diagnostic mode guard differs.' }
      ${index < modes.length ? '' : `
        $rejected = $false;
        try { & { ${nativeGuard} } } catch { $rejected = $true }
        if (-not $rejected) { throw 'Invalid browser mode reached native setup.' }
      `}
    `).join('\n');
    // Issue 527: a hosted run timed out here with empty output, so nothing showed which phase
    // stalled. Markers go to stderr, which is captured and discarded on success and reported
    // only when the child fails or reaches the unchanged deadline.
    const mark = (phase) => `[Console]::Error.WriteLine('GUARD-PHASE ${phase} ' + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()); [Console]::Error.Flush();`;
    const startedAt = Date.now();
    let output;
    try {
      output = execFileSync('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        `${mark('started')} $guardInput = [Console]::In.ReadToEnd(); ${mark('input-read')} Invoke-Expression $guardInput`,
      ], { input: `
        $ErrorActionPreference = 'Stop';
        ${mark('dispatch')}
        $env:GITHUB_EVENT_NAME = 'workflow_dispatch';
        ${cases}
        ${mark('guards-done')}
        Write-Output 'PASS browser-mode-guards cases=${modes.length + invalidModes.length}';
      `, encoding: 'utf8', timeout: 15000, stdio: 'pipe' });
    } catch (error) {
      const endedAt = Date.now();
      const stderr = String(error.stderr ?? '');
      const known = ['started', 'input-read', 'dispatch', 'guards-done'];
      const phases = [...stderr.matchAll(/^GUARD-PHASE ([\w-]+) (\d+)\r?$/gm)]
        .filter(([, phase]) => known.includes(phase)).slice(0, known.length)
        .map(([, phase, at]) => `${phase}=+${Number(at) - startedAt}ms`);
      const childError = stderr.split(/\r?\n/).find((line) => line.trim() && !line.startsWith('GUARD-PHASE '))?.slice(0, 512);
      // eslint-disable-next-line preserve-caught-error -- The cause exposes the command and full stderr.
      throw new Error([
        `Browser mode guard child failed after ${endedAt - startedAt}ms`,
        `code=${error.code ?? null} status=${error.status ?? null} signal=${error.signal ?? null}`,
        `phases: ${phases.join(' ') || 'none'}`,
        `child error: ${childError ?? 'none'}`,
      ].join('\n'));
    }
    assert.ok(output.includes(`PASS browser-mode-guards cases=${modes.length + invalidModes.length}`));
  }
  assert.match(browserDiagnostic, /runs-on: windows-2022/);
  assert.match(browserDiagnostic, /ref: \$\{\{ github\.sha \}\}/);
  assert.match(browserDiagnostic, /persist-credentials: false/);
  assert.match(browserDiagnostic, /npm ci --prefix \$root --ignore-scripts/);
  assert.match(browserDiagnostic, /"MRT_PUPPETEER=\$root" >> \$env:GITHUB_ENV/);
  const execute = browserDiagnostic.match(/ {6}- name: Run the ordinary browser suite without qualification\r?\n([\s\S]*?)(?=\r?\n {6}-)/)?.[1] ?? '';
  assert.match(execute, /timeout-minutes: 75/);
  assert.match(execute, /DIAGNOSTIC_TARGET: \$\{\{ inputs\.diagnostic_target \}\}/);
  assert.match(execute, /if \(\$env:DIAGNOSTIC_TARGET -eq 'ordinary-browser-context-isolation'\)/);
  assert.match(execute, /npm run browser -- --diagnostic=context-export-isolation/);
  assert.match(execute, /elseif \(\$env:DIAGNOSTIC_TARGET -eq 'ordinary-browser-download-completion'\)/);
  assert.match(execute, /npm run browser -- --diagnostic=native-export-completion/);
  assert.match(execute, /elseif \(\$env:DIAGNOSTIC_TARGET -eq 'ordinary-browser-recovery-completion'\)/);
  assert.match(execute, /npm run browser -- --diagnostic=recovery-export-completion/);
  assert.match(execute, /elseif \(\$env:DIAGNOSTIC_TARGET -eq 'ordinary-browser-ratings-acceptance'\)/);
  assert.match(execute, /npm run browser -- --only=library-ratings-failures/);
  assert.match(execute, /elseif \(\$env:DIAGNOSTIC_TARGET -eq 'ordinary-browser-export-acceptance'\)/);
  assert.match(execute, /npm run browser -- --only=readable-markdown-export\r?\n {12}if \(\$LASTEXITCODE -ne 0\) \{ throw 'Readable Markdown export acceptance failed\.' }\r?\n {12}npm run browser -- --only=order-only-export/);
  assert.match(execute, /} else \{\r?\n {12}npm run browser\r?\n {10}}/);
  assert.match(execute, /if \(\$LASTEXITCODE -ne 0\) \{ throw/);
  assert.match(browserDiagnostic, /always\(\) && steps\.browser-driver\.outcome != 'skipped'/);
  assert.doesNotMatch(browserDiagnostic, /environment:|secrets\.|upload-artifact|msix:|run-wack|native-startup|npm run pack|release-preparation\.json/);
  const identity = browserDiagnostic.match(/ {10}@'\r?\n([\s\S]*?)\r?\n {10}'@ \| node/)?.[1]
    .replace(/^ {10}/gm, '').replace(/^import .+;\r?\n/gm, '');
  assert.ok(identity);
  for (const [target, mismatch] of [
    ['ordinary-browser', false], ['ordinary-browser-context-isolation', false],
    ['ordinary-browser-download-completion', false],
    ['ordinary-browser-export-acceptance', false],
    ['ordinary-browser-recovery-completion', false],
    ['ordinary-browser-ratings-acceptance', false],
    ['ordinary-browser-interaction-acceptance', false],
    ['ordinary-browser-context-isolation', true], ['ordinary-browser-download-completion', true],
    ['ordinary-browser-export-acceptance', true],
    ['ordinary-browser-recovery-completion', true],
    ['ordinary-browser-ratings-acceptance', true],
    ['ordinary-browser-interaction-acceptance', true],
    ['invalid', false],
  ]) {
    const records = [];
    const errors = [];
    const process = { env: {
      GITHUB_SHA: 'a'.repeat(40), GITHUB_WORKFLOW_SHA: (mismatch ? 'b' : 'a').repeat(40),
      GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1', MRT_PUPPETEER: 'isolated-driver',
      DIAGNOSTIC_TARGET: target,
      PRIVATE_VALUE: 'never-output',
    } };
    runInNewContext(identity, {
      execFileSync: () => 'a'.repeat(40), createHash, join, process,
      readFileSync: (path) => path.endsWith('package-lock.json') ? 'fixture-lock'
        : JSON.stringify(path.includes('node_modules') ? { version: '25.13.0' }
          : { dependencies: { 'puppeteer-core': '25.13.0' } }),
      console: { log: (value) => records.push(JSON.parse(value)), error: (value) => errors.push(value) },
    });
    const rejected = mismatch || target === 'invalid';
    assert.equal(process.exitCode, rejected ? 1 : undefined);
    if (rejected) {
      assert.deepEqual(records, []);
      assert.deepEqual(errors, ['FAIL diagnostic=ordinary-browser code=identity']);
    } else {
      assert.deepEqual(errors, []);
      assert.deepEqual(records, [{
        diagnostic: target, qualified: false, source: 'a'.repeat(40), workflow: 'a'.repeat(40),
        run: '123', attempt: '1', driver: '25.13.0',
        driverLockSha256: createHash('sha256').update('fixture-lock').digest('hex'),
      }]);
    }
  }
  for (const job of jobs) {
    const backstop = Number(job.match(/^ {4}timeout-minutes: (\d+)/m)?.[1]);
    const steps = [...job.matchAll(/^ {8}timeout-minutes: (\d+)/gm)].map((match) => Number(match[1]));
    assert.equal(steps.length, (job.match(/^ {6}- (?:name|uses):/gm) ?? []).length);
    assert.ok(steps.length > 0 && backstop > steps.reduce((sum, value) => sum + value, 0));
  }
});

test('fixed export acceptance executes only its two selectors and stops on either failure', () => {
  const step = browserDiagnostic.match(/ {6}- name: Run the ordinary browser suite without qualification\r?\n([\s\S]*?)(?=\r?\n {6}-)/)?.[1];
  const run = step?.match(/ {8}run: \|\r?\n([\s\S]*)/)?.[1].replace(/^ {10}/gm, '');
  assert.ok(run);
  assert.doesNotMatch(run, /--prove|continue-on-error/);
  if (process.platform !== 'win32') return;
  // PowerShell consumes -- when calling a function, unlike the native npm command above.
  const output = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `
    $ErrorActionPreference = 'Stop';
    $env:DIAGNOSTIC_TARGET = 'ordinary-browser-export-acceptance';
    function npm {
      $script:calls.Add(($args -join ' '));
      $global:LASTEXITCODE = 0;
      if ($script:calls.Count -eq $script:failAt) { $global:LASTEXITCODE = 1; }
    }
    foreach ($script:failAt in @(0, 1, 2)) {
      $script:calls = New-Object 'Collections.Generic.List[string]';
      $rejected = $false;
      try { & { ${run} } } catch { $rejected = $true; }
      if ($rejected -ne ($script:failAt -ne 0)) { throw 'Export route changed failure status.'; }
      $expected = @('run browser --only=readable-markdown-export');
      if ($script:failAt -ne 1) { $expected += 'run browser --only=order-only-export'; }
      if (($script:calls -join '|') -cne ($expected -join '|')) { throw 'Export route repeated, reordered or continued after failure.'; }
    }
    Write-Output 'PASS fixed-export-route cases=3 max-commands=2 fail-fast=1';
  `], { encoding: 'utf8', timeout: 15000 });
  assert.match(output, /PASS fixed-export-route cases=3 max-commands=2 fail-fast=1/);
});

test('fixed interaction acceptance runs both owners and preserves either failure', () => {
  const step = browserDiagnostic.match(/ {6}- name: Run the ordinary browser suite without qualification\r?\n([\s\S]*?)(?=\r?\n {6}-)/)?.[1];
  const run = step?.match(/ {8}run: \|\r?\n([\s\S]*)/)?.[1].replace(/^ {10}/gm, '');
  assert.ok(run);
  assert.doesNotMatch(run, /--prove|continue-on-error/);
  if (process.platform !== 'win32') return;
  const output = execFileSync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-Command', 'Invoke-Expression ([Console]::In.ReadToEnd())',
  ], { input: `
    $ErrorActionPreference = 'Stop';
    $env:DIAGNOSTIC_TARGET = 'ordinary-browser-interaction-acceptance';
    function npm {
      $script:calls.Add(($args -join ' '));
      $global:LASTEXITCODE = 0;
      if ($script:calls.Count -eq $script:failAt) { $global:LASTEXITCODE = 1; }
    }
    foreach ($script:failAt in @(0, 1, 2)) {
      $script:calls = New-Object 'Collections.Generic.List[string]';
      $rejected = $false;
      try { & { ${run} } } catch { $rejected = $true; }
      if ($rejected -ne ($script:failAt -ne 0)) { throw 'Interaction route changed failure status.'; }
      if (($script:calls -join '|') -cne 'run browser --only=defer-lifecycle|run browser --only=completion-lifecycle') {
        throw 'Interaction route repeated, reordered or skipped an owner.';
      }
    }
    Write-Output 'PASS fixed-interaction-route cases=3 commands=2';
  `, encoding: 'utf8', timeout: 15000 });
  assert.match(output, /PASS fixed-interaction-route cases=3 commands=2/);
});

test('native artifact transfer pins exact inputs and refuses digest mismatches', async (t) => {
  const fixtureSource = readFileSync(new URL('./native/Launcher.fixture.mjs.in', import.meta.url), 'utf8');
  const publisher = fixtureSource.match(/^function publishFixtureRecord\([\s\S]*?^\}/m)?.[0] ?? '';
  const observedWrite = fixtureSource.match(/^(?:writeFileSync\(join\(root, 'observed\.txt'\),|publishFixtureRecord\('observed\.txt',) \[[\s\S]*?\]\.join\('\\n'\)\);/m)?.[0];
  assert.ok(observedWrite, 'the actual observed-record publisher is missing');
  const fixtureRoot = 'inert-fixture';
  const finalRecord = join(fixtureRoot, 'observed.txt');
  const records = new Map();
  let partialFinalVisible = false;
  let renames = 0;
  runInNewContext(`${publisher}\n${observedWrite}`, {
    root: fixtureRoot, join,
    process: { pid: 123, argv: ['node', 'Launcher.mjs', '--gui-startup-v1'], env: {}, cwd: () => fixtureRoot },
    existsSync: (path) => records.has(path),
    writeFileSync: (path, value) => {
      records.set(path, { text: '', closed: false });
      partialFinalVisible ||= records.has(finalRecord) && !records.get(finalRecord).closed;
      records.set(path, { text: value, closed: true });
    },
    renameSync: (source, destination) => {
      assert.equal(dirname(source), dirname(destination));
      assert.equal(records.get(source)?.closed, true, 'rename happened before complete close');
      assert.equal(records.has(destination), false, 'publication overwrote a completed record');
      records.set(destination, records.get(source));
      records.delete(source);
      renames += 1;
    },
  });
  assert.equal(partialFinalVisible, false, 'final fixture record is visible before all bytes are published');
  assert.equal(renames, 1, 'observed record was not published by a single same-directory rename');
  assert.equal(records.get(finalRecord)?.text, 'pid=123\narguments=true\nenvironment=true\ncwd=true');
  assert.match(fixtureSource, /publishFixtureRecord\('sentinel\.txt', String\(child\.pid\)\)/);
  t.diagnostic('PASS atomic-fixture-publication original-interleaving-defended=1 unchanged-record=1');
  const installedProof = readFileSync(new URL('../scripts/msix-proof.mjs', import.meta.url), 'utf8');
  const mainSource = installedProof.match(/^async function main\([\s\S]*?^\}/m)?.[0];
  const descriptorSource = installedProof.match(/^function createSemanticCapture\([\s\S]*?^\}/m)?.[0]
    .replace('fileURLToPath(import.meta.url)', 'proofModule');
  assert.ok(mainSource && descriptorSource, 'the actual CLI or descriptor producer is missing');
  const descriptorCases = [
    { args: ['--architecture=x64', '--source=package', '--scenario=certification-functionality'], architecture: 'x64', source: 'package' },
    { args: ['--source=bundle', '--scenario=certification-functionality', '--architecture=arm64'], architecture: 'arm64', source: 'bundle' },
    { args: ['--scenario=certification-functionality'], architecture: 'x64', source: 'package' },
    { args: ['--scenario=certification-functionality', '--source=bundle'], architecture: 'x64', source: 'bundle' },
  ];
  for (const item of descriptorCases) {
    let descriptor;
    await runInNewContext(`${descriptorSource}\n${mainSource}
      function certificationFunctionality(architecture, source) {
        createSemanticCapture('inert-control', architecture, 'functionality', source);
      }
      main();`, {
      SCENARIOS: ['certification-functionality', 'busy-port-refusal', 'update-state-continuity'],
      ARCHITECTURES: ['x64', 'arm64'],
      process: { pid: 123, execPath: 'X:\\fixture\\node.exe', argv: ['node', 'msix-proof.mjs', ...item.args] },
      proofModule: 'X:\\fixture\\scripts\\msix-proof.mjs',
      loadStartupEvidence: async () => {},
      console: { log: () => {} },
      resolveEdge: () => '',
      publishSemanticRecord: (root, name, text) => {
        assert.equal(root, 'inert-control');
        assert.equal(name, 'semantic-caller.txt');
        descriptor = text.split('\n');
      },
    });
    assert.equal(descriptor?.[5], 'functionality');
    assert.equal(descriptor?.[6], item.architecture);
    assert.equal(descriptor?.[7], item.source, 'actual equals-form CLI source was changed in the semantic descriptor');
  }
  t.diagnostic('PASS actual-cli-descriptors cases=4 package-bundle-defaults-order=1');
  const shellWrapper = installedProof.match(/^function powershell\([\s\S]*?^\}/m)?.[0];
  const listenerQuery = installedProof.match(/^function listenerPid\([\s\S]*?^\}/m)?.[0];
  assert.ok(shellWrapper && listenerQuery, 'the actual installed helper/query definitions are missing');
  const operations = [];
  let requestedScript;
  const listener = runInNewContext(`${shellWrapper}\n${listenerQuery}\nlistenerPid();`, {
    ROOT: 'inert-proof-root',
    activeSemanticCapture: {
      begin: (operation, script) => {
        operations.push(`begin:${operation}`);
        requestedScript = script;
        return { operation };
      },
      end: (ticket, failed) => operations.push(`end:${ticket.operation}:${failed}`),
    },
    execFileSync: (executable, args, options) => {
      operations.push('execute');
      assert.equal(executable, 'powershell');
      assert.equal(args[0], '-NoProfile');
      assert.equal(args[1], '-NonInteractive');
      assert.equal(args[2], '-Command');
      assert.deepEqual(Object.keys(options).sort(), ['cwd', 'encoding', 'maxBuffer']);
      if (requestedScript !== undefined) assert.equal(args[3], requestedScript);
      return '42\n';
    },
  });
  assert.equal(listener, 42);
  assert.deepEqual(operations, ['begin:listener-query', 'execute', 'end:listener-query:false'],
    'the existing listener helper ran without native operation fences');
  t.diagnostic('PASS existing-helper-binding fixed-listener=1 unchanged-presentation-options=1');
  const proofJobs = workflow.split(/\r?\n {2}preparation:/)[0];
  assert.equal((proofJobs.match(/actions\/upload-artifact@[0-9a-f]{40}/g) ?? []).length, 4);
  assert.equal((workflow.match(/actions\/download-artifact@[0-9a-f]{40}/g) ?? []).length, 4);
  assert.equal((workflow.match(/digest-mismatch: error/g) ?? []).length, 4);
  const inputs = [...workflow.matchAll(/^ {12}(dist\/native-(?:launcher|proof)\/.+)$/gm)]
    .map((match) => match[1]);
  assert.deepEqual(inputs, [
    'dist/native-launcher/build.json',
    'dist/native-launcher/x64/RecapPageLauncher.exe',
    'dist/native-launcher/x64/RecapPageVerifier.exe',
    'dist/native-launcher/arm64/RecapPageLauncher.exe',
    'dist/native-launcher/arm64/RecapPageVerifier.exe',
    'dist/native-proof/build.json',
    'dist/native-proof/x64/NativeStartupTests.exe',
    'dist/native-proof/arm64/NativeStartupTests.exe',
  ]);
  const previews = [...workflow.matchAll(/^ {12}(dist\/native-preview\/.+)$/gm)].map((match) => match[1]);
  assert.deepEqual(previews, [
    'dist/native-preview/x64/pending-dark.bmp',
    'dist/native-preview/x64/evidence.json',
    'dist/native-preview/${{ matrix.architecture }}/pending-dark.bmp',
    'dist/native-preview/${{ matrix.architecture }}/evidence.json',
  ]);
  assert.match(workflow, /steps\.f01_smoke\.outputs\.preview_ready == 'true'/);
  assert.match(workflow, /steps\.native_fixtures\.outputs\.preview_ready == 'true'/);
  assert.equal((proofJobs.match(/retention-days: 1/g) ?? []).length, 4);
  assert.doesNotMatch(workflow, /merge-multiple: true|include-hidden-files: true|overwrite: true/);
  const proof = readFileSync(new URL('../scripts/native-startup-proof.ps1', import.meta.url), 'utf8');
  assert.doesNotMatch(proof, /ReadToEndAsync|\.WaitForExit\(\)/);
  assert.match(proof, /\$entry\.Task\.IsCompleted/);
  assert.match(proof, /FixtureJob\]::new/);
  assert.ok(proof.indexOf('$job.Assign($process.Handle)') < proof.indexOf("WriteAllText($go, 'contained'"));
  assert.match(proof, /Write-Host \$line/);
  assert.match(proof, /wrapper-held-writer/);
  assert.match(proof, /wrapper-stall/);
  assert.match(proof, /held-writer-drain/);
  assert.match(proof, /RestoreContrast\(\$contrast\)/);
  assert.match(proof, /\$limit = 290000/);
  assert.match(proof, /function Export-NativePreview/);
  assert.match(proof, /\$bytes\.Length -gt 4MB/);
  assert.match(proof, /renderedReviewRequired/);
  assert.match(proof, /preview_ready=true/);
  assert.match(proof, /@\('N1', 'N2', 'N3', 'LC-001'\)/);
  assert.match(proof, /review-original-condition/);
  assert.match(proof, /FAIL code=lc001-failure-outside-work-area/);
  assert.match(proof, /--mode', 'calibration'/);
  assert.match(proof, /-TotalTimeoutMs 60000/);
  assert.ok(proof.indexOf('calibration-preflight.txt') < proof.indexOf('$runtimeInfo = (& node'));
  assert.ok(proof.indexOf('calibration-preflight.txt') < proof.indexOf('$mutations ='));
  const native = readFileSync(new URL('./native/StartupTests.cpp', import.meta.url), 'utf8');
  assert.match(native, /LC-001 failure rectangle escaped the current monitor work area/);
  assert.doesNotMatch(native, /calibration\(observer\)/);
  assert.match(native, /reportCalibrationFailure/);
  assert.match(native, /checkpoint\("FAIL", "calibration"\)/);
  assert.match(native, /writeFailure\(report, failure,/);
  assert.match(native, /child\.primaryThread = recap::Handle\(process\.hThread\)/);
  assert.match(native, /observer\.bindClient\(control\.pid, control\.process\.get\(\), control\.primaryThread\.get\(\), control\.primaryTid, true\)/);
  assert.match(native, /cases=22 passed=22/);
  assert.match(native, /observer\.assertCalibrations\(controls, report\)/);
  const observer = readFileSync(new URL('./native/StartupObserver.h', import.meta.url), 'utf8');
  const filesystemInclude = observer.match(/^#include <filesystem>\r?$/m);
  assert.ok(filesystemInclude && filesystemInclude.index < observer.indexOf('std::filesystem::'),
    'StartupObserver must include filesystem before its direct uses');
  assert.match(observer, /struct ConsoleBinding/);
  assert.match(observer, /correlateWindows\(windows_, clockValid\(\), healthy\(\), consoleBindings\(\)\)/);
  assert.match(observer, /recap::samePath\(value\.image, classicHostImage_\)/);
  assert.match(observer, /row\.consoleBound && row\.completeControl/);
  assert.match(observer, /struct ProcessGraph/);
  assert.match(observer, /CHECK ENTER final-observer-closure/);
  assert.match(observer, /registered-visual-helper/);
  assert.match(native, /process-instance-cases cases=6 passed=6/);
  assert.match(native, /pending footer text ink was not captured/);
  assert.match(native, /footer-capture-cases cases=3 passed=3 limit=/);
  assert.match(native, /observed\("footer-capture-cases", \[\] \{ footerCaptureCases\(\); \}\)/);
  assert.match(native, /capture_attempts=/);
  assert.match(native, /fixture-record-cases cases=21 passed=21 max_bytes=256 no_bad_record_retry=1 held_record_attempts=3/);
  const fixtureRead = native.match(/std::string readFixtureRecord\(const fs::path& path, FixtureSetupContext& context, Pause pause\) \{([\s\S]*?)^\}/m)?.[1];
  assert.ok(fixtureRead);
  assert.match(fixtureRead, /retrySemanticRecordRead\(\[&\]/);
  assert.match(native, /record_attempts=/);
  assert.match(native, /fixture-observed-parse/);
  assert.match(native, /fixture-sentinel-retain/);
  assert.doesNotMatch(native, /stoul\(observed\.substr/);
  assert.match(proof, /\$Result\.NonNativeFailure/);
  assert.match(native, /app-contract-cases actors=32 host=8 passed=40/);
  assert.match(native, /fixture-cleanup-cases fixtures=7 diagnostic=1 passed=8 old_exit_rule_rejected=2/);
  assert.match(native, /observed\("fixture-cleanup-cases", \[\] \{ fixtureCleanupCases\(\); \}\)/);
  assert.match(observer, /startup::applyFixtureExit\(fact, identity,/);
  assert.match(observer, /startup::prioritizeActorContext\(finalActorContexts_, linked, context\)/);
  assert.match(native, /console-api-host-cases rows=12 role_evaluations=10 window_evaluations=3 passed=12/);
  assert.match(native, /observed\("console-api-host-cases", \[\] \{ consoleApiHostCases\(\); \}\)/);
  assert.match(observer, /appChildEvidence\(graph, threads, index, parent, facts\[parent\], image, classicHostImage_\)/);
  assert.match(observer, /appWindowEvidence\(raw, identity, linked, linkedOwner, apiHost, consoleAssociation\)/);
  assert.match(native, /ObservationProfile::nativeFixture, verifyFixedFixture\(options\[L"--fixture"\]\)/);
  assert.match(observer, /unknown_object_metadata=/);
  assert.match(observer, /unassessed_global=/);
  assert.doesNotMatch(observer, /const std::vector<DWORD>& roots, bool installed/);
  assert.match(proof, /footerInkPixels -lt 64/);
  assert.match(observer, /temporary_closed=/);
  assert.doesNotMatch(observer, /ConsoleControl\(|ConsoleSetWindowOwner/);
  assert.match(proof, /function Test-NativeSuiteResult/);
  assert.match(proof, /if \(-not \(Test-NativeSuiteResult \$result\)\)/);
  assert.match(observer, /EVENT_TRACE_FLAG_PROCESS \| EVENT_TRACE_FLAG_THREAD/);
  assert.match(observer, /property\(event, L"TThreadId"\)/);
  assert.match(observer, /sourceSnapshot\(graph, report\)/);
  assert.match(native, /source-lifetime-cases cases=24 passed=24/);
  assert.match(native, /semantic-cases cases=16 passed=16 diagnostic_only=1 acceptance_inputs=0/);
  assert.match(native, /caller-context-cases rows=8 passed=8 acceptance_unchanged=1/);
  assert.match(installedProof, /context\.installed, architecture, source, 'functionality'/);
  assert.match(installedProof, /withNativeObservation\(context\.installed, architecture, source, 'busy'/);
  assert.match(observer, /delegated_association_known=0/);
  const scripts = new Map();
  const declarations = ['psLiteral', 'packageInfo', 'packageProcesses', 'processExists', 'listenerPid', 'browserSnapshotDigest', 'activate']
    .map((name) => {
      const definition = installedProof.match(new RegExp(`^function ${name}\\([\\s\\S]*?^\\}`, 'm'))?.[0];
      assert.ok(definition, `existing ${name} definition is missing`);
      return definition;
    }).join('\n');
  runInNewContext(`${declarations}
    packageInfo();
    packageProcesses({ InstallLocation: 'X:\\\\fixture' }, new Date('2026-01-02T03:04:05.006Z'));
    processExists(42); listenerPid(); browserSnapshotDigest(); activate();`, {
    PACKAGE_NAME: 'PanelStackLabs.RecapPage',
    PACKAGE_FAMILY: 'PanelStackLabs.RecapPage_we33aa8nvkpcc',
    AUMID: 'PanelStackLabs.RecapPage_we33aa8nvkpcc!App',
    powershell: (script, operation) => { scripts.set(operation, script); return '[]'; },
    createHash: () => ({ update: () => ({ digest: () => 'inert-digest' }) }),
  });
  const nativeLiteral = (name) => {
    const value = observer.match(new RegExp(`${name}\\[\\] = LR"SEM\\(([\\s\\S]*?)\\)SEM";`))?.[1];
    assert.notEqual(value, undefined, `${name} fixed native predicate is missing`);
    return value;
  };
  assert.equal(scripts.size, 6);
  assert.equal(scripts.get('listener-query'), nativeLiteral('SemanticListenerScript'));
  assert.equal(scripts.get('package-info-query'), nativeLiteral('SemanticPackageInfoScript'));
  assert.equal(scripts.get('browser-snapshot-query'), nativeLiteral('SemanticBrowserScript'));
  assert.equal(scripts.get('package-process-query'),
    `$since = [datetime]'2026-01-02T03:04:05.006Z${nativeLiteral('SemanticPackageSuffix')}`);
  assert.equal(scripts.get('aumid-activate'),
    "Start-Process explorer.exe -ArgumentList 'shell:AppsFolder\\PanelStackLabs.RecapPage_we33aa8nvkpcc!App'");
  assert.equal(scripts.get('process-exists-query'),
    'if (Get-Process -Id 42 -ErrorAction SilentlyContinue) { "true" } else { "false" }');
  t.diagnostic('PASS fixed-operation-scripts actual-callers=6 native-predicates=6');
  if (process.platform === 'win32') {
    const output = execFileSync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-File',
      fileURLToPath(new URL('./native/proof-report.ps1', import.meta.url)),
    ], { encoding: 'utf8', timeout: 15000, maxBuffer: 128 * 1024 });
    assert.match(output, /PASS report-limits line-count=4096 size=1048576 poisoned-reparse=0/);
    assert.match(output, /PASS cleanup-accounting report-fatal-clean=1 secondary-faults=2 stages-attempted=7/);
    assert.match(output, /PASS native-primary-preserved residue-secondary=1 cleanup-does-not-upgrade=1/);
    assert.match(output, /PASS suite-result-shapes accepted=2 invalid-labels=9 invalid-outcomes=8/);
    assert.match(output, /PASS semantic-diagnostics frozen-definitions=6 separate-registration=1/);
    assert.match(output, /PASS host-completion-consumer configurations=12 expected-native-primary-preserved=1/);
    assert.match(output, /PASS builder-node-resolution configurations=8 assertions=16 proof-and-production=1 native-starts=0/);
    assert.match(output, /PASS completed-native-report configurations=7 assertions=8 specific-before-fallback=1/);
    assert.match(output, /PASS composer-completion-guard configurations=6 assertions=8 stdout-and-exit-required=1/);
    assert.match(output, /PASS installed-journey-workflow configurations=6 assertions=8 live-output=1 final-record-and-exit=1/);
    assert.match(output, /PASS native-control-status configurations=8 actual-completion-chain=1/);
    assert.match(output, /PASS proof-report-fixtures assertions=178/);
    t.diagnostic(output.trim());
  } else {
    t.diagnostic('Windows-only inert PowerShell reporting fixtures were not executed on this host.');
  }
  assert.doesNotMatch(previews.join('\n'), /\*{2}|\.xml|\.pfx|\.cer|trace|error|desktop/);
});

test('app startup prerequisites preserve native-only and all five installed journey routes', () => {
  const jobs = [...workflow.slice(workflow.indexOf('\njobs:')).matchAll(/^ {2}[a-z][\w-]*:\r?$/gm)];
  const expression = workflow.slice(workflow.indexOf('\n  certify:')).match(/^ {4}if: \$\{\{ (.+inputs\.native_only.+) \}\}\r?$/m)?.[1];
  assert.ok(expression);
  for (const [event, inputs, enabled] of [
    ['workflow_dispatch', { native_only: true, diagnostic_only: false }, false],
    ['workflow_dispatch', { native_only: false, diagnostic_only: false }, true],
    ['workflow_dispatch', {}, true],
    ['pull_request', { native_only: true }, true],
    ['pull_request', {}, true],
    ['workflow_dispatch', { diagnostic_only: true }, false],
  ]) assert.equal(runInNewContext(expression, { github: { event_name: event }, inputs }), enabled);
  assert.equal(jobs.length, 6);
  assert.match(workflow, /--scenario=certification-functionality/);
  assert.match(workflow, /--scenario=busy-port-refusal/);
  assert.match(workflow, /--scenario=update-state-continuity/);
  assert.match(workflow, /scripts\/lib\/startup-contract\.mjs/);
  const build = readFileSync(new URL('../scripts/build-native-launcher.ps1', import.meta.url), 'utf8');
  assert.ok(build.indexOf('production-creation tests failed') < build.indexOf('foreach ($architecture'));
  assert.match(build, /WaitForExit\(120000\)/);
});

const browserDiagnostic = workflow.slice(workflow.indexOf('\n  browser-diagnostic:'), workflow.indexOf('\n  pwa-probe:'));
const preparation = workflow.slice(workflow.indexOf('\n  preparation:'), workflow.indexOf('\n  browser-diagnostic:'));

test('full browser suite deadlines leave room for a slow runner and stay inside their jobs', () => {
  // A step deadline ends as failure while a job deadline ends as cancelled, which reads like a
  // supersede, so each job must outlast the sum of its own step deadlines.
  for (const [job, step] of [
    [preparation, 'Run the full ordinary browser suite once'],
    [browserDiagnostic, 'Run the ordinary browser suite without qualification'],
  ]) {
    const suite = job.match(new RegExp(` {6}- name: ${step}\\r?\\n(?: {8}#.*\\r?\\n)*\\s+timeout-minutes: (\\d+)`))?.[1];
    assert.ok(Number(suite) >= 75, `${step} deadline ${suite}`);
    const jobLimit = Number(job.match(/\n {4}timeout-minutes: (\d+)/)?.[1]);
    const steps = [...job.matchAll(/\n {8}timeout-minutes: (\d+)/g)].reduce((sum, m) => sum + Number(m[1]), 0);
    assert.ok(jobLimit > steps, `job ${jobLimit} must exceed steps ${steps}`);
  }
});
test('browser diagnostic includes release history for the ordinary Pages scenario', () => {
  const checkout = browserDiagnostic.slice(
    browserDiagnostic.indexOf('      - name: Check out the exact diagnostic source'),
    browserDiagnostic.indexOf('      - name: Set up the diagnostic driver'),
  );
  assert.match(checkout, /ref: \$\{\{ github\.sha \}\}/);
  assert.match(checkout, /fetch-depth: 0/);
  assert.match(checkout, /persist-credentials: false/);
});

test('every workflow step that drives the Appx cmdlets runs in Windows PowerShell', () => {
  // pwsh 7 on the hosted runner refuses Add-AppxPackage with 0x80131539, which ended the first #1412
  // probe before it measured anything.
  const steps = workflow.split(/\n(?= {6}- name: )/).filter((step) => /\b(Add|Remove|Get)-AppxPackage\b/.test(step));
  assert.ok(steps.length >= 5, `expected the package install and cleanup steps, found ${steps.length}`);
  for (const step of steps) {
    assert.match(step, /\n {8}shell: powershell\r?\n/, `${/- name: (.*?)\r?$/m.exec(step)[1]} must use Windows PowerShell`);
  }
});

test('portable preparation excludes nonmanual and incomplete proof executions', () => {
  assert.match(workflow, /release_preparation:\r?\n {8}description: .+\r?\n {8}type: boolean\r?\n {8}required: false\r?\n {8}default: false/);
  const expression = preparation.match(/^ {4}if: \$\{\{ (.+) \}\}\r?$/m)?.[1];
  assert.ok(expression);
  let cases = 0;
  for (const event of ['workflow_dispatch', 'pull_request', 'push', 'release']) {
    for (const release_preparation of [true, false, undefined]) {
      for (const native_only of [true, false]) {
        for (const diagnostic_only of [true, false]) {
          const expected = event === 'workflow_dispatch' && release_preparation === true
            && !native_only && !diagnostic_only;
          assert.equal(runInNewContext(expression, {
            github: { event_name: event }, inputs: { release_preparation, native_only, diagnostic_only },
          }), expected, `${event}/${release_preparation}/${native_only}/${diagnostic_only}`);
          cases += 1;
        }
      }
    }
  }
  assert.equal(cases, 48);
  assert.match(workflow, /\$env:RELEASE_PREPARATION -eq 'true' -and\r?\n\s*\(\$env:NATIVE_ONLY -eq 'true' -or \$env:DIAGNOSTIC_ONLY -eq 'true'\)/);
  assert.match(preparation, /runs-on: windows-2022/);
  assert.match(preparation, /fetch-depth: 0/);
  assert.match(preparation, /persist-credentials: false/);
  assert.doesNotMatch(preparation, /needs:|msix:|winapp|build-native|native-startup|continue-on-error/);
  assert.match(preparation, /environment: microsoft-store-production/);
});

test('portable preparation runs the bounded release commands and cleans independently', () => {
  const commands = [...preparation.matchAll(/^ {8}run: (npm .+)\r?$/gm)].map((match) => match[1]);
  assert.deepEqual(commands, [
    'npm ci --ignore-scripts', 'npm run lint', 'npm test', 'npm run counts',
    'npm run sizes', 'npm run anchors', 'npm run spacing', 'npm run palette',
    'npm run publication', 'npm run contract', 'npm run browser', 'npm run upgrade',
    'npm run store:check',
  ]);
  assert.match(preparation, /node scripts\/release-cloud-client\.mjs windows-portable/);
  assert.match(preparation, /if: always\(\)[\s\S]*run: node scripts\/release-cloud-client\.mjs cleanup/);
  assert.match(preparation, /tools\/browser-proof/);
  assert.match(preparation, /npm ci --prefix \$root --ignore-scripts\r?\n\s*if \(\$LASTEXITCODE -ne 0\)/);
  const exports = [...preparation.matchAll(/"MRT_PUPPETEER=\$(\w+)" >> \$env:GITHUB_ENV/g)];
  assert.equal(exports.length, 1, 'preparation has one shared driver export');
  const rootName = preparation.match(/\$root = Join-Path \$env:RUNNER_TEMP '([^']+)'/)?.[1];
  const entrySuffix = preparation.match(/\$entry = Join-Path \$root '([^']+)'/)?.[1];
  assert.ok(rootName && entrySuffix);
  assert.match(preparation, /Test-Path -LiteralPath \$entry -PathType Leaf/);
  const root = join('inert-runner-temp', rootName);
  const entry = join(root, ...entrySuffix.split('\\'));
  const bindings = { root, entry };
  assert.ok(Object.hasOwn(bindings, exports[0][1]), 'driver export names a known binding');
  const browserSource = readFileSync(new URL('../scripts/browser-check.mjs', import.meta.url), 'utf8');
  const upgradeSource = readFileSync(new URL('../scripts/upgrade-check.mjs', import.meta.url), 'utf8');
  const candidates = browserSource.match(/^function driverCandidates\(\) \{[\s\S]*?^\}/m)?.[0];
  const resolver = browserSource.match(/^function resolveDriver\(\) \{[\s\S]*?^\}/m)?.[0];
  const suffixes = browserSource.match(/^const DRIVER_SUFFIXES = \[[\s\S]*?^\];/m)?.[0];
  const finder = upgradeSource.match(/^function findDriver\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(candidates && resolver && suffixes && finder);
  const globals = {
    join,
    homedir: () => 'inert-home',
    existsSync: (path) => path === entry,
    process: { env: { MRT_PUPPETEER: bindings[exports[0][1]] } },
  };
  assert.equal(runInNewContext(`${suffixes}\n${candidates}\n${resolver}\nresolveDriver();`, globals),
    entry, 'the browser resolves the verified preparation entry');
  assert.equal(runInNewContext(`${finder}\nfindDriver();`, globals),
    entry, 'the upgrade resolves the verified preparation entry');
  assert.match(preparation, /node \$verifier\r?\n\s*if \(\$LASTEXITCODE -ne 0\)/);
  const steps = [...preparation.matchAll(/^ {8}timeout-minutes: (\d+)/gm)].map((match) => Number(match[1]));
  assert.equal(steps.length, (preparation.match(/^ {6}- name:/gm) ?? []).length);
  assert.ok(Number(preparation.match(/^ {4}timeout-minutes: (\d+)/m)?.[1]) > steps.reduce((a, b) => a + b, 0));
  const cleanup = preparation.slice(preparation.indexOf('      - name: Remove portable preparation material'));
  assert.match(cleanup, /if: always\(\)/);
  assert.match(cleanup, /foreach \(\$path[\s\S]*try \{[\s\S]*catch \{[\s\S]*\$failures \+= \$_\.Exception/);
  assert.match(cleanup, /throw \[AggregateException\]/);
  for (const path of ['recap-release-puppeteer', 'recap-release-preparation', 'dist']) {
    assert.ok(cleanup.includes(`'${path}'`));
  }
  assert.doesNotMatch(cleanup, /SilentlyContinue/);
});

function runPreparationCleanup(t, failuresBeforeSuccess) {
  const step = workflow.slice(workflow.indexOf('      - name: Remove portable preparation material'));
  const run = step.match(/^ {8}run: \|\r?\n((?: {10}.*\r?\n|\r?\n)+)/m)?.[1];
  assert.ok(run, 'extract the actual cleanup script');
  const source = run.split(/\r?\n/).map((line) => line.replace(/^ {10}/, '')).join('\n');
  const scratch = mkdtempSync(join(tmpdir(), 'recap-preparation-cleanup-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const temp = join(scratch, 'temp');
  const workspace = join(scratch, 'workspace');
  for (const path of [join(temp, 'recap-release-puppeteer'), join(temp, 'recap-release-preparation'),
    join(workspace, 'dist')]) {
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, 'remaining.txt'), 'fixture');
  }
  const script = join(scratch, 'cleanup.ps1');
  writeFileSync(script, `
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$script:calls = 0
$script:delays = 0
function Start-Sleep {
  param($Seconds)
  if ($Seconds -ne 2) { throw 'Unexpected retry delay' }
  $script:delays++
}
function Remove-Item {
  param($LiteralPath, [switch]$Recurse, [switch]$Force, $ErrorAction)
  $script:calls++
  if ($LiteralPath -like '*recap-release-puppeteer' -and $script:calls -le ${failuresBeforeSuccess}) {
    throw [IO.IOException]::new('The directory is not empty')
  }
  Microsoft.PowerShell.Management\\Remove-Item -LiteralPath $LiteralPath -Recurse -Force -ErrorAction Stop
}
try {
${source}
  Write-Output 'cleanup-passed'
} catch {
  Write-Output "cleanup-failed: $($_.Exception.Message)"
}
Write-Output "calls=$script:calls delays=$script:delays"
`, 'utf8');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', script], {
    encoding: 'utf8', windowsHide: true, timeout: 30000,
    env: { ...process.env, RUNNER_TEMP: temp, GITHUB_WORKSPACE: workspace },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return { output: result.stdout, remains: (path) => existsSync(join(scratch, path)) };
}

test('portable preparation cleanup retries a transient lock and removes all material', { skip: process.platform !== 'win32' }, (t) => {
  const { output, remains } = runPreparationCleanup(t, 2);
  assert.match(output, /cleanup-passed/);
  assert.match(output, /calls=5 delays=2/);
  assert.match(output, /Removal attempt 2 of 5 failed for .*recap-release-puppeteer: The directory is not empty/);
  for (const path of ['temp/recap-release-puppeteer', 'temp/recap-release-preparation', 'workspace/dist']) {
    assert.equal(remains(path), false, `${path} survived`);
  }
});

test('portable preparation cleanup still fails after five attempts and cleans the other paths', { skip: process.platform !== 'win32' }, (t) => {
  const { output, remains } = runPreparationCleanup(t, 99);
  assert.match(output, /cleanup-failed: Portable preparation cleanup failed\./);
  assert.match(output, /calls=7 delays=4/);
  assert.equal(remains('temp/recap-release-puppeteer'), true);
  assert.equal(remains('temp/recap-release-preparation'), false);
  assert.equal(remains('workspace/dist'), false);
});

test('portable preparation selects the preinstalled JDK 17 before the bare suite', () => {
  const preparation = workflow.slice(workflow.indexOf('\n  preparation:'));
  const start = preparation.indexOf('      - name: Select the preinstalled JDK 17');
  const end = preparation.indexOf('\n      - name:', start + 1);
  const suite = preparation.indexOf('      - name: Run the bare test suite');
  assert.ok(start !== -1 && end > start && suite > end, 'select JDK 17 before npm test');
  const selection = preparation.slice(start, end);
  assert.match(selection, /if \(-not \$env:JAVA_HOME_17_X64\) \{ throw/);
  assert.match(selection, /\$javac = Join-Path \$javaBin 'javac\.exe'/);
  assert.match(selection, /Test-Path -LiteralPath \$javac -PathType Leaf/);
  assert.match(selection, /& \$javac -version/);
  assert.match(selection, /\$LASTEXITCODE -ne 0 -or \$version -notmatch/);
  assert.match(selection, /\$javaBin >> \$env:GITHUB_PATH/);
  assert.match(selection, /"JAVA_HOME=\$env:JAVA_HOME_17_X64" >> \$env:GITHUB_ENV/);
  assert.match(preparation.slice(suite), /run: npm test/);
});

test('portable README expectation requires the enabled cloud wording', async () => {
  const verifierStep = preparation.slice(preparation.indexOf('      - name: Verify portable bytes'));
  const script = verifierStep.match(/@'\r?\n([\s\S]*?)\r?\n\s*'@ \| Set-Content -LiteralPath \$verifier/)?.[1];
  assert.ok(script, 'extract the actual inline verifier');
  const source = script.split(/\r?\n/).map((line) => line.replace(/^ {10}/, '')).join('\n');
  const expression = source.match(/expected\.set\('Read this first\.txt', (.+)\);/)?.[1];
  assert.ok(expression, 'extract the verifier README expectation');
  const library = source.replace(/\r?\nawait main\(\);\s*$/, '\n');
  const { verifyPortableEntries } = await import(
    `data:text/javascript;base64,${Buffer.from(library).toString('base64')}`);
  const { readMeFor } = await import('../scripts/pack-windows.mjs');
  const expected = new Map([
    ['Read this first.txt', runInNewContext(expression, { Buffer, readMeFor })],
    ['runtime/node.exe', Buffer.from('fixture runtime')],
  ]);
  const enabled = new Map(expected);
  enabled.set('Read this first.txt', Buffer.from(readMeFor({ cloudBackup: true })));
  verifyPortableEntries(expected, enabled);
  const dormant = new Map(enabled);
  dormant.set('Read this first.txt', Buffer.from(readMeFor({ cloudBackup: false })));
  assert.throws(() => verifyPortableEntries(expected, dormant), /portable bytes differ: Read this first\.txt/);
  assert.match(source, /const \{[^}]*\breadMeFor\b[^}]*\} =\s*\n\s*await import/);
  assert.match(source, /expected\.set\('cloud-client\.json', Buffer\.alloc\(0\)\);/);
  assert.ok(source.indexOf('const names =') < source.indexOf("expected.set('Read this first.txt'"));
  assert.ok(source.indexOf("expected.set('Read this first.txt'") < source.indexOf('verifyPortableEntries(expected, await entries'));
});

async function portableCloudFixture() {
  const verifierStep = preparation.slice(preparation.indexOf('      - name: Verify portable bytes'));
  const inline = verifierStep.match(/ {10}@'\r?\n([\s\S]*?)\r?\n {10}'@ \| Set-Content/)?.[1];
  assert.ok(inline);
  const source = inline.replace(/^ {10}/gm, '');
  const library = source.replace(/\nawait main\(\);$/, '');
  const verifier = await import(`data:text/javascript;base64,${Buffer.from(library).toString('base64')}`);
  const { releaseCloudInput } = await import('../scripts/release-cloud-client.mjs');
  const input = releaseCloudInput('test-client');
  return {
    verifier, source, input, payload: 'recap-page',
    names: ['recap-page/cloud-client.json', 'recap-page/Read this first.txt'],
  };
}

test('portable verification rejects a missing protected digest', async () => {
  const { verifier, input, names, payload } = await portableCloudFixture();
  for (const digest of [undefined, '', 'not-a-digest', 'A'.repeat(64)]) {
    assert.throws(() => verifier.verifyPortableCloud(digest, names, payload, input.bytes), /protected.*digest/i);
  }
});

test('portable verification rejects an omitted configuration', async () => {
  const { verifier, input, payload } = await portableCloudFixture();
  assert.throws(() => verifier.verifyPortableCloud(input.digest, [], payload, input.bytes), /cloud.*missing/i);
});

test('portable verification rejects a different valid configuration', async () => {
  const { verifier, input, names, payload } = await portableCloudFixture();
  const { releaseCloudInput } = await import('../scripts/release-cloud-client.mjs');
  const other = releaseCloudInput('different-test-client');
  assert.throws(() => verifier.verifyPortableCloud(input.digest, names, payload, other.bytes), /configuration differs/i);
  assert.doesNotThrow(() => verifier.verifyPortableCloud(input.digest, names, payload, input.bytes));
});

test('portable preparation derives and carries the protected digest independently of the ZIP', () => {
  const build = preparation.match(/ {6}- name: Build only the portable ZIP[\s\S]*?(?=\n {6}- name:)/)?.[0];
  assert.ok(build);
  assert.match(build, /releaseCloudInput\(process\.env\.RECAP_ONEDRIVE_CLIENT_ID\)/);
  assert.match(build, /'protected-configuration\.sha256'/);
  assert.ok(build.indexOf('releaseCloudInput(process.env.RECAP_ONEDRIVE_CLIENT_ID)')
    < build.indexOf('node scripts/release-cloud-client.mjs windows-portable'));
  const verifier = preparation.slice(preparation.indexOf('      - name: Verify portable bytes'));
  assert.match(verifier, /readFile\(join\(scratch, 'protected-configuration\.sha256'\), 'utf8'\)/);
  assert.match(verifier, /requireProtectedDigest\(expectedCloudDigest\)/);
  assert.match(verifier, /\{ cloudClient: expectedCloudDigest \}/);
  assert.match(verifier, /verifyPortableCloud\(expectedCloudDigest, names, PAYLOAD_NAME, client\)/);
  assert.match(verifier, /configurationSha256: expectedCloudDigest/);
  assert.doesNotMatch(verifier, /secrets\.RECAP_ONEDRIVE_CLIENT_ID|RECAP_ONEDRIVE_CLIENT_ID/);
});

test('portable preparation verifies its own payload and allowlisted provenance', async () => {
  const upload = preparation.match(/ {6}- name: Retain only the portable candidate and provenance[\s\S]*?(?=\n {6}- name:)/)?.[0];
  assert.ok(upload);
  assert.deepEqual([...upload.matchAll(/^ {12}(dist\/.+)\r?$/gm)].map((match) => match[1]), [
    'dist/marvel-reading-tracker-windows.zip', 'dist/release-preparation.json',
  ]);
  assert.match(upload, /retention-days: 1/);
  assert.match(upload, /if-no-files-found: error/);
  assert.doesNotMatch(upload, /if: always|\.msix|\.cer|\.pfx|\*/);
  const verifierStep = preparation.slice(preparation.indexOf('      - name: Verify portable bytes'));
  const inline = verifierStep.match(/ {10}@'\r?\n([\s\S]*?)\r?\n {10}'@ \| Set-Content/)?.[1];
  assert.ok(inline, 'the executable inline verifier is missing');
  const source = inline.replace(/^ {10}/gm, '');
  assert.match(source, /\nawait main\(\);$/);
  const library = source.replace(/\nawait main\(\);$/, '');
  const { verifyPortableEntries, verifyPortableNames, candidateRecord } = await import(
    `data:text/javascript;base64,${Buffer.from(library).toString('base64')}`
  );
  const expected = new Map([
    ['Start on Windows.cmd', Buffer.from('command launcher')],
    ['server.mjs', Buffer.from('server')],
    ['src/js/lib/version.js', Buffer.from('2.1.0')],
    ['LICENSE', Buffer.from('app licence')],
    ['Read this first.txt', Buffer.from('command window instructions')],
    ['runtime/LICENSE-node.txt', Buffer.from('complete official runtime licence')],
    ['runtime/node.exe', Buffer.from('official x64 runtime')],
  ]);
  const names = [...expected.keys()].map((name) => `recap-page/${name}`);
  verifyPortableNames(expected, names, 'recap-page');
  verifyPortableNames(expected, [...names, 'recap-page/', 'recap-page/runtime/'], 'recap-page');
  for (const invalid of [
    [...names, names[0]], [...names, '../outside'], [...names, 'recap-page/unexpected/'],
    names.slice(1), names.map((name) => name.replace('/', '\\')),
  ]) assert.throws(() => verifyPortableNames(expected, invalid, 'recap-page'));
  verifyPortableEntries(expected, new Map(expected));
  const unexpectedEntry = new Map(expected);
  unexpectedEntry.set('unexpected.txt', Buffer.from('unapproved'));
  assert.throws(() => verifyPortableEntries(expected, unexpectedEntry), /allowlist/);
  for (const name of expected.keys()) {
    const missing = new Map(expected);
    missing.delete(name);
    assert.throws(() => verifyPortableEntries(expected, missing), /allowlist/);
    const changed = new Map(expected);
    changed.set(name, Buffer.from('changed'));
    assert.throws(() => verifyPortableEntries(expected, changed), /portable bytes/);
  }
  for (const extra of ['RecapPageLauncher.exe', 'runtime/helper.EXE']) {
    const actual = new Map(expected);
    actual.set(extra, Buffer.from('unapproved'));
    assert.throws(() => verifyPortableEntries(expected, actual), /allowlist/);
  }
  const input = {
    repository: 'raymond-nassar/recap-page', commit: 'a'.repeat(40), expectedCommit: 'a'.repeat(40),
    tree: 'b'.repeat(40), version: '2.1.0', lockVersion: '2.1.0', browserVersion: '2.1.0',
    runId: '123', runAttempt: '1', nodeVersion: 'v24.19.0', nodeArchitecture: 'win-x64',
    nodeHash: 'c'.repeat(64), bytes: 1234, sha256: 'd'.repeat(64), configurationSha256: 'e'.repeat(64),
  };
  const record = candidateRecord({ ...input, privateValue: 'must not escape' });
  assert.deepEqual(Object.keys(record), [
    'schemaVersion', 'repository', 'commit', 'tree', 'applicationVersion',
    'workflow', 'archive', 'bundledNode', 'portableLauncher', 'configurationSha256',
  ]);
  assert.deepEqual(record.archive, { file: 'marvel-reading-tracker-windows.zip', bytes: 1234, sha256: input.sha256 });
  assert.deepEqual(record.bundledNode, { version: 'v24.19.0', architecture: 'win-x64', sha256: input.nodeHash });
  assert.equal(record.portableLauncher, 'Start on Windows.cmd');
  assert.equal(record.configurationSha256, input.configurationSha256);
  for (const change of [
    { repository: 'other/repo' }, { expectedCommit: 'e'.repeat(40) }, { tree: 'invalid' },
    { lockVersion: '2.0.3' }, { browserVersion: '2.0.3' }, { version: '2.1.0.0' },
    { runId: '0' }, { runAttempt: '0' }, { nodeArchitecture: 'win-arm64' },
    { nodeVersion: process.version.replace(/^v24/, 'v99') }, { nodeHash: 'bad' },
    { bytes: 0 }, { sha256: 'bad' }, { configurationSha256: undefined }, { configurationSha256: 'bad' },
  ]) assert.throws(() => candidateRecord({ ...input, ...change }));
  assert.match(source, /await fetchRuntime\(NODE_ARCH\)/);
  assert.match(source, /readFile\(join\(official, 'LICENSE'\)\)/);
  assert.match(source, /for \(const name of appFiles\(\)\)/);
  assert.match(source, /verifyPortableEntries\(expected, await entries/);
  assert.ok(source.indexOf('verifyPortableNames(expected, names, PAYLOAD_NAME)')
    < source.indexOf("unpack(archivePath, join(scratch, 'portable'))"));
  assert.match(source, /expectedCommit: process\.env\.GITHUB_SHA/);
  assert.match(source, /nodeVersion: NODE_VERSION, nodeArchitecture: NODE_ARCH/);
  assert.match(source, /digest\(await readFile\(archivePath\)\), record\.archive\.sha256/);
  assert.doesNotMatch(source, /process\.version|RecapPageLauncher\.exe/);
});
