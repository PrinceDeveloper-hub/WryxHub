//! WASM adapter for the KERNEXT core filesystem system API.
//!
//! This is the only module that knows the C ABI details. The rest of the
//! TypeScript system API calls through this adapter.

import type { WasmExports } from '../lib/wryxosCore';
import type { FsOpRequest, FsOpResponse, SnapshotResult, EventsResult } from './types';

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8');

function readOut(ex: WasmExports, len: number): string {
  if (len <= 0) return '';
  const ptr = ex.wryx_out_ptr();
  const bytes = new Uint8Array(ex.memory.buffer, ptr, len);
  return dec.decode(bytes.slice());
}

function withStr<T>(ex: WasmExports, s: string, fn: (ptr: number, len: number) => T): T {
  const bytes = enc.encode(s);
  if (bytes.length === 0) return fn(0, 0);
  const ptr = ex.wryx_alloc(bytes.length);
  new Uint8Array(ex.memory.buffer, ptr, bytes.length).set(bytes);
  try {
    return fn(ptr, bytes.length);
  } finally {
    ex.wryx_dealloc(ptr, bytes.length);
  }
}

async function requireWasm(): Promise<WasmExports> {
  const { initWryxCore, coreReady } = await import('../lib/wryxosCore');
  if (!coreReady()) {
    await initWryxCore();
  }
  // Access the module-level `wasm` variable after init
  const mod = await import('../lib/wryxosCore');
  const wasm = (mod as any).wasm;
  if (!wasm) throw new Error('KERNEXT WASM core not loaded');
  return wasm as WasmExports;
}

export async function fsApiVersion(): Promise<number> {
  const wasm = await requireWasm();
  const len = (wasm as any).wryx_fs_api_version();
  return parseInt(readOut(wasm, len), 10);
}

export async function fsSnapshot(): Promise<SnapshotResult> {
  const wasm = await requireWasm();
  const len = (wasm as any).wryx_fs_snapshot();
  return JSON.parse(readOut(wasm, len)) as SnapshotResult;
}

export async function fsRestore(input: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const wasm = await requireWasm();
  const len = withStr(wasm, input, (ptr, n) => (wasm as any).wryx_fs_restore(ptr, n));
  return JSON.parse(readOut(wasm, len));
}

export async function fsOp(request: FsOpRequest): Promise<FsOpResponse> {
  const wasm = await requireWasm();
  const len = withStr(wasm, JSON.stringify(request), (ptr, n) => (wasm as any).wryx_fs_op(ptr, n));
  return JSON.parse(readOut(wasm, len)) as FsOpResponse;
}

export async function fsEvents(): Promise<EventsResult> {
  const wasm = await requireWasm();
  const len = (wasm as any).wryx_fs_events();
  return JSON.parse(readOut(wasm, len)) as EventsResult;
}

export async function fsEventsDrain(): Promise<{ ok: true }> {
  const wasm = await requireWasm();
  const len = (wasm as any).wryx_fs_events_drain();
  return JSON.parse(readOut(wasm, len));
}
