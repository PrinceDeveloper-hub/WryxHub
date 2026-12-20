# WryxOS Companion Installation and Operation

Date: 2026-12-19
Applies to: WryxBridge Windows companion v0.1.0, protocol `1.1`, WryxHub in
`src/devzone/wryxos/` (WryxOS Dev Zone).

## 1. Prerequisites

- **Windows 10/11** (verified on Windows 10.0.19045). Node.js 20+ (verified on
  v24.21.0) and pnpm (verified on 12.21.0).
- **WSL 2 with a real distribution** (verified: Ubuntu 26.04.1 LTS, WSL
  3.0.1.0). The companion validates distribution names and calls `wsl.exe`; the
  default distribution is discovered from WSL, not hardcoded.
- **WSLg** for Linux GUI applications: WSL with WSLg installed (`/mnt/wslg`,
  `DISPLAY`/`WAYLAND_DISPLAY`, `gtk-launch`). On Ubuntu, `gtk-launch` comes
  from `libgtk-3-bin`. Example real test applications: `mousepad`,
  `galculator`, `pcmanfm`.
- For the WryxHub web app itself: `pnpm install --frozen-lockfile` at the repo
  root. Optional Convex/Clerk variables go in `.env.local` (copy
  `.env.example`); only `VITE_*` reaches the browser. The companion is a
  separate local Windows process and is not part of the static web bundle.

Useful checks:

```powershell
wsl.exe --version
wsl.exe -l -v
wsl.exe -d Ubuntu --exec bash -c 'id -un; echo "$HOME"; command -v gtk-launch'
```

## 2. Build and run from source (development)

```powershell
cd companion\windows
pnpm install --frozen-lockfile
pnpm build          # npx tsc -> dist/
pnpm start          # node dist/main.js (console visible for pairing codes)
```

The companion listens on `http://127.0.0.1:9443` / `ws://127.0.0.1:9443` by
default. Check health:

```powershell
Invoke-RestMethod http://127.0.0.1:9443/health
# => service=wryxbridge, status=ok, protocolVersion=1.1, tls=false
```

## 3. Independent Windows installation (end user)

From `companion/windows`:

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm install-companion     # or: node dist/install.js
```

What the installer does (`src/install.ts`):

- Copies `dist/` and dereferenced runtime dependencies (`ws`, `node-pty`) to
  `%APPDATA%\WryxOS\Companion`, so the installed copy does not depend on the
  repository folder.
- Creates `wryxos-companion.bat` (visible manual launcher) and
  `wryxos-companion-hidden.vbs` (hidden launcher), plus a Startup shortcut
  `WryxOS Companion.lnk` in `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup`.
- Writes install metadata to `~\.wryxos\install-info.json`, starts the hidden
  companion now and waits for `/health` on the configured port.
- Tries to add the `WryxOS Companion` Windows Firewall rule. This step may need
  administrator rights and is non-fatal; loopback-only operation does not
  require a firewall exception.
- The hidden launcher embeds the current Node executable path. If Node is moved
  or upgraded to a different path, stop the companion and re-run
  `pnpm build` + `pnpm install-companion`.

To start manually later, double-click the Startup shortcut or run:

```powershell
%APPDATA%\WryxOS\Companion\wryxos-companion.bat
```

### Updating the installed companion

Stop the process listening on 9443, rebuild, re-install and verify:

```powershell
Get-NetTCPConnection -LocalPort 9443 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
cd companion\windows
pnpm build
pnpm install-companion
Invoke-RestMethod http://127.0.0.1:9443/health
```

### Uninstalling

```powershell
cd companion\windows
pnpm uninstall-companion   # node dist/install.js uninstall
```

This removes the firewall rule, Startup shortcut, install directory and
`install-info.json`. Configuration, approved apps, DPAPI-protected device
identity/sessions and pairing material in `~\.wryxos` are intentionally kept.
To fully reset pairings/history, stop the companion and remove `~\.wryxos`
(and the install directory if it remains). Never commit `.env.local`,
certificates, keys or `~\.wryxos` contents.

## 4. Pairing with WryxHub

**Default behavior (loopback):** pairing is automatic. No code is required;
the companion accepts allowed origins/protocol `1.1` from `127.0.0.1` and
returns a session directly (still origin-, HMAC- and expiry-protected).

1. Start the companion (installed or `pnpm start`).
2. Open WryxHub in the browser and go to **Settings → System Integration**.
3. The page connects and pairs automatically. If it shows **Connected — not
   paired**, click **Pair with companion** once; it should become paired
   without prompting for a code.
4. The paired session is shown with expiry (default 24 h) and can be revoked at
   any time with **Revoke**. Revoking invalidates the token immediately.
5. A new browser profile on the same Windows machine will also auto-pair on
   the default loopback bind.

**Optional code approval:** to require a six-digit code for every new browser,
set one of:

```json
// ~/.wryxos/companion-config.json
{ "requirePairingCode": true }
```

```powershell
$env:WRYXOS_COMPANION_REQUIRE_PAIRING_CODE = "true"
```

In code mode, clicking **Pair with companion** shows a pairing prompt and the
companion prints the code in its console and writes it to
`C:\Users\<you>\.wryxos\pairing-code.txt` (useful when the installed companion
runs hidden). Enter the code within 5 minutes; max two wrong entries. Remote
binds (`allowRemote: true` + TLS) always require the code regardless of this
setting.

If the companion is not running or the origin is not allowed, the app reports
the failure and keeps Linux surfaces in their explicitly labelled disconnected/
browser-fallback states. Never enter your Ubuntu password into any companion
pairing prompt; an Ubuntu password is only used by WryxPKG's separate APT
authorization dialog.

### Approved Windows apps

`~\.wryxos\approved-apps.json` controls allowlisted native Windows apps. Default
entries are Notepad, Calculator, VS Code, PowerShell, Command Prompt and File
Explorer. Edit this file directly (CLI `add-app` is not implemented); only
allowlisted ids can be launched, and launches require an authenticated paired
session.

## 5. HTTPS/WSS configuration

WryxHub served over `https://` must connect over `wss://`; the browser code
automatically uses `wss:` on an HTTPS page and refuses a non-TLS companion
configuration. Configure TLS on the companion with certificate/key files:

`~\.wryxos\companion-config.json`:

```json
{
  "tlsCertPath": "C:\\Users\\<you>\\.wryxos\\tls\\companion.crt",
  "tlsKeyPath": "C:\\Users\\<you>\\.wryxos\\tls\\companion.key"
}
```

or environment overrides before starting the companion:

```powershell
$env:WRYXOS_COMPANION_TLS_CERT = "$HOME\.wryxos\tls\companion.crt"
$env:WRYXOS_COMPANION_TLS_KEY  = "$HOME\.wryxos\tls\companion.key"
```

Requirements:

- The certificate must be valid for **`127.0.0.1` / `localhost`** (SAN DNS and
  IP). For a browser client, the issuing CA must be trusted by Windows/browser.
  For development, a self-signed cert with the right SAN can be imported into
  `Cert:\CurrentUser\Root` on the test machine; never disable certificate
  validation in the production client.
- The certificate/key files must be readable by the companion user and kept
  private. Do not commit them.
- If TLS is configured but loading the files fails, the companion **fails
  closed** (exits non-zero, no listener) rather than falling back to plaintext.
- `/health` reports `"tls": true` when HTTPS/WSS is active. Clients must use
  `https://127.0.0.1:9443/health` and `wss://127.0.0.1:9443` then.

Optional remote access (not recommended for normal desktop use): set both
`host`/`WRYXOS_COMPANION_HOST` to a non-loopback address, `allowRemote:
true`/`WRYXOS_COMPANION_ALLOW_REMOTE=true`, and TLS. Without both `allowRemote`
and TLS the companion forces `127.0.0.1`. Prefer keeping the loopback default.

### Environment variable reference

| Variable | Config key | Default / range |
| --- | --- | --- |
| `WRYXOS_COMPANION_HOST` | `host` | `127.0.0.1`; non-loopback forces loopback unless allowRemote + TLS |
| `WRYXOS_COMPANION_PORT` | `port` | `9443` |
| `WRYXOS_COMPANION_LOG_LEVEL` | `logLevel` | `info` |
| `WRYXOS_COMPANION_TLS_CERT` | `tlsCertPath` | unset |
| `WRYXOS_COMPANION_TLS_KEY` | `tlsKeyPath` | unset |
| `WRYXOS_COMPANION_WSL` | `wslEnabled` | `true` (`0/false/off/no` disables) |
| `WRYXOS_COMPANION_MAX_PTY` | `maxPtySessions` | `8` (1–32) |
| `WRYXOS_COMPANION_CHUNK_BYTES` | `transferChunkSizeBytes` | `2 MiB` (64 KiB–16 MiB) |
| `WRYXOS_COMPANION_MAX_TRANSFERS` | `maxConcurrentTransfers` | `6` (1–32) |
| `WRYXOS_COMPANION_SESSION_TTL_MS` | `sessionTtlMs` | 24 h; parsed ≥ 60 s, effective minimum 5 min |
| `WRYXOS_COMPANION_ALLOW_REMOTE` | `allowRemote` | `false` (`1/true/yes`) |
| `WRYXOS_COMPANION_REQUIRE_PAIRING_CODE` | `requirePairingCode` | `false` (loopback auto-pairs; `true` = require 6-digit code; remote binds always require code) |

Configuration file location: `~\.wryxos\companion-config.json`. Environment
variables override file values (and are reevaluated when the process starts).

## 6. End-user WryxOS usage

- **File Manager / WryxOpen**: choose `Ubuntu (WSL)` to browse real Ubuntu
  paths; uploads/downloads stream with progress and SHA-256 verification.
  `WryxFS (browser only)` remains a separate virtual workspace, never Ubuntu.
- **WryxSH / Wryxterm**: open a Linux tab for a real WSL shell (reports PTY vs
  pipe). The KERNEXT tab is explicitly labelled `browser fallback (KERNEXT) -
  not Ubuntu`.
- **WryxPKG**: search/inspect/install/remove/upgrade real Ubuntu packages. If
  APT requests administrator rights, the one-time password dialog appears; the
  password is sent only to `sudo -S` stdin and is not stored or logged. Cancel
  stops the active apt child.
- **System Monitor**: when connected, shows Ubuntu host CPU/memory/disk/uptime/
  processes and allows confirmed `SIGTERM`; otherwise labels WryxOS browser
  runtime telemetry.
- **WSLg GUI apps**: launch from WryxPKG or the Linux GUI launcher list; missing
  dependencies are reported by name. `Terminal=true` entries are listed as not
  launchable from the GUI launcher and must be run in a WryxSH Linux terminal.

## 7. Verification commands

```powershell
# Companion
cd companion\windows
pnpm install --frozen-lockfile
npx tsc --noEmit
Invoke-RestMethod http://127.0.0.1:9443/health

# Repository gates
cd ..\..
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

Live E2E evidence and blocked prerequisites are documented in
`docs/WRYXOS_TEST_RESULTS.md`.

## 8. Troubleshooting

- **Health fails / connection refused**: companion not started or port occupied.
  Run the manual launcher to see logs; check
  `Get-NetTCPConnection -LocalPort 9443 -State Listen`.
- **Pairing prompt appears / connected but not paired**: on default loopback
  pairing is automatic; click **Pair with companion** once. If you installed
  the old build or set `requirePairingCode: true`, read the code from the
  companion console or `~/.wryxos/pairing-code.txt`. Ensure the browser origin
  is in `allowedOrigins`. Restart the companion after updating to clear stale
  in-memory state.
- **HTTPS page cannot connect**: `tlsCertPath`/`tlsKeyPath` must be set and the
  cert trusted; check `https://127.0.0.1:9443/health` shows `"tls": true`.
- **WSLg apps fail with missing dependency**: install the dependency in Ubuntu
  and check `command -v gtk-launch`; WSLg must provide `DISPLAY`/`WAYLAND_DISPLAY`.
- **APT asks for password on every operation**: expected when `sudo -n` is not
  allowed; the password is not retained by design. Configure passwordless sudo
  for the specific test user only if acceptable for that machine.
- **Installed companion runs stale code**: rebuild, stop the old listener and
  re-run `pnpm install-companion` (see §3).
