# Recap Page for Android

Recap Page for Android is available on
[Google Play](https://play.google.com/store/apps/details?id=io.github.raymondnassar.recappage).
It is the same app and reading lists as on Windows, with larger text and touch targets. There are
no Recap Page accounts. Saved data stays on the phone, separate from desktop, and can be copied to
your own OneDrive only if you turn on backup. Restoring a backup replaces data rather than merging it.

The sections below cover how the Android app works, how it is built and released, and the checks
made for release. The [beta checklist](ANDROID_BETA.md) and
[Google Play asset previews](GOOGLE_PLAY_ASSETS.md) are kept from the earlier sideloaded beta.

## How it works

The optional `packaging/android` project bundles current `src` files at build time, with
Android-only CSS and an entry module in the generated assets. There is no second app copy to
maintain; shared fixes reach both versions.

Android's WebView loads those assets at `http://127.0.0.1:8787/` inside the app. There is no Node
server, listening port or remote app host, and no computer needs to stay on. The address uses the
app's private WebView storage, **not** desktop browser or Android Chrome storage. The same
address does not mean shared progress.

Lists, notes, availability overrides and progress work as before. Bundled reading lists work
offline; metadata lookups and Marvel's reader need an internet connection. The app does not
download comics or provide offline comic reading.

### Phone navigation and controls

On narrow Android screens, the menu button shows its icon and its **More** label, as Home, Library
and Search do, and keeps a 48px minimum touch target. **More** opens a sheet just above the navigation
bar with Continue reading, **Backup & settings**, **About this app** and the connection status, and
nothing the bar already shows. **Close**, Android Back, Escape or a tap outside it closes it, and
focus returns to **More**. The navigation bar shows the full app icon at
the size of its other icons, with no selected-page stripe. Home's visible, focusable heading is the
Recap Page wordmark, centered and using the artwork for the current light or dark theme.
It is an image rather than text drawn in Android's system font, with an accessible text heading
for assistive technology and forced colors.

Home's **New to comics?** card comes before **Explore** and opens a short starting-point guide.
**Explore** marks **Modern Timeline** with **Recommended journey**, beside **Genres**, **Character
spotlights** and **MCU Prep**, followed by a **Discover more** group for Marvel Ages and Young readers.
Search is in the navigation
bar. The existing Setup guide remains on Modern Timeline and the other browse pages.
On Modern Timeline it waits behind **Earlier stories (optional)**; on the other browse pages a
short introduction keeps it optional and **About this starting point** opens the full explanation.

The link above a page title opens its immediate parent, such as **Home** or **Library**.
It replaces the full breadcrumb trail and current title. Android Back follows your history;
the parent link goes to its named destination.

On a Reading List, open **Reading List options** below the comic up next to rename, edit notes, duplicate,
export, manage metadata or delete. Every command shows at once in the bottom sheet, grouped, with **Mark as completed**
apart and first while comics are queued and **Remove from library** apart and last, so each is one
tap. Choosing an action closes the sheet before opening its editor or confirmation. **Close**,
Android Back, Escape or a tap outside dismisses the sheet without taking action.

**Open in Marvel app** and **Mark read** stay together. **About this comic** opens the comic's own page, which leads with
its cover: centered above the title on an upright screen, and in a column beside the title and
everything under it on a screen turned on its side or a wide one. **Open in Marvel app** follows the title, then
useful comic information, creators credited by role where the metadata records it, and any story
summary loaded in this session, shown in full. With cover art off, the
cover's stand-in takes the same place and size. A short split-screen window keeps the details card
with **Open in Marvel app** first.
**Skip, links and more** contains **Skip for now** and the external comic page.

Search leads with one box and its result scopes, with **Import a Reading List** and **Add a comic by
hand** beneath **Browse by**. An empty search offers **Add an issue by hand** directly. Settings put **Download backup** and restore first,
with optional exports under **Checklist and sharing options** and metadata configuration under
**Advanced**. Recovery copies, undo and error reports remain available.

Swipe the single row of compact filter chips sideways to reach more choices. Keyboard focus scrolls its choice
into view. The selected chip is underlined as well as colored. Filter meanings, counts and
reading-filter history are unchanged.

Touch navigation keeps screen-reader heading focus without a focus rectangle. Keyboard focus
stays visible. Wider Android windows keep inline list actions and the full breadcrumb trail.
These phone navigation controls do not change desktop layout or saved data.

### Browser reading links

**Open in Marvel app** and **Find on Marvel Comics** open the isolated local launcher immediately. A comic with a Marvel Comics app link opens
that link; any other comic opens the general Marvel Comics website without a reader-link lookup. It
is not a single-comic link. The destination choice lives in one shared helper so a separately
verified future update can use new comic links without changing saved data. Marvel Unlimited app
dispatch and Bifrost requests have been removed.

Both destinations use the device's default browser when it is a verified browser, and ask only
when there is no verified default and several are installed. It does not send the fallback to an
arbitrary app-link handler. Cancellation, a missing browser or a failed launch leaves the launcher
usable. Choosing a browser during lookup cancels the lookup and prevents a delayed browser launch.

Browser discovery requests all choices with a hostless HTTPS query, not the comic's domain.
An approved app-link handler therefore cannot hide or replace browsers. The comic
URL is attached only when launching the selected browser.

A comic whose app link has the form `https://www.marvelcomicsapp.com/viewer/<number>` first asks
the Marvel Comics app, by its package `com.webtoon.marvelcomics`, to open
`marvelcomicsapp://viewer?issueId=<number>`, but only from the launcher's automatic step. That
address is not documented by Marvel or WEBTOON; the owner confirmed it on a Pixel and an iPad on
19 November 2026. If the app is missing, disabled or refuses, the same link goes to a verified
browser exactly as above. Other app links, the explicit **Open in browser** choice and every other
destination never try the app.

Recap Page does not sign in to Marvel, embed comic pages or verify what the external site displays.
Opening the browser or issue page does not prove the comic loaded. Record progress manually with
**Mark read**. Desktop uses the same validated issue-page fallback without a redundant metadata
lookup.

Recap Page does not send lists, notes or progress to external reading services.
See [the privacy policy](../PRIVACY.md).

The retired resolver mechanism was discovered through
[Naouak/reading-lists](https://github.com/Naouak/reading-lists/blob/158a6366269966c79fe3a4daeed89cace5edc9fa/backend/library/views/redirects.py),
inspected on 2026-09-28. This implementation is independently authored; no upstream source was
copied or translated. No source-reuse license was found for that repository, and this reference
is discovery credit, not a claim of permission or affiliation. It does not establish terms for
Marvel's service.

## Build and install

The Java-only Android module uses `enableKotlin = false` to disable AGP 9.5.3's built-in Kotlin
integration at module level. Without it, AGP can add the Kotlin standard library even when
compilation reports `NO-SOURCE`. Explicit instrumentation-test dependencies are unchanged;
application DEX checks admit the exact approved Play services runtime class inventory and reject
other foreign classes. The one generated app-class shape they accept is D8's empty `<Owner>-IA`
access marker, only for an owner class in the app's own package. See the official
[Java-only module guidance](https://developer.android.com/build/migrate-to-built-in-kotlin)
and [AGP 9.5 API](https://developer.android.com/reference/tools/gradle-api/9.5/com/android/build/api/dsl/CommonExtension),
read on 2026-11-03. This setting does not by itself prove a rebuilt artifact or test harness passes.

**Feature-first release gate:** new releases may start only after the accepted mobile features
are finished and verified. Preparing source does not authorize a build. Before bumping a version,
reserving a release code, creating an APK/AAB, distributing a build or uploading/promoting a
candidate, record the integrated feature source and applicable execution approval. See
[the conditional owner authorization](https://github.com/raymond-nassar/recap-page/issues/570#issuecomment-5906215612).

Prerequisites:

- Node.js 20 or newer, as for the source project.
- JDK 17 or newer compatible with the pinned Gradle version; development uses JDK 21.
- Android SDK Platform 36 and the build tools requested by the Android Gradle plugin.
- A physical Android device running Android 8.0 or newer, with an up-to-date Android System
  WebView. The minimum OS version alone does not guarantee a sufficiently recent web engine.

Set `ANDROID_HOME` to your SDK directory, or create an untracked
`packaging/android/local.properties` with its `sdk.dir`. Install SDK components and review their
licenses using Android Studio or the SDK manager.

From the repository root on Windows:

```powershell
.\packaging\android\gradlew.bat -p packaging\android assembleDebug assembleDebugAndroidTest lintDebug policyTest cloudTest
```

On first use, the Windows wrapper restores its checksum-verified Gradle launcher locally.
After a Gradle update it replaces the previous version's launcher the same way, keeping only a
download whose checksum matches; a download that does not match is deleted and nothing is run.
It downloads build tooling, not app data. On other hosts, use installed Gradle 9.9.4 or restore the
official wrapper JAR with the checksum recorded in `bootstrap-wrapper.ps1` before using `gradlew`.
Builds prepare assets automatically. To prepare them without an Android SDK:

```text
npm run android:prepare
```

The debug APK is at `packaging/android/app/build/outputs/apk/debug/app-debug.apk`.
Transfer it to the test phone and install it. Allow that source when Android asks.
Alternatively, use `adb install -r` with the APK path and an explicitly selected test device.

This debug build is not production-signed. To update a test installation in place, keep its
signing key and application ID. A different signature cannot update it in place;
**export a backup before uninstalling**. Keep build outputs, SDK paths and signing keys out of
Git. Prototype downloads are Android-only GitHub prereleases, not store uploads.

The published Beta 2 used version name `3.0.1-beta.2` and code `3000002`. New builds follow the
[coordinated release policy](RELEASING.md): local and hosted debug builds are development builds;
distribution candidates need a source-bound code reservation. When reporting a problem, include
the APK filename and About's product version, platform build and source revision.
These identify source and platform builds, not a qualified signer. The identity and signing
model are approved, but enrollment is pending.

Dependabot watches the Android Gradle toolchain separately. When updating Gradle, review the
distribution checksum and wrapper checksum/bootstrap version together. Then rerun the APK build,
Android lint and policy checks.

## Official identity and signing preparation

[The owner approved separate identities](https://github.com/raymond-nassar/recap-page/issues/576#issuecomment-5895064801)
so a future official installation can sit alongside the prototype during progress transfer.

| Source configuration | Application ID | App label |
|---|---|---|
| Official/default release | `io.github.raymondnassar.recappage` | Recap Page |
| Debug prototype | `io.github.raymondnassar.recappage.prototype` | Recap Page prototype |

Debug adds `.prototype` to the default official application ID. The Java namespace and native
test classes remain `io.github.raymondnassar.recappage.prototype`. Test APK and document-provider
identities follow the selected debug or release target. The unchanged `.MainActivity`
declaration resolves against the Java namespace, not the installed application ID.
The standard debug resource override keeps the prototype label. See
[Android's documented identity rules](https://developer.android.com/build/configure-app-module),
[Activity naming rules](https://developer.android.com/guide/topics/manifest/activity-element#nm)
and [source-set rules](https://developer.android.com/build/build-variants#sourcesets),
retrieved 2026-09-29.

**Gradle release signing is intentionally not configured.** Release stays unsigned,
non-debuggable and unshrunk. The protected producer signs the AAB outside Gradle without inheriting
the debug signer. Debug signing is disposable; differently signed old betas cannot update in
place. An official application ID or source-bound candidate record does not approve signing
or publication.

The selected model is **Google-managed Play App Signing with a separate upload key**.
Google's app-signing key signs Play installations. The upload key authenticates uploads; an APK
signed only with it cannot replace a Play-signed update. For occasional distribution outside Play,
Google permits downloading a Play-signed universal APK from Play Console or the Play Developer API.
Building and signing production updates independently of Google's output would require a different
custody decision. That is not the selected model. See
[Play App Signing](https://developer.android.com/studio/publish/app-signing)
and [Google's signing and distribution guidance](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en-CA),
retrieved 2026-09-29.

This preparation has not created or enrolled a key. Enrollment, public certificate fingerprints,
upload-key ownership and backup/recovery, and least-privilege CI access still need owner-approved
work in [the signing issue](https://github.com/raymond-nassar/recap-page/issues/576).
Never put private keys, passwords, identity documents or private Console identifiers in source,
issues, logs or artifacts. The owner has reported verification of the new Personal Play account;
that does not establish app-specific production access or permission to publish.

Portable identity checks inspect source declarations, not Android installations. The producer
also requires artifact inspection and native evidence from the same bundle. Implemented source
is not a passing result. Production-key update continuity, real-user migration, physical
acceptance and release-wide copy review remain separate gates. The prototype runtime and private
storage identity are unchanged.

## Protected App Bundle candidates

The manual **Android release candidate** workflow builds and validates candidates. It has no
Play uploader and never publishes on merge. Having its source does not mean signing is
provisioned, a key is enrolled, native tests passed or a release is approved.

Use the registered **CI** workflow for a secret-free rehearsal of an exact pushed revision.
This also supports pre-merge work: a new `workflow_dispatch` file cannot be dispatched just by
naming a feature branch with `--ref`. After clearing the feature/execution gate and pushing,
substitute the actual branch:

```text
gh workflow run CI --ref YOUR_BRANCH -f native_mode=rehearsal
```

`native_mode` defaults to `none`; choose `debug` or `rehearsal` for optional native work.
Rehearsal derives the exact executing workflow SHA, not moving main. The deprecated
`android_emulator`, `android_rehearsal` and `android_rehearsal_source_sha` inputs remain for existing
callers. Leave the new selector at `none` when using them. Legacy rehearsal still requires its
explicit matching source SHA. Two legacy modes, a new mode combined with a legacy mode, or a
legacy source pin without legacy rehearsal fail before host preparation.

Ordinary push/PR jobs and debug-emulator mode remain separate.
CI passes literal Rehearsal mode to the shared producer without a protected
environment or upload credentials. Rehearsal keeps only a sanitized JSON report, never a bundle,
APK or signing key. Before relying on a result, read back its workflow path, run/attempt, branch
and source SHA.

If native Rehearsal fails, the runner preserves the first nonzero instrumentation,
`tee`, checker or receipt-stage exit and stops before the next phase. It can retain one separate
`android-native-failure.json` capsule with `qualified: false`, never an accepted rehearsal report.
After signing cleanup, both manual Rehearsal workflows validate the capsule's exact owned path,
source/run identity, closed schema and 256 KiB size limit before uploading that file.
Candidate jobs do not keep failure capsules.

The capsule contains bounded instrumentation facts, actual owned target/phase agreement, guest
liveness, UID-filtered crash markers, host emulator status and selected receipt booleans. Sanitized
excerpts contain only recognized diagnostic markers; unknown text, paths, secrets, certificates,
packages, memory and screenshots are excluded. Missing, truncated and failed captures are explicit.
The capture helper permits one 2-second device probe, one 5-second liveness command, one 5-second
UID-filtered log read and at most six 2-second reads of exact receipt filenames. Device loss stops
further guest requests. The outer capture limit is 33 seconds, emulator shutdown is 2 seconds,
and finalization is 3 seconds, each with a 1-second forced-kill grace. Including a failed 3-second
checker or receipt operation and its 1-second grace, the hard-bound total is at most 45 seconds.
The existing 420-second instrumentation timeout and test assertions
are unchanged. A diagnostic capsule does not prove which failure caused another or clear release
qualification gates.

Once registered on the default branch, `android-release-candidate.yml` accepts direct Rehearsal
or Candidate dispatch. Candidate is allowed only through that workflow on `main`, not CI or
another caller. The normal inputs are `mode=Candidate`, `version_code`, `play_high_water` and
`play_evidence`. The code must name an unsealed reservation, the high-water must be a genuine
observed lower Play code, and the evidence must be its public repository issue-comment reference.
It does not allocate a code or choose a product version. A code with an earlier Candidate dispatch
is refused, even a failed one, unless GitHub's job record for that run shows its first attempt
failed or was canceled and the signing job ended canceled or skipped with no runner and no steps.
That record proves the upload key never reached a machine. Never rerun a Candidate; start a new
dispatch, which needs its own approval.

The executing revision's reviewed ledger determines the application source. Optional `source_sha`
and `ledger_sha` are checked compatibility pins, not overrides; an omitted ledger pin uses that
executing revision. Existing fully pinned calls remain supported when they identify the same
unsealed reservation under the source-before-ledger and current-history checks. Preflight emits
the resolved pins for the actual application checkout and protected job. It never builds the
later tooling commit as substitute source. Direct `mode=Rehearsal` pins its checkout to the dispatch SHA,
not a job output; source input is optional, and preflight still rejects any mismatched pin.

These are approved configuration **names**, not evidence that the configuration exists:

| Protected configuration | Purpose |
|---|---|
| Environment `android-release-candidate` | Exact main-only branch policy, required human reviewer, same-owner manual approval permitted and admin bypass disabled. |
| Secret `ANDROID_UPLOAD_KEYSTORE_BASE64` | Owner-custodied upload keystore, not a runner-generated production key. |
| Secret `ANDROID_UPLOAD_STORE_PASSWORD` | Explicit keystore password. |
| Secret `ANDROID_UPLOAD_KEY_ALIAS` | Explicit private-key entry. |
| Secret `ANDROID_UPLOAD_KEY_PASSWORD` | Explicit key password; no fallback to the store password. |
| Variable `ANDROID_UPLOAD_CERT_SHA256` | Approved public upload-certificate fingerprint, independently checked against the actual signer. |

Provisioning, custody/backup/recovery and Play enrollment remain owner-controlled under
[#576](https://github.com/raymond-nassar/recap-page/issues/576). A listed authorized human must manually
approve each run, including their own dispatch. The agent must never approve it.
Preflight rejects absent or weak protection before scheduling the protected job. After approval,
the producer rechecks environment identity/policy and actual approval history. Keep protection
stable through signing: two API snapshots cannot make environment deletion and name-based job
scheduling atomic.

The producer builds clean pinned source with the approved later ledger. It signs the AAB in a
narrow temporary-key step and deletes upload material before native proof. It checks signed
entries, manifest/resources/permissions, embedded source/build records and native-library
inventory. Unexpected native libraries stop qualification pending a separate ABI/16 KB assessment.
Release builds shrink and obfuscate with R8 (#1672), because Google Play warned that an unshrunk
bundle carries no deobfuscation file. `proguard-rules.pro` keeps the `MainActivity` members the
release instrumentation reaches from outside the app, and `proguard-test-rules.pro` covers the
minified test APK. The AAB then carries its own mapping at
`BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map`; Play reads it from the bundle
([Play Console Help](https://support.google.com/googleplay/android-developer/answer/9848633), read on
2026-12-02), so the packet, seal and publisher carry nothing extra. Inspection requires exactly one
mapping entry when the release build type minifies and none when it does not, and reads the base
APK's DEX definitions through that mapping before applying the same inventory rules. The release
test APK leaves out every library the app already ships and loads it from the app, so
`proguard-rules.pro` also keeps `androidx.tracing`, `androidx.concurrent.futures`, the Kotlin
standard library, `kotlinx.coroutines` and Guava's `ListenableFuture`. Without them the first
rehearsal crashed before its first test (run 47004227608). Inspection now fails if the release test
APK names a class that it, the shrunk base APK and the compile SDK's platform JARs all leave
undefined, apart from three `java.beans` classes that Hamcrest names and the tests never load.
The owner approved Google Play services auth and its transitive runtime libraries for Android Google Drive
sign-in (#810); the library ships even when Google Drive is off.

The derived base APK's asset inventory also mirrors Play's baseline-profile packaging.
Only `assets/dexopt/baseline.prof` and `assets/dexopt/baseline.profm` may accompany the generated
app assets, and each must match the corresponding bytes in the same selected AAB's
`BUNDLE-METADATA/com.android.tools.build.profiles/` directory. Missing profiles, changed bytes,
unbound profile names and every other extra asset still fail. The publishing AAB's app-asset
inventory is unchanged. AndroidX Activity 1.5.1, Fragment 1.5.7 and Lifecycle 2.5.1 supply the
library profile inputs; the AGP 9.4.1 bundle already carried both compiled profiles. Retaining
and validating them preserves existing delivery rather than silently removing optimization data.
See Google's [Baseline Profiles packaging documentation](https://developer.android.com/topic/performance/baselineprofiles/overview),
read on 2026-11-03, which documents library profile consumption and bundle-to-APK packaging since AGP 7.4.

APK splits come from those exact signed AAB bytes, with an explicitly disposable local signer
and a matching release instrumentation APK. The existing six methods and restart pair run on
that payload. Four selected startup invocations then seed distinct official/prototype state,
replace the official app with the same split bytes, and probe both without reseeding. Installed
APK hashes/certificates, actual instrumentation results and independent pre-replacement state
digests must agree. This is synthetic API-36 payload, restart, same-byte reinstall and coexistence
proof, not a Play-signer upgrade, real-user migration or physical-device acceptance.

The publishing AAB must retain minimum SDK 26 and target SDK 36. For the pinned bundletool
1.18.3 and API-36/x86_64 proof profile, the generated base APK must instead declare exactly
minimum SDK 32 and target SDK 36. If that profile produces base-module configuration APKs,
each must declare minimum SDK 32 with no explicit target SDK. Such configuration APKs must
contain no code, components or permissions and cannot identify themselves as feature splits
or target another module. Their presence in a particular result is established by its inventory,
not assumed from this rule. That tool enables a sparse-resource variant and writes its variant
minimum into all generated splits. Both base-manifest checks use the same fixed context,
bound to the reviewed tool digest and device profile; none accepts an arbitrary higher minimum.
The qualification report's existing scope text records the publishing and tested minima separately.
This does not raise the app's published minimum or establish native behavior on API 26. Changing
the tool or proof profile requires renewed qualification, not an SDK fallback.
See the pinned [variant-minimum implementation](https://github.com/google/bundletool/blob/586a43a450712a1067f3d92cf7574dee68226302/src/main/java/com/android/tools/build/bundletool/splitters/ModuleSplitter.java),
read on 2026-09-30.

Publishing manifests permit the main activity and the exact approved Play services components.
A configured cloud build also permits the existing sign-in redirect and the non-exported Google
consent activity, with Google Drive switched off. Other components are rejected. Derived-base
inspection additionally requires exactly one `com.android.vending.splits` metadata entry, whose
resource reference must resolve to `xml/splits0` and the packaged `res/xml/splits0.xml`. When the
approved SDK is present, its density resources also cause bundletool to add the exact
`com.android.vending.splits.required=true` installer hint to the derived base; no other form of
that entry is accepted.

The current native source has no localized resource directories or collision with the generated
filename, and the Android build retains only English from the library resources. Its language-mapping
set must therefore be empty. Inspection checks the closed XML structure and the decoded split inventory;
new localization or a source collision requires a reviewed profile update, not an ignored mismatch.
Unknown or duplicate metadata, extra executable components and wrong or dangling resource bindings
fail. Conditional tool metadata is not generally exempted. This follows
the pinned [splits-resource generator](https://github.com/google/bundletool/blob/586a43a450712a1067f3d92cf7574dee68226302/src/main/java/com/android/tools/build/bundletool/model/utils/SplitsXmlInjector.java),
read on 2026-09-30.

Network-policy verification reads the same derived APK's compiled resource with pinned build-tools
35.0.0 AAPT2. A strict network-only decoder preserves the supported element and attribute identities,
actual boolean values, child order and character-data records in a DOM, then uses the existing
canonical comparison against the source policy. Missing or changed domain text and flags still fail.
Unknown attributes, elements, namespaces, malformed records and unsupported encodings fail closed.
The older APK Analyzer text view is not authoritative for this resource because it can omit domain
text. Backup and data-extraction XML retain their existing verification path. Reduced diagnostic
summaries never replace canonical verification or supply missing expected hosts or flags.

Only a successful inspection, native proof and cleanup retain the AAB, `android-artifact.json`,
`android-candidate.json` and `version-codes.proposed.json`, for seven days. Save the exact packet
before expiry and review the proposed seal separately. Do not overwrite a newer ledger with that
snapshot. Failed or abandoned candidate codes stay consumed; retries and rebuilds need a new
reservation. See [the exact-artifact contract](RELEASING.md).

Before uploading to Play or promoting a track, reverify the retained bytes, signer and current
sealed ledger. Obtain the required rights, service-use, forms, device and Play approval evidence.
The upload key is not Google's installed app signer. Local proof does not bypass
new-Personal-account closed-testing participation or duration requirements.

## Keep and transfer your progress

Reading data is saved inside the app. Android automatic backup and device-transfer extraction
are disabled for this package. Uninstalling or clearing app data removes that private storage.
Do not rely on an Android device backup to recover it.

Use **Backup & settings** to export JSON, including progress and notes, and restore it on another
device. A reading-data restore replaces the destination's reading data rather than merging it;
that individual backup does not include settings.

With OneDrive backup turned on for the app, Recap Page checks for different progress at launch,
after returning and after sign-in. You choose which device's progress to use; the app never merges
copies. Before loading, it keeps a separate cloud copy when this device has data or settings to
preserve or an earlier kept copy, as well as the existing local recovery copy.
**Go back to what was on this device before** offers
the latest kept cloud copy.
The app aims to keep the newest three recorded copies for this device and connection; other unconfirmed
or earlier copies may remain in their cloud folders.

Export opens Android's file picker. Choose a folder **on the device**, such as Downloads, to
keep the file local. Recap Page requests local storage, but document providers control which
locations they offer. Choosing a cloud location can upload the file through that provider.
Recap Page has no upload service of its own.

Export reports success only after Android confirms the write. Do not count a cancelled or failed
picker as a saved recovery copy. If the app closes while the picker is open, reopen it, repeat
the export and check the file before relying on it.

### Future prototype-to-official transfer

This planned transfer does not authorize an official build or installation.
A different application ID has separate private storage, even at the same WebView address.
Nothing copies automatically, and native cross-package transfer has not been verified.

1. Keep the prototype installed. Export JSON to a local folder, check that the file exists and
   is readable, and retain that untouched backup.
2. Only after the release hold is cleared and an official package is approved, install it
   alongside the prototype. If the destination already holds progress, export and check its
   own backup before restoring: restore replaces reading data rather than merging it.
3. Restore deliberately into the official app and compare lists, notes, read markers,
   availability overrides and deferrals. Reapply device-specific settings separately.
4. Keep the old installation and backup until the restored data has been verified. If export,
   restore or verification fails or is uncertain, stop; do not uninstall either app or clear its
   data. The only copy of progress must never depend on an unverified transfer.

## Desktop and Android verification

Run the ordinary repository checks:

```text
npm run lint
npm test
npm run anchors
```

`npm run android:browser` checks generated Android web assets in installed Edge at 360x800,
412x915 and 800x360: type size, touch targets, page overflow, navigation, reading, restart
persistence, export completion/cancellation, themes and dialog Back behavior. Its native-message
transport is a test double, not an Android runtime.

At each of its sizes, every mode first checks the navigation control and the brand mark, and Home's
masthead where the mode starts on Home. A mode whose fixture saves an active Reading List starts on
that list, because the app resumes one at launch, so it checks instead that resuming the list is the
only reason Home is hidden.

`npm run android:browser -- --only=launcher --viewport=412x915` checks the generated launcher's
empty-result, invalid-identifier and offline explanations, browser escape, safe title rendering
and unchanged reading state. After a failed lookup, the only other visible link must be the
same-origin **Back to Recap Page** route to Home. It uses fabricated responses and never opens a
real Marvel app.

`npm run android:browser -- --only=mobile-ui` checks reported phone layout defects using the
bundled recommendation, full catalog and Hickman minimal guide. Alongside the three viewport
sizes above, it adds a 1280x900 window and a 360x800 case with 130% text tokens.
It checks recommendation geometry, touch and keyboard focus, parent links, filter scrolling,
list-sheet dismissal and editor handoff, and that the list sheet shows every command at once, one
tap each, with Mark as completed first and Remove from library last, each set apart, and closes on
Escape from any of them. Once a list is marked as completed, Enjoyed and Did not enjoy must draw
their names beside their icons at every size it checks, the wide one included, because each is a
touch screen.
Text-token stress tests browser layout, not Android's
native font scaling. Use `--viewport=360x800` to isolate the normal-text case while iterating.

`npm run android:browser -- --only=phone-header` checks the narrow header, footer and Home heading
at 320x740 with 200% text tokens, 360x800, 390x844, 412x915, 800x360 with and without 200% text
tokens, 880x900 and 881x900, plus the shared desktop entry at 1280x900 and 390x844. On a narrow
screen, Home's one heading must be the masthead's text with its skew, its stroke painted under the
fill and its offset shadow, as one centered line at the top of Home at 6.5% of the screen's shorter
side, inside the screen and clear of What's new and the content below. WebView multiplies every font
size by the system font scale, so the 200% cases double the wordmark as well. The 360x800 case also
checks forced colors, and wider windows must keep the full masthead and its tagline. Edge draws the
masthead's Impact, which is narrower than Android's fallback and has no overlapping letter outlines
for the stroke to trace, so these are not proof of how a phone draws it. On a narrow screen More shows
its label as the bar's other destinations do (#909), and must open a modal sheet standing on the bar
over More that lists only what the bar does not, and Escape and Android Back must close it with focus
back on More and the address unchanged.

Install `puppeteer-core` **outside** the repository, as for the existing browser suite.
If it or Edge is outside the usual development locations, set `MRT_PUPPETEER` to its absolute
entry file and `MRT_EDGE` to the browser executable. Optionally set `MRT_ANDROID_SCREENSHOTS`
to an output directory for fixture-only screenshots.

`npm run android:browser -- --only=series-readability` checks series results at 320x740,
360x800, 412x915 and 360x800 with 150% and 200% text tokens, plus the shared desktop entry at
1280x900. Before searching, it checks that the Find a series and Browse a creator fields and their
buttons stay inside the screen, which with 200% text they did not until #871.
It measures word line rectangles, unclipped titles, action hit areas and emergency wrapping on
an unrelated user-content control. Synthetic fixtures check result order, counts, and that
browsing a series saves nothing until its selected comics are saved, without live API or cover
requests. Use `--viewport=320x740`, `--viewport=360x800@1.5` or `--viewport=360x800@2` for a
focused pre-fix check. This is desktop Edge CSS text stress, not native fontScale, physical-phone,
TalkBack, keyboard or safe-area certification.

`npm run android:browser -- --only=note-readability` checks ordinary issue-note prose, a
36-character reference and a long URL at 320, 360 and 412 CSS px, both at normal and 150%
text-token sizes, plus the actual desktop entry at 1280x900. On Android it requires every text
rectangle to fit both the note and its nearest clipping ancestor, not just the page width.
It also checks natural word wrapping, exact note strings, unchanged saved state and real backup
payloads using isolated synthetic data with no external requests. Use `--viewport=360x800` for
the focused pre-fix reproduction. This is an Edge layout check,
not native fontScale, TalkBack, IME or physical-device evidence.

`npm run android:browser -- --only=marvel-ages-target` measures the Modern Age browse-all
action at 320, 360 and 412 CSS px with normal and 150% text tokens, plus the actual shared
desktop entry at 1280x900. It requires a 48x48px Android hit area, whole unclipped label words,
unchanged text size and padding, keyboard and touch navigation, and destination focus.
Desktop keeps its 44px height and horizontal heading layout. Use `--viewport=360x800`
for the focused pre-fix reproduction. The bundled catalog and isolated state run without
live API or cover requests; text-token stress is not native Android fontScale or device proof.

`npm run android:browser -- --only=catalog-cards` checks the real catalog renderer in generated
Android assets and the shared desktop entry. Its fixed 16-case matrix covers 320/360/412px,
both themes, 150/200% text-token stress, landscape and desktop, plus 700/701px boundary
measurements. It measures full-width prose, timeline markers, complete credits and gap text,
meaningful accessibility order, Preview/Add and filter/sort compatibility. Its 320px 200% case
also checks that the Genres dropdowns and MCU Prep and Young readers search fields fit at 320 and
360px. Its 360px 150%
case also checks that Preview offers no offline copy and says nothing about one, because the
Android app runs no service worker (#928). Cover geometry
uses an original local test image, never publisher artwork. Use `--case=M02` for one case;
`MRT_CATALOG_EVIDENCE` stores measurements. Existing decorative accessibility exposure
([#638](https://github.com/raymond-nassar/recap-page/issues/638)) is retained rather than
presented as a clean accessibility result. These are Edge web checks,
not physical Android, native fontScale or TalkBack acceptance.

`npm run android:browser -- --only=alignment` checks where watched elements sit in eight profiles:
320x740, 360x800, 412x915 and 800x360, 360x800 with 150% and 320x740 with 200% text tokens, and the
1280x900 Android and desktop entries. It covers Home's heading and category cards, navigation, the
reading hero, the list and spotlight sheets, the manual-entry form, settings and About, and requires
whole unclipped words. Each run writes evidence to the new directory named by
`MRT_ALIGNMENT_OUTPUT`. With `--alignment-baseline` it records only; without it, it also compares
with the evidence in `MRT_ALIGNMENT_BASELINE`, requiring unchanged text, fonts and page bounds,
every watched box within 1px (exactly, on About) and Home's group centered. CI's UI owners job takes
that baseline from the same tree, so its gate checks fit rather than movement; on pull requests, a
record that never fails lists each element that moved against the base.

`npm run android:browser -- --only=done-hint` checks that no visual hint covers the **Mark read** result
in the reading view at 412x915 and 360x800 with 200% text tokens, and at 360x800, 412x915 and
800x360. It taps **Mark read** and Undo as a finger would, refuses one save to reach Try again, and raises
the button's hint by keyboard focus with the button near the top of the screen, where the only room left for
it is over the result. A first case without a result requires the hint to still show below the button.
In the four portrait profiles it then raises each one's hint by
keyboard focus at its natural place and near the top. It checks that neither hint covers the other
button, and that a tap on the edge of either button nearest the other lands on that button.
Home is not visited because no hint shows there on a phone. Use `--viewport=412x915@2` for the
reported case. These are Edge web checks, not native fontScale or TalkBack acceptance.

`npm run android:browser -- --only=completion-focus` holds a completion-history save open from the
page at 412x915 and 800x360, by keyboard and by tap, and checks where focus is. On a narrow screen
with comics queued, Complete lives in the Reading List options sheet, which closes as Complete is pressed
and gives focus to Reading List options. So focus stays on Reading List options while Complete saves and after
another tab's write refuses it, and moves to Reopen when the save succeeds. Reopen keeps focus while
it saves and after a refusal. When it succeeds the reading view's heading takes focus, because
Complete is in the closed sheet. No rendered frame may find focus on the page. These are Edge web
checks, not native TalkBack acceptance.

`npm run android:browser -- --only=long-list-name` opens the More sheet on a Reading List whose
name is 79 characters long, at 360x800, 412x915, 320x740 and 800x360, and at 360x800 and 412x915
with 200% text tokens. It applies the usual text size, page overflow and touch target checks with
the sheet open, then checks that the sheet and every link and button in it fit the screen. The name
must stay inside its row with its full text kept: cut short with an ellipsis at every phone width,
and whole in landscape, where it fits. These are Edge web checks, not native fontScale or TalkBack
acceptance.

`npm run android:browser -- --only=confirmations` asks the reading-data restore, Undo, saved-copy
and erase questions at 360x800, 800x360 and 320x740 with 200% text tokens, at 360x800 and 800x360,
and at the shared desktop entry at 1280x900. Each must open at its title and the start of what it
says, with Cancel focused, Cancel and the answer both in view and reachable by a tap, and the end of
the question readable above them once scrolled to (#849). Only the erase answer, which keeps nothing
to go back to, wears the danger look (#830). With doubled text the restore question must
actually overflow its dialog, so the case is exercised rather than passed by a question that fits.
On short landscape screens a question-sized dialog widens so its answers share one row. The walk
restores, undoes and declines the saved copy, and must leave the reading data as it found it. With
the list then completed, it opens the dialogs that share the questions' shell the way a phone reader
reaches them: the rating from an issue's details, the list feedback note, the personal checklist
from Reading List options, and House of M's Preview from the catalog. Each must open at its start with its
title clear of what it holds and its focus inside, hold its answers in view with its scroll padded
clear of them, and keep every control Tab reaches clear of them. Preview, whose only Close is in its
head, must hold that head in view to the end of its list as well. On Android, Preview must offer no
offline copy and say nothing about one, because the Android app runs no service worker, while the
desktop entry keeps its offline action and status line (#928). Each must also be the one thing
that scrolls and read to its end above its answers (#830). With doubled text on a phone the
checklist must overflow. Each closes with Android Back, or Escape at the desktop entry. These are
Edge web checks, not native fontScale or TalkBack acceptance.

`npm run android:browser -- --only=selection-bar` checks Search's selection bar on a 50-comic
issue search at 360x800, 412x915 and 800x360, each with and without 200% text tokens, in both
themes. It taps a comic far down the list, then checks at five scroll positions that Save selected
comics and Clear selection stay in view, tappable and above the bottom navigation bar whenever that
bar shows. Both keep 48px targets with every word whole. It then taps Save selected comics and the
list name field. The keyboard is modeled by shortening the viewport while the field has focus,
because the app's activity resizes for it. With the keyboard open, the field must stay in view
inside the bar and the bar within its height cap. These are Edge web checks, not a real keyboard,
native fontScale or TalkBack acceptance.

`npm run android:browser -- --only=save-notice` opens a Reading List on a first visit, while the
one-time note that saving is automatic still shows, at 360x800 in light, 412x915 in dark with cover
art on, 800x360, 360x800 with 200% text tokens, and the shared desktop entry at 1280x900. The note
must follow the reading card, so **Open in Marvel app** is fully above the bottom bar in the two portrait sizes, where
the note used to put it under the bar. Tab must reach the note's Backup & settings link clear of the
bar, and the first **Mark read** must retire the note without moving the card. These are Edge web checks, not
a real keyboard, native fontScale or TalkBack acceptance.

`npm run android:browser -- --only=home-continue` opens Home from the bottom bar with a Reading List
under way, as a reader leaving it does, at 360x800, 412x915 in dark with cover art on, 320x740,
800x600, 800x360, 732x412 in dark with cover art on, 640x360, 800x360 with a list name on two lines,
800x360 and 360x800 with 200% text tokens, and the shared desktop entry at 1280x900. Wherever the
card fits, Continue reading's **Open in Marvel app** must be fully above the bottom bar and **Mark read** must start above it,
each taking a tap there. The **Mark read** result must then show in full just above the bottom bar, clear of
both buttons, moving nothing except at 320x740, where the page scrolls just enough to keep **Mark read** 8px
clear of it. Tab on from **Mark read** must land clear of the result, which gives way while More is open, and
a tap on Undo where it shows must put the comic back. The desktop entry keeps the result inline. On a
short landscape screen What's new must share the centered wordmark's row and open in place, its
panel inside the screen and above the bar, with Close and Android Back returning focus to it; a
taller screen keeps it on its own row. Tab must bring both buttons into view clear of the bar in
every case. The two-line name, 640px and 200% text cases report where **Open in Marvel app** ends as measured limits.
These are Edge web checks, not a real keyboard, native fontScale or TalkBack acceptance.

`npm run android:browser -- --only=progress-glance` opens a Reading List with 3 of its 69 comics read
at 360x800, 412x915 in dark with cover art on, 800x360 in dark, and 360x800 and 412x915 with 200%
text tokens, then goes Home. On the reading card and on Continue reading, the read figure must be set
larger than its words, the slim bar under it filled to exactly 3 of 69, and both inside their card.
The figure must clear 4.5:1 and the bar's fill and outline 3:1 against the pixels painted behind
them. Each screen must read its progress out once, from the header on the reading screen and from the
count on Home, with no progress bar of its own. **Open in Marvel app** must stay fully above the bottom bar on the
reading screen in the two portrait sizes and on Home there and at 800x360. These are Edge web checks,
not native fontScale or TalkBack acceptance.

## Native emulator checks without a local emulator

The optional **native_mode=debug** selection in **CI** runs the APK in a full
Android 16/API-36 x86_64 phone image on a GitHub-hosted Ubuntu runner. Use this supported pre-phone
path on a Windows ARM computer. It does not install a local emulator or change ordinary push and
pull-request checks. The default `native_mode=none` runs no native checks.

After pushing a feature branch containing the Android tests, dispatch it explicitly:

```text
gh workflow run CI --ref YOUR_BRANCH -f native_mode=debug
```

The job runs six native scenarios and a separate seed/force-stop/restart probe. First, it changes
only the native connection marker in a temporary build and requires the targeted save test to
fail. It restores the source before running the real suite. Missing or skipped tests, incomplete
runs and failures cannot pass.

The same build also runs `cloudTest`, the OneDrive and Google Drive account rules, on the desktop
JVM against a scripted network, so it needs no device and makes no network request. The release
candidate runs it too, and each Gradle invocation runs it under a three-minute task deadline.

The emulator uses real WebView and DocumentsUI for app and picker interactions. External traffic
is blocked; fabricated reading state and an in-device loopback fixture supply data. A test-only
provider checks exact-byte restore and write refusal. Reader destinations are checked through
intercepted Android intents without signing into Marvel or rendering comics.
These test doubles keep the production navigation policy and native message port. The reader
test uses the real popup client and synthetic metadata, rejecting any Bifrost request.

Tap proof keeps real touchscreen injection and trusted pointer/click, target/focus and
no-context-menu checks. A temporary non-consuming public touch listener measures DOWN/UP
delivery to the WebView with monotonic uptime, separately from preparation and injection-call
time. The platform long-press threshold is unchanged; missing, cancelled, duplicate or non-touch
delivery cannot count as a short gesture. The listener is removed on every exit. This measures
delivered automated input, not physical-finger duration, and still needs native execution.
See [the public listener contract](https://developer.android.com/reference/android/view/View.OnTouchListener),
read on 2026-09-30.

The reader scenario registers test-only browser and domain-handler activities. On the isolated
emulator, it temporarily makes Chrome the default browser and approves the synthetic handler for
the reader domain. Hostless discovery must still find both browsers and exclude the domain-only
activity. The scenario then clears the default. Android restores a fallback holder when exactly
one browser, or exactly one system browser, qualifies, so the cleared role may come back at once.
With no holder it checks picker cancellation, then restores Chrome; with a restored holder it
requires that holder to be the vetted default. Either way it checks direct default-browser
handoff without another picker, before and after the cutoff.
An empty vetted list or one missing the preferred package must not select a default.
Teardown restores browser-role and domain settings, even after a failed assertion.
These fixture activities are absent from the app APK.

Reader links use the device's default browser only after matching it against that hostless,
filtered browser list. The exact comic URL is then sent to the browser's explicit package,
not resolved against domain-app preferences. With no verified default, a single installed browser
opens directly; multiple browsers retain the picker. A failed launch leaves the launcher usable
with a visible failure rather than trying an unrelated app.

The job keeps test results, synthetic screenshots and emulator/WebView versions in a seven-day
Actions artifact. An installable APK is included only after all positive checks pass, never the
deliberately broken negative-control build. Source and synthetic evidence go to this repository's
GitHub runner, not your saved reading data. This is test infrastructure, not an app cloud service.
The emulator is installed from a fixed, SHA-256-verified archive rather than SDK Manager's moving
stable package. Update the pinned archive, checksum and emulator/image revision checks in
`scripts/android-emulator-ci.sh` deliberately. Candidate qualification uses the workflow's native
runner and checker while keeping application builds in the exact source checkout.

AndroidX ships in the app through Play services; the explicit instrumentation-test dependencies
remain in the separate test APK. Emulator results do not complete the physical-device checklist below.

### Observed emulator result

The historical result below predates the DRN app-link integration. It does not establish the
new package-scoped handoff or browser-selection behavior; those require a fresh native run and
physical-device acceptance.

The [2026-09-26 post-review native CI run](https://github.com/raymond-nassar/recap-page/actions/runs/36278075103)
passed on source revision `1ac382df149a52172fd53558ebf113492323a407`.
It used Android 16/API 36, the full Google APIs x86_64 image revision 7, Android Emulator 37.1.11,
and the image's bundled WebView 133.0.6943.137. This is not a claim about the newest WebView or the
Pixel 10 Pro's installed software.

| Native scenario | Observed result |
|---|---|
| Startup and local progress | Bundled app/catalog loaded offline; synthetic list, read marker and note survived reload. |
| Real system picker | DocumentsUI saved a JSON backup; cancellation created no file or progress change. |
| Provider round trip and refusal | The real native bridge preserved 1,584 UTF-8 bytes, restored the fixture through the WebView file callback, and reported an injected write refusal without damaging it. A separate 2,097,164-byte export also passed exact-byte read-back. |
| Reader popup | A real touch opened the local launcher, its opener was null, the bridge asset was refused, and the expected official URL reached an intercepted Android intent. No external reader page was rendered. |
| Back and recreation | Back cancelled the dialog, closed navigation and returned through history; Activity recreation retained the view, list context and progress. |
| Fonts, rotation and keyboard | Normal and 130% text, portrait/landscape and an open keyboard kept measured controls at least 48 CSS pixels and produced no horizontal page overflow. |

All six methods passed with no skips. A separate seed, host force-stop and restart probe also
passed without clearing app data. Deliberately breaking only the native connection marker failed
the intended save-completion assertion before the unmodified suite ran. The ordinary Node 20
and Node 24 jobs each passed 2,223 tests, alongside lint and repository gates.

Independent review corrections isolate Android 13 Back types from the Activity loaded on older
versions and close failed message ports before another export can use them. The larger export
probe exercises the actual WebView message path; it does not establish a universal device capacity.

The exact emulator-tested debug APK has SHA-256
`50e26ac8e72679296a4571730da2dee23904fd8950059d82b9b3e0bc862fcb5e`.
Actions debug signing is disposable and differs from local debug signing. Export a backup before
switching installation sources; Android may require uninstalling a differently signed prototype.
Large-export capacity, process death while a picker is open, other Android versions and physical
Pixel/Marvel subscription behavior are not established by this run.

## Required real-device acceptance

Record the phone model, Android/API version, Android System WebView package/version, app build,
and results. The intended owner test device is a Pixel 10 Pro. These checks remain pending until
somebody performs them on a physical device:

- [ ] Install, cold-start offline, browse bundled lists and retain progress after fully closing
  and reopening the app.
- [ ] Add a list, mark and defer issues, edit notes, search/add comics, change availability
  overrides, and confirm all existing actions remain reachable.
- [ ] Before the cutoff, open a known reader link and one needing metadata lookup. Confirm separate launches,
  no opener access to the tracker, no Bifrost request or Marvel Unlimited app dispatch, visible lookup/launch
  failures, and no remote document rendered inside the app's WebViews.
- [ ] With a real subscription, confirm the correct comic opens and returning to Recap Page
  keeps the current reading place. Check **Open in browser** after a cancelled browser choice;
  confirm an installed browser, not a domain app-link handler, receives the exact comic.
- [ ] With two browsers installed and a default selected, open Avengers (2012) #8 and #9.
  Confirm the default browser opens without Recap Page's picker, including when a different app
  handles reader-domain links. Change the default and repeat. Android normally restores a default
  browser when one is cleared, and the Default apps screen may offer no None option, so the no-default
  picker may be unreachable on a device. If the picker does appear, cancel it and retry from
  **Open in browser**; if not, record that it could not be reached. Record actual comic
  rendering separately from handoff.
- [ ] Inject both sides of local December 7 in tests. After cutoff, confirm the general Marvel
  Comics website, no metadata lookup and an honest no-single-comic label.
- [ ] With no browser or a failed browser launch, confirm a visible failure and working retry.
  Do not uninstall an app holding important data merely for this check.
- [ ] Save JSON, personal Markdown, order-only Markdown and an unreadable-data copy; inspect
  the files. Cancel a picker and exercise a failed write. Neither may be reported as saved.
- [ ] Restore valid JSON, refuse oversized/invalid JSON, and use Undo last restore. Check that
  cancellation and failed recovery exports never authorize discarding the only unreadable copy.
- [ ] Rotate, background, and terminate the process while a picker is open. Reopen and confirm
  progress survives and an interrupted picker does not claim success.
- [ ] Back cancels a dialog, closes navigation, follows reading history, then leaves the app.
- [ ] Check portrait and landscape, light and dark themes, larger system fonts, display cutouts,
  gesture and three-button navigation, and fields near the bottom with the keyboard open.
- [ ] Recheck the Galaxy S26 reports: focused Home starting choices, compact parent links,
  no heading rectangle after touch navigation, scrollable filters, and Reading List options with working
  editors, exports, cancellation and Back.
- [ ] Confirm the installed package's backup/transfer exclusions and document-provider behavior.

Do not mark this checklist complete using resized-browser screenshots or a successful build alone.

## Protected testing publication

The separate [Google Play testing publisher](GOOGLE_PLAY_PUBLISHING.md) validates the retained
signed and sealed candidate before a manual, owner-approved testing operation. It uses keyless
authentication, never rebuilds the bundle, and does not grant production access or establish
physical-device acceptance. Publishing from this workflow is distinct from candidate preparation
and from distributing a compatible Play-signed APK through GitHub.

## Updating the Android build tools

An Android Gradle plugin update also needs reviewed checksums in
`packaging/android/gradle/verification-metadata.xml`. Generate candidate checksums with
Gradle's `--write-verification-metadata sha256` option, verify new artifacts against the
configured official repositories, and keep AAPT2 checksums for Linux, macOS and Windows.
Then repeat the relevant build tasks without that option so normal strict verification runs.
The packaging contract test checks that the configured plugin and all three AAPT2 hosts are
represented; it does not establish that a newly added checksum is trustworthy.

Run the Java checks together with `policyTest cloudTest`, as in the development command above.
Those checks have Java entry points rather than JUnit tests; `testDebugUnitTest` is not their
runner. A dependency-maintenance check does not authorize a release build or distribution.

## Backup startup check

The Android page starts listening for the app's connection before it waits for saved comic
details. Android offers that connection once per page, and both cloud backup and file exports
use it. The shared app still waits for saved details before using them.

Run `node scripts/browser-android-cloud.mjs` to check that a single simulated connection reaches
the page even during delayed startup. The check covers OneDrive status and a canceled file
export without calling Microsoft. For an Android update, also verify with a real phone that
already has saved comic details and OneDrive backup enabled: open Backup & settings, confirm
the card is shown and a backup completes, then open and cancel a local export.
