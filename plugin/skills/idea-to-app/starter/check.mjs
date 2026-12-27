import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import brand from './brand.json' with { type: 'json' };

const html = readFileSync('dist/index.html', 'utf8');
assert.ok(html.includes('Interactive demo'), 'Website should include the mobile demo');
for (const url of [brand.iosUrl, brand.androidUrl].filter(Boolean)) {
  assert.equal(new URL(url).protocol, 'https:');
  assert.ok(html.includes(url.replaceAll('&', '&amp;')), 'Missing store link');
}
assert.ok(!html.includes('href=""'), 'Hide unconfigured store links');
