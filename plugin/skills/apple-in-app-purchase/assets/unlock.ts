import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

export type Unlock = {
  /** False until the saved unlock has been read. */
  ready: boolean;
  unlocked: boolean;
  /** The store's own price text. Empty until the store answers. */
  price: string;
  busy: boolean;
  message: string;
  load: () => void;
  buy: () => void;
  restore: () => void;
};

/** `extra.unlockProduct` in the app config. Must match App Store Connect exactly. */
export const product: string = Constants.expoConfig?.extra?.unlockProduct ?? '';

// Lock content only where people can pay. Android needs its own purchase check before it can sell.
export const sells = Platform.OS === 'ios'
  && product !== ''
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

const none = () => {};
const open: Unlock = { ready: true, unlocked: true, price: '', busy: false, message: '', load: none, buy: none, restore: none };

// Never load the store in a build without it. The choice is fixed for the life of the app, so hook order is safe.
export const useUnlock: () => Unlock = sells
  ? (require('./Store') as typeof import('./Store')).useStore
  : () => open;
