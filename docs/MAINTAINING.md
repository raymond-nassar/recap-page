# Maintaining Recap Page

Use this guide to check, extend and release Recap Page.
[The contribution guide](../CONTRIBUTING.md) covers contribution policy and coding standards.
[The architecture guide](ARCHITECTURE.md) explains how the app fits together.

The browser app has no build step or runtime dependencies. `npm ci` installs development tools only.

## Run the complete local check set

Start with a clean dependency install:

```text
npm ci
```

Run the same eight deterministic checks used by CI:

```text
npm run lint
npm test
npm run counts
npm run sizes
npm run anchors
npm run spacing
npm run palette
npm run publication
```

All eight run in CI. They check lint and tests, documentation counts, stated file sizes,
evidence anchors, spacing and the design tokens, contrast and publication content. The browser
journeys below are manual release checks: they need installed Edge and a driver outside the
repository. CI runs four of their owners and the accessibility rules pass as well, in
[the UI owners job](#the-ui-owners-job).

Historical-anchor candidate paths use native Windows resolution before containment checks.
Different spellings of the same directory cannot bypass the worktree boundary. Resolution on
other platforms is unchanged.

### Run the test suite directly

The test script uses the bare Node test command:

```text
npm test
```

Do not replace it with a quoted glob. Node 20 treats that glob as a literal filename.

### Run the live API contract check

The contract check calls the live third-party metadata API and runs outside CI:

```text
npm run contract
```

It checks that the response fields the app uses still exist. Network outages, rate limits and
temporary API problems can fail it even when the code is correct. Run it manually before trusting
a release.

To override the representative order or issue:

```text
MRT_CONTRACT_ORDER_ID=<order-id> MRT_CONTRACT_ISSUE_ID=<issue-id> npm run contract
```

On Windows PowerShell, use:

```text
$env:MRT_CONTRACT_ORDER_ID='<order-id>'; $env:MRT_CONTRACT_ISSUE_ID='<issue-id>'; npm run contract
```

## Check an installed Edge window

Use `puppeteer-core` installed outside this repository. Never add it to `package.json`.

On Windows with installed Edge and the scratch driver, run:

```text
node scripts/browser-pwa.mjs
```

For this command, `MRT_PUPPETEER` names the driver's absolute JavaScript entry file.
The check uses a fresh temporary profile and an ephemeral loopback port, never the reader's
profile or normal local server. It installs through Edge's DevTools PWA domain over a trusted pipe,
sets standalone display, checks Start registration and an actual separate app window, then
uninstalls and verifies removal of the test registration, Start entry and any test shortcuts.
All external requests are fulfilled with fixtures; cookie continuity is synthetic, not a live
Marvel Unlimited subscription check.

The same run checks cancellation with a synthetic `beforeinstallprompt` whose prompt settles only
after rendered frames, at 1280 and 360 pixels, as Edge's own dialog cannot be driven here. It also
checks shared saved progress, network-first module updates, worker replacement and exclusion of
responses marked `no-store`. The install option is offered only at `http://127.0.0.1:8787`, so the
check serves the install module with its scratch origin substituted for that constant.
Set `MRT_PWA_OBSERVE=1` to hold the installed window for a minute for native inspection before
automatic cleanup. Check its title bar, taskbar and Alt+Tab appearance, and check a real reader
handoff separately with your own subscription. Do not equate programmatic standalone detection
with those human observations.

### Measure browser app shortcuts on a hosted runner

The Windows launcher opens an installed app window through the browser's own Start menu shortcut
(#1412), so the shortcut location, its arguments and the app id browsers derive are measured rather
than assumed. Dispatch **Windows App Certification Kit** with default inputs; its `pwa-probe` job
runs only on that manual dispatch, never on a pull request or a release preparation, and uses no
environment and no secret. It installs the app in disposable Edge and Chrome profiles on the runner,
records each shortcut, Start entry, registry trace and launch route, runs the shipped shortcut reader
against the real shortcut, then uninstalls. It then puts the removed shortcut back and starts it, to
see what a reader would get from a shortcut that outlived its app. Finally it builds and installs the
test package, has Edge install the app into its default profile through a browser policy set only on
that runner, and starts the package from its Start entry with the app present, again with it removed,
and with only a stale shortcut left, recording each window, which package every browser process runs
in, and what lands in the package's own storage. The `pwa-probe` artifact keeps the records for seven days.
Re-measure after any change to the manifest id or the shortcut reader, or when a browser update may
have changed the shortcut format. Never run the probe script on your own machine: its install and
uninstall touch the signed-in user's Start menu, and its package phase sets a machine-wide browser policy.

## Run the browser check

Use `puppeteer-core` installed outside this repository. Never add it to `package.json`.

### Historical Storylines metadata

The editorial manifest retains the historical Storylines classification, not canonical placement.
Ordinary lists may declare the literal boolean `storylines`; every variant in one group must agree.
Partition parents use only `storylinesChildren`, an exact allowlist of existing ledger child IDs,
and remain excluded from the visible catalog. Invalid declarations or unknown child IDs fail
before generation outputs are written. Runtime invalid or conflicting eligibility fails catalog
loading explicitly, without changing saved data.

Issue-library relationship digests exclude exactly the list-level `storylines` and
`storylinesChildren` selectors, the `storyTypes`, `tones` and `chapterTags` discovery tags, and
the `universeIds` and `universeScopes` discovery fields, and existing classification metadata.
Catalog discovery does not redefine approved issue-library evidence. All other manifest fields, paths, order membership
and ordering, and issue vectors remain digest-bound; unknown or nested metadata is not ignored.

The historical cohort contains 18 original groups and nine named generated arcs. It is a finite
editorial selection, not an exhaustive taxonomy or permission to include every generated chapter.
Its metadata remains part of the catalog, but Genres replaces the Storylines screen. Genres uses
the separately authored story types and tones; old Storylines addresses open Genres.

A pinned catalog-only rebuild does not refetch metadata. It may emit the catalog, chapter payloads
and overlap evidence, so compare the complete pinned data boundary and ordered vectors. Only
approved catalog eligibility may change. Preserve original raw bytes for noncatalog outputs,
including checkout newline representation, rather than accepting JSON equality as equivalent.

Install it once in a temporary directory. `MRT_PUPPETEER` may point to that directory, its
`node_modules/puppeteer-core` package, or the absolute entry-file path. Then run:

Windows PowerShell:

```text
$env:MRT_PUPPETEER='C:\path\to\scratch-directory'
npm run browser
```

Windows Command Prompt:

```text
set MRT_PUPPETEER=C:\path\to\scratch-directory
npm run browser
```

macOS or Linux:

```text
export MRT_PUPPETEER=/absolute/path/to/scratch-directory
npm run browser
```

The runner uses installed Edge by default. To choose another executable:

```text
MRT_EDGE=/absolute/path/to/browser npm run browser
```

The check normally uses an ephemeral port and an isolated profile, stubs catalog requests before
the page loads, and exits nonzero if a journey fails. Saved progress at the normal app address
stays untouched. The targeted `cache-generations`,
`catalog-gaps`, `issue-return-visibility`,
`reading-shortcut`, `reading-list-empty-441`, `issue-action-names`, `issue-443-row-actions`,
`defer-next`, `defer-lifecycle`, `defer-persistence`, `order-only-export`, `ordered-import`,
`import-draft-lifecycle`, `reading-state-clarity`, `genres-discovery-actual-data`,
`discovery-priorities`, `mcu-prep-organization` and `local-server-recovery` journeys require
`http://127.0.0.1:8787/`; they use that origin only inside Edge's temporary automation profile.
For isolated targeted work on a shared machine, add `--ephemeral` to keep that server running.
These runs do not establish fixed-origin acceptance. Without this flag, stop the normal app server
before a targeted fixed-port run. Each journey prints its own assertion and timing totals.

The runner prints progress before creating each browser context and reports results as they
finish. Browser and cleanup failures preserve completed results and the primary failing stage.
Diagnostics include allowlisted browser and driver versions and observed numeric process exit
or signal values. An unavailable cause is `unknown`, not proof of a crash, resource limit or app
defect. Exits during requested cleanup are labelled separately. The unsigned hexadecimal exit
and `disconnectedBeforeCleanup` flag distinguish a late native exit observation from a disconnect
that first happened during cleanup; neither identifies the faulting component.

The `home-updates-state` journey also names pending and completed operations between its
populated-reading fixture and first cross-tab viewing check, plus primary-tab activation.
These distinguish peer creation, preparation and loading from the viewing write and the peer's
storage-event UI acknowledgement. A failure retains the pending operation in its safe summary;
a completed operation is cleared so it cannot label a later failure. Only scenario-declared
literal labels are accepted. No page contents, storage values, URLs or exception messages are
added to these diagnostics. They neither retry operations nor change existing waits. A passing
isolated run does not explain an earlier full-suite timeout or establish an application defect.

Context and browser close each have a fixed 5-second cleanup deadline. A context-close failure
stops further scenarios. A browser-close failure aborts only this invocation's launched browser
through its launch signal, then attempts disconnect within 2 seconds. Server cleanup is still
attempted, with its own 2-second deadline. A cleanup failure stays a failure even if all assertions
passed. If driver handles or temporary-profile cleanup still retain the failed runner, a final
5-second guard reports `stage=cleanup-exit` and exits 1. This guard does not certify profile
removal or successful native shutdown. No scenario is retried and no execution or native-download
deadline is increased.

Ordinary export scenarios declare the total expected native downloads in their isolated context.
Before closing it, the runner requires a browser `completed` event for every download within one
15-second deadline. Captured blob text alone is not completion. The count survives navigation.
A late start, canceled or missing download, invalid event, disconnect or missed deadline is
reported without replacing an earlier scenario failure. Cleanup is still attempted.
Unresolved completion stops the ordinary suite.

For a hosted browser-only check, dispatch **Windows App Certification Kit** at the exact
committed branch with `diagnostic_target=ordinary-browser`, `diagnostic_only=true`,
`native_only=false` and `release_preparation=false`. This runs the ordinary suite on Windows
without native proof, WACK or packaging, with full history and tags for the project-home build.
Its `qualified=false` record binds the source and workflow commit to the installed driver version
and locked driver digest. It uploads no artifacts and cannot qualify a release. Invalid flags fail before setup.

For the bounded context/export comparison, use `diagnostic_target=ordinary-browser-context-isolation`
with the same diagnostic-only flags. It runs two fresh Edge processes: blank context plus blank
sentinel, then the unchanged reader round-trip plus blank sentinel. The limit is four explicit
contexts and twelve create/page/close calls, with no retry. Edge 152.0.4191.66, Puppeteer 25.13.0,
the recorded CRLF lock and supported Page download events are required. The three historical modes
use the current monitored lock and stop before launching Edge if the recorded setup does not match.
Download observations track pending, completed, canceled and unobserved states without changing
download policy or waiting. Timing can change and observations become partial after context close.
Both arms passing cannot explain the late-suite failure. A reader-arm failure points to that full path,
not export alone. This mode neither qualifies a release nor replaces the ordinary suite.

The fixed `diagnostic_target=ordinary-browser-download-completion` uses the same diagnostic-only
flags and exact toolchain gates. It compares the unchanged reader scenario without a completion
wait against the same scenario with the ordinary completion gate, each in a fresh browser with
one blank sentinel. Its maximum remains four explicit contexts and twelve create/page/close
calls. Only these fixed nonqualifying controls bypass the ordinary completion requirement.
Any arm failure remains nonzero, including when the treatment passes. A timeout or failure
after observed completion rejects the candidate; both arms passing does not establish causality.
Neither diagnostic proves a fix or satisfies full-suite or release acceptance.

The fixed `diagnostic_target=ordinary-browser-recovery-completion` uses the same flags and
toolchain gates for the retained reading-data copy export. It runs the existing
`restore-copy-workflow` body twice in fresh browsers, first observing without a completion
wait, then requiring one native completion before context teardown. Each arm has one blank
sentinel, for at most four explicit contexts and twelve create/page/close calls, without retries.
The ordinary scenario is not changed by selecting this diagnostic. A recoverable scenario error
still permits its single sentinel; unavailable process/observer evidence or uncertain cleanup
records the sentinel as not run and the comparison as incomplete. A failing control remains
nonzero even when treatment passes. Both arms passing is inconclusive, and a completed treatment
does not prove waiting caused success unless the timing actually exercises the wait.
This diagnostic uploads no artifact and cannot qualify a release.

To check repeated exports alone, `diagnostic_target=ordinary-browser-export-acceptance`
uses the same guarded diagnostic-only job. It runs `readable-markdown-export` followed by
`order-only-export` through their existing single-scenario selectors and stops on either failure.
The maximum is two Node commands, two fresh browsers and two isolated contexts, requiring
four and six native completions respectively. Final actions that confirm an export use focused
native Enter input; cancellation and deliberate-failure actions are unchanged. This checks input
without changing download policy. It does not explain why earlier native starts were missing.
It uploads no artifacts and is not full-suite or release qualification.

The fixed `diagnostic_target=ordinary-browser-ratings-acceptance` uses the same guarded
diagnostic-only job, exact source identity and pinned driver. It runs only
`library-ratings-failures` once, with all its assertions and original deadlines, in one fresh
browser and isolated context. `RATINGS-STEP` identifies each malformed-data operation;
the malformed-data visit uses the wired Library shelf link so a concurrent repaint cannot
overwrite an unhandled hash navigation before the ratings view is entered.
`RATINGS-FAIL` and a bounded `RATINGS-STATE` snapshot retain its original failure. If snapshot
collection fails or exceeds 1000 ms, `RATINGS-OBSERVATION` reports that separately without
replacing the original error. Output contains only fixed stages, allowlisted mode/error codes,
request counts, visibility/Retry booleans and page-error counts, not storage, DOM copy or URLs.
It uploads no artifact. An isolated pass cannot explain a full-suite-only timeout or qualify
a release; full ordinary acceptance remains required.

The fixed `diagnostic_target=ordinary-browser-interaction-acceptance` runs `defer-lifecycle`
and `completion-lifecycle` serially, each in a fresh browser with the same pinned driver.
Both run even when the first fails; `INTERACTION-RESULT` records both exit codes and the
step fails if either is nonzero. Existing assertions and deadlines remain authoritative.
`DEFER-FOCUS` reports fixed action labels, allowlisted control facts and visibility booleans
from the assertion's existing observation. `COMPLETION-STEP` and `COMPLETION-FAIL` identify
fixed feedback, saved-rating and navigation operations without snapshots or private values.
The completion check waits for the final enjoyment save to settle before changing its hash.
This route uploads no artifacts and cannot replace full-suite or release qualification.

### Record the accessibility rules pass

The rules pass injects axe-core into the app's own screens and records what it reports. Install
axe-core beside `puppeteer-core`, outside this repository, at the exact version the harness pins:

```text
npm install --prefix C:\path\to\scratch-directory --ignore-scripts --save-exact axe-core@4.14.0
```

It looks in the `node_modules` directory that holds the driver it found, so the same
`MRT_PUPPETEER` setting finds both. Run it on its own:

```text
npm run browser -- --axe
```

It opens 12 screens: first-run Home, and 11 more with a House of M Reading List saved and three
of its comics read, Modern Timeline among them both whole and following a path. Each opens in
light, dark and forced colors at 1280x900, with reduced motion, cover art on and every cover
answered by a local stand-in image, on an ephemeral port. It runs
axe's rules for WCAG 2.0, 2.1 and 2.2 levels A and AA, then writes `axe-report.json` and
`axe-summary.md`, which reports by route and theme. Add `--axe-out=<directory>` to choose a new
directory outside the repository, or `--axe-core=<path>` to use an axe-core installed elsewhere.

The pass records findings and never fails on them. The pull request that records it maps each
violation to the Issue that tracks it. It exits nonzero only when it cannot produce the record, and
before opening Edge it refuses an `axe.min.js` whose SHA-256 differs from the pin. To adopt a newer
axe-core, check its registry tarball against the published integrity, then change the version and
SHA-256 in `scripts/browser-axe.mjs` and the version CI installs together. The one-off axe results
in `docs/ux-artifacts/` remain historical evidence.

### The UI owners job

CI runs four owners on a Windows runner with installed Edge, for every pull request and every push
to main: `responsive-reflow` and `narrow-navigation` from this suite, and the Android
`catalog-cards` and `alignment` owners. Each has its own step, and each runs even when an earlier
one fails, so one run names every owner a change breaks. The driver comes from
`tools/browser-proof/package-lock.json`, and axe-core from the pinned version; neither enters the
root package.

The alignment owner is gated against a baseline recorded from the same tree, so its checks of fit,
clipping, centering and focus decide the result and an intended move stays green. On pull requests a
later step records the base's baseline, runs the owner on the head against it, and lists every
watched element that moved more than 1px, with its delta, in the job summary and the
`ui-owners-<run>-<attempt>` artifact. Explain each listed move in the pull request. That step never
fails the job: a failure inside it, including a base whose harness differs from the head's, is
reported in the summary instead.

The job records the accessibility rules pass in the same summary and artifact. Whether it is a
required check is a branch protection setting the maintainer owns. It does not replace the full
suites: a UI pull request still records every owner the change can affect.

### Prove the browser check detects failures

The proof runner introduces a reversible fault for one journey at a time:

```text
npm run browser:prove -- --only=<scenario-name>
```

Plan the proof before running it. Default to no more than three mutations, each run only against
the scenario that should detect the changed behavior.

Each run requires the intended failure, restores the source, and reruns the same journey to prove
it passes. Never run every mutation against every scenario without explicit owner approval.
Calculate the number of commands first.

## Run the upgrade check

This check also pins the pre-deferral schema-2 build at
`ba23627bd7d094b649a7c3d113ab659bf88b4a8e`. It saves nonempty schema-4 intent in the candidate,
tries ordinary writes from a live stale older tab and a freshly loaded older build at the same
isolated origin, then returns to the candidate. Exact canonical bytes, read timestamps, list
identity and order must survive. This downgrade-refusal check does not cover deliberate
destructive recovery.

The runner recreates v1.4.0 from local Git history, runs it, then replaces its folder with the
current candidate at the same browser address:

```text
npm run upgrade
```

The historical server and complete source tree come byte for byte from the local v1.4.0 tag,
without a network request. A missing tag or unreadable Git object stops the run; it never falls
back to current source. The old build imports an order and marks one issue read. The candidate
must preserve the order, issue sequence, read marker and visible nonzero progress.
Bump the candidate version before running: if both builds report 1.4.0, the runner stops before
opening Edge because it cannot prove the folder swap loaded the candidate.

### Prove the upgrade check detects failures

The proof runner mutates one disposable copy at a time:

```text
npm run upgrade:prove
```

It requires each targeted assertion to fail, removes the mutation, then requires the normal runner
to pass. The upgrade proof has no single-scenario selector.

## Review pinned GitHub Actions

Workflows pin third-party actions to full commit SHAs. Ordinary CI runs deterministic repository
checks, and the UI owners job's browser owners and rules pass in installed Edge on Windows. An
explicitly requested manual Windows preparation run can retain the portable
ZIP and its provenance for review. Ordinary CI and Windows proof runs do not upload that archive.

The separate Windows package workflow runs for pull requests that change package behavior or the
workflow itself. It also supports manual dispatch. WACK uses the supported Windows Server 2022 x64
command-line host. Native installed jobs run the certification journey on x64 and Windows on Arm.
Every job uses a read-only token, telemetry opt-out and temporary randomly signed packages.
The browser driver stays outside repository dependencies. Proof jobs upload no package, certificate,
installer, browser profile, raw output or WACK report. The optional preparation job retains only the
portable ZIP and an allowlisted provenance record. The Store guide records the proof's limits,
result and cleanup requirements.
One Windows producer compiles the native x64/ARM64 GUI and isolated proof tools. Only those binaries
and source/output hash records pass to other jobs, which verify the producer digest against the
same commit and source bytes. Native console/UI observation is CI-only.

The installed proof's `puppeteer-core` graph is pinned in `tools/browser-proof/package-lock.json`,
and the UI owners job installs the same graph. Each workflow copies the manifest and lock to its
temporary directory and runs `npm ci` there. This uses the locked dependencies, not newly resolved
versions. The driver never enters the root package; browser runtime dependencies stay at zero.
Keep this tooling outside `.github`, where Dependabot rejects npm updates (#1827). The UI owners job
installs axe-core by exact version, and the harness checks the injected file's SHA-256 before using it.

### Check the Microsoft Store submission packet

Review proposed Partner Center fields, owner-only stop points and sanitized listing assets without
entering Partner Center:

```text
npm run store:check
```

The check requires four 1920 by 1080 Desktop screenshots, the exact 300 by 300 purple panels tile,
listing copy within field limits, public HTTPS URLs, first-submission stop points and a separate
future-update policy. It reads no account data and makes no network request.

Regenerate the assets only with installed Edge and the same scratch `puppeteer-core` boundary as the
browser checks:

```text
$env:MRT_PUPPETEER='C:\path\to\scratch-directory'
npm run store:assets
```

The generator uses an isolated temporary profile with cover art off and fixed synthetic progress.
It checks visible text and layout before each capture and removes the profile afterwards.
Review every image before committing it. Package icons and package-copied files stay unchanged.

Before changing an action pin:

1. Open the action repository's release page.
2. Confirm the release tag and immutable commit SHA.
3. Read the release notes and diff for the versions being crossed.
4. Change only the relevant `uses:` line.
5. Review the workflow diff.

```text
git diff -- .github/workflows/ci.yml
```

6. Run the complete local check set and confirm the pull request workflow passes.

Do not replace a full SHA with a floating tag such as `@v4`.

## Add a curated reading order

For multiple lists, use the [Modern Timeline batch workflow](BATCH_READING_LIST_DELIVERY.md). For one curated order, append an entry to `src/data/curated-lists.json`, then run:

```text
npm run vendor
```

Vendoring fetches an order once for review and commit. The app reads that file instead of fetching
it from the metadata API during use. The command fills issue details, writes the order under
`src/data`, and rebuilds `src/data/catalog.json`.

After rebuilding the catalog, [refresh the comic reading links](#refresh-comic-reading-links)
before delivery, including for a list whose comics were already in the catalog.

Use exactly one source: `sourceUrl` fetches an upstream HTTPS checklist; `sourceFile` reads one
committed under `src/data/orders`. Keep the `id` stable and unique. Provide a reader-facing name
and description, order type and depth, discovery tags, source credit and license, and an expected
issue count when known. Story groups and variants are optional.

Every `character-run` requires `spotlightKind`. Use `best-of` only for selected recommended stories,
`complete-guide` only for a guide covering its declared character or group scope completely, and
`other` when neither fits. Choose this value editorially, never from issue count, reading depth,
title, description or source address. Every reading in a story group must use the same value.
`other` keeps the card under All without adding a visible fourth filter.

`audience` is optional and closed. Its one value, `young-readers`, marks a list its source
recommends for younger readers, so a Home category can gather those lists without moving them off
their shelf. Omit it everywhere else; the manifest refuses any other value.

`storyTypes` and `tones` say what kind of story a list is and how it reads, so a reader can search
for it that way. Both are closed lists defined in the catalog module: up to three story types and
up to two tones, no repeats, and never on a hidden partition parent. Choose them as this project's
own judgment, informed by the guide the list credits, and copy no wording from any source. A list
may carry no tone. Every list is meant to carry at least one story type once the existing lists
are tagged; until then an untagged list is simply not found by these words. Tags can be added or
corrected without a new relationship review: reviewed library digests and owner identity updates
compare a list with its tags set aside, and an identity update keeps them. The tests that hold a
list to its frozen approved packet set tags aside only for lists tagged so far. Many still compare
the whole entry, so the change that first tags a list also sets its tags aside in those tests.

A partition parent's generated chapters are tagged through the parent's `chapterTags`, an object
keyed by exact child ID whose values hold that chapter's `storyTypes` and optional `tones` under
the same rules, with at least one story type each. The vendor refuses a key that is not one of the
ledger's chapters and copies each chapter's tags onto its catalog entry. Like `storylinesChildren`,
it is set aside by reviewed library digests and leaves every chapter payload unchanged, so a
catalog-only rebuild applies a correction.

Rebuild only the order being added:

```text
npm run vendor -- --only=<id>
```

Re-vendoring every order costs hundreds of API requests and restamps files whose content did not
change. A malformed or unresolved entry fails rather than shipping a quietly shorter order.
For an approved single order with previously observed issue-detail responses, use
`--metadata-cache=<directory>` with `--only=<id>` to read its complete request-bound cache offline.
Each requested issue needs a file named for the SHA-256 of its exact metadata API URL.
A successful record contains `url`, `urlSha256`, `status: 200`,
`body` and `bodySha256`, with the hashes computed from the URL and `JSON.stringify(body)`.
A provider refusal may instead contain `url`, `urlSha256`, `status: 404`, `fetchedAt` and
`error: "404 <exact URL>"`, with no `body` or `bodySha256`; it remains an explicit
`detailsRefused` item using the approved checklist identity. Record only an actual observed
HTTP 404 this way. Missing records, unbound or corrupt responses, other HTTP errors and
transport failures abort before any output changes. Retain genuine successful records and
retry only missing requests under the existing vendoring rate limit.

For Civil War to Secret Invasion, World War Hulk, Secret Wars (2015) event and tie-ins,
Avengers: Standoff!, Civil War II, Road to Secret Empire, Secret Empire, Empyre and Blood Hunt,
use reviewed facts only for rows without a retained response and after source and relationship approval:

```text
npm run vendor -- --only=<source-id> --reviewed-fields=<file> --reviewed-fields-sha256=<approved-sha256> --reviewed-response-cache=<directory>
```

Use the digest from the review, not a digest computed to accept an edited file. The version 1
file binds the order ID, packet and mapping digests, and every exact checklist identity in
order. A provider row may name a retained successful response by body SHA-256, or carry
reviewed `seriesId`, `seriesName` and `onSaleDate` facts. Each fact carries `value`,
`sourceSha256` and the canonical digest of `[issueId, field, value, sourceSha256]`.
Only specify the response directory if the file names retained responses. A reviewed published
cover names the Git commit, payload path, file SHA-256 and canonical cover digest. Vendoring
checks the exact issue in that payload and the output cover. Viewer-only rows take no provider
fields. Missing optional facts stay absent and do not imply a provider refusal. Find-only comics
keep their saved identity and no issue address. This mode makes no requests and cannot be
combined with the complete-cache mode.

For a reviewed correction that replaces only exact gaps in an already-published Comic Book Herald
order, use the bounded gap-delta projector rather than inventing cache responses for unchanged
issues. It requires the mapping's approved relationship review and binds its report and approval
digests alongside the prior payload bytes, issue vector, checklist, mapping and transition ledger.
Positive-provider replacements require genuine request-bound detail records. An `exact-service-issue`
replacement instead binds the complete service identity and tagged viewer key, with no provider
binding or detail receipt. Both use the normal vendor transformation. The projector fails
on stale inputs, mismatched evidence or changes outside the approved slots. This
prepares a local candidate only; source, relationship and saved-progress reviews plus the normal
publication gates still apply before any catalog output is activated.

For the Wolverine correction, run the reviewed authoring check in a disposable copy. It requires
the entire published manifest to stay unchanged, including the description and discovery tags.
The historical 18-slot authoring check still uses its historical peer inputs. For its two-slot
successor, supply the separately reviewed version 2 gap-delta plan and the exact active peer
mappings. This mode writes only the checklist and payload via the bounded projector:

```text
node scripts/author-cbh-packet.mjs --only=wolverine-reading-order --include-later --peer=avengers-standoff,civil-war-ii,civil-war-to-secret-invasion,road-to-secret-empire,secret-empire-event,secret-wars-2015-event-tie-ins,world-war-hulk --wolverine-gap-delta=<reviewed-plan-sha256>
```

The plan lives at `scripts/data/cbh-source-ledgers/wolverine-reading-order-identity-correction-v2/gap-delta-plan.json`.
Do not use the full author or vendor output to replace this checklist or its payload.

The same flag serves every guide in the route table at the top of that script, and each route fixes
its own plan, peer set and source slots. The Bucky Barnes / Winter Soldier route replaces source
position 405 only, with no peers, and reads a mapping that predates `sourceProvider` as Comic Book
Herald only when its source address is on the Comic Book Herald host:

```text
node scripts/author-cbh-packet.mjs --only=winter-soldier-bucky-barnes-reading-order --include-later --wolverine-gap-delta=<reviewed-plan-sha256>
```

Its plan lives at `scripts/data/cbh-source-ledgers/winter-soldier-bucky-barnes-reading-order-identity-correction-v1/gap-delta-plan.json`.

When a plan replaces a slot with a metadata provider issue rather than a service-only record, add
`--metadata-cache=<directory>` naming the folder of retained provider receipts. The projector reads
each replacement's receipt from it and refuses the run when a receipt is missing or its bytes
differ from the plan. The option is refused on every other authoring route.

The Emma Frost route replaces source position 788 only, with no peers. The Hope Summers route
replaces source position 241 only, with Emma Frost's corrected mapping as its one peer, because both
slots take the same X-Men: Hellfire Gala (2023) #1 record. Project Emma Frost first: a peer's
published list must already match its mapping. Both replace a slot with a provider issue, so both
need the receipts folder:

```text
node scripts/author-cbh-packet.mjs --only=emma-frost-reading-order --include-later --wolverine-gap-delta=<reviewed-plan-sha256> --metadata-cache=<directory>
node scripts/author-cbh-packet.mjs --only=hope-summers-reading-order --include-later --peer=emma-frost-reading-order --wolverine-gap-delta=<reviewed-plan-sha256> --metadata-cache=<directory>
```

Their plans live at `scripts/data/cbh-source-ledgers/<guide id>-identity-correction-v1/gap-delta-plan.json`.

A local source can be a partition parent. Give it a `partitionFile`, set `catalog` to `false`,
and keep the checked ledger under `scripts/data`. Before writing anything, the vendor validates
source-position coverage, the pinned parent issue vector, child metadata, derived years, path order
and overlaps. It keeps the parent payload for provenance and saved lists, then writes ordinary child
payloads and catalog entries. Offline catalog-only regeneration rebuilds the children, generated
path and overlap matrix. Catalog and overlap timestamps reuse the newest pinned payload timestamp,
so unchanged inputs produce byte-identical output on a second run:

```text
npm run vendor -- --catalog-only
npm run vendor -- --only=<parent-or-generated-child-id>
```

Every vendor run, catalog-only included, also rewrites `src/data/rated-guide-index.json` from the
same outputs, which the Library's Character guide filter reads. Commit it with the catalog; the
unit suite fails if the two disagree.

A reviewed sectional guide can use one local checklist with `catalog: false` and
`sectionKind: "reading-blocks"`. Its manifest `sectionalGuides` entry pins the placement year,
source steps, protected ranges, verified collections and each part's ordered comic IDs and
description. The vendor checks the parent against those vectors, then regenerates the separately
addable parts. Only the verified collection blocks become collected editions. The catalog
shows one timeline chooser and lists the parts, never the whole parent as a list. A part is
the app's presentation of the source and does not get its own upstream source section.

A guide marked `retired` with `storylines` is no longer a chooser. Its parts stay in the catalog
off the timeline, so saved progress, notes and bookmarks keep working, and the timeline draws a
plain heading followed by the named storylines instead. A storyline either names an existing
catalog list by `catalogId` or is generated from the parent with its own `id`, `name` and
`description`. Every storyline lists the source `positions` it covers, and together they must
cover every parent position exactly once.

For a Comic Book Herald sectional guide, pin the approved parent packet and mapping and compare
every derived part against the reviewed library and actual peer mappings before authoring.
A source approval for the parent does not replace the required relationship reviews.
Put the complete `sectionalGuide` spec in the frozen parent packet so the source digest covers
the layout, collections, copy and issue vectors. Give the author the exact derived part mappings
as relationship peers. The author validates the hidden parent and the spec together, then
replaces the manifest with both in one write.

A generated child ID resolves to its partition parent, keeping the family together. Review all
generated files as one batch. Do not hand-edit a child payload or the overlap matrix.

A named `--only=<peer>` run preserves the exact bytes of skipped partition parent and child
payloads, including their newline representation. It still derives those families in memory to
rebuild the complete catalog, generated paths and Character guide index. Cross-library overlap
reports also refresh from every peer: a nonoverlapping new peer leaves the substantive report
unchanged, while a genuinely shared original adds its pair without dropping prior relationships.
The report timestamp may refresh even when the overlap matrix does not change. Use catalog-only
or explicitly select the partition parent or a child when its child payloads need regeneration.

### Preserve source evidence

Record enough evidence for another maintainer to reproduce every manually curated order.
[The data provenance guide](DATA_PROVENANCE.md) defines the required source packet and normalization
rules.

At minimum, record:

* The source URL and retrieval date.
* The source order as published.
* Every merge, split, replacement, or omission.
* The final resolved issue IDs.
* Independent verification for every non-mechanical correction.

Never scrape `marvel.com` or `read.marvel.com`. Do not commit comic images. The one owner-approved
exception: when the metadata provider has no record of an owner-confirmed comic, its own marvel.com
issue page may be read for the cover image address only, recorded with its source as described in
the [data provenance](DATA_PROVENANCE.md#owner-approved-external-supplement-for-owner-confirmed-comics)
policy. `read.marvel.com` is never read.

## Build a Comic Book Herald packet

For a modern continuity or character spotlight order, preserve five evidence layers before editing
product data:

1. A centrally frozen candidate packet containing the exact source boundary and ordered rows.
2. A worker-owned mapping that resolves every frozen row to one issue ID.
3. A factual relationship report against the live catalog and every mapped chunk peer.
4. A central approval in the mapping for every reported relationship.
5. A discrepancy and browser review report explaining every exception.

The central source owner writes `scripts/data/cbh-packets/<id>.json`, fixing the inventory identity,
exact page and visible section, source boundary, exclusions, row order, expected count, complete
manifest proposal, chronology insertion anchor and source-review identity. Its
`packetDigest` is SHA-256 over canonical JSON with recursively sorted object keys and preserved
array order. Changing any frozen field requires a new digest and a new downstream review.

When a source repeats a whole issue, keep one canonical row at its first occurrence and add
`sourceOccurrenceCount` plus `repeatedSourceReferences`. Each repeated reference records its
full-source position, earlier canonical row, raw issue and range text, and normalized title, year
and issue number. Never classify a required repeat as an exclusion or duplicate it in canonical
rows. Preparation reconstructs every canonical mapping
`sourcePosition`; approval re-derives those positions and the occurrence-total
`approvedSourceCount` from the packet before accepting downstream digests.

Omit both optional fields when no issue repeats; the existing digest meaning stays unchanged.
CBRO packets follow the same rule. With repeats, a CBRO inventory's `sourceRowCount` counts all
source occurrences. The manifest expectation and generated checklist count distinct comics.

For a trade-level guide whose anthology expansion follows an independently numbered index, record
`sourceExpansion` in the frozen packet with `kind: trade-anthology-index`, the index `name`, exact
HTTPS `url` and `retrievedAt` date. The mapping retains the same digest-bound evidence and its
checklist credits the index without claiming physical book order. This field does not approve the
anthology boundary, order or repeats. [Decimation backup indexes](#index-decimation-backup-stories) follow a separate route.

For a `complete-guide`, list every source-defined whole issue. Exclude prose-only recommendations
or collected editions only when the source does not place them in the issue sequence.
An ambiguous identity blocks the candidate; never infer a replacement or shorten the guide.
Missing optional metadata does not block publication if reviewed evidence establishes the Marvel
issue ID, title, number, series identity and exact issue link. Keep those facts in the row.
Unavailable dates, cover, digital ID, page count and creators may stay `null` or empty in the
pinned payload.

Approved gap-tolerant guides may use `depth: partial`; character runs use `spotlightKind: other` unless the owner approves `best-of` with marked gaps.
Keep reviewed exact identities in `rows`, even if absent from the provider. Keep unresolved or
unavailable identities in `sourceGaps` and mirror them in the mapping. `expect` counts exact rows
to omit gaps from output; historical guides counting gaps keep placeholders.
Each gap records its one-based source position, raw issue and range references, normalized identity,
kind and status, checked date, audit basis, sorted evidence sources and a digest recomputed from
that complete evidence. `published-metadata-gap` is open and fillable; `availability-exclusion` is
closed after an explicit availability disposition; `source-correction` is closed and cannot become
an issue. Link a maintained tracking Issue from the gap evidence when future availability or
metadata work has been assigned separately.

Exact rows, gaps and repeated references must partition every source position. Exact rows plus gaps
must also have unique, pairwise-disjoint identities. Resolve an open gap only with an exact row or
closed availability exclusion at the same position with the same identity. Renew the packet first,
then the mapping, overlap report and central approval. Each downstream layer must fail as stale
until renewed. A closed gap cannot become an exact row without a new policy decision.
Moved positions, changed identities and unexplained removals fail; they cannot become metadata.

The maintained source records are split by program. Modern event and crossover candidates remain in
`scripts/data/cbh-modern-inventory.json`, whose fixed 86-record baseline is unchanged. Character and
team guide identities live in `scripts/data/cbh-character-inventory.json`. Original Ultimate Marvel
Universe intake identities live in `scripts/data/cbh-ultimate-inventory.json`; that inventory keeps
the Earth-1610 boundary separate from the post-Secret-Wars and 2023 continuity guides. The sections
of the kids' guide live in `scripts/data/cbh-young-readers-inventory.json`, one `sub-guide` record
per recommended section. Additional event sources such as Blood Hunt use `scripts/data/cbh-supplemental-inventory.json`.
Named preparation and authoring locate each stable id in exactly one maintained inventory and apply
the same packet, mapping, relationship, approval, authoring and freshness checks. Keep queue counts
separate; supplemental registration grants no source approval or eligibility.

Creator guides already present in the character intake retain their identity and position but use
`guideType: creator-run`, not a character classification. The Donny Cates guide is the maintained
example. Its manifest also uses `creator-run`, needs no `spotlightKind`, and appears on the line-wide
shelf. Scope and reading depth describe the source selection, not an exhaustive creator bibliography.

Movie and streaming companion guides live in
`scripts/data/cbh-mcu-companion-inventory.json`. That inventory preserves all fourteen user-selected
sources in priority order, including deferred and source-blocked entries. Its selected mappings use
the same `cbh-packets`, `cbh-mappings`, and `cbh-overlaps` directories and the same central
relationship policy. The adapter validates inventory state and source digests; it does not duplicate
packet, mapping, overlap, approval, or authoring logic.

Prepare exactly one packet by its stable id:

```text
npm run cbh:prepare -- --only=<id>
npm run cbh:resolve -- scripts/data/cbh-mappings/<id>.json
```

Preparation checks the packet against its inventory record and current catalog, then writes only
`scripts/data/cbh-mappings/<id>.json`. A mapping worker may edit only that mapping, not source
boundaries, chronology, overlap dispositions or manifest fields. Keep the source sequence.
Do not regroup issues to make the file look cleaner.
Exclude prose-only recommendations, optional older runs, collected editions, and non-comic notes
unless the source clearly makes them part of the issue order.

For a grouped inventory record, register each distinct page beneath its parent as a guide ID, exact
URL and retrieval date in `childSources`. Named preparation accepts the child guide ID, or the
inventory ID when it identifies only one packet. A registered child without a frozen packet cannot
use the legacy path. Unqualified preparation refuses the legacy batch if it contains a registered
child; select the intended guides with `--only`. Registration does not approve the source boundary
or any overlap.

When a page has several guides, keep its exact URL and set `sourceSection` to each guide's stable
visible heading. Page and section together identify the source. Without `sourceSection`, the URL
alone must be unique. See [verified parent sections](#share-a-reviewed-page-with-a-focused-section); never invent a URL fragment or DOM id.

### Resolve issue IDs deterministically

Use source links for canonical identity, vendored metadata for exact title and issue matches, and
the live API only when vendored data cannot resolve an issue. Group consecutive issues from the same
series into range-backed runs where the app's data model supports it.

Before shipping, verify:

* Every source entry has a resolution or a documented exclusion.
* Every added issue ID exists.
* The mapping digest still matches the exact resolved rows and proposed manifest.
* The first and last entries match the intended boundaries.
* The relationship report covers every current catalog order and every mapped chunk peer.

Generate the factual relationship report after every candidate in the chunk is mapped:

```text
npm run orders:overlap -- scripts/data/cbh-mappings/<id>.json [peer-mapping-path...]
```

The report classifies each comparison as `exact`, `candidate-subset`, `existing-subset`, `partial`,
or `none`. Exact matches have no approval path. Either subset direction needs an explicit central
approval. Partial overlap needs a human or stronger-model authority with a rationale. A `none`
comparison may cite the maintained policy authority. Lower-cost mapping workers cannot approve any
relationship.

The central reviewer records one disposition per comparison in `relationshipReview.dispositions`,
plus report, packet, mapping, library and peer digests, reviewer identity, rationale, timestamp
and `approvalDigest`. Review fields are excluded from `mappingDigest`, so a correct approval
cannot invalidate the mapping evidence.

Only an approved, current mapping can be authored and vendored:

```text
node scripts/author-cbh-packet.mjs --only=<id>[,<id>...] [--peer=<shipped-peer-id>]
npm run vendor -- --only=<id>
```

Authoring checks every named candidate before writing any checklist or manifest entry.
It rechecks the packet's current inventory identity and stops if the packet, mapping sequence,
report, live catalog, peer mapping, disposition or approved manifest differs from reviewed evidence.
Omitting `--only` keeps the legacy batch behavior.
Every catalog card must credit Comic Book Herald and link to the exact guide section followed.

Use `--peer` when a separately authored candidate was reviewed against a shipped guide's mapping.
Pass multiple reviewed peers as one comma-separated value. Each stays unchanged in the manifest,
appears exactly once in the relationship report, and is excluded from the ordinary reviewed-library
digest. A partial relationship never permits dropping shared issues from a source sequence.

An exact metadata issue can legitimately omit its number from the official title. A source-to-metadata
number translation may preserve that title only when the packet pins the exact candidate issue ID,
the returned metadata number matches, and the title contains no conflicting issue marker. The
Star-Lord FCBD row is the maintained example: source #1 is issue 62818, metadata number 0.

### Validate the packet

Run the targeted data tests first, then the full repository check set:

```text
npm test
npm run lint
npm run counts
npm run anchors
```

Open the finished order in a real browser and check the catalog name, description, group labels,
first issue, last issue, and reading sequence.

## Build a Comic Book Reading Orders historical event packet

Historical CBRO events use CBH's five evidence layers and central relationship policy.
Keep provider identity, source paths, attribution and authoring separate. Never put CBRO evidence
under a `cbh-` data path or attribute it to Comic Book Herald.

The maintained inventory is `scripts/data/cbro-historical-inventory.json`. It contains the 58 event
timeline entries before Maximum Security; the cutoff itself and every later entry are absent. A
dedicated page packet records `sourceProvider`, the exact page URL, raw page SHA-256, visible issue
panel boundary, exclusions, row order, manifest proposal, chronology anchor, and central source
review. Timeline-only entries additionally require the visible event label as `sourceSection`.
Every record carries `universeScope`; only `marvel-2099` and `mc2` may use `alternate`.
Missing configured Marvel Unlimited metadata does not block an otherwise exact reading list when
the owner approves the gap bundle. Preserve every missing source position in ordered packet
provenance with its identity and failed lookup evidence, create a separate assigned repository
issue, and publish only the exact rows. Never substitute a nearby issue or silently delete a source
position.

The source publishes a five-second crawl delay. Use normal public access, wait between page requests,
and stop on a changed digest until the source boundary has been read and reviewed again. Copy no page
commentary, branding, images, or layout. Retain factual issue identities and order only.

For a timeline-range batch, commit the reviewed range specification, then freeze, prepare, approve,
author, and vendor the selected release:

```text
npm run cbro:freeze -- --file=scripts/data/cbro-timeline-batch-two.json
npm run cbro:prepare -- --release=<release-id>
npm run cbro:approve -- --release=<release-id>
npm run cbro:author -- --release=<release-id>
npm run vendor -- --only=<id>[,<id>...]
```

The range freezer accepts only explicit visible labels, inclusive issue-number ranges, candidate
issue IDs, metadata series IDs and reviewed source-to-metadata alias notes. It uses the shared CBRO
packet-digest function and never fetches, copies or reproduces source prose. Preparation writes one
exact mapping per frozen packet. A mapping worker cannot choose source boundaries, exclusions,
manifest fields, aliases, chronology or relationship dispositions. Approval regenerates a factual report against
every shipped order and selected peer. Exact duplicates cannot be approved. Subset and partial
relationships need central decisions.
Without a named release, the original five-guide release is the default. A release ID selects one
known complete source-order or chronology-order set. Unknown releases, incomplete or mixed sets,
duplicates and wrong order are refused. An omitted guide must not become an ordinary library
comparison instead of a bound peer.

The maintained historical program currently ships 39 guides. The ninth continuation release has two
guides and 14 exact rows, which is why release validation names a complete known release rather than
assuming every release contains five guides. MC2 and Apocalypse: The Twelve retain complete blocker
records for 273 source rows and 21 exact gaps. MC2 keeps `universeScope: "alternate"` in the
inventory; blocker records remain on schema version 1 and do not duplicate universe scope. All
earlier blocker records remain historical; [later MC2 and Second Clone Saga delivery](DATA_PROVENANCE.md#owner-requested-mc2-and-second-clone-saga)
publishes exact rows with gaps preserved, not blocked lists. Marvel 2099 publishes 172 distinct exact issues from all 271
source positions while preserving one repeated occurrence and 98 owner-approved metadata
exclusions. It keeps `universeScope: "alternate"` in the inventory. Position 58 is the final
maintained pre-Maximum Security entry, so the sequential source is exhausted and there
is no next cursor.

Authoring validates provider, source, packet, mapping, report, complete-library, peer, approval,
manifest, and chronology evidence before writing. Every resulting card must use
`Compiled for this project from Comic Book Reading Orders`, link to the exact event page, and keep
`sourceLicense` null.

For a Character Spotlight addition, also check the real catalog at desktop and narrow widths. Record
the reading and story counts under All, Best of, and Complete guides, and confirm the new card appears
only in the subsets named by its authored `spotlightKind`.

For an MCU Prep addition, keep `type` as `screen-companion`, `depth` as `selected`,
`timeline` as `null`, and `beginner` as `false`. Confirm Home's category gateway exposes
MCU Prep only when populated, and that its generated child page contains every selected card
once at desktop and narrow widths. The page groups guides by screen-release phase and defaults
to oldest release first; newest first reverses that order, with unassigned guides always last.
Do not add a fourth canonical shelf or a Character Spotlight classification. The historical
fallback classification remains intact, but its browse destination is MCU Prep.

Screen-release organization is authored separately in `src/data/mcu-prep.json`, never inferred
from a guide title or its comic years. Add exact guide-to-release IDs there after verifying the
U.S. theatrical date or U.S. Disney+ season premiere, with source URLs and retrieval dates.
Use `released` only with release evidence; `scheduled` does not change automatically with the clock.
Year-only dates remain four digits and are labeled as year-only, not padded with an invented day.
Within the same year they follow day-dated releases before reversal; identical dates retain catalog
order. A guide appears once at its earliest associated release in either direction, with every
associated title displayed and searchable. New or general guides without an association remain
under **More MCU reading**. Empty phases and releases without published guides are not shown.
The registry is not a second catalog: `npm run vendor -- --catalog-only` continues to own the
catalog and leaves this authored discovery file alone. Search and sort are page-local; they never
change saved lists, backups, comic order, or the historical Storylines inventory.

An owner-selected excerpt uses the existing local `sourceFile` compilation path. Link the exact
owner input in `sourcePage`, explicitly credit its factual upstream in `sourceOrigin`, and retain
the real upstream page, visible heading, selected blocks and omissions in the authored checklist
and factual source ledger. Do not assign an upstream heading to a GitHub input record, fabricate
a provider identity, or extend a frozen inventory merely to represent the compilation. Keep
`sourceLicense` null without an actual license grant and review all original-issue overlaps.

Owner-authored MCU Prep selections keep owner credit and an ordered selection ledger in
`scripts/data/owner-selections/`, not the fixed Comic Book Herald inventory. Preserve every supplied
position and record any approved collection expansion on its intake Issue. The Daredevil example
uses the existing provider-configurable packet validator, exact mapping and complete-library overlap
review under `scripts/data/owner-packets/`, `owner-mappings/` and `owner-overlaps/`. Its baseline names
all visible orders, including generated chapters, plus retained noncatalog parents. The provenance
record freezes that reviewed scope without rewriting it for future unrelated additions.
Do not run the CBH-specific checklist author on an owner selection, because it supplies CBH credit.
Use the ordinary local-checklist vendor with `--only` and verify the owner credit on the generated
card. Provider gaps remain ordered provenance and get a separately assigned gap Issue; a collection
identity conflict requires an owner decision rather than a neighboring substitution.

For a new owner Markdown handoff, use the [reusable owner delivery commands](READING_LIST_DELIVERY.md)
in a fresh app-managed delivery worktree after actual tooling landing. Retained research originals
stay untouched in their separate worktree and are reused read-only as external evidence. Keep
private inputs and working evidence outside the delivery tree; do not stage, move, delete or ignore
originals to satisfy its rejection of all non-ignored untracked files.
The commands prepare explicit selections, check proposed public inputs before approval, bind actual source,
insertion and relationship authority, and register shared unit/browser contracts. Do not copy
another guide's scripts or update old roster literals. Keep the full current-library check and the
final publication history scan. Authoring, full validation, commit and PR creation use the same
delivery worktree. Fresh setup, adaptation and external waits count through actual owner/app merge;
the tooling alone does not establish the under-one-hour target.

## Create reading paths and collected-edition groups

A reading path names a sequence of existing order IDs. Put an authored path in the `paths` array
beside the curated lists in `src/data/curated-lists.json`. Put a partition path in its ledger;
its child IDs exist only after generation. Each step is a list `id`, not a story-group key.
Include a stable path ID, reader-facing name and description, source credit and at least two steps.

The vendor run refuses missing list IDs, duplicate stories, duplicate path IDs, stale generated
steps, and paths with fewer than two steps. Tests also verify that shipped path stops do not overlap.

A hand-authored checklist can group issues into collected editions under `##` subheadings.
Each subheading names the edition. A `#` heading names the order and ends any open edition.
Without subheadings, the checklist remains an ordinary issue order.

In the order description, credit the volume lineup and name any omitted issues; the curator owns
that grouping claim. Issue read state stays shared across grouped and ordinary orders.

## Regenerate event orders

The script uses the series IDs Marvel branded with each event, fetches their issues and writes
a publication-order checklist under `src/data/orders`:

```text
node scripts/build-event-order.mjs
node scripts/build-event-order.mjs civil-war
node scripts/build-event-order.mjs --dry-run
node scripts/build-event-order.mjs --audit
```

Run the audit first. It scans the full series catalog and fails if a matching series is in neither
the include list nor the explicit rejection record. Review the generated order's data diff before
vendoring and committing it.

An event can also carry approved chapters from unbranded titles in its `chapters` record. Each
chapter sits after or before the main-series issue its source reads it with. A chapter whose
source reads it after the whole event is marked `end` and must name that source. The build stops
if an anchor is missing or a fetched title differs from the declared one.

## Rebuild series and creator indexes

The metadata API has no working server-side search for series or creators, so the app uses committed
local indexes:

```text
npm run vendor:index
```

The command reads every page of the series and creator catalogs and writes compact snapshots to
`src/data/series-index.json` and `src/data/creators-index.json`. The app loads each file when its
search card opens. Rebuild the snapshots to make new upstream records searchable.

## Activate Microsoft Store update automation

The first Microsoft Store submission is manual. Do not activate automated updates until that free
submission is certified and live. Before merging the implementation, create the protected
environment. Otherwise GitHub creates it without protection rules.

Before the Store workflow reaches the default branch:

1. Create the `microsoft-store-production` environment in repository settings.
2. Require the owner as a deployment reviewer and prevent self-review when repository settings
   support it.
3. Select deployment branches, then confirm only the default branch is accepted for manual
   Validate and Submit dispatches. Application tags are checked inside the job.
4. Do not merge the workflow if this protection cannot be expressed and enforced.

The environment needs no credentials before Store certification. Reject every deployment approval
until the first version is live. Then create an Entra application with Partner Center Manager access
and add these environment secrets:

```text
PARTNER_CENTER_TENANT_ID
PARTNER_CENTER_CLIENT_ID
PARTNER_CENTER_CLIENT_SECRET
```

Add the Store product identity as the environment variable
`MICROSOFT_STORE_PRODUCT_ID`. Never place those values in repository variables, workflow text,
logs, issue comments, or artifacts.

Before the first production update, manually dispatch **Microsoft Store release** from the default
branch. Protected approval must appear before the job starts. The rehearsal builds, inspects and
WACK-tests the current bundle, authenticates, and reads the application and exact last published
submission through Microsoft's submission API. It checks that the bundle version exceeds every
published package version. Require **read-only activation rehearsal passed**. The rehearsal cannot
create, update or commit a submission, upload a package, delete, poll, or operate a rollout or flight.

If the rehearsal reports an unrecognized pricing field, package field, or rollout field, stop.
Update the fixture-backed contract using the documented API and observed sanitized field shape.
Never accept a missing value or create a draft to test the contract.

### Operate a Store update

Complete release preparation below, including version-bound Store notes. A GitHub release does not
start the Store job. The normal path is one explicit Submit from the default branch with the stable
`v<version>` tag and full source SHA; it combines quality checks and submission. A prior Validate
or incident-recovery run is not required for each release. Protected approval authorizes this update;
reject it if the Store product has pending work or this is not the intended next Store release.

The job verifies the tag commit is on the default branch, builds once, inspects packages, runs WACK
and confirms the bundle hash is unchanged. Only then does it authenticate, reject unsafe Partner
Center state, create one draft, record its submission ID, upload the bundle archive, set immediate
publication with rollout disabled, verify that draft and commit the same ID once. HTTP mutations
are sent once, without automatic retries. Creation fails rather than deleting an existing pending
submission.

A commit acknowledgement is not publication. For at most five minutes, read-only requests track
acknowledgement, processing, certification, publication pending and Published. The publisher
independently verifies the exact ingested package/version and approved notes, then checks preserved
nonpackage intent. Local observation or proof blockers report `verification-pending`, not Store
rejection, and retain the acknowledged commit and last valid Store status. Missing required proof
at the deadline returns nonzero. Confirmed terminal/error outcomes remain `failed`.
Neither result sends another mutation. Only Published with every required proof counts as published;
verified ingestion during processing or certification does not. The summary contains safe identity,
stage/code, status, independent proof results and notes hash.

Microsoft publishes automatically after certification, which can take up to three business days.
There is no second manual publishing hold. A pending observation is not a claim of delivery.

When the last published submission was made in the Partner Center website, the next automated
Submit can end `verification-pending` with `POSTCOMMIT_INTENT`. For 4.4.0 the package and notes
verified and the only difference was a dropped `false` entry for
`allowTargetFutureDeviceFamilies`; the read-only diagnosis
([recorded on #1106](https://github.com/raymond-nassar/recap-page/issues/1106#issuecomment-6639283091))
found the submission Published, and the public catalog showed 4.4.0.0 about 23 minutes after the
commit. Do not rerun Submit. Diagnose read-only, then confirm in the
[public catalog](https://displaycatalog.mp.microsoft.com/v7.0/products/9PDJ7XR9Q40Q?market=US&languages=en-US)
that a package's `Version` packs the four-part version as four 16-bit parts and `ReleaseNotes`
equals the approved notes. If a diagnosis shows any other difference after a website-made
submission, or the flag recurs after an automated one, file an Issue with both runs and decide
whether to keep the check, read an absent entry as `false`, or seed the intent from the live
submission.

#### Catch up an already published release

Do not rerun an old release workflow after correcting the publisher: that run uses its old source.
From the default branch, explicitly dispatch **Microsoft Store release** with `mode=Submit`,
`release_tag=v<version>` and `source_sha=<full immutable application commit>`. The existing published
release must be non-draft and non-prerelease, match the application version, and resolve to that exact
commit on the default branch. The workflow checks out the application there and the reviewed
publisher at the dispatch workflow commit separately. Its summary records both identities and the
WACK-qualified bundle hash. This does not move the public tag or replace its ZIP.

Protected environment approval authorizes the specific submission. Manual dispatch defaults to
`Validate`, with no tag, source SHA or Store mutation. Both paths require a live free product,
a strictly higher version and no pending submission. Never use catch-up to resume or replace a draft.

### Recover a Store update

| Point reached | Required action |
|---|---|
| Failure before draft upload | Correct the source, package, configuration, or read-only state problem. A deliberate rerun is safe only after confirming Partner Center still has no pending submission. |
| Existing pending submission found | Stop. Inspect it in Partner Center and decide manually whether to finish or delete it. The workflow never deletes it. |
| Failure during or after draft creation | Do not rerun. Treat the result as ambiguous and inspect the reported submission read-only. API-created submissions must continue through the API, not portal edits; any recovery requires a separate decision. |
| Draft commit accepted | Monitor certification in Partner Center. Do not rerun the workflow or move the release tag. |
| Certification failed | Use the certification report, correct the application, and publish a new GitHub release with a higher version. |
| Runner lost after commit | Treat Partner Center as authoritative. The pending guard prevents another upload while Store work remains. |

The summary contains no raw Store response; the workflow uploads no package or diagnostic artifact.
Cleanup always runs to remove generated packages, temporary Store JSON and upload archives, WACK
reports, package registration and temporary certificate trust. Access tokens stay in process
memory only. A cleanup failure is a release failure. Resolve it before another run.

When changing the Store submission API script, WinApp CLI, checkout action, or Node setup action,
review the upstream contract or release notes, replace any affected immutable pin, update the
workflow contract test, and repeat the read-only rehearsal before the next production submission.
The Store release and standalone certification workflows download the fixed WinApp CLI v0.6.0
archive and verify SHA-256
`f6dc42e3b4e4709c8f617003008e2cfdd9a51735e04e7170d60edda258db78a8` before extraction or
execution.

The API contract is grounded in Microsoft's [submission lifecycle](https://learn.microsoft.com/windows/uwp/monetize/manage-app-submissions),
[commit response](https://learn.microsoft.com/windows/uwp/monetize/commit-an-app-submission),
[status response](https://learn.microsoft.com/windows/uwp/monetize/get-status-for-an-app-submission)
and [first-party client](https://github.com/microsoft/msstore-cli/blob/65fec5f1fd4a666db76cb76ec6c7121a4f50f38e/MSStore.API/SubmissionClient.cs),
retrieved 2026-09-19. Learn specifies `CommitStarted`, not a numeric success code. The publisher
accepts only 200 or 202 plus that valid body, a narrower compatibility policy than the first-party
client's general successful-response handling. No 202 commit response was observed in the 3.0.0
incident: it stopped before commit. Creation accepts 200/201; update and GET require 200; blob upload
requires 201. Read-back compares unrelated mutable settings, not a whole-object hash: server status,
upload authorization, generated submission/package identities and read-only pricing metadata are
excluded; the publish date is irrelevant under Immediate and rollout percentage when rollout is off.

### Prepare the preserved Store draft

For the owner-approved existing draft in #488, use **Temporary Store draft handoff**
on the default branch with the normal protected approval. It builds only the pinned
2.1.0 application, independently records the workflow source, installs that application's
locked inspection tooling, then runs the existing production build, inspection and WACK.
The normal publisher and its pending-draft rejection are unchanged.

Accept the one-day artifact only after the entire job, including both cleanup steps,
succeeds. Verify its run/attempt, both source identities, exact two-file root set,
receipt fields and bundle hash. Only the 2.1.0.0 x64/ARM64 bundle and receipt may leave
the runner; no proof package, certificate or raw report is a handoff. This is not a
public installer or Store-signed package, and optional WACK warnings are not certification.
The coordinator owns the existing-draft upload and final-release listing updates,
read-back of intended edits and unchanged unrelated settings, and deletion of the
exact temporary local copies and cloud artifact after verified upload.
Do not install the bundle locally or submit for certification through this route.
Keep #488 open until handoff, draft read-back and disposal finish; publishing is separate.

## Cutting a release

Select affected platforms using [the coordinated release policy](RELEASING.md). Product version,
platform build number and publication approval are separate. Update the delivered matrix only
after confirmed platform delivery. An Android-only release does not publish Windows.

Prepare and merge the release commit before GitHub publication. Create the release from that exact
merged commit on the default branch, never an unmerged branch commit.

### 1. Finalize the release record

In the final version release PR, follow [release bookkeeping](../GOVERNANCE.md#release-bookkeeping):
assemble and verify the merged feature records, combining them with existing Unreleased notes
without omissions or duplicates. Finalize the changelog under the selected version heading, with
saved-data compatibility and any necessary upgrade guidance. Lead release notes with what improves
for readers and link to the full changelog.

Update the canonical application version and its synchronized release files together:

```text
npm version <major|minor|patch> --no-git-tag-version
```

The npm version lifecycle updates the browser version constant and generates/stages the bundled
Home highlights from the finalized record. Its first level-three section is the reader summary;
the title may vary. Start it with a top-level unordered bullet block, using indented continuations
when needed, before compatibility prose or technical sections. An explicitly empty first section
allows list-only highlights, or no highlights when no Reading Lists were added. Do not maintain a
second announcement list or edit the generated module.

Commit functional catalog changes before the version command. Generation compares the exact
selected product-version catalog with the next older finalized product version, preserving ordered
new IDs without interpreting provider gaps or timestamps. Exact stable tags are preferred; an
Android-only version without a desktop tag resolves its unique finalized first-parent introduction.
Full Git history is required. Ambiguous, missing, draft or dirty functional inputs fail rather than
generating guessed content. Prepare this before sealing release source or package artifacts.

Check the recorded content without rewriting or ingesting later Unreleased catalog additions:

```text
npm run home-updates:check
```

For a same-release reader-copy correction, update its existing record and run
`npm run home-updates -- --recorded`, then the read-only check. The batch identity stays the same.
Recorded checking and regeneration survive permitted squash merges using durable product
boundaries and semantic catalog digests, not discarded preparation commits. Initial adoption used
`npm run home-updates -- --bootstrap=v3.1.0` against that release and its exact predecessor,
without a version bump or later Unreleased content.

The MSIX packer derives Store
revision `.0` and proof-only revision `.1` from it; do not maintain package versions separately.
Confirm package metadata, lock file and browser constant agree, and the stored-data schema is
correct. Use a major version for a substantial new product generation or data an older build cannot
read. A new generation may keep the existing schema. Use a minor version for features within the
current generation and a patch for behavior fixes that change neither data nor interface.

### 2. Run release validation

Repeat the eight deterministic gates above. Check that every advertised branch is the default or
the head of an open pull request in this repository. Fetch current remote state and run the full
publication-surface gate. The local branch-only check uses GitHub's public API without a token.
Set `GITHUB_TOKEN` for a private fork or when the unauthenticated rate limit is unavailable.
Then run the live contract, browser, upgrade and package checks:

```text
npm run publication:branches
git fetch --prune
npm run publication:surface
npm run contract
npm run browser
npm run upgrade
npm run pack
```

Review the generated archive checksum:

```text
Get-FileHash -Algorithm SHA256 dist/marvel-reading-tracker-windows.zip
```

Do not commit `dist`.

For hosted preparation, manually dispatch **Windows App Certification Kit** at the clean,
committed candidate with `release_preparation=true`, `native_only=false` and
`diagnostic_only=false`. The option defaults off and never runs on a pull request.
It has no source input and builds the tip of `main`, so dispatch it right after the release
merge, while `main` is still that commit; 4.4.0's preparation started one minute after its merge.
The separate Windows preparation job runs the eight gates, live contract, full ordinary
browser suite, actual historical upgrade, Store packet check and existing portable packer.
Browser tooling uses the external locked driver and a temporary profile.

The one-day `portable-candidate-<commit>` artifact contains exactly
`marvel-reading-tracker-windows.zip` and `release-preparation.json`. The latter records the
source commit/tree, application version, run/attempt, ZIP size/hash, protected cloud
configuration digest and bundled Node version/architecture/hash, not the build driver's
version. The hosted verifier independently derives the configuration digest from the
validated protected input before packaging. It requires the ZIP's configuration, build
identity and enabled backup instructions to match, and compares every other portable file
with its source or the checksum-verified official runtime archive.
The ZIP keeps `Start on Windows.cmd`, its persistent command window and official x64 Node;
the native branded startup belongs only to MSIX. No launcher or package behavior changes.

An uploaded ZIP is not enough: all five jobs and cleanup must pass, including native controls
and all five installed journeys. Save the two retained files and verify their hashes before expiry.
Keep the original candidate provenance after merge; never claim a later commit built them.
Store packages, certificates, private inputs and raw reports remain temporary. This route creates
no tag or GitHub release and cannot submit a Store update. Run the protected read-only Store
rehearsal separately after merge.

### 3. Merge before tagging

Open the release pull request and wait for every required check. After merge, confirm the merge
commit on the default branch is the exact code being released.

If a CI run was cancelled by a newer push, inspect its job conclusions before treating it as a
product failure. Trigger a manual run when the merge commit has no run:

```text
gh workflow run CI --ref main
```

### 4. Create the release from the merged commit

Create the release with the protected `GitHub release` workflow,
`.github/workflows/github-release.yml`, from `main`. It takes only `mode`, `version` and
`preparation_run_id`, the successful first attempt of the Windows App Certification Kit run with
`release_preparation` enabled at the merged release commit.

1. Dispatch `Validate`. Without writing, it checks that the commit is on main and holds the version
   in `package.json`, builds the release body, verifies the prepared archive and its record against
   the commit, and checks that neither the tag nor a release for it exists. Read the intent it
   prints.
2. Dispatch `Publish` with the same inputs. After the owner's `github-release` approval it repeats
   every check, creates a draft at the commit, uploads `marvel-reading-tracker-windows.zip` from the
   preparation run, reads both back and only then publishes, which creates the tag.

The release body is the reader summary from the version's changelog section, the first `###`
section under `## <version>`, followed by a link to the full changelog at the release commit, as the
owner chose on 16 November 2026. Nothing is typed.

The preparation run's archive is kept for one day, so `Publish` must start within a day of it. An
expired archive stops the run with `PREPARATION_ARTIFACT_MISSING_OR_EXPIRED`; dispatch a fresh
preparation run while main is still the release commit and release from that.

If GitHub refuses to publish, for example because the workflow token cannot create a tag at a
commit that changes workflow files, the run stops with `PUBLISH_REFUSED_DRAFT_LEFT_FOR_OWNER`. The
verified draft stays with its asset and no tag; check it on the Releases page and publish it by
hand. Any other stop after the draft exists is reported as `uncertain`: read the Releases page
before any new dispatch, and never add a second release for the tag.

Never create the tag on the feature branch: squash merging would leave it pointing to a commit that
never reaches the default branch.

Publishing this release does not request a Store deployment. A separate explicit protected Submit
dispatch submits the MSIX bundle; it does not change or replace the attached GitHub ZIP.

### 5. Verify the published release

`Publish` checks most of this itself and its receipt records the result: the tag is a lightweight
tag at the release commit, the release is public, not a draft and marked latest, and both the
release's own download and the stable README URL serve bytes with the prepared archive's SHA-256.
Confirm by hand:

* The receipt's state is `published-verified`.
* The tag resolves to the intended merged commit.
* The release is public and not a draft.
* The Windows archive is attached.
* The published checksum matches the reviewed archive.
* The stable download URL in the root README resolves to the new archive.
* A clean download opens at `http://127.0.0.1:8787/`.

Do not delete or move an existing release tag. Correct the release record without changing what the
tag names.

## Maintain runtime Reading Paths

Use the parsed generated catalog for browser Reading Paths. Ordinary declarations live in
`src/data/curated-lists.json`; reviewed chapter partitions can generate another path through
`scripts/lib/chapter-orders.mjs`. The manifest alone misses generated paths. After vendoring,
validate the resolved set:

```text
node --test test/reading-path.test.js test/modern-timeline.test.js test/timeline-path-follow.test.js
```

Modern Timeline follows every path, including a future story shared by several paths. The start
sentence above the shelf reads the placement map, which keeps only the first path for each story.
Never build a followed path from the shelf placement map.

The Timeline's route has one path-specific query, `path=<validated-id>`. Following a path belongs to
browser history, not saved state or the reading filter. Keep the requested id while the catalog
loads, reject stale render continuations, and canonically replace a missing id after resolution. An
address from the retired Reading paths page follows the path it names, or the first path when it
names none, and is replaced by the Timeline's own.

Count and draw each stop by the exact saved catalog id, then the first saved sibling in catalog
order, then the reading the path names. A stop is finished when that copy is marked completed or
read in full, and **Next unfinished stop** is the stop marked **You are here**. After another tab
replaces state or the whole origin is cleared, repaint only the place. Rebuilding the stops or the
selector loses their DOM identity and keyboard focus.

## Build and prove the Microsoft Store bundle

[The Microsoft Store package guide](MICROSOFT_STORE.md) defines the exact production identity,
activation decision, isolated trust procedure, proof matrix, cleanup and remaining Store gates.

Use the controlled Windows Actions workflow, not the personal Store installation. The native
producer requires the hosted Visual Studio 2022 x64/ARM64 tools and SDK 10.0.26100.0. It builds
the native GUI with a static runtime and records the exact inputs and output hashes. The packer
requires that verified artifact and winapp CLI 0.6.0; it stops rather than substituting a launcher:

```text
winapp --version
.\scripts\build-native-launcher.ps1 -IncludeProofTools
npm run msix:pack
```

The packer writes signed x64 and ARM64 packages at `<application-version>.0` and their bundle under
ignored `dist/msix/`. The x64 `<application-version>.1` update artifact goes under `dist/msix-proof/`
and cannot enter the Store bundle. Both official Node archives are checked against Node's published
SHA-256 list. Each package activates its native GUI, which starts the official architecture-matched
Node coordinator without a console. That coordinator controls readiness, browser handoff and the
unchanged detached server. Startup inputs are included before generation hashing. The packer
generates assets and signs all outputs with one transient certificate, then deletes the private
key and password. Never commit anything under `dist/`.

On any build host, inspect every package and both bundle slices without starting a foreign runtime.
Check identity, updater absence, Node hashes, the exact native-plus-Node executable set, native
source/hash binding and PE machine/subsystem fields:

```text
npm run msix:inspect -- --structural
```

On Windows on Arm, `npm run msix:inspect` also measures the x64-emulated and native ARM64 runtime
processes. Certification workflows use the structural form, then leave native execution to the
matching installed-proof host.

Before installation, temporarily trust the public CER as administrator in the disposable runner.
No owner credential or Store signing secret is used. Hosted jobs then run the three proof scenarios.
Never run them against a personal installation:

```text
npm run msix:prove -- --scenario=certification-functionality
npm run msix:prove -- --scenario=busy-port-refusal
npm run msix:prove -- --scenario=update-state-continuity
```

Those commands default to the standalone x64 package. Add
`--architecture=arm64 --source=bundle` to the first two scenarios to prove that Windows selects the
ARM64 slice from the final bundle. The update journey remains x64 because the `.1` package is
proof-only and never belongs in the Store bundle.

Loose registration can debug activation but is not installation evidence; label it accordingly.
The final proof must remove the exact package, its recorded processes and the temporary
TrustedPeople certificate, then confirm port 8787 is free.

`npm run pack` remains the GitHub ZIP build. Do not merge the ZIP and MSIX paths or rename the stable
ZIP asset. The Store package cannot replace that release until certification passes and the owner
changes release policy explicitly.

## Publish and maintain the project home

The GitHub Pages home introduces the app, with an isolated guided tour rather than another place
to save reading progress. Its source lives under `pages/`. Build it with:

```text
npm run pages:build
```

The command replaces ignored `dist/pages/` only after a complete candidate has been assembled. The
only permitted outputs are:

```text
index.html
site.css
site.js
demo.html
support.html
privacy.html
data-sources.html
being-built.html
whats-new.html
assets/home-960.png
assets/avengers-disassembled-reading-960.png
assets/android-feature-graphic.png
assets/android-library-preview.png
assets/android-reading-preview.png
assets/wordmark.svg
assets/wordmark-dark.svg
```

The four document pages are generated, not copied. `scripts/lib/pages-documents.mjs` renders
`SUPPORT.md`, `PRIVACY.md`, `pages/data-sources.md` and `pages/being-built.md` into the home's page shell, so those files
stay the only source and the published privacy policy cannot drift from the one the app links. Its
converter accepts only the Markdown those files use and stops the build on anything else; extend it
with a test rather than working around a refusal. Headings keep the anchors GitHub gives them, which
the store consoles rely on for `privacy.html#deleting-your-data`. Links between the documents
stay on the site, and other repository links open on GitHub. The data sources page is a short
reader-facing summary of [the provenance record](DATA_PROVENANCE.md): when that record changes what
was taken or what permission was given, update the summary in the same change, and never let it
state something the record does not.

The What's new page is generated too, by `scripts/lib/pages-releases.mjs`, from the first section of
each release record in `CHANGELOG.md`. It reads that section with the same `readerFeatures` the
in-app What's new is generated from, so the page and the app say the same thing about a release and
there is no separate copy to keep in step. It shows the five latest finalized releases. A release is
finalized once its source is recorded: a `v` tag, or for an untagged Android patch, the uploaded
bundle's revision in `packaging/android/version-codes.json`. The date shown is that revision's commit
date, read from the local clone, which is why the Pages workflow checks out full history. Release
notes are plain text, so they are escaped rather than passed through the Markdown converter. A note
that names a platform or a platform-bound capability needs a reviewed label in that module saying
where it applies, and the build stops on an unlabelled one or on a label whose note no longer exists.
The label check includes the five newest version records even before they have a tag or ledger
date, so a release PR must pass it before its first post-tag Pages deployment.

The two 960 by 900 images use a clean demo profile, cover art off, and the collapsed sidebar.
Keep them byte-identical to their namesakes under `docs/screenshots/`.

The three Android images live under `pages/assets/`. The feature graphic is owner-supplied art
whose wordmark was redrawn from the app's dark wordmark when the wordmark changed. It is also the
Google Play feature graphic, so replace the two together. The two phone layouts are selected,
inspected copies from `npm run play:assets`, generated from
the source revision recorded in [the asset provenance](project-home-assets.json). That record
binds the source, renderer, fictional fixture and image hashes; it is not deployed with the site.
The page labels these as desktop-rendered development previews, not native-device screenshots
or approved Play assets. Keep that distinction visible. A new capture does not authorize a store
listing, release or publication.

Refresh these copies deliberately, with the provenance and image contracts in
`test/pages-home.test.js`. The original generated preview packet remains ignored; never
force-add it. Keep screenshots local to the Pages artifact, with their real dimensions and
meaningful alternative text. Cover art in the guided tour loads directly from Marvel, never
through this site's build or cache. The page's feature tour remains bounded by its word budget.

The guided tour is generated by `scripts/lib/pages-demo.mjs` from the actual app HTML, styles,
controllers and model, with the first three source positions from each selected catalog list.
Its module graph is inlined through an import map, so the frame needs no cross-origin module
requests or extra runtime dependency. `pages/demo.js` supplies the guide and in-memory storage;
`pages/demo.css` hides controls outside the tour without changing the app's own source files.
The iframe allows scripts only, not a shared origin, popups, downloads or parent navigation.
A content policy denies live API and cloud requests. Starting the demo is explicit; reset or
reload discards all sample progress. Opening the demo outside the sandbox refuses to start.
Never add `allow-same-origin`, a persistent storage adapter, a service worker, or the installable
app's entry point to this tour.

Run `node scripts/browser-project-page.mjs` with installed Edge and scratch `puppeteer-core`.
It checks the actual app journey, keyboard use, expansion, themes, phone reflow, load-failure
recovery and native storage isolation under a repository-style subpath. No saved app data or
real reader launch is used. Native Android and assistive-technology acceptance remain separate
from this desktop browser check. Do not add analytics, telemetry or external fonts.

### Maintain the public question form

The project-question route is `.github/ISSUE_TEMPLATE/project-question.yml`. It uses the default
`question` label and creates a public GitHub Issue for a human answer. Its introduction must explain
that GitHub sign-in is required, the username, question and replies are public, GitHub hosts that
content, and Recap Page sends nothing automatically.

Keep links to the overview, running guide, privacy policy, architecture, data provenance,
governance, contribution guide and releases in the introduction. Route troubleshooting to
SUPPORT.md, faults to the bug form, improvements to the feature form, catalogue corrections to the
data form and suspected vulnerabilities to SECURITY.md.

The form has four controls:

1. A required topic covering the product or running it, privacy or saved data, architecture,
   provenance, governance or contribution or releases, and no suitable source.
2. A required project question.
3. A required source-context answer naming the maintained source checked and what remains unclear,
   or stating that none fits.
4. Required acknowledgements that the Issue and replies are public and that the submission contains
   no reading progress, lists, notes, backup content, personal information, attachments or
   vulnerability details.

Do not add browser details, the local app address, reading state, file uploads, screenshots or other
private troubleshooting fields. `test/intake-config.test.js` discovers every form and owns generic
schema, label, YAML and citation checks. `test/pages-home.test.js` owns this form's exact semantic
contract and the Page disclosure that precedes its direct link.

An earlier individual Copilot project guide was permanently deleted after the public question form
and project home passed hosted verification. It is not part of the public route, and no legacy access
role remains.

### Prepare Pages without publishing

Re-read current release notes and action definitions before pinning any Pages action. The workflow
uses GitHub Actions as its Pages build type, relative artifact paths and no custom domain, so it does
not need `actions/configure-pages`.

Create the `github-pages` environment with `main` as its only deployment branch. Do not add a
required reviewer, which would deadlock this single-maintainer repository. Add no environment secret.
Read the Pages and environment settings back after writing them and before merging.

The Pages workflow runs only for `main` pushes and manual dispatches on `main`. Its build job has
`contents: read`; only the deployment job has `pages: write` and `id-token: write`. The existing
required Node 20 and Node 24 jobs discover the Pages contract through bare `npm test`, so do not add
a separate required branch check.

### Publish and verify

The public transitions are separate decisions:

1. Re-enable the Pages workflow. This does not replay a push that happened while it was disabled.
2. Merge the exact checked corrective pull request. That publishes the question form, and the
   resulting `main` push triggers the corrected Pages deployment.
3. Verify the deployed Page and rendered question form before setting the repository homepage.
4. Set the homepage to `https://raymond-nassar.github.io/recap-page/`.

Verify the Page uses HTTPS and corresponds to the merged commit. Check its exact artifact inventory,
desktop and 320-pixel navigation, keyboard focus, forced-color boundaries, reduced-motion behavior,
fixed-origin warning, maintained document links, issue forms, private security route, source and
issue history. Check the question form signed out and signed in without submitting an Issue.

### Roll back hosted surfaces first

Public-transition approval must include authority to stop exposure immediately if a hosted check
fails:

1. Cancel an in-progress Pages deployment where possible.
2. Unpublish the current Pages deployment.
3. Clear the repository homepage if it was set.
4. Disable the publication path so another push cannot republish.
5. Verify the Page route is no longer available.
6. Prepare a reviewed source revert to remove the Page links or public question form.

Deleting source or workflow files does not remove a current deployment. Deleting the Pages site or
the deployment environment is a separate permanent action and needs separate approval.

The question form is published from the default branch and has no independent visibility switch.
Removing it requires a reviewed source change, and cannot recall an Issue, reply, notification or
copy that already exists. The earlier private Copilot project guide is not part of the current route;
keeping or deleting it cannot recall a chat GitHub already processed. Keep those limits in the
delivery record.

## Interpret qualified startup evidence

The controlled Windows proof reports `app-startup-contract-v2`, not every window on the machine.
It requires the exact installed startup closure and activation, a source-bound producer receipt
from real creation-option tests, a qualified native64 command environment, every internal startup
actor, calibrated app-client terminal evidence, declared behavior and completed capture-owned
cleanup. A required unknown is inconclusive, not a pass.

The accounted Console API host is still part of the app's actor and terminal evidence. Exact
system-image and validated client-parent identity do not prove invisibility. Do not extend that
role to arbitrary system children or allow its children to inherit a CMD external-URI boundary.
Its arguments are a Windows-owned protocol, not a matched app script, and its normal completed
exit is0 independently of an expected client refusal.

The host reads both AutoRun hives without changing them and compares expected inbox helper
identities before and after capture. A window-observing negative counts only with its intended
failure and a complete qualified `host-completion-v2` record. An early expected failure cannot hide
a failed final host sample. Decoder-only N1 collects no host evidence.

Report unassessed global activity and external URI-handler UI as separate uncertainty. An image
label, a PID outside the app tree or a previous result is no exemption. Installed functionality,
busy-port and update journeys must each complete successfully after package and scenario cleanup.
Keep primary and secondary failures in order. After driver completion, the bounded final report
read imports a specific native failure before a generic failed-exit fallback. Only an imported
specific record is marked consumed. Keep earlier genuine faults, poisoned reports and later
cleanup failures in order.

Each installed command must return exit0 and exactly one matching final journey record after
its outer cleanup; capture or behavior output alone is not completion. An unsettled CLI fails
at process quiescence rather than exiting successfully. The foreign busy-port holder owns at
most64 accepted sockets, discards their input without replying, and requires actual listener
and socket closure within its referenced2000ms cleanup deadline.

The native-only workflow input checks compilation and prerequisites, not installed certification.
A complete run rebuilds its producer artifacts at the same settled source head. Keep the approved
run limit, exact input hashes, actual inner command counts, skipped stages and original preview
flags. No proof result alone authorizes a PR or Store release.

## Store release-note payloads

### Inspect a stopped Store submission

If creation succeeds but a later step fails, do not rerun the publisher or delete the draft.
Dispatch **Read-only Store recovery inspection** from the default branch and approve only that
reviewed run through the existing production environment. Its report contains the exact pending
and last-published IDs, statuses, package versions, publication modes and content fingerprints.
Upload diagnostics include only the hostname, expiry and boolean checks. The path, signature,
query string and full upload URL are never included.
After an update passes but read-back differs, **Read-only Store draft difference diagnosis**
can compare the fixed 3.0.0 draft without another upload, update or commit. It reconstructs the
original only if its sealed fingerprint matches exactly, then reports changed field paths and
hashes rather than private values. A failed reconstruction is a blocker, not permission to guess.
The bounded reconstruction uses only values observed in the authenticated baseline and current
draft, with at most eight differing fields and an exact full-fingerprint match required.
Its package-array candidate reverses only the known replacement: remove the exact added target,
restore the retained old entry's observed Uploaded status, and preserve its authenticated metadata.
It performs only authentication and Store GET requests, keeps raw responses in process memory,
and uploads no artifact. A failed inspection is not evidence that no pending draft exists.
An API-created draft must be finished through the API, not edited through Partner Center.
Any mutation requires a separately reviewed, exact-draft recovery; ordinary publishing still
rejects pending submissions. The public release tag and qualified package source remain immutable.

Keep each release's Store notes in `docs/releases/<application-version>-store.json` with exactly
`version`, `locale` and `text`. Use the canonical application version, `en-us`, and concise
hyphen-bullet lines totaling at most 1500 characters. Include important upgrade compatibility
guidance, not GitHub download instructions.

Both protected workflow paths pass the file to `publish-store-update.ps1` as `ReleaseNotesPath`.
Before creating a draft, the publisher validates the version, text and existing English base listing.
It changes only that listing's release notes; other languages, descriptions, images and unrelated
settings stay unchanged, except as the next paragraph allows. Exact note read-back is required
before the one-time draft commit.
A missing or ambiguous listing field blocks the run. Never create or substitute one.

A release may also carry the owner-approved English long description and certification notes in
`docs/releases/<application-version>-microsoft-store-listing.json`, with exactly `version`,
`locale`, `description` and `notesForCertification`. Both workflow paths pass it as
`StoreListingPath`. When it exists, the publisher validates it before any Store request, sets both
texts in the draft, and requires exact read-back of both before the commit. Each text must be
trimmed, with no control character except a line break, and the description is limited to 10,000
characters and the certification notes to 2,000; text over a limit stops the run and is never
shortened. When it is absent, the live description and certification notes are left exactly as
published. Commit-only recovery and read-only diagnosis read the same file from the tagged source.

Run `node --test test/microsoft-store-release.test.js` for the payload and delivery contracts.
Repeat the protected read-only rehearsal after changing publisher behavior, as required above.

### Finish the identified 3.0.0 draft

The temporary **Recover the existing 3.0.0 Store draft** workflow is only for submission
`1152921505701916536`, identified by protected inspection run `35208196676`.
The exact upload host is bound from protected inspection `35211901090`, not a documentation example.
It binds that pending draft and published baseline `1152921505701831258` to the observed content
fingerprints. Changed content, another ID, processing status or a rerun stops before mutation.
Do not use it for another release or rerun a failed mutation.

Reviewed tooling and the immutable `40b6a529dbdc462799f613d9a3430912f7dde22e` application are checked
out separately. The hosted Windows runner builds and inspects the unchanged 3.0.0 application,
runs WACK, and binds the upload archive to that exact bundle. Packages and raw responses are not
published as artifacts. Generated packages, temporary trust and scratch material are removed.

The recovery preserves existing listing, pricing and publication intent. Only the old bundle is
replaced and the approved English bullet notes are updated. Exact metadata read-back and a final
application/baseline check precede one commit request. Only a valid `CommitStarted` response counts
as submission started, never as certification or publication. A response error or timeout may
follow a successful mutation: inspect the same draft read-only instead of trying again.

### Diagnose a current Store readback without changing it

Use **Read-only Store readback diagnosis** for current or future stopped submissions.
The 3.0.0 workflows above apply only to that incident. Dispatch only from the default branch,
coordinate with the current Store operator, and keep the required owner review on
`microsoft-store-production`. Shared production concurrency does not cancel an active operation.
Approval permits observation only, never resumption or commit.

Supply `release_tag`, full `source_sha`, `expected_pending_id`, `expected_published_id`,
`bundle_sha256` and `notes_sha256`. Hash the exact approved `text` string's UTF-8 bytes with SHA-256,
not the JSON file. The diagnostic runs at its own reviewed workflow commit and reads version and
notes from a separate immutable release checkout. Before authentication, it requires an existing
non-draft, non-prerelease public release, the exact tag commit on the default branch, a matching
package version and filename, and the approved notes hash. It never builds MSIX packages, moves
a tag, alters a public release or calls the publisher.

Each check reports a fixed identifier, pass/fail result and code. Store reads cover only the
application, exact configured published and pending submissions, pending status, and final
application/published rechecks. Responses stay in memory; no raw response or private baseline
goes to disk or an artifact. HTTP errors, malformed fields and mismatches do not suppress other
checks. There is no retry. Authentication is the only POST; Store mutation count must stay zero.

The report shows allowlisted statuses, numeric package versions, file statuses and filename-match
booleans. It distinguishes missing package versions from null. Other values appear only as types,
hashes and counts. Never emit status messages, only documented error/warning codes and counts.
Paths use known API field names, a conservative locale allowlist and array indices; other keys
are hashed. Each view allows at most 100 difference records and states the total and any truncation.

The expected update uses the **current** published submission, approved release notes and package
replacement. It shares the publisher's exact `mutableIntent`, new-package metadata handling and
narrow deleted-bundle omission rule below. Additional views show differences before new-package
and general normalization, excluding upload authorization and status detail bodies. These are
observations, not acceptance rules. The publisher still requires no pending submission and a higher
version. Failures include fixed contract codes and safe semantic paths, not just the stage name.

Set `read_uploaded_bundle=true` only with the operator's approval to read the upload. This GET
accepts only an unexpired HTTPS Azure Blob ingestion URL, sends no Authorization header and refuses
redirects. Transfer and expanded bundle size are each capped at 256 MiB, with a 60-second deadline.
The archive must be non-ZIP64 with no comment, holding a single exact-name stored or deflated bundle
with matching sizes and a calculated payload CRC-32. Bytes stay in memory. The report gives current
ZIP and bundle hashes/sizes and compares the bundle with the supplied qualified hash.
Denial, timeout, unsupported ZIP layout, limits or mismatch explicitly fail; metadata checks still
complete. Metadata naming the expected package proves nothing about uploaded bytes.

The original upload ZIP digest is **UNRECORDED**. A current upload read can establish its current
bytes, not invent an original ZIP digest or prove when those bytes were uploaded. Without that
read, the bundle hash is only an operator-supplied binding. Historical created/published payloads
are explicitly unavailable, not reconstructed or resealed. Current baseline comparison cannot
prove the historical copy relationship; sequential GETs are not an atomic snapshot. A clean
diagnosis does not authorize a resume and does not imply that Store submission was committed or
published. Public GitHub release state and Store submission state remain separate.

The field and read-only contracts follow Microsoft's
[submission resource](https://learn.microsoft.com/windows/uwp/monetize/manage-app-submissions),
[submission GET](https://learn.microsoft.com/windows/uwp/monetize/get-an-app-submission),
[status GET](https://learn.microsoft.com/windows/uwp/monetize/get-status-for-an-app-submission)
and [commit boundary](https://learn.microsoft.com/windows/uwp/monetize/commit-an-app-submission),
retrieved 2026-09-19. Microsoft documents package-derived fields as server-populated. In particular,
missing new-package version may explain a strict inspection failure but does not by itself explain
a publisher readback failure. Diagnose the actual failed checks before considering a policy change.

### Commit an already uploaded, verified Store update

Use **Commit verified existing Store update** only after the Store operator reviews a fresh
read-only diagnosis and explicitly approves committing that exact current submission.
This is separate from normal publishing and incident-bound recovery. It cannot create a submission,
upload a blob, PUT a draft, delete anything, rebuild the app or change a release/tag.
The normal publisher still refuses pending submissions and requires a higher version.

Supply the diagnosis inputs plus `current_zip_sha256`, the approved SHA-256 of the **current remote
upload ZIP**, and explicitly select `commit_only=true`. The inner `bundle_sha256` must come from
the previously qualified package, not its filename or API metadata. Never substitute the current
ZIP hash for an unrecorded original-upload digest. Hash the approved UTF-8 note text, not its JSON
container. Inputs are reusable; this path has no built-in incident submission, release or hash.

Dispatch on the default branch at the reviewed workflow commit. Check out current tooling and
immutable application source separately; only the tooling executes. Keep required owner approval
on `microsoft-store-production`. Shared concurrency has cancellation disabled; the token has only
`contents: read`. Before Store authentication, preflight refuses missing explicit approval or any
`GITHUB_RUN_ATTEMPT` other than `1`. Never retry by rerunning. The script also requires
`--commit-only`; its default operation and `--diagnose` stay read-only.

Approval covers **current verified intent**: the expected current published submission plus approved
package replacement and notes. Historical created/published snapshots are unavailable, not
reconstructed, recovered or resealed. Shared checks require exact references, source/tag/version,
free pricing, pending state without errors, old/new package identities and statuses, approved notes,
immediate publication, disabled rollout and unchanged editable settings. A fresh remote ZIP read
must pass the bounded single-entry, exact-name, CRC, size and inner-bundle hash checks.
Its current ZIP hash must equal the separately approved runtime input.

After checking bytes, the workflow re-reads application references, published and pending intent,
notes/packages and status immediately before commit. Changed intent, upload location, processing
state or an error blocks the POST. Sequential reads cannot prevent external races. Coordinate with
the sole Store operator and never edit the draft in Partner Center.

The transport permits one Store mutation: one POST to the validated pending submission's commit
endpoint. Only HTTP 200 or 202 with a body containing solely `CommitStarted` status acknowledges
it. Timeout, malformed response, HTTP error or report-writing failure preserve the attempt and
submission ID in the safe outcome. Never retry an ambiguous commit or send an automatic follow-up
GET. Inspect that exact submission separately before deciding what to do.
Acknowledged commits use the normal publisher's shared five-minute observer. Package/version,
approved English notes and preserved nonpackage intent have separate proof results. An editable-intent
mismatch can leave package and notes `verified` while intent is `review-required`. The overall
result stays `verification-pending` and the CLI/workflow exits nonzero. No mismatched field is
normalized away. Changed notes or a wrong package also require review, not a claim of Store rejection.

Transport errors, malformed/unknown status, unexpected None/PendingCommit after acknowledgement,
readback identity failures and missing required proof at the deadline also mean incomplete local
verification. Reports keep the acknowledged commit and last validated Store status with a fixed
stage/code; malformed status cannot overwrite it. Confirmed terminal states such as CommitFailed
or an observed nonempty error list remain `failed`. Failure and incomplete verification both exit
nonzero without retry. Certification with complete proofs is a successful observation, not
publication or a reason to resubmit. Published without every required proof never succeeds.
Reports contain safe identities, phases, statuses, hashes and proof results. They never contain raw
errors, response objects, upload paths, SAS URLs, credentials or private metadata.

In particular, `allowTargetFutureDeviceFamilies` remains an editable device-family:boolean
dictionary. Neither Microsoft's
[submission resource](https://learn.microsoft.com/windows/uwp/monetize/manage-app-submissions) nor its
[typed submission model](https://github.com/microsoft/msstore-cli/blob/65fec5f1fd4a666db76cb76ec6c7121a4f50f38e/MSStore.API/Packaged/Models/DevCenterSubmission.cs)
establishes contractual equivalence between an absent key and `false` (retrieved 2026-09-20).
Precommit comparisons are unchanged and postcommit omission still requires review. A later diagnostic
difference can suggest why an earlier observation stopped; it cannot prove the contents of an
earlier response that was not retained.

The shared comparison permits just one new normalization: `targetPlatform` may be absent from the
actual exact-filename-matched **old MSIX bundle** only when both expected and actual entries are
`PendingDelete` and the expected value is a nonempty string. Present null, a different present
value, an active/new-package omission or any unrelated semantic change still fails. Raw diagnostic
differences retain the known `targetPlatform` path without exposing its value.
Microsoft's [typed package model](https://github.com/microsoft/msstore-cli/blob/65fec5f1fd4a666db76cb76ec6c7121a4f50f38e/MSStore.API/Packaged/Models/ApplicationPackage.cs)
omits the field and has no extension-data member; its
[submission model](https://github.com/microsoft/msstore-cli/blob/65fec5f1fd4a666db76cb76ec6c7121a4f50f38e/MSStore.API/Packaged/Models/DevCenterSubmission.cs)
uses that package type. Those first-party non-roundtrip models and the observed omission on a
deleted bundle support this narrow rule. The Learn package resource does not list the field;
it does **not** explicitly designate it read-only. References retrieved 2026-09-20.

This implementation alone has not committed anything to the Store. It changes no app version,
public release, immutable download or saved reading data. Review its frozen head and green checks
before the operator performs a separately authorized protected commit-only dispatch.

## Hand off the 4.3.0 Store bundle to the owner

Use **4.3.0 Store bundle handoff** only after the owner has selected the actual
immutable 4.3.0 release source on main and reviewed the separate executing workflow
revision. Follow the [handoff policy](RELEASING.md#430-windows-store-owner-handoff).
This route does not use Partner Center credentials or contact Partner Center.

Record separate build and plaintext transfer approvals against the same source
commit/tree, workflow revision and `repository-owner-partner-center` purpose.
Supply those exact values as the dispatch inputs and set each approval flag only
when authorized. Approve the existing protected environment for that run only after
checking those selections. The workflow refuses a non-main dispatch, wrong source
ancestry/version or a different executing workflow revision. Do not dispatch it to
test the guards.

Accept an artifact only from a fully successful run, including both cleanup steps.
Its root must contain exactly `RecapPage_4.3.0.0_x64_arm64.msixbundle` and
`store-bundle-handoff.json`. Independently hash the receipt, then check its exact
source, workflow, run/attempt, recipient, configuration digest, inspection and WACK
results, size and bundle SHA-256 against the approved run. Record the receipt digest
with the owner's transfer evidence; download and upload the bundle without rebuilding
or re-signing it. Compare the bundle hash again immediately before the separately
authorized Partner Center upload. Never accept a packet from a failed, partial or
uncertain run, or substitute a new receipt beside previously qualified bytes.

One day is the handover window, not a promise of private access. Before dispatch,
confirm the owner can download and upload within it. After authorized upload and
read-back, remove the exact temporary local copies and Actions artifact. Deletion,
upload, changes to a draft, certification and publication are separate owner actions,
not permissions implied by this implementation. The bundle is locally proof-signed,
not Store-signed; do not install it on the personal Store installation.

## Relocate citations and resolve renumber-only conflicts

Use these opt-in helpers during an active delivery, not for standalone citation housekeeping.
They assist citation-number changes; the strict anchors checker remains the acceptance authority.
For document status and current authorities, use the [historical-documents index](HISTORICAL_DOCUMENTS.md).
Historical status is not an anchors exemption or permission to rewrite a frozen record.

### Relocate live citations

Run from the repository root after target lines move. Choose the exact commit whose target content
matches the currently blessed lock, not simply the latest main commit. The command interface is
defined at `scripts/relocate-anchors.mjs:24-30`.

```text
node scripts/relocate-anchors.mjs --base <blessed-target-commit>
node scripts/relocate-anchors.mjs --base <blessed-target-commit> --apply --approved-sha256 <preview-digest>
```

The first command is read-only. Review every proposed old/new range against the claim and target
text before using its exact digest in the second command. The helper requires content search and
diff arithmetic to agree, with unchanged cited content apart from whitespace. A repeated head,
edited range boundary, changed content or any other refusal blocks the whole apply. Pinned,
historical and local-only citations are outside its scope; new claims still need human review.

Apply rewrites citing documents, never the lock or history registry. A changed tree requires a
fresh preview and review, not reuse of a digest or a second application of the old mapping.
Resolve refusals by inspecting the claim and evidence; do not weaken the gate or change the lock
to make the helper accept an uncertain target.

### Resolve selected merge conflicts

Use only during an in-progress Git merge with full local history and selected unmerged files.
The helper reads the merge base, HEAD, MERGE_HEAD and index stages; it does not start or finish
the merge. Keep the conflicted files unmerged in the index until after applying the reviewed plan.
The command interface is defined at `scripts/resolve-anchor-conflicts.mjs:44-50`.

```text
node scripts/resolve-anchor-conflicts.mjs --file docs/ARCHITECTURE.md
node scripts/resolve-anchor-conflicts.mjs --file docs/ARCHITECTURE.md --apply --approved-sha256 <preview-digest>
```

Repeat `--file` for each explicitly selected file, using repository-relative paths with `/`
separators even in PowerShell. Review the default read-only preview against all conflict sides,
their claims and final target text. Only citation-renumbering conflicts belong here; changed prose,
changed citation identity or uncertain evidence needs manual resolution. Any refusal blocks all
selected writes. Apply requires the exact preview digest and unchanged merge evidence.

Stage the resolved files after apply. Resolve any lock conflict separately; neither helper edits
the lock or registry. Recheck the final integrated tree, because selecting a conflict side or
editing after a re-aim can invalidate earlier evidence.

### Accept the final evidence

Stage any new documents, then run:

```text
npm run anchors
npm run anchors:bless
npm run anchors
```

Before blessing, reconcile every drift, addition and removal with an intended citation change.
Read every claim-and-line pairing printed by bless, including collision notices; if a pairing is
wrong, correct the citation and inspect again. Never bless merely to clear a failure.
The final check must exit zero with zero drifted, zero new and zero removed.
Ordinary blessing cannot create or repair immutable history declarations; use the separately
approved [historical evidence flow](../CONTRIBUTING.md#historical-evidence-anchors) when that is
actually required, not as an archive marker.

## Local checklist reading blocks

An ordinary local checklist may opt into `"sectionKind": "reading-blocks"` in the curated
manifest. Its section labels still populate `collectedIn`, preserving the existing presentation
and saved-data format, but named vendoring reports zero collected editions. Omitted values keep
the ordinary collection-count behavior. The option is closed: unknown values, remote sources
and chapter partition parents are rejected. Sectional guides use it as described above.

The [Siege compilation](../src/data/orders/siege-dark-reign-prelude.md) uses this distinction for
its Dark Reign prelude and event chapters. Maintain its exact selection and credited source
boundaries in the [source ledger](../scripts/data/curated-source-ledgers/siege-dark-reign-prelude.json);
changes to the factual vector or overlap report need fresh digest-bound authority.
Use the named vendor route with genuine request-bound metadata cache evidence, never fabricated
responses. A curated event explicitly registered with `"surface": "modern-timeline"` contributes
to the current reading census without changing the immutable baseline or owner contracts.

## Move the frozen backlog and mockups

The archive move in [Issue #1235](https://github.com/raymond-nassar/recap-page/issues/1235)
uses `scripts/archive-anchors.mjs`, not a hand-edited lock or registry. Select an exact
pre-move commit whose lock is blessed. After integrating other deliveries, use their integrated
main commit as the new baseline, never the older generated lock or history files.

Reconcile ordinary code-line changes with the citation relocation helper before moving the
backlog. Then stage the unchanged backlog and mockup renames, live path updates and final source
edits. The script maps each baseline occurrence to its final document, target, range and ordinal;
changed live ranges require exact content search and diff arithmetic to agree. Frozen target
tokens remain literal at their original commits. Every archive blob must match its baseline.

```text
node scripts/archive-anchors.mjs --base <pre-move-commit> --output <external-candidate-a>
node scripts/archive-anchors.mjs --base <pre-move-commit> --output <external-candidate-b>
node scripts/archive-anchors.mjs --apply <external-candidate-a> --approved-sha256 <approved-digest>
```

Generate twice without edits and compare the candidate bytes. Read every ledger claim against
its immutable target or final live line, and review each old/new occurrence identity. Obtain
maintainer approval of the exact printed SHA-256 before apply. Source or occurrence changes
invalidate it and require fresh generation and review. Preview uses candidate move authority only
in memory; normal check and bless still refuse the unapproved move.

Apply atomically replaces only the registry. The old lock remains until the normal
`npm run anchors`, `npm run anchors:bless`, `npm run anchors` sequence; inspect every pairing.
This intermediate state is intentional, not a transaction across two files. Repeating the same
approved application is a no-op only for an identical registry and unchanged corpus. An
unrelated registry or lock edit is refused, not overwritten.

The final check must retain every occurrence with zero drifted, new or removed. Compare archive
blob hashes with the baseline and run lint, counts, sizes and the bare unit suite. The script
binds a moved frozen document to its pre-move blob through explicit version-2 registry authority;
it never follows historical renames or changes the literal paths inside historical targets.

## Place a new reading list in a Universe

Every new list, on every route, gets a Universe placement step. The owner chose this approach in
[#1291](https://github.com/raymond-nassar/recap-page/issues/1291#issuecomment-6881393806). The
metadata provider has no reality data, so the placement comes from the list's own source.

- Propose the placement from the list's title, description or stated scope. Record the evidence
  in the `listAssociations` of the [Universe source ledger](../scripts/data/universe-sources.json),
  as the existing associations do, and set the list's matching `universeIds` in
  `src/data/curated-lists.json`. Add a `universeScopes` qualifier when the list also spans other
  realities.
- Set these fields before the route's vendor step, or afterwards run the offline catalog-only
  rebuild with `npm run vendor -- --catalog-only` and commit `src/data/catalog.json` with the
  manifest and ledger.
- Never infer a placement from comic titles, characters, dates, list membership or the provider.
- By default, a primary-continuity list gets no association, because that Universe is browse-only
  and lists no guides. Civil War is the one existing association and stays as it is. Ask the owner
  before adding another Earth-616 association.
- Ask the owner when the source does not state its reality, mixes realities ambiguously, names a
  reality missing from the registry, or would contradict an earlier owner decision. A new Universe
  needs owner approval of its fields. An open placement question never blocks publishing the list.

Report the outcome in the delivery: the placement and its evidence, no association, or the open
question for the owner.

## Refresh comic reading links

Every new reading list uses the shared Marvel Comics app link table, not addresses embedded in
the list. After the route's final vendoring or catalog-only rebuild, run this offline step once
for the combined catalog, before final checks. This applies to curated, owner-authored and batch
deliveries, including Comic Book Herald and Comic Book Reading Orders lists.

Use the owner's private `issues_export.csv` from outside the repository. Set `$exportPath` to its
actual private location, then run in PowerShell:

```powershell
node scripts/marvel-comics-app-links.mjs --import "$exportPath" --new-catalog
if ($LASTEXITCODE -ne 0) { throw 'Offline comic link matching failed.' }
node scripts/marvel-comics-app-links.mjs
if ($LASTEXITCODE -ne 0) { throw 'Comic link generation failed.' }
node scripts/marvel-comics-app-links.mjs --check
if ($LASTEXITCODE -ne 0) { throw 'Comic link tables are stale.' }
node --test test/marvel-comics-app-links.test.js
```

The import verifies the file against the approved SHA-256 before matching. It uses the original
series-title, issue-number and on-sale-year rules against the entire catalog. When that cannot make
an exact match, it can use an existing Marvel details address whose full slug matches the export's
series, volume start year and issue number. The slug must refer to the same catalog ID and be
unique on both sides. A conflicting identity, number, edition, or sale date rules the match out.
The import only adds links for identities without an existing viewer. It also leaves a viewer to
any guide comic already listed by that viewer alone, so one comic never gets a second checkmark. A verified viewer
match supersedes any matching legacy number approval or exclusion: the source approval stays
intact, but its generated number list omits that comic. Earlier viewer links are not revised, and
the runtime reads only the verified viewer table, not the legacy number list
(`scripts/marvel-comics-app-links.mjs:226-259`, `scripts/marvel-comics-app-links.mjs:426-493`,
`src/js/lib/marvelComicsApp.js:8-25`). Repeated runs make no further changes unless the catalog
or unresolved match changes.

An explicitly marked Find-only comic still participates in matching and collision checks.
Do not add it to either link table, even when the export has an exact match. The importer keeps
this hold if any catalog appearance marks that comic Find-only; the table check rejects a link
that would bypass the hold. A later exact match does not, by itself, lift the approved hold.

A unique exact match gets the export's viewer link. Ambiguous identities, conflicting numbers,
year-shift matches and missing matches get no new app link. A new unresolved identity outside the
legacy approval is recorded as `unapprovedIssueIds`, not granted a number-based destination.
Without a verified viewer link, the reading action opens the general Marvel Comics website, not a
prefilled search or a guaranteed issue. No Marvel Unlimited destination or metadata lookup is used
(`src/js/reader.js:70-77`, `src/open.js:105-111`).
Comics already linked use their existing shared link. Missing app links alone never block publishing
the resolved reading list; preserve the route's separate identity and metadata gap accounting.

Commit changed selected inputs and generated tables with the list, but never the private CSV,
unmatched source rows or private paths. Record matched and unresolved counts in delivery evidence.
If the private file is unavailable, state that the refresh was not run and obtain the coordinator's
disposition rather than claiming new comics have been matched. A different export needs a new
source decision; do not edit the pinned fingerprint to make it pass.

For an explicit maintainer-supplied issue/address correction, record the exact pairings on a
repository Issue first. Add sorted selections to the committed link input with basis
`maintainer-supplied` and a source named `maintainer-issue-N`, where N is that Issue's number.
Its `sources` entry must have kind `maintainer-supplied`, the canonical repository Issue URL in
`issue`, and the actual receipt day in `receivedAt` (`YYYY-MM-DD`). Do not attribute those
selections to an export or a publisher page. Update `counts.maintainerSupplied` and the total,
then run the generation, `--check` and focused test commands above. The existing uniqueness
checks reject repeated comics and viewer collisions across sources. Leave historical fallback
approval inputs intact; generation removes superseded numbers from the active module.

## Check reading-list file matches

For `.cbl` files, both Find match and Search for more comics use `cblSearchQuery` to remove
punctuation the lookup service rejects. Find match sends the series and comic number; the
batch search sends the series and year. Keep the saved source identity unchanged and require
the existing explicit choice before adding a service result. A successful search with no
results does not establish that the comic is absent: the service may list it under another title.

Run `node --test test/import-draft.test.js test/api.test.js` and the `cbl-import-draft`,
`cbl-import-file` and `cbl-import-late-catalog` browser owners when changing these paths.
Matched comics already use the shared verified app-link table through their saved comic ID.
Do not derive an app viewer number from a lookup-service ID or add an unverified link.

## Share a reviewed page with a focused section

This route applies only to a complete, uniquely visible section of an already published whole-page
guide. Independently review the heading and its full boundary on the source page. Keep the parent
guide and its saved copies unchanged.

Put the same `parentSource` object in the child inventory record and frozen child packet:

```json
{
  "id": "<parent-guide-id>",
  "packetDigest": "<parent-packet-digest>",
  "mappingDigest": "<parent-mapping-digest>",
  "reportDigest": "<parent-overlap-report-digest>",
  "approvalDigest": "<parent-relationship-approval-digest>",
  "sourceGroup": "<exact-visible-heading>",
  "positions": [1, 2, 3]
}
```

Use the parent's actual ordered positions, not the example numbers. The child `sourceSection` is
the same heading, and each child occurrence in order corresponds to one listed parent position.
Copy exact rows, gaps, gap evidence and repeats; renumber child positions and recompute each gap's
evidence digest. A repeat must still point to the corresponding earlier child occurrence. An
ambiguous section boundary, a selection spanning groups, an exclusion, a non-counting reference
or a previously resolved gap requires a separate reviewed route.

Preparation and authoring verify the pinned parent packet, mapping, report and approval against
the current parent identity and issue sequence. These checks permit only that parent and child to
share the page. Other duplicate pages, sections, IDs, outputs and exact issue sequences still fail.
The child needs its own independent source and current-library relationship reviews; the parent's
historical approval does not grant them. Any changed binding or evidence requires fresh child review.

## Index Decimation backup stories

The Decimation source names the Endangered Species one-shot and an unspecified span of backup
stories. The owner selected the 16 complete comics in the order identified by
[Comic Book Reading Orders](https://comicbookreadingorders.com/marvel/events/x-men-endangered-species-reading-order/)
and [UncannyXMen.net](https://uncannyxmen.net/story-arc/endangered-species). Do not attribute those
16 individual positions to Comic Book Herald.

Record `sourceExpansion` with `kind: "backup-story-index"`, the approved `note`,
`oneShotSourcePosition: 57`, `backupSourcePositions` from 58 through 73, and an `indexes` array
containing the two names, exact HTTPS URLs and `retrievedAt` dates. The approved note is:
"Endangered Species continues in the backup stories of the 16 comics after its one-shot. Their main
stories are separate." The one-shot and all 16 following rows must retain the selected issue IDs and
the source's exact backup-span reference. The packet and mapping retain the same digest-bound
expansion, and gaps and repeats elsewhere remain explicit. Indexed backup comics cannot be
published as ordinary Comic Book Herald rows by omitting the expansion evidence.

The authoring step derives `sourceCredits` and `readingNote` from the reviewed expansion and refuses
publication if the manifest cannot retain them. Cards and guide details link Comic Book Herald and
both indexes, and Preview and the open list show the approved note. Comic Book Reading Orders requires
its name and exact source link on the list card. The normal independent source, mapping and
current-library relationship reviews remain mandatory; an index record is not an approval.

## Reapply a published correction

Seven published guides carry a reviewed correction plan in
`scripts/data/cbh-source-ledgers/<guide id>-published-correction-v1/`:
`the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order`,
`wolverine-reading-order`, `wolverine-best-of`, `xmen-claremont-era`, `moon-knight-reading-order`,
`the-55-best-marvel-comics-of-the-1980s` and `secret-wars-2015-event-tie-ins`. Running
`node scripts/apply-published-correction.mjs --only=<guide id>` applies one plan to its guide. It
rewrites only that guide's payload and checklist, uses the provider records retained beside the
plan, so it needs no network, and refuses a pre-image, position or target the review did not name.
It also refuses a plan whose review has not approved it.

The last two insert Emperor Doom, a comic only the Marvel Comics app has, so there is no provider
record to retain. Such a row is bound instead to its route's named viewer, the key that viewer
derives, and the reviewed mapping row, pinned by the mapping's bytes. Its plan also pins the
checklist that authoring the reviewed mapping writes: the route must write exactly that, and when
authoring has already written it, the route lifts the insertion back out, checks the remainder is
the pre-image and projects only the payload.

The Secret Wars plan lifts the Find-only hold on the 25 comics whose Marvel.com issue pages the
owner supplied on December 29, 2026. Its route pins that table, so a lift is refused for a comic
the table does not name, a comic that is not held, or an address other than the one in the table,
and the plan must lift every held comic in the guide. Each lifted row keeps its identity, title,
section and source occurrence and gains only its address; the reviewed mapping still lists the
holds, so the route reads the published guide through the same restoration vendoring uses. After
applying it, run `node scripts/marvel-comics-app-links.mjs --import <private-export.csv> --new-catalog`,
then `node scripts/marvel-comics-app-links.mjs` and `--check`, so the comics receive their exact
viewer links from the approved export.

Vendoring reads that lift from the approved plan's route table, the one source of truth for it, so
a vendor run of the Secret Wars guide reproduces the corrected guide rather than the holds. It
refuses a checklist that lifts only some of the 25, or lifts one to a different address, so a
half revert stops the run instead of shipping.

Readers who saved the guide before the lift keep a held copy of each comic. The lift therefore
also ships one entry per comic in `heldLifts` in `src/data/identityCorrections.js`, with state
`lifted` and the plan's digest. At start, restore and cloud Load, those saved comics gain the
address and lose the hold, and merges keep them lifted; nothing else they hold changes. A comic
written back held by a tab still running an older build stays held until the next start, restore
or cloud Load lifts it again, and nothing the reader saved is lost in between. To put a
hold back later, change the entry's state to `held` and ship the guide held. Never delete the
entry, because a deleted entry leaves readers' lifted copies linked. The identity reconciliation
tests refuse a table that disagrees with the approved plan or with any shipped guide.

Re-vendoring any of the other guides rebuilds its payload from the source packet and reverts the
correction without warning. After a re-vendor, reapply the route to the reviewed pre-image.
`test/published-corrections.test.js` compares each shipped guide with the route's output, so it
fails on a revert.
