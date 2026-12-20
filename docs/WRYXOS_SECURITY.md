# WryxOS Companion Security Model

Date: 2026-12-19
Target: WryxBridge Windows companion (`companion/windows/`) + browser client
(`src/devzone/wryxos/system/companion.ts`, `fileTransfer.ts`).
Protocol: `1.1`.

## 1. Assets and trust boundaries

Protected assets:

- The local Windows user's Ubuntu/WSL filesystem, processes and APT state
  (install/remove/upgrade, sudo-capable operations).
- Companion-approved Windows applications (`~/.wryxos/approved-apps.json`).
- Companion device identity, session token hashes and per-session HMAC keys.
- Browser pairing material (bearer token + HMAC key).
- Audit trail and user sudo password while an APT operation is in flight.

Trust boundaries:

1. **Browser (WryxHub origin) ↔ Companion loopback WebSocket** — untrusted
   network input; must prove allowed origin, pairing approval and per-request
   possession of the session HMAC key.
2. **Companion ↔ `wsl.exe`/Ubuntu** — all user-controlled values are arguments,
   never shell source; PowerShell is used only for DPAPI with fixed scripts.
3. **Companion ↔ disk** — secrets are DPAPI-encrypted; logs redact secrets.
4. **Companion ↔ remote network** — disabled by default (loopback only). An
   HTTPS-hosted page cannot connect over plaintext `ws://` (`secure`/page
   protocol forces `wss://`); a remote bind additionally requires explicit
   `allowRemote` plus TLS, and invalid configured TLS fails closed.

## 2. Threat model and controls

| Threat | Control | Evidence |
| --- | --- | --- |
| Unauthorized origin / unpaired client | Exact origin/subdomain allowlist; unapproved origins closed with `4001`. On default loopback, allowed origins auto-pair; code approval can be re-enabled with `requirePairingCode: true` (remote binds always require code). Unauthenticated non-pairing messages require session token + HMAC signature; failures audited, closed `4003` after 8 | Auto-pair E2E 15/15; Security E2E close `4003` after 8, unauthorized origin `4001`; unsigned/tampered/bad-key rejected |
| Impersonation/phishing of pairing (code mode) | Optional two-step pairing requires the six-digit code shown in the local companion console or `~/.wryxos/pairing-code.txt`; client never receives code from browser; code expires, max 3 attempts, begin limited 6/10 min per origin. On default loopback this approval step is disabled | Code-mode E2E on secondary companion with `requirePairingCode: true`; Security E2E wrong/correct code, code file removal; unit pairing hash logic |
| Token theft/replay | 256-bit random tokens; only SHA-256 token hash stored by companion; signed envelope includes unique `requestId` + 128-bit nonce, ±2 min timestamp window, 5 min replay cache per session | Security E2E replay, stale/future timestamp, invalid token, invalid HMAC |
| Session persists too long / stolen browser | Default 24 h TTL configurable via `WRYXOS_COMPANION_SESSION_TTL_MS` (minimum 5 min); sessions origin-bound; explicit revoke deletes token/replay state; expiry removes session | Revoke E2E; live expiry E2E 6/6 (observed TTL 299056 ms, `expired` then `invalid_token`, re-pair works) |
| Brute force / flooding | In code mode: pairing code max 3 attempts, pairing begin rate-limited. WebSocket messages limited to 2400 per 10 s per remote → close `4008`; auth failures lock out at 8 → `4003`; stale connections closed `4002` after 60 s inactivity | Security E2E rate limit `4008` (~186 ms), lockout `4003`; code-mode try |
| Malicious paths / shell injection | Linux paths must be absolute, normalised, no `..`, no control chars/newlines; commands use `wsl.exe -d <validated> --exec` with argv arrays; fixed `sh -c` scripts receive positional args, file content via base64/stdin; package/query/distro/desktop IDs validated by strict regex | Security E2E traversal/read/relative/distro/package/desktop injection rejections; unit `normalizeLinuxPath`, `isSafeTransferPath`, `parseDesktopExec` |
| Malicious `.desktop`/GUI arguments | Only `[Desktop Entry]` parsed; hidden entries skipped; terminal entries rejected; `Exec` tokenizer never invokes a shell; executable/argv spawned directly via `--exec`; no shell metacharacter expansion; PID marker from stdout used to track real process | APT/GUI E2E terminal/missing-entry rejection, real launches; unit `parseDesktopExec` |
| Privilege escalation / password misuse | No password in shell args or logs; `sudo -n` first, then one-time password only to `sudo -S` stdin, cleared from UI state; password never stored/audited/returned; failures classified `auth_required`; only allowlisted APT actions/packages | Security E2E no-password and bad-password rejections, check_sudo; unit redaction |
| APT race/lock/destructive overwrite | One privileged APT change per distro (`lock_busy`); failure classification for lock/dependency/not-found/not-installed; cancellation aborts child; uploads never overwrite destination and promote atomically after SHA-256 | APT/GUI E2E lock contention/remove/restore; streaming E2E no-silent-overwrite; see BLOCKED note |
| Resource exhaustion | Bounded WS message size assumptions, 64 KiB–16 MiB chunks, default 6 concurrent transfers, 4 GiB max transfer, 8 MiB disk reserve, 1 MiB FS read/write, 600 process cap, max PTY sessions, launch cap; upload staging cleaned | Streaming E2E insufficient-space/limits; security E2E rejection |
| Local credential theft | Device identity, session token hashes and HMAC keys encrypted with Windows DPAPI `CurrentUser` under `~/.wryxos/secure/*.dpapi`; mode `0600`; atomic write/rename | Code + unit loader; live pairing/restart via DPAPI store |
| Audit log leaks secrets | `auditEvent` strips password/token/code/HMAC/signature keys and truncates base64/hex; audit file under `~/.wryxos/companion-audit.log` | Unit redaction tests |
| Network eavesdrop/MITM on HTTPS-hosted app | `wss://` uses normal certificate validation; E2E pinned CA and verified hostname mismatch rejection and self-signed rejection without disabling verification; companion refuses to start when configured TLS files fail to load | TLS E2E 12/12 |

## 3. Pairing and authenticated request protocol

1. Browser opens `ws(s)://127.0.0.1:9443` with an allowed `Origin`.
2. `pairing_request` includes `clientInfo.wryxosVersion === '1.1'`; companion
   rejects protocol mismatches.
3. **Default loopback mode** (`requirePairingCode` not `true`, host is
   `127.0.0.1`/`localhost`/`::1`): companion immediately creates and returns a
   session (`success: true`, token, HMAC key, sessionId, expiresAt). No
   pairing code or code file is generated; any stale code file is removed.
4. **Code mode** (`requirePairingCode: true` or a remote bind):
   `pairing_request` creates `pairingId` + six-digit random code
   (`crypto.randomInt`), writes the code file, prints it in the companion
   console and returns `{ pending: true, pairingId, requiresApproval: true,
   expiresAt }`. The user reads the code from the console/
   `~/.wryxos/pairing-code.txt` and enters it in Settings → System Integration;
   the browser sends `pairing_confirm` with `pairingId` + code (same origin).
   The code file is removed on success/failure/expiry.
5. On success companion creates a session: 256-bit token (returned once;
   stored as SHA-256 hash), 256-bit HMAC key (returned once; DPAPI-encrypted
   on companion), origin, device identity, created/expiry timestamps.
6. Every later request adds:
   - `token` (bearer session token)
   - `requestId` (unique, max 128 chars)
   - `timestamp` (ms, within ±120 s)
   - `nonce` (8–128 chars `[A-Za-z0-9._~-]`)
   - `signature` = hex HMAC-SHA256 over
     `type\nrequestId\ntimestamp\nnonce\nsha256(stableStringify(message without signature))`
   `stableStringify` sorts object keys recursively. Comparison is
   timing-safe. Replay cache keys on `nonce:requestId` per session for 5 min.
7. `session_revoke` (itself signed) marks the session revoked, deletes it and
   clears replay state; generated tokens fail with `invalid_token`.
8. `validate_token` is signed with the same envelope and used on reconnect to
   restore a saved session; invalid/expired/revoked returns failure and the
   client clears storage.

Only `pairing_request`, `pairing_confirm` and `ping` are accepted without a
signed session envelope. All `ft_*`, `wsl_*`, `pty_*`, `linux_pkg_*`,
`launch_*`, `list_apps_request`, `status_request`, `terminate_request`,
`session_revoke`, `validate_token` and `wsl_gui_request` go through
`authenticate()` (or `verifySignedRequest` for validate).

### Close codes and limits

| Code | Meaning |
| --- | --- |
| `4001` | Unauthorized origin |
| `4002` | Inactivity/stale connection (no client messages for >60 s) |
| `4003` | Too many authentication failures (8 in a connection) |
| `4008` | Rate limit exceeded (2400 messages / 10 s per remote address) |

Code-mode limits: pairing begin 6 per origin per 10 min, code expiry 5 min
(configurable `pairingTokenExpiryMs`, minimum 30 s), 3 confirm attempts max.
These limits apply only when code mode is active; default loopback auto-pair
does not generate a code. Session TTL: default 24 h;
`WRYXOS_COMPANION_SESSION_TTL_MS` accepted ≥ 60 s at config parse but effective
TTL is clamped to a 5-minute minimum.

## 4. Filesystem, process and GUI controls

- `normalizeLinuxPath`: must start with `/`, no NUL/control/newline, no `..`
  segment, collapses `//`/`./`; validated on both request and destination.
- `wsl_fs_request` scripts use fixed `sh -c` with positional arguments; reads
  use `base64` and bounded size; writes pass base64 content on stdin; errors
  are mapped to `permission_denied`, `not_found`, `is_directory`, etc.
- `wsl_system_request` parses `/proc/stat`, `/proc/meminfo`, `df`, `ps`; only
  `SIGTERM` for a validated numeric PID; commands run in the selected
  validated distro.
- `wsl_gui_request` only lists parsed visible `.desktop` entries; `launch`
  resolves by desktop id or exact package name, rejects ids not in discovered
  entries and rejects `Terminal=true` with `terminal_required`; missing binary
  returns `missing_dependency` (`WslGuiResponse.missingDependency` propagated
  to the client); a local launch record stays `launching` until the wrapper
  prints `WRYX_GUI_PID=` for the real process and later reports its exit code.

## 5. APT controls

- Actions are allowlisted; distro must match distribution-name rules; package
  names match Debian package syntax; search queries are bounded and passed as
  an argument (`apt-cache search -- <query>` semantics / `apt-cache` argv), not
  shell-expanded.
- Privileged actions first run `sudo -n`; `authRequired` is returned when
  passwordless sudo is unavailable. When the user supplies a one-time password
  it is validated for format, passed via stdin to `sudo -S -p ''`, and cleared
  from React state. Responses never echo the password; logs redact it.
- Install/remove/upgrade results are checked with `dpkg-query` before
  reporting success; failure text is mapped to `lock_busy`, `dependency`,
  `not_found`, `not_installed`, `auth_required` or `cancelled`.
- Active privileged operations are tracked by request id with `AbortController`
  + `AsyncLocalStorage`; `linux_pkg_cancel` aborts and kills the `wsl.exe` child.
  Only one privileged change per distro is allowed at a time.

## 6. Transport and local binding

- Default config: `host: 127.0.0.1`, `port: 9443`, `allowRemote: false`.
- `config.ts` forces loopback for any non-loopback host unless
  `allowRemote === true` **and** both `tlsCertPath`/`tlsKeyPath` are set.
- `server.ts` loads `tlsCertPath`/`tlsKeyPath`; if configured files cannot be
  read or parsed it refuses to start (fails closed) — no plaintext fallback.
  `https`/`wss` is used when TLS is configured; `/health` reports `tls` and
  `protocolVersion`.
- Browser `buildCompanionSocketUrl` uses `wss:` when page is HTTPS or config
  `secure` is true; `connect()` rejects an HTTPS page with non-secure companion
  config before opening a socket. Certificate validation is left to the
  browser; no code path sets `rejectUnauthorized: false` for the production
  client.
- Environment overrides: `WRYXOS_COMPANION_HOST`, `WRYXOS_COMPANION_PORT`,
  `WRYXOS_COMPANION_ALLOW_REMOTE`, `WRYXOS_COMPANION_TLS_CERT`,
  `WRYXOS_COMPANION_TLS_KEY`, `WRYXOS_COMPANION_SESSION_TTL_MS`,
  `WRYXOS_COMPANION_CHUNK_BYTES`, `WRYXOS_COMPANION_MAX_TRANSFERS`,
  `WRYXOS_COMPANION_MAX_PTY`, `WRYXOS_COMPANION_WSL`,
  `WRYXOS_COMPANION_LOG_LEVEL`, `WRYXOS_COMPANION_REQUIRE_PAIRING_CODE`.

TLS E2E (`e2e-tls.mjs`, 12/12 PASS) verified: HTTPS health reports `tls:true`,
self-signed cert rejected without CA, WSS with pinned CA connects and pairs,
signed/unsigned/revoke behavior over WSS, plain `ws://` fails on TLS port, and
hostname mismatch is rejected by certificate validation.

## 7. Security assumptions and limitations

- Loopback is trusted only as a transport boundary: loopback does not protect
  against a compromised local user session. **Default auto-pair tradeoff:**
  because loopback pairings are auto-approved, any page or local process on
  this Windows machine that can present an allowed `Origin` can obtain a
  session without a code. The origin allowlist (default localhost dev ports
  and `*.wryxhub.dev`) is therefore the primary gate in that mode. Set
  `requirePairingCode: true` (or `WRYXOS_COMPANION_REQUIRE_PAIRING_CODE=true`)
  to restore explicit 6-digit approval; remote binds always require the code.
  After pairing, requests still need the session's HMAC key and signed
  envelope.
- DPAPI `CurrentUser` protects secrets from other Windows users and offline
  disk reads, not from malware running as the same logged-in user.
- Browser pairing material lives in origin-scoped IndexedDB (not OS hardware
  storage). Anyone with access to the browser profile for the WryxHub origin
  may restore the session until it expires or is revoked.
- WSLg applications run as the normal Ubuntu user and are visible on the
  Windows desktop; the companion can stop processes it launched and can send
  `SIGTERM` to validated Ubuntu PIDs when requested by a paired user.
- Privilege boundary is Ubuntu sudo: a paired client cannot bypass sudo. If
  the distribution allows passwordless sudo for the user, APT operations work
  without a password prompt; otherwise a one-time password is required.
- In code mode, pairing code transmission relies on the local console/file
  (`~/.wryxos/pairing-code.txt`) being visible only to the interactive user.
  File permissions follow the user profile; there is no out-of-band QR/device
  attestation.
- **BLOCKED evidence gap:** successful companion privileged APT operations
  with a real sudo password and companion-driven cancel/lock/dependency cases
  were not run because `sadik`'s Ubuntu password is unavailable. Exact
  prerequisite: run the E2E as a user with a known sudo password or configure
  passwordless sudo for that test user. The negative auth paths and root-level
  real APT lifecycle/contention were verified (see `WRYXOS_TEST_RESULTS.md`).
