# WryxOS Linux Integration Audit

Date: 2026-12-19
Scope: WryxSH (Wryxterm / LinuxTerminalApp), WryxOpen (FileManagerApp),
WryxPKG (WryxPkgApp / packages), System Monitor (SystemMonitorApp), launcher
and the WryxOS `system/` services.

Goal: every Linux-facing surface must talk to the real Ubuntu environment
installed on Windows via WSL, through the local WryxBridge Windows companion.
Simulated data must be removed or explicitly labelled as browser-only fallback,
and no operation may report success unless it actually happened on the real
system.

## Environment probe (before changes)

Measured through `wsl.exe` on the development machine:

- Default distribution: `Ubuntu` (state: Stopped when idle)
- Kernel: `Linux 6.18.40.1-microsoft-standard-WSL2`
- Shell: `/bin/bash`
- Real user home: `$HOME=/home/sadik` (user `sadik`)

Hardcoded `/home/wryx` paths do not exist on this machine.

## Current state per subsystem

### WryxBridge companion (`companion/windows/src/`)

Already real:

- `wsl.ts` — `wsl.exe` invocation with argument arrays (no shell
  interpolation), strict distro-name validation, allowlisted shells, UTF-16LE
  output decoding, timeout and output-size caps. `probeWslDistro` reports real
  kernel/home/shell. `createPtySession` uses real `node-pty` (ConPTY) when
  installed, otherwise falls back to stdio pipes and reports `pty: false`.
- `wsl_list_request` / `wsl_probe_request` / `pty_*` — real WSL discovery and
  interactive shell sessions.
- `linux_pkg_request` (`linuxPackages.ts`) — real APT/dpkg operations in the
  selected distro; privileged operations use `sudo -n` and report
  `authRequired` rather than faking success; installs/removals are verified
  with `dpkg-query`; passwords go to sudo stdin only.

Missing:

- No companion endpoint for real filesystem operations in the WSL distribution.
- No companion endpoint for real process list / CPU / memory / disk / uptime.
- Protocol version is `1.1` and must stay in sync between companion
  `types.ts` and `src/devzone/wryxos/system/companion.ts`.

### WryxSH / terminal (`components/apps/LinuxTerminalApp.tsx`)

Already real:

- Linux tabs open a genuine shell inside WSL via companion `pty_open_request`.
- Input is forwarded verbatim to the session; `pty` vs pipe mode is reported
  in the tab output.
- The in-app JS shell (KERNEXT) is a separate offline fallback; `systemctl`
  and `uptime` already say they are not a Linux host.

Still simulated / wrong:

- Default `cwd` values hardcode `/home/wryx` and
  `/home/wryx/projects/wryxhub/terminal` (lines ~78–113, ~229).
- `~` expansion in KERNEXT fallback uses hardcoded `/home/wryx`.
- Linux tabs render output as line chunks, but Ctrl+C is not forwarded to the
  real PTY; the user cannot interrupt a running command.
- KERNEXT tabs are named like a normal shell tab and their default prompt is
  not explicitly marked as browser/offline in the tab header.

### File Manager / WryxOpen (`components/apps/FileManagerApp.tsx`)

Simulated:

- Uses the browser-only WryxFS (`system/fs.ts` → KERNEXT WASM KernelFs) for
  everything. This is a virtual in-browser filesystem, not Ubuntu's filesystem.
- No connection to the real WSL distribution; no way to view or edit real
  Ubuntu files.
- `fs.ts` caches `cwdCache = '/home/wryx/projects/wryxhub'` (hardcoded).
- `mounts.ts` reports `/mnt/wsl` as "unavailable — browsers cannot mount WSL
  filesystems", which was true before the bridge, but now the bridge can
  provide real WSL file access; the mount table must reflect the companion
  connection state honestly.

### System Monitor (`components/apps/SystemMonitorApp.tsx`)

Simulated / browser-only:

- CPU card hardcodes `N/A` and `0%`; RAM and storage come from the browser's
  WASM memory/storage managers, not the Ubuntu host.
- Process table lists `processManager` (in-browser virtual processes with
  synthetic PIDs and `user: 'wryx'`), not real Linux processes.
- "End" buttons terminate virtual processes only.
- No real host uptime, load average, disk usage, or network counters.

### WryxPKG / packages (`components/apps/WryxPkgApp.tsx`, `system/linuxPackages.ts`)

Already real when companion + WSL are available:

- `system_info`, search, info, list installed, updates, install/remove,
  storage, sources, resolve, launch via `linux_pkg_request`.
- Falls back to a browser package catalog with clear demo labels when the
  companion is unavailable (verify labels remain honest).

### Launcher (`OsDock`, `OsMenuBar`, applications)

- Opens WryxOS apps locally (correct, these are browser apps).
- Linux GUI apps installed through WryxPKG can be launched via the companion
  `launch_gui` action (already wired in packages). Verify launcher entries
  launch real Linux binaries through the bridge and never claim success
  without a real process.

### Other system services

- `process.ts`, `monitor.ts`, `memory.ts` — virtual/browser runtime telemetry
  for WryxOS itself. These remain valid for WryxOS apps but must be labelled
  as WryxOS runtime, separate from the Ubuntu host.
- `initialFs.ts` — simulated `/home/wryx/projects/...` tree used to seed the
  WryxFS demo workspace. Must be clearly browser-only and not presented as
  Ubuntu content.
- `offline.ts`, `network.ts` — offline/browser networking helpers, not Linux
  host networking.

## Plan

1. Add companion endpoints:
   - `wsl_fs_request`: allowlisted filesystem operations inside the selected
     distro (`list`, `stat`, `read`, `write`, `mkdir`, `rename`, `copy`,
     `delete`, `exists`) with path validation, bounded output, timeouts, and
     no shell-string interpolation of user paths.
   - `wsl_system_request`: real host info (`system_info`, `processes`) parsed
     from `/proc`, `ps`, and `df` inside the distro.
2. Add browser client service `system/linuxSystem.ts` using those endpoints
   plus environment discovery/caching (distro, home, kernel, user) shared by
   all WryxOS apps.
3. Replace hardcoded `/home/wryx` defaults with real discovered home.
4. File Manager: add a real "Ubuntu (WSL)" mode backed by `linuxSystem`, with
   explicit connected/disconnected/reconnecting/permission-denied/failed
   status and real create/read/rename/delete operations.
5. System Monitor: show real Ubuntu host CPU/memory/disk/processes when the
   companion is connected; label WryxOS browser runtime separately.
6. Terminal: forward Ctrl+C to the real PTY, use real home, and label KERNEXT
   tabs as browser/offline clearly.
7. Update mounts to reflect real WSL availability through the companion.
8. Verify against the real Ubuntu WSL installation: discover user/home,
   create/read/rename/delete a real file, run real Bash, install/detect a real
   APT package, launch a real Linux process, and read real resource info.
9. Run `pnpm typecheck`, `pnpm test`, `pnpm build`.
