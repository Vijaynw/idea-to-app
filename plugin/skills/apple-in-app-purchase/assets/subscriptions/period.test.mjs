import { test } from 'node:test';
import assert from 'node:assert/strict';
import { introText, paidUntil } from './period.ts';

const plans = ['month', 'year'];
const sub = (productId, expirationDateIOS, grace) => ({
  productId, expirationDateIOS, isActive: false, renewalInfoIOS: { gracePeriodExpirationDate: grace },
});

test('access lasts to the end of the paid period, including the billing grace period', () => {
  assert.equal(paidUntil([sub('month', 100)], [], plans), 100);
  assert.equal(paidUntil([sub('month', 100, 160)], [], plans), 160, 'grace period');
  assert.equal(paidUntil([sub('month', 100), sub('year', 900)], [], plans), 900, 'plan change');
});

test('expired and refunded lock; no record keeps the saved date', () => {
  assert.equal(paidUntil([], [{ productId: 'month' }], plans), 0);
  assert.equal(paidUntil([], [], plans), null);
  assert.equal(paidUntil([sub('other', 100)], [{ productId: 'other' }], plans), null, 'another product');
});

test('offers are described in full', () => {
  const offer = (paymentMode, unit, value, periodCount) => [{ type: 'introductory', paymentMode, displayPrice: '₹49', period: { unit, value }, periodCount }];
  assert.equal(introText(offer('free-trial', 'day', 3, 1)), '3 days free');
  assert.equal(introText(offer('free-trial', 'week', 1, 1)), '1 week free');
  assert.equal(introText(offer('pay-up-front', 'month', 3, 1)), '₹49 for the first 3 months');
  assert.equal(introText(offer('pay-as-you-go', 'month', 1, 3)), '₹49 per month for the first 3 months');
  assert.equal(introText([]), '');
});
