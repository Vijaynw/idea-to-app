type PurchaseRecord = { productId: string; purchaseState: string; revocationDateIOS?: number | null };

// null means the store has no record either way, for example offline or signed out. Keep what the phone remembers then.
export function owned(records: PurchaseRecord[], product: string): boolean | null {
  const mine = records.filter((r) => r.productId === product && r.purchaseState === 'purchased');
  return mine.length ? mine.some((r) => r.revocationDateIOS == null) : null;
}
