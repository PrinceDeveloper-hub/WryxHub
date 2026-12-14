import { morphChildren } from './morphDom';

export interface WryxWasmExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  wryx_alloc: (len: number) => number;
  wryx_dealloc: (ptr: number, len: number) => void;
  /**
   * The compiled module exports this as a WebAssembly **global** that holds the
   * output buffer pointer, not as a function. Older builds exported a function,
   * so both shapes are accepted (see `readOutPointer`).
   */
  wryx_out_ptr: WebAssembly.Global | (() => number);
  wryx_init: (themeIsDark: number, autostart: number) => void;
  wryx_render: () => number;
  wryx_is_dark: () => number;
  wryx_is_launching: () => number;
  wryx_get_screen: () => number;
  wryx_dispatch_action: (ptr: number, len: number) => void;
  wryx_set_input: (
    fieldPtr: number,
    fieldLen: number,
    valPtr: number,
    valLen: number
  ) => number;
  wryx_submit_form: (ptr: number, len: number) => void;
  wryx_terminal_history: (direction: number) => number;
  wryx_tick_boot: () => number;
  wryx_set_clock: (ptr: number, len: number) => void;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

export class RustWasmRuntime {
  private readonly exports: WryxWasmExports;

  constructor(exports: WryxWasmExports) {
    this.exports = exports;
  }

  private withString<T>(str: string, fn: (ptr: number, len: number) => T): T {
    const bytes = encoder.encode(str);
    if (bytes.length === 0) {
      return fn(0, 0);
    }
    const ptr = this.exports.wryx_alloc(bytes.length);
    try {
      const mem = new Uint8Array(this.exports.memory.buffer, ptr, bytes.length);
      mem.set(bytes);
      return fn(ptr, bytes.length);
    } finally {
      this.exports.wryx_dealloc(ptr, bytes.length);
    }
  }

  /**
   * Reads the output pointer. The module exports `wryx_out_ptr` as a global;
   * calling it as a function is what produced
   * `TypeError: this.exports.wryx_out_ptr is not a function`.
   */
  private readOutPointer(): number {
    const out = this.exports.wryx_out_ptr as WebAssembly.Global | (() => number);
    if (typeof out === 'function') return out();
    if (out instanceof WebAssembly.Global) return Number(out.value);
    const value = (out as WebAssembly.Global | undefined)?.value;
    if (typeof value === 'number') return value;
    throw new Error('WryxOS module is missing the wryx_out_ptr export.');
  }

  private readOutBuffer(len: number): string {
    if (len === 0) return '';
    const ptr = this.readOutPointer();
    const bytes = new Uint8Array(this.exports.memory.buffer, ptr, len);
    return decoder.decode(bytes);
  }

  init(themeIsDark: boolean, autostart: boolean): void {
    this.exports.wryx_init(themeIsDark ? 1 : 0, autostart ? 1 : 0);
  }

  renderHtml(): string {
    const len = this.exports.wryx_render();
    return this.readOutBuffer(len);
  }

  isDark(): boolean {
    return this.exports.wryx_is_dark() !== 0;
  }

  isLaunching(): boolean {
    return this.exports.wryx_is_launching() !== 0;
  }

  getScreen(): 'boot' | 'hub' | 'os' {
    const id = this.exports.wryx_get_screen();
    if (id === 1) return 'hub';
    if (id === 2) return 'os';
    return 'boot';
  }

  dispatchAction(action: string): void {
    this.withString(action, (ptr, len) => {
      this.exports.wryx_dispatch_action(ptr, len);
    });
  }

  setInput(field: string, value: string): boolean {
    const fieldBytes = encoder.encode(field);
    const valBytes = encoder.encode(value);
    const fPtr = fieldBytes.length > 0 ? this.exports.wryx_alloc(fieldBytes.length) : 0;
    const vPtr = valBytes.length > 0 ? this.exports.wryx_alloc(valBytes.length) : 0;
    try {
      if (fieldBytes.length > 0) {
        new Uint8Array(this.exports.memory.buffer, fPtr, fieldBytes.length).set(fieldBytes);
      }
      if (valBytes.length > 0) {
        new Uint8Array(this.exports.memory.buffer, vPtr, valBytes.length).set(valBytes);
      }
      return this.exports.wryx_set_input(fPtr, fieldBytes.length, vPtr, valBytes.length) !== 0;
    } finally {
      if (fieldBytes.length > 0) this.exports.wryx_dealloc(fPtr, fieldBytes.length);
      if (valBytes.length > 0) this.exports.wryx_dealloc(vPtr, valBytes.length);
    }
  }

  submitForm(formName: string): void {
    this.withString(formName, (ptr, len) => {
      this.exports.wryx_submit_form(ptr, len);
    });
  }

  navigateTerminalHistory(direction: 1 | -1): string {
    const len = this.exports.wryx_terminal_history(direction);
    return this.readOutBuffer(len);
  }

  tickBoot(): boolean {
    return this.exports.wryx_tick_boot() !== 0;
  }

  setClock(clockText: string): void {
    this.withString(clockText, (ptr, len) => {
      this.exports.wryx_set_clock(ptr, len);
    });
  }
}

export interface MountOptions {
  /** Open the OS desktop right away and skip the boot page. */
  autostart?: boolean;
  /** Show the boot page, then start it on its own after this many ms. */
  autoLaunchMs?: number;
}

export async function mountRustApp(
  root: HTMLElement,
  options: MountOptions = {}
): Promise<() => void> {
  // First priority: load raw WASM binary (works without wasm-pack)
  let exports: WryxWasmExports | null = null;
  
  // Try to load raw WASM binary first (actual compiled module)
  try {
    const response = await fetch('/wryxos_web.wasm');
    if (response.ok) {
      const wasmBytes = await response.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(wasmBytes, {});
      // Fail here, with a readable message, instead of in the middle of a render
      // with "x is not a function". Only the Dev Zone route calls this.
      const required = [
        'memory',
        'wryx_alloc',
        'wryx_dealloc',
        'wryx_out_ptr',
        'wryx_init',
        'wryx_render',
      ];
      const missing = required.filter((name) => !(name in instance.exports));
      if (missing.length > 0) {
        throw new Error(
          `WryxOS build is out of date: missing exports ${missing.join(', ')}. ` +
            'Rebuild the Rust crate and replace public/wryxos_web.wasm.'
        );
      }
      exports = instance.exports as WryxWasmExports;
    }
  } catch {
    // Ignore, will try other methods
  }
  
  // Second priority: wasm-pack generated module (wryxos_web.js)
  if (!exports) {
    try {
      const response = await fetch('/wryxos_web.js');
      if (response.ok) {
        const moduleText = await response.text();
        // Execute in global scope to register window.wryxos_web
        (0, eval)(moduleText);
        if (typeof window !== 'undefined' && (window as any).wryxos_web) {
          exports = (window as any).wryxos_web;
        }
      }
    } catch {
      // Ignore
    }
  }
  
  // Third priority: check if already loaded on window (from script tag)
  if (!exports && typeof window !== 'undefined' && (window as any).wryxos_web) {
    exports = (window as any).wryxos_web;
  }
  
  if (!exports) {
    throw new Error('Could not load WryxOS exports');
  }
  
  const runtime = new RustWasmRuntime(exports);

  let initialDark = true;
  try {
    const saved = localStorage.getItem('wryx-theme');
    if (saved === 'light') initialDark = false;
  } catch {
    // Ignore storage restriction
  }

  const params = new URLSearchParams(window.location.search);
  const autostart = options.autostart ?? params.get('autostart') === '1';

  runtime.init(initialDark, autostart);

  // A stub/placeholder build instantiates fine but renders nothing. Say so
  // once, clearly, instead of mounting a blank screen or calling a missing
  // export. Rebuild with `pnpm build:wasm` (Rust + wasm-pack).
  const firstRender = runtime.renderHtml();
  if (!firstRender.trim()) {
    throw new Error(
      'The WryxOS module in public/wryxos_web.wasm is a placeholder and renders nothing. ' +
        'Build the Rust crate with `pnpm build:wasm`, then reload the Dev Zone.'
    );
  }

  const formatClock = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  runtime.setClock(formatClock());

  let bootTimer: number | null = null;
  const scratchTemplate = document.createElement('template');

  const syncTheme = () => {
    const dark = runtime.isDark();
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('wryx-theme', dark ? 'dark' : 'light');
    } catch {
      // Ignore storage restriction
    }
  };

  const scrollTerminalToBottom = () => {
    const el = root.querySelector('[data-terminal-scroll="true"]');
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  };

  const render = () => {
    syncTheme();
    scratchTemplate.innerHTML = runtime.renderHtml();
    morphChildren(root, scratchTemplate.content as unknown as Element);

    if (runtime.isLaunching() && bootTimer === null) {
      bootTimer = window.setInterval(() => {
        const changed = runtime.tickBoot();
        if (changed) {
          render();
        }
        if (!runtime.isLaunching() && bootTimer !== null) {
          window.clearInterval(bootTimer);
          bootTimer = null;
        }
      }, 160);
    } else if (!runtime.isLaunching() && bootTimer !== null) {
      window.clearInterval(bootTimer);
      bootTimer = null;
    }
  };

  // Delegated click handler
  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (actionEl) {
      const action = actionEl.getAttribute('data-action');
      if (action) {
        runtime.dispatchAction(action);
        render();
        if (
          action === 'run_current_file' ||
          action === 'zsh_neofetch' ||
          action.startsWith('os_run_compiler:')
        ) {
          scrollTerminalToBottom();
        }
        return;
      }
    }

    // Clicking inside terminal container focuses the Zsh input
    if (target.closest('[data-terminal-scroll="true"]') && !target.closest('button')) {
      const zshInput = root.querySelector<HTMLInputElement>('[data-zsh-input="true"]');
      zshInput?.focus();
    }
  });

  // Delegated input & select change handler
  const handleFieldEvent = (event: Event) => {
    const target = event.target as
      | HTMLInputElement
      | HTMLTextAreaElement
      | HTMLSelectElement
      | null;
    if (!target) return;
    const field = target.getAttribute('data-input');
    if (!field) return;

    const needsRender = runtime.setInput(field, target.value);
    if (needsRender) {
      render();
    }
  };

  root.addEventListener('input', handleFieldEvent);
  root.addEventListener('change', handleFieldEvent);

  // Delegated form submit handler
  root.addEventListener('submit', (event) => {
    const form = event.target as HTMLFormElement | null;
    if (!form) return;
    const formName = form.getAttribute('data-submit');
    if (!formName) return;

    event.preventDefault();
    runtime.submitForm(formName);
    render();

    if (formName === 'zsh_submit') {
      scrollTerminalToBottom();
      const zshInput = root.querySelector<HTMLInputElement>('[data-zsh-input="true"]');
      if (zshInput) {
        zshInput.value = '';
        zshInput.focus();
      }
    }
  });

  // Zsh ArrowUp / ArrowDown command history
  root.addEventListener('keydown', (event) => {
    const target = event.target as HTMLInputElement | null;
    if (!target || !target.hasAttribute('data-zsh-input')) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const nextCmd = runtime.navigateTerminalHistory(event.key === 'ArrowUp' ? 1 : -1);
      target.value = nextCmd;
    }
  });

  // Clock refresh in OS top bar
  const clockTimer = window.setInterval(() => {
    runtime.setClock(formatClock());
    if (runtime.getScreen() === 'os') {
      render();
    }
  }, 15000);

  render();

  // Optional: run the boot animation on its own and enter the OS desktop.
  let autoLaunchTimer: number | null = null;
  if (options.autoLaunchMs && runtime.getScreen() === 'boot') {
    autoLaunchTimer = window.setTimeout(() => {
      autoLaunchTimer = null;
      if (runtime.getScreen() === 'boot' && !runtime.isLaunching()) {
        runtime.dispatchAction('launch_os');
        render();
      }
    }, options.autoLaunchMs);
  }

  // Stops the timers and clears the host when the surrounding view unmounts.
  return () => {
    window.clearInterval(clockTimer);
    if (bootTimer !== null) {
      window.clearInterval(bootTimer);
      bootTimer = null;
    }
    if (autoLaunchTimer !== null) {
      window.clearTimeout(autoLaunchTimer);
      autoLaunchTimer = null;
    }
    root.replaceChildren();
  };
}
