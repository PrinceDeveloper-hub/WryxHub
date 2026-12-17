import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SystemEventBus,
  isValidChannel,
  isValidPattern,
  matchChannel,
  validatePayload,
} from '../devzone/wryxos/system/events';
import { LifecycleManager, sanitizeLifecycleSession } from '../devzone/wryxos/system/lifecycle';
import {
  COMPANION_PROTOCOL_VERSION,
  DEFAULT_COMPANION_CONFIG,
  buildCompanionSocketUrl,
  getCompanionConfig,
} from '../devzone/wryxos/system/companion';

test('event bus channels and patterns are validated', () => {
  assert.equal(isValidChannel('system:boot'), true);
  assert.equal(isValidChannel('app:terminal:message'), true);
  assert.equal(isValidChannel('system'), false);
  assert.equal(isValidChannel('system:*'), false);
  assert.equal(isValidChannel(''), false);

  assert.equal(isValidPattern('app:*'), true);
  assert.equal(isValidPattern('app:**'), true);
  assert.equal(isValidPattern('**'), true);
  assert.equal(isValidPattern('app:**:message'), false);
  assert.equal(isValidPattern('app:terminal'), true);
  assert.equal(isValidPattern('app::terminal'), false);

  assert.equal(matchChannel('app:*', 'app:terminal'), true);
  assert.equal(matchChannel('app:*', 'app:terminal:message'), false);
  assert.equal(matchChannel('app:**', 'app:terminal:message'), true);
  assert.equal(matchChannel('app:terminal:message', 'app:terminal:message'), true);
  assert.equal(matchChannel('app:terminal:message', 'app:terminal:other'), false);
});

test('event bus validates payloads before publishing', () => {
  assert.equal(validatePayload({ ok: true }), '{"ok":true}');
  assert.throws(() => validatePayload(undefined), /cannot be undefined/);
  assert.throws(() => validatePayload(() => {}), /JSON-serialisable/);

  const circular: Record<string, unknown> = {};
  circular.self = circular;
  assert.throws(() => validatePayload(circular), /JSON-serialisable/);
  assert.throws(() => validatePayload('x'.repeat(300 * 1024)), /exceeds/);

  const bus = new SystemEventBus();
  assert.throws(() => bus.publish('not-a-channel', {}), /Invalid event channel/);
  assert.throws(() => bus.publish('system:boot', undefined), /cannot be undefined/);
  bus.reset();
});

test('event bus delivers events, isolates listener errors and supports unsubscribe', () => {
  const bus = new SystemEventBus();
  const received: string[] = [];

  bus.subscribe('system:*', () => {
    throw new Error('listener failure');
  });
  const unsubscribe = bus.subscribe<{ value: number }>('system:boot', (event) => {
    received.push(`${event.channel}:${event.payload.value}`);
  });

  bus.publish('system:boot', { value: 1 }, { source: 'boot' });
  bus.publish('system:other', { value: 2 }, { source: 'boot' });
  assert.deepEqual(received, ['system:boot:1']);

  unsubscribe();
  bus.publish('system:boot', { value: 3 }, { source: 'boot' });
  assert.deepEqual(received, ['system:boot:1']);

  const stats = bus.getStats();
  assert.equal(stats.published, 3);
  assert.equal(stats.delivered, 1); // only the successful delivery is counted
  assert.equal(stats.rejected, 3);
  assert.equal(bus.getHistory().length, 3);
  assert.equal(bus.getHistory({ channel: 'system:boot' }).length, 2);
  bus.reset();
});

test('event bus request/response resolves, rejects and times out', async () => {
  const bus = new SystemEventBus();
  bus.handle('system:echo', async (payload) => {
    if (payload === 'fail') throw new Error('handler failed');
    return { echoed: payload };
  });

  const result = await bus.request<{ echoed: string }>('system:echo', 'hello');
  assert.deepEqual(result, { echoed: 'hello' });

  await assert.rejects(() => bus.request('system:echo', 'fail'), /handler failed/);
  await assert.rejects(() => bus.request('system:missing', {}), /No handler registered/);

  bus.handle('system:slow', async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    return 'late';
  });
  await assert.rejects(() => bus.request('system:slow', {}, 5), /timed out/);
  bus.reset();
});

test('event bus reset rejects in-flight requests', async () => {
  const bus = new SystemEventBus();
  bus.handle('system:never', () => new Promise(() => {}));
  const pending = bus.request('system:never', {});
  bus.reset();
  await assert.rejects(() => pending, /Event bus reset/);
});

test('sanitizeLifecycleSession validates persisted session records', () => {
  assert.equal(sanitizeLifecycleSession(null), null);
  assert.equal(sanitizeLifecycleSession({ state: 'not-a-state' }), null);

  const valid = sanitizeLifecycleSession({
    version: 1,
    savedAt: 1700000000000,
    state: 'suspended',
    reason: 'Idle',
    uptimeMs: 5000,
    bootMode: 'normal',
    services: ['filesystem', 42, '', 'resource-monitor'],
  });
  assert.ok(valid);
  assert.equal(valid.state, 'suspended');
  assert.equal(valid.uptimeMs, 5000);
  assert.deepEqual(valid.services, ['filesystem', 'resource-monitor']);

  const repaired = sanitizeLifecycleSession({ state: 'running', savedAt: 'bad', uptimeMs: -5 });
  assert.ok(repaired);
  assert.equal(repaired.uptimeMs, 0);
  assert.ok(repaired.savedAt > 0);
  assert.deepEqual(repaired.services, []);
});

test('lifecycle manager runs hooks across boot, suspend, resume and shutdown', async () => {
  const lifecycle = new LifecycleManager();
  const calls: string[] = [];

  lifecycle.registerBootHook(async () => {
    calls.push('boot');
  });
  lifecycle.registerSuspendHook(async () => {
    calls.push('suspend');
  });
  lifecycle.registerResumeHook(async () => {
    calls.push('resume');
  });
  lifecycle.registerShutdownHook(async () => {
    calls.push('shutdown');
  });

  assert.equal(lifecycle.getState(), 'offline');
  await lifecycle.boot();
  assert.equal(lifecycle.getState(), 'running');
  assert.equal(lifecycle.isRunning(), true);
  assert.ok(lifecycle.getUptime() >= 0);

  // Booting again while running is a no-op.
  await lifecycle.boot();
  assert.equal(calls.filter((entry) => entry === 'boot').length, 1);

  await lifecycle.suspend();
  assert.equal(lifecycle.getState(), 'suspended');
  assert.equal(lifecycle.isSuspended(), true);

  await lifecycle.resume();
  assert.equal(lifecycle.getState(), 'running');

  await lifecycle.shutdown();
  assert.equal(lifecycle.getState(), 'offline');
  assert.deepEqual(calls, ['boot', 'suspend', 'resume', 'shutdown']);

  const states = lifecycle.getHistory().map((event) => event.state);
  assert.deepEqual(states, [
    'booting',
    'running',
    'suspending',
    'suspended',
    'resuming',
    'running',
    'shutting_down',
    'offline',
  ]);

  // Suspend only applies to a running system; shutdown is idempotent.
  await lifecycle.suspend();
  assert.equal(lifecycle.getState(), 'offline');
  await lifecycle.shutdown();
  assert.equal(lifecycle.getState(), 'offline');
});

test('lifecycle manager isolates failing hooks and exposes recovery state', async () => {
  const lifecycle = new LifecycleManager();
  let ranSecondHook = false;

  lifecycle.registerBootHook(async () => {
    throw new Error('hook failed');
  });
  lifecycle.registerBootHook(async () => {
    ranSecondHook = true;
  });

  await lifecycle.boot();
  assert.equal(ranSecondHook, true);
  assert.equal(lifecycle.getState(), 'running');

  await lifecycle.enterRecovery('test failure');
  assert.equal(lifecycle.getState(), 'recovery');

  await lifecycle.exitRecovery();
  assert.equal(lifecycle.getState(), 'running');
});

test('companion client defaults and socket URL match the plain loopback bridge', () => {
  assert.equal(COMPANION_PROTOCOL_VERSION, '1.1');
  assert.equal(DEFAULT_COMPANION_CONFIG.secure, false);
  assert.equal(DEFAULT_COMPANION_CONFIG.host, '127.0.0.1');
  assert.equal(DEFAULT_COMPANION_CONFIG.port, 9443);
  assert.equal(getCompanionConfig().secure, false);
  assert.equal(buildCompanionSocketUrl(), 'ws://127.0.0.1:9443');
  assert.equal(
    buildCompanionSocketUrl({ secure: true, port: 9444 }),
    'wss://127.0.0.1:9444',
  );
});
