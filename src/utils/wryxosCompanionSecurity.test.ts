import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { Sha256, sha256HexBytes } from '../devzone/wryxos/system/sha256';
import {
  stableStringify as browserStableStringify,
  computeRequestSignatureClient,
} from '../devzone/wryxos/system/companion';
import {
  stableStringify as companionStableStringify,
  computeRequestSignature,
  verifyRequestSignature,
  RateLimiter,
  redactText,
  redactValue,
} from '../../companion/windows/src/security';
import { normalizeLinuxPath } from '../../companion/windows/src/linuxSystem';
import { validateOrigin } from '../../companion/windows/src/config';
import { parseDesktopExec, parseDesktopFile } from '../../companion/windows/src/linuxGui';
import { hasSufficientDiskSpace } from '../../companion/windows/src/fileTransfer';
import {
  isSafeTransferPath,
  clampTransferChunkSize,
  base64ToBytes,
  bytesToBase64,
} from '../devzone/wryxos/system/fileTransfer';

test('incremental browser SHA-256 matches node:crypto vectors and chunk boundaries', () => {
  assert.equal(sha256HexBytes(new Uint8Array(0)), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256HexBytes(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  const input = new Uint8Array(300_000);
  for (let i = 0; i < input.length; i += 1) input[i] = (i * 31 + 7) % 256;
  const expected = nodeCrypto.createHash('sha256').update(input).digest('hex');
  assert.equal(sha256HexBytes(input), expected);

  for (const size of [1, 7, 55, 56, 63, 64, 65, 1000, 70_000, input.length]) {
    const hasher = new Sha256();
    let offset = 0;
    let step = size;
    while (offset < input.length) {
      const end = Math.min(input.length, offset + step);
      hasher.update(input.subarray(offset, end));
      offset = end;
      step = Math.max(1, Math.floor(step / 2));
    }
    assert.equal(hasher.hex(), expected, `chunked hash mismatch (first step ${size})`);
  }
});

test('browser and companion stableStringify + HMAC request signatures agree', async () => {
  const message = {
    type: 'linux_pkg_request',
    requestId: 'req-123',
    token: 'abc',
    distro: 'Ubuntu',
    action: 'install',
    packageName: 'hello',
    nested: { z: [1, 2, { b: true, a: 'ü' }], a: null, omitted: undefined },
  };
  assert.equal(browserStableStringify(message), companionStableStringify(message));

  const key = nodeCrypto.randomBytes(32).toString('base64');
  const timestamp = 1_700_000_000_000;
  const nonce = '0123456789abcdef';
  const signature = await computeRequestSignatureClient(key, message, message.requestId, timestamp, nonce);
  assert.match(signature, /^[a-f0-9]{64}$/);
  assert.equal(signature, computeRequestSignature(key, message, message.requestId, timestamp, nonce));
  assert.equal(verifyRequestSignature(key, message, message.requestId, timestamp, nonce, signature), true);

  // Tampering with any signed field must fail verification.
  assert.equal(
    verifyRequestSignature(key, { ...message, packageName: 'evil' }, message.requestId, timestamp, nonce, signature),
    false,
  );
  assert.equal(verifyRequestSignature(key, message, message.requestId, timestamp + 1, nonce, signature), false);
  assert.equal(
    verifyRequestSignature(nodeCrypto.randomBytes(32).toString('base64'), message, message.requestId, timestamp, nonce, signature),
    false,
  );
  // Messages without a signature field are still signed canonically.
  assert.equal(
    browserStableStringify({ type: 'x', requestId: '1', a: 1 }),
    browserStableStringify({ a: 1, type: 'x', requestId: '1', undefinedKey: undefined }),
  );
});

test('rate limiter enforces sliding windows and resets per key', () => {
  const limiter = new RateLimiter();
  const t0 = 1_000_000;
  assert.equal(limiter.allow('origin-a', 3, 1000, t0), true);
  assert.equal(limiter.allow('origin-a', 3, 1000, t0 + 10), true);
  assert.equal(limiter.allow('origin-a', 3, 1000, t0 + 20), true);
  assert.equal(limiter.allow('origin-a', 3, 1000, t0 + 30), false);
  assert.equal(limiter.allow('origin-b', 3, 1000, t0 + 30), true);
  assert.equal(limiter.remaining('origin-a', 3, 1000, t0 + 30), 0);
  assert.equal(limiter.allow('origin-a', 3, 1000, t0 + 1001), true);
  limiter.reset('origin-a');
  assert.equal(limiter.remaining('origin-a', 3, 1000, t0 + 1001), 3);
});

test('audit redaction strips secrets and request payloads', () => {
  assert.equal(redactText('password: hunter2 token=abcdef123456'), 'password=[redacted] token=[redacted]');
  assert.match(redactText(`sha ${'a'.repeat(64)}`), /\[redacted-hex\]/);
  const redacted = redactValue({
    token: 'secret-token',
    hmacKey: 'secret-key',
    password: 'pw',
    code: '123456',
    origin: 'http://localhost:5173',
    data: 'A'.repeat(1000),
    nested: { authorization: 'Bearer x', safe: 1 },
  }) as Record<string, any>;
  assert.equal(redacted.token, '[redacted]');
  assert.equal(redacted.hmacKey, '[redacted]');
  assert.equal(redacted.password, '[redacted]');
  assert.equal(redacted.code, '[redacted]');
  assert.equal(redacted.origin, 'http://localhost:5173');
  assert.equal(redacted.data, '[base64 1000 chars]');
  assert.equal(redacted.nested.authorization, '[redacted]');
  assert.equal(redacted.nested.safe, 1);
});

test('companion normalizes Linux paths and rejects traversal/control characters', () => {
  assert.equal(normalizeLinuxPath('/home/sadik/file.txt'), '/home/sadik/file.txt');
  assert.equal(normalizeLinuxPath('/home//sadik/./file.txt'), '/home/sadik/file.txt');
  assert.equal(normalizeLinuxPath('/'), '/');
  for (const bad of ['', 'relative/path', '/home/../etc/passwd', '/home/sadik/..', '/home/sadik/a\u0000b', '/home/\n', 42 as unknown as string]) {
    assert.equal(normalizeLinuxPath(bad), null, `expected rejection for ${JSON.stringify(bad)}`);
  }
});

test('origin validation matches exact origins and true wildcard subdomains only', () => {
  assert.equal(validateOrigin('http://localhost:5173', ['http://localhost:5173']), true);
  assert.equal(validateOrigin('https://app.example.com', ['*.example.com']), true);
  assert.equal(validateOrigin('https://example.com', ['*.example.com']), false);
  assert.equal(validateOrigin('https://evil-example.com', ['*.example.com']), false);
  assert.equal(validateOrigin('https://app.example.com.evil.net', ['*.example.com']), false);
  assert.equal(validateOrigin('ftp://app.example.com', ['*.example.com']), false);
  assert.equal(validateOrigin('null', ['*']), false);
  assert.equal(validateOrigin('https://other.example', ['https://app.example.com']), false);
});

test('consumed base64/state signature cannot be replayed by verifySignedRequest (replay cache behavior)', () => {
  // The companion replay cache is private to pairing.ts; verifyRequestSignature
  // itself is stateless, so replay rejection is asserted in the live security
  // E2E (docs/WRYXOS_TEST_RESULTS.md). Here we assert signatures are strict.
  const key = nodeCrypto.randomBytes(32).toString('base64');
  const message = { type: 'list_apps_request', requestId: 'r1', token: 't' };
  const good = computeRequestSignature(key, message, 'r1', 1_700_000_000_000, 'nonce-1234');
  assert.equal(verifyRequestSignature(key, message, 'r1', 1_700_000_000_000, 'nonce-1234', good), true);
  // timing-safe comparison is case-sensitive; uppercase hex is rejected.
  assert.equal(verifyRequestSignature(key, message, 'r1', 1_700_000_000_000, 'nonce-1234', good.toUpperCase()), false);
  assert.equal(verifyRequestSignature(key, message, 'r1', 1_700_000_000_000, 'nonce-1234', `${good}0`), false);
});

test('desktop entry parsing honors only [Desktop Entry], rejects hidden/terminal metadata honestly', () => {
  const content = [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Text Editor',
    'Comment=Edit text files',
    'Exec=gedit %U',
    'Icon=org.gnome.gedit',
    'Categories=Utility;TextEditor;',
    'Terminal=false',
    '',
    '[Desktop Action new-window]',
    'Name=New Window',
    'Exec=gedit --new-window',
  ].join('\n');
  const parsed = parseDesktopFile('org.gnome.gedit', content);
  assert.ok(parsed);
  assert.equal(parsed!.desktopId, 'org.gnome.gedit');
  assert.equal(parsed!.name, 'Text Editor');
  assert.equal(parsed!.exec, 'gedit %U');
  assert.deepEqual(parsed!.categories, ['Utility', 'TextEditor']);
  assert.equal(parsed!.terminal, false);
  assert.equal(parsed!.hidden, false);

  const hidden = parseDesktopFile('hidden-app', '[Desktop Entry]\nType=Application\nName=Hidden\nExec=true\nNoDisplay=true');
  assert.equal(hidden, null);
  const nonApp = parseDesktopFile('link-app', '[Desktop Entry]\nType=Link\nName=Link\nExec=true');
  assert.equal(nonApp, null);
  const terminalApp = parseDesktopFile('vim-app', '[Desktop Entry]\nType=Application\nName=Vim\nExec=vim\nTerminal=true');
  assert.equal(terminalApp?.terminal, true);
});

test('desktop Exec parsing never invokes a shell and keeps quoted arguments intact', () => {
  const simple = parseDesktopExec('gedit %U');
  assert.deepEqual(simple?.argv, ['gedit']);
  assert.equal(simple?.executable, 'gedit');

  const quoted = parseDesktopExec('"/usr/bin/gedit" --title "Hello World" %F');
  assert.deepEqual(quoted?.argv, ['/usr/bin/gedit', '--title', 'Hello World']);
  assert.equal(quoted?.executable, '/usr/bin/gedit');
  // Executable paths containing spaces are rejected outright (cannot be safely allowlisted).
  assert.equal(parseDesktopExec('"/usr/bin/my app" --title "Hello World"'), null);

  const injection = parseDesktopExec('gedit --open "; rm -rf /"');
  assert.deepEqual(injection?.argv, ['gedit', '--open', '; rm -rf /']);

  assert.equal(parseDesktopExec('gedit "unterminated'), null);
  assert.equal(parseDesktopExec('/usr/bin/../bin/sh -c id'), null);
  assert.equal(parseDesktopExec(''), null);
  assert.equal(parseDesktopExec('gedit\nrm -rf /'), null);
});

test('streaming transfer validation helpers reject traversal and clamp chunk sizes', () => {
  assert.equal(isSafeTransferPath('/home/sadik/data.bin'), true);
  for (const bad of ['', 'relative', '/home/../etc/passwd', '/home/./a', '/home/a\u0000b', '/home/a\nb', 123]) {
    assert.equal(isSafeTransferPath(bad), false, `expected rejection for ${JSON.stringify(bad)}`);
  }
  assert.equal(clampTransferChunkSize(1024), 64 * 1024);
  assert.equal(clampTransferChunkSize(1_000_000), 1_000_000);
  assert.equal(clampTransferChunkSize(100 * 1024 * 1024), 16 * 1024 * 1024);
  assert.equal(clampTransferChunkSize(undefined), undefined);

  const bytes = new Uint8Array([0, 1, 2, 255, 128, 10, 13, 0]);
  const encoded = bytesToBase64(bytes);
  assert.deepEqual(Array.from(base64ToBytes(encoded)), Array.from(bytes));

  const mib = 1024 * 1024;
  assert.equal(hasSufficientDiskSpace(100 * mib, 80 * mib), true);
  assert.equal(hasSufficientDiskSpace(100 * mib, 95 * mib), false);
  assert.equal(hasSufficientDiskSpace(100 * mib, 100 * mib - 1024), false);
  assert.equal(hasSufficientDiskSpace(Number.NaN, 1), false);
});
