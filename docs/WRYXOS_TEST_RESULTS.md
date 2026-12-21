# WryxOS Test Results and Evidence

Date: 2026-12-19
Environment: Windows 10.0.19045, Node v24.21.0, pnpm 12.21.0, WSL 3.0.1.0,
kernel `6.18.40.1-microsoft-standard-WSL2`, WSLg 1.0.79, Ubuntu 26.04.1 LTS,
Ubuntu user/home `sadik` / `/home/sadik`.

All results below were run after the final source edits except as noted:
security, TLS, session expiry, fail-closed TLS check and repository gates were
re-run after the last edit (TLS fail-closed startup). Streaming and APT/GUI
suites were run against the immediately preceding build; the only later code
change was the TLS fail-closed error path in `server.ts` (no streaming, APT or
GUI logic changed). E2E evidence JSON files are under
`%TEMP%\wryx-e2e-*-results.json` and logs under `%TEMP%\wryx-e2e\` on the test
machine.

**Post-readiness owner change (loopback auto-pair):** after the suites below
ran, loopback pairing was changed to auto-approve allowed origins by default
(no 6-digit code), with opt-in code mode via `requirePairingCode:
true`/`WRYXOS_COMPANION_REQUIRE_PAIRING_CODE=true` and mandatory code mode for
remote binds. Final companion rebuild/reinstall, companion `tsc`, root
`typecheck`, `pnpm test` (139/139) and a focused live `e2e-auto-pair.mjs`
(15/15 PASS) verify the new build; that suite also re-verified the opt-in code
flow on a secondary companion. The earlier Security, TLS and session-expiry
suites exercised the prior default code-mode build for unchanged paths.

## 1. Repository gates (final)

| Command | Working directory | Result |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | repo root | PASS (exit 0) |
| `pnpm typecheck` (`tsc -b`) | repo root | PASS (exit 0) |
| `pnpm test` (`tsx --test src/utils/*.test.ts`) | repo root | **139 tests, 139 pass, 0 fail** |
| `pnpm build` (`tsc -b && vite build`) | repo root | PASS (exit 0; Vite built `dist/`; chunk-size warning only) |
| `pnpm install --frozen-lockfile` | `companion/windows` | PASS (exit 0) |
| `npx tsc --noEmit` | `companion/windows` | PASS (exit 0) |
| `npx tsc; node dist/install.js` | `companion/windows` | PASS; installed to `%APPDATA%\WryxOS\Companion`; listener `127.0.0.1:9443` |
| `GET http://127.0.0.1:9443/health` | installed companion | `{"service":"wryxbridge","status":"ok","protocolVersion":"1.1","wslEnabled":true,"nativePty":true,"tls":false}` |

In-repo automated security/regression tests (`src/utils/wryxosCompanionSecurity.test.ts`,
run by `pnpm test`):

- Incremental browser SHA-256 vs Node `crypto` vectors and chunk boundaries.
- Browser/companion `stableStringify` and HMAC request-signature agreement;
  tampered payload/timestamp/key rejected.
- Rate limiter sliding-window and reset behavior.
- Audit redaction of token/hmac/password/code/base64/hex values.
- Linux path normalization and traversal/control-character rejection.
- Origin allowlist exact/subdomain/lookalike rejection.
- Signal verification strictness (case-sensitive hex, length).
- Desktop-entry parsing, hidden/terminal handling and shell-free `Exec` parsing.
- Streaming path safety, chunk clamping, base64 round-trip and disk-space reserve.

## 2. Live E2E suites

The live suites connect to the real companion over WebSocket using the same
signed protocol and compiled `companion/windows/dist/security.js` helpers, and
execute real WSL/Ubuntu operations. Scripts live in
`C:\Users\sk629\AppData\Local\Temp\opencode\wryx-e2e\` (out-of-tree development
harness; see limitations).

| Suite | Command | Result | Evidence file |
| --- | --- | --- | --- |
| Security/auth | `node ...\e2e-security.mjs` | **53 / 53 PASS**, exit 0 | `%TEMP%\wryx-e2e-security-results.json`, `security-run.log` |
| Streaming | `node ...\e2e-streaming.mjs` | **42 / 42 PASS**, exit 0 | `%TEMP%\wryx-e2e-streaming-results.json`, `streaming-run.log` |
| APT + WSLg GUI | `node ...\e2e-apt-gui.mjs` | **22 / 22 PASS**, exit 0 | `%TEMP%\wryx-e2e-apt-gui-results.json`, `apt-gui-run.log` |
| TLS/WSS | `node ...\e2e-tls.mjs` | **12 / 12 PASS**, exit 0 | `%TEMP%\wryx-e2e-tls-results.json`, `tls-run.log` |
| Session expiry | `node ...\e2e-session-expiry.mjs` | **6 / 6 PASS**, exit 0 | `%TEMP%\wryx-e2e-session-expiry-results.json`, `session-expiry-run.log` |
| Auto-pair + opt-in code mode (final build) | `node ...\e2e-auto-pair.mjs` | **15 / 15 PASS**, exit 0 | `%TEMP%\wryx-e2e-auto-pair-results.json`, `auto-pair-run.log` |

### 2.1 Security/auth suite — 53 PASS

Verified cases:

- Unauthorized origin closes with `4001`; welcome advertises protocol `1.1`.
- Two-step pairing: pending response + code file, wrong code rejected, correct
  code succeeds, code file removed after confirm.
- Unsigned `ping` allowed; signed `validate_token` works; unsigned command
  rejected (`missing_auth`); tampered signature, tampered payload, wrong HMAC,
  invalid token, replayed request, stale timestamp and future timestamp all
  rejected with expected error codes.
- Auth lockout closes with `4003` after 8 failures; message flood closes with
  `4008` ("Rate limit exceeded", observed ~186 ms for the burst).
- Session revoke invalidates the token (`before: wsl_list_response`,
  `revoke: true`, `after: invalid_token`).
- Real WSL: list distros, probe Ubuntu, system info; FS list home, small
  write/read, permission-denied write (`/etc/...`) and read (`/etc/shadow`).
- Traversal/validation rejections: `..` path list/read, relative path, invalid
  distro injection, invalid package name injection, invalid desktop id.
- Real PTY: open session, run a real Bash command and receive output, resize
  accepted.
- APT unprivileged queries: search `hello`, info includes dependency, installed
  list, updates, sources, storage info, system info, resolve installed `hello`,
  not-found error; unknown cancel id returns `false`.
- Sudo/auth boundary: `check_sudo` without password returns
  `{ok:true, authRequired:true}`; bad-password check rejected; privileged
  `install` without password and with bad password both rejected with
  `authRequired` / `code: auth_required` (no state change).
- GUI discovery: lists real installed apps, rejects `Terminal=true` entry,
  rejects unknown desktop id.
- Session expiry suite (separate, 6/6 PASS): secondary companion with minimum
  5-minute TTL (`ttlObserved: 299056 ms`), session valid before expiry, after
  expiry signed request rejected with `code: expired`, session removed
  (`invalid_token` afterwards), and fresh pairing after expiry works.

### 2.2 Streaming suite — 42 PASS

Verified cases:

- Empty file upload/download and zero stat size.
- Wrong SHA-256 on upload: `code: integrity`, destination absent, no staging or
  manifest remnants.
- Binary file with embedded NUL/control bytes uploaded in 64 KiB chunks,
  downloaded in custom 64 KiB and 128 KiB chunks, SHA-256 matches; download
  chunk request clamped to 64 KiB minimum; binary file is refused when opened
  as text (not silently corrupted).
- No silent overwrite: upload start to existing path rejected with
  `code: exists` and `error: "Destination already exists; refusing to overwrite"`;
  original file remained intact.
- Permission denied upload (`/etc/...`) and download (`/etc/shadow`) mapped to
  `permission_denied`.
- Insufficient space simulated with an 8 MiB-reserve condition: upload rejected
  `code: no_space`, staging and manifest cleaned.
- Upload cancel removes staging/manifest; interrupted upload keeps staging +
  manifest for resume (`3145728` bytes received, manifest exists) and resume
  with `transferId` + offset returns `resumed: true`, completes 10 MiB file,
  SHA matches, staging clean.
- Download cancel mid-transfer stops stream; download resume from offset 1 MiB
  completes the suffix (`9437184` remaining bytes, 9 chunks) with matching
  full-file SHA-256.
- Configurable chunk size: 128 KiB setting produced 80 chunks for 10 MiB; 2 MiB
  default used elsewhere.
- Large-file runs (upload + stat + download + cleanup all PASS, SHA-256 match):

| Size | Upload | Download | Chunks (2 MiB) | SHA match |
| --- | --- | --- | --- | --- |
| 100 MB (104,857,600 B) | 8.154 s, ~12.3 MB/s | 6.661 s, ~15.0 MB/s | 50 | PASS |
| 500 MB (524,288,000 B) | 30.340 s, ~16.5 MB/s | 23.088 s, ~21.7 MB/s | 250 | PASS |
| 1 GB (1,073,741,824 B) | 66.104 s, ~15.5 MB/s | 42.976 s, ~23.8 MB/s | 512 | PASS |

- After all cleanups, no leftover `.wryx-upload-*` staging/manifest files in
  the test directory.

### 2.3 APT + WSLg GUI suite — 22 PASS

WSLg/GUI (real Ubuntu, WSLg 1.0.79):

- WSLg detection: `wslgAvailable: true`, `display: ":0"`,
  `waylandDisplay: "wayland-0"`, `gtkLaunchAvailable: true`,
  `missingDependencies: []`; 7 real desktop entries discovered.
- Parsed desktop fields e.g. Mousepad (`name: "Mousepad"`, `exec: "mousepad %U"`,
  `terminal: false`).
- Real launches via companion, stopped via companion, process gone afterwards:
  - `mousepad` (text editor): `status: "running"`, real `linuxPid: 679`,
    `/proc/<pid>/comm = mousepad`, env `WAYLAND_DISPLAY=wayland-0`,
    `XDG_RUNTIME_DIR=/run/user/1000`, `DISPLAY=:0`; stop → `exited`, exit code 15.
  - `galculator` (calculator): real `linuxPid: 731`, comm `galculator`, same
    WSLg env; stop → `exited`, exit code 15 (benign config-file warning in
    exit error text).
  - `pcmanfm` (file manager): real `linuxPid: 828`, comm `pcmanfm`, same WSLg
    env; stop → `exited`, exit code 0.
- Launch by package name resolves `org.xfce.mousepad` and starts real process.
- Temporary `.desktop` fixture with missing executable reports
  `code: missing_dependency`, `missingDependency: "wryx-e2e-missing-binary"`,
  error "… is not installed in Ubuntu"; fixture removed after test.
- Limitation: tests verified real processes, PID/comm, WSLg env and exit
  status, not a screenshot of rendered windows.

Real APT lifecycle (run at WSL root level because `sadik`'s sudo password is
unavailable; companion observed results where noted):

- `apt-get update`: exit 0.
- Companion precheck saw `hello` known, installed after mutation with version
  `2.10-5build1`, declared dependency `libc6 (>= 2.38)`; real `/usr/bin/hello`
  runs and prints `Hello, world!`; `resolve` observes installed.
- Install `hello` via APT verified with `dpkg-query` (`install ok installed |
  2.10-5build1`), upgrade `hello --only-upgrade` exit 0, remove observed by
  companion (`installed: false`, `resolve` returns not installed), restore
  installed at end.
- Nonexistent package `wryx-e2e-no-such-package`: apt exit 100,
  `E: Unable to locate package wryx-e2e-no-such-package`.
- Real dpkg lock contention: a Python process held `/var/lib/dpkg/lock-frontend`;
  APT failed exit 100 with "Could not get lock /var/lib/dpkg/lock-frontend. It
  is held by process … (python3)" and companion-level lock was released; after
  releasing the lock, install succeeded exit 0.
- Explicitly **BLOCKED** through the authenticated companion with sudo password:
  successful `install`/`remove`/`upgrade`/`update_index`/`clean_cache`, live
  cancellation of a privileged apt child, companion `lock_busy` classification,
  companion `dependency` resolution failure. Exact prerequisite: a known sudo
  password for the Ubuntu test user (or passwordless sudo configured for that
  user) plus the same E2E script driving those companion actions, including a
  held dpkg lock and a broken-dependency fixture. Companion no-password and
  wrong-password paths were verified as rejected (security suite).

### 2.4 TLS/WSS suite — 12 PASS

Generated self-signed cert/key with SAN `DNS:localhost`, `IP:127.0.0.1` via WSL
OpenSSL; second companion spawned from `companion/windows/dist/main.js` on
`127.0.0.1:9444` with `WRYXOS_COMPANION_PORT=9444` and
`WRYXOS_COMPANION_TLS_CERT/KEY`.

Verified:

- HTTPS `/health` reports `tls: true`, protocol `1.1`.
- Self-signed connection without CA is rejected (Node TLS verification on).
- WSS with pinned CA connects; unauthorized origin closes `4001` over WSS.
- Pairing, signed `validate_token`, signed `wsl_list_request` work over WSS;
  unsigned request rejected; revoke invalidates token over WSS.
- Plain `ws://` to TLS port fails; hostname mismatch rejected by certificate
  altnames validation.
- Separate fail-closed check (final build): starting companion with configured
  but missing TLS cert/key exited with code **1**, logged "TLS configuration
  failed; refusing to start without TLS" / "will not fall back to plaintext",
  and left **no listener** on the test port.

### 2.5 Auto-pair / opt-in code mode suite — 15 PASS (final build)

Against the rebuilt/installed companion on `127.0.0.1:9443` and a secondary
companion on `127.0.0.1:9446` with `WRYXOS_COMPANION_REQUIRE_PAIRING_CODE=true`:

- Default loopback `pairing_request` from allowed origin returns `success:true`,
  token, HMAC key, sessionId, expiry — no pending status and no
  `pairing-code.txt` created.
- Signed `validate_token` works; signed `session_revoke` works; token rejected
  afterwards (`error_response: Invalid or revoked pairing session`).
- A second client auto-pairs and gets a distinct session; revoke works.
- Unauthorized origin still closes `4001`.
- Secondary companions in code mode: `pairing_request` returns pending +
  `pairingId` + `requiresApproval`; code file written (6 digits);
  `pairing_confirm` creates session and removes code file; signed
  `validate_token` and revoke work.

## 3. Requirement-to-evidence map

| Requirement | Status | Evidence |
| --- | --- | --- |
| Independent Windows companion install | PASS | Installer run, files under `%APPDATA%\WryxOS\Companion`, Startup shortcut/launchers, health check |
| Pairing + device identity + sessions | PASS (default loopback auto-pair; opt-in code mode) | Auto-pair E2E 15/15; Security E2E + expiry 6/6 (code-mode build); DPAPI secure store; code prompt remains for `requirePairingCode: true` |
| Chunked resumable streaming with backpressure/cancel/cleanup/SHA-256 | PASS | Streaming 42/42 incl. empty/binary/interrupted/no-overwrite/space/size tests |
| 100 MB / 500 MB / 1 GB transfers | PASS | Streaming table above with SHA match and cleanup |
| Real `.desktop` discovery, WSLg detection, launch/exit status, missing dependencies | PASS (process-level) | APT/GUI 22/22; visual window rendering not screenshot-asserted |
| Full APT lifecycle incl. auth/lock/dependency/cancel | PARTIAL — BLOCKED privileged companion part | Root-level real APT lifecycle 22/22; companion unprivileged/auth-rejection PASS; companion privileged+cancel+lock_busy+dependency BLOCKED (prerequisite below) |
| Automated security tests (unauthorized, invalid tokens, expiry, replay, traversal, privilege escalation) | PASS | In-repo unit tests + security E2E + expiry E2E; privilege escalation rejected |
| All Linux surfaces use companion + shared Ubuntu identity; no stale data after disconnect | PASS (code/integration), UI disconnect E2E not automated | Shared `linuxSystem` client/cache invalidation; File Manager/System Monitor status listeners; labelled WryxFS/KERNEXT fallbacks |
| TLS/WSS encrypted communication without disabling cert validation | PASS | TLS E2E 12/12; fail-closed check |
| Typecheck/tests/build | PASS | 139/139 tests, root typecheck/build, companion tsc |

## 4. BLOCKED items and exact prerequisites

1. **Companion privileged APT E2E** (`install`, `remove`, `upgrade`,
   `update_index`, `clean_cache` with successful sudo authorization).
   Prerequisite: Ubuntu user with a known sudo password supplied to the
   one-time password field, or passwordless sudo configured for the test user.
   Current evidence is limited to root-level WSL APT execution plus companion
   no-password/bad-password rejection; keep marked BLOCKED until run.
2. **Companion live APT cancellation, `lock_busy`, `dependency` failure paths**.
   Same sudo prerequisite plus a long-running privileged APT operation to
   cancel, a held `/var/lib/dpkg/lock-frontend`, and a dependency-conflict
   package fixture.

No run test result above is inferred from a simulation. Browser-only WryxFS and
KERNEXT data were not counted as Ubuntu evidence.

## 5. Test limitations / follow-up

- Live E2E harness scripts are out-of-tree under `%TEMP%\wryx-e2e`; only unit
  tests are in `pnpm test`. Commit a portable harness/CI job for repeatable
  release evidence.
- Session expiry E2E takes ≥ 5 minutes because the minimum TTL is 5 minutes;
  it uses unsigned `ping` keepalives to prevent the 60 s inactivity timeout from
  closing the socket before expiry.
- GUI tests did not inspect rendered pixels; they verify real Linux process
  identity, WSLg environment and exit status.
- No clean-machine installation, code-signed executable or browser CA-trust
  flow was automated; a trusted certificate was tested via pinned CA in Node.
- Default loopback pairing no longer requires a 6-digit code (owner change), so
  automatic pairing is limited only by loopback binding + allowed-origin
  validation; sessions remain signed/expiring/revocable. Restore code approval
  with `requirePairingCode: true` or `WRYXOS_COMPANION_REQUIRE_PAIRING_CODE=true`.
