#!/bin/bash
# Build script for wryxos WASM module

set -e

echo "Building wryxos WASM module..."

# Check if wasm-pack is installed
if ! command -v wasm-pack &> /dev/null; then
    echo "Installing wasm-pack..."
    cargo install wasm-pack
fi

# Build for web target
wasm-pack build --target web --out-dir ../../public --out-name wryxos_web

echo "Build complete! WASM module copied to public/"
echo "Output: public/wryxos_web.wasm"
echo "       public/wryxos_web.js"
echo "       public/wryxos_web_bg.wasm"