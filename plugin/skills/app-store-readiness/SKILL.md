---
name: app-store-readiness
description: Prepare a personal iOS app for App Store review using Fastlane and App Store Connect. Use for release readiness, pre-submission audits, listing and screenshot checks, fixing precheck warnings, or verifying an explicitly requested draft upload. A readiness request alone authorizes no remote changes.
---

# App Store readiness

Work in the active app. Check its project instructions, Git remote and working tree, bundle ID, version, release configuration and Fastfile. Preserve user edits. Keep app identifiers, publisher details, product IDs and assets specific to this app. Never send company information to a personal account. Resolve an ambiguous target before contacting Apple.

## Scope

- **Check or audit** means read-only. **Prepare or fix** includes focused local corrections and affected tests. A bare invocation means prepare. Respect narrower instructions such as offline only.
- Keep App Store Connect read-only unless the current request expressly authorizes a specific change. Separate listing updates, build uploads, submission, publication, purchases, production changes and Git pushes. Permission for one covers only that action. Never submit via this skill.
- Read scripts and relevant hooks before running them. On this managed Mac never use the macOS security tool, access Keychain, inspect or change certificates, signing keys or profiles, check signatures, sign or build locally with an identity, install on devices or inspect/change device management or system protections. Apply these limits to child processes. Do not use the iOS Simulator. For Expo projects follow the project's Expo Go workflow. Reserve cloud builds for a separate explicit request.
- Reuse the installed Fastlane and the existing App Store Connect API configuration in `~/.appstoreconnect/fastlane.env`. Keep authentication inside trusted tooling. Never print, copy to the project, or commit credentials. Never fall back to an Apple ID password. If access is missing, continue local checks and mark the remote checks UNVERIFIED.

## Check the app and its listing

1. Inspect release scripts, selected features and relevant routes. Run the project's safe tests, type checks and verification commands. Check the main journey, failure states, accessibility, permissions, privacy disclosures and account deletion where applicable. Record which behaviors actually ran. Verify native-only features separately. Expo Go cannot establish purchase, widget or native sign-in readiness.
2. Compare listing promises to working features, guest limits, prices and purchase terms. For preparation, improve the name, subtitle, keywords, description, promotional text and screenshot sequence where useful. Avoid invented benefits or ranking claims. Check every intended locale under `fastlane/metadata`. Name and subtitle each allow 30 characters, keywords 100 UTF-8 bytes, promotional text 170 characters and description 4,000 characters. Flag placeholders, misleading terms, and repeated keywords. Confirm categories, release notes when applicable, and working public support and privacy pages.
3. Check the shared `fastlane/metadata/copyright.txt` against the draft. Use a verified year and rights holder. Preserve existing ownership information and avoid guessing from the current year, email address or Git author. Apple adds the copyright symbol.
4. Inspect `fastlane/screenshots/<locale>` by display size. Verify actual dimensions, opacity, file count, sequence, caption fit, readable controls and feature accuracy. Compare against the project's target sets and Apple's current specifications. Distinguish device captures from rendered previews, especially widgets. Flag unverified previews before release. Keep contact sheets outside upload directories.
5. Match the App Store Connect app by exact bundle ID. Record numeric app ID, editable iOS version, state and locales. Distinguish the project version from Apple's version string. Check selected build and processing status, review access and notes, age rating, app privacy, export compliance and applicable purchase setup to the extent visible. Never infer those from a passing metadata check. Do not supply legal or privacy answers without evidence.

## Run Fastlane Precheck without uploading

Read [the read-only helper](scripts/precheck.rb) first. Use this skill's own directory as `SKILL_DIR` and the verified app identifier as `BUNDLE_ID`. The helper uses Homebrew Fastlane on this Mac and checks Apple's editable iOS listing and its public URLs. For an explicitly targeted draft, pass its exact App Store version as a second argument.

```sh
GEM_PATH=/opt/homebrew/opt/fastlane/libexec /opt/homebrew/opt/ruby/bin/ruby "$SKILL_DIR/scripts/precheck.rb" "$BUNDLE_ID"
```

Read the individual results. A successful upload alone can hide warnings. Fastlane API-key prechecks exclude in-app purchase records. Report that limitation and verify purchase configuration separately where applicable. Keep local corrections distinct from the last verified remote state.

## Only for an expressly requested draft update

- Recheck the target, permissions, version, locales, existing screenshot sets and intended diff. For one field use a scoped App Store Connect API update on the matching editable record. Preserve all unrelated values. Never run a full replacement to fix a single warning.
- For a requested full listing upload, inspect the actual lane and its defaults first. The common `fastlane page` lane can delete every screenshot set for an affected locale. Preserve unrelated sizes, languages and assets. Ensure review submission, rejection, live edits and binary uploads are disabled. For an existing draft keep its version unchanged. With compatible Fastlane lanes use `DELIVER_SKIP_APP_VERSION_UPDATE=true DELIVER_REJECT_IF_POSSIBLE=false fastlane page`. Never run this command as a check.
- After a timeout or partial failure, read back the draft before retrying. Retry only missing or failed items. Stop on target changes, conflicting edits or repeated failure. Verify requested fields, image processing, order, counts, sizes and source checksums against local files. Rerun precheck and verify the same version remains unsubmitted.

## Report

Lead with the readiness verdict. Use PASS, FAIL or UNVERIFIED for each applicable check, with brief evidence. Separate local fixes, verified remote changes and remaining blockers. State the draft version and review status when available. Give the smallest next action for each blocker. Do not claim readiness while required checks are unresolved.
