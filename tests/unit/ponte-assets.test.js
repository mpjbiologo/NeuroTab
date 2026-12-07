// A página do QR da Ponte na bandeja (0.9.7.9) usa a mesma biblioteca de QR da extensão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('ponte/web/qrcode.js é a mesma cópia de src/vendor/qrcode.js', () => {
  const a = readFileSync(new URL('../../src/vendor/qrcode.js', import.meta.url), 'utf8');
  const b = readFileSync(new URL('../../ponte/web/qrcode.js', import.meta.url), 'utf8');
  assert.equal(a, b, 'copie src/vendor/qrcode.js para ponte/web/qrcode.js');
  assert.match(b, /export default qrcode;/, 'a Ponte tira esta linha ao servir');
});
