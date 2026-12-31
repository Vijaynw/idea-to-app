import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import brand from '../brand.json' with { type: 'json' };

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Check the planner's options before approval without changing the starter.
const preview = process.argv.includes('--options');
const palettes = preview ? JSON.parse(readFileSync(0, 'utf8')) : [brand.palette];
if (preview) {
  assert.ok(Array.isArray(palettes) && palettes.length === 5, 'Provide five palettes');
  const names = palettes.map(p => p.name.trim().toLowerCase());
  assert.ok(names.every(Boolean) && new Set(names).size === 5, 'Give each palette a distinct name');
  const samples = palettes.map(p => [p.light, p.dark].flatMap(c => [c.background, c.surface, c.accent]).join().toLowerCase());
  assert.equal(new Set(samples).size, 5, 'Use five distinct colour combinations');
}
for (const palette of palettes) for (const mode of ['light', 'dark']) {
  test(`${palette.name ?? 'Product'} ${mode} palette has readable text, controls and status labels`, () => {
    const colors = palette[mode];
    const labels = ['text', 'muted', 'success', 'warning', 'error'];
    const surfaces = ['background', 'surface'];
    for (const role of [...labels, ...surfaces, 'accent', 'onAccent', 'border']) {
      assert.match(colors?.[role], /^#[0-9a-f]{6}$/i, `${mode}.${role} needs #RRGGBB`);
    }
    function check(fg, bg, minimum) {
      const a = luminance(colors[fg]), b = luminance(colors[bg]);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      assert.ok(ratio >= minimum, `${mode} ${fg} on ${bg} has ${ratio.toFixed(2)}:1, needs ${minimum}:1`);
    }
    for (const bg of surfaces) {
      for (const label of labels) check(label, bg, 4.5);
      check('accent', bg, 3);
    }
    check('onAccent', 'accent', 4.5);
  });
}
