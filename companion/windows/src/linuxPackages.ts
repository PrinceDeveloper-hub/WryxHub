//! WryxBridge Ubuntu APT integration
//!
//! Allowlisted Linux package operations executed inside a real WSL distribution.
//! The browser never sends a shell command line: only an action, a validated
//! Debian package name, and a bounded search query. Every command is invoked
//! with an argument array through wsl.exe and the result is verified with dpkg.
//!
//! Privileged operations use `sudo -n` first. If Ubuntu requires a password the
//! response reports `authRequired` and the browser can retry with a one-time
//! password supplied over the loopback bridge. Passwords are written to sudo's
//! stdin only and are never logged or stored.

import { AsyncLocalStorage } from 'async_hooks';
import { isValidDistroName, runWslCommand } from './wsl';
import { auditEvent } from './security';
import { launchWslDesktopEntry } from './linuxGui';

export type LinuxPackageAction =
  | 'system_info'
  | 'search'
  | 'info'
  | 'list_installed'
  | 'list_updates'
  | 'install'
  | 'remove'
  | 'upgrade'
  | 'update_index'
  | 'clean_cache'
  | 'storage_info'
  | 'list_sources'
  | 'resolve'
  | 'launch_gui'
  | 'check_sudo';

export interface LinuxPackageRequestPayload {
  distro: string;
  action: LinuxPackageAction;
  packageName?: string;
  query?: string;
  password?: string;
}

export interface LinuxEnvironmentInfo {
  distro: string;
  id: string;
  name: string;
  versionId: string;
  kernel: string;
  aptAvailable: boolean;
  dpkgAvailable: boolean;
  aptVersion?: string;
  flatpakInstalled: boolean;
  wslgAvailable: boolean;
  display?: string;
  waylandDisplay?: string;
}

export interface LinuxSearchPackage {
  name: string;
  description: string;
}

export interface LinuxPackageInfo {
  name: string;
  version: string;
  description: string;
  section?: string;
  maintainer?: string;
  homepage?: string;
  depends?: string;
  installedSizeKb?: number;
  architecture?: string;
  installed: boolean;
  installedVersion?: string;
}

export interface LinuxInstalledPackage {
  name: string;
  version: string;
  architecture: string;
  summary: string;
}

export interface LinuxPackageUpdate {
  name: string;
  currentVersion: string;
  candidateVersion: string;
}

export interface LinuxResolvedApp {
  packageName: string;
  installed: boolean;
  executablePath?: string;
  cliCommand?: string;
  desktopFile?: string;
  desktopId?: string;
  guiSupported: boolean;
  wslgAvailable: boolean;
}

export interface LinuxStorageInfo {
  diskTotalBytes: number;
  diskUsedBytes: number;
  diskAvailableBytes: number;
  aptCacheBytes: number;
}

export interface LinuxAptSource {
  file: string;
  line: string;
}

export interface LinuxPackageResponse {
  ok: boolean;
  action: LinuxPackageAction;
  distro: string;
  exitCode?: number | null;
  stdout?: string;
  stderr?: string;
  error?: string;
  authRequired?: boolean;
  code?: string;
  cancelled?: boolean;
  launchId?: string;
  launch?: import('./types').WslGuiLaunchInfo;
  environment?: LinuxEnvironmentInfo;
  packages?: LinuxSearchPackage[];
  info?: LinuxPackageInfo;
  installedPackages?: LinuxInstalledPackage[];
  updates?: LinuxPackageUpdate[];
  installed?: boolean;
  installedVersion?: string;
  resolved?: LinuxResolvedApp;
  desktopId?: string;
  storage?: LinuxStorageInfo;
  aptSources?: LinuxAptSource[];
}

const PACKAGE_NAME_PATTERN = /^[a-z0-9][a-z0-9+.-]{0,63}$/;
const QUERY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ._+-]{0,63}$/;
const DESKTOP_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/;
const MAX_OUTPUT_BYTES = 1024 * 1024;
const MAX_LIST_OUTPUT_BYTES = 2 * 1024 * 1024;
const MAX_APT_OUTPUT_BYTES = 512 * 1024;
const QUERY_TIMEOUT_MS = 20_000;
const PACKAGE_CHANGE_TIMEOUT_MS = 10 * 60 * 1000;
const SUDO_TIMEOUT_MS = 15_000;
const MAX_RESULTS = 200;
const DPKG_FORMAT = '${Package}\t${Version}\t${Architecture}\t${Status}\t${binary:Summary}\n';

export function isValidPackageName(name: unknown): name is string {
  return typeof name === 'string' && PACKAGE_NAME_PATTERN.test(name);
}

export function isValidSearchQuery(query: unknown): query is string {
  return typeof query === 'string' && QUERY_PATTERN.test(query.trim());
}

function isValidPassword(password: unknown): password is string {
  return (
    typeof password === 'string' &&
    password.length > 0 &&
    password.length <= 256 &&
    !/[\r\n\0]/.test(password)
  );
}

function combinedError(result: { stderr: string; stdout: string; error?: string; exitCode?: number | null }, fallback: string): string {
  const details = [result.stderr.trim(), result.stdout.trim()].filter(Boolean).join('\n');
  if (details) return details.slice(0, 2000);
  if (result.error) return result.error;
  if (result.exitCode !== undefined && result.exitCode !== null) {
    return `${fallback} (exit code ${result.exitCode})`;
  }
  return fallback;
}

function looksLikeSudoAuthRequired(text: string): boolean {
  return /password is required|interactive authentication is required|a terminal is required|no tty present|sudo: a password|askpass/i.test(
    text,
  );
}

const operationContext = new AsyncLocalStorage<{ requestId?: string; signal?: AbortSignal }>();
const activeOperations = new Map<string, AbortController>();
const activeChangesByDistro = new Map<string, string>();
const PRIVILEGED_ACTIONS: LinuxPackageAction[] = ['install', 'remove', 'upgrade', 'update_index', 'clean_cache'];

/** Cancel an in-flight APT/package operation (kills the underlying wsl.exe child). */
export function cancelLinuxPackageOperation(operationRequestId: string): boolean {
  const controller = activeOperations.get(operationRequestId);
  if (!controller) return false;
  controller.abort();
  auditEvent('linux_pkg_cancel', 'allowed', { operationRequestId });
  return true;
}

function classifyAptFailure(text: string): { code: string; error: string } | null {
  if (/Could not get lock|Unable to acquire the dpkg frontend lock|is another process using it|Waiting for cache lock/i.test(text)) {
    return {
      code: 'lock_busy',
      error: 'APT/dpkg is locked by another operation in this distribution; wait for it to finish and retry',
    };
  }
  if (/dependency problems prevent configuration|Depends:.*but it is not going to be installed|held broken packages|unmet dependencies|broken packages/i.test(text)) {
    return { code: 'dependency', error: 'APT dependency resolution failed' };
  }
  if (/Unable to locate package|has no installation candidate/i.test(text)) {
    return { code: 'not_found', error: 'Package was not found in the configured APT repositories' };
  }
  if (/is not installed, so not removed|not installed/i.test(text)) {
    return { code: 'not_installed', error: 'Package is not installed' };
  }
  return null;
}

function looksLikeSudoBadPassword(text: string): boolean {
  // Real sudo -S output on Ubuntu 26.04 (sudo-rs / classic sudo):
  // "sudo: Authentication failed, try again." or "Sorry, try again."
  return /sorry, try again|try again|incorrect password|authentication fail(?:ure|ed)|3 incorrect password attempts/i.test(text);
}

// `--exec` is required: `--` alone runs the command through the default
// Linux shell, which would expand `$VAR`, backticks and backslashes in
// otherwise literal arguments. With `--exec` the first argv element is the
// real executable and every following argument is passed through verbatim.
function wslBase(distro: string, argv: string[], env: Record<string, string> = {}): string[] {
  const envArgs = Object.entries({ LC_ALL: 'C', LANG: 'C', ...env }).flatMap(([key, value]) => [`${key}=${value}`]);
  return ['-d', distro, '--exec', 'env', ...envArgs, ...argv];
}

async function runInDistro(
  distro: string,
  argv: string[],
  options: { timeoutMs?: number; env?: Record<string, string>; password?: string; maxOutputBytes?: number } = {},
): Promise<{ ok: boolean; stdout: string; stderr: string; exitCode: number | null; error?: string; cancelled?: boolean }> {
  if (!isValidDistroName(distro)) {
    return { ok: false, stdout: '', stderr: '', exitCode: null, error: 'Invalid distribution name' };
  }
  const args = wslBase(distro, argv, {
    ...(options.env ?? {}),
    ...(options.password !== undefined ? { DEBIAN_FRONTEND: 'noninteractive' } : {}),
  });
  const signal = operationContext.getStore()?.signal;
  const result = await runWslCommand(args, {
    timeoutMs: options.timeoutMs ?? QUERY_TIMEOUT_MS,
    maxOutputBytes: options.maxOutputBytes ?? MAX_OUTPUT_BYTES,
    input: options.password !== undefined ? `${options.password}\n` : undefined,
    signal,
  });
  return {
    ok: result.ok,
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
    error: result.error,
    cancelled: result.cancelled,
  };
}

/** Run a fixed system inspection script. Contains no user-supplied text. */
async function readEnvironment(distro: string): Promise<{ ok: boolean; environment?: LinuxEnvironmentInfo; error?: string }> {
  const script = [
    '. /etc/os-release 2>/dev/null || true',
    'printf "WRYX_ID=%s\\n" "${ID:-unknown}"',
    'printf "WRYX_NAME=%s\\n" "${PRETTY_NAME:-unknown}"',
    'printf "WRYX_VERSION=%s\\n" "${VERSION_ID:-unknown}"',
    'printf "WRYX_KERNEL=%s\\n" "$(uname -r 2>/dev/null || echo unknown)"',
    'printf "WRYX_DISPLAY=%s\\n" "${DISPLAY:-}"',
    'printf "WRYX_WAYLAND=%s\\n" "${WAYLAND_DISPLAY:-}"',
    'if [ -d /mnt/wslg ]; then printf "WRYX_WSLG=1\\n"; else printf "WRYX_WSLG=0\\n"; fi',
    'if command -v apt-get >/dev/null 2>&1 && command -v apt-cache >/dev/null 2>&1; then printf "WRYX_APT=1\\n"; else printf "WRYX_APT=0\\n"; fi',
    'if command -v dpkg-query >/dev/null 2>&1; then printf "WRYX_DPKG=1\\n"; else printf "WRYX_DPKG=0\\n"; fi',
    'if command -v flatpak >/dev/null 2>&1; then printf "WRYX_FLATPAK=1\\n"; else printf "WRYX_FLATPAK=0\\n"; fi',
  ].join('; ');

  const result = await runInDistro(distro, ['sh', '-lc', script], { timeoutMs: QUERY_TIMEOUT_MS });
  if (!result.ok) {
    return { ok: false, error: combinedError(result, 'Unable to inspect the WSL distribution') };
  }

  const field = (key: string): string => {
    const line = result.stdout.split('\n').find((entry) => entry.startsWith(`${key}=`));
    return line ? line.slice(key.length + 1).trim() : '';
  };

  let aptVersion: string | undefined;
  if (field('WRYX_APT') === '1') {
    const apt = await runInDistro(distro, ['apt-get', '--version'], { timeoutMs: QUERY_TIMEOUT_MS });
    if (apt.ok) aptVersion = apt.stdout.split('\n')[0]?.trim() || undefined;
  }

  const environment: LinuxEnvironmentInfo = {
    distro,
    id: field('WRYX_ID') || 'unknown',
    name: field('WRYX_NAME') || 'unknown',
    versionId: field('WRYX_VERSION') || 'unknown',
    kernel: field('WRYX_KERNEL') || 'unknown',
    aptAvailable: field('WRYX_APT') === '1',
    dpkgAvailable: field('WRYX_DPKG') === '1',
    aptVersion,
    flatpakInstalled: field('WRYX_FLATPAK') === '1',
    wslgAvailable: field('WRYX_WSLG') === '1',
    display: field('WRYX_DISPLAY') || undefined,
    waylandDisplay: field('WRYX_WAYLAND') || undefined,
  };
  return { ok: true, environment };
}

async function readInstalledVersion(
  distro: string,
  packageName: string,
): Promise<{ ok: boolean; installed: boolean; version?: string; error?: string }> {
  const result = await runInDistro(
    distro,
    ['dpkg-query', '-W', '-f=${Status}\t${Version}', packageName],
    { timeoutMs: QUERY_TIMEOUT_MS },
  );
  if (!result.ok) {
    // dpkg-query exits 1 with this exact message when the package is absent;
    // any other failure (WSL stopped, dpkg missing, timeout) is a query error
    // and must never be mistaken for a confirmed removal.
    const text = `${result.stderr}\n${result.stdout}\n${result.error ?? ''}`;
    if (/no packages found matching/i.test(text)) return { ok: true, installed: false };
    return { ok: false, installed: false, error: combinedError(result, `Unable to query dpkg for ${packageName}`) };
  }
  const [status, version] = result.stdout.trim().split('\t');
  return {
    ok: true,
    installed: Boolean(status && /install ok installed/i.test(status)),
    version: version?.trim() || undefined,
  };
}

async function runPrivilegedApt(
  distro: string,
  aptArgs: string[],
  password: string | undefined,
): Promise<{
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  error?: string;
  authRequired?: boolean;
  cancelled?: boolean;
  code?: string;
}> {
  if (password !== undefined && !isValidPassword(password)) {
    return { ok: false, stdout: '', stderr: '', exitCode: null, error: 'Invalid password format', code: 'auth_required' };
  }

  const sudoArgs = password !== undefined ? ['sudo', '-S', '-p', '', 'apt-get', ...aptArgs] : ['sudo', '-n', 'apt-get', ...aptArgs];
  const result = await runInDistro(distro, sudoArgs, {
    timeoutMs: PACKAGE_CHANGE_TIMEOUT_MS,
    env: { DEBIAN_FRONTEND: 'noninteractive' },
    password,
    maxOutputBytes: MAX_APT_OUTPUT_BYTES,
  });

  if (!result.ok) {
    if (result.cancelled || operationContext.getStore()?.signal?.aborted) {
      return {
        ok: false,
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        cancelled: true,
        code: 'cancelled',
        error: 'APT operation cancelled',
      };
    }
    const text = `${result.stderr}\n${result.stdout}\n${result.error ?? ''}`;
    if (password === undefined && looksLikeSudoAuthRequired(text)) {
      return {
        ok: false,
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        authRequired: true,
        code: 'auth_required',
        error: 'Administrator password required to run apt-get in this Ubuntu distribution',
      };
    }
    if (password !== undefined && looksLikeSudoBadPassword(text)) {
      return {
        ok: false,
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        authRequired: true,
        code: 'auth_required',
        error: 'Incorrect Ubuntu password; administrator authorization is required',
      };
    }
    const classified = classifyAptFailure(text);
    if (classified) {
      return {
        ok: false,
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        error: classified.error,
        code: classified.code,
      };
    }
    return {
      ok: false,
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
      error: combinedError(result, 'apt-get failed'),
      code: 'failed',
    };
  }

  return { ok: true, stdout: result.stdout, stderr: result.stderr, exitCode: result.exitCode };
}

async function resolveExecutables(distro: string, packageName: string): Promise<{ ok: boolean; error?: string; resolved?: LinuxResolvedApp }> {
  if (!isValidPackageName(packageName)) return { ok: false, error: 'Invalid package name' };
  const installState = await readInstalledVersion(distro, packageName);
  if (!installState.ok) {
    return { ok: false, error: installState.error ?? `Unable to inspect ${packageName} in ${distro}` };
  }
  if (!installState.installed) {
    return { ok: false, error: `${packageName} is not installed in ${distro}` };
  }
  const filesResult = await runInDistro(distro, ['dpkg-query', '-L', packageName], {
    timeoutMs: QUERY_TIMEOUT_MS,
    maxOutputBytes: MAX_APT_OUTPUT_BYTES,
  });
  if (!filesResult.ok) {
    return { ok: false, error: combinedError(filesResult, `Unable to list files for ${packageName}`) };
  }

  const files = filesResult.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
  const binCandidate = files.find((file) => /^\/(?:usr\/local\/)?(?:usr\/)?bin\/[A-Za-z0-9._+-]+$/.test(file));
  const desktopCandidate = files.find(
    (file) =>
      /^\/(?:usr\/local\/)?share\/applications\/[A-Za-z0-9._+-]+\.desktop$/.test(file) ||
      /^\/usr\/share\/applications\/[A-Za-z0-9._+-]+\.desktop$/.test(file),
  );
  const desktopId = desktopCandidate
    ? desktopCandidate.slice(desktopCandidate.lastIndexOf('/') + 1).replace(/\.desktop$/, '')
    : undefined;
  const safeDesktopId = desktopId && DESKTOP_ID_PATTERN.test(desktopId) ? desktopId : undefined;

  const envResult = await readEnvironment(distro);
  const wslgAvailable = envResult.environment?.wslgAvailable ?? false;

  const resolved: LinuxResolvedApp = {
    packageName,
    installed: true,
    executablePath: binCandidate,
    cliCommand: binCandidate ? binCandidate.slice(binCandidate.lastIndexOf('/') + 1) : undefined,
    desktopFile: desktopCandidate,
    desktopId: safeDesktopId,
    guiSupported: Boolean(safeDesktopId),
    wslgAvailable,
  };
  return { ok: true, resolved };
}

async function handleCheckSudo(distro: string, password: string | undefined): Promise<LinuxPackageResponse> {
  const base = { action: 'check_sudo' as const, distro };
  if (password !== undefined) {
    if (!isValidPassword(password)) {
      return { ...base, ok: false, authRequired: true, error: 'Invalid password format' };
    }
    // -k forces sudo to validate the supplied password instead of a cached timestamp.
    const verify = await runInDistro(distro, ['sudo', '-S', '-p', '', '-k', '-v'], {
      timeoutMs: SUDO_TIMEOUT_MS,
      env: { DEBIAN_FRONTEND: 'noninteractive' },
      password,
    });
    if (!verify.ok) {
      const text = `${verify.stderr}\n${verify.stdout}\n${verify.error ?? ''}`;
      if (looksLikeSudoBadPassword(text)) {
        return { ...base, ok: false, authRequired: true, error: 'Incorrect Ubuntu password' };
      }
      if (looksLikeSudoAuthRequired(text)) {
        return { ...base, ok: false, authRequired: true, error: 'Ubuntu requires interactive administrator authorization' };
      }
      return { ...base, ok: false, error: combinedError(verify, 'Unable to verify sudo authorization') };
    }
    return { ...base, ok: true, authRequired: false };
  }

  const check = await runInDistro(distro, ['sudo', '-n', 'true'], { timeoutMs: SUDO_TIMEOUT_MS });
  if (check.ok) return { ...base, ok: true, authRequired: false };
  const text = `${check.stderr}\n${check.stdout}\n${check.error ?? ''}`;
  if (looksLikeSudoAuthRequired(text)) {
    return { ...base, ok: true, authRequired: true };
  }
  return { ...base, ok: false, error: combinedError(check, 'Unable to check sudo authorization') };
}

async function handleLinuxPackageRequestInner(payload: LinuxPackageRequestPayload): Promise<LinuxPackageResponse> {
  const { distro, action } = payload;
  const base = { action, distro };
  if (!isValidDistroName(distro)) {
    return { ...base, ok: false, error: 'Invalid distribution name' };
  }
  if (!action || typeof action !== 'string') {
    return { ...base, ok: false, error: 'Missing Linux package action' };
  }

  try {
    switch (action) {
      case 'check_sudo':
        return handleCheckSudo(distro, payload.password);

      case 'system_info': {
        const env = await readEnvironment(distro);
        if (!env.ok) return { ...base, ok: false, error: env.error };
        return { ...base, ok: true, exitCode: 0, environment: env.environment };
      }

      case 'search': {
        const query = typeof payload.query === 'string' ? payload.query.trim() : '';
        if (!isValidSearchQuery(query)) {
          return { ...base, ok: false, error: 'Invalid package search query' };
        }
        const result = await runInDistro(distro, ['apt-cache', 'search', '--names-only', '--', query], {
          timeoutMs: QUERY_TIMEOUT_MS,
          maxOutputBytes: MAX_OUTPUT_BYTES,
        });
        if (!result.ok) return { ...base, ok: false, exitCode: result.exitCode, error: combinedError(result, 'APT search failed') };
        const packages: LinuxSearchPackage[] = [];
        for (const line of result.stdout.split('\n')) {
          if (packages.length >= MAX_RESULTS) break;
          const match = line.match(/^([a-z0-9][a-z0-9+.-]*)\s+-\s+(.+)$/);
          if (!match) continue;
          if (!isValidPackageName(match[1])) continue;
          packages.push({ name: match[1], description: match[2].trim().slice(0, 300) });
        }
        return { ...base, ok: true, exitCode: result.exitCode, packages };
      }

      case 'info': {
        const packageName = payload.packageName;
        if (!isValidPackageName(packageName)) return { ...base, ok: false, error: 'Invalid package name' };
        const result = await runInDistro(distro, ['apt-cache', 'show', '--', packageName], {
          timeoutMs: QUERY_TIMEOUT_MS,
          maxOutputBytes: MAX_OUTPUT_BYTES,
        });
        if (!result.ok) {
          const text = `${result.stderr}\n${result.stdout}\n${result.error ?? ''}`;
          if (/unable to locate package|no packages found/i.test(text)) {
            return { ...base, ok: false, exitCode: result.exitCode, error: `Package ${packageName} was not found in the APT cache` };
          }
          return { ...base, ok: false, exitCode: result.exitCode, error: combinedError(result, 'apt-cache show failed') };
        }
        const stanza = result.stdout.split(/\n\s*\n/).find((block) => /^Package:/m.test(block));
        if (!stanza) {
          return { ...base, ok: false, error: `Package ${packageName} was not found in the APT cache` };
        }
        const fields: Record<string, string> = {};
        let currentKey = '';
        for (const rawLine of stanza.split('\n')) {
          if (/^[A-Za-z0-9-]+:/.test(rawLine)) {
            const idx = rawLine.indexOf(':');
            currentKey = rawLine.slice(0, idx);
            fields[currentKey] = rawLine.slice(idx + 1).trim();
          } else if (currentKey && rawLine.startsWith(' ')) {
            fields[currentKey] = `${fields[currentKey]} ${rawLine.trim()}`.trim();
          }
        }
        const installed = await readInstalledVersion(distro, packageName);
        const info: LinuxPackageInfo = {
          name: fields.Package || packageName,
          version: fields.Version || 'unknown',
          description: fields.Description || fields['Description-en'] || '',
          section: fields.Section,
          maintainer: fields.Maintainer,
          homepage: fields.Homepage,
          depends: fields.Depends,
          installedSizeKb: fields['Installed-Size'] ? Number(fields['Installed-Size']) : undefined,
          architecture: fields.Architecture,
          installed: installed.ok && installed.installed,
          installedVersion: installed.ok ? installed.version : undefined,
        };
        return { ...base, ok: true, exitCode: 0, info };
      }

      case 'list_installed': {
        const result = await runInDistro(distro, ['dpkg-query', '-W', `-f=${DPKG_FORMAT}`], {
          timeoutMs: QUERY_TIMEOUT_MS,
          maxOutputBytes: MAX_LIST_OUTPUT_BYTES,
        });
        // dpkg-query exits 1 when no packages match, but still prints discovered ones.
        if (!result.ok && !result.stdout.trim()) {
          return { ...base, ok: false, exitCode: result.exitCode, error: combinedError(result, 'dpkg-query failed') };
        }
        const installedPackages: LinuxInstalledPackage[] = [];
        for (const line of result.stdout.split('\n')) {
          if (installedPackages.length >= 4000) break;
          const parts = line.split('\t');
          if (parts.length < 4) continue;
          const [name, version, architecture, status] = parts;
          if (!name || !version || !/install ok installed/i.test(status)) continue;
          const summary = (parts[4] ?? '').trim();
          installedPackages.push({ name, version, architecture, summary: summary.slice(0, 300) });
        }
        return { ...base, ok: true, exitCode: 0, installedPackages, stdout: result.stderr.trim() || undefined };
      }

      case 'list_updates': {
        const result = await runInDistro(
          distro,
          ['apt-get', '-s', '-o', 'Debug::NoLocking=true', 'upgrade'],
          { timeoutMs: 30_000, maxOutputBytes: MAX_OUTPUT_BYTES },
        );
        if (!result.ok) return { ...base, ok: false, exitCode: result.exitCode, error: combinedError(result, 'Unable to list Ubuntu package updates') };
        const updates: LinuxPackageUpdate[] = [];
        const seen = new Set<string>();
        const pattern = /^Inst\s+(\S+)\s+\[([^\]]+)\]\s+\(([^ )]+)/gm;
        let match: RegExpExecArray | null;
        while ((match = pattern.exec(result.stdout)) !== null && updates.length < MAX_RESULTS) {
          const [, name, currentVersion, candidateVersion] = match;
          if (!isValidPackageName(name) || seen.has(name)) continue;
          seen.add(name);
          updates.push({ name, currentVersion, candidateVersion });
        }
        return { ...base, ok: true, exitCode: 0, updates };
      }

      case 'list_sources': {
        // Fixed inspection script: list configured APT repositories without
        // modifying anything. Only files under /etc/apt are reported.
        const script = [
          'for f in /etc/apt/sources.list /etc/apt/sources.list.d/*.list /etc/apt/sources.list.d/*.sources; do',
          '  [ -f "$f" ] || continue',
          '  printf "FILE\\t%s\\n" "$f"',
          '  while IFS= read -r line || [ -n "$line" ]; do',
          '    case "$line" in \\#*) continue ;; esac',
          '    [ -n "$line" ] || continue',
          '    printf "LINE\\t%s\\n" "$line"',
          '  done < "$f"',
          'done',
        ].join('\n');
        const result = await runInDistro(distro, ['sh', '-lc', script], {
          timeoutMs: QUERY_TIMEOUT_MS,
          maxOutputBytes: MAX_APT_OUTPUT_BYTES,
        });
        if (!result.ok) {
          return { ...base, ok: false, exitCode: result.exitCode, error: combinedError(result, 'Unable to read APT sources') };
        }
        const aptSources: LinuxAptSource[] = [];
        let currentFile = '';
        for (const raw of result.stdout.split(/\r?\n/)) {
          if (raw.startsWith('FILE\t')) {
            const file = raw.slice(5).trim();
            currentFile = file.startsWith('/etc/apt/') ? file.slice(0, 300) : '';
            continue;
          }
          if (raw.startsWith('LINE\t') && currentFile) {
            const line = raw.slice(5).trim().slice(0, 500);
            if (line) aptSources.push({ file: currentFile, line });
            if (aptSources.length >= 200) break;
          }
        }
        return { ...base, ok: true, exitCode: 0, aptSources };
      }

      case 'storage_info': {
        // Fixed inspection script: disk usage for / and the APT download cache.
        const script =
          'df -B1 -P / 2>/dev/null | tail -n 1; ' +
          'du -sb /var/cache/apt/archives 2>/dev/null || printf "0\\n"';
        const result = await runInDistro(distro, ['sh', '-lc', script], {
          timeoutMs: QUERY_TIMEOUT_MS,
        });
        if (!result.ok) return { ...base, ok: false, exitCode: result.exitCode, error: combinedError(result, 'Unable to read Linux storage usage') };
        const lines = result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
        const dfParts = (lines[0] ?? '').split(/\s+/);
        const diskTotalBytes = Number(dfParts[1]);
        const diskUsedBytes = Number(dfParts[2]);
        const diskAvailableBytes = Number(dfParts[3]);
        const aptCacheBytes = Number((lines[1] ?? '').split(/\s+/)[0]);
        if (![diskTotalBytes, diskUsedBytes, diskAvailableBytes].every((value) => Number.isFinite(value) && value >= 0)) {
          return { ...base, ok: false, error: 'Unable to parse Linux disk usage from df output' };
        }
        return {
          ...base,
          ok: true,
          exitCode: 0,
          storage: {
            diskTotalBytes,
            diskUsedBytes,
            diskAvailableBytes,
            aptCacheBytes: Number.isFinite(aptCacheBytes) && aptCacheBytes >= 0 ? aptCacheBytes : 0,
          },
        };
      }

      case 'install':
      case 'upgrade':
      case 'remove':
      case 'update_index':
      case 'clean_cache': {
        const packageName = payload.packageName;
        const requiresPackage = action === 'install' || action === 'upgrade' || action === 'remove';
        if (requiresPackage) {
          if (!isValidPackageName(packageName)) return { ...base, ok: false, error: 'Invalid package name' };
        }

        const aptArgs =
          action === 'install'
            ? ['install', '-y', '--no-install-recommends', packageName as string]
            : action === 'upgrade'
              ? ['install', '-y', '--only-upgrade', packageName as string]
              : action === 'remove'
                ? ['remove', '-y', packageName as string]
                : action === 'clean_cache'
                  ? ['clean']
                  : ['update'];

        const result = await runPrivilegedApt(distro, aptArgs, payload.password);
        if (!result.ok) {
          return {
            ...base,
            ok: false,
            exitCode: result.exitCode,
            stdout: result.stdout.trim() ? result.stdout : undefined,
            stderr: result.stderr.trim() ? result.stderr : undefined,
            error: result.error,
            authRequired: result.authRequired,
            cancelled: result.cancelled,
            code: result.code,
          };
        }

        if (action === 'install' || action === 'upgrade') {
          const verified = await readInstalledVersion(distro, packageName as string);
          if (!verified.ok) {
            return {
              ...base,
              ok: false,
              exitCode: result.exitCode,
              stdout: result.stdout,
              stderr: result.stderr,
              error: `apt-get finished but dpkg verification failed: ${verified.error ?? 'unknown error'}`,
            };
          }
          if (!verified.installed) {
            return {
              ...base,
              ok: false,
              exitCode: result.exitCode,
              stdout: result.stdout,
              stderr: result.stderr,
              error: `apt-get completed but dpkg does not report ${packageName} as installed`,
            };
          }
          return {
            ...base,
            ok: true,
            exitCode: result.exitCode,
            stdout: result.stdout,
            stderr: result.stderr,
            installed: true,
            installedVersion: verified.version,
          };
        }
        if (action === 'remove') {
          const verified = await readInstalledVersion(distro, packageName as string);
          if (!verified.ok) {
            return {
              ...base,
              ok: false,
              exitCode: result.exitCode,
              stdout: result.stdout,
              stderr: result.stderr,
              error: `apt-get finished but dpkg verification failed: ${verified.error ?? 'unknown error'}`,
            };
          }
          if (verified.installed) {
            return {
              ...base,
              ok: false,
              exitCode: result.exitCode,
              stdout: result.stdout,
              stderr: result.stderr,
              installed: true,
              error: `apt-get completed but dpkg still reports ${packageName} as installed`,
            };
          }
          return {
            ...base,
            ok: true,
            exitCode: result.exitCode,
            stdout: result.stdout,
            stderr: result.stderr,
            installed: false,
          };
        }
        return {
          ...base,
          ok: true,
          exitCode: result.exitCode,
          stdout: result.stdout,
          stderr: result.stderr,
        };
      }

      case 'resolve': {
        const packageName = payload.packageName;
        if (!isValidPackageName(packageName)) return { ...base, ok: false, error: 'Invalid package name' };
        const result = await resolveExecutables(distro, packageName);
        if (!result.ok) return { ...base, ok: false, error: result.error };
        return { ...base, ok: true, resolved: result.resolved };
      }

      case 'launch_gui': {
        const packageName = payload.packageName;
        if (!isValidPackageName(packageName)) return { ...base, ok: false, error: 'Invalid package name' };
        const resolved = await resolveExecutables(distro, packageName);
        if (!resolved.ok || !resolved.resolved) {
          return { ...base, ok: false, error: resolved.error ?? 'Unable to resolve application' };
        }
        if (!resolved.resolved.guiSupported || !resolved.resolved.desktopId) {
          return { ...base, ok: false, error: `${packageName} does not provide a graphical desktop entry` };
        }
        const desktopId = resolved.resolved.desktopId;
        if (!DESKTOP_ID_PATTERN.test(desktopId)) {
          return { ...base, ok: false, error: 'Desktop entry id failed validation', code: 'invalid' };
        }
        if (!resolved.resolved.wslgAvailable) {
          return { ...base, ok: false, error: 'WSLg is not available for this Ubuntu distribution', code: 'wslg_unavailable' };
        }
        // Parse the desktop entry's Exec argv and spawn it directly through
        // wsl.exe --exec so the companion can observe the read-only real
        // process lifetime and exit status (see linuxGui.ts).
        const launched = await launchWslDesktopEntry(distro, desktopId, { packageName });
        if (!launched.ok || !launched.launch) {
          return {
            ...base,
            ok: false,
            desktopId,
            launch: launched.launch,
            error: launched.error ?? 'Failed to launch GUI application through WSLg',
            code: launched.code ?? 'failed',
          };
        }
        return {
          ...base,
          ok: true,
          exitCode: 0,
          desktopId,
          launchId: launched.launch.launchId,
          launch: launched.launch,
        };
      }

      default:
        return { ...base, ok: false, error: `Unsupported Linux package action: ${String(action)}` };
    }
  } catch (error) {
    return {
      ...base,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function handleLinuxPackageRequest(
  payload: LinuxPackageRequestPayload,
  operationRequestId?: string,
): Promise<LinuxPackageResponse> {
  const controller = operationRequestId ? new AbortController() : undefined;
  if (operationRequestId && controller) {
    activeOperations.set(operationRequestId, controller);
  }
  const isPrivileged = PRIVILEGED_ACTIONS.includes(payload.action);
  if (isPrivileged) {
    // Keep backwards-compatible validation order: malformed distro/package or
    // password input is rejected before requiring a request id.
    if (!isValidDistroName(payload.distro)) {
      return { action: payload.action, distro: payload.distro, ok: false, error: 'Invalid distribution name' };
    }
    if (payload.action !== 'update_index' && payload.action !== 'clean_cache') {
      if (!isValidPackageName(payload.packageName)) {
        return { action: payload.action, distro: payload.distro, ok: false, error: 'Invalid package name' };
      }
    }
    if (payload.password !== undefined && !isValidPassword(payload.password)) {
      return { action: payload.action, distro: payload.distro, ok: false, error: 'Invalid password format' };
    }
  }
  if (isPrivileged && !controller) {
    return {
      action: payload.action,
      distro: payload.distro,
      ok: false,
      code: 'invalid',
      error: 'Package change requests must include a request id',
    };
  }
  if (isPrivileged && activeChangesByDistro.has(payload.distro)) {
    if (operationRequestId) activeOperations.delete(operationRequestId);
    return {
      action: payload.action,
      distro: payload.distro,
      ok: false,
      code: 'lock_busy',
      error: `Another APT operation is already running in ${payload.distro}; wait for it to finish`,
    };
  }
  if (isPrivileged && operationRequestId) {
    activeChangesByDistro.set(payload.distro, operationRequestId);
  }
  try {
    const response = await operationContext.run(
      { requestId: operationRequestId, signal: controller?.signal },
      () => handleLinuxPackageRequestInner(payload),
    );
    if (controller?.signal.aborted && !response.ok) {
      return { ...response, cancelled: true, code: response.code ?? 'cancelled' };
    }
    return response;
  } finally {
    if (operationRequestId) activeOperations.delete(operationRequestId);
    if (isPrivileged && operationRequestId && activeChangesByDistro.get(payload.distro) === operationRequestId) {
      activeChangesByDistro.delete(payload.distro);
    }
  }
}

export const LINUX_PACKAGE_ACTIONS: readonly LinuxPackageAction[] = [
  'system_info',
  'search',
  'info',
  'list_installed',
  'list_updates',
  'install',
  'remove',
  'upgrade',
  'update_index',
  'clean_cache',
  'storage_info',
  'list_sources',
  'resolve',
  'launch_gui',
  'check_sudo',
];
