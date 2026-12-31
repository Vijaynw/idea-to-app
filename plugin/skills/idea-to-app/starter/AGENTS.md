# Building an app from this template

Codex reads this file automatically. The user's app idea is the brief. No setup prompt or special command is needed.

## Run the app in Expo Go, never the iOS Simulator

- To run, preview or test the app, start the Expo Go server with `npx expo start --go --lan --port 8081` and open it in Expo Go on the user's iPhone. Reuse the server if port 8081 is already serving this project.
- Never boot, attach to, build for or launch on the iOS Simulator, even when a tool or skill suggests it. Only the user asking for the simulator in their own message overrides this.
- Expo Go can't show purchases, the widget or Apple and Google sign-in. Report those as untested instead of switching to the simulator.

## When the user asks for a new app

- Work in the current clone. Check the remote and working tree first. Preserve user edits. If this is the template itself, keep it reusable and build the new app in a separate directory.
- Read README.md, package.json, brand.json and the relevant routes. If the idea is missing, ask what the app should do and for whom. Infer reasonable defaults from the brief. Ask only about decisions that block implementation.
- Give a short plan and then implement the working app and its public product website. For later changes, edit only the requested scope. Do not reinitialize an existing app.

## Make it a distinct product

Keep liquidGlass and haptics enabled by default. Reuse GlassPanel for floating controls and HapticPressable for meaningful actions from modules/NativeUX.tsx. Preserve system appearance, safe areas, text scaling and accessibility fallbacks.

Use `brand.json` → `palette.light` and `palette.dark` as the single color source. Choose colors for the product and replace the demo values. Read `{ mode, colors }` from `usePalette()` in screens and the website. Pair `onAccent` with `accent`, use `border` for decoration only and pair status colors with words or symbols. Run `node --test tests/palette.test.mjs` after palette changes. Check actual text over images and glass separately.

Use the existing modules/Features.tsx integration. Use features.yml as the source of truth. Run npm run features after editing it to sync package.json. For a new app, select only the requested modules with npm run features -- auth apple google purchases analytics, omitting unwanted names or using none. The auth flag enables email codes only. Apple (iOS) and Google (iOS and Android) work independently with Supabase. Preserve the selection on later edits unless asked to change it. Follow README.md for credentials, verification and release work. Do not replace these modules with duplicate integrations.

1. Replace the Tally demo, copy, metadata and styles. Update brand.json, package name, lockfile, scheme, identifiers and relevant docs. Use a unique slug. Mark unknown publisher identifiers as provisional. Never reuse another product's signing files, credentials, EAS project ID, store IDs or analytics keys.
2. Build the primary user journey end to end on iOS and Android with Expo Router and strict TypeScript. Share domain logic. Use native controls, safe areas, responsive layouts, light and dark modes, accessible labels, dynamic text and appropriate feedback. Use Liquid Glass only when supported and provide an opaque fallback. Respect motion and transparency preferences.
3. Adapt app/index.web.tsx and website.css into a responsive landing page with useful product copy, accurate metadata and a working preview or genuine product imagery. Keep navigation keyboard accessible. Hide missing store links. Use real support and privacy details when supplied. Update check.mjs to test the resulting website.
4. Keep dependencies lean. Use npm and npx expo install for compatible native packages. Prefer local data for simple utilities. Add SQLite, Supabase, secure storage, authentication, notifications or monitoring only when justified by the brief. Request permissions in context. Keep privileged secrets on the server.
5. For paid digital features, use expo-iap with native store checkout, localized prices, restore purchases, verified entitlements and cancellation, pending, refund and expiration handling. Never simulate success or invent store products. Document sandbox checks and any missing backend setup.
6. Add focused tests for nontrivial logic. Run npm ci when needed, npm run verify and affected tests. Check mobile bundles and narrow and wide web layouts. Verify native features in Expo Go, as described above. Report any untested behavior and required credentials.
7. Check the iOS TestFlight workflow before pushing to main. In app repositories with IOS_AUTO_PUBLISH enabled, a push to main triggers a TestFlight upload.
8. Finish with a short summary, run commands and remaining release tasks. Do not publish, deploy, change production services or make purchases unless explicitly requested.
