import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  confirmOnDeviceIOS, createPurchaseFlow, ErrorCode, fetchProducts, getAvailablePurchases, restorePurchases, useIAP,
} from 'expo-iap';
import { owned } from './ownership';
import { product as sku, type Unlock } from './unlock';

const key = 'unlock.v1';
const offline = 'Couldn’t reach the App Store. Check your connection and try again.';
const unavailable = 'The unlock isn’t available right now. Please try again later.';
// StoreKit checks Apple's signature on the phone, so there is no server.
const flow = createPurchaseFlow({ isConsumable: () => false, confirmWithBackend: confirmOnDeviceIOS() });

// Call once, in the root component. Pass the result to other parts of the app.
export function useStore(): Unlock {
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [price, setPrice] = useState('');
  const done = useCallback((text: string) => {
    setBusy(false);
    setMessage(text);
  }, []);
  const settle = useCallback((value: boolean) => {
    setUnlocked(value);
    // If saving fails, StoreKit is asked again at the next launch.
    AsyncStorage.setItem(key, value ? '1' : '0').catch(() => {});
  }, []);
  const check = useCallback(async () => {
    // Finished and refunded purchases included.
    const answer = owned(await getAvailablePurchases({ onlyIncludeActiveItemsIOS: false }), sku);
    if (answer !== null) settle(answer);
    return answer === true;
  }, [settle]);

  const { connected, reconnect, requestPurchase } = useIAP({
    purchaseFlow: flow,
    onPurchaseFlowOutcome: ({ purchase, status }) => {
      if (purchase.productId !== sku) return;
      if (status.status === 'entitled') {
        settle(true);
        done('');
      } else if (status.status === 'store_pending') done('Waiting for approval. It unlocks once it’s approved.');
      else {
        done(status.status === 'invalid' ? '' : 'Couldn’t confirm the purchase. Tap Restore purchase to try again.');
        check().catch(() => {});
      }
    },
    onPurchaseError: (error) => {
      if (error.code === ErrorCode.UserCancelled) done('');
      else if (error.code === ErrorCode.DeferredPayment || error.code === ErrorCode.Pending)
        done('Waiting for approval. It unlocks once it’s approved.');
      else if (error.code === ErrorCode.AlreadyOwned) restore();
      else done('The purchase didn’t go through. Please try again.');
    },
  });

  useEffect(() => {
    AsyncStorage.getItem(key)
      .catch(() => null)
      // The store may have answered first, and its answer wins.
      .then((saved) => setUnlocked((now) => now ?? saved === '1'));
  }, []);

  useEffect(() => {
    if (!connected) return;
    const refresh = () => void check().catch(() => {});
    refresh();
    // Refunds and purchases on another device show up when the user comes back.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [connected, check]);

  async function load() {
    if (price || busy) return;
    setMessage('');
    try {
      if (!connected && !(await reconnect())) throw Error('Not connected');
      const product = (await fetchProducts({ skus: [sku], type: 'in-app' }))?.find((p) => p.id === sku);
      if (!product) {
        // The App Store answered, so this is a setup problem, not the user's connection.
        console.warn('The App Store has no product ' + sku + '. Check App Store Connect.');
        return setMessage(unavailable);
      }
      setPrice(product.displayPrice);
    } catch (error) {
      setMessage((error as { code?: string })?.code === ErrorCode.SkuNotFound ? unavailable : offline);
    }
  }

  async function buy() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await requestPurchase({ type: 'in-app', request: { apple: { sku } } });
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
        if (!(await check())) return done('No purchase found for this Apple Account.');
      }
      done('');
    } catch {
      done('Couldn’t restore. Please try again.');
    }
  }

  return { ready: unlocked !== null, unlocked: unlocked === true, price, busy, message, load, buy, restore };
}
