//! WryxBridge WSLg GUI integration
//!
//! Discovers real XDG `.desktop` entries inside a WSL distribution, detects
//! WSLg (Wayland/X11 display socket) and reports missing GUI dependencies.
//! Launching executes the desktop entry's parsed Exec argv directly through
//! `wsl.exe --exec` (never through a browser-controlled shell string) so the
//! companion can observe the real process lifetime and exit status.

import { spawn, type ChildProcess } from 'child_process';
import * as crypto from 'crypto';
import { getConfig } from './config';
import { auditEvent, redactText } from './security';
import {
  WslDesktopEntry,
  WslGuiEnvironmentStatus,
  WslGuiLaunchInfo,
  WslGuiRequest,
  WslGuiResponse,
} from './types';
import { isValidDistroName, runWslCommand } from './wsl';

const DESKTOP_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/;
const PACKAGE_NAME_PATTERN = /^[a-z0-9][a-z0-9+.-]{0,63}$/;
const QUERY_TIMEOUT_MS = 25_000;
const MAX_DISCOVERY_OUTPUT = 4 * 1024 * 1024;
const MAX_LAUNCHES = 80;
const MAX_EXEC_TOKENS = 64;
const MAX_EXEC_LENGTH = 2048;
const DISPLAY_VALUE_PATTERN = /^[A-Za-z0-9:._/-]+$/;

interface LaunchRecord extends WslGuiLaunchInfo {
  child?: ChildProcess;
  distro: string;
  stderr: string;
}

const launches = new Map<string, LaunchRecord>();

function baseArgs(distro: string): string[] {
  return ['-d', distro, '--exec', 'env', 'LC_ALL=C', 'LANG=C'];
}

async function runInDistro(
  distro: string,
  argv: string[],
  options: { timeoutMs?: number; maxOutputBytes?: number } = {},
): Promise<{ ok: boolean; stdout: string; stderr: string; exitCode: number | null; error?: string }> {
  const result = await runWslCommand([...baseArgs(distro), ...argv], {
    timeoutMs: options.timeoutMs ?? QUERY_TIMEOUT_MS,
    maxOutputBytes: options.maxOutputBytes ?? 1024 * 1024,
  });
  return {
    ok: result.ok,
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
    error: result.error,
  };
}

const GUI_ENV_SCRIPT = [
  'if [ -d /mnt/wslg ]; then printf "WRYX_WSLG_DIR=1\\n"; else printf "WRYX_WSLG_DIR=0\\n"; fi',
  'printf "WRYX_DISPLAY=%s\\n" "${DISPLAY:-}"',
  'printf "WRYX_WAYLAND=%s\\n" "${WAYLAND_DISPLAY:-}"',
  'printf "WRYX_XDG_RUNTIME=%s\\n" "${XDG_RUNTIME_DIR:-}"',
  'if [ -S /mnt/wslg/.X11-unix/X0 ] || [ -S /tmp/.X11-unix/X0 ] || [ -S /mnt/wslg/runtime-dir/wayland-0 ]; then printf "WRYX_WSLG_SOCKET=1\\n"; else printf "WRYX_WSLG_SOCKET=0\\n"; fi',
  'if command -v gtk-launch >/dev/null 2>&1; then printf "WRYX_GTK_LAUNCH=1\\n"; else printf "WRYX_GTK_LAUNCH=0\\n"; fi',
].join('\n');

function field(stdout: string, key: string): string {
  const line = stdout.split('\n').find((entry) => entry.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1).trim() : '';
}

export async function detectWslgEnvironment(distro: string): Promise<{
  ok: boolean;
  environment?: WslGuiEnvironmentStatus;
  error?: string;
}> {
  if (!isValidDistroName(distro)) return { ok: false, error: 'Invalid distribution name' };
  const result = await runInDistro(distro, ['sh', '-c', GUI_ENV_SCRIPT, 'wryxgui']);
  if (!result.ok) {
    return { ok: false, error: result.error ?? 'Unable to inspect WSLg inside the distribution' };
  }
  const display = field(result.stdout, 'WRYX_DISPLAY') || undefined;
  const waylandDisplay = field(result.stdout, 'WRYX_WAYLAND') || undefined;
  const hasWslgDir = field(result.stdout, 'WRYX_WSLG_DIR') === '1';
  const hasSocket = field(result.stdout, 'WRYX_WSLG_SOCKET') === '1';
  const gtkLaunchAvailable = field(result.stdout, 'WRYX_GTK_LAUNCH') === '1';
  const missingDependencies: string[] = [];
  if (!hasWslgDir || !hasSocket) {
    missingDependencies.push('WSLg display server (/mnt/wslg with X11/Wayland socket)');
  }
  if (!display && !waylandDisplay) {
    missingDependencies.push('DISPLAY / WAYLAND_DISPLAY environment');
  }
  if (!gtkLaunchAvailable) {
    missingDependencies.push('gtk-launch (libgtk-3-bin)');
  }
  return {
    ok: true,
    environment: {
      wslgAvailable: hasWslgDir && hasSocket && Boolean(display || waylandDisplay),
      display,
      waylandDisplay,
      gtkLaunchAvailable,
      missingDependencies,
    },
  };
}

const DISCOVER_SCRIPT = [
  'for dir in "$HOME/.local/share/applications" /usr/local/share/applications /usr/share/applications; do',
  '  [ -d "$dir" ] || continue',
  '  for f in "$dir"/*.desktop; do',
  '    [ -f "$f" ] || continue',
  '    id=${f##*/}; id=${id%.desktop}',
  '    case "$id" in *[!A-Za-z0-9._+-]*|"") continue ;; esac',
  '    printf "%s\\t" "$id"',
  '    base64 -w 0 -- "$f" 2>/dev/null || true',
  '    printf "\\n"',
  '  done',
  'done',
].join('\n');

export interface ParsedDesktopEntry extends WslDesktopEntry {
  hidden: boolean;
  noDisplay: boolean;
  tryExec?: string;
  type: string;
}

export function parseDesktopFile(desktopId: string, content: string): ParsedDesktopEntry | null {
  let inDesktopEntry = false;
  let sawDesktopEntry = false;
  const values = new Map<string, string>();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      inDesktopEntry = line === '[Desktop Entry]';
      if (inDesktopEntry) sawDesktopEntry = true;
      continue;
    }
    if (!inDesktopEntry) continue;
    const index = line.indexOf('=');
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim();
    if (!values.has(key)) values.set(key, value);
  }
  if (!sawDesktopEntry) return null;

  const type = values.get('Type') ?? 'Application';
  const name = values.get('Name') ?? '';
  const exec = values.get('Exec') ?? '';
  const hidden = values.get('Hidden') === 'true';
  const noDisplay = values.get('NoDisplay') === 'true';
  if (type !== 'Application' || !name || !exec) return null;
  if (hidden || noDisplay) return null;

  const categoriesRaw = values.get('Categories') ?? '';
  const categories = categoriesRaw
    .split(';')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 20);

  const entry: ParsedDesktopEntry = {
    desktopId,
    name: name.slice(0, 200),
    comment: values.get('Comment')?.slice(0, 400) || undefined,
    icon: values.get('Icon')?.slice(0, 200) || undefined,
    exec: exec.slice(0, MAX_EXEC_LENGTH),
    categories: categories.length > 0 ? categories : undefined,
    path: values.get('Path')?.slice(0, 1024) || undefined,
    terminal: values.get('Terminal') === 'true',
    hidden,
    noDisplay,
    tryExec: values.get('TryExec')?.slice(0, 200) || undefined,
    type,
  };
  return entry;
}

function decodeDesktopEntry(desktopId: string, base64: string): ParsedDesktopEntry | null {
  if (!DESKTOP_ID_PATTERN.test(desktopId)) return null;
  if (!base64 || base64.length > 512 * 1024) return null;
  try {
    const content = Buffer.from(base64, 'base64').toString('utf8');
    if (content.includes('\0')) return null;
    return parseDesktopFile(desktopId, content);
  } catch {
    return null;
  }
}

export async function listDesktopEntries(distro: string): Promise<{
  ok: boolean;
  entries?: WslDesktopEntry[];
  error?: string;
}> {
  if (!isValidDistroName(distro)) return { ok: false, error: 'Invalid distribution name' };
  const result = await runInDistro(distro, ['sh', '-c', DISCOVER_SCRIPT, 'wryxgui'], {
    timeoutMs: QUERY_TIMEOUT_MS,
    maxOutputBytes: MAX_DISCOVERY_OUTPUT,
  });
  if (!result.ok) {
    return { ok: false, error: result.error ?? 'Unable to discover desktop entries' };
  }
  const seen = new Set<string>();
  const entries: WslDesktopEntry[] = [];
  for (const line of result.stdout.split(/\r?\n/)) {
    if (!line) continue;
    const tab = line.indexOf('\t');
    if (tab <= 0) continue;
    const desktopId = line.slice(0, tab).trim();
    if (seen.has(desktopId)) continue;
    const parsed = decodeDesktopEntry(desktopId, line.slice(tab + 1).trim());
    if (!parsed) continue;
    seen.add(desktopId);
    const { hidden: _hidden, noDisplay: _noDisplay, tryExec: _tryExec, type: _type, ...entry } = parsed;
    entries.push(entry);
    if (entries.length >= 500) break;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, entries };
}

interface ParsedExec {
  argv: string[];
  executable: string;
}

/** Parse a desktop Exec value into argv without invoking a shell. */
export function parseDesktopExec(exec: string): ParsedExec | null {
  if (typeof exec !== 'string' || exec.length === 0 || exec.length > MAX_EXEC_LENGTH) return null;
  if (/[\0\r\n]/.test(exec)) return null;
  // Field codes: %f %F %u %U %d %D %n %N %i %c %k %v %m; %% is a literal %.
  const expanded = exec.replace(/%%/g, '\0').replace(/%[fFuUdDnNickvm]/g, '').replace(/\0/g, '%');
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let hasToken = false;
  for (let i = 0; i < expanded.length; i++) {
    const ch = expanded[i];
    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === '"') {
        quote = null;
      } else if (ch === '\\' && i + 1 < expanded.length) {
        i += 1;
        current += expanded[i];
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      hasToken = true;
      continue;
    }
    if (ch === '\\' && i + 1 < expanded.length) {
      i += 1;
      current += expanded[i];
      hasToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (hasToken || current.length > 0) {
        tokens.push(current);
        current = '';
        hasToken = false;
      }
      continue;
    }
    current += ch;
    hasToken = true;
  }
  if (quote !== null) return null;
  if (hasToken || current.length > 0) tokens.push(current);
  if (tokens.length === 0 || tokens.length > MAX_EXEC_TOKENS) return null;
  if (tokens.some((token) => token.length === 0 || token.length > 1024 || /[\0\r\n]/.test(token))) return null;
  const executable = tokens[0];
  const validExecutable = executable.includes('/')
    ? /^\/[A-Za-z0-9._+/-]+$/.test(executable) && !executable.includes('..')
    : /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/.test(executable);
  if (!validExecutable) return null;
  return { argv: tokens, executable };
}

async function executableExists(distro: string, executable: string): Promise<{ ok: boolean; exists?: boolean; error?: string }> {
  if (!/^[A-Za-z0-9._+/-]+$/.test(executable)) return { ok: true, exists: false };
  // Normalise the exit status to 0 (exists) / 1 (missing) because `command -v`
  // in dash returns 127 for an unknown command rather than 1.
  const script =
    'cmd="$1"; if case "$cmd" in */*) [ -x "$cmd" ] ;; *) command -v "$cmd" >/dev/null 2>&1 ;; esac; then exit 0; else exit 1; fi';
  const result = await runInDistro(distro, ['sh', '-c', script, 'wryxgui', executable]);
  if (result.ok) return { ok: true, exists: true };
  if (result.exitCode === 1) return { ok: true, exists: false };
  return { ok: false, error: result.error ?? 'Unable to check whether the executable exists' };
}

function cloneLaunch(record: LaunchRecord): WslGuiLaunchInfo {
  const { child: _child, distro: _distro, stderr: _stderr, ...info } = record;
  return { ...info };
}

function pruneLaunches(): void {
  if (launches.size <= MAX_LAUNCHES) return;
  const ordered = Array.from(launches.values()).sort((a, b) => a.startedAt - b.startedAt);
  for (const record of ordered) {
    if (launches.size <= MAX_LAUNCHES) break;
    if (record.status === 'launching' || record.status === 'running') continue;
    launches.delete(record.launchId);
  }
}

const LAUNCH_SCRIPT = [
  'printf "WRYX_GUI_PID=%s\\n" "$$"',
  'exec "$@"',
].join('\n');

async function resolveDesktopIdForPackage(distro: string, packageName: string): Promise<{ desktopId?: string; error?: string; code?: string }> {
  const result = await runInDistro(distro, ['dpkg-query', '-L', packageName], {
    timeoutMs: QUERY_TIMEOUT_MS,
    maxOutputBytes: 2 * 1024 * 1024,
  });
  if (!result.ok) return { error: `Unable to resolve ${packageName} in ${distro}`, code: 'not_installed' };
  const files = result.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
  const candidates = files
    .filter(
      (file) =>
        /^\/(?:usr\/local\/)?share\/applications\/[A-Za-z0-9][A-Za-z0-9._+-]{0,127}\.desktop$/.test(file) ||
        /^\/usr\/share\/applications\/[A-Za-z0-9][A-Za-z0-9._+-]{0,127}\.desktop$/.test(file),
    )
    .map((file) => file.slice(file.lastIndexOf('/') + 1).replace(/\.desktop$/, ''))
    .filter((id) => DESKTOP_ID_PATTERN.test(id));
  if (candidates.length === 0) {
    return { error: `${packageName} does not provide a graphical desktop entry`, code: 'no_desktop_entry' };
  }
  // Only offer entries the desktop shell would show (skip NoDisplay=true /
  // Hidden=true helper entries such as org.xfce.mousepad-settings).
  const discovery = await listDesktopEntries(distro);
  if (!discovery.ok || !discovery.entries) {
    return { error: discovery.error ?? `Unable to discover desktop entries in ${distro}`, code: 'failed' };
  }
  const visibleIds = new Set(discovery.entries.map((entry) => entry.desktopId));
  const visible = Array.from(new Set(candidates)).filter((id) => visibleIds.has(id));
  if (visible.length === 0) {
    return { error: `${packageName} does not provide a visible graphical desktop entry`, code: 'no_desktop_entry' };
  }
  visible.sort((a, b) => {
    const aExact = a === packageName ? 0 : 1;
    const bExact = b === packageName ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    if (a.length !== b.length) return a.length - b.length;
    return a.localeCompare(b);
  });
  return { desktopId: visible[0] };
}

export async function launchWslDesktopEntry(
  distro: string,
  desktopId: string,
  options: { packageName?: string } = {},
): Promise<{
  ok: boolean;
  launch?: WslGuiLaunchInfo;
  desktopId?: string;
  error?: string;
  code?: string;
  missingDependency?: string;
}> {
  const config = getConfig();
  if (config.wslEnabled === false) {
    return { ok: false, error: 'WSL integration is disabled in the WryxBridge configuration', code: 'disabled' };
  }
  if (!isValidDistroName(distro)) return { ok: false, error: 'Invalid distribution name', code: 'invalid' };
  if (!DESKTOP_ID_PATTERN.test(desktopId)) return { ok: false, error: 'Invalid desktop entry id', code: 'invalid' };

  const env = await detectWslgEnvironment(distro);
  if (!env.ok || !env.environment) {
    return { ok: false, error: env.error ?? 'Unable to inspect WSLg', code: 'failed' };
  }
  if (!env.environment.wslgAvailable) {
    const missing = env.environment.missingDependencies.join(', ') || 'WSLg display server';
    return {
      ok: false,
      desktopId,
      code: 'wslg_unavailable',
      error: `WSLg is not available in ${distro}: missing ${missing}`,
    };
  }

  const discovery = await listDesktopEntries(distro);
  if (!discovery.ok || !discovery.entries) {
    return { ok: false, desktopId, error: discovery.error ?? 'Unable to discover desktop entries', code: 'failed' };
  }
  const entry = discovery.entries.find((candidate) => candidate.desktopId === desktopId);
  if (!entry) {
    return { ok: false, desktopId, error: `Desktop entry ${desktopId} was not found in ${distro}`, code: 'not_found' };
  }
  const parsed = parseDesktopExec(entry.exec);
  if (!parsed) {
    return { ok: false, desktopId, error: `Desktop entry ${desktopId} has an unsupported Exec command`, code: 'invalid_exec' };
  }

  const exists = await executableExists(distro, parsed.executable);
  if (!exists.ok) {
    return { ok: false, desktopId, error: exists.error ?? 'Unable to verify executable', code: 'failed' };
  }
  if (!exists.exists) {
    return {
      ok: false,
      desktopId,
      code: 'missing_dependency',
      missingDependency: parsed.executable,
      error: `Missing GUI dependency: ${parsed.executable} is not installed in ${distro}`,
    };
  }

  const launchId = crypto.randomBytes(12).toString('hex');
  const envArgs: string[] = [];
  if (env.environment.display && DISPLAY_VALUE_PATTERN.test(env.environment.display)) {
    envArgs.push(`DISPLAY=${env.environment.display}`);
  }
  if (env.environment.waylandDisplay && DISPLAY_VALUE_PATTERN.test(env.environment.waylandDisplay)) {
    envArgs.push(`WAYLAND_DISPLAY=${env.environment.waylandDisplay}`);
  }
  if (entry.terminal) {
    // Terminal=true entries require a terminal emulator; report instead of
    // silently pretending to launch one.
    return {
      ok: false,
      desktopId,
      code: 'terminal_required',
      error: `${desktopId} requires a terminal (Terminal=true) and cannot be launched as a WSLg GUI app`,
    };
  }

  const args = [
    '-d',
    distro,
    '--exec',
    'env',
    'LC_ALL=C',
    'LANG=C',
    ...envArgs,
    'sh',
    '-c',
    LAUNCH_SCRIPT,
    'wryxgui',
    ...parsed.argv,
  ];

  const baseRecord: LaunchRecord = {
    launchId,
    desktopId,
    packageName: options.packageName,
    name: entry.name,
    status: 'launching',
    startedAt: Date.now(),
    distro,
    stderr: '',
  };

  let child: ChildProcess;
  try {
    child = spawn('wsl.exe', args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    baseRecord.status = 'failed';
    baseRecord.error = error instanceof Error ? error.message : String(error);
    baseRecord.endedAt = Date.now();
    launches.set(launchId, baseRecord);
    return { ok: false, launch: cloneLaunch(baseRecord), desktopId, error: baseRecord.error, code: 'spawn_failed' };
  }
  baseRecord.child = child;
  baseRecord.pid = child.pid;
  launches.set(launchId, baseRecord);
  pruneLaunches();

  let stdoutBuffer = '';
  child.stdout?.on('data', (chunk: Buffer) => {
    stdoutBuffer += chunk.toString('utf8');
    const match = stdoutBuffer.match(/WRYX_GUI_PID=(\d+)/);
    if (match) {
      const linuxPid = Number(match[1]);
      if (Number.isInteger(linuxPid) && linuxPid > 0) {
        baseRecord.linuxPid = linuxPid;
        if (baseRecord.status === 'launching') baseRecord.status = 'running';
      }
    }
    if (stdoutBuffer.length > 8192) stdoutBuffer = stdoutBuffer.slice(-2048);
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    if (baseRecord.stderr.length < 8192) {
      baseRecord.stderr += chunk.toString('utf8').slice(0, 8192 - baseRecord.stderr.length);
    }
  });
  child.on('error', (error) => {
    baseRecord.status = 'failed';
    baseRecord.error = error.message;
    baseRecord.endedAt = Date.now();
  });
  child.on('close', (code, signal) => {
    baseRecord.exitCode = code;
    baseRecord.signal = signal ? String(signal) : null;
    baseRecord.endedAt = Date.now();
    baseRecord.child = undefined;
    if (baseRecord.status !== 'failed') {
      if (code === 0) {
        baseRecord.status = 'exited';
      } else if (code === 127) {
        baseRecord.status = 'failed';
        baseRecord.error = `Launch failed: ${parsed.executable} or its interpreter was not found (exit code 127)`;
        baseRecord.missingDependency = parsed.executable;
      } else {
        baseRecord.status = 'exited';
        const stderrText = baseRecord.stderr.trim().slice(0, 500);
        baseRecord.error = `Application exited with code ${String(code)}${stderrText ? `: ${stderrText}` : ''}`;
      }
    }
    auditEvent('wsl_gui_exit', baseRecord.status === 'failed' ? 'error' : 'info', {
      launchId,
      distro,
      desktopId,
      exitCode: code,
      signal: signal ? String(signal) : null,
    });
  });
  auditEvent('wsl_gui_launch', 'allowed', {
    launchId,
    distro,
    desktopId,
    packageName: options.packageName,
    executable: parsed.executable,
    pid: child.pid,
  });
  return { ok: true, launch: cloneLaunch(baseRecord), desktopId };
}

async function stopLaunch(record: LaunchRecord): Promise<void> {
  if (record.status !== 'launching' && record.status !== 'running') return;
  if (record.linuxPid && Number.isInteger(record.linuxPid) && record.linuxPid > 1) {
    await runWslCommand(['-d', record.distro, '--exec', 'kill', '-TERM', String(record.linuxPid)], {
      timeoutMs: 10_000,
    }).catch(() => undefined);
  }
  try {
    record.child?.kill();
  } catch {
    // Process may already have exited.
  }
}

export async function handleWslGuiRequest(request: Partial<WslGuiRequest>): Promise<Omit<WslGuiResponse, 'type' | 'requestId'>> {
  const distro = typeof request.distro === 'string' ? request.distro : '';
  const action = request.action;
  const base = {
    ok: false,
    action: (action ?? 'list') as WslGuiRequest['action'],
    distro,
  };
  if (!action || !['list', 'launch', 'status', 'stop'].includes(action)) {
    return { ...base, error: 'Unsupported WSL GUI action', code: 'invalid' };
  }
  if (!isValidDistroName(distro)) {
    return { ...base, error: 'Invalid distribution name', code: 'invalid' };
  }

  try {
    if (action === 'list') {
      const [entriesResult, envResult] = await Promise.all([
        listDesktopEntries(distro),
        detectWslgEnvironment(distro),
      ]);
      if (!entriesResult.ok) {
        return { ...base, error: entriesResult.error ?? 'Unable to discover desktop entries', code: 'failed', wslg: envResult.environment };
      }
      if (!envResult.ok) {
        return {
          ...base,
          ok: true,
          entries: entriesResult.entries ?? [],
          wslg: {
            wslgAvailable: false,
            missingDependencies: [envResult.error ?? 'WSLg environment could not be inspected'],
          },
        };
      }
      return {
        ...base,
        ok: true,
        entries: entriesResult.entries ?? [],
        wslg: envResult.environment,
      };
    }

    if (action === 'launch') {
      let desktopId = typeof request.desktopId === 'string' ? request.desktopId : '';
      const packageName = typeof request.packageName === 'string' ? request.packageName : undefined;
      if (!desktopId && packageName) {
        if (!PACKAGE_NAME_PATTERN.test(packageName)) {
          return { ...base, error: 'Invalid package name', code: 'invalid' };
        }
        const resolved = await resolveDesktopIdForPackage(distro, packageName);
        if (!resolved.desktopId) {
          return { ...base, error: resolved.error, code: resolved.code ?? 'not_found' };
        }
        desktopId = resolved.desktopId;
      }
      if (!desktopId) return { ...base, error: 'A desktop entry id or package name is required', code: 'invalid' };
      const launched = await launchWslDesktopEntry(distro, desktopId, { packageName });
      if (!launched.ok || !launched.launch) {
        return {
          ...base,
          desktopId,
          error: launched.error ?? 'Failed to launch WSLg application',
          code: launched.code ?? 'failed',
          missingDependency: launched.missingDependency,
          launch: launched.launch,
        };
      }
      return {
        ...base,
        ok: true,
        desktopId,
        launch: launched.launch,
        launchId: launched.launch.launchId,
      } as Omit<WslGuiResponse, 'type' | 'requestId'> & { launchId?: string };
    }

    if (action === 'status') {
      const launchId = typeof request.launchId === 'string' ? request.launchId : '';
      if (launchId) {
        const record = launches.get(launchId);
        if (!record) return { ...base, ok: false, error: 'Unknown GUI launch id', code: 'not_found' };
        if (record.distro !== distro) return { ...base, ok: false, error: 'Unknown GUI launch id', code: 'not_found' };
        return { ...base, ok: true, launch: cloneLaunch(record) };
      }
      const list = Array.from(launches.values())
        .filter((record) => record.distro === distro)
        .sort((a, b) => b.startedAt - a.startedAt)
        .slice(0, 50)
        .map(cloneLaunch);
      return { ...base, ok: true, launches: list };
    }

    // stop
    const launchId = typeof request.launchId === 'string' ? request.launchId : '';
    const record = launchId ? launches.get(launchId) : undefined;
    if (!record || record.distro !== distro) {
      return { ...base, ok: false, error: 'Unknown GUI launch id', code: 'not_found' };
    }
    await stopLaunch(record);
    return { ...base, ok: true, launch: cloneLaunch(record) };
  } catch (error) {
    return { ...base, ok: false, error: redactText(error instanceof Error ? error.message : String(error)), code: 'failed' };
  }
}

export function getActiveGuiLaunches(): number {
  let count = 0;
  for (const record of launches.values()) {
    if (record.status === 'launching' || record.status === 'running') count++;
  }
  return count;
}

export function killAllGuiLaunches(): void {
  for (const record of launches.values()) {
    if (record.status === 'launching' || record.status === 'running') {
      void stopLaunch(record);
    }
  }
}
