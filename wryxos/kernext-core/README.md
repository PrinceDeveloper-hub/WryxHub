# KERNEXT core for WryxOS

This is the Rust/WASM build of the shell that runs inside the WryxOS terminal.
Opening the WryxOS terminal starts **Wryxterm**, powered by **KERNEXT**. The
prompt reads `wryxterm ~ $ `; `kernext <dev-command>` remains the engine's
developer command entry point.

It reuses the real branding constants from the pasted KERNEXT project at
`../../terminal/crates/shell-core` (`SHELL_NAME`, `PRODUCT_NAME`, `TAGLINE`,
`VALUES`, `VERSION`), and exposes the same C ABI as `wryxos_core` so the
existing `src/devzone/wryxos/lib/wryxosCore.ts` bridge can load it unchanged.

## Rebuild

```bash
cd wryxos/kernext-core
cargo build --target wasm32-unknown-unknown --release
Copy-Item target\wasm32-unknown-unknown\release\kernext_core.wasm ..\..\public\kernext_core.wasm -Force
```

The browser loads `/kernext_core.wasm` first and falls back to the legacy
`/wryxos_core.wasm` if it is missing. Both are copied into `dist/` by Vite.

## Exports

`wryx_alloc`, `wryx_dealloc`, `wryx_out_ptr`, `wryx_out_len`, `wryx_init`,
`wryx_get_cwd`, `wryx_set_cwd`, `wryx_exec`, `wryx_history`, plus the
KERNEXT-only `wryx_shell_name` and `wryx_banner`.
