---
name: apple-in-app-purchase
description: Use when an Expo or React Native iOS app needs to sell digital content through Apple In-App Purchase, either a one-time purchase (non-consumable, lifetime or premium unlock) or an auto-renewing subscription (monthly or yearly plan, free trial, renewal, grace period, cancel, manage subscription), with a paywall, restore purchases and refunds, or when testing one with a .storekit file. Also use when a paywall shows no price, "Couldn't reach the App Store" or product not found, when the Xcode StoreKit configuration is ignored, or when Xcode says "project.pbxproj file cannot be read". Not for consumables, Apple Pay, physical goods or Android billing.
---

# Apple In-App Purchase: one-time unlock or subscription

StoreKit checks the purchase on the phone, so there is no server or login. Written for expo-iap 6.7.4 and Expo SDK 58.

| The app sells | Follow | Proven |
|---|---|---|
| One payment that opens everything | This page | Bought and refunded on a real iPhone |
| Weekly, monthly or yearly plans | [references/subscriptions.md](references/subscriptions.md) for sections 1 to 3, then this page from section 4 | Types and rules only |

If the user hasn't said which, ask. A one-time unlock suits content that is finished; a subscription needs new content or running costs to justify it.

**Rule:** lock content only where people can pay. Android, web and Expo Go have no store here, so everything stays open there. Tell the user this.

## 1. Look and decide

- Search for `expo-iap`, `react-native-iap`, `react-native-purchases`, `Store.tsx`, `SubscriptionStore.tsx` and `.storekit`. Extend a working setup; don't add a second one.
- Needed from the user if the request or project doesn't say: what is free, what is locked, and the price. Suggest `<bundle id>.unlock` as the product ID. It can't be changed or reused once created.
- Consumables, or purchases shared across Android and iOS, need a different design. Say so and stop.
- Swift-only apps: use StoreKit 2 directly. The templates don't apply; the script, testing and launch sections do.

## 2. Add the code (one-time unlock)

Install with `npx expo install expo-iap expo-constants @react-native-async-storage/async-storage`. Compare the installed expo-iap types with `assets/Store.tsx` if the major version isn't 6.

| Template | What it does | Change |
|---|---|---|
| `assets/ownership.ts` | Decides owned, refunded or unknown | Nothing |
| `assets/Store.tsx` | Buy, restore, refunds, saved unlock | Nothing |
| `assets/unlock.ts` | Picks the store, or "everything open" | Nothing |
| `assets/Paywall.tsx` | Unlock sheet | Colors and copy, to match the app |
| `assets/ownership.test.mjs` | Checks the refund rules | Import path |

Keep the first four in one folder. Then:

1. In the app config, add `'expo-iap'` to `plugins` and `unlockProduct: '<product id>'` to `extra`.
2. Call `useUnlock()` **once**, in the root component, and pass the result down. Two calls make two purchase listeners.
3. Wait for `ready` before showing locks, or paid users see a flash of locked content.
4. Put the access rule in one small function (`unlocked || isFree(item)`) and use it everywhere content is shown: screens, search, share, audio, widgets, notifications, deep links.
5. Show `<Paywall>` only when `sells` is true. Add an "Unlock or restore purchase" row in Settings; Apple requires a way to restore.

Behavior to keep when adapting:

- The price on the button is always `store.price`, from Apple. Never hardcode it.
- An empty or failed answer changes nothing. Only a refund record locks the app again.
- A missing product and a failed connection show different messages.

## 3. Set up the test store

From the app folder, after `npx expo prebuild -p ios` if there is no `ios` folder:

```bash
node <skill folder>/scripts/setup-storekit.mjs --product com.example.app.unlock --price 499 --name "Full access"
```

It writes `<App>.storekit` and selects it in the Run scheme. Options: `--storefront` (default `IND`), `--locale` (default `en_IN`). It is safe to repeat. Run it again after `expo prebuild --clean`, which erases the scheme setting. The stored path is relative to the `.xcworkspace`, so always open that, not the `.xcodeproj`.

## 4. Test

Follow [references/testing.md](references/testing.md). The rule people miss: **the app must be started by Xcode's Run button.** Started from the Expo terminal, a QR code or the Home Screen, it asks Apple's real store and finds no price.

Follow the user's own rules on signing, devices and simulators. Without permission for those, run the tests and typecheck and give the user the steps.

## 5. Launch

Give the user this list. They do the account steps.

1. App Store Connect: accept the Paid Apps Agreement; add bank and tax details.
2. Create a **non-consumable** with exactly the `unlockProduct` ID, a price, a name and a review screenshot.
3. Put a privacy policy online and link it in the app.
4. Test through TestFlight, which uses the real product without charging.
5. Submit the product together with the app version.

## Report honestly

Say which of these were actually seen working: buy, cancel, restart, refund, restore, renewal, expiry, TestFlight. A passing build or typecheck is not a tested purchase.
