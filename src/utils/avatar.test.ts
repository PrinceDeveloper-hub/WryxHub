import test from 'node:test';
import assert from 'node:assert/strict';
import { initialsForName, withAvatarCacheBust } from './avatar';

test('initialsForName uses first two words and falls back to ME', () => {
  assert.equal(initialsForName('sadik khan'), 'SK');
  assert.equal(initialsForName('  Ada  Lovelace Byron '), 'AL');
  assert.equal(initialsForName(''), 'ME');
  assert.equal(initialsForName(null), 'ME');
});

test('withAvatarCacheBust appends timestamp to remote and root-relative URLs', () => {
  assert.equal(
    withAvatarCacheBust('https://cdn.example.com/a.png', 123),
    'https://cdn.example.com/a.png?t=123',
  );
  assert.equal(
    withAvatarCacheBust('https://cdn.example.com/a.png?w=64#top', 456),
    'https://cdn.example.com/a.png?w=64&t=456#top',
  );
  assert.equal(
    withAvatarCacheBust('/src/assets/images/avatar.png', 789),
    '/src/assets/images/avatar.png?t=789',
  );
});

test('withAvatarCacheBust leaves data URLs, empty values, and unversioned URLs alone', () => {
  const dataUrl = 'data:image/png;base64,AAAA';
  assert.equal(withAvatarCacheBust(dataUrl, 123), dataUrl);
  assert.equal(withAvatarCacheBust('', 123), '');
  assert.equal(withAvatarCacheBust('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png');
});
