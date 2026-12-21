# WryxOS Linux Integration Audit

Date: 2026-12-19
Scope: WryxSH (Wryxterm / LinuxTerminalApp), WryxOpen (FileManagerApp),
WryxPKG (WryxPkgApp / packages), System Monitor (SystemMonitorApp), WSLg GUI
launcher and the WryxOS `system/` services. Companion protocol: **1.1**.

This document was originally a pre-change gap audit. It is updated below to
record the implemented state, architecture, actual verification evidence and
remaining release limitations. No simulated Linux result is reported as a real
Ubuntu result: browser-only WryxFS/KERNEXT data remains separately labelled,
and real Ubuntu data is only reported when the authenticated WryxBridge
companion answered from WSL.

## 1. Environment (verified 2026-12-19)

Measured on the development machine through `wsl.exe`:

- Windows: `Microsoft Windows NT 10.0.19045.0`
- WSL: `3.0.1.0`, kernel `6.18.40.1-microsoft-standard-WSL2`
- WSLg: `1.0.79`; `DISPLAY=:0`, `WAYLAND_DISPLAY=wayland-0`,
  `XDG_RUNTIME_DIR=/run/user/1000`, `gtk-launch` present
- Default distribution: `Ubuntu` (`Ubuntu 26.04.1 LTS`)
- Real user/home: `sadik`, `/home/sadik`; `/home/wryx` does not exist
- Node `v24.21.0`, pnpm `12.21.0`

## 2. Baseline gaps (before this work)

- Companion had no real WSL filesystem/system endpoints, no streaming/resumable
  file transfer, no WSLg `.desktop` discovery/launching and no authenticated
  session/request-signing layer.
- File Manager could only browse the browser-only WryxFS; System Monitor showed
  browser runtime metrics; no real Ubuntu GUI dependency reporting existed.
- APT operations existed but had no cancellation, lock/dependency/auth failure
  classification, single-change serialisation or full verified lifecycle.
- `/home/wryx` appeared as a virtual default in browser fallback paths; those
  remain only in the explicitly labelled offline KERNEXT/WryxFS demo and must
  never be presented as Ubuntu content.

## 3. Implemented architecture

### Companion transport and trust boundary (`companion/windows/src/`)

- `server.ts` — loopback WebSocket server (default `127.0.0.1:9443`, protocol
  `1.1`). Rejects unapproved origins with close `4001`, requires paired
  sessions plus HMAC-SHA256 signed envelopes for every request except
  `pairing_request`/`pairing_confirm` and `ping`, rate-limits messages to
  2400 per 10 s per remote (`4008`), closes unauthenticated clients after 8
  failures (`4003`) and closes stale connections after 60 s (`4002`). Supports
  `https`/`wss` with certificate/key; invalid configured TLS now fails closed
  instead of downgrading to plaintext.
- `pairing.ts` — pairing validates allowed origin + protocol `1.1`. Default
  loopback mode (`requirePairingCode` not true, host loopback) creates a
  session immediately with no code and cleans up any stale code file. Opt-in
  code mode (or any remote bind) prints/writes a six-digit code
  (`~/.wryxos/pairing-code.txt`) and returns `pairingId`; `pairing_confirm`
  with the code creates the session. A session carries a bearer token (stored
  only as SHA-256 hash) and a per-session HMAC key. Session TTL defaults to
  24 h (configurable, minimum 5 min); signed requests enforce ±2 min timestamp
  window and a 5 min nonce/requestId replay cache; sessions are origin-bound
  and revocable.
- `secureStore.ts` — device identity and session secrets are encrypted with
  Windows DPAPI (`CurrentUser`) and written with mode `0600` under
  `~/.wryxos/secure/*.dpapi`.
- `security.ts` — canonical request signing, timing-safe verification, sliding
  window rate limiter, audit logging to `~/.wryxos/companion-audit.log` with
  secret/base64/hex redaction.
- `config.ts` — origins, limits, TLS paths, WSL enablement, chunk size,
  concurrency, session TTL. Non-loopback binds are rejected unless both
  `allowRemote` and TLS are configured.

### Real Ubuntu filesystem and host telemetry

- `linuxSystem.ts` — `wsl_fs_request` (`list`, `stat`, `read`, `write`,
  `mkdir`, `delete`, `rename`, `copy`, `exists`) and `wsl_system_request`
  (`system_info`, `processes`, `terminate_process`). Linux paths are validated
  as absolute, normalised, traversal/control-character rejected and passed as
  positional arguments to fixed `sh -c` scripts via `wsl.exe --exec` — user
  paths are never interpolated into shell source. Reads/writes are bounded to
  1 MiB; writes use base64/stdin; processes are capped and signals accept only
  real PIDs/`SIGTERM`.
- `src/devzone/wryxos/system/linuxSystem.ts` — shared browser client and cache
  for Ubuntu distro/home/user/kernel, directory/stat/read/write and host
  telemetry. The cache is invalidated on companion disconnect/status change so
  stale Ubuntu data is not shown as live. `linuxPackages.ts` and
  `SystemMonitorApp` use this shared identity.

### Streaming, resumable file transfer

- `fileTransfer.ts` (companion, ~1.2k lines) — chunked download/upload over
  authenticated messages (`ft_download_*`, `ft_upload_*`), configurable chunk
  size clamped to 64 KiB–16 MiB (default 2 MiB), acknowledgement-window
  backpressure, per-connection concurrency cap (default 6), 4 GiB transfer cap,
  and an 8 MiB disk reserve check before uploads.
  - Uploads stage bytes in `.wryx-upload-<id>.part` + a JSON manifest in the
    destination directory, verify exact byte count and SHA-256 via `sha256sum`,
    then atomically `mv` into place while refusing to overwrite an existing
    destination (`EEXIST`). Staging/manifest files are cleaned up on failure or
    cancel; interrupted uploads are resumable from the exact staged offset.
  - Downloads accept a start offset and emit configurable chunks, requiring
    `ft_download_ack` credits before sending more; cancel kills the underlying
    `wsl.exe` child. Zero-byte and binary files are handled as bytes.
- `src/devzone/wryxos/system/fileTransfer.ts` + `sha256.ts` — browser streaming
  client with progress callbacks, cancellation and incremental pure-TypeScript
  SHA-256. File Manager uses it for Linux uploads/downloads and refuses to
  open binary/large Linux files as text; it never copies Ubuntu data into
  WryxFS (WryxFS stays browser-only).

### WSLg GUI integration

- `linuxGui.ts` — reads real XDG application `.desktop` entries inside the
  selected distro, parses only the `[Desktop Entry]` section, ignores hidden
  `NoDisplay=true` entries, rejects `Terminal=true` entries with
  `terminal_required`, parses `Exec` with a terminal-safe tokenizer (no shell
  invocation, rejects control characters/path traversal in the executable) and
  reports missing binaries as `missing_dependency`.
- Detects WSLg from `/mnt/wslg`, X11/Wayland sockets, `DISPLAY`/
  `WAYLAND_DISPLAY` and `gtk-launch`. Launches parsed argv via `wsl.exe -d
  <distro> --exec env ... <argv>`, stays `launching` until the real
  `WRYX_GUI_PID=` marker is observed, then reports `running` with the real
  Linux PID; stop sends signal to the Linux process and records `exited` and
  exit status. Launch records are capped and cleaned on shutdown.
- `src/devzone/wryxos/system/companion.ts` and `WryxPkgApp` expose
  list/launch/status/stop and surface `missing_dependency`; WSLg environment
  status is shown to users honestly.

### Ubuntu APT lifecycle

- `linuxPackages.ts` — allowlisted actions: `system_info`, `search`, `info`,
  `list_installed`, `list_updates`, `install`, `remove`, `upgrade`,
  `update_index`, `clean_cache`, `storage_info`, `list_sources`, `resolve`,
  `launch_gui`, `check_sudo`. Package names/queries are strictly validated;
  commands pass argv through `wsl.exe --exec` (no shell interpolation).
- Privileged actions attempt `sudo -n`; when authentication is required the
  response carries `authRequired`/`code: 'auth_required'`. A one-time password
  can be supplied by the browser and is passed only to `sudo -S` stdin (never
  logged, stored or echoed). Installs/removals are verified with `dpkg-query`.
- One privileged change per distro is serialised (`lock_busy`); failures are
  classified as `lock_busy`, `dependency`, `not_found`, `not_installed`,
  `auth_required` or `cancelled`; `linux_pkg_cancel` aborts the in-flight
  `wsl.exe` child by operation request id (`AbortController` +
  `AsyncLocalStorage`).

### Browser surfaces and identity

- **WryxSH / Wryxterm** (`LinuxTerminalApp.tsx`): keeps the offline KERNEXT
  browser shell clearly labelled as `browser fallback (KERNEXT) - not Ubuntu`;
  Linux tabs open real WSL PTY/pipe sessions through the companion, report
  `pty: true/false` honestly and use the discovered Ubuntu environment.
- **WryxOpen / File Manager** (`FileManagerApp.tsx`): two explicit sources —
  `WryxFS (browser only)` and `Ubuntu (WSL)`. Linux source is backed by the
  authenticated companion, shows connection/permission errors and streams
  uploads/downloads with progress. Disconnect clears live Linux state.
- **WryxPKG** (`WryxPkgApp.tsx`): real APT operations, one-time password modal,
  cancellation, honest error codes, launch of resolved GUI apps via WSLg with
  missing-dependency messages.
- **System Monitor** (`SystemMonitorApp.tsx`): shows real Ubuntu `/proc`/`ps`/
  `df` CPU, memory, disk, uptime, load and processes through the companion when
  connected; otherwise explicitly labels WryxOS browser runtime telemetry.
  Process termination requires real host confirmation and calls the companion.
- **Settings → System Integration** (`SettingsApp.tsx`): automatic loopback
  pairing (or opt-in pairing prompt for pairing id + six-digit code when
  `requirePairingCode: true`), session status/expiry and revoke; `boot.ts`
  reports pending pairing instead of a generic failure. Removing the
  companion connection clears cached Linux environment state.
- **Launching / updates**: `system/index.ts` exports the shared Linux service;
  `boot.ts` awaits pairing approval honestly.

## 4. Changed files

Companion (`companion/windows/`):

- Modified: `README.md`, `src/config.ts`, `src/install.ts`,
  `src/linuxPackages.ts`, `src/linuxSystem.ts`, `src/pairing.ts`,
  `src/server.ts`, `src/types.ts`, `src/wsl.ts`
- Added: `src/fileTransfer.ts`, `src/linuxGui.ts`, `src/secureStore.ts`,
  `src/security.ts`

Browser (`src/`):

- Modified: `devzone/wryxos/components/apps/FileManagerApp.tsx`,
  `devzone/wryxos/components/apps/SettingsApp.tsx`,
  `devzone/wryxos/components/apps/WryxPkgApp.tsx`,
  `devzone/wryxos/system/boot.ts`, `devzone/wryxos/system/companion.ts`,
  `devzone/wryxos/system/index.ts`, `devzone/wryxos/system/linuxPackages.ts`,
  `devzone/wryxos/system/linuxSystem.ts`
- Added: `devzone/wryxos/system/fileTransfer.ts`,
  `devzone/wryxos/system/sha256.ts`, `utils/wryxosCompanionSecurity.test.ts`

Docs: this file plus `WRYXOS_PRODUCTION_READINESS.md`,
`WRYXOS_SECURITY.md`, `WRYXOS_INSTALLATION.md`, `WRYXOS_TEST_RESULTS.md`.

## 5. Verification evidence (summary)

Full details and exact prerequisites are in `docs/WRYXOS_TEST_RESULTS.md`.

- `pnpm typecheck` PASS; companion `npx tsc --noEmit` PASS;
  `pnpm install --frozen-lockfile` PASS; `pnpm test` **139 pass / 0 fail**;
  `pnpm build` PASS.
- Live companion E2E suites (installed/built companion against real Ubuntu):
  security/auth **53/53**, streaming **42/42**, APT/GUI **22/22**, TLS/WSS
  **12/12**, session expiry **6/6**, auto-pair/code-mode **15/15**.
- **Post-readiness owner change:** loopback pairing auto-approve was added
  after the other suites (Security/TLS/expiry); auto-pair E2E 15/15 verified
  the final default auto-pair build and opt-in code mode
  (`requirePairingCode: true`) on a secondary companion; companion tsc,
  root typecheck and 139/139 unit tests re-ran PASS after the change.
- Real 100 MB, 500 MB and 1 GB upload+download completed with SHA-256 match,
  chunk counts 50/250/512 at 2 MiB chunks and persisted staging cleanup.
- Real WSLg launch of Mousepad, Galculator and PCManFM reached `running` with
  real Linux PIDs/commands/WSLg env, then `exited` after stop; real package
  install/remove/upgrade/update and lock/nonexistent-package failures verified
  at root level.
- **BLOCKED**: companion privileged sudo-password APT lifecycle, companion
  live cancellation and companion lock/dependency failure paths require
  `sadik`'s Ubuntu sudo password (or configured passwordless sudo for
  `sadik`). Unprivileged companion queries and password-rejection paths passed;
  root-level APT lifecycle passed.

## 6. Remaining limitations

- Browser pairing material (token + per-session HMAC key) is persisted in
  origin-scoped IndexedDB for session restore, not in a browser hardware
  keystore; clear site data or revoke in Settings to remove it.
- GUI launch E2E verified real processes, WSLg environment and exit status; it
  did not programmatically screenshot rendered windows or puppet a window
  manager.
- Browser WSS relies on the browser/OS trust store for the companion
  certificate; the E2E suite pinned a CA in Node to test certificate validation
  without disabling verification. Companion TLS is fail-closed if configured
  certificate/key files cannot be read.
- E2E harness scripts are currently out-of-tree development evidence under
  `%TEMP%\wryx-e2e\`; committing a portable CI harness remains a release task.
- WryxFS/KERNEXT browser fallback remains intentionally offline and labelled;
  it is never a substitute for Ubuntu operations.
- Loopback pairing now auto-approves allowed origins by default (owner
  request), so the pairing code is not a barrier unless `requirePairingCode:
  true` or a remote bind is configured. Origin allowlist, signed HMAC
  envelopes, session expiry and revocation still apply; see
  `docs/WRYXOS_SECURITY.md`.

## 7. Release checklist

- [x] Companion protocol `1.1` shared types compile and handshake verified.
- [x] Loopback default, pairing/HMAC auth, replay/expiry/revocation and audit
      redaction verified.
- [x] Default loopback auto-pair (no code) and opt-in code mode via
      `requirePairingCode` verified (auto-pair E2E 15/15); remote binds still
      require code approval.
- [x] Real WSL FS/process/PTY, streaming 100 MB/500 MB/1 GB, WSLg launch and
      root-level APT lifecycle verified on Ubuntu 26.04.1.
- [x] Root `pnpm typecheck`, `pnpm test`, `pnpm build`, companion `tsc`.
- [ ] Obtain Ubuntu sudo credential or passwordless-sudo policy and run the
      companion privileged APT/cancel/lock/dependency E2E cases (BLOCKED).
- [ ] Package and sign a distributable companion installer; verify a clean
      machine install and TLS with a trusted deployment certificate.
- [ ] Move E2E scripts into a repeatable CI job and attach results.
