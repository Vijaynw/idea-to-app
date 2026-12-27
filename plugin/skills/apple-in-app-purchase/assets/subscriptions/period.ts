type Active = {
  productId: string;
  expirationDateIOS?: number | null;
  renewalInfoIOS?: { gracePeriodExpirationDate?: number | null } | null;
};

/**
 * When paid access ends, in milliseconds. 0 means it has ended.
 * null means the store has no record either way, for example signed out. Keep the saved date then.
 * Don't use the library's `isActive`: it is false in Apple's billing grace period, when people must keep access.
 */
export function paidUntil(active: Active[], history: { productId: string }[], plans: string[]): number | null {
  const ends = active
    .filter((s) => plans.includes(s.productId))
    .map((s) => Math.max(s.expirationDateIOS ?? 0, s.renewalInfoIOS?.gracePeriodExpirationDate ?? 0));
  if (ends.length) return Math.max(...ends);
  return history.some((p) => plans.includes(p.productId)) ? 0 : null;
}

/** "month", "3 months" */
export const span = (count: number, unit: string) => (count === 1 ? unit : `${count} ${unit}s`);

type Offer = {
  type: string; paymentMode?: string | null; displayPrice: string;
  period?: { unit: string; value: number } | null; periodCount?: number | null;
};

/** The introductory offer in words, or '' when there is none we can describe. */
export function introText(offers: Offer[] | null | undefined): string {
  const offer = offers?.find((o) => o.type === 'introductory');
  if (!offer?.period || offer.period.unit === 'unknown') return '';
  const { unit, value } = offer.period;
  const total = value * (offer.periodCount ?? 1);
  const length = `${total} ${unit}${total === 1 ? '' : 's'}`;
  if (offer.paymentMode === 'free-trial') return `${length} free`;
  if (offer.paymentMode === 'pay-up-front') return `${offer.displayPrice} for the first ${length}`;
  if (offer.paymentMode === 'pay-as-you-go') return `${offer.displayPrice} per ${span(value, unit)} for the first ${length}`;
  return '';
}
