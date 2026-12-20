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
`WRYXOS_COMPANION_TLS_KEY`, `WRYXOS_COMPANION_WSL`, `WRYXOS_COMPANION_MAX_PTY`,
`WRYXOS_COMPANION_CHUNK_BYTES`, `WRYXOS_COMPANION_MAX_TRANSFERS`,
`WRYXOS_COMPANION_SESSION_TTL_MS`, `WRYXOS_COMPANION_ALLOW_REMOTE`,
`WRYXOS_COMPANION_REQUIRE_PAIRING_CODE`.

## TLS for HTTPS pages

Browsers block `ws://` connections from HTTPS pages. When WryxHub is served
over HTTPS, configure a certificate/key for the companion (see above) and the
client automatically uses `wss://` on an HTTPS page. The certificate must be
valid for `127.0.0.1`/`localhost` and trusted by the browser/OS; certificate
validation is never disabled by the client. If TLS files are configured but
cannot be loaded, the companion fails closed instead of falling back to
plaintext. Plain `ws://` is for local HTTP development only. A non-loopback
bind requires `allowRemote: true` plus TLS.

## WSL shell sessions (PTY vs pipe)

- `node-pty` is a dependency (`node-pty@1.1.0`, Windows ConPTY prebuilds) and
  sessions run in a real PTY (`pty: true` in `pty_open_response`).
- If the native module cannot load (for example a missing prebuild on another
  platform), sessions fall back to stdio pipes (`pty: false`), which is still a
  real Linux shell process in WSL but has no TTY line discipline or window
  resize. The terminal UI reports which mode is active instead of pretending a
  PTY is available.

## Security model

- Binds to loopback (`127.0.0.1`) by default; remote bind is refused unless
  `allowRemote: true` and TLS are both configured. User paths are never
  interpolated into shell source: WSL operations use fixed `sh -c` scripts with
  positional arguments and `wsl.exe --exec`.
- Pairing validates the browser origin and protocol version (`1.1`). By
  default on a loopback bind (the normal `127.0.0.1` setup) allowed origins are
  paired automatically without a code. Set `requirePairingCode: true` (or
  `WRYXOS_COMPANION_REQUIRE_PAIRING_CODE=true`) to require explicit approval:
  `pairing_request` then returns a pending `pairingId` and prints/writes a
  6-digit one-time code (`~/.wryxos/pairing-code.txt`); `pairing_confirm` must
  echo the code (5-minute expiry, max 2 wrong attempts, per-origin rate limit).
  Remote binds always require the code regardless of this setting. Only
  `pairing_request`, `pairing_confirm` and `ping` are accepted unsigned.
- Completed pairing yields a bearer session token (companion stores only its
  SHA-256 hash) and a per-session HMAC key (DPAPI-encrypted under
  `~/.wryxos/secure/*.dpapi`). Every other request carries `token`,
  `requestId`, `timestamp`, `nonce` and an HMAC-SHA256 `signature`; requests
  enforce a ±2-minute timestamp window, a 5-minute replay cache, origin
  binding, session expiry (default 24 h, minimum 5 min) and revocation.
  Failed auth attempts are audited and close the connection `4003` after 8
  failures; message rates are limited per remote (`4008`) and stale sockets
  close `4002`.
- Streaming transfers (`ft_download_*` / `ft_upload_*`) require authentication,
  use configurable 64 KiB–16 MiB chunks, ack-window backpressure, concurrency
  caps, a disk-space reserve, SHA-256 verification, resumable hidden staging
  files (`cleanup on cancel/failure`) and atomic no-overwrite promotion.
- WSLg GUI launching discovers real `.desktop` entries, parses `Exec` without
  a shell, rejects `Terminal=true` entries and reports missing dependencies by
  name; launched processes are tracked by real Linux PID until exit.
- APT operations are allowlisted; privileged actions use `sudo -n` then an
  optional one-time password over sudo stdin only (never logged or stored).
  One privileged change runs per distro, cancellation aborts the child, and
  failures are classified as `lock_busy`, `dependency`, `not_found`,
  `not_installed`, `auth_required` or `cancelled`. App launches require an
  allowlisted entry in `~/.wryxos/approved-apps.json`.
- Audit events are written to `~/.wryxos/companion-audit.log` with
  password/token/code/HMAC/signature values redacted. See
  `docs/WRYXOS_SECURITY.md` for the full threat model and assumptions.

## Explicitly not supported

- **Mounting WSL or host paths into WryxFS** — WryxFS remains a browser-side
  virtual filesystem. The real Ubuntu filesystem is browsed through File
  Manager's Ubuntu (WSL) source and reported as a bridge-backed WSL mount in
  Settings → Storage; it is never copied into WryxFS.
- **Windows boot/EFI/partition changes** — the companion never touches boot
  configuration or firmware.
- **CLI `add-app`** — edit `~/.wryxos/approved-apps.json` directly.

## Auto-start on Windows login

```powershell
cd companion/windows
pnpm build
pnpm install-companion
```

`install-companion` copies the built companion plus its runtime dependencies
(`ws`, `node-pty`) into `%APPDATA%\WryxOS\Companion`, creates a hidden launcher
(`wryxos-companion-hidden.vbs`) and a visible manual launcher
(`wryxos-companion.bat`), and registers a shortcut in the Windows **Startup**
folder so the bridge starts hidden at every sign-in. It also starts the
companion immediately and checks `http://127.0.0.1:9443/health`. Re-run
`pnpm build` + `pnpm install-companion` after changing the companion source.
`pnpm uninstall-companion` removes the startup shortcut and copied files. The
firewall rule step may require administrator rights (loopback use does not need
it).
