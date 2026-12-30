# Next release: store copy and Android decisions

**For owner review only.** This proposal does not change any store, release workflow, app code, or
saved data. It is intentionally not a versioned store input. Keep the approved release files as
historical records and put approved wording in the next release's inputs only after the owner
chooses it and the release version is known.

## Owner decisions, December 28, 2026

Relayed by the release coordinator from the owner's answers, quoted exactly:

- Release version: "6.0.0 (Recommended)". Store inputs for 6.0.0 are written during release
  preparation, not now.
- Store copy (#1839): "Approve both texts as written". This approves the full-description
  paragraph and the Microsoft Store short description below, exactly as worded, subject to the
  label check in section 1. The App Store review notes and Microsoft Store certification notes
  are **not approved yet**.
- Boox (#1857): "Diagnose first; no second APK download this version (Recommended)". The
  diagnosis needs the owner signed in to Play Console, so it has not started.
- Reader reply (#1857): "Post the reply as written". The coordinator posted it on #1857.

## Owner decisions, December 29, 2026

Relayed by the release coordinator from the owner's answers to the 6.0.0 wording packet, quoted
exactly: "summary=option_b, comic_vine_name=keep, saved_data=approve, store_notes=approve,
ms_cert=approve, app_review=approve, upgrade_evidence=update_in_testing, release_pr=approve". The
Microsoft Store certification notes and the App Store review notes in section 1 are therefore
approved. A later answer, "swap", makes the review notes' opening sentence name Open in Marvel app
instead of Read. The approved texts are the 6.0.0 files in this folder.

## 1. Replace out-of-date store copy ([#1839](https://github.com/raymond-nassar/recap-page/issues/1839))

**Recommendation:** Include this correction in the next store update. The older descriptions
describe a service the app no longer opens. Keep other copy unchanged unless the current store
field differs from the repository draft or the next release needs a separate correction.

**Before this copy is final:** The wording below names the in-app labels Open in Marvel app and
Find on Marvel Comics. Other work in this release may rename them
([#950](https://github.com/raymond-nassar/recap-page/issues/950)). Use the final labels from that
work as the source of truth, even before they are released, and update every quoted block below
to match before the copy is final.

**App Store, Google Play, and Microsoft Store full descriptions:** Replace the old reading
paragraph with:

> When a comic has a direct link, choose Open in Marvel app to open it in the Marvel Comics app or
> your browser. Otherwise, choose Find on Marvel Comics to open the general Marvel Comics website,
> not a page for that comic. Comics are not included. Marvel decides what you can read and whether
> you need an account or payment.

Remove the old pasted-link sentence from the Google Play description. For the **Microsoft Store
short description**, if the published field still has the old sentence, use:

> Keep your place in Marvel stories with credited reading orders and optional backup to your own
> OneDrive. Comics are not included.

**App Store review notes:** Replace the old reading steps, app-launch caveat, and cutoff
paragraph with:

> In a saved list, tap Open in Marvel app for House of M (2005) #1. Recap Page opens the link
> outside the app. It may open in the Marvel Comics app or in a browser. For a comic that shows
> Find on Marvel Comics instead, tap it and check that the general Marvel Comics website opens.
> It does not open a page for that comic. If Reading options appears, tap it to see other choices.
> Some comics offer links to look for a book on Hoopla or in Libby. Your library may not have
> the book.

Keep the existing setup, progress check, and no-account guidance. **Microsoft Store certification
notes:** Replace the old reading paragraph with:

> Open in Marvel app opens a comic's direct link outside Recap Page. Find on Marvel Comics opens
> the general Marvel Comics website, not a page for that comic. Comics and sign-in details are
> not provided.

Before any owner-approved update, compare the live fields with the
[4.7.0 descriptions](4.7.0-store-descriptions.json), [Microsoft listing and certification notes](4.7.0-microsoft-store-listing.json),
and [App Review notes](4.7.0-app-store-review-notes.json). Also check the Microsoft short
description and any maintained storefront translations; changing the English full description
does not prove those fields changed. Use the [release field and length limits](../RELEASING.md#independent-publication-gates)
and the [Microsoft Store live-review steps](../MICROSOFT_STORE_SUBMISSION.md#live-review-stop-points)
for the final, complete text. The [current reading behavior](../../README.md#a-reading-session-from-start-to-resume) does not
promise that the external app opens on every device or that a comic is available to read.

## 2. Keep the Android app name unchanged ([#1714](https://github.com/raymond-nassar/recap-page/issues/1714))

**Recommendation:** Keep automatic app text translation on, as the
[owner decided](https://github.com/raymond-nassar/recap-page/issues/1714#issuecomment-7443961464).
Treat this as a checkpoint before sending the next Android draft to testers, not as a change to
the public store title or to the app source.

1. After the owner has an authorized draft containing the exact candidate bundle, open Manage
   translations. Clear Translate beside `app_name` (Recap Page), leave `close` (Close) selected,
   apply the change, then reload and confirm both selections. Check all five enabled languages:
   Spanish, French, German, Italian, and Portuguese. If the draft has additional strings, stop
   rather than deciding how to translate them here.
2. For that same version code, record that the testing upload hash matches the sealed bundle and
   that Play still reports that same bundle hash at the production check. Compare bundle hashes,
   not the hashes of the APKs Google generates. If Play reports a different hash or the upload
   does not meet the draft checkpoint above, stop before production and return to the owner.
   Do not weaken the exact-bundle checks or turn off translation.
3. In an authorized test build, confirm that the launcher still says Recap Page and that Close
   is translated for the enabled languages. Record the console read-back and exact-bundle
   evidence in the issue before closing it.

**What is already known:** [Google's translation help](https://support.google.com/googleplay/android-developer/answer/9844778?hl=en)
explains that the translation choices appear after a draft upload and that clearing a string
excludes it across all selected languages. [The bundle API](https://developers.google.com/android-publisher/api-ref/rest/v3/edits.bundles)
defines its hash as the hash of the uploaded bytes. A [5.4.0 testing upload](https://github.com/raymond-nassar/recap-page/actions/runs/49507230772)
passed the upload check (code 3000034), and a [5.2.0 production inspection](https://github.com/raymond-nassar/recap-page/actions/runs/47576367236)
passed the Play bundle check (code 3000028). Those were different bundles and neither receipt
shows which strings were selected. They do not complete the next candidate's checks. Use the
[testing and production runbook](../GOOGLE_PLAY_PUBLISHING.md); no console or workflow action
is part of this proposal.

## 3. Find out why Play blocks the Boox ([#1857](https://github.com/raymond-nassar/recap-page/issues/1857))

**Recommendation:** Diagnose first. Keep the investigation in this release, but do not make a
second Android download a release requirement. We do not yet know why Play blocks this reader's
Boox Note Air 6C, whether it can run Recap Page, or whether changing a store rule would help.

| Option | What it would take | Cost and limits |
| --- | --- | --- |
| Keep Google Play as the only download | With the owner's permission, read the current store listing device check, the separate Automatic protection settings, and the active release's Device catalog status and exclusions. Compare the reader's Android and firmware versions, Play Protect certification status, and exact Play message. Check normal device and release targeting, including Android 8 or later, required features, and country or track availability. | Lowest ongoing effort. The restriction could be unrelated to integrity. The catalog may not show an uncertified variant of a certified model. Do not assume that other apps installing proves this app is eligible. |
| Change the Google Play listing check | Consider only if the read-only evidence points to that check. Google's documented choices are device integrity checks or no listing integrity checks. Basic integrity is a separate API signal, not a documented basic-only listing choice. If Automatic protection's optional Device check manages visibility, Google says it must be turned off before the visibility setting can change. The ordinary installer check is separate. | A listing change affects all otherwise supported devices, not just Boox. More devices may see the app, with less assurance about security, updates, and compatibility. Keep unrelated protections in place. Any change needs separate owner approval and a successful install and launch on the reported firmware before claiming it works. |
| Offer a GitHub APK | Google documents a route to an unprotected, Play-signed build for distribution elsewhere while keeping protection on for Play users. A protected APK can instead send the reader back to Play at launch. If the owner wants to evaluate this option, first confirm an unprotected universal APK exists for the intended release and can be tested without publishing. The old GitHub beta is not an update path for the official app. | Highest ongoing effort. For every published APK, carry the exact release and Android version code, verify the official package and Play app-signing certificate, publish the APK's own SHA-256, and plan timely manual updates and support. Check Android developer verification for downloads outside Play, and test a fresh install, launch, reading and backup, and an in-place update that preserves progress. Test optional Google Drive and OneDrive separately; do not promise they work on this firmware. Play updates are not guaranteed on a device Play still excludes. |

Do not reuse the upload key or prototype signing for the official package. Android requires a
matching package and signing identity for updates, and uninstalling to switch incompatible
builds erases local data. Use the [Android release ledger](../RELEASING.md#android-allocation-and-exact-artifact-contract)
to tie any approved future APK to its source bundle; the APK is a separate file with its own
hash, not a substitute for the sealed Play bundle.

**Proposed reply to the reader, not posted:**

> Thanks for reporting this. We haven't confirmed why Google Play won't install Recap Page on
> your Boox Note Air 6C. Please share your Android version, Boox firmware version, the exact
> Play Store message, and whether Play Store > Settings > About says your device is Play
> Protect certified. Please don't include your account details. We're checking the Play
> restriction and haven't decided whether to offer a separate download.

Google sources checked December 28, 2026: [Device catalog and targeting](https://support.google.com/googleplay/android-developer/answer/7353455?hl=en),
[store listing device checks](https://support.google.com/googleplay/android-developer/answer/13857328?hl=en),
[Automatic protection and unprotected signed downloads](https://support.google.com/googleplay/android-developer/answer/10183279?hl=en),
[integrity verdicts](https://developer.android.com/google/play/integrity/verdicts),
[Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en),
[Android update rules](https://developer.android.com/google/play/app-updates), and
[developer verification](https://developer.android.com/developer-verification). These document
what the platforms support, not how Recap Page's live listing or the reader's firmware is configured.
