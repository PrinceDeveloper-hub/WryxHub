import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LINUX_PACKAGE_ACTIONS,
  handleLinuxPackageRequest,
  isValidPackageName,
  isValidSearchQuery,
} from '../../companion/windows/src/linuxPackages';
import {
  decodeWslOutput,
  isAllowedShell,
  isValidDistroName,
  normalizeShell,
  parseWslListVerbose,
} from '../../companion/windows/src/wsl';
import {
  WSL_FS_ACTIONS,
  WSL_SYSTEM_ACTIONS,
  handleWslFsRequest,
  handleWslSystemRequest,
} from '../../companion/windows/src/linuxSystem';
import { COMPANION_PROTOCOL_VERSION } from '../../companion/windows/src/types';

test('companion and browser protocol versions stay in sync', () => {
  assert.equal(COMPANION_PROTOCOL_VERSION, '1.1');
});

test('companion package and query validators reject shell metacharacters', () => {
  assert.equal(isValidPackageName('htop'), true);
  assert.equal(isValidPackageName('libstdc++6'), true);
  assert.equal(isValidPackageName('-oops'), false);
  assert.equal(isValidPackageName('htop && id'), false);
  assert.equal(isValidPackageName(''), false);
  assert.equal(isValidSearchQuery(' web server '), true);
  assert.equal(isValidSearchQuery('htop; rm -rf /'), false);
  assert.equal(isValidSearchQuery(''), false);
  assert.equal(isValidSearchQuery('a'.repeat(65)), false);
  assert.equal(LINUX_PACKAGE_ACTIONS.includes('install'), true);
  assert.equal(LINUX_PACKAGE_ACTIONS.includes('launch_gui'), true);
  assert.equal(LINUX_PACKAGE_ACTIONS.length, 15);
});

test('companion handler rejects invalid actions, distro names, packages and passwords before spawning', async () => {
  const invalidDistro = await handleLinuxPackageRequest({
    distro: 'Ubuntu; rm -rf /',
    action: 'system_info',
  });
  assert.equal(invalidDistro.ok, false);
  assert.equal(invalidDistro.error, 'Invalid distribution name');

  const unsupported = await handleLinuxPackageRequest({
    distro: 'Ubuntu',
    action: 'shell' as never,
  });
  assert.equal(unsupported.ok, false);
  assert.match(unsupported.error ?? '', /Unsupported Linux package action/);

  const badSearch = await handleLinuxPackageRequest({
    distro: 'Ubuntu',
    action: 'search',
    query: 'htop && id',
  });
  assert.equal(badSearch.ok, false);
  assert.equal(badSearch.error, 'Invalid package search query');

  const badInfo = await handleLinuxPackageRequest({
    distro: 'Ubuntu',
    action: 'info',
    packageName: 'Bad Name',
  });
  assert.equal(badInfo.ok, false);
  assert.equal(badInfo.error, 'Invalid package name');

  for (const action of ['install', 'upgrade', 'remove', 'resolve', 'launch_gui'] as const) {
    const response = await handleLinuxPackageRequest({
      distro: 'Ubuntu',
      action,
      packageName: '../escape',
    });
    assert.equal(response.ok, false, action);
    assert.equal(response.error, 'Invalid package name', action);
  }

  const badPassword = await handleLinuxPackageRequest({
    distro: 'Ubuntu',
    action: 'install',
    packageName: 'htop',
    password: 'line1\nline2',
  });
  assert.equal(badPassword.ok, false);
  assert.equal(badPassword.error, 'Invalid password format');

  const badSudoPassword = await handleLinuxPackageRequest({
    distro: 'Ubuntu',
    action: 'check_sudo',
    password: 'a\u0000b',
  });
  assert.equal(badSudoPassword.ok, false);
  assert.equal(badSudoPassword.authRequired, true);
  assert.equal(badSudoPassword.error, 'Invalid password format');
});

test('companion WSL helpers validate distros/shells and parse output', () => {
  assert.equal(isValidDistroName('Ubuntu-22.04'), true);
  assert.equal(isValidDistroName('Ubuntu; id'), false);
  assert.equal(isAllowedShell('bash'), true);
  assert.equal(isAllowedShell('cmd.exe'), false);
  assert.equal(normalizeShell('zsh'), 'zsh');
  assert.equal(normalizeShell('powershell'), 'bash');

  assert.equal(decodeWslOutput(Buffer.from('hello\r\nworld', 'utf8')), 'hello\nworld');
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Ubuntu', 'utf16le')]);
  assert.equal(decodeWslOutput(utf16), 'Ubuntu');
  assert.equal(decodeWslOutput(Buffer.from('Ubuntu', 'utf16le')), 'Ubuntu');

  const parsed = parseWslListVerbose(
    [
      '  NAME            STATE           VERSION',
      '* Ubuntu          Stopped         2',
      '  docker-desktop  Running         2',
      '  installing-one  Installing      1',
    ].join('\n'),
  );
  assert.deepEqual(parsed, [
    { name: 'Ubuntu', state: 'stopped', version: 2, isDefault: true },
    { name: 'docker-desktop', state: 'running', version: 2, isDefault: false },
    { name: 'installing-one', state: 'installing', version: 1, isDefault: false },
  ]);
});

test('companion WSL fs/system handlers validate inputs before spawning wsl.exe', async () => {
  assert.deepEqual(WSL_FS_ACTIONS, [
    'list',
    'stat',
    'read',
    'write',
    'mkdir',
    'delete',
    'rename',
    'copy',
    'exists',
  ]);
  assert.deepEqual(WSL_SYSTEM_ACTIONS, ['system_info', 'processes', 'kill']);

  const badDistro = await handleWslFsRequest({ distro: 'Ubuntu; id', action: 'list', path: '/' });
  assert.equal(badDistro.ok, false);
  assert.equal(badDistro.code, 'invalid');

  const badAction = await handleWslFsRequest({
    distro: 'Ubuntu',
    action: 'chmod' as never,
    path: '/tmp',
  });
  assert.equal(badAction.ok, false);
  assert.equal(badAction.code, 'invalid');

  for (const path of ['relative/path', '', '/tmp/bad\npath', `/tmp/${'a'.repeat(5000)}`]) {
    const result = await handleWslFsRequest({ distro: 'Ubuntu', action: 'list', path });
    assert.equal(result.ok, false, JSON.stringify(path.slice(0, 20)));
    assert.equal(result.code, 'invalid');
  }

  const missingDestination = await handleWslFsRequest({
    distro: 'Ubuntu',
    action: 'rename',
    path: '/tmp/a',
  });
  assert.equal(missingDestination.ok, false);
  assert.equal(missingDestination.code, 'invalid');

  const badWrite = await handleWslFsRequest({
    distro: 'Ubuntu',
    action: 'write',
    path: '/tmp/a',
  });
  assert.equal(badWrite.ok, false);
  assert.equal(badWrite.code, 'invalid');

  const tooLargeWrite = await handleWslFsRequest({
    distro: 'Ubuntu',
    action: 'write',
    path: '/tmp/a',
    content: 'x'.repeat(1024 * 1024 + 1),
  });
  assert.equal(tooLargeWrite.ok, false);
  assert.equal(tooLargeWrite.code, 'too_large');

  const badSystemAction = await handleWslSystemRequest({
    distro: 'Ubuntu',
    action: 'shutdown' as never,
  });
  assert.equal(badSystemAction.ok, false);
  assert.equal(badSystemAction.code, 'invalid');

  for (const pid of [0, -1, 1.5, Number.NaN, 5000000]) {
    const result = await handleWslSystemRequest({ distro: 'Ubuntu', action: 'kill', pid });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'invalid');
  }

  const pidOne = await handleWslSystemRequest({ distro: 'Ubuntu', action: 'kill', pid: 1 });
  assert.equal(pidOne.ok, false);
  assert.equal(pidOne.code, 'permission_denied');
});
