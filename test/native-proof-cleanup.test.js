import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const proof = readFileSync(new URL('../scripts/native-startup-proof.ps1', import.meta.url), 'utf8');
const windows = process.platform === 'win32';

function runCleanup(t, body) {
  const directory = mkdtempSync(join(tmpdir(), 'recap-native-proof-cleanup-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const scratch = join(directory, 'scratch');
  const cleanup = proof.match(/^function Remove-ProofScratch \{[\s\S]*?^\}/m)?.[0];
  assert.ok(cleanup, 'the proof must expose its scratch cleanup for fault injection');
  const script = join(directory, 'cleanup.ps1');
  writeFileSync(script, `
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
${cleanup}
$scratch = '${scratch.replaceAll("'", "''")}'
New-Item -ItemType Directory -Path (Join-Path $scratch 'fixtures\\F02') | Out-Null
Set-Content -LiteralPath (Join-Path $scratch 'fixtures\\F02\\scenario.txt') -Value 'F02'
$script:calls = 0
$script:delays = 0
function Start-Sleep {
  param($Milliseconds)
  if ($Milliseconds -ne 1000) { throw 'Unexpected retry delay' }
  $script:delays++
}
${body}
`, 'utf8');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', script], {
    encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return result.stdout;
}

test('native proof scratch cleanup retries a transient not-empty failure and removes the tree', { skip: !windows }, (t) => {
  const output = runCleanup(t, `
$remover = {
  param($Path)
  $script:calls++
  if ($script:calls -lt 3) { throw [IO.IOException]::new("The directory is not empty. : '$Path\\fixtures\\F02'.") }
  Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction Stop
}
Remove-ProofScratch -Path $scratch -Remover $remover
if (Test-Path -LiteralPath $scratch) { throw 'Scratch directory survived' }
Write-Output "calls=$script:calls delays=$script:delays"
`);
  assert.match(output, /calls=3 delays=2/);
  assert.doesNotMatch(output, /scratch-residue/);
});

test('native proof scratch cleanup still fails the capture with the last removal error after five attempts', { skip: !windows }, (t) => {
  const output = runCleanup(t, `
function Remove-Item {
  [CmdletBinding()]
  param($LiteralPath, [switch]$Recurse, [switch]$Force)
  $script:calls++
  throw [IO.IOException]::new("The directory is not empty. : 'F02' attempt $script:calls")
}
try {
  Remove-ProofScratch -Path $scratch
  throw 'Exhausted cleanup was reported as complete'
} catch {
  if ($_.Exception -isnot [IO.IOException] -or $_.Exception.Message -cne "The directory is not empty. : 'F02' attempt 5") { throw }
  Write-Output 'last-removal-error-preserved'
}
if (-not (Test-Path -LiteralPath $scratch)) { throw 'Mocked removal deleted the scratch tree' }
Write-Output "calls=$script:calls delays=$script:delays"
`);
  assert.match(output, /calls=5 delays=4/);
  assert.match(output, /last-removal-error-preserved/);
  assert.match(output, /CHECK INFO scratch-residue path=.*\\fixtures\\F02\\scenario\.txt/);
});

test('the release suite removes its scratch through the retrying cleanup before composing a pass', () => {
  const capture = proof.indexOf("throw 'The native mandatory app capture record is missing or duplicated.'");
  const removal = proof.search(/^ {4}Remove-ProofScratch -Path \$scratch\r?$/m);
  const composition = proof.indexOf('    $composition = [ordered]@{');
  assert.ok(capture > 0 && removal > capture && composition > removal,
    'scratch cleanup must complete after the capture check and before the composed pass');
  assert.doesNotMatch(proof, /Remove-Item -LiteralPath \$scratch -Recurse -Force -ErrorAction Stop/);
});
