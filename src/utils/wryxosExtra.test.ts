import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatElapsed,
  formatShortCwd,
  stripAnsi,
} from '../devzone/wryxos/system/terminalText';
import {
  clearMemoryStoreForTests,
  readStoredJson,
  removeStoredJson,
  writeStoredJson,
} from '../devzone/wryxos/system/store';
import {
  checkPermission,
  createDefaultPolicies,
  getAllPolicies,
  sanitizePath,
  validateInput,
  validatePath,
} from '../devzone/wryxos/system/security';
import {
  extensionOf,
  getAssociationForPath,
  getDefaultAppForPath,
  openPath,
  registerOpenPathHandler,
} from '../devzone/wryxos/system/openWith';
import {
  configureOffline,
  getOfflineConfig,
  getPendingSyncTasks,
  processSyncQueue,
  queueSyncTask,
  registerSyncHandler,
} from '../devzone/wryxos/system/offline';

test('stripAnsi removes CSI, OSC and carriage returns while keeping text', () => {
  assert.equal(stripAnsi('\u001b[31mred\u001b[0m plain'), 'red plain');
  assert.equal(stripAnsi('\u001b]0;title\u0007prompt$ '), 'prompt$ ');
  assert.equal(stripAnsi('line1\r\nline2'), 'line1\nline2');
  assert.equal(stripAnsi('no escapes'), 'no escapes');
});

test('formatElapsed clamps invalid durations and pads fields', () => {
  assert.equal(formatElapsed(0), '0:00:00');
  assert.equal(formatElapsed(-5000), '0:00:00');
  assert.equal(formatElapsed(Number.NaN), '0:00:00');
  assert.equal(formatElapsed(61_000), '0:01:01');
  assert.equal(formatElapsed(3_661_000), '1:01:01');
});

test('formatShortCwd abbreviates the home directory only', () => {
  assert.equal(formatShortCwd('/home/wryx'), '~');
  assert.equal(formatShortCwd('/home/wryx/projects/app'), '~/projects/app');
  assert.equal(formatShortCwd('/etc'), '/etc');
});

test('metadata store round-trips JSON and survives corrupt entries', () => {
  clearMemoryStoreForTests();
  const key = 'test-store-key';
  assert.deepEqual(readStoredJson(key, { fallback: true }), { fallback: true });
  assert.equal(writeStoredJson(key, { count: 2, items: ['a'] }), true);
  assert.deepEqual(readStoredJson(key, null), { count: 2, items: ['a'] });
  removeStoredJson(key);
  assert.deepEqual(readStoredJson(key, { fallback: true }), { fallback: true });
  clearMemoryStoreForTests();
});

test('security path and input validation rejects traversal and blocked paths', () => {
  assert.equal(sanitizePath('/home//wryx/./file'), '/home/wryx/./file');
  assert.equal(sanitizePath('/home/wryx/'), '/home/wryx');
  assert.equal(validatePath('/home/wryx/projects/file.ts').valid, true);
  assert.equal(validatePath('/home/wryx/../../etc/passwd').valid, false);
  assert.equal(validatePath('/etc/hosts').valid, false);
  assert.equal(validatePath('relative', '/home/wryx').valid, false);
  assert.equal(validateInput('hello\nworld').valid, true);
  assert.equal(validateInput('bad\u0000byte').valid, false);
  assert.equal(validateInput('bell\u0007').valid, false);
});

test('security policies expose real policies and allow/deny by rule', () => {
  createDefaultPolicies();
  const names = getAllPolicies().map((p) => p.name).sort();
  assert.deepEqual(names, ['filesystem', 'network', 'process', 'settings']);

  const allowedRead = checkPermission({ resource: '/home/wryx/projects/a.ts', action: 'read' });
  assert.equal(allowedRead.granted, true);
  const deniedRoot = checkPermission({ resource: '/root/secret', action: 'read' });
  assert.equal(deniedRoot.granted, false);

  const protectedKill = checkPermission({
    resource: 'process:1',
    action: 'kill',
    metadata: { protected: true },
  });
  assert.equal(protectedKill.granted, false);
  const normalKill = checkPermission({
    resource: 'process:42',
    action: 'kill',
    metadata: { protected: false },
  });
  assert.equal(normalKill.granted, true);
});

test('WryxOpen resolves file associations and dispatches to a handler', async () => {
  assert.equal(extensionOf('/home/wryx/projects/a.TS'), '.ts');
  assert.equal(extensionOf('/home/wryx/Makefile'), '');
  assert.equal(getDefaultAppForPath('/home/wryx/notes.md'), 'editor');
  assert.equal(getDefaultAppForPath('/home/wryx/deploy.sh'), 'terminal');
  assert.equal(getDefaultAppForPath('/home/wryx/image.bin'), null);
  assert.equal(getAssociationForPath('/home/wryx/app.json')?.label, 'WryxCode');

  const missingAssoc = await openPath('/home/wryx/image.bin');
  assert.equal(missingAssoc.ok, false);

  const opened: Array<{ path: string; appId: string }> = [];
  const dispose = registerOpenPathHandler(async (path, appId) => {
    opened.push({ path, appId });
    return path.endsWith('.md');
  });
  try {
    const ok = await openPath('/home/wryx/notes.md');
    assert.equal(ok.ok, true);
    assert.equal(ok.appId, 'editor');
    assert.deepEqual(opened, [{ path: '/home/wryx/notes.md', appId: 'editor' }]);

    const explicit = await openPath('/home/wryx/notes.md', 'terminal');
    assert.equal(explicit.ok, true);
    assert.equal(explicit.appId, 'terminal');

    const failed = await openPath('/home/wryx/data.json');
    assert.equal(failed.ok, false);
    assert.match(failed.error ?? '', /Could not open/);
  } finally {
    dispose();
  }

  const noHandler = await openPath('/home/wryx/notes.md');
  assert.equal(noHandler.ok, false);
  assert.match(noHandler.error ?? '', /No WryxOpen handler/);
});

test('offline sync queue runs registered handlers and drops completed tasks', async () => {
  configureOffline({ backgroundSyncEnabled: true });
  assert.equal(getOfflineConfig().backgroundSyncEnabled, true);

  const handled: any[] = [];
  const dispose = registerSyncHandler('test:noop', (payload) => {
    handled.push(payload);
  });
  try {
    queueSyncTask({
      type: 'custom',
      payload: { handler: 'test:noop', value: 7 },
      maxRetries: 2,
    });
    assert.equal(getPendingSyncTasks().length, 1);

    await processSyncQueue();
    assert.equal(getPendingSyncTasks().length, 0);
    assert.equal(handled.length, 1);
    assert.equal(handled[0].value, 7);
  } finally {
    dispose();
  }

  // A custom task without a registered handler is retried and then dropped
  // once maxRetries is exhausted, rather than silently succeeding.
  queueSyncTask({
    type: 'custom',
    payload: { handler: 'test:missing' },
    maxRetries: 1,
  });
  const originalError = console.error;
  console.error = () => {};
  try {
    await processSyncQueue();
  } finally {
    console.error = originalError;
  }
  assert.equal(getPendingSyncTasks().length, 0);
});
