//! WryxBridge WSL filesystem & system-info integration
//!
//! Real filesystem and host telemetry operations executed inside a WSL
//! distribution. User-supplied paths are never interpolated into shell
//! commands: every operation runs a fixed POSIX `sh -c` script through
//! `wsl.exe --exec`, with the operation name and paths passed as positional
//! arguments (`$1`, `$2`). File contents travel over stdin/stdout (base64 for
//! reads) so no shell quoting is involved.

import { isValidDistroName, runWslCommand } from './wsl';

export type WslFsAction =
  | 'list'
  | 'stat'
  | 'read'
  | 'write'
  | 'mkdir'
  | 'delete'
  | 'rename'
  | 'copy'
  | 'exists';

export type WslSystemAction = 'system_info' | 'processes' | 'kill';

export type WslFsErrorCode =
  | 'invalid'
  | 'not_found'
  | 'permission_denied'
  | 'exists'
  | 'too_large'
  | 'not_directory'
  | 'is_directory'
  | 'failed';

export interface WslFsEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory' | 'symlink' | 'other';
  size: number;
  mtime: number;
}

export interface WslFsStat extends WslFsEntry {
  mode?: string;
  owner?: string;
  group?: string;
}

export interface WslFsRequestPayload {
  distro: string;
  action: WslFsAction;
  path: string;
  destination?: string;
  content?: string;
}

export interface WslFsResponse {
  ok: boolean;
  action: WslFsAction;
  distro: string;
  error?: string;
  code?: WslFsErrorCode;
  entries?: WslFsEntry[];
  stat?: WslFsStat;
  content?: string;
  exists?: boolean;
}

export interface WslSystemInfo {
  distro: string;
  osName: string;
  kernel: string;
  arch: string;
  hostname: string;
  user: string;
  home: string;
  cpuCount: number;
  uptimeSeconds: number;
  loadAverage: [number, number, number];
  /** Cumulative CPU jiffies: user, nice, system, idle, iowait, irq, softirq, steal. */
  cpuTimes: [number, number, number, number, number, number, number, number];
  memoryTotalBytes: number;
  memoryAvailableBytes: number;
  memoryFreeBytes: number;
  swapTotalBytes: number;
  swapFreeBytes: number;
  diskTotalBytes: number;
  diskUsedBytes: number;
  diskAvailableBytes: number;
  diskMountPoint: string;
}

export interface WslProcessInfo {
  pid: number;
  ppid: number;
  user: string;
  state: string;
  cpuPercent: number;
  memoryPercent: number;
  rssBytes: number;
  elapsedSeconds: number;
  name: string;
  command: string;
}

export interface WslSystemResponse {
  ok: boolean;
  action: WslSystemAction;
  distro: string;
  error?: string;
  code?: WslFsErrorCode | 'not_connected';
  system?: WslSystemInfo;
  processes?: WslProcessInfo[];
  killedPid?: number;
}

export const WSL_FS_ACTIONS: WslFsAction[] = [
  'list',
  'stat',
  'read',
  'write',
  'mkdir',
  'delete',
  'rename',
  'copy',
  'exists',
];

export const WSL_SYSTEM_ACTIONS: WslSystemAction[] = ['system_info', 'processes', 'kill'];

const FS_QUERY_TIMEOUT_MS = 20000;
const FS_WRITE_TIMEOUT_MS = 25000;
const SYSTEM_TIMEOUT_MS = 25000;
const MAX_OUTPUT_BYTES = 1024 * 1024;
const MAX_READ_BYTES = 1024 * 1024;
const MAX_WRITE_CHARS = 1024 * 1024;
const MAX_PROCESSES = 600;

export function normalizeLinuxPath(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  if (input.length === 0 || input.length > 4096) return null;
  if (!input.startsWith('/')) return null;
  if (/[\0\r\n]/.test(input)) return null;
  if (/[\x00-\x1f\x7f]/.test(input)) return null;
  const rawSegments = input.split('/');
  // Reject traversal segments explicitly instead of silently resolving them.
  if (rawSegments.some((segment) => segment === '..')) return null;
  const segments = rawSegments.filter((segment) => segment !== '' && segment !== '.');
  const normalized = `/${segments.join('/')}`;
  if (normalized.length > 4096) return null;
  return normalized;
}

function baseArgs(distro: string): string[] {
  return ['-d', distro, '--exec', 'env', 'LC_ALL=C', 'LANG=C'];
}

async function runScript(
  distro: string,
  script: string,
  args: string[],
  options: { timeoutMs?: number; input?: string; maxOutputBytes?: number } = {},
): Promise<{ ok: boolean; stdout: string; stderr: string; exitCode: number | null; error?: string }> {
  if (!isValidDistroName(distro)) {
    return { ok: false, stdout: '', stderr: '', exitCode: null, error: 'Invalid distribution name' };
  }
  const result = await runWslCommand(
    [...baseArgs(distro), 'sh', '-c', script, 'wryxfs', ...args],
    {
      timeoutMs: options.timeoutMs ?? FS_QUERY_TIMEOUT_MS,
      maxOutputBytes: options.maxOutputBytes ?? MAX_OUTPUT_BYTES,
      input: options.input,
    },
  );
  return {
    ok: result.ok,
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
    error: result.error,
  };
}

function classifyFsError(
  result: { stderr: string; error?: string; exitCode: number | null },
): { code: WslFsErrorCode; error: string } {
  const text = `${result.stderr}\n${result.error ?? ''}`.trim();
  if (/\bENOENT\b|No such file or directory/i.test(text)) {
    return { code: 'not_found', error: 'No such file or directory' };
  }
  if (/\bENOTDIR\b|Not a directory/i.test(text)) {
    return { code: 'not_directory', error: 'Not a directory' };
  }
  if (/\bEISDIR\b|Is a directory/i.test(text)) {
    return { code: 'is_directory', error: 'Is a directory' };
  }
  if (/\bEEXIST\b|File exists/i.test(text)) {
    return { code: 'exists', error: 'File exists' };
  }
  if (/\bETERM\b|ETOOLARGE/i.test(text)) {
    return { code: 'too_large', error: 'File is too large to open in the editor (limit 1 MB)' };
  }
  if (/permission denied|operation not permitted|read-only file system/i.test(text)) {
    return {
      code: 'permission_denied',
      error: text.slice(0, 500) || 'Permission denied',
    };
  }
  return { code: 'failed', error: text.slice(0, 800) || 'Operation failed' };
}

function looksLikeMissingTool(text: string): boolean {
  return /not found|no such file or directory/i.test(text) && /find|stat|base64|ps|df/i.test(text);
}

const LIST_SCRIPT = [
  'p="$1"',
  'if [ ! -e "$p" ]; then printf "ENOENT" >&2; exit 2; fi',
  'if [ ! -d "$p" ]; then printf "ENOTDIR" >&2; exit 2; fi',
  'find "$p" -mindepth 1 -maxdepth 1 -printf "%y\\t%s\\t%T@\\t%l\\t%f\\0"',
].join('\n');

const STAT_SCRIPT = [
  'p="$1"',
  'if [ ! -e "$p" ] && [ ! -L "$p" ]; then printf "ENOENT" >&2; exit 2; fi',
  "stat -c '%F|%s|%Y|%a|%U|%G' -- \"$p\"",
].join('\n');

const READ_SCRIPT = [
  'p="$1"',
  'if [ ! -e "$p" ]; then printf "ENOENT" >&2; exit 2; fi',
  'if [ ! -f "$p" ]; then printf "EISDIR" >&2; exit 2; fi',
  'sz=$(stat -c %s -- "$p")',
  `if [ "$sz" -gt ${MAX_READ_BYTES} ]; then printf "ETOOLARGE %s" "$sz" >&2; exit 3; fi`,
  'base64 -- "$p"',
].join('\n');

const WRITE_SCRIPT = [
  'p="$1"',
  'if [ -d "$p" ]; then printf "EISDIR" >&2; exit 2; fi',
  'd=$(dirname -- "$p")',
  'if [ ! -d "$d" ]; then printf "ENOENT" >&2; exit 2; fi',
  'cat > "$p"',
].join('\n');

const MKDIR_SCRIPT = [
  'p="$1"',
  'if [ -e "$p" ]; then printf "EEXIST" >&2; exit 2; fi',
  'mkdir -p -- "$p"',
].join('\n');

const DELETE_SCRIPT = [
  'p="$1"',
  'if [ "$p" = "/" ]; then printf "Operation not permitted: refusing to delete /" >&2; exit 2; fi',
  'if [ ! -e "$p" ] && [ ! -L "$p" ]; then printf "ENOENT" >&2; exit 2; fi',
  'rm -rf -- "$p"',
].join('\n');

const RENAME_SCRIPT = [
  'src="$1"; dst="$2"',
  'if [ ! -e "$src" ] && [ ! -L "$src" ]; then printf "ENOENT" >&2; exit 2; fi',
  'mv -- "$src" "$dst"',
].join('\n');

const COPY_SCRIPT = [
  'src="$1"; dst="$2"',
  'if [ ! -e "$src" ] && [ ! -L "$src" ]; then printf "ENOENT" >&2; exit 2; fi',
  'cp -a -- "$src" "$dst"',
].join('\n');

const EXISTS_SCRIPT = [
  'if [ -e "$1" ] || [ -L "$1" ]; then exit 0; else exit 1; fi',
].join('\n');

function kindFromFindSymbol(symbol: string): WslFsEntry['kind'] {
  if (symbol === 'd') return 'directory';
  if (symbol === 'f') return 'file';
  if (symbol === 'l') return 'symlink';
  return 'other';
}

function kindFromStatType(type: string): WslFsEntry['kind'] {
  const lower = type.toLowerCase();
  if (lower.includes('directory')) return 'directory';
  if (lower.includes('regular')) return 'file';
  if (lower.includes('symbolic')) return 'symlink';
  return 'other';
}

export async function handleWslFsRequest(payload: WslFsRequestPayload): Promise<WslFsResponse> {
  const base = { action: payload.action, distro: payload.distro };
  if (!isValidDistroName(payload.distro)) {
    return { ...base, ok: false, code: 'invalid', error: 'Invalid distribution name' };
  }
  if (!WSL_FS_ACTIONS.includes(payload.action)) {
    return { ...base, ok: false, code: 'invalid', error: 'Unsupported filesystem action' };
  }

  const target = normalizeLinuxPath(payload.path);
  if (!target) {
    return { ...base, ok: false, code: 'invalid', error: 'Path must be an absolute Linux path without control characters' };
  }

  const destination =
    payload.action === 'rename' || payload.action === 'copy'
      ? normalizeLinuxPath(payload.destination)
      : undefined;
  if ((payload.action === 'rename' || payload.action === 'copy') && !destination) {
    return { ...base, ok: false, code: 'invalid', error: 'Destination must be an absolute Linux path' };
  }

  switch (payload.action) {
    case 'list': {
      const result = await runScript(payload.distro, LIST_SCRIPT, [target], {
        timeoutMs: FS_QUERY_TIMEOUT_MS,
        maxOutputBytes: 2 * MAX_OUTPUT_BYTES,
      });
      if (!result.ok) {
        if (looksLikeMissingTool(result.stderr)) {
          return { ...base, ok: false, code: 'failed', error: 'GNU findutils is required for listing directories in this distribution' };
        }
        const mapped = classifyFsError(result);
        return { ...base, ok: false, ...mapped };
      }
      const entries: WslFsEntry[] = [];
      for (const record of result.stdout.split('\0')) {
        if (!record) continue;
        const parts = record.split('\t');
        if (parts.length < 5) continue;
        const [symbol, sizeText, mtimeText, _linkTarget, ...nameParts] = parts;
        const name = nameParts.join('\t');
        if (!name) continue;
        const fullPath = target === '/' ? `/${name}` : `${target}/${name}`;
        entries.push({
          name,
          path: fullPath,
          kind: kindFromFindSymbol(symbol),
          size: Number(sizeText) || 0,
          mtime: Math.round((Number(mtimeText) || 0) * 1000),
        });
      }
      entries.sort((a, b) => {
        if (a.kind === b.kind) return a.name.localeCompare(b.name);
        if (a.kind === 'directory') return -1;
        if (b.kind === 'directory') return 1;
        return a.name.localeCompare(b.name);
      });
      return { ...base, ok: true, entries };
    }

    case 'stat': {
      const result = await runScript(payload.distro, STAT_SCRIPT, [target]);
      if (!result.ok) {
        const mapped = classifyFsError(result);
        return { ...base, ok: false, ...mapped };
      }
      const line = result.stdout.trim().split('\n')[0] ?? '';
      const [type, sizeText, mtimeText, mode, owner, group] = line.split('|');
      const name = target === '/' ? '/' : target.slice(target.lastIndexOf('/') + 1);
      const kind = kindFromStatType(type ?? '');
      const stat: WslFsStat = {
        name,
        path: target,
        kind,
        size: Number(sizeText) || 0,
        mtime: Math.round((Number(mtimeText) || 0) * 1000),
        mode,
        owner,
        group,
      };
      return { ...base, ok: true, stat };
    }

    case 'read': {
      const result = await runScript(payload.distro, READ_SCRIPT, [target], {
        maxOutputBytes: 2 * MAX_OUTPUT_BYTES,
      });
      if (!result.ok) {
        const mapped = classifyFsError(result);
        return { ...base, ok: false, ...mapped };
      }
      const content = Buffer.from(result.stdout.replace(/\s+/g, ''), 'base64').toString('utf8');
      if (content.includes('\0')) {
        return { ...base, ok: false, code: 'too_large', error: 'Binary files cannot be opened in the text editor' };
      }
      return { ...base, ok: true, content };
    }

    case 'write': {
      if (typeof payload.content !== 'string') {
        return { ...base, ok: false, code: 'invalid', error: 'File content is required' };
      }
      if (payload.content.length > MAX_WRITE_CHARS) {
        return { ...base, ok: false, code: 'too_large', error: 'File content exceeds the 1 MB editor limit' };
      }
      const result = await runScript(payload.distro, WRITE_SCRIPT, [target], {
        timeoutMs: FS_WRITE_TIMEOUT_MS,
        input: payload.content,
      });
      if (!result.ok) {
        const mapped = classifyFsError(result);
        return { ...base, ok: false, ...mapped };
      }
      return { ...base, ok: true };
    }

    case 'mkdir': {
      const result = await runScript(payload.distro, MKDIR_SCRIPT, [target]);
      if (!result.ok) {
        const mapped = classifyFsError(result);
        return { ...base, ok: false, ...mapped };
      }
      return { ...base, ok: true };
    }

    case 'delete': {
      const result = await runScript(payload.distro, DELETE_SCRIPT, [target]);
      if (!result.ok) {
        const mapped = classifyFsError(result);
        if (mapped.code === 'failed' && /refusing to delete/i.test(result.stderr)) {
          return { ...base, ok: false, code: 'permission_denied', error: result.stderr.trim() };
        }
        return { ...base, ok: false, ...mapped };
      }
      return { ...base, ok: true };
    }

    case 'rename': {
      const result = await runScript(payload.distro, RENAME_SCRIPT, [target, destination!]);
      if (!result.ok) {
        const mapped = classifyFsError(result);
        return { ...base, ok: false, ...mapped };
      }
      return { ...base, ok: true };
    }

    case 'copy': {
      const result = await runScript(payload.distro, COPY_SCRIPT, [target, destination!]);
      if (!result.ok) {
        const mapped = classifyFsError(result);
        return { ...base, ok: false, ...mapped };
      }
      return { ...base, ok: true };
    }

    case 'exists': {
      const result = await runScript(payload.distro, EXISTS_SCRIPT, [target]);
      if (result.ok) return { ...base, ok: true, exists: true };
      // The script exits 1 silently when the path is absent. Any other failure
      // (missing distro, timeout, shell error) is reported as an error.
      if (result.exitCode === 1 && result.error === 'wsl.exe exited with code 1') {
        return { ...base, ok: true, exists: false };
      }
      const mapped = classifyFsError(result);
      return { ...base, ok: false, ...mapped };
    }

    default:
      return { ...base, ok: false, code: 'invalid', error: 'Unsupported filesystem action' };
  }
}

const SYSTEM_INFO_SCRIPT = [
  '. /etc/os-release 2>/dev/null || true',
  'printf "WRYX_OS=%s\\n" "${PRETTY_NAME:-unknown}"',
  'printf "WRYX_KERNEL=%s\\n" "$(uname -r 2>/dev/null || echo unknown)"',
  'printf "WRYX_ARCH=%s\\n" "$(uname -m 2>/dev/null || echo unknown)"',
  'printf "WRYX_HOSTNAME=%s\\n" "$(hostname 2>/dev/null || cat /proc/sys/kernel/hostname 2>/dev/null || echo unknown)"',
  'printf "WRYX_USER=%s\\n" "${USER:-$(id -un 2>/dev/null || echo unknown)}"',
  'printf "WRYX_HOME=%s\\n" "$HOME"',
  'printf "WRYX_CPUS=%s\\n" "$(nproc 2>/dev/null || grep -c ^processor /proc/cpuinfo 2>/dev/null || echo 0)"',
  'printf "WRYX_UPTIME=%s\\n" "$(awk \'{print $1}\' /proc/uptime 2>/dev/null || echo 0)"',
  'printf "WRYX_LOAD=%s\\n" "$(awk \'{print $1" "$2" "$3}\' /proc/loadavg 2>/dev/null || echo 0 0 0)"',
  'awk \'/^cpu / {print "WRYX_CPUTIMES=" $2" "$3" "$4" "$5" "$6" "$7" "$8" "$9; exit}\' /proc/stat 2>/dev/null',
  'awk \'/^MemTotal:/ {print "WRYX_MEM_TOTAL=" $2}\' /proc/meminfo 2>/dev/null',
  'awk \'/^MemAvailable:/ {print "WRYX_MEM_AVAIL=" $2}\' /proc/meminfo 2>/dev/null',
  'awk \'/^MemFree:/ {print "WRYX_MEM_FREE=" $2}\' /proc/meminfo 2>/dev/null',
  'awk \'/^SwapTotal:/ {print "WRYX_SWAP_TOTAL=" $2}\' /proc/meminfo 2>/dev/null',
  'awk \'/^SwapFree:/ {print "WRYX_SWAP_FREE=" $2}\' /proc/meminfo 2>/dev/null',
  'df -P -B1 / 2>/dev/null | awk \'NR==2 {print "WRYX_DISK_TOTAL=" $2; print "WRYX_DISK_USED=" $3; print "WRYX_DISK_AVAIL=" $4; print "WRYX_DISK_MOUNT=" $6}\'',
].join('\n');

const PROCESS_SCRIPT = `ps -ww -eo pid=,ppid=,user=,stat=,pcpu=,pmem=,rss=,etimes=,comm=,args= 2>/dev/null | head -n ${MAX_PROCESSES}`;

const KILL_SCRIPT = [
  'pid="$1"',
  'if [ "$pid" = "1" ]; then printf "Operation not permitted: refusing to signal PID 1" >&2; exit 2; fi',
  'kill -TERM "$pid"',
].join('\n');

function readSystemField(stdout: string, key: string): string {
  const line = stdout.split('\n').find((entry) => entry.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1).trim() : '';
}

function parseProcesses(stdout: string): WslProcessInfo[] {
  const processes: WslProcessInfo[] = [];
  for (const rawLine of stdout.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(
      /^(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+([\d.]+)\s+([\d.]+)\s+(\d+)\s+(\d+)\s+(\S+)(?:\s+(.*))?$/,
    );
    if (!match) continue;
    const [, pid, ppid, user, state, cpu, mem, rss, etimes, name, args] = match;
    processes.push({
      pid: Number(pid),
      ppid: Number(ppid),
      user,
      state,
      cpuPercent: Number(cpu) || 0,
      memoryPercent: Number(mem) || 0,
      rssBytes: (Number(rss) || 0) * 1024,
      elapsedSeconds: Number(etimes) || 0,
      name,
      command: args?.trim() || name,
    });
    if (processes.length >= MAX_PROCESSES) break;
  }
  return processes;
}

export async function handleWslSystemRequest(payload: {
  distro: string;
  action: WslSystemAction;
  pid?: number;
}): Promise<WslSystemResponse> {
  const base = { action: payload.action, distro: payload.distro };
  if (!isValidDistroName(payload.distro)) {
    return { ...base, ok: false, code: 'invalid', error: 'Invalid distribution name' };
  }
  if (!WSL_SYSTEM_ACTIONS.includes(payload.action)) {
    return { ...base, ok: false, code: 'invalid', error: 'Unsupported system action' };
  }

  if (payload.action === 'system_info') {
    const result = await runScript(payload.distro, SYSTEM_INFO_SCRIPT, []);
    if (!result.ok) {
      const mapped = classifyFsError(result);
      return { ...base, ok: false, ...mapped };
    }
    const out = result.stdout;
    const numbers = (value: string): number[] =>
      value
        .split(/\s+/)
        .map((part) => Number(part))
        .filter((part) => Number.isFinite(part));
    const load = numbers(readSystemField(out, 'WRYX_LOAD'));
    const cpuTimes = numbers(readSystemField(out, 'WRYX_CPUTIMES'));
    const cpuTuple: WslSystemInfo['cpuTimes'] = [
      cpuTimes[0] ?? 0,
      cpuTimes[1] ?? 0,
      cpuTimes[2] ?? 0,
      cpuTimes[3] ?? 0,
      cpuTimes[4] ?? 0,
      cpuTimes[5] ?? 0,
      cpuTimes[6] ?? 0,
      cpuTimes[7] ?? 0,
    ];
    const system: WslSystemInfo = {
      distro: payload.distro,
      osName: readSystemField(out, 'WRYX_OS') || 'unknown',
      kernel: readSystemField(out, 'WRYX_KERNEL') || 'unknown',
      arch: readSystemField(out, 'WRYX_ARCH') || 'unknown',
      hostname: readSystemField(out, 'WRYX_HOSTNAME') || 'unknown',
      user: readSystemField(out, 'WRYX_USER') || 'unknown',
      home: readSystemField(out, 'WRYX_HOME') || '',
      cpuCount: Number(readSystemField(out, 'WRYX_CPUS')) || 0,
      uptimeSeconds: Number(readSystemField(out, 'WRYX_UPTIME')) || 0,
      loadAverage: [load[0] ?? 0, load[1] ?? 0, load[2] ?? 0],
      cpuTimes: cpuTuple,
      memoryTotalBytes: (Number(readSystemField(out, 'WRYX_MEM_TOTAL')) || 0) * 1024,
      memoryAvailableBytes: (Number(readSystemField(out, 'WRYX_MEM_AVAIL')) || 0) * 1024,
      memoryFreeBytes: (Number(readSystemField(out, 'WRYX_MEM_FREE')) || 0) * 1024,
      swapTotalBytes: (Number(readSystemField(out, 'WRYX_SWAP_TOTAL')) || 0) * 1024,
      swapFreeBytes: (Number(readSystemField(out, 'WRYX_SWAP_FREE')) || 0) * 1024,
      diskTotalBytes: Number(readSystemField(out, 'WRYX_DISK_TOTAL')) || 0,
      diskUsedBytes: Number(readSystemField(out, 'WRYX_DISK_USED')) || 0,
      diskAvailableBytes: Number(readSystemField(out, 'WRYX_DISK_AVAIL')) || 0,
      diskMountPoint: readSystemField(out, 'WRYX_DISK_MOUNT') || '/',
    };
    return { ...base, ok: true, system };
  }

  if (payload.action === 'processes') {
    const result = await runScript(payload.distro, PROCESS_SCRIPT, [], {
      timeoutMs: SYSTEM_TIMEOUT_MS,
      maxOutputBytes: 2 * MAX_OUTPUT_BYTES,
    });
    if (!result.ok) {
      const mapped = classifyFsError(result);
      return { ...base, ok: false, ...mapped };
    }
    return { ...base, ok: true, processes: parseProcesses(result.stdout) };
  }

  // kill
  if (typeof payload.pid !== 'number' || !Number.isInteger(payload.pid) || payload.pid <= 0 || payload.pid > 4194304) {
    return { ...base, ok: false, code: 'invalid', error: 'Invalid process id' };
  }
  if (payload.pid === 1) {
    return { ...base, ok: false, code: 'permission_denied', error: 'Refusing to signal PID 1' };
  }
  const result = await runScript(payload.distro, KILL_SCRIPT, [String(payload.pid)]);
  if (!result.ok) {
    const mapped = classifyFsError(result);
    if (mapped.code === 'failed' && /refusing to signal/i.test(result.stderr)) {
      return { ...base, ok: false, code: 'permission_denied', error: result.stderr.trim() };
    }
    return { ...base, ok: false, ...mapped };
  }
  return { ...base, ok: true, killedPid: payload.pid };
}
