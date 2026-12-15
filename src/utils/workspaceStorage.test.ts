import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEGACY_WORKSPACE_BUCKET_PREFIX,
  LEGACY_WORKSPACE_KEYS,
  WORKSPACE_STORAGE_PREFIX,
  accountHandle,
  dropLegacyWorkspace,
  workspaceStorageKey,
} from './workspaceStorage';

/** Minimal localStorage stand-in: insertion-ordered keys like the real thing. */
function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    keys: () => [...map.keys()],
  };
}

test('each account gets its own workspace key', () => {
  const a = workspaceStorageKey('user_aaa');
  const b = workspaceStorageKey('user_bbb');
  assert.notEqual(a, b);
  assert.equal(a, `${WORKSPACE_STORAGE_PREFIX}:user_aaa`);
});

test('a new account cannot read the previous account bucket', () => {
  const storage = fakeStorage();
  storage.setItem(workspaceStorageKey('user_aaa'), '{"zones":["old"]}');

  assert.equal(storage.getItem(workspaceStorageKey('user_aaa')), '{"zones":["old"]}');
  // A fresh account starts from an empty bucket, not the previous one.
  assert.equal(storage.getItem(workspaceStorageKey('user_bbb')), null);
});

test('buckets written by older builds are dropped, not migrated', () => {
  const storage = fakeStorage({
    'wryxhub_workspace_v4': '{"shared":true}',
    [`${LEGACY_WORKSPACE_BUCKET_PREFIX}user_aaa`]: '{"demo":"history"}',
    [`${LEGACY_WORKSPACE_BUCKET_PREFIX}user_bbb`]: '{"demo":"history"}',
    'wryx-theme': 'dark',
  });

  dropLegacyWorkspace(storage);

  assert.deepEqual(storage.keys(), ['wryx-theme']);
  for (const key of LEGACY_WORKSPACE_KEYS) assert.equal(storage.getItem(key), null);
});

test('dropping legacy buckets never throws when storage is unavailable', () => {
  dropLegacyWorkspace({
    get length() {
      return 0;
    },
    key: () => null,
    removeItem: () => {
      throw new Error('storage disabled');
    },
  });
  dropLegacyWorkspace(null);
});

test('a fresh profile handle comes from the account email', () => {
  assert.equal(accountHandle('TestPerson.K@Example.com'), '@testpersonk');
  assert.equal(accountHandle('member@wryxhub.dev'), '@member');
  assert.equal(accountHandle(''), '@member');
  assert.equal(accountHandle(null), '@member');
});
