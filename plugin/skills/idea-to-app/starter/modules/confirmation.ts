import type { PurchaseConfirmation } from 'expo-iap';

export function confirmation(value: unknown): PurchaseConfirmation {
  if (value && typeof value === 'object' && 'status' in value) {
    if (value.status === 'entitled' && 'alreadyGranted' in value && typeof value.alreadyGranted === 'boolean') {
      return { status: 'entitled', alreadyGranted: value.alreadyGranted };
    }
    if (value.status === 'invalid') return { status: 'invalid' };
    if (value.status === 'store_pending') return { status: 'store_pending' };
  }
  throw Error('Unconfirmed purchase');
}
