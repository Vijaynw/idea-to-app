# Subscriptions

Auto-renewing plans, such as monthly and yearly, checked by StoreKit on the phone. The types, access rules and setup script are tested; **no subscription built from these templates has been bought yet.** Say that until you have seen one work, and test all of the checks below.

## Decide first

- Needed from the user if not given: the plans, their lengths and prices, what stays free, and whether there is a free trial.
- Suggest product IDs such as `<bundle id>.monthly` and `<bundle id>.yearly`. They can't be changed or reused once created.
- Put all plans in **one subscription group**, so people hold one plan at a time and can switch.
- If a server delivers the paid content or pays per use (AI calls, streaming), the phone's answer isn't enough: a changed app can lie to the server. The server must verify purchases itself. Say so and stop before building.
- Subscriptions plus a one-time unlock in the same app isn't covered. Don't mount both stores: each would handle the other's purchases.

## Add the code

Install with `npx expo install expo-iap expo-constants @react-native-async-storage/async-storage`, then copy `assets/subscriptions/` into one folder. If the expo-iap major version isn't 6, compare its types with `SubscriptionStore.tsx` first.

| Template | What it does | Change |
|---|---|---|
| `period.ts` | When access ends, and offer wording | Nothing |
| `SubscriptionStore.tsx` | Buy, renew, expire, restore, manage | Nothing |
| `subscription.ts` | Picks the store, or "everything open" | Nothing |
| `SubscriptionPaywall.tsx` | Plan picker | Colors and copy, to match the app |
| `period.test.mjs` | Checks the access rules | Import path |

1. In the app config, add `'expo-iap'` to `plugins` and `subscriptionProducts: ['<yearly id>', '<monthly id>']` to `extra`. The first plan is preselected.
2. Call `useSubscription()` **once**, in the root component. Wait for `ready`, then use `subscribed` in the one access rule.
3. Show the paywall only when `sells` is true. In Settings, show "Subscribe or restore" to others and "Manage subscription" (`store.manage`) to subscribers.

Behavior to keep when adapting:

- Access lasts until the end of the paid period, even after someone cancels.
- Access continues through Apple's billing grace period. The library's `isActive` is false then, so don't use it.
- Offline, access lasts until the saved end date. Someone offline when their plan renews is locked until they reconnect.
- Prices, lengths and trials come from the store. Show a trial only to people who can still get it.
- The price, length, renewal terms, terms link and privacy link stay on the paywall. Apple rejects apps without them (guideline 3.1.2).

## Test store

```bash
node <skill folder>/scripts/setup-storekit.mjs \
  --plan "com.example.app.yearly:year:999:Yearly:week" \
  --plan "com.example.app.monthly:month:199:Monthly"
```

Each plan is `id:length:price:name`, with an optional free trial length at the end. Lengths are `week`, `month` or `year`. List the best plan first: it becomes the highest level in the group.

Follow [testing.md](testing.md) to run the app. In Xcode, open the `.storekit` file and choose a faster rate under **Editor > Subscription Renewal Rate**, so a month passes in seconds or minutes. Then check:

| Check | How | Expect |
|---|---|---|
| Prices | Open the paywall | Each plan's price and length, and the trial if there is one |
| Subscribe | Buy a plan | Content opens |
| Renewal | Wait past the end of a period | Still open |
| Cancel | Manage Transactions, or Manage subscription | Open until the period ends, then locked |
| Lapsed trial | Open the paywall again | No free trial offered |
| Switch plan | Choose the other plan in Manage subscription | Still open |
| Failed payment | Editor > Enable Billing Grace Period and Billing Retry | Open during the grace period |
| Refund | Refund in Manage Transactions, leave the app and return | Locked |

Menu names can differ between Xcode versions.

## Launch

In addition to the list in SKILL.md:

1. Create one subscription group, then each plan as an **auto-renewable subscription** with a length, price, name and review screenshot. Order the levels.
2. Add the free trial as an introductory offer, if there is one.
3. Turn on **Billing Grace Period**.
4. Link the terms of use and privacy policy in the App Store listing as well as the paywall.
5. Submit the first subscriptions together with an app version.
6. In TestFlight, renewals run on a shortened schedule. Use it to check a renewal and a cancellation.
