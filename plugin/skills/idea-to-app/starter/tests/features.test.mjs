import test from 'node:test';
import assert from 'node:assert/strict';
import { configure, parseFeatures } from '../features.cjs';
import { confirmation } from '../modules/confirmation.ts';

for (let i = 0; i < 32; i++) {
  const names = ['auth', 'apple', 'google', 'purchases', 'analytics'].filter((_, bit) => i & (1 << bit));
  test(names.join(' + ') || 'all off', () => {
    const { flags, exclude } = configure(names);
    assert.deepEqual(Object.keys(flags).filter(k => flags[k]), ['liquidGlass', 'haptics', ...names]);
    assert.equal(exclude.includes('expo-iap'), !flags.purchases);
    assert.equal(exclude.includes('expo-secure-store'), !flags.auth && !flags.apple && !flags.google && !flags.analytics);
    assert.equal(exclude.includes('expo-apple-authentication'), !flags.apple);
    assert.equal(exclude.includes('expo-crypto'), !flags.apple);
    assert.equal(exclude.includes('@react-native-google-signin/google-signin'), !flags.google);
  });
}

test('YAML accepts only known switches with boolean values', () => {
  const text = 'auth: false\napple: true\ngoogle: false\npurchases: true\nanalytics: false\n';
  assert.deepEqual(parseFeatures(text), configure(['apple', 'purchases']));
  for (const invalid of [text + 'extra: false', text + 'apple: false', text.replace('true', '"true"'), 'apple: true']) {
    assert.throws(() => parseFeatures(invalid));
  }
});

test('unknown modules cannot silently disable features', () => {
  assert.throws(() => configure(['purchase']));
});

test('only an explicit entitlement passes, malformed responses stay retryable', () => {
  for (const value of [null, true, {}, { status: 'entitled', alreadyGranted: 'false' }]) {
    assert.throws(() => confirmation(value));
  }
  for (const status of ['invalid', 'store_pending']) {
    assert.deepEqual(confirmation({ status }), { status });
  }
  const valid = { status: 'entitled', alreadyGranted: false };
  assert.deepEqual(confirmation(valid), valid);
});

test('native UX preferences survive changes to optional modules', () => {
  const { flags } = parseFeatures('liquidGlass: false\nhaptics: true\nauth: false\napple: false\ngoogle: false\npurchases: false\nanalytics: false');
  const next = configure(['apple'], flags);
  assert.equal(next.flags.apple, true);
  assert.ok(next.exclude.includes('expo-glass-effect'));
  assert.ok(!next.exclude.includes('expo-haptics'));
  assert.ok(configure([], { liquidGlass: true, haptics: false }).exclude.includes('expo-haptics'));
});
