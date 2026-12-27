import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

export type Plan = {
  id: string;
  name: string;
  /** The store's own price text. */
  price: string;
  /** "month", "3 months" */
  period: string;
  /** Such as "1 week free". Empty when there is no offer, or this person has already used it. */
  intro: string;
};

export type Subscription = {
  /** False until the saved end date has been read. */
  ready: boolean;
  subscribed: boolean;
  /** In the order of `subscriptionProducts`. Empty until the store answers. */
  plans: Plan[];
  busy: boolean;
  message: string;
  load: () => void;
  buy: (id: string) => void;
  restore: () => void;
  /** Opens Apple's screen to change or cancel. */
  manage: () => void;
};

/** `extra.subscriptionProducts` in the app config. Must match App Store Connect exactly. */
export const planIds: string[] = Constants.expoConfig?.extra?.subscriptionProducts ?? [];

// Lock content only where people can pay. Android needs its own purchase check before it can sell.
export const sells = Platform.OS === 'ios'
  && planIds.length > 0
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

const none = () => {};
const open: Subscription = {
  ready: true, subscribed: true, plans: [], busy: false, message: '', load: none, buy: none, restore: none, manage: none,
};

// Never load the store in a build without it. The choice is fixed for the life of the app, so hook order is safe.
export const useSubscription: () => Subscription = sells
  ? (require('./SubscriptionStore') as typeof import('./SubscriptionStore')).useSubscriptionStore
  : () => open;
