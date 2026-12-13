import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPresetsForCategory,
  isValidImageSource,
  normalizeImageUrl,
  resolveCustomImage,
} from './imageLogic';

test('normalizeImageUrl trims surrounding whitespace', () => {
  assert.equal(
    normalizeImageUrl('  https://example.com/banner.png  '),
    'https://example.com/banner.png'
  );
});

test('isValidImageSource accepts https, http, data:image, and root-relative paths', () => {
  assert.equal(isValidImageSource('https://example.com/avatar.png'), true);
  assert.equal(isValidImageSource('http://localhost:3000/img.jpg'), true);
  assert.equal(isValidImageSource('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isValidImageSource('/assets/banner.webp'), true);
});

test('isValidImageSource rejects empty, unsafe, and malformed URLs', () => {
  assert.equal(isValidImageSource(''), false);
  assert.equal(isValidImageSource('   '), false);
  assert.equal(isValidImageSource('javascript:alert(1)'), false);
  assert.equal(isValidImageSource('not-a-valid-url'), false);
  assert.equal(isValidImageSource('//protocol-relative.example/img.png'), false);
});

test('resolveCustomImage falls back cleanly when custom source is missing or invalid', () => {
  const fallback = 'https://example.com/default.png';
  assert.equal(resolveCustomImage(undefined, fallback), fallback);
  assert.equal(resolveCustomImage('javascript:void(0)', fallback), fallback);
  assert.equal(
    resolveCustomImage(' https://example.com/custom.png ', fallback),
    'https://example.com/custom.png'
  );
});

test('getPresetsForCategory filters avatar and banner presets accurately', () => {
  const avatars = getPresetsForCategory('avatar');
  const banners = getPresetsForCategory('banner');
  const all = getPresetsForCategory('all');
  assert.ok(avatars.length >= 3);
  assert.ok(banners.length >= 6);
  assert.equal(all.length, avatars.length + banners.length);
  assert.ok(avatars.every((item) => item.category === 'avatar'));
  assert.ok(banners.every((item) => item.category === 'banner'));
});
