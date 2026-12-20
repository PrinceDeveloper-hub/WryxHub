# WryxOS Production Readiness

Date: 2026-12-19
Scope: WryxBridge Windows companion + WryxOS Linux-facing apps (WryxSH, WryxOpen,
WryxPKG, System Monitor, WSLg launcher, Settings → System Integration).
Protocol: `1.1` (additive message fields only; existing clients keep working).

## Verdict

The implementation is **functionally complete for the local Windows 11/10 +
WSLg + Ubuntu 26.04 development target**, with one explicitly **BLOCKED**
verification area: companion privileged APT operations that need the Ubuntu
user's sudo password (`sadik`). That path is implemented and its negative auth
cases passed, and the same real APT lifecycle was exercised at root level, but
the successful password-authenticated companion path and its cancel/lock/
dependency sub-cases were not executed E2E because the password is unavailable.
Release should not claim those cases as PASS until run with the prerequisite
below.

**Post-readiness owner change (2026-12-19):** loopback pairing is now
auto-approved for allowed origins by default (no 6-digit code), as requested.
The code-based flow remains available with `requirePairingCode: true` /
`WRYXOS_COMPANION_REQUIRE_PAIRING_CODE=true` and is mandatory for remote binds.
This lowers the local-approval bar on a shared Windows account; see
`docs/WRYXOS_SECURITY.md`.

## Milestone status

| Phase | Deliverable | Status | Actual evidence |
| --- | --- | --- | --- |
| 1 | Independent companion install + secure pairing | PASS | `companion/windows/src/install.ts` copies build + `ws`/`node-pty`, creates Startup shortcut/launchers and health-checks; installed at `%APPDATA%\WryxOS\Companion`, health on `127.0.0.1:9443`. Default loopback auto-pair and opt-in two-step 6-digit code mode both verified (auto-pair E2E 15/15); code-mode security seen in Security E2E. |
| 2 | Chunked resumable streaming upload/download | PASS | Streaming E2E 42/42: empty/binary, wrong SHA, no overwrite, permission denied, insufficient space, cancel/cleanup, interrupted upload/download resume, configurable chunk sizes, 100 MB / 500 MB / 1 GB with matching SHA-256. |
| 3 | Real WSLg GUI discovery/launch/dependency reporting | PASS (process-level) | APT/GUI E2E 22/22: real `.desktop` entries parsed; Mousepad, Galculator and PCManFM launched to `running` with real Linux PIDs/commands and WSLg env, stopped to `exited`, real `missing_dependency` fixture reported; WSLg detected. Window pixels were not screenshot-asserted. |
| 4 | Full Ubuntu APT lifecycle | PARTIAL — BLOCKED for privileged companion auth | Unprivileged companion queries and auth-rejection paths pass in security E2E; root-level real WSL APT update/install/remove/upgrade/nonexistent-package/lock-contention/restore pass in APT/GUI E2E. Companion `install`/`remove`/`upgrade`/`update_index`/`clean_cache`, cancel, lock_busy and dependency classification with a real sudo password are **BLOCKED**. |
| 5 | Production companion security | PASS (default loopback auto-pair noted) | Auto-pair E2E 15/15 (default auto-pair, opt-in code mode on secondary companion, origin rejection, revoke), Security E2E 53/53, TLS E2E 12/12, session-expiry E2E 6/6, automated unit tests (139 total incl. `wryxosCompanionSecurity.test.ts`): origin/close codes, signed envelopes, replay/timestamp, session revoke and expiry, rate limits/lockout, path traversal/injection, APT auth escalation rejection, loopback bind, TLS trust/hostname validation and TLS fail-closed startup. |
| 6 | All Linux surfaces share authenticated companion + Ubuntu identity; no stale data | PASS (code + integration evidence) | Shared `linuxSystem` client/cache used by WryxSH, WryxOpen, WryxPKG and System Monitor; cache invalidated on companion disconnect; Linux source explicitly separated from WryxFS/KERNEXT labels. UI-level disconnect stale-render E2E is not automated (unit/type/build + companion disconnect cleanup verified). |
| 7 | Full gates + real E2E + docs | PASS with one BLOCKED case | `pnpm install --frozen-lockfile`, `pnpm typecheck`, companion `tsc --noEmit`, `pnpm test` (139/139), `pnpm build`; E2E security 53, streaming 42, APT/GUI 22, TLS 12, session expiry 6, auto-pair 15; five docs updated/created. |

## Architecture summary

- **Trust boundary**: Windows companion is the only process that calls `wsl.exe`.
  It binds `127.0.0.1:9443` by default. Every non-pairing/non-ping request needs
  a session bearer token plus an HMAC-SHA256 signed envelope (`token`,
  `requestId`, `timestamp`, `nonce`, `signature`, canonical
  `type\nrequestId\ntimestamp\nnonce\nsha256(stableStringify(payload without signature))`).
  Device identity and session keys/hashes are DPAPI-encrypted on Windows.
- **Pairing**: on the default loopback bind, `pairing_request` validates the
  allowed origin + protocol `1.1` and returns a session token/HMAC key
  immediately (no code; stale code file removed). Set
  `requirePairingCode: true` (or `WRYXOS_COMPANION_REQUIRE_PAIRING_CODE=true`)
  to require explicit approval: `pairing_request` → pending id + 6-digit code
  shown in the companion console / `~/.wryxos/pairing-code.txt`;
  `pairing_confirm` with the code. Codes are one-time, expire, are limited to
  2 failed attempts and are removed after success. Remote binds always require
  the code.
- **WSL execution**: all commands use `wsl.exe -d <validated distro> --exec ...`
  with positional arguments and fixed scripts; no shell interpolation of user
  strings. Paths are absolute-normalised, traversal/control characters rejected,
  output/input bounded.
- **Streaming**: `ft_download_*` / `ft_upload_*` JSON messages over the same
  authenticated WebSocket, ack-window backpressure, configurable chunks
  (64 KiB–16 MiB), concurrency cap, disk reserve, incremental SHA-256,
  hidden staging + manifest for resume, atomic no-overwrite move, cleanup on
  failure/cancel.
- **GUI**: real `.desktop` parsing/discovery inside Ubuntu, WSLg detection,
  direct `--exec` launch of parsed argv, real Linux PID tracking/exit status,
  `terminal_required` and `missing_dependency` reporting.
- **APT**: validated action/package/query allowlist, `dpkg-query` verification,
  `sudo -n` then optional one-time password over sudo stdin only, per-distro
  change serialisation, error classification and cancellation.
- **Transport security**: optional `https`/`wss` with configured cert/key.
  Misconfigured TLS fails closed (no plaintext downgrade). Remote binding
  additionally requires `allowRemote` + TLS.

## Changed files

See `docs/WRYXOS_AUDIT.md` §4 for the authoritative list. In short: companion
`src/{server,pairing,security,secureStore,config,fileTransfer,linuxGui,linuxPackages,linuxSystem,wsl,types,install}.ts`;
browser `system/{companion,fileTransfer,sha256,linuxSystem,linuxPackages,boot,index}.ts`
and `FileManagerApp`, `SettingsApp`, `WryxPkgApp`; unit test
`src/utils/wryxosCompanionSecurity.test.ts`; companion README and five docs.

## Known limitations and risks

1. **BLOCKED privileged companion APT E2E** — exact prerequisite: run the
   companion E2E while signed in as an Ubuntu user with a known sudo password
   (or passwordless sudo configured for the test user), then execute
   `install`, `remove`, `upgrade`, `update_index`, `clean_cache`, cancel,
   `lock_busy` and `dependency` cases through the authenticated companion and
   attach results. Currently only root-level WSL equivalents and
   auth-required/bad-password rejection are verified.
2. **Companion-level cancel/lock/dependency classifications** — implemented and
   partly covered by root-level and unit evidence, but not driven through the
   companion's privileged path (same prerequisite as #1). `linux_pkg_cancel` of
   an unknown operation returns `false` and was verified.
3. **WSLg window rendering** — launches verified real Linux processes/PIDs,
   WSLg env and exit status, not visual window presence via screenshot.
4. **Browser session storage** — token/HMAC key are persisted in IndexedDB
   (origin-scoped) for reconnect/session restore, not a browser hardware
   keystore. Revoking in Settings or clearing site data removes access.
5. **TLS certificate trust** — E2E used a self-signed cert with Node's pinned CA
   and hostname checks, without disabling verification. Production browsers
   require a certificate trusted by the OS/browser on the companion port.
6. **Installer elevation/logging** — firewall rule creation needs admin; the
   installer is non-fatal if that step fails (loopback-only use does not need a
   firewall rule). The installed launcher uses the machine's Node executable;
   a signed standalone packaged installer remains a release task.
7. **E2E harness location** — evidence scripts run from
   `%TEMP%\wryx-e2e\` and are not yet a committed CI job. The in-repo
   `src/utils/wryxosCompanionSecurity.test.ts` is run by `pnpm test`.
8. **Default loopback auto-pair (owner change)** — with `requirePairingCode`
   unset/false, any allowed-origin page or local process on the Windows machine
   can pair without the 6-digit code. Sessions still require signed HMAC
   envelopes and expire/revoke; set `requirePairingCode: true` (or env
   `WRYXOS_COMPANION_REQUIRE_PAIRING_CODE=true`) to restore code approval. Remote
   binds enforce code approval regardless.
9. **Other WryxOS browser services** (`process.ts`, `monitor.ts`, `memory.ts`,
   virtual WryxFS/KERNEXT) stay browser-only by design and remain labelled so;
   they are not Ubuntu telemetry.

## Release checklist

- [x] Companion builds: `cd companion/windows && npx tsc --noEmit`.
- [x] Root gates: `pnpm install --frozen-lockfile`, `pnpm typecheck`,
      `pnpm test` (139 pass), `pnpm build`.
- [x] Live E2E run against installed companion: security 53/53, streaming
      42/42, APT/GUI 22/22, TLS 12/12, session expiry 6/6, auto-pair 15/15
      (see test results doc).
- [x] Pairing default auto-approve on loopback; opt-in code mode + remote-bind
      code enforcement verified.
- [x] TLS misconfiguration fails closed; remote bind requires explicit allowRemote
      + TLS.
- [ ] Run the BLOCKED privileged companion APT/cancel/lock/dependency E2E with a
      known sudo credential/policy and record results.
- [ ] Produce a signed/distributable Windows installer and verify on a clean
      Windows machine with a trusted TLS certificate.
- [ ] Move E2E harness into CI with reproducible fixtures.

## Deployment notes

- Static frontend build: `pnpm build` → `dist/`. `VITE_*` env vars configure
  Convex/Clerk; the WryxBridge companion is a separate local Windows process
  and is not deployed with the web bundle.
- On an HTTPS-hosted WryxHub the browser client refuses `ws://` and requires the
  companion to run with `tlsCertPath`/`tlsKeyPath` (see
  `docs/WRYXOS_INSTALLATION.md`). The client requires `secure: true` when the
  page is HTTPS.
- Never expose the companion port to a network without TLS and
  `allowRemote: true`; prefer loopback.
