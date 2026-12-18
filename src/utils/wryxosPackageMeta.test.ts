import test from 'node:test';
import assert from 'node:assert/strict';
import {
  comparePackageVersions,
  getRegistryMetadata,
  getRegistryStatus,
  isValidPackageId,
  parseRemoteRegistryPayload,
  sanitizeRegistryEntry,
} from '../devzone/wryxos/system/packages';
import { getBuiltinCatalogSources } from '../devzone/wryxos/system/packageCatalog';
import { clearMemoryStoreForTests } from '../devzone/wryxos/system/store';
import { ApplicationManager, appManager } from '../devzone/wryxos/system/applications';
import type { AppManifest } from '../devzone/wryxos/system/applications';

function entryWithManifest(manifest: Record<string, unknown> = {}, overrides: Record<string, unknown> = {}) {
  const content = JSON.stringify(manifest);
  return sanitizeRegistryEntry(
    {
      name: 'demo-app',
      version: '1.2.3',
      description: 'Fallback description',
      files: [
        { path: 'manifest.json', content },
        { path: 'index.js', content: 'export default function mount() {}' },
      ],
      dependencies: ['wryxos-core'],
      ...overrides,
    },
    'remote',
  )!;
}

test('built-in catalog entries are valid package IDs with usable React entry points', () => {
  const catalog = getBuiltinCatalogSources();
  assert.equal(catalog.length, 3);
  for (const item of catalog) {
    assert.equal(isValidPackageId(item.name), true, item.name);
    assert.equal(item.dependencies.length, 0);
    const entry = sanitizeRegistryEntry(
      {
        name: item.name,
        version: item.version,
        description: item.description,
        files: item.files,
        dependencies: item.dependencies,
      },
      'bundled',
    );
    assert.ok(entry, `${item.name} should sanitize`);
    assert.equal(entry.source, 'bundled');
    const manifestFile = item.files.find((file) => file.path === 'manifest.json');
    assert.ok(manifestFile);
    const manifest = JSON.parse(manifestFile.content);
    assert.equal(manifest.id, item.name);
    assert.equal(manifest.entryPoint, 'index.js');
    assert.ok(item.files.some((file) => file.path === manifest.entryPoint));

    const metadata = getRegistryMetadata(entry);
    assert.equal(metadata.id, item.name);
    assert.equal(metadata.name, manifest.name);
    assert.equal(metadata.version, item.version);
    assert.equal(metadata.publisher, 'WryxOS Project');
    assert.equal(metadata.icon, item.icon);
    assert.equal(metadata.type, 'react');
    assert.ok(metadata.screenshots.length > 0);
    assert.ok(metadata.longDescription.length > metadata.description.length - 1);
  }
});

test('packages report bundled registry status when no remote URL is configured', () => {
  const status = getRegistryStatus();
  assert.equal(status.source, 'bundled');
  assert.equal(status.url, null);
  assert.equal(status.lastError, null);
});

test('getRegistryMetadata falls back safely for malformed manifest fields', () => {
  const malformed = entryWithManifest({
    name: '  ',
    description: '  ',
    publisher: '',
    icon: '<script>',
    category: '',
    homepage: 'javascript:alert(1)',
    license: 'x'.repeat(200),
    screenshots: ['javascript:bad', 'https://example.test/shot.png', 'data:image/svg+xml;base64,abc', 7, 'x'.repeat(30000)],
    permissions: ['fs.read', 'bad permission', 'fs.read', 9],
    type: 'not-a-type',
    entryPoint: '../escape.js',
  });
  const metadata = getRegistryMetadata(malformed);
  assert.equal(metadata.id, 'demo-app');
  assert.equal(metadata.name, 'demo-app');
  assert.equal(metadata.description, 'Fallback description');
  assert.equal(metadata.longDescription, 'Fallback description');
  assert.equal(metadata.publisher, 'Unknown publisher');
  assert.equal(metadata.icon, 'apps');
  assert.equal(metadata.category, 'Other');
  assert.equal(metadata.homepage, undefined);
  assert.equal(metadata.license?.length, 80);
  assert.equal(metadata.type, 'react');
  assert.equal(metadata.entryPoint, undefined);
  assert.deepEqual(metadata.screenshots, ['https://example.test/shot.png', 'data:image/svg+xml;base64,abc']);
  // A permissions list containing any malformed entry is discarded as a whole.
  assert.deepEqual(metadata.permissions, []);
  assert.deepEqual(metadata.dependencies, ['wryxos-core']);
});

test('getRegistryMetadata keeps valid optional fields and rejects missing manifest', () => {
  const valid = entryWithManifest({
    name: 'Demo App',
    description: 'Short',
    longDescription: 'Long description',
    publisher: 'Acme',
    icon: 'rocket_launch',
    category: 'Utilities',
    homepage: 'https://example.test/app',
    license: 'MIT',
    permissions: ['fs.read', 'fs.write'],
    type: 'html',
    entryPoint: 'index.js',
  });
  const metadata = getRegistryMetadata(valid);
  assert.equal(metadata.name, 'Demo App');
  assert.equal(metadata.longDescription, 'Long description');
  assert.equal(metadata.publisher, 'Acme');
  assert.equal(metadata.icon, 'rocket_launch');
  assert.equal(metadata.category, 'Utilities');
  assert.equal(metadata.homepage, 'https://example.test/app');
  assert.equal(metadata.type, 'html');
  assert.equal(metadata.entryPoint, 'index.js');
  assert.deepEqual(metadata.permissions, ['fs.read', 'fs.write']);

  const noManifest = sanitizeRegistryEntry(
    {
      name: 'no-manifest',
      version: '1.0.0',
      description: 'desc',
      files: [{ path: 'index.js', content: 'x' }],
    },
    'remote',
  )!;
  const fallback = getRegistryMetadata(noManifest);
  assert.equal(fallback.id, 'no-manifest');
  assert.equal(fallback.description, 'desc');
  assert.equal(fallback.icon, 'apps');
});

test('package IDs and version comparison handle edge cases', () => {
  assert.equal(isValidPackageId('wryx-notes'), true);
  assert.equal(isValidPackageId('a'), true);
  assert.equal(isValidPackageId('Upper'), false);
  assert.equal(isValidPackageId('../escape'), false);
  assert.equal(isValidPackageId('a'.repeat(65)), false);
  assert.equal(isValidPackageId(null), false);

  assert.equal(comparePackageVersions('1.10.0', '1.2.0') > 0, true);
  assert.equal(comparePackageVersions('2.0.0', '2.0.0'), 0);
  assert.equal(comparePackageVersions('1.0.0', '1.0.1') < 0, true);
  assert.equal(comparePackageVersions('1.0.0', '1.0.0.1') < 0, true);
  assert.equal(comparePackageVersions('1.0-2', '1.0-10') < 0, true);
});

test('remote registry parser accepts empty payloads and rejects oversized/duplicate-only payloads', () => {
  assert.deepEqual(parseRemoteRegistryPayload([]), []);
  const entry = {
    name: 'demo-app',
    version: '1.0.0',
    description: 'demo',
    files: [{ path: 'index.js', content: 'x' }],
  };
  assert.equal(parseRemoteRegistryPayload([entry, { ...entry, description: 'dup' }]).length, 1);
  assert.throws(() => parseRemoteRegistryPayload(new Array(501).fill(entry)), /too many entries/);
});

function manifest(overrides: Partial<AppManifest> = {}): AppManifest {
  return {
    id: 'perm-test',
    name: 'Permission Test',
    version: '1.0.0',
    description: 'Test app',
    icon: 'apps',
    entryPoint: 'index.js',
    type: 'react',
    permissions: ['fs.read', 'fs.write'],
    ...overrides,
  };
}

test('permission grants are enforced, persisted per app and preserved across hydrate/update', async () => {
  clearMemoryStoreForTests();
  appManager.destroy();
  await appManager.install(manifest());
  assert.deepEqual(appManager.getGrantedPermissions('perm-test').sort(), ['fs.read', 'fs.write']);

  appManager.setPermissionGrant('perm-test', 'fs.write', false);
  assert.deepEqual(appManager.getGrantedPermissions('perm-test'), ['fs.read']);
  const permissions = appManager.getPermissions('perm-test');
  assert.deepEqual(
    permissions.map((permission) => `${permission.name}:${permission.granted}`),
    ['fs.read:true', 'fs.write:false'],
  );
  assert.throws(() => appManager.setPermissionGrant('perm-test', 'network.fetch', false), /does not declare/);
  assert.throws(() => appManager.setPermissionGrant('missing', 'fs.read', false), /not installed/);

  // Disabling hides granted permissions; re-enabling restores the saved decision.
  await appManager.disable('perm-test');
  assert.deepEqual(appManager.getGrantedPermissions('perm-test'), []);
  await appManager.enable('perm-test');
  assert.deepEqual(appManager.getGrantedPermissions('perm-test'), ['fs.read']);

  // Updating the manifest keeps explicit decisions; a newly declared
  // permission stays denied until the user grants or resets it.
  await appManager.update('perm-test', { version: '1.0.1', permissions: ['fs.read', 'fs.write', 'network.fetch'] });
  assert.deepEqual(appManager.getGrantedPermissions('perm-test'), ['fs.read']);

  // Resetting restores every declared permission.
  appManager.resetPermissions('perm-test');
  assert.deepEqual(appManager.getGrantedPermissions('perm-test').sort(), ['fs.read', 'fs.write', 'network.fetch']);

  // Revoking then hydrating keeps the persisted override.
  appManager.setPermissionGrant('perm-test', 'fs.read', false);
  appManager.destroy();
  const reloaded = new ApplicationManager();
  await reloaded.hydrate(manifest({ permissions: ['fs.read', 'fs.write'] }));
  assert.deepEqual(reloaded.getGrantedPermissions('perm-test'), ['fs.write']);
  reloaded.destroy();

  // A fresh install starts from defaults and clears stale overrides.
  appManager.destroy();
  await appManager.install(manifest());
  appManager.setPermissionGrant('perm-test', 'fs.write', false);
  await appManager.uninstall('perm-test');
  await appManager.install(manifest());
  assert.deepEqual(appManager.getGrantedPermissions('perm-test').sort(), ['fs.read', 'fs.write']);
  appManager.destroy();
  clearMemoryStoreForTests();
});

test('application manager validates manifests and handles hydrate metadata', async () => {
  clearMemoryStoreForTests();
  const manager = new ApplicationManager();
  await assert.rejects(() => manager.install(manifest({ id: 'Bad ID' })), /Invalid app ID/);
  await assert.rejects(() => manager.install(manifest({ id: 'ok-id', name: '' })), /name is required/);
  await assert.rejects(() => manager.install(manifest({ id: 'ok-id', version: '' })), /version is required/);
  await assert.rejects(() => manager.install(manifest({ id: 'ok-id', entryPoint: '' })), /Entry point/);
  await assert.rejects(() => manager.install(manifest({ id: 'ok-id', type: 'native' as never })), /Invalid app type/);

  await manager.hydrate(manifest({ id: 'hydrated' }), { enabled: false, installedAt: 111, updatedAt: 222 });
  const installation = manager.getInstallation('hydrated');
  assert.equal(installation?.enabled, false);
  assert.equal(installation?.installedAt, 111);
  assert.equal(installation?.updatedAt, 222);
  assert.equal(manager.isInstalled('hydrated'), true);
  assert.equal(manager.isEnabled('hydrated'), false);
  manager.destroy();
  clearMemoryStoreForTests();
});
