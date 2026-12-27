---
name: fastlane-app-updates
description: Use when setting up or fixing fastlane in one of the user's own iOS apps (Expo, React Native or Swift), setting up a release pipeline that never uses the Mac's Keychain, building in the cloud, uploading store text or screenshots, sending an app update to App Review from the command line, adding an App Store Connect API key for fastlane, or when fastlane asks for an Apple ID password, leaves out What's New, ignores manual release, can't find an editable version, or fails precheck on in-app purchases.
---

# fastlane for app updates

| Command | What it does | Changes something at Apple? |
|---|---|---|
| `fastlane check` | Shows the newest TestFlight build | No |
| `fastlane shots` | Turns iPhone screenshots into App Store pictures with captions | No |
| `fastlane page` | Asks, then replaces the store page's text and pictures | Yes, submits nothing |
| `fastlane beta` | Runs the checks, then Expo builds, signs and uploads to TestFlight | Yes |
| `fastlane release notes:"..."` | Asks, then sends the newest build to App Review | Yes |

**Where is this app?** `node "$SKILL/scripts/pipeline.mjs" . --full` lists every step as done, to do or unknown, in two groups (setup, once per app; then each release), says who does each one (`you`, `claude`, or `ask`: only when the user asks) and names the next. Once an app has builds, the build step turns back to to do when the code is newer than Expo's newest build; it only says so and never builds. It changes nothing. Without `--full` it only reads files; `--json` gives one object; `--selftest` checks it.

Nothing is signed on this Mac, and `beta` blocks the Keychain for everything it starts. Copy the tested Fastfile as it is. The recipes in fastlane's docs miss the traps listed below.

**Only for the user's own apps.** Judge by the git remote, or by the bundle ID if there is no remote. If either belongs to an employer, stop and ask.

**First release of an app:** `page` and `beta` can prepare it, but the user submits it in App Store Connect.

**Answer the signing questions automatically**, only if the user asks for that: from the app's folder, `expect "$SKILL/scripts/beta.exp"` runs `fastlane beta` and presses Y only for reusing the certificate, making a provisioning profile and reusing the original profile. Anything else, such as revoking a certificate or an Apple ID, still waits for the user. Never replace it with `yes |`. Set `ITSAppUsesNonExemptEncryption: false` in `ios.infoPlist` once the user has confirmed the app uses only standard encryption, so Expo and TestFlight stop asking.

## Set up an app

`SKILL` is this skill's folder. Run from the app's folder.

1. **Look first.** If `fastlane/` already exists, read it and ask before you replace anything.
2. **Copy the Fastfile:** `mkdir -p fastlane && cp "$SKILL"/assets/{Fastfile,shots.swift} fastlane/`.
   - It reads `identifier`, `siteUrl` and `easProjectId` from `brand.json`. If the app has no `brand.json`, put those values in the `brand =` line.
   - `beta` needs `ios.appleTeamId` in `app.config.js`, with the user's own team and never a company's, and a `production` profile in `eas.json`.
   - For a Swift app, delete `beta` and `page`'s version look-up, and ask the user how they want to build it.
3. **Store text:** put it in `fastlane/metadata/en-US/` as `name.txt`, `subtitle.txt`, `keywords.txt`, `promotional_text.txt` and `description.txt`. Leave out a file to leave that field alone. Put `primary_category.txt` and `secondary_category.txt` in `fastlane/metadata/`, with values such as `LIFESTYLE`. `fastlane shots` puts the pictures in `fastlane/screenshots/en-US/`. `page` adds the website's `/support` and `/privacy` links, so both pages must be live.
   **Pictures:** write the captions first, one per line, in `fastlane/captures/captions.txt`. Each says one thing the picture shows, without prices. Then get real screenshots from the user's iPhone, in that order, showing the current design with made-up data. Old captures in the repo are usually out of date, so look at them before you use one. Expo Go can't show purchases or widgets, so those pictures wait for a TestFlight build. `xcrun devicectl device capture screenshot` can take them from the Mac, but ask first each time: it shows whatever is on the user's phone. Look at every finished picture before `page`.
4. **Git:** add `fastlane/report.xml`, `fastlane/captures/*` and `!fastlane/captures/captions.txt` to `.gitignore`, so raw phone screenshots stay out of git. Check that `git check-ignore x.p8` prints `x.p8`, and add `*.p8` if it doesn't.
5. **Shared key file:** if `~/.appstoreconnect/fastlane.env` is missing, create it with the block below. If it exists, leave it alone. Never print its values.
6. **README:** add the section below, above `## Before release`, or at the end if the README has no such section.
7. **Test:** `bash "$SKILL/scripts/test.sh" .` runs the real Fastfile with stand-ins for Apple, the shell and Expo. Every result must say PASS, and the last line, `app:`, must show this app's bundle ID. Then run the project's own checks.

Leave everything uncommitted unless the user asks.

```bash
mkdir -p ~/.appstoreconnect/private_keys && chmod 700 ~/.appstoreconnect ~/.appstoreconnect/private_keys
(umask 077; cat > ~/.appstoreconnect/fastlane.env <<'EOF'
# App Store Connect key for fastlane, shared by all your apps. Never commit or share this file.
APP_STORE_CONNECT_API_KEY_KEY_ID=
APP_STORE_CONNECT_API_KEY_ISSUER_ID=
# For example ~/.appstoreconnect/private_keys/AuthKey_ABC123.p8
APP_STORE_CONNECT_API_KEY_KEY_FILEPATH=
# Only needed if this Mac isn't signed in to Expo. Make one at expo.dev, Account settings, Access tokens, and remove the #.
# EXPO_TOKEN=
EOF
)
```

README section. Change the version file to match the app. If it reads `.env.local`, add after "create the certificate.": "Add the values from `.env.local` to the production environment on Expo's site, because that file stays on this Mac."

```markdown
## App updates with fastlane

[fastlane/Fastfile](fastlane/Fastfile) fills in the store page, gets builds into TestFlight and sends updates to App Review. Expo builds and signs the app, so nothing on this Mac uses the Keychain. Submit the first release in App Store Connect.

Set it up once for all your apps:

1. Run `brew install fastlane`. If it warns about your locale, add `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8` to `~/.zshrc`.
2. In App Store Connect, open Users and Access → Integrations → App Store Connect API → Team Keys. Create a key with App Manager access. You can download the .p8 file only once. Keep it in `~/.appstoreconnect/private_keys`.
3. Fill in the key ID, issuer ID and file path in `~/.appstoreconnect/fastlane.env`.
4. Run `npm install -g eas-cli`, then `eas login`. Turn on two-factor authentication for that Expo account, because it holds your signing certificate.

Once for this app, create its record in App Store Connect. The first `fastlane beta` creates the Expo project and prints an ID to paste into `easProjectId` in brand.json. Run it again and answer its questions.

If the app has a widget, link its App Group before that second run. Expo can't do it with an API key, and signing fails without it. At [developer.apple.com](https://developer.apple.com/account/resources/identifiers/list), with this app's own ID in place of `<ID>`:

1. Under App Groups, create `group.<ID>`.
2. Under App IDs, open `<ID>`, tick App Groups, click Configure, tick the group and save.
3. Do the same on `<ID>.ExpoWidgetsTarget`. If it isn't there, register it as an App ID, type App, with an explicit bundle ID.

Expo's first build asks these questions. Answer them in the terminal:

| Question | Answer |
|---|---|
| Create a project for @account/app? | Y, if the account is yours |
| Generate a new Apple Distribution Certificate? | Y. Expo keeps it. For the widget, reuse the same one |
| Generate a new Apple Provisioning Profile? | Y, after the App Group is linked |
| Reuse the original profile? | Y, if it was marked as no longer valid |
| Revoke a certificate? | No. Your other apps may use it |
| Set up Push Notifications? | No, unless the app uses push. `fastlane beta` turns this question off |
| Apple ID | Never. Press Ctrl-C and find out why it asks |


For each version, raise `version` in app.config.js if the last one is already in the App Store. Expo raises the build number itself. Then:

1. New pictures? Put full iPhone screenshots in `fastlane/captures`, in the order you want them, and one caption per line in `captions.txt` there. Run `fastlane shots`. It makes the App Store pictures in both sizes.
2. Run `fastlane page` if the store text or pictures changed. It asks, then replaces what's on the page with the files in `fastlane/metadata` and `fastlane/screenshots/en-US`. It submits nothing.
3. Run `cd <app folder> && LC_ALL=en_US.UTF-8 LANG=en_US.UTF-8 fastlane beta`, with this app's own folder. It runs `npm run verify`, then Expo builds the app and uploads it to TestFlight. `fastlane check` shows the build once Apple has it.
4. Test the build in TestFlight.
5. Run `fastlane release notes:"What changed"`. It asks before sending anything. After Apple approves the update, release it by hand in App Store Connect.
```

## Or press Run at Expo

`assets/testflight.yml` does what `fastlane beta` does, but wholly at Expo: checks, build, signing, upload. It has no push or schedule trigger. Never add one: every build waits for the user's yes, and running it is the same as running `beta`.

- Add it once `fastlane beta` has put a first build on TestFlight, because Expo needs the certificate and profiles from that run.
- Copy it to `.eas/workflows/testflight.yml` and put the app's Apple ID number in `submit.production.ios.ascAppId` in `eas.json`. `fastlane beta` prints it as "ASC App ID".
- The user uploads their App Store Connect key to Expo, in the project's credentials for the app's bundle ID. The key on this Mac isn't used in the cloud. Never upload it for them.
- Check it with `eas workflow:validate .eas/workflows/testflight.yml --non-interactive`. An old eas-cli (16.24.1) stops with "Cannot read properties of undefined (reading 'const')" on any valid file: that is the tool, not the file.
- Start it with `eas workflow:run .eas/workflows/testflight.yml`, which uploads the folder. With the user's own GitHub repository connected, it can run from there with no upload from this Mac.
- It skips the App Group and push checks in `fastlane beta`. If plugins, IDs or capabilities changed, use `beta`.

## What only the user does

- Creates the key and fills in the three values. Never ask for them in chat.
- Types the bundle ID at Apple. Give it in a code block with nothing after it, then compare it with Apple's: a missing first letter and a copied full stop have both happened.
- Links the App Group for an app with a widget, before the first build. Fill in the README steps with that app's own ID.
- Signs in to Expo and answers the questions of the first `fastlane beta`.
- Decides when to run `page`, `beta` and `release`. All three change something at Apple, and `beta` uses the Expo account's builds. Run one yourself only when the user asks for it in their own message. `check` only reads, so run it whenever it helps. "Could not find an app" means the app has no record in App Store Connect yet, or the key can't see it.

## Tell the user

- First, if the app isn't in the App Store yet: they submit its first release in App Store Connect.
- What you added, that nothing is committed, and which commands have never run for real.
- Expo keeps the signing certificate. The App Store Connect key is sent to Expo for each upload. Only its path and ID are in `eas.json`, and only while the command runs.
- Whether the shared key is filled in yet: `awk -F= '/^APP_STORE/{print $1, length($2) ? "filled" : "blank"}' ~/.appstoreconnect/fastlane.env`
- To read the build number in the question. "Newest" can be an upload that Apple is still processing or that failed.
- If a run stops partway, App Store Connect may show the new version as a draft. Running it again is safe.

## Why the Fastfile looks like this

Checked in the code of fastlane 2.243.0 and eas-cli 28.5.0. Keep these when you edit it, and rerun the test.

| Trap | What the Fastfile does |
|---|---|
| Local builds, `gym`, `match`, `cert` and `sigh` use certificates in the Keychain | Not used. Expo builds and signs. Never add `--local` |
| `EXPO_NO_KEYCHAIN` isn't enough: if Expo's tool reaches a password sign-in, it still runs a Keychain delete | Signs in with the API key, and runs the tool under `sandbox-exec`, which blocks the Keychain and signing tools |
| Expo can't link an App Group with an API key. It says "Skipping capability identifier syncing" and carries on, and signing fails later | Stops first when the app or its widget has no App Groups. Apple's API doesn't say which group is linked, so it also reminds the user |
| Expo's question about push notifications leads to an Apple ID sign-in | Turns the question off while Expo runs, unless eas.json sets it |
| `expo-notifications` declares push even when an app only sets reminders on the phone, so Expo's build fails with "doesn't include the aps-environment entitlement" | Stops first. The fix is `['expo-notifications', { enableRemoteNotifications: false }]` in `plugins` |
| Without `ascAppId`, Expo's submit step signs in with an Apple ID | Fills it in from App Store Connect |
| A file with an Apple ID and password is no way around the Keychain: Apple also asks for a code, and the password opens the whole account | One file, `~/.appstoreconnect/fastlane.env`, points to a key that can be cancelled |
| With no key, fastlane asks for an Apple ID and saves its password in the Keychain | Stops first. Never add `apple_id` or an Appfile login |
| fastlane changes the version on Apple's page before its preview asks | `page` asks first and skips the preview |
| fastlane uploads any store text it finds, whatever else it was asked to do | `release` passes an empty metadata folder, so only What's New changes |
| `skip_metadata: true`, as in the docs' example, also drops What's New and silently ignores `automatic_release` | Sends only the notes, with `skip_metadata` left off |
| fastlane submits only the app version, and Apple reviews an app's **first** in-app purchase together with a version | Refuses a first release. If a later update adds the app's first purchase, submit that one on the website too |
| After a release there's no editable version, so submitting fails | Passes `app_version`, which creates it |
| Precheck looks at purchases by default and fails with an API key | `precheck_include_in_app_purchases: false` |
