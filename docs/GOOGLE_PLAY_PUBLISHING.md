# Protected Google Play testing publication

The **Google Play testing release** workflow operates on an already qualified, signed and
sealed Android App Bundle. It never builds, signs, allocates a code, creates a Play app,
changes account permissions or publishes from a push, tag, merge or GitHub release event.
It rejects production tracks. Production eligibility and permission remain separate owner decisions.

This is maintainer tooling only. Readers still need no Recap Page account, and this tooling never
uploads their progress, notes or backups. The publisher does not change the app's storage origin,
schema or runtime dependencies.

## Prerequisites

Follow the [coordinated release policy](RELEASING.md) and
[protected Android candidate procedure](ANDROID.md#protected-app-bundle-candidates).
Before a publishing operation:

1. Merge the reviewed publisher workflow into the default branch. GitHub cannot dispatch a new
   manual workflow before it exists there.
2. Select the exact merged application source. Merge its monotonic Android code reservation,
   run the separately approved candidate producer, retain its four-file packet, then merge
   the exact proposed seal without replacing later reservations.
3. Keep the packet's producing run and immutable GitHub artifact available. The publisher
   verifies their identities, successful first-attempt Candidate provenance and archive digest.
   A locally assembled JSON report, rehearsal or development APK is not a substitute.
4. Complete the owner's Play account, app-content, rights, service-use, privacy, signing,
   device and applicable testing requirements. The API requires an existing app with an initial
   Console upload and cannot perform required legal consents.
5. Confirm that there is no concurrent publisher and no pending Play Console work, including
   changes already ready to send for review. Console changes can discard an API edit, and an
   API commit can also submit pre-existing Console changes ready for review. The workflow
   serializes only its own runs; it cannot verify or promise isolation from that Console work.

The retained producer report is deliberately limited: synthetic native coverage is not physical
device, production signer, API 26 runtime or upgrade acceptance. An accepted API commit is not
proof that a release is available to users.

For 4.3.0, the owner must remove the existing About screenshot and submit the approved Data safety
answers before the OneDrive-enabled closed-testing build is available. The owner separately
chooses when to publish the approved listing text and approves each Console and publication step.
Wait for Console changes to finish review and publication before the protected uploader starts;
its API commit cannot isolate itself from other pending Console work.

Before distributing any Android release containing `play-services-auth`, the owner must establish
what it collects through Play Data safety review and make any required Data safety update. This gate
applies even when Google Drive is disabled, because the library still ships in the app. The review
and distribution remain owner-controlled; collection or non-collection has not been established.
If the review finds analytics or telemetry, stop distribution for an owner decision about the existing
privacy promise. A Data safety disclosure alone does not approve data collection that promise declines.
See [the recorded release gate](https://github.com/raymond-nassar/recap-page/issues/810#issuecomment-6570886568).
On 3 November 2026 the owner accepted that review for builds with Google Drive off, where the
component ships but never starts, so the Data safety answers stay as approved for 4.3.0. Turning
Google Drive on needs a new review
([recorded on #810](https://github.com/raymond-nassar/recap-page/issues/810#issuecomment-6622053492)).

## Keyless authentication and protection

The owner creates and independently verifies the **existing** GitHub environment
`google-play-publishing` before using a protected mode. Do not let dispatch create an
unprotected environment implicitly.

Required protection:

- Only the exact `main` branch may deploy; no tag or wildcard policy.
- A directly listed human reviewer must approve the exact run.
- Administrator bypass is disabled.
- Same-owner manual approval follows the existing signing policy; an agent must not approve
  on the owner's behalf.

Use a dedicated Google Cloud service account with GitHub OIDC Workload Identity Federation.
Restrict its provider to the immutable repository and owner IDs, `refs/heads/main`, the exact
`.github/workflows/google-play-release.yml` workflow, the protected environment subject and
`workflow_dispatch`. Bind only `roles/iam.workloadIdentityUser` on that service account.
Do not give the workflow project Owner or Editor.

The publishing job uses the protected environment at job scope. GitHub's default `sub` therefore
identifies the environment, not the branch; use the separate `ref` claim to restrict the branch.
The provider condition should match the immutable `repository_id` and `repository_owner_id`,
`ref == 'refs/heads/main'`, the exact `workflow_ref` ending in
`raymond-nassar/recap-page/.github/workflows/google-play-release.yml@refs/heads/main`,
`environment == 'google-play-publishing'`, and `event_name == 'workflow_dispatch'`. Do not require
a branch-shaped `sub` for this job. GitHub can use immutable IDs in `sub` too, so do not assume a
fixed subject format. See GitHub's [OIDC claim reference](https://docs.github.com/en/actions/reference/security/oidc),
retrieved 2026-10-05.

If authentication fails with `The given credential is rejected by the attribute condition`, packet
validation and GitHub approval have already passed, but the Google provider rejected the OIDC
claims. Inspect its attribute mapping and condition, then compare them with the claims above. Correct
the provider configuration without removing any of these restrictions; changing the workflow cannot
correct a condition stored in Google Cloud.

Invite the account in Play Console for **Recap Page only**:

- View app information (read-only), including any implied app-quality read permission.
- Release apps to testing tracks.

Do not add Play Admin, financial, user-management, tester-management, listing or production
permissions for this workflow.

Configure these nonsecret environment variables:

| Variable | Value |
|---|---|
| `GOOGLE_PLAY_WORKLOAD_IDENTITY_PROVIDER` | Full `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER` resource |
| `GOOGLE_PLAY_SERVICE_ACCOUNT` | Dedicated app-scoped service-account email |
| `ANDROID_UPLOAD_CERT_SHA256` | The same independently approved public upload-certificate fingerprint used by the candidate producer |

Project numbers and IDs are different. Google provider resource names use the numeric project
number; `gcloud` commands that require a project ID must receive the actual ID, not a display name.
Inspect existing resources before repeating a partial setup. Run multi-command setup in a file
or child shell so fail-fast handling does not close an interactive terminal.

The pinned Google-maintained auth action creates a 15-minute access token with only the
`androidpublisher` OAuth scope. Credential-file generation and environment export are disabled.
There is no service-account JSON key, password or long-lived Google token in this workflow.
Keep account-private configuration out of public Issues and release records.

## Modes and normal inputs

Dispatch from `main`, once per intended operation. Reruns are refused.

| Mode | Google access and effect |
|---|---|
| `Validate` (default) | Reads GitHub provenance and validates the packet, source, ledger and actual AAB signature. No Google credentials or Play API calls. |
| `Inspect` | Requires protected approval. Creates one working edit and reads tracks, bundles and APKs. Does not upload, change releases, validate/commit or delete the edit. |
| `Publish` | Requires protected approval. Uploads the exact retained AAB once, verifies returned code/hash, sets the approved testing target, checks all tracks and commits once. |
| `Promote` | Requires protected approval. Reuses a matching code/hash already present in Play; never uploads or rebuilds the bundle. |

The normal new-version operation supplies three values:

| Input | Normal Publish value |
|---|---|
| `mode` | `Publish` |
| `candidate_run_id` | One successful Candidate run ID, or its exact `https://github.com/raymond-nassar/recap-page/actions/runs/RUN_ID` URL |
| `track` | The actual existing testing track identifier, not a guessed alias |

No input carries release notes. They come only from the approved store text,
`docs/releases/<version>-store.json`, read at the executing workflow commit for the verified
application version. The text must pass the store-file check and fit Play's 500-character limit,
counted by the larger of code points and UTF-16 units. Text that does not fit stops the run before
any Google access; nothing is truncated. A text changed after approval stops the approved job too.

The publisher derives the exact packet artifact, source, code and public signer from that
named successful main/direct/first-attempt producer, its original verified packet and the
sealed ledger at the executing workflow revision. It does not choose the latest artifact.
Discovery requires one canonical Candidate packet in a complete list of at most 100 artifacts;
missing, duplicate, ambiguous, truncated, expired or wrong-producer evidence fails. An expired
competing packet cannot be ignored to make selection unique. Current main is checked for intact
history and seals, not used to retarget the approved source.

The approved notes generate the release name `Recap Page PRODUCT_VERSION` from the verified application
source, its one resolved version code, status `completed` and language `en-US`. The visible
`track_state_policy` defaults to `automatic`, which selects `capture-current-simple` for this
normal path. It captures and checks the actual simple target state inside the approved Publish
edit. A separate Inspect or Validate run is not required.

`Validate` needs only its mode and named producer for packet checks. Adding a track previews the
same normalized operation, with the approved notes, without Google access. `Inspect` is optional
discovery or reconciliation: after approval it returns actual non-production track identifiers,
current digests and code high-water. Do not assume an `internal` alias. Inspection creates an
edit, so coordinate it with Console work too.

## Advanced compatible inputs

The optional identity fields `source_sha`, `ledger_sha`, `artifact_id`, `version_code` and
`upload_cert_sha256` must be supplied together or all omitted. Complete old callers retain their
explicit artifact lookup and existing ledger ancestry checks; every pin must match independent
packet, source, seal, approval and signature evidence. These fields remain visible, but are not
needed for normal publication. They are identifiers, not credentials.

The release is always the one generated from the approved notes: status `completed`, language
`en-US`, the one candidate code. The custom name, draft status, retained codes and multiple
languages the removed `release_json` input once allowed are no longer offered, because each was a
typed release form. `expected_track_sha256` supplies the exact previous target digest when an
explicit pin is required.

| Release intent | State policy |
|---|---|
| Candidate-only Validate or Inspect, with no track or digest | Neutral `automatic` resolves to no transaction policy; explicit transaction policies are rejected. |
| Publish or Validate preview with a track and no digest | `automatic` resolves to `capture-current-simple`, with either derived or complete identity pins. |
| A track and a valid digest | `automatic` resolves to `explicit-pin`. |
| Explicit `capture-current-simple` plus any digest | Rejected as conflicting intent. |
| Promote | A valid digest and `explicit-pin` are required; `automatic` with a digest resolves to that policy. Capture is never allowed. |

An explicit pin must still match the actual target when the edit begins. Identity lookup form
does not change release-state policy. Inspect accepts neither a track intent nor a digest.

The candidate code must appear exactly once; any other retained code must already
belong to the selected target track. This is an explicit replacement, not an inferred merge.
Multiple active releases, rollouts, country targeting or non-default update priority require
operator reconciliation rather than a guessed transformation.

Review the preflight's exact source, artifact hash, signer, track, resolved state policy and requested release
before approving. After approval, the workflow downloads and verifies the packet again,
requires the unchanged binding/policy and checks the actual current-run human approval before
obtaining a Google token. It rechecks protection and the current sealed ledger immediately
before the operation.

Track digests ignore object-key order, version-code set order, note-language order and an
explicit default update priority of zero. They do not trim copy, guess retained codes, drop
unknown fields or erase non-default rollout/targeting intent. Google leaves an empty list out of
its responses, so a release it sends without version codes, such as a draft started in the
Console with no bundle, is read as having none.

## Transaction and outcomes

The publisher sends no listing change and verifies that every non-target track remains unchanged
in its edit. It checks the selected target, rejects reused/out-of-order upload codes across all
tracks, bundles and APKs, compares the upload's returned SHA-256 and code, reads back all tracks,
and server-validates before committing.

Capture permits only an empty target or one draft/completed release without rollout, country
targeting or non-default priority. An unfinished Console draft on the target counts as that one
release and is replaced; beside another release it is refused. Before upload, the durable receipt
records the resolved policy, strict normalized actual target, its digest and the desired target.
Failure to persist that evidence stops upload. The approved intent is not rewritten to insert a
newly captured digest. Explicit pinning retains exact digest equality and the same simple-track
restrictions.

Commit always sets `changesInReviewBehavior=ERROR_IF_IN_REVIEW`. Google's cancellation default
is not used. No failed request changes this flag automatically. This does not isolate the commit
from Console changes already ready for review. Do not publish with pending Console work or a
concurrent publisher, and do not interpret acknowledgement as immediate tester availability.

The retained `google-play-RUN_ID-ATTEMPT` artifact contains only a sanitized operation receipt,
not the token, account configuration, bundle, raw server response or full native logs.
Attempted stages are written before requests. Mutations are sent once without automatic retries.
When a strict read refuses a response, the receipt and the log name the object and the
unrecognized or missing keys, never their values, so a changed Google response can be judged
before the allowlist changes.

| Outcome | Meaning |
|---|---|
| Validation completed | Packet/source checks passed; Google access and user availability remain unverified. |
| `inspected-no-release-change` | Readback is available; the temporary edit is left uncommitted. |
| `submitted-publication-unverified` | Commit acknowledgement matched the edit. Review, managed publishing and actual user availability remain separate. |
| `blocked` | A prerequisite or known request rejection stopped the operation. Read its stage/code before deciding a next action. |
| `uncertain` | A mutating request may have reached Google without a trustworthy result. Inspect Console before any new dispatch or allocation. |

Do not rerun or rebuild merely because a job is red. Retain its edit/stage/code/hash facts.
The workflow does not delete edits, cancel another review, waive a first upload, change
managed-publishing settings or claim production delivery.

## Normal release operations

The reviewed reservation merge and exact seal merge remain separate. Normal Android delivery
still needs two human credential approvals: Candidate signing, then exact-packet Play publication.
There is no automatic ledger merge or privileged release broker.

| Normal supplied values or approvals | Previously | Now |
|---|---|---|
| Candidate inputs | 6 | 4: mode, reserved code, observed high-water and public evidence |
| Play Publish inputs | 10 | 3: mode, named Candidate and actual track; notes come from the approved store text |
| Native CI rehearsal inputs | 3 | 1: native mode |
| Routine Android environment approvals | 3, including separate Inspect | 2: signing and publishing |

Compatibility fields remain visible; these counts describe normal supplied values, not total
form fields. Separate Inspect remains available when actual track discovery or reconciliation
is needed. A manual Console fallback is an owner decision, not a failed workflow retry: first
reconcile any attempted upload/commit, then retain the exact sealed bytes, code and qualification.
Never rebuild, re-sign or silently replace the approved packet.

## GitHub Android downloads and production

The upload key is not Google's installed-app signing key. An upload-key-signed or disposable
test APK cannot be advertised as an update to a Play-installed app.

For a compatible GitHub download, obtain and independently qualify the Play-signed universal APK
for the exact uploaded code through the Console or supported generated-APK API. That operation,
its artifact record and distribution approval are separate from this uploader.

Production also requires app-specific eligibility, the applicable testing/access process,
owner product/privacy/device acceptance and a separately reviewed production-permission path.
Neither testing access nor a successful GitHub workflow grants those.

### Production promotion workflow

`.github/workflows/google-play-production.yml` promotes the exact bundle testers already received
to the production track. It never uploads or rebuilds, and its inputs are only `mode` and
`version`: no input can carry notes or descriptions. Dispatch it from `main`, once per intended operation.

The optional `docs/releases/<version>-store-descriptions.json` at the workflow commit has exactly
`version`, `locale`, `appStore` and `googlePlay`. Its version must match, its locale must be `en-us`,
and both descriptions must be nonempty, trimmed text of at most 4,000 characters, with no control
characters except line feeds. Invalid text stops the run, never truncates it. Without the file,
the live listing is left alone and no listing requests are sent. Validate says so explicitly, or
prints the exact Google Play description and includes its digest in the approval binding.

| Mode | Google access and effect |
|---|---|
| `Validate` (default) | No Google credentials. Checks the invocation, the newest sealed ledger record for the version, the approved store text and its 500-character Play limit, then prints the binding the owner approves. |
| `Inspect` | Requires the `google-play-production` approval. Opens one edit, reads tracks, bundles and any requested listing, runs every promotion check and deletes the edit. Changes nothing a reader can see. |
| `Publish` | Requires the same approval. Runs the same checks, sets production and any approved description, reads tracks and listings back in the edit, validates, commits once and reads them again in a fresh edit. |

Before anything changes, Play's own record must agree with the sealed ledger: one bundle for the
sealed code, with the sealed SHA-256; a completed testing release already carrying that code, every
testing release of it with notes equal to the approved text; and production holding nothing but one
simple completed release of a lower code. Anything else stops with a named code, and a more complex
production track needs reconciling in the Console first. An older seal for a version that was
rebuilt is refused rather than chosen.

The release goes to everyone at once, status `completed`, as the owner chose on 16 November 2026
([#1322](https://github.com/raymond-nassar/recap-page/issues/1322)). A staged rollout would be one
constant in the script. The commit uses `changesInReviewBehavior=ERROR_IF_IN_REVIEW`, so the same
rule about pending Console work applies as for testing.

The full description is app-wide listing text, not track release notes. Only this production edit
changes it; the testing publisher never does. With an approved description it requires exactly one
`en-US` listing with no case variants, PATCHes only `fullDescription` when it differs, then checks
every listing before validation and commit. English must equal its original fields except for the
approved description; every other language and the number of listings must be unchanged. The fresh
post-commit edit repeats that comparison. A mismatch before commit stops publication; a mismatch
after commit is reported as `committed-readback-unverified`, never as success.

The approved job rechecks the binding, the environment policy and the actual current-run approval
before it obtains a token. The credential is a separate Play service account with production
permission, bound by workload identity only to this environment and this workflow, through the
repository variables `GOOGLE_PLAY_PRODUCTION_WORKLOAD_IDENTITY_PROVIDER` and
`GOOGLE_PLAY_PRODUCTION_SERVICE_ACCOUNT`. Test-build approvals are delegated, so the testing account
never receives production permission. The `google-play-production` environment and that account are
owner setup; until both exist, Inspect and Publish stop before any Google access.

The retained `google-play-production-RUN_ID` receipt records production before and after,
any requested listing before and after, its approved text digest, the edit identities and the stage.
Mutations are sent once without retries.

| Outcome | Meaning |
|---|---|
| `inspected-no-release-change` | Every check passed; the edit was deleted. |
| `submitted-production-review-unverified` | Committed, and production read back as approved. Google's review and actual availability remain separate. |
| `committed-readback-unverified` | Commit acknowledged, but the fresh read back failed or differed. Read the Console before anything else. |
| `blocked` | A check or a known rejection stopped it before any change could have reached Play. |
| `uncertain` | A change may have reached Play without a trustworthy answer. Read the Console before any new dispatch. |

### Production release in Play Console

Managed publishing is off, so every change Google approves publishes on its own. Reconcile
**Publishing overview** before changing anything. Play cannot promote a release that was never
sent for review, so 4.3.0's production release was created from the same bundle with **Add from
library** and sent for review together with the closed-testing release; 4.2.0 used a full
production rollout. The overview should list only the intended changes; send them once. This is the
manual Console fallback described in [Normal release operations](#normal-release-operations).

## Deobfuscation file

The publisher makes no separate deobfuscation-file request. Release builds use R8 (#1672), and the
signed AAB carries its own mapping file, which Play reads from the bundle
([Play Console Help](https://support.google.com/googleplay/android-developer/answer/9848633), read on
2026-12-02). The bundle's SHA-256 therefore binds the mapping too. If Play Console still reports a
missing deobfuscation file for a bundle built this way, record it on #1672 before adding an upload.

## Approved 4.3.0 listing draft

The owner approved the text below on 2026-10-30 for #810 and #950. It is a repository draft,
not a live listing edit or an authorization to submit, upload or promote a release. Each operation
still needs separate owner approval. Headings retain the reviewed packet's labels.

### App name

Recap Page

### Short description

Track Marvel reading orders, with optional backup to your own OneDrive.

### Full description

Follow any Marvel story across series and pick up at your next unread comic. Recap Page gives you credited reading orders for events, eras and characters, with private progress, notes and ratings.

Mark comics read as you go, or mark a whole list read at once. Save everything to a backup file, or turn on automatic backup to your own OneDrive. OneDrive is optional and off until you choose it. Microsoft can read your backups, your account protects them, and the developer never receives them.

Comics are not included. Reading in Marvel Unlimited ends December 7, 2026. Until then, Read opens its web reader in your browser when a link is known. After that, Read opens the Marvel Comics website. Pasted Marvel Unlimited reader links are no longer accepted.

No Recap Page account, ads, analytics or telemetry. Covers and comic details load from Marvel and a community comics information service.

Reading orders credit Comic Book Herald and Comic Book Reading Orders where their guides supply the issues and order. This is an unofficial fan companion, not affiliated with or endorsed by Marvel or Disney.

### Privacy-policy URL

https://github.com/raymond-nassar/recap-page/blob/main/PRIVACY.md

### Release notes: proposed exact field

Back up automatically to your own OneDrive, or move devices with one backup file. Mark a whole list read at once. Explore the new Professor X spotlight and reading path. Marvel Unlimited reading ends December 7, 2026, and Read then opens the Marvel Comics website.

## Approved 4.3.0 Play Data safety selections

These answers and deletion instructions were approved with the listing text. The labels below
retain the reviewed packet's wording; they do not imply that approval is still pending. Applying
them in Play Console is a separate owner action.

### Top-level answers

| Question | Proposed exact answer |
|---|---|
| Does the app collect or share any of the required user data types? | Yes |
| Is all collected user data encrypted in transit? | Yes, for the Android app's off-device requests; this is transport protection, not end-to-end encryption or unreadable OneDrive storage. |
| Can users request deletion of data? | Yes: the app supplies direct deletion of this installation's OneDrive backups and provider deletion routes. This is not a promise to purge third-party request logs or every recoverable copy. |
| Account creation in the app, if asked | The app does not let users create a Recap Page account. Optional sign-in uses an existing personal Microsoft account. |
| Independent security review or Families commitment badge | Do not claim either based on this work. |

### Per-type selections for coordinator review

All rows below select **Users can choose whether this data is collected**, **No**
to ephemeral processing, and **App functionality** as the collection purpose.
Select no Analytics, Advertising or marketing, Developer communications,
Personalization, or Account management purposes for these transfers. Microsoft
authentication is functionality, not a developer-provided account.

| Data type | Collection | Sharing | What this covers |
|---|---|---|---|
| Files and docs | Collected | Not shared for OneDrive backup | Complete cloud backup files and their filenames. The prominent in-app disclosure and consent identify the user's own OneDrive as destination. |
| App activity: Other user-generated content | Collected | Not shared for OneDrive backup | Saved notes, private list/custom-entry text, unfinished import source, and the chosen backup label inside cloud files. |
| App activity: Other actions | Collected | Not shared for OneDrive backup | Read markers, ratings, completion dates, enjoyment choices and saved preferences in the complete backup; these are saved choices, not analytics events. |
| Device or other IDs | Collected | Not shared for OneDrive backup | Random installation/backup-stream identity carried in filenames and cloud envelopes; not a hardware or advertising identifier. |
| App activity: In-app search history | Collected | Shared; purpose App functionality | Existing direct search text sent to the metadata service and optional wiki lookup, including import-title matching. We do not claim a sharing exemption for these existing requests. This is an existing-flow correction, not new OneDrive behavior. |
| App activity: App interactions | Collected | Shared; purpose App functionality | Background detail filling sends missing comic identities to the metadata service, prioritizing the current list's unread comics. That request order can reveal reading progress. No separate user action initiates each request, and no recipient-retention evidence supports an ephemeral exemption. This is an existing-flow correction, not new OneDrive behavior. |

For **In-app search history** and **App interactions**, select App functionality
for sharing purpose as well as collection purpose. All other listed types have
no sharing purpose selected for the OneDrive transfer. Do not select all
remaining types as No merely to preserve the old top-level No.

**Resolved checkpoint 1, Personal info: User IDs: not declared.** Revision 1's
conservative row is withdrawn because no user identifier leaves the device from the
app. Neither authorization request includes login_hint or another account
identifier: Windows authorizationUrl and Android CloudAuthorization.url send
client configuration, redirect, scope, state, nonce and PKCE parameters, plus
prompt=select_account. Both OneDrive transports address the drive as `/me` with a
bearer token (host/oneDrive.mjs and the Android CloudOneDrive class).
The account identifier and display hint are decoded from
Microsoft's returned token and held only in the native connection record (the
Android CloudAccount and CloudMicrosoft classes, and the Windows host); the page
code under src/js never reads them and the cloud envelope never carries them.
Microsoft's own sign-in page runs in an external browser, which Google exempts as
open-web navigation. The token exchange sends an authorization code and refresh
token, which are credentials rather than a listed data type. The Account creation
answer above already states that sign-in uses an existing Microsoft account.

**Resolved checkpoint 2, App interactions: declared, optional and shared.**
Background detail filling orders requests around saved read markers, so the
sequence can reveal reading progress even without sending a read-marker field.
Google's App interactions definition covers information about use of the app.
The user-initiated sharing exception does not cover the automatic request sequence.

The optional selection is supported by all callers: main.js passes Hydrator.start
only to the Add view's hydrate callback and the Reading view's explicit Fetch
details action. The Add view starts it after a successful checklist import or
after saving selected comics from its builders, not on ordinary startup or
opening a curated list. The builder path can also hydrate previously pending
issues elsewhere in the library. hydrationOrder prioritizes up to six unread
pending comics (lookahead 5 plus the next comic), then the other pending issues.
A reader can use bundled curated lists without importing, building a list,
or choosing Fetch details. The app no longer requests synopses (#1789). Thus
App interactions collection is optional, not required for all users.

Names and email display hints are received and stored locally for account display;
the app does not purposefully include them in cloud files. Do not add Name or
Email address solely because an identity token can contain them. Arbitrary user
text is covered as Other user-generated content unless the app purposefully
collects another type from it. No location, contacts, photos, audio, messages,
payment data, advertising identifiers or diagnostic/crash logs are added by
OneDrive backup.

### Exact deletion instructions for a form field or linked policy

In Backup & settings, choose Delete this device's cloud backups. When you disconnect OneDrive, you can also choose Also delete this device's cloud backups. If deletion fails, try again or delete the files in OneDrive yourself. OneDrive keeps deleted files in its recycle bin for up to 30 days. To end the app's access, remove it from your Microsoft account's app permissions. Erasing local data, uninstalling, or disconnecting without choosing to delete does not delete cloud backups. This control does not delete other devices' backups or other services' logs.

If a deletion-information URL is requested, use:
https://github.com/raymond-nassar/recap-page/blob/main/PRIVACY.md#deleting-your-data
after the approved replacement is merged and publicly reachable.

## Public policy and support pages

The project home now publishes the privacy policy and support guide as ordinary web pages, built
from the maintained files on every `main` deploy. Use these values for the privacy-policy URL, a
deletion-information URL and a support URL in future Play Console edits:

```text
https://raymond-nassar.github.io/recap-page/privacy.html
https://raymond-nassar.github.io/recap-page/privacy.html#deleting-your-data
https://raymond-nassar.github.io/recap-page/support.html
```

The approved 4.3.0 fields above stay as the owner approved them, because they record the packet that
was reviewed. Open each page after the deploy before entering it. Changing a console field is a
separate owner action, and no contact detail belongs in these pages or this record.

## References

Official documentation checked 2026-10-05:

- [Google Play API setup](https://developers.google.com/android-publisher/getting_started)
- [Keyless deployment authentication](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)
- [Play edit lifecycle and initial upload boundary](https://developers.google.com/android-publisher/edits)
- [Bundle identity and upload](https://developers.google.com/android-publisher/api-ref/rest/v3/edits.bundles)
- [Track intent and release fields](https://developers.google.com/android-publisher/api-ref/rest/v3/edits.tracks)
- [Commit and existing-review protection](https://developers.google.com/android-publisher/api-ref/rest/v3/edits/commit)
- [Concurrent edits and pending Console changes](https://developers.google.com/android-publisher/concurrency-considerations), checked 2026-10-06
