import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOT_MODES,
  BOOT_MODE_INFO,
  DEFAULT_BOOT_PREFERENCES,
  MAX_BOOT_TIMEOUT_SECONDS,
  resolveStartupMode,
  sanitizeBootPreferences,
} from '../devzone/wryxos/system/bootPreferences';
import {
  BOOT_STAGE_SEQUENCE,
  bootStageProgress,
} from '../devzone/wryxos/system/boot';
import {
  CINEMATIC_PHASE_DWELL_MS,
  CINEMATIC_PHASES,
  cinematicPhaseAt,
  cinematicPhaseIndexForStage,
} from '../devzone/wryxos/system/bootPresentation';

test('boot menu exposes the WryxOS modes and never lists host operating systems', () => {
  assert.deepEqual(
    BOOT_MODES.map((mode) => mode.id),
    ['normal', 'safe', 'recovery', 'developer', 'linux'],
  );
  const labels = BOOT_MODES.map((mode) => mode.label.toLowerCase()).join(' ');
  for (const forbidden of ['ubuntu', 'kali', 'windows']) {
    assert.ok(!labels.includes(forbidden), `boot menu must not list ${forbidden}`);
  }
  assert.equal(BOOT_MODE_INFO.normal.essentialOnly, false);
  assert.equal(BOOT_MODE_INFO.safe.essentialOnly, true);
  assert.equal(BOOT_MODE_INFO.recovery.essentialOnly, true);
  assert.equal(BOOT_MODE_INFO.linux.needsLinux, true);
});

test('sanitizeBootPreferences falls back to defaults for untrusted input', () => {
  assert.deepEqual(sanitizeBootPreferences(null), DEFAULT_BOOT_PREFERENCES);
  assert.deepEqual(sanitizeBootPreferences('not-an-object'), DEFAULT_BOOT_PREFERENCES);
  assert.deepEqual(sanitizeBootPreferences({ defaultMode: 'ubuntu' }), DEFAULT_BOOT_PREFERENCES);
  assert.deepEqual(sanitizeBootPreferences({ timeoutSeconds: Number.NaN }), DEFAULT_BOOT_PREFERENCES);
});

test('sanitizeBootPreferences clamps the timeout and keeps valid fields', () => {
  const high = sanitizeBootPreferences({ timeoutSeconds: 9999, defaultMode: 'developer' });
  assert.equal(high.timeoutSeconds, MAX_BOOT_TIMEOUT_SECONDS);
  assert.equal(high.defaultMode, 'developer');

  const low = sanitizeBootPreferences({ timeoutSeconds: -12 });
  assert.equal(low.timeoutSeconds, 0);

  const fractional = sanitizeBootPreferences({ timeoutSeconds: 4.6 });
  assert.equal(fractional.timeoutSeconds, 5);

  const lastMode = sanitizeBootPreferences({ lastMode: 'safe', rememberLastMode: false });
  assert.equal(lastMode.lastMode, 'safe');
  assert.equal(lastMode.rememberLastMode, false);
});

test('resolveStartupMode honours the remember-last-mode preference', () => {
  assert.equal(
    resolveStartupMode({ ...DEFAULT_BOOT_PREFERENCES, defaultMode: 'normal', lastMode: 'developer' }),
    'developer',
  );
  assert.equal(
    resolveStartupMode({
      ...DEFAULT_BOOT_PREFERENCES,
      defaultMode: 'normal',
      lastMode: 'developer',
      rememberLastMode: false,
    }),
    'normal',
  );
  assert.equal(
    resolveStartupMode({ ...DEFAULT_BOOT_PREFERENCES, defaultMode: 'safe', lastMode: null }),
    'safe',
  );
});

test('boot stage progress advances monotonically from power-on to ready', () => {
  assert.equal(bootStageProgress('power_on'), 1 / BOOT_STAGE_SEQUENCE.length);
  assert.equal(bootStageProgress('ready'), 1);
  assert.equal(bootStageProgress('boot_failed'), 0);
  for (let index = 1; index < BOOT_STAGE_SEQUENCE.length; index++) {
    const previous = bootStageProgress(BOOT_STAGE_SEQUENCE[index - 1]);
    const current = bootStageProgress(BOOT_STAGE_SEQUENCE[index]);
    assert.ok(current > previous, `${BOOT_STAGE_SEQUENCE[index]} should advance progress`);
  }
});

test('cinematic boot phases follow real boot stages monotonically', () => {
  assert.equal(CINEMATIC_PHASES.length, 5);
  assert.equal(cinematicPhaseAt(0), 'intro');
  assert.equal(cinematicPhaseAt(4), 'signature');
  assert.equal(cinematicPhaseAt(99), 'signature');
  assert.equal(cinematicPhaseAt(-3), 'intro');

  assert.equal(cinematicPhaseIndexForStage('power_on'), 0);
  assert.equal(cinematicPhaseIndexForStage('environment_check'), 0);
  assert.equal(cinematicPhaseIndexForStage('core_initializing'), 1);
  assert.equal(cinematicPhaseIndexForStage('filesystem_initializing'), 2);
  assert.equal(cinematicPhaseIndexForStage('service_initializing'), 3);
  assert.equal(cinematicPhaseIndexForStage('desktop_loading'), 4);
  assert.equal(cinematicPhaseIndexForStage('ready'), 4);
  assert.equal(cinematicPhaseIndexForStage('boot_failed'), 0);

  let previous = 0;
  for (const stage of BOOT_STAGE_SEQUENCE) {
    const current = cinematicPhaseIndexForStage(stage);
    assert.ok(current >= previous, `${stage} must not move the animation backwards`);
    previous = current;
  }
  assert.equal(previous, CINEMATIC_PHASES.length - 1);
});

test('cinematic boot sequence lasts about 30 seconds', () => {
  const total = CINEMATIC_PHASES.reduce((sum, phase) => sum + CINEMATIC_PHASE_DWELL_MS[phase], 0);
  assert.equal(total, 30_000);
});
