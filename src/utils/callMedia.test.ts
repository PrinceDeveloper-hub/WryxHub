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

test('connectionFailureMessage explains direct-connect failures without masking real errors', () => {
  assert.equal(connectionFailureMessage(null).includes('Peers could not connect'), true);
  assert.equal(connectionFailureMessage(null).includes('TURN'), false);
  assert.equal(connectionFailureMessage('Permission denied.'), 'Permission denied.');
  assert.equal(connectionFailureMessage('   ').includes('Peers could not connect'), true);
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
