# WryxBridge — WryxOS Windows Companion

Local Windows companion process for the in-app WryxOS Dev Zone. It exposes a
loopback WebSocket bridge (protocol **1.1**) used by:

- **Linux Integration Mode / WryxSH Linux tabs** — lists installed WSL
  distributions, probes them, and opens real Linux shell sessions (PTY via
  `node-pty`, or a clearly reported non-PTY pipe fallback).
- **Real WSL filesystem and host telemetry** — `wsl_fs_request` provides
  allowlisted filesystem operations (`list`, `stat`, `read`, `write`, `mkdir`,
  `delete`, `rename`, `copy`, `exists`) inside the selected distribution, and
  `wsl_system_request` reports real host info, process list and `SIGTERM`
  signals parsed from `/proc`, `ps` and `df`. Paths are passed as positional
  arguments to fixed `sh -c` scripts (never interpolated into shell strings).
- **Ubuntu APT package management** — `linux_pkg_request` (search, info,
  installed list, updates, install/remove/upgrade, storage, sources, resolve,
  `launch_gui` through WSLg), verified with `dpkg-query` after mutations.
- **Native app launching** — starts only allowlisted Windows applications from
  `~/.wryxos/approved-apps.json` after the browser origin is paired.

## Setup

```powershell
cd companion/windows
pnpm install
pnpm build
pnpm start
```

Defaults: `ws://127.0.0.1:9443`, allowed origins include
`http://localhost:5173`, `http://localhost:3000` and `https://wryxhub.dev`
(plus wildcard subdomains). Configuration is stored in
`~/.wryxos/companion-config.json`; `pnpm start config` prints the effective
config, `pnpm start reset-config` removes the config file and restores defaults.

Environment overrides: `WRYXOS_COMPANION_PORT`, `WRYXOS_COMPANION_HOST`,
`WRYXOS_COMPANION_LOG_LEVEL`, `WRYXOS_COMPANION_TLS_CERT`,
`WRYXOS_COMPANION_TLS_KEY`, `WRYXOS_COMPANION_WSL`, `WRYXOS_COMPANION_MAX_PTY`.

## TLS for HTTPS pages

Browsers block `ws://` connections from HTTPS pages. When WryxHub is served
over HTTPS, configure a certificate/key for the companion (see above) and the
client will use `wss://` on port 9443. Plain `ws://` is for local HTTP
development only.

## WSL shell sessions (PTY vs pipe)

- `node-pty` is a dependency (`node-pty@1.1.0`, Windows ConPTY prebuilds) and
  sessions run in a real PTY (`pty: true` in `pty_open_response`).
- If the native module cannot load (for example a missing prebuild on another
  platform), sessions fall back to stdio pipes (`pty: false`), which is still a
  real Linux shell process in WSL but has no TTY line discipline or window
  resize. The terminal UI reports which mode is active instead of pretending a
  PTY is available.

## Security model

- Binds to loopback (`127.0.0.1`) by default.
- Pairing validates the browser origin, protocol version (`1.1`) and a
  short-lived pairing token; max 3 attempts per token.
- App launches require an allowlisted app entry; unknown IDs are rejected.
- WSL shell commands run through `wsl.exe` for installed distributions only.
- File-system request paths are absolute Linux paths, passed as positional
  arguments; request payloads are bounded (1 MB read/write, 600 processes).

## Explicitly not supported

- **Mounting WSL or host paths into WryxFS** — WryxFS remains a browser-side
  virtual filesystem. The real Ubuntu filesystem is browsed through File
  Manager's Ubuntu (WSL) source and reported as a bridge-backed WSL mount in
  Settings → Storage; it is never copied into WryxFS.
- **Windows boot/EFI/partition changes** — the companion never touches boot
  configuration or firmware.
- **CLI `add-app`** — edit `~/.wryxos/approved-apps.json` directly.

## Install scripts

`pnpm build` then `pnpm install-companion` creates a launcher script, startup
shortcut and firewall rule; `pnpm uninstall-companion` removes them. These
scripts copy `dist/` into `%APPDATA%\WryxOS\Companion` and may require
administrator rights for the firewall rule.
