import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const builder = readFileSync(new URL('../scripts/build-native-launcher.ps1', import.meta.url), 'utf8');
const windows = process.platform === 'win32';

function runCleanup(t, body) {
  const directory = mkdtempSync(join(tmpdir(), 'recap-native-cleanup-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const intermediate = join(directory, 'intermediate');
  const cleanup = builder.match(/^function Remove-Intermediate \{[\s\S]*?^\}/m)?.[0];
  assert.ok(cleanup, 'the builder must expose its intermediate cleanup for fault injection');
  const finalizer = builder.match(/\} finally \{(\r?\n {2}Remove-Intermediate[^\r\n]*\r?\n)\}\s*$/)?.[1];
  assert.ok(finalizer, 'the build must use the tested cleanup in its finally block');
  const script = join(directory, 'cleanup.ps1');
  writeFileSync(script, `
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
${cleanup}
$intermediate = '${intermediate.replaceAll("'", "''")}'
New-Item -ItemType Directory -Path $intermediate | Out-Null
Set-Content -LiteralPath (Join-Path $intermediate 'remaining.obj') -Value 'fixture'
$script:calls = 0
$script:delays = 0
function Start-Sleep {
  param($Milliseconds)
  if ($Milliseconds -ne 1000) { throw 'Unexpected retry delay' }
  $script:delays++
}
${body.replaceAll('FINALIZER', finalizer)}
`, 'utf8');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', script], {
    encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return result.stdout;
}

test('native intermediate cleanup retries transient failures and removes the directory', { skip: !windows }, (t) => {
  const output = runCleanup(t, `
$remover = {
  param($Path)
  $script:calls++
  if ($script:calls -lt 3) { throw [IO.IOException]::new('The directory is not empty') }
  Remove-Item -LiteralPath $Path -Recurse -Force
}
Remove-Intermediate -Path $intermediate -Remover $remover
if (Test-Path -LiteralPath $intermediate) { throw 'Intermediate directory survived' }
Write-Output "calls=$script:calls delays=$script:delays"
`);
  assert.match(output, /calls=3 delays=2/);
  assert.doesNotMatch(output, /::warning::/);
});

test('native intermediate cleanup warns after five failures without masking a build failure', { skip: !windows }, (t) => {
  const output = runCleanup(t, `
function Remove-Item {
  param($LiteralPath, [switch]$Recurse, [switch]$Force)
  $script:calls++
  throw [IO.IOException]::new('The directory is not empty')
}
try {
  try { throw 'Original native build failure' } finally { FINALIZER }
  throw 'Build failure was swallowed'
} catch {
  if ($_.Exception.Message -cne 'Original native build failure') { throw }
  Write-Output 'original-build-failure-preserved'
}
Write-Output "calls=$script:calls delays=$script:delays"
`);
  assert.match(output, /calls=5 delays=4/);
  assert.match(output, /remaining\.obj/);
  assert.match(output, /::warning::Could not remove native build temporary directory after 5 attempts:/);
  assert.match(output, /original-build-failure-preserved/);
});
