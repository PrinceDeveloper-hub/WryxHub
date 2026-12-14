// wryxos_web.js - Placeholder module for wryxos WebAssembly
// This file will be replaced by the actual wasm-pack build output
// Run `cd wryxos && wasm-pack build --target web --out-dir ../public --out-name wryxos_web` after installing Rust

// WebAssembly Memory (256 pages = 16MB initial, max 512 pages = 32MB)
export const memory = new WebAssembly.Memory({ initial: 256, maximum: 512 });

// Placeholder exports - these will be replaced by the actual WASM module
export function wryx_alloc(len) {
  console.warn('wryx_alloc: using placeholder');
  return 0;
}

export function wryx_dealloc(ptr, len) {
  console.warn('wryx_dealloc: using placeholder');
}

export function wryx_out_ptr() {
  console.warn('wryx_out_ptr: using placeholder');
  return 0;
}

export function wryx_init(themeIsDark, autostart) {
  console.warn('wryx_init: using placeholder');
}

export function wryx_render() {
  console.warn('wryx_render: using placeholder');
  return 0;
}

export function wryx_is_dark() {
  return 1;
}

export function wryx_is_launching() {
  return 0;
}

export function wryx_get_screen() {
  return 2; // OS screen
}

export function wryx_dispatch_action(ptr, len) {
  console.warn('wryx_dispatch_action: using placeholder');
}

export function wryx_set_input(fieldPtr, fieldLen, valPtr, valLen) {
  return 0;
}

export function wryx_submit_form(ptr, len) {
  console.warn('wryx_submit_form: using placeholder');
}

export function wryx_terminal_history(direction) {
  return 0;
}

export function wryx_tick_boot() {
  return 0;
}

export function wryx_set_clock(ptr, len) {
  console.warn('wryx_set_clock: using placeholder');
}

// Export the module object for window registration
const wryxos_web = {
  memory,
  wryx_alloc,
  wryx_dealloc,
  wryx_out_ptr,
  wryx_init,
  wryx_render,
  wryx_is_dark,
  wryx_is_launching,
  wryx_get_screen,
  wryx_dispatch_action,
  wryx_set_input,
  wryx_submit_form,
  wryx_terminal_history,
  wryx_tick_boot,
  wryx_set_clock,
};

// Register on window for wasmBridge compatibility
if (typeof window !== 'undefined') {
  window.wryxos_web = wryxos_web;
}

export default wryxos_web;