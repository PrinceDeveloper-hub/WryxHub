import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ICE_SERVERS,
  sanitizeIceServers,
} from '../lib/webrtc/iceServers';

const ICE_URL_RE = /^(stun|turn|turns):[^\s]+$/i;

test('every default ICE server URL is a valid stun/turn URL', () => {
  assert.ok(DEFAULT_ICE_SERVERS.length > 0);
  for (const server of DEFAULT_ICE_SERVERS) {
    const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
    for (const url of urls) {
      // Regression guard: 'stun.cloudflare.com:3478' (missing scheme) made
      // `new RTCPeerConnection(...)` throw and crashed the call view.
      assert.match(url, ICE_URL_RE, `invalid ICE URL: ${url}`);
      assert.ok(!url.includes('://'), `ICE URLs must not use :// — ${url}`);
    }
  }
});

test('sanitizeIceServers drops scheme-less and malformed URLs', () => {
  const cleaned = sanitizeIceServers([
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun.cloudflare.com:3478' },
    { urls: ['turn:relay.example.com:3478?transport=udp', 'not a url'] },
    { urls: 'garbage' },
  ]);
  assert.deepEqual(cleaned, [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'turn:relay.example.com:3478?transport=udp' },
  ]);
});

test('sanitizeIceServers keeps valid TURN credentials intact', () => {
  const server = {
    urls: 'turn:relay.example.com:3478?transport=udp',
    username: 'provider_user',
    credential: 'provider_pass',
  };
  assert.deepEqual(sanitizeIceServers([server]), [server]);
});
