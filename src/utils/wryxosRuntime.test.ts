import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveReactBundleMount, runReactApp } from '../devzone/wryxos/system/runtime';

test('React app bundles must default-export a mount function', () => {
  const mount = () => undefined;
  assert.equal(resolveReactBundleMount({ default: mount }), mount);
  assert.throws(() => resolveReactBundleMount({}), /default-export a mount function/);
  assert.throws(() => resolveReactBundleMount(null), /default-export a mount function/);
  assert.throws(() => resolveReactBundleMount({ default: 42 }), /default-export a mount function/);
});

test('React app runner requires a desktop window mount container', async () => {
  const context = {
    manifest: { name: 'Demo App', entryPoint: '/apps/demo/index.js' },
  } as any;
  await assert.rejects(() => runReactApp(context), /needs a desktop window mount container/);
});
