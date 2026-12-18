import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRegistryStatus,
  parseRemoteRegistryPayload,
  sanitizeRegistryEntry,
} from '../devzone/wryxos/system/packages';

function validEntry(overrides: Record<string, unknown> = {}) {
  return {
    name: 'demo-app',
    version: '1.2.3',
    description: 'Demo package',
    files: [
      { path: 'manifest.json', content: '{"id":"demo-app"}' },
      { path: 'dist/index.js', content: 'export default function mount() {}' },
    ],
    dependencies: ['wryxos-core'],
    publishedAt: 1_700_000_000_000,
    size: 1,
    source: 'bundled',
    ...overrides,
  };
}

test('registry entries are sanitized and cannot spoof source or size', () => {
  const entry = sanitizeRegistryEntry(
    validEntry({ checksum: 'A'.repeat(64) }),
    'remote',
  );
  assert.ok(entry);
  assert.equal(entry.name, 'demo-app');
  assert.equal(entry.source, 'remote');
  assert.notEqual(entry.size, 1);
  assert.ok(entry.size > 0);
  assert.equal(entry.checksum, 'a'.repeat(64));
  assert.deepEqual(entry.dependencies, ['wryxos-core']);
});

test('registry entries with unsafe paths or malformed fields are rejected', () => {
  for (const path of ['../escape.js', '/etc/passwd', 'a\\b.js', 'a//b.js', './manifest.json', '..']) {
    assert.equal(
      sanitizeRegistryEntry(validEntry({ files: [{ path, content: 'x' }] }), 'remote'),
      null,
      `path should be rejected: ${path}`,
    );
  }

  assert.equal(sanitizeRegistryEntry(validEntry({ files: [] }), 'remote'), null);
  assert.equal(sanitizeRegistryEntry(validEntry({ files: [{ path: 'a.js', content: 1 }] }), 'remote'), null);
  assert.equal(sanitizeRegistryEntry(validEntry({ name: 'Bad Name!' }), 'remote'), null);
  assert.equal(sanitizeRegistryEntry(validEntry({ version: '1.0 beta' }), 'remote'), null);
  assert.equal(sanitizeRegistryEntry(validEntry({ checksum: 'not-a-sha256' }), 'remote'), null);
  assert.equal(sanitizeRegistryEntry(validEntry({ dependencies: 'wryxos-core' }), 'remote'), null);
  assert.equal(sanitizeRegistryEntry(validEntry({ signature: 42 }), 'remote'), null);
  assert.equal(sanitizeRegistryEntry(null, 'remote'), null);
});

test('remote registry payload accepts arrays or { packages } and drops bad/duplicate rows', () => {
  const good = validEntry();
  const duplicate = validEntry({ description: 'Duplicate' });
  const bad = validEntry({ name: 'Bad!' });

  const fromArray = parseRemoteRegistryPayload([good, duplicate, bad]);
  assert.equal(fromArray.length, 1);
  assert.equal(fromArray[0].description, 'Demo package');

  const fromObject = parseRemoteRegistryPayload({ packages: [good] });
  assert.equal(fromObject.length, 1);

  assert.throws(() => parseRemoteRegistryPayload({ nope: true }), /JSON array or \{ packages/);
  assert.throws(() => parseRemoteRegistryPayload('nope'), /JSON array or \{ packages/);
  assert.throws(() => parseRemoteRegistryPayload([bad]), /no valid package entries/);
});

test('registry status reports the bundled catalog when no remote URL is configured', () => {
  const status = getRegistryStatus();
  assert.equal(status.source, 'bundled');
  assert.equal(status.url, null);
  assert.equal(status.lastError, null);
});
