import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  confirmOnDeviceIOS, createPurchaseFlow, deepLinkToSubscriptions, ErrorCode, fetchProducts, getActiveSubscriptions,
  getAvailablePurchases, isEligibleForIntroOfferIOS, restorePurchases, useIAP, type ProductSubscriptionIOS,
} from 'expo-iap';
import { introText, paidUntil, span } from './period';
import { planIds, type Plan, type Subscription } from './subscription';

const key = 'subscription.v1';
const offline = 'Couldn’t reach the App Store. Check your connection and try again.';
const unavailable = 'Subscriptions aren’t available right now. Please try again later.';
const waiting = 'Waiting for approval. Your subscription starts once it’s approved.';
const longestTimer = 2 ** 31 - 1;
// StoreKit checks Apple's signature on the phone, so there is no server.
const flow = createPurchaseFlow({ isConsumable: () => false, confirmWithBackend: confirmOnDeviceIOS() });

async function describe(product: ProductSubscriptionIOS): Promise<Plan> {
  const group = product.subscriptionGroupIdIOS;
  const intro = introText(product.subscriptionOffers);
  // Offer a trial only to people Apple will give one to.
  const eligible = !!intro && !!group && await isEligibleForIntroOfferIOS(group).catch(() => false);
  return {
    id: product.id,
    name: product.displayNameIOS,
    price: product.displayPrice,
    period: span(Number(product.subscriptionPeriodNumberIOS ?? 1), product.subscriptionPeriodUnitIOS ?? 'period'),
    intro: eligible ? intro : '',
  };
}

// Call once, in the root component. Pass the result to other parts of the app.
export function useSubscriptionStore(): Subscription {
  const [until, setUntil] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const done = useCallback((text: string) => {
    setBusy(false);
    setMessage(text);
  }, []);
  const settle = useCallback((end: number) => {
    setNow(Date.now());
    setUntil(end);
    // If saving fails, StoreKit is asked again at the next launch.
    AsyncStorage.setItem(key, String(end)).catch(() => {});
  }, []);
  const check = useCallback(async () => {
    const active = await getActiveSubscriptions(planIds);
    // Finished, expired and refunded purchases included.
    const history = active.length ? [] : await getAvailablePurchases({ onlyIncludeActiveItemsIOS: false });
    const end = paidUntil(active, history, planIds);
    if (end !== null) settle(end);
    return end !== null && end > Date.now();
  }, [settle]);

  const { connected, reconnect, requestPurchase } = useIAP({
    purchaseFlow: flow,
    onPurchaseFlowOutcome: ({ purchase, status }) => {
      if (!planIds.includes(purchase.productId)) return;
      if (status.status === 'store_pending') return done(waiting);
      if (status.status === 'entitled') {
        const end = 'expirationDateIOS' in purchase ? purchase.expirationDateIOS : null;
        if (end && end > Date.now()) settle(end);
      }
      done(status.status === 'failed' ? 'Couldn’t confirm the purchase. Tap Restore purchases to try again.' : '');
      // Old renewals arrive here too, so the store's current answer decides.
      check().catch(() => {});
    },
    onPurchaseError: (error) => {
      if (error.code === ErrorCode.UserCancelled) done('');
      else if (error.code === ErrorCode.DeferredPayment || error.code === ErrorCode.Pending) done(waiting);
      else if (error.code === ErrorCode.AlreadyOwned) restore();
      else done('The purchase didn’t go through. Please try again.');
    },
  });

  useEffect(() => {
    AsyncStorage.getItem(key)
      .catch(() => null)
      // The store may have answered first, and its answer wins.
      .then((saved) => setUntil((end) => end ?? (Number(saved) || 0)));
  }, []);

  useEffect(() => {
    if (!connected) return;
    const refresh = () => {
      setNow(Date.now());
      check().catch(() => {});
    };
    refresh();
    // Renewals, cancellations and refunds show up when the user comes back.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [connected, check]);

  // At the end date, look for a renewal first. Lock only if there is none.
  useEffect(() => {
    if (!until || until <= now) return;
    const timer = setTimeout(
      () => check().catch(() => {}).finally(() => setNow(Date.now())),
      Math.min(until - Date.now() + 1000, longestTimer),
    );
    return () => clearTimeout(timer);
  }, [until, now, check]);

  async function load() {
    if (plans.length || busy) return;
    setMessage('');
    try {
      if (!connected && !(await reconnect())) throw Error('Not connected');
      const found = ((await fetchProducts({ skus: planIds, type: 'subs' })) ?? []) as ProductSubscriptionIOS[];
      const missing = planIds.filter((id) => !found.some((p) => p.id === id));
      // The App Store answered, so this is a setup problem, not the user's connection.
      if (missing.length) console.warn('The App Store has no product ' + missing.join(', ') + '. Check App Store Connect.');
      if (!found.length) return setMessage(unavailable);
      setPlans(await Promise.all(planIds.flatMap((id) => found.filter((p) => p.id === id)).map(describe)));
    } catch (error) {
      setMessage((error as { code?: string })?.code === ErrorCode.SkuNotFound ? unavailable : offline);
    }
  }

  async function buy(sku: string) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await requestPurchase({ type: 'subs', request: { apple: { sku } } });
    } catch {
      // onPurchaseError explains most failures. This only makes sure the button works again.
      setBusy(false);
    }
  }

  async function restore() {
    setBusy(true);
    setMessage('');
    try {
      if (!(await check())) {
        // Asks the App Store for purchases this phone hasn't seen. It may ask the user to sign in.
        await restorePurchases();
        if (!(await check())) return done('No active subscription found for this Apple Account.');
      }
      done('');
    } catch {
      done('Couldn’t restore. Please try again.');
    }
  }

  const manage = () => void deepLinkToSubscriptions()
    .catch(() => Linking.openURL('https://apps.apple.com/account/subscriptions'))
    .catch(() => {});

  return {
    ready: until !== null, subscribed: until !== null && until > now,
    plans, busy, message, load, buy, restore, manage,
  };
}
