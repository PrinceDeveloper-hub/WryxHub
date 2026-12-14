#!/usr/bin/env pwsh
# Build script for wryxos WASM module (PowerShell version)

Write-Host "Building wryxos WASM module..." -ForegroundColor Cyan

# Check if wasm-pack is installed
if (-not (Get-Command wasm-pack -ErrorAction SilentlyContinue)) {
    Write-Host "Installing wasm-pack..." -ForegroundColor Yellow
    cargo install wasm-pack
}

# Build for web target
wasm-pack build --target web --out-dir ../../public --out-name wryxos_web

Write-Host "Build complete! WASM module copied to public/" -ForegroundColor Green
Write-Host "Output: public/wryxos_web.wasm" -ForegroundColor Green
Write-Host "       public/wryxos_web.js" -ForegroundColor Green
Write-Host "       public/wryxos_web_bg.wasm" -ForegroundColor Green