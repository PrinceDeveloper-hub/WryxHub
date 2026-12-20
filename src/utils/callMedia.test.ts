import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAudioPlayError,
  connectionFailureMessage,
  nextWebRTCConfigRetryDelay,
  shouldShowAudioUnlock,
} from './callMedia';

test('classifyAudioPlayError maps browser play rejections', () => {
  assert.equal(classifyAudioPlayError({ name: 'NotAllowedError' }), 'blocked');
  assert.equal(classifyAudioPlayError({ name: 'SecurityError' }), 'blocked');
  assert.equal(classifyAudioPlayError({ name: 'AbortError' }), 'aborted');
  assert.equal(classifyAudioPlayError({ name: 'NotSupportedError' }), 'unsupported');
  assert.equal(classifyAudioPlayError(new Error('boom')), 'unknown');
  assert.equal(classifyAudioPlayError(null), 'unknown');
});

test('only blocked/unknown audio failures surface the tap-to-enable control', () => {
  assert.equal(shouldShowAudioUnlock('blocked'), true);
  assert.equal(shouldShowAudioUnlock('unknown'), true);
  assert.equal(shouldShowAudioUnlock('aborted'), false);
  assert.equal(shouldShowAudioUnlock('unsupported'), false);
});

test('connectionFailureMessage explains missing TURN without masking real errors', () => {
  assert.equal(connectionFailureMessage(false, null).includes('TURN'), true);
  assert.equal(connectionFailureMessage(true, null).includes('TURN'), false);
  assert.equal(connectionFailureMessage(false, 'Permission denied.'), 'Permission denied.');
  assert.equal(connectionFailureMessage(false, '   ').includes('TURN'), true);
});

test('nextWebRTCConfigRetryDelay backs off and then stops', () => {
  assert.equal(nextWebRTCConfigRetryDelay(0), 1000);
  assert.equal(nextWebRTCConfigRetryDelay(1), 2000);
  assert.equal(nextWebRTCConfigRetryDelay(2), 4000);
  assert.equal(nextWebRTCConfigRetryDelay(3), 8000);
  assert.equal(nextWebRTCConfigRetryDelay(4), 8000);
  assert.equal(nextWebRTCConfigRetryDelay(5), null);
  assert.equal(nextWebRTCConfigRetryDelay(-1), null);
  assert.equal(nextWebRTCConfigRetryDelay(Number.NaN), null);
});
