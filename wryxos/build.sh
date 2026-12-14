#!/bin/bash
# Build the WryxOS WebAssembly module into public/.
#
# The app fetches /wryxos_web.wasm directly (see src/devzone/wasmBridge.ts), so
# the wasm-pack output `wryxos_web_bg.wasm` is copied to that name.
#
# Needs Rust (https://rustup.rs) with the wasm32-unknown-unknown target and
# `wasm-pack`. Run from anywhere: this script cd's into its own folder.

set -e
cd "$(dirname "$0")"

if ! command -v wasm-pack >/dev/null 2>&1; then
  echo "wasm-pack is missing. Install it with: cargo install wasm-pack"
  exit 1
fi

rustup target add wasm32-unknown-unknown >/dev/null 2>&1 || true

wasm-pack build --target web --release --out-dir ../public --out-name wryxos_web
cp ../public/wryxos_web_bg.wasm ../public/wryxos_web.wasm

echo "Built public/wryxos_web.wasm"
