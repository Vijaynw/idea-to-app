import { useEffect, useState } from 'react';
import { Button, Platform, View } from 'react-native';
import {
  createPurchaseFlow, ErrorCode, toPurchaseConfirmationRequest, useIAP,
  type Product, type ProductSubscription,
} from 'expo-iap';
import Notice from './Notice';
import { confirmation } from './confirmation';

const endpoint = process.env.EXPO_PUBLIC_PURCHASE_VERIFY_URL;
const ids = (value?: string) => value?.split(',').map(id => id.trim()).filter(Boolean) ?? [];
const plans = ids(process.env.EXPO_PUBLIC_SUBSCRIPTIONS);
const lifetime = ids(process.env.EXPO_PUBLIC_LIFETIME_PRODUCTS);

const flow = createPurchaseFlow({
  isConsumable: () => false,
  async confirmWithBackend(purchase) {
    const request = toPurchaseConfirmationRequest(purchase);
    if (!endpoint?.startsWith('https://') || ![...plans, ...lifetime].includes(request.productId)) {
      throw Error('Unknown purchase configuration');
    }
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!response.ok) throw Error('Verification unavailable');
    return confirmation(await response.json());
  },
});

type Props = { onVerified?: (sku: string) => void };

export default function Store(props: Props) {
  if (!endpoint?.startsWith('https://') || !(plans.length || lifetime.length)) {
    return <Notice>Configure store products and a verification URL to enable checkout.</Notice>;
  }
  return <Checkout {...props} />;
}

function Checkout({ onVerified }: Props) {
  const [message, setMessage] = useState('Connecting to store…');
  const [busy, setBusy] = useState(false);
  function done(text: string) {
    setBusy(false);
    setMessage(text);
  }
  const fail = () => done('Store request failed. Try restoring purchases.');
  const { connected, fetchProducts, subscriptions, products, requestPurchase } = useIAP({
    purchaseFlow: flow,
    onPurchaseFlowOutcome: ({ purchase, status }) => {
      if (status.status === 'entitled') {
        done('Purchase verified.');
        onVerified?.(purchase.productId);
      }
      else if (status.status === 'store_pending') done('Waiting for payment approval.');
      else fail();
    },
    onPurchaseError: error => error.code === ErrorCode.UserCancelled ? done('Cancelled.') : fail(),
    onError: fail,
  });

  useEffect(() => {
    if (!connected) return;
    setMessage('Choose a purchase');
    if (plans.length) void fetchProducts({ skus: plans, type: 'subs' }).catch(fail);
    if (lifetime.length) void fetchProducts({ skus: lifetime, type: 'in-app' }).catch(fail);
  }, [connected, fetchProducts]);

  async function restore() {
    setBusy(true);
    try {
      const results = await flow.recoverPurchases({ includeFinished: true });
      if (!results.length) done('No purchases found.');
      else if (results.some(r => r.status.status === 'entitled')) done('Purchases restored.');
      else done('No verified purchases. Try again later.');
    } catch { fail(); }
  }

  function item(product: Product | ProductSubscription) {
    const sku = product.id;
    const sub = plans.includes(sku);
    const offer = sub && Platform.OS === 'android' ? product.subscriptionOffers?.[0] : null;
    const offerToken = offer?.offerTokenAndroid;
    if (sub && Platform.OS === 'android' && !offerToken) return null;
    const request = { apple: { sku }, google: { skus: [sku],
      ...(offerToken && { subscriptionOffers: [{ sku, offerToken }] }) } };
    return <Button key={sku} title={`${product.title} · ${offer?.displayPrice || product.displayPrice}`}
      disabled={!connected || busy} onPress={async () => {
        setBusy(true);
        setMessage('Waiting for the store…');
        try { await requestPurchase({ type: sub ? 'subs' : 'in-app', request }); }
        catch { fail(); }
      }} />;
  }

  return (
    <View style={{ gap: 8 }}>
      <Notice>{message}</Notice>
      {[...subscriptions, ...products].map(item)}
      <Button disabled={!connected || busy} title="Restore purchases" onPress={restore} />
    </View>
  );
}
