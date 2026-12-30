---
name: prepare-release
description: Classify and prepare a product or platform release using the repository's release runbooks. Use when asked to plan, validate, package, or prepare a release, not to perform an unapproved publication action.
---

# Prepare release

Prepare a release decision and handoff without crossing an approval or publication boundary.
Keep product version, platform build identity, release channel, and publication approval distinct.

## Classify the request

Establish the release intent before choosing a procedure:

1. Is this preparation or publication?
2. Is a product-version change requested, and what compatibility decision supports it?
3. Which platform and channel are affected?
4. Which artifact ledger, build identity, review, and owner approval apply?

Use `docs/RELEASING.md` for shared release decisions, platform/version separation, and coordinated
release policy. `docs/RELEASING.md:7-31` Use `docs/MAINTAINING.md` for the general release-cutting
checklist. `docs/MAINTAINING.md:1173-1179`

## Route platform-specific work

Do not turn these routes into one universal command sequence:

| Platform or channel | Authoritative route |
|---|---|
| Android build allocation or candidate | [Android release contract](../../../docs/RELEASING.md#android-allocation-and-exact-artifact-contract) and [Android candidate procedure](../../../docs/ANDROID.md#protected-app-bundle-candidates). `docs/RELEASING.md:35-61`; `docs/ANDROID.md:236-243` |
| Google Play testing or promotion | [Protected Google Play publication](../../../docs/GOOGLE_PLAY_PUBLISHING.md). `docs/RELEASING.md:207-217`; `docs/GOOGLE_PLAY_PUBLISHING.md:1-20` `docs/GOOGLE_PLAY_PUBLISHING.md:244-342` |
| iOS build allocation, TestFlight export, or upload | [iOS release contract](../../../docs/RELEASING.md#ios-allocation-and-exact-artifact-contract) and [TestFlight procedure](../../../docs/IOS.md#signing-and-internal-testflight). `docs/RELEASING.md:275-304`; `docs/IOS.md:494-503` `docs/IOS.md:535-577` |
| Windows portable or MSIX proof | [Windows package proof](../../../docs/MICROSOFT_STORE.md#build-controlled-proof-packages). `docs/MICROSOFT_STORE.md:281-340` |
| Microsoft Store handoff, submission, or live review | [Store submission handoff](../../../docs/MICROSOFT_STORE_SUBMISSION.md#final-upload-handoff) and [live-review stop points](../../../docs/MICROSOFT_STORE_SUBMISSION.md#live-review-stop-points). `docs/MICROSOFT_STORE_SUBMISSION.md:470-506` `docs/MICROSOFT_STORE_SUBMISSION.md:508-530`; `docs/RELEASING.md:192-200` |

Preserve each platform's independent version or artifact ledger, exact-artifact checks, channel,
and protected approval boundary. A successful build, artifact, upload, or request does not prove
publication or user availability. `docs/RELEASING.md:243-256`

## Preparation boundary

Preparation may identify prerequisites, assemble records, and route the work. It must not handle
secrets or independently dispatch workflows, approve protected environments, upload, submit,
publish, merge, or make another externally visible or owner-gated change. Stop and obtain explicit,
action-specific authorization before any such action. `docs/RELEASING.md:100-103`
`docs/RELEASING.md:194-200` `docs/RELEASING.md:207-217`;
`docs/IOS.md:535-577`

After an uncertain release, upload, submission, or other mutation, inspect the authoritative
external state before taking another action. Never retry by guess.
`docs/RELEASING.md:100-103` `docs/RELEASING.md:328-335`
`docs/IOS.md:555-559` `docs/GOOGLE_PLAY_PUBLISHING.md:238`
`docs/MICROSOFT_STORE_SUBMISSION.md:577-579`

## Completion

Report the classification, governing runbook, platform/channel, version and artifact ledger
boundary, required approvals, preparation status, and the next authorized action. State clearly
when the request is publication rather than preparation and remains outside this skill's authority.
