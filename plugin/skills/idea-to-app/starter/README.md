# Mobile starter

**Using Codex?** Open your new clone and describe the app you want. Codex automatically reads [AGENTS.md](AGENTS.md) and builds the mobile app and website together. No prompt to paste.

One Expo project for iOS, Android and a static product website. The example is a tap counter with haptics and a session-only count. The website runs the same counter as an interactive demo.

## Start a new app

1. Copy this folder to a new one and run `git init` there.
2. Use Node 24 LTS and run `npm ci`.
3. Edit [brand.json](brand.json). Replace the example identifier before building. Use a unique lowercase slug for the URL scheme and HTTPS store URLs when available. Empty URLs hide the buttons. Set both `palette.light` and `palette.dark` for your product. Run `node --test tests/palette.test.mjs` to check contrast.
4. Run `npm run web` or `npm run ios` / `npm run android` with the corresponding native toolchain. Rebuild native projects after changing identifiers.

## Customize

- [Counter.tsx](Counter.tsx) contains the shared example. Replace it with your feature.
- [app/index.tsx](app/index.tsx) is the mobile screen. [app/index.web.tsx](app/index.web.tsx) and [website.css](website.css) define the landing page.
- Run `npm run verify` for TypeScript, Expo dependency checks, static web export and a smoke test. Publish the contents of `dist/` on any static host.
- [eas.json](eas.json) provides preview and production profiles. Link a fresh EAS project per app.

## Automatic iOS builds and TestFlight uploads

[GitHub Actions](.github/workflows/ios.yml) runs on pushes to main and manual runs on main. Complete these steps once per app.

1. Register the bundle ID and create the app in App Store Connect. Set `identifier` and `slug` in brand.json. Create a matching Expo project and copy its project UUID into `easProjectId`. Add the numeric Apple ID from App Information as a quoted string at `submit.production.ios.ascAppId` in eas.json.
2. Set your production environment variables in EAS. Run `npx eas-cli login`. For an existing app, set the remote build number to the last uploaded number with `npx eas-cli build:version:set`. Run `npx eas-cli build -p ios --profile production` locally once to configure signing and verify the build.
3. Use `npx eas-cli credentials -p ios` to configure an App Store Connect API key for EAS Submit. Keep private keys out of Git. Commit the app configuration.
4. In GitHub Settings → Secrets and variables → Actions, add an Expo access token as repository secret `EXPO_TOKEN`. Set repository variable `IOS_AUTO_PUBLISH` to `true` when ready. Protect main since pushes trigger uploads. Run **iOS TestFlight** manually on main or push a commit. Set the variable to `false` to pause.

The workflow verifies the project, increments the remote build number and waits for [EAS Build and Submit](https://docs.expo.dev/build/automate-submissions/). Apple processes uploads before they appear in TestFlight. Submit the selected build for App Review separately for a public release.

## Before release

Add your own icon, splash screen, support contact and privacy disclosures. Test on devices. Keep secrets out of app code and public config.

## Native UX defaults

Liquid Glass and haptics start enabled in [features.yml](features.yml). Use [GlassPanel and HapticPressable](modules/NativeUX.tsx) in new screens. The panel stays opaque on unsupported devices and when Reduce Transparency is on. Press feedback uses native iOS and Android haptics. The app follows system appearance and supports text scaling and safe areas.

Set `liquidGlass` or `haptics` to false to opt out. The commands below preserve these two preferences, including `none`.

## Optional mobile modules

Edit [features.yml](features.yml) and set each option to true or false. Email, Apple, Google, purchases and analytics start off. Run `npm run features` to sync native dependencies. This also happens automatically on install and before `npm start`, `npm run ios` and `npm run android`. Commands with feature names replace only the optional module selection. The static website stays independent.

```sh
npm run features                           # apply and show YAML settings
npm run features -- apple                  # native Apple on iOS only
npm run features -- google                 # Google on iOS and Android
npm run features -- apple google           # both, without email codes
npm run features -- auth apple google purchases analytics
npm run features -- auth analytics         # leave purchases out
npm run features -- purchases              # only the store
npm run features -- none                   # disable optional modules
```

Commit features.yml and any generated package.json changes. The command also sets native autolinking exclusions. JavaScript packages remain installed. Restart Metro and rebuild the native app after switching. For existing generated native projects, sync them with Expo Prebuild before rebuilding. Use a fresh native build when removing plugins.

Copy the relevant keys from [.env.example](.env.example) into .env.local and configure them in your build environment. EXPO_PUBLIC values are visible to users. Never include private keys. Keep [Features](modules/Features.tsx) mounted once in the mobile UI. Import its exports instead of importing disabled SDKs directly.

### Supabase sign-in

Choose any combination of `auth` (email codes), `apple` and `google`. Every choice uses the Supabase URL and publishable key. Sessions persist in SecureStore. Import `supabase` from modules/Features to use the current session. It is null when unavailable. Social buttons require a native build. The flags control the app UI and SDKs. Disable unwanted providers in your Supabase project too.

- **Email** — Enable email authentication and include `{{ .Token }}` in Supabase’s sign-up and magic link templates.
- **[Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple)** — Enable Sign in with Apple for your Apple App ID and register the bundle identifier with Supabase’s Apple provider. Rebuild with the updated provisioning profile. The native button appears on supported iOS devices. For Android, select Google or email as well.
- **[Google](https://supabase.com/docs/guides/auth/social-login/auth-google)** — Create a Web OAuth client and set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` for both platforms. For iOS, register your bundle ID and set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` before building. The plugin derives the reversed URL scheme. For Android, register the package and signing certificate SHA-1 for each build, including Play App Signing. Configure the Google provider in Supabase with the accepted client IDs and follow its native iOS nonce guidance. Keep the OAuth secret in Supabase.

Test sign-in, cancellation, app restart and sign-out on devices. Configure database access policies and implement account deletion before release.

### StoreKit and Google Play

Use a native build. Supply comma-separated subscription and/or non-consumable product IDs, with separate build environments if IDs differ by platform. Use one eligible base plan per Android subscription. The example selects the first offer. Customize offer disclosures and renewal terms before release.

Set EXPO_PUBLIC_PURCHASE_VERIFY_URL to your own HTTPS endpoint. It receives a JSON POST with `store` (apple or google), `productId` and `purchaseToken`. The sample sends no account credentials. For account-linked purchases, authenticate the request and enforce ownership on the server.

- Verify with the store, check app, product and current entitlement, and grant idempotently before returning `{"status":"entitled","alreadyGranted":false}`. Return true for an existing grant.
- Return `{"status":"store_pending"}` for pending payment. Use `{"status":"invalid"}` only for final rejection. Return a non-2xx response for temporary failures so the SDK can retry.
- Use `<Features onVerified={refreshAccess} />` to refresh app access from your backend after confirmation. The callback receives the product ID. Recheck access at launch and on return, including expiry and refunds. Test checkout and restore in store sandboxes. The verification server and ongoing entitlement management are app-specific.

### PostHog

Set the public project token and region (us or eu). Users must enable the usage switch before the app sends events. Consent persists in SecureStore. A fresh session ID is used per mount. Call `track('task_completed')` from modules/Features for additional events. Use fixed event names without personal data. Delivery is best effort.
