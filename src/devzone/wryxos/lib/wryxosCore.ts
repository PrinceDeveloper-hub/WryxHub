export type TermLine = { kind: 'prompt' | 'output' | 'success' | 'error'; text: string };
export type ExecResult = { ok: boolean; cwd: string; clear: boolean; lines: TermLine[] };

export interface WasmExports {
  memory: WebAssembly.Memory;
  wryx_alloc(len: number): number;
  wryx_dealloc(ptr: number, len: number): void;
  wryx_out_ptr(): number;
  wryx_out_len(): number;
  wryx_init(): void;
  wryx_get_cwd(): number;
  wryx_set_cwd(ptr: number, len: number): number;
  wryx_exec(ptr: number, len: number): number;
  wryx_history(ptr: number, len: number, direction: number, index: number): number;
  // KERNEXT-only exports (present in kernext_core.wasm, absent in the legacy core).
  wryx_shell_name?(): number;
  wryx_banner?(): number;
}

export let wasm: WasmExports | null = null;
let ready: Promise<WasmExports | null> | null = null;
let shellName = 'kernext';
let bannerLines: TermLine[] | null = null;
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

async function instantiate(url: string): Promise<WasmExports | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const bytes = await res.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    const ex = instance.exports as unknown as WasmExports;
    if (typeof ex.wryx_exec !== 'function' || typeof ex.wryx_init !== 'function') return null;
    ex.wryx_init();
    return ex;
  } catch {
    return null;
  }
}

async function load(): Promise<WasmExports | null> {
  // KERNEXT is the shell WryxOS starts. Fall back to the legacy core only if
  // the KERNEXT artifact is unavailable (e.g. it hasn't been built yet).
  const ex = (await instantiate('/kernext_core.wasm')) ?? (await instantiate('/wryxos_core.wasm'));
  if (!ex) return null;

  if (typeof ex.wryx_shell_name === 'function') {
    const len = ex.wryx_shell_name();
    const name = readOut(ex, len).trim();
    if (name) shellName = name;
  }
  if (typeof ex.wryx_banner === 'function') {
    try {
      const len = ex.wryx_banner();
      const parsed = JSON.parse(readOut(ex, len)) as TermLine[];
      if (Array.isArray(parsed)) bannerLines = parsed;
    } catch {
      bannerLines = null;
    }
  }
  return ex;
}

export function initWryxCore(): Promise<WasmExports | null> {
  if (!ready) ready = load().then((ex) => { wasm = ex; return ex; });
  return ready;
}

export function coreReady(): boolean { return wasm !== null; }

/** The shell name compiled into the KERNEXT core (`kernext`). */
export function coreShellName(): string { return shellName; }

/** The KERNEXT startup banner, or `null` when the legacy core is in use. */
export function coreBanner(): TermLine[] | null { return bannerLines; }

export function coreGetCwd(): string {
  if (!wasm) return '/home/wryx/projects/wryxhub';
  const len = wasm.wryx_get_cwd();
  return readOut(wasm, len);
}

export function coreSetCwd(cwd: string): void {
  if (!wasm) return;
  withStr(wasm, cwd, (ptr, n) => wasm!.wryx_set_cwd(ptr, n));
}

export function coreExec(cmd: string): ExecResult {
  if (!wasm) throw new Error('WryxOS core not loaded');
  const len = withStr(wasm, cmd, (ptr, n) => wasm!.wryx_exec(ptr, n));
  const json = readOut(wasm, len);
  return JSON.parse(json) as ExecResult;
}

export function coreHistory(direction: 1 | -1, index: number): { value: string; index: number } {
  if (!wasm) return { value: '', index: -1 };
  const len = wasm.wryx_history(0, 0, direction, index);
  const json = readOut(wasm, len);
  return JSON.parse(json) as { value: string; index: number };
}
