import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanAptCache,
  getAptPackageInfo,
  getLinuxSettings,
  getLinuxStorageInfo,
  installAptPackage,
  isSafeLinuxCliCommand,
  isValidAptQuery,
  isValidDebianPackageName,
  isValidLinuxDistroName,
  launchLinuxGuiApplication,
  listAptSources,
  listAptUpdates,
  listInstalledAptPackages,
  linuxLogsFromResponse,
  removeAptPackage,
  resolveLinuxApplication,
  saveLinuxSettings,
  searchAptPackages,
  selectUbuntuDistro,
  updateAptIndex,
  upgradeAptPackage,
} from '../devzone/wryxos/system/linuxPackages';
import type { WslDistro } from '../devzone/wryxos/system/companion';
import {
  computeLinuxCpuUsage,
  describeLinuxProcessState,
} from '../devzone/wryxos/system/linuxSystem';
import {
  clearMemoryStoreForTests,
  writeStoredJson,
} from '../devzone/wryxos/system/store';
import {
  actionLabel,
  errorMessage,
  fallbackMetadata,
  linuxDistroIsValid,
  metadataFromInstalled,
  sanitizeInstalledRecords,
  sanitizeLinuxPackageInfo,
  sanitizeLinuxSearchResults,
  sanitizeLinuxSources,
  sanitizeLinuxStorage,
  sanitizeLinuxUpdates,
  sanitizeResolvedLinuxApp,
  settleWithin,
} from '../devzone/wryxos/components/wryxpkg/controllerHelpers';
import type { PackageInfo } from '../devzone/wryxos/system/packages';

const distro = (name: string, overrides: Partial<WslDistro> = {}): WslDistro => ({
  name,
  state: 'stopped',
  version: 2,
  isDefault: false,
  ...overrides,
});

test('browser-side Debian, query, distro and CLI validators reject unsafe input', () => {
  assert.equal(isValidDebianPackageName('htop'), true);
  assert.equal(isValidDebianPackageName('libstdc++6'), true);
  assert.equal(isValidDebianPackageName('g++-12'), true);
  assert.equal(isValidDebianPackageName(''), false);
  assert.equal(isValidDebianPackageName('Htop'), false);
  assert.equal(isValidDebianPackageName('htop; rm -rf /'), false);
  assert.equal(isValidDebianPackageName('-oops'), false);
  assert.equal(isValidDebianPackageName('a'.repeat(65)), false);
  assert.equal(isValidDebianPackageName(42), false);

  assert.equal(isValidAptQuery('htop'), true);
  assert.equal(isValidAptQuery('  python3-pip '), true);
  assert.equal(isValidAptQuery('web server'), true);
  assert.equal(isValidAptQuery(''), false);
  assert.equal(isValidAptQuery('htop && whoami'), false);
  assert.equal(isValidAptQuery('a'.repeat(65)), false);
  assert.equal(isValidAptQuery(null), false);

  assert.equal(isSafeLinuxCliCommand('firefox'), true);
  assert.equal(isSafeLinuxCliCommand('python3.11'), true);
  assert.equal(isSafeLinuxCliCommand('/usr/bin/firefox'), false);
  assert.equal(isSafeLinuxCliCommand('fire fox'), false);
  assert.equal(isSafeLinuxCliCommand('firefox;id'), false);
  assert.equal(isSafeLinuxCliCommand('$(whoami)'), false);
  assert.equal(isSafeLinuxCliCommand('a'.repeat(65)), false);
  assert.equal(isSafeLinuxCliCommand(undefined), false);

  assert.equal(isValidLinuxDistroName('Ubuntu-22.04'), true);
  assert.equal(isValidLinuxDistroName('Ubuntu'), true);
  assert.equal(isValidLinuxDistroName('Ubuntu; id'), false);
  assert.equal(isValidLinuxDistroName('-Ubuntu'), false);
  assert.equal(isValidLinuxDistroName(''), false);
  assert.equal(linuxDistroIsValid('Ubuntu'), true);
  assert.equal(linuxDistroIsValid('..'), false);
});

test('Linux settings default safely, sanitize persisted data and persist patches', () => {
  clearMemoryStoreForTests();
  assert.deepEqual(getLinuxSettings(), { defaultDistro: null, checkUpdatesOnOpen: false });

  assert.deepEqual(saveLinuxSettings({ defaultDistro: 'Ubuntu-22.04', checkUpdatesOnOpen: true }), {
    defaultDistro: 'Ubuntu-22.04',
    checkUpdatesOnOpen: true,
  });
  assert.deepEqual(getLinuxSettings(), { defaultDistro: 'Ubuntu-22.04', checkUpdatesOnOpen: true });

  // Invalid distro selections reset the default instead of persisting unsafe names.
  assert.equal(saveLinuxSettings({ defaultDistro: 'Ubuntu; rm -rf /' }).defaultDistro, null);
  assert.deepEqual(getLinuxSettings(), { defaultDistro: null, checkUpdatesOnOpen: true });

  writeStoredJson('wryxos-linux-settings-v1', { defaultDistro: '../bad', checkUpdatesOnOpen: 'yes' });
  assert.deepEqual(getLinuxSettings(), { defaultDistro: null, checkUpdatesOnOpen: false });
  clearMemoryStoreForTests();
});

test('selectUbuntuDistro honours explicit choice, saved default, Ubuntu name, then default', () => {
  clearMemoryStoreForTests();
  const distros = [
    distro('docker-desktop', { isDefault: true }),
    distro('Debian'),
    distro('Ubuntu-22.04'),
  ];

  assert.equal(selectUbuntuDistro(distros, 'Debian')?.name, 'Debian');
  assert.equal(selectUbuntuDistro(distros, 'NotInstalled')?.name, 'Ubuntu-22.04');
  assert.equal(selectUbuntuDistro([], 'Ubuntu'), null);

  saveLinuxSettings({ defaultDistro: 'docker-desktop' });
  assert.equal(selectUbuntuDistro(distros)?.name, 'docker-desktop');

  saveLinuxSettings({ defaultDistro: null });
  assert.equal(selectUbuntuDistro(distros)?.name, 'Ubuntu-22.04');

  assert.equal(selectUbuntuDistro([distro('Debian'), distro('Alpine', { isDefault: true })])?.name, 'Alpine');
  assert.equal(selectUbuntuDistro([distro('Debian'), distro('Alpine')])?.name, 'Debian');
  clearMemoryStoreForTests();
});

test('linuxLogsFromResponse keeps stdout, stderr and error without duplication', () => {
  assert.deepEqual(
    linuxLogsFromResponse({ ok: true, action: 'install', distro: 'Ubuntu', stdout: ' out \n', stderr: ' err ' }),
    ['out', 'err'],
  );
  assert.deepEqual(
    linuxLogsFromResponse({ ok: false, action: 'install', distro: 'Ubuntu', stderr: 'E: boom', error: 'E: boom' }),
    ['E: boom'],
  );
  assert.deepEqual(
    linuxLogsFromResponse({ ok: false, action: 'install', distro: 'Ubuntu', stdout: 'o', error: 'explain' }),
    ['o', 'explain'],
  );
  assert.deepEqual(linuxLogsFromResponse({ ok: true, action: 'install', distro: 'Ubuntu' }), []);

  const many = linuxLogsFromResponse({
    ok: false,
    action: 'install',
    distro: 'Ubuntu',
    stdout: 'ok',
    stderr: Array.from({ length: 20 }, (_, index) => `line-${index}`).join('\n'),
  });
  assert.equal(many.length, 2);
  assert.equal(many[1].endsWith('line-19'), true);
  const long = linuxLogsFromResponse({ ok: true, action: 'install', distro: 'Ubuntu', stdout: 'x'.repeat(5000) });
  assert.equal(long[0].length, 4000);
  assert.equal(long[0].endsWith('x'), true);
});

test('Linux service rejects invalid requests before touching the bridge', async () => {
  const badDistro = 'Ubuntu; id';
  const validDistro = 'Ubuntu';

  assert.deepEqual(await searchAptPackages(badDistro, 'htop'), {
    ok: false,
    action: 'search',
    distro: badDistro,
    error: 'Invalid distribution name',
  });
  assert.equal((await searchAptPackages(validDistro, 'htop && id')).ok, false);
  assert.equal((await getAptPackageInfo(badDistro, 'htop')).ok, false);
  assert.equal((await getAptPackageInfo(validDistro, 'bad name')).ok, false);
  assert.equal((await listInstalledAptPackages(badDistro)).ok, false);
  assert.equal((await listAptUpdates(badDistro)).ok, false);
  assert.equal((await getLinuxStorageInfo(badDistro)).ok, false);
  assert.equal((await listAptSources(badDistro)).ok, false);
  assert.equal((await resolveLinuxApplication(validDistro, '../bad')).ok, false);
  assert.equal((await launchLinuxGuiApplication(validDistro, 'bad name')).ok, false);

  const badDistroResult = await installAptPackage(badDistro, 'htop');
  assert.equal(badDistroResult.ok, false);
  assert.equal(badDistroResult.error, 'Invalid distribution name');
  assert.deepEqual(badDistroResult.logs, ['Invalid distribution name']);

  const badPackage = await installAptPackage(validDistro, '); rm -rf /');
  assert.equal(badPackage.ok, false);
  assert.equal(badPackage.error, 'Invalid package name');
  assert.deepEqual(badPackage.logs, ['Invalid package name']);

  for (const result of [
    await installAptPackage(validDistro, 'Bad Name'),
    await removeAptPackage(validDistro, 'htop;id'),
    await upgradeAptPackage(validDistro, 'Bad Name'),
  ]) {
    assert.equal(result.ok, false);
    assert.equal(result.error, 'Invalid package name');
  }

  for (const result of [
    await removeAptPackage(badDistro, 'htop'),
    await upgradeAptPackage(badDistro, 'htop'),
    await updateAptIndex(badDistro),
    await cleanAptCache('Ubuntu 22.04'),
  ]) {
    assert.equal(result.ok, false);
    assert.equal(result.error, 'Invalid distribution name');
  }
});

test('controller sanitizers reject malformed payloads and bound strings', () => {
  assert.equal(sanitizeLinuxPackageInfo(null), undefined);
  assert.equal(sanitizeLinuxPackageInfo({ name: 'Bad Name', version: '1' }), undefined);
  assert.equal(sanitizeLinuxPackageInfo({ name: 'htop', version: '' }), undefined);
  const info = sanitizeLinuxPackageInfo({
    name: 'htop',
    version: ` ${'9'.repeat(120)} `,
    description: 'd'.repeat(1000),
    section: ' utils '.repeat(100),
    installed: true,
    installedSizeKb: -5,
    installedVersion: '3.0.0',
  });
  assert.ok(info);
  assert.equal(info.version.length, 80);
  assert.equal(info.description.length, 500);
  assert.equal(info.section?.length, 100);
  assert.equal(info.installed, true);
  assert.equal(info.installedSizeKb, undefined);
  assert.equal(info.installedVersion, '3.0.0');
  assert.equal(info.name, 'htop');
  assert.equal(sanitizeLinuxPackageInfo({ name: 'htop', version: '1', installed: 'yes' })?.installed, false);

  assert.equal(sanitizeLinuxStorage(null), null);
  assert.equal(sanitizeLinuxStorage({ diskTotalBytes: 10, diskUsedBytes: 5, diskAvailableBytes: 5 }), null);
  const storage = sanitizeLinuxStorage({
    diskTotalBytes: 100,
    diskUsedBytes: 40,
    diskAvailableBytes: 60,
    aptCacheBytes: 0,
  });
  assert.deepEqual(storage, { diskTotalBytes: 100, diskUsedBytes: 40, diskAvailableBytes: 60, aptCacheBytes: 0 });

  const installed = sanitizeInstalledRecords(
    [
      { name: 'htop', version: '3.0', architecture: 'amd64', summary: 'Process viewer' },
      { name: 'Bad Name', version: '1' },
      null,
      { name: 'firefox', version: `1${'0'.repeat(100)}`, architecture: 'amd64', summary: 's'.repeat(500) },
    ],
    'Ubuntu-22.04',
  );
  assert.equal(installed.length, 2);
  assert.equal(installed[0].distro, 'Ubuntu-22.04');
  assert.equal(installed[1].version.length, 80);
  assert.equal(installed[1].summary.length, 300);

  assert.deepEqual(
    sanitizeLinuxSearchResults([
      { name: 'htop', description: 'Interactive process viewer' },
      { name: '../evil', description: 'nope' },
      { name: 'vim', description: 42 },
      'x',
    ]).map((item) => item.name),
    ['htop', 'vim'],
  );

  const updates = sanitizeLinuxUpdates([
    { name: 'htop', currentVersion: '3.0', candidateVersion: '3.1' },
    { name: 'htop', currentVersion: '3.0', candidateVersion: '3.1' },
    { name: 'Bad!', currentVersion: '1', candidateVersion: '2' },
    { name: 'vim', currentVersion: 1, candidateVersion: '2' },
  ]);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].candidateVersion, '3.1');

  const sources = sanitizeLinuxSources([
    { file: '/etc/apt/sources.list', line: '  deb http://archive.ubuntu.com/ubuntu noble main  ' },
    { file: '/tmp/evil', line: 'deb http://evil' },
    { file: '/etc/apt/sources.list.d/extra.list', line: '   ' },
    { file: '/etc/apt/sources.list', line: 123 },
  ]);
  assert.deepEqual(sources, [{ file: '/etc/apt/sources.list', line: 'deb http://archive.ubuntu.com/ubuntu noble main' }]);

  assert.equal(sanitizeResolvedLinuxApp(null), null);
  assert.equal(sanitizeResolvedLinuxApp({ packageName: 'Bad Name' }), null);
  const resolved = sanitizeResolvedLinuxApp({
    packageName: 'firefox',
    installed: true,
    cliCommand: '../bin/firefox',
    desktopId: 'firefox; rm -rf /',
    guiSupported: true,
    wslgAvailable: true,
  });
  assert.ok(resolved);
  assert.equal(resolved.installed, true);
  assert.equal(resolved.cliCommand, undefined);
  assert.equal(resolved.desktopId, undefined);
  assert.equal(resolved.guiSupported, false);
  assert.equal(resolved.wslgAvailable, true);

  const goodResolved = sanitizeResolvedLinuxApp({
    packageName: 'firefox',
    installed: true,
    cliCommand: 'firefox',
    desktopId: 'firefox.desktop',
    guiSupported: true,
    wslgAvailable: false,
  });
  assert.deepEqual(goodResolved, {
    packageName: 'firefox',
    installed: true,
    cliCommand: 'firefox',
    desktopId: 'firefox.desktop',
    guiSupported: true,
    wslgAvailable: false,
  });
});

test('metadata and controller helpers shape fallback values safely', () => {
  assert.equal(errorMessage(new Error('boom')), 'boom');
  assert.equal(errorMessage('x'.repeat(3000)).length, 2000);
  assert.equal(errorMessage({ weird: true }), 'Unknown error');

  assert.equal(actionLabel('install'), 'Install');
  assert.equal(actionLabel('clean_cache'), 'Clean APT cache');
  assert.equal(actionLabel('update_index'), 'Update APT index');

  const fallback = fallbackMetadata('missing-app');
  assert.equal(fallback.id, 'missing-app');
  assert.equal(fallback.version, 'unknown');
  assert.deepEqual(fallback.dependencies, []);
  assert.equal(fallback.icon, 'apps');

  const pkg: PackageInfo = {
    manifest: {
      id: 'wryx-notes',
      name: 'Wryx Notes',
      version: '1.0.0',
      description: 'Notes',
      longDescription: 'Long notes',
      icon: 'note_alt',
      entryPoint: 'index.js',
      type: 'react',
      permissions: ['fs.read'],
      dependencies: [],
      publisher: 'WryxOS Project',
      category: 'Productivity',
      homepage: 'https://example.test',
      license: 'MIT',
      screenshots: ['data:image/svg+xml;base64,abc'],
    },
    installedAt: 1,
    updatedAt: 1,
    enabled: true,
    installPath: '/apps/wryx-notes@1.0.0',
    files: [],
    verified: true,
    checksum: '',
    signatureStatus: 'unsigned',
  };
  const metadata = metadataFromInstalled(pkg);
  assert.equal(metadata.name, 'Wryx Notes');
  assert.equal(metadata.longDescription, 'Long notes');
  assert.deepEqual(metadata.permissions, ['fs.read']);
  assert.equal(metadata.screenshots.length, 1);
});

test('Linux CPU delta and process state helpers report honest values', () => {
  assert.equal(computeLinuxCpuUsage(null, [100, 0, 50, 850, 0, 0, 0, 0]), null);
  assert.equal(computeLinuxCpuUsage([100, 0, 50, 850, 0, 0, 0, 0], [100, 0, 50, 850, 0, 0, 0, 0]), null);
  assert.equal(
    computeLinuxCpuUsage([100, 0, 50, 850, 0, 0, 0, 0], [250, 0, 100, 1150, 0, 0, 0, 0]),
    40,
  );
  assert.equal(computeLinuxCpuUsage([0, 0, 0, 0], [0, 0, 0, 1000]), 0);
  assert.equal(computeLinuxCpuUsage([0, 0, 0, 0], [1000, 0, 0, 0]), 100);

  assert.equal(describeLinuxProcessState('R'), 'Running');
  assert.equal(describeLinuxProcessState('Sl+'), 'Sleeping');
  assert.equal(describeLinuxProcessState('D'), 'Disk wait');
  assert.equal(describeLinuxProcessState('T'), 'Stopped');
  assert.equal(describeLinuxProcessState('Z'), 'Zombie');
  assert.equal(describeLinuxProcessState('I'), 'Idle');
  assert.equal(describeLinuxProcessState(''), 'Unknown');
});

test('settleWithin resolves, rejects and times out without leaking unhandled rejections', async () => {
  assert.deepEqual(await settleWithin(Promise.resolve(7), 100), { state: 'fulfilled', value: 7 });
  assert.deepEqual(await settleWithin(Promise.reject(new Error('nope')), 100), { state: 'rejected', error: 'nope' });
  assert.deepEqual(await settleWithin(new Promise(() => undefined), 5), { state: 'timeout' });
});
