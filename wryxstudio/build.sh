#!/bin/bash
# Build the WryxStudio WebAssembly module into public/.
# Needs Rust (https://rustup.rs) with the wasm32-unknown-unknown target.
# No wasm-bindgen or wasm-pack needed: the crate exposes a plain C ABI.

set -e
cd "$(dirname "$0")"

if ! command -v cargo >/dev/null 2>&1; then
  export PATH="$HOME/.cargo/bin:$PATH"
fi

rustup target add wasm32-unknown-unknown >/dev/null 2>&1 || true
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/wryxstudio.wasm ../public/wryxstudio.wasm

echo "Built public/wryxstudio.wasm"
