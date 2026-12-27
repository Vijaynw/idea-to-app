import { test } from 'node:test';
import assert from 'node:assert/strict';
import { owned } from './ownership.ts';

test('only a refund locks the app again', () => {
  const buy = { productId: 'unlock', purchaseState: 'purchased', revocationDateIOS: null };
  const refund = { ...buy, revocationDateIOS: 1 };
  assert.equal(owned([buy], 'unlock'), true);
  assert.equal(owned([refund], 'unlock'), false);
  assert.equal(owned([refund, buy], 'unlock'), true, 'bought again after a refund');
  for (const unknown of [[], [{ ...buy, productId: 'other' }], [{ ...buy, purchaseState: 'pending' }]])
    assert.equal(owned(unknown, 'unlock'), null);
});
