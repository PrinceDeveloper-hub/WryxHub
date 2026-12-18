import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearMemoryStoreForTests,
  readStoredJson,
  writeStoredJson,
} from '../devzone/wryxos/system/store';
import {
  buildUnifiedInstalledItems,
  cancelPkgTask,
  clearFinishedQueueTasks,
  clearPkgHistory,
  consumePendingWryxosAppLaunch,
  enqueuePkgTask,
  formatPkgBytes,
  getPkgHistory,
  getPkgQueueTasks,
  getWryxPkgSettings,
  isTerminalPackageStage,
  linuxPackageIcon,
  pkgOriginLabel,
  requestWryxosAppLaunch,
  resetPkgQueueForTests,
  resetWryxosLaunchForTests,
  sanitizePkgLogs,
  saveWryxPkgSettings,
  subscribePkgQueue,
  subscribeWryxosAppLaunch,
} from '../devzone/wryxos/system/wryxPkgService';
import type { PackageInfo } from '../devzone/wryxos/system/packages';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function waitFor(predicate: () => boolean, timeoutMs = 1500): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error('Timed out waiting for condition');
    await flush();
  }
}

function resetAll(): void {
  resetPkgQueueForTests();
  resetWryxosLaunchForTests();
  clearPkgHistory();
  clearMemoryStoreForTests();
}

function fakeInstalled(overrides: Partial<PackageInfo> = {}): PackageInfo {
  return {
    manifest: {
      id: 'wryx-notes',
      name: 'Wryx Notes',
      version: '1.0.0',
      description: 'Notes',
      icon: 'note_alt',
      entryPoint: 'index.js',
      type: 'react',
      permissions: ['fs.read'],
      dependencies: [],
      category: 'Productivity',
      repository: 'bundled://wryxos-pkg',
    },
    installedAt: 1000,
    updatedAt: 1000,
    enabled: true,
    installPath: '/apps/wryx-notes@1.0.0',
    files: ['/apps/wryx-notes@1.0.0/index.js'],
    verified: true,
    checksum: 'a'.repeat(64),
    signatureStatus: 'unsigned',
    ...overrides,
  };
}

test('WryxPKG settings default, persist and reject malformed stored values', () => {
  resetAll();
  assert.deepEqual(getWryxPkgSettings(), { confirmLinuxChanges: true, checkWryxosUpdatesOnOpen: false });

  const saved = saveWryxPkgSettings({ checkWryxosUpdatesOnOpen: true });
  assert.deepEqual(saved, { confirmLinuxChanges: true, checkWryxosUpdatesOnOpen: true });
  assert.deepEqual(getWryxPkgSettings(), saved);

  // Non-boolean values are coerced rather than persisted into typed state.
  const coerced = saveWryxPkgSettings({ confirmLinuxChanges: 'yes' as unknown as boolean });
  assert.equal(coerced.confirmLinuxChanges, false);

  writeStoredJson('wryxos-wryxpkg-settings-v1', { confirmLinuxChanges: 'nope', checkWryxosUpdatesOnOpen: 1 });
  assert.deepEqual(getWryxPkgSettings(), { confirmLinuxChanges: true, checkWryxosUpdatesOnOpen: false });
  resetAll();
});

test('history sanitizes untrusted entries and keeps newest first', () => {
  resetAll();
  writeStoredJson('wryxos-pkg-history-v1', [
    {
      id: 'ok',
      origin: 'wryxos',
      packageId: 'wryx-notes',
      name: 'Wryx Notes',
      action: 'install',
      result: 'Completed',
      timestamp: 10,
      durationMs: 5,
      source: 'Bundled WryxOS catalog',
      logs: ['line 1', '   ', 42, 'x'.repeat(5000)],
    },
    { id: 'bad-origin', origin: 'windows', packageId: 'x', name: 'X', action: 'install', result: 'Completed', timestamp: 20 },
    { id: 'bad-action', origin: 'linux', packageId: 'htop', name: 'htop', action: 'explode', result: 'Failed', timestamp: 21 },
    { id: 'bad-time', origin: 'linux', packageId: 'htop', name: 'htop', action: 'install', result: 'Failed', timestamp: Number.NaN },
    'not-an-object',
    { id: 'newer', origin: 'linux', packageId: 'htop', name: 'htop', action: 'install', result: 'Completed', timestamp: 30, durationMs: -4, source: 's'.repeat(500) },
  ]);

  const history = getPkgHistory();
  assert.deepEqual(history.map((entry) => entry.id), ['newer', 'ok']);
  assert.equal(history[0].durationMs, 0);
  assert.equal(history[0].source.length, 300);
  assert.deepEqual(history[1].logs?.length, 2);
  assert.equal(history[1].logs?.[0], 'line 1');
  assert.equal(history[1].logs?.[1].length, 4000);
  resetAll();
});

test('sanitizePkgLogs bounds entry count, trims and keeps the latest lines', () => {
  const logs = sanitizePkgLogs(Array.from({ length: 30 }, (_, index) => ` line-${index} `));
  assert.equal(logs.length, 20);
  assert.equal(logs[0], 'line-10');
  assert.equal(logs[19], 'line-29');
  assert.deepEqual(sanitizePkgLogs(null), []);
  assert.deepEqual(sanitizePkgLogs(['', '  ', 3]), []);
});

test('queue runs sequentially, forwards active stages and derives terminal stages from results', async () => {
  resetAll();
  let releaseFirst!: (value: { ok: boolean; version?: string; logs?: string[] }) => void;
  let firstContext: { signal: AbortSignal; setStage: (stage: any, detail?: string) => void } | null = null;
  const stages: string[] = [];
  let settledCount = 0;

  const firstId = enqueuePkgTask({
    origin: 'wryxos',
    packageId: 'wryx-notes',
    name: 'Wryx Notes',
    action: 'install',
    source: 'Bundled WryxOS catalog',
    run: (context) => {
      firstContext = context;
      context.setStage('Installing', 'writing files');
      context.setStage('Completed', 'must be ignored');
      return new Promise((resolve) => {
        releaseFirst = resolve;
      });
    },
    onSettled: () => {
      settledCount += 1;
    },
  });

  assert.ok(firstId);
  const secondId = enqueuePkgTask({
    origin: 'wryxos',
    packageId: 'wryx-calc',
    name: 'Wryx Calculator',
    action: 'install',
    source: 'Bundled WryxOS catalog',
    run: async (context) => {
      context.setStage('Configuring');
      return { ok: true, version: '1.0.0' };
    },
    onSettled: () => {
      settledCount += 1;
    },
  });

  const unsubscribe = subscribePkgQueue(() => {
    const task = getPkgQueueTasks().find((entry) => entry.id === firstId);
    if (task && !stages.includes(task.stage)) stages.push(task.stage);
  });

  await waitFor(() => firstContext !== null);
  // The first task is active; the second is still waiting and must not run yet.
  assert.equal(getPkgQueueTasks().find((entry) => entry.id === firstId)?.stage, 'Installing');
  assert.equal(getPkgQueueTasks().find((entry) => entry.id === secondId)?.stage, 'Waiting');

  firstContext!.setStage('Downloading', 'local bundle');
  assert.equal(getPkgQueueTasks().find((entry) => entry.id === firstId)?.stage, 'Downloading');

  // Cancelling the waiting task acts immediately without touching the active one.
  assert.equal(cancelPkgTask(secondId), true);
  assert.equal(getPkgQueueTasks().find((entry) => entry.id === secondId)?.stage, 'Cancelled');
  assert.equal(getPkgQueueTasks().find((entry) => entry.id === secondId)?.error, 'Cancelled before start');
  assert.equal(settledCount, 1);

  // A late terminal stage call cannot finish the task early.
  firstContext!.setStage('Completed', 'ignored');
  assert.equal(getPkgQueueTasks().find((entry) => entry.id === firstId)?.stage, 'Downloading');

  releaseFirst({ ok: true, version: '1.0.0', logs: ['installed'] });
  await waitFor(() => getPkgQueueTasks().find((entry) => entry.id === firstId)?.stage === 'Completed');
  unsubscribe();

  const first = getPkgQueueTasks().find((entry) => entry.id === firstId)!;
  assert.equal(first.version, '1.0.0');
  assert.equal(first.detail, 'Completed');
  assert.equal(first.startedAt !== undefined, true);
  assert.equal(first.finishedAt !== undefined, true);
  assert.deepEqual(first.logs, ['installed']);
  assert.equal(settledCount, 2);

  const history = getPkgHistory();
  assert.equal(history.length, 2);
  assert.equal(history[0].packageId, 'wryx-notes');
  assert.equal(history[0].result, 'Completed');
  assert.equal(history[1].packageId, 'wryx-calc');
  assert.equal(history[1].result, 'Cancelled');

  // Clearing terminal entries keeps history intact.
  clearFinishedQueueTasks();
  assert.equal(getPkgQueueTasks().length, 0);
  assert.equal(getPkgHistory().length, 2);

  assert.equal(isTerminalPackageStage('Completed'), true);
  assert.equal(isTerminalPackageStage('Preparing'), false);
  resetAll();
});

test('queue reports failures, honours cancelled results and cancels active tasks cooperatively', async () => {
  resetAll();
  const failedId = enqueuePkgTask({
    origin: 'wryxos',
    packageId: 'broken',
    name: 'Broken',
    action: 'install',
    source: 'test',
    run: async () => ({ ok: false, error: 'disk full', logs: [' err '] }),
  });
  await waitFor(() => getPkgQueueTasks().find((entry) => entry.id === failedId)?.stage === 'Failed');
  const failed = getPkgQueueTasks().find((entry) => entry.id === failedId)!;
  assert.equal(failed.error, 'disk full');
  assert.deepEqual(failed.logs, ['err']);

  let releaseActive!: (value: { ok: boolean; cancelled?: boolean }) => void;
  let activeSignal: AbortSignal | null = null;
  const activeId = enqueuePkgTask({
    origin: 'linux',
    packageId: 'htop',
    name: 'htop',
    action: 'install',
    distro: 'Ubuntu',
    source: 'Ubuntu APT',
    run: (context) => {
      activeSignal = context.signal;
      return new Promise((resolve) => {
        releaseActive = resolve;
      });
    },
  });
  await waitFor(() => activeSignal !== null);
  assert.equal(getPkgQueueTasks().find((entry) => entry.id === activeId)?.stage, 'Preparing');

  assert.equal(cancelPkgTask(activeId), true);
  assert.equal(activeSignal!.aborted, true);
  const requested = getPkgQueueTasks().find((entry) => entry.id === activeId)!;
  assert.equal(requested.cancelRequested, true);
  assert.match(requested.detail ?? '', /must finish/);

  releaseActive({ ok: false, cancelled: true });
  await waitFor(() => isTerminalPackageStage(getPkgQueueTasks().find((entry) => entry.id === activeId)!.stage));
  const active = getPkgQueueTasks().find((entry) => entry.id === activeId)!;
  assert.equal(active.stage, 'Cancelled');
  assert.equal(active.error, 'Cancelled');
  assert.equal(active.cancelRequested, false);

  // Cancelling an already terminal task does nothing.
  assert.equal(cancelPkgTask(activeId), false);
  assert.equal(cancelPkgTask('missing'), false);
  resetAll();
});

test('WryxOS launch hand-off publishes, isolates listeners and clears on consume', () => {
  resetAll();
  const received: string[] = [];
  const unsubscribe = subscribeWryxosAppLaunch((appId) => {
    received.push(appId);
  });
  const throwingUnsub = subscribeWryxosAppLaunch(() => {
    throw new Error('listener failed');
  });

  requestWryxosAppLaunch('wryx-notes');
  assert.deepEqual(received, ['wryx-notes']);
  assert.equal(consumePendingWryxosAppLaunch(), 'wryx-notes');
  assert.equal(consumePendingWryxosAppLaunch(), null);

  requestWryxosAppLaunch('');
  assert.deepEqual(received, ['wryx-notes']);

  unsubscribe();
  throwingUnsub();
  requestWryxosAppLaunch('wryx-calc');
  assert.deepEqual(received, ['wryx-notes']);
  assert.equal(consumePendingWryxosAppLaunch(), 'wryx-calc');
  resetAll();
});

test('unified installed library distinguishes origins, dedupes and sorts', () => {
  assert.equal(pkgOriginLabel('wryxos'), 'WryxOS');
  assert.equal(pkgOriginLabel('linux'), 'Linux / Ubuntu');

  const items = buildUnifiedInstalledItems(
    [
      fakeInstalled(),
      fakeInstalled({ manifest: { ...fakeInstalled().manifest, id: 'wryx-html', name: 'HTML App', type: 'html', repository: 'https://example.test/repo' } }),
      fakeInstalled({ enabled: false, manifest: { ...fakeInstalled().manifest, id: 'wryx-wasm', name: 'Wasm App', type: 'wasm' } }),
      fakeInstalled(),
    ],
    [
      { distro: 'Ubuntu-22.04', name: 'firefox', version: '120.0', architecture: 'amd64', summary: 'Web browser' },
      { distro: 'Ubuntu-22.04', name: 'firefox', version: '120.0', architecture: 'amd64', summary: 'Duplicate' },
      { distro: 'Ubuntu-22.04', name: 'htop', version: '3.0', architecture: 'amd64', summary: 'Interactive process viewer' },
      { distro: '', name: 'ignored', version: '1', architecture: 'amd64', summary: '' },
    ],
  );

  assert.deepEqual(
    items.map((item) => `${item.origin}:${item.packageId}`),
    ['wryxos:wryx-html', 'wryxos:wryx-wasm', 'wryxos:wryx-notes', 'linux:firefox', 'linux:htop'],
  );

  const [html, wasm, notes, firefox, htop] = items;
  assert.equal(html.source, 'https://example.test/repo');
  assert.equal(html.canLaunchFromWryxos, true);
  assert.equal(notes.source, 'Bundled WryxOS catalog');
  assert.equal(notes.originLabel, 'WryxOS');
  assert.equal(notes.installedAt, 1000);
  assert.equal(notes.verified, true);
  assert.equal(wasm.canLaunchFromWryxos, false);
  assert.equal(wasm.enabled, false);

  assert.equal(firefox.originLabel, 'Linux / Ubuntu');
  assert.equal(firefox.source, 'Ubuntu APT \u00b7 Ubuntu-22.04');
  assert.equal(firefox.icon, 'public');
  assert.equal(firefox.canLaunchFromWryxos, false);
  assert.equal(firefox.installedAt, undefined);
  assert.equal(htop.icon, 'terminal');

  assert.equal(linuxPackageIcon('gimp', 'GNU Image Manipulation Program'), 'image');
  assert.equal(linuxPackageIcon('mystery', ''), 'terminal');
});

test('formatPkgBytes reports unknown values honestly and formats known sizes', () => {
  assert.equal(formatPkgBytes(undefined), 'Unknown');
  assert.equal(formatPkgBytes(null), 'Unknown');
  assert.equal(formatPkgBytes(Number.NaN), 'Unknown');
  assert.equal(formatPkgBytes(-1), 'Unknown');
  assert.equal(formatPkgBytes(0), '0 B');
  assert.equal(formatPkgBytes(1024), '1.0 KB');
  assert.equal(formatPkgBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(formatPkgBytes(2 * 1024 * 1024 * 1024), '2.00 GB');
  assert.equal(readStoredJson('unused-key', 'fallback'), 'fallback');
  resetAll();
});
