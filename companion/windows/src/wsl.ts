//! WryxBridge WSL Integration
//!
//! Discovers WSL distributions and opens real shell sessions through wsl.exe.
//! When the optional `node-pty` package is installed a genuine PTY is used;
//! otherwise sessions run over stdio pipes and are honestly reported as
//! non-PTY (line-oriented, no job control / TUI support).
//!
//! No shell strings are ever interpolated: wsl.exe is invoked with argument
//! arrays, distribution names are validated against a strict pattern, and the
//! shell name is restricted to an allowlist.

import { spawn, ChildProcess } from 'child_process';
import { WslDistro } from './types';

const WSL_EXECUTABLE = 'wsl.exe';
const WSL_COMMAND_TIMEOUT_MS = 8000;
const MAX_OUTPUT_BYTES = 1024 * 1024;
const DISTRO_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const ALLOWED_SHELLS = ['bash', 'zsh', 'sh', 'fish'];

export interface WslCommandResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  error?: string;
  cancelled?: boolean;
}

export interface WslListResult {
  available: boolean;
  distros: WslDistro[];
  error?: string;
}

export interface WslProbeResult {
  reachable: boolean;
  distro: string;
  kernel?: string;
  home?: string;
  shell?: string;
  error?: string;
}

export interface PtySessionCallbacks {
  onData: (data: string) => void;
  onExit: (exitCode: number | null, signal: string | null) => void;
}

export interface CreatePtyOptions {
  distro: string;
  shell?: string;
  cols?: number;
  rows?: number;
  callbacks: PtySessionCallbacks;
}

export interface PtySessionHandle {
  id: string;
  distro: string;
  shell: string;
  pty: boolean;
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: () => void;
}

export type CreatePtyResult =
  | { ok: true; handle: PtySessionHandle }
  | { ok: false; error: string };

/** Decode wsl.exe output, which is UTF-16LE on Windows (often without BOM). */
export function decodeWslOutput(input: Buffer | string): string {
  let text: string;
  if (typeof input === 'string') {
    text = input;
  } else if (input.length >= 2 && input[0] === 0xff && input[1] === 0xfe) {
    text = input.subarray(2).toString('utf16le');
  } else if (input.length >= 2 && input[0] !== 0x00 && input[1] === 0x00) {
    text = input.toString('utf16le');
  } else {
    text = input.toString('utf8');
  }
  return text.replace(/^\uFEFF/, '').replace(/\r/g, '');
}

export function isValidDistroName(name: string): boolean {
  return typeof name === 'string' && DISTRO_NAME_PATTERN.test(name);
}

export function isAllowedShell(shell: string): boolean {
  return ALLOWED_SHELLS.includes(shell);
}

export function normalizeShell(shell?: string): string {
  return shell && isAllowedShell(shell) ? shell : 'bash';
}

function clampDimension(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Parse `wsl.exe --list --verbose` output. Handles localized state names. */
export function parseWslListVerbose(output: string): WslDistro[] {
  const distros: WslDistro[] = [];
  for (const rawLine of output.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^(\*)?\s*(\S+)\s+(\S+)\s+(\d+)\s*$/);
    if (!match) continue;
    const [, star, name, rawState, versionText] = match;
    const stateText = rawState.toLowerCase();
    let state: WslDistro['state'] = 'unknown';
    if (stateText.includes('running')) state = 'running';
    else if (stateText.includes('stopped')) state = 'stopped';
    else if (stateText.includes('installing')) state = 'installing';
    distros.push({
      name,
      state,
      version: Number(versionText),
      isDefault: Boolean(star),
    });
  }
  return distros;
}

export interface WslCommandOptions {
  timeoutMs?: number;
  maxOutputBytes?: number;
  /** Optional stdin payload (used for sudo -S prompts; never logged by callers). */
  input?: string;
  /** Abort signal used to cancel long-running commands (APT changes, transfers). */
  signal?: AbortSignal;
  /** Invoked once with the spawned child process, allowing tracked cancellation. */
  onSpawn?: (child: ChildProcess) => void;
}

/**
 * Run wsl.exe with an argument array (no shell interpolation) and capture
 * bounded stdout/stderr plus the exit code.
 */
export function runWslCommand(args: string[], options: WslCommandOptions = {}): Promise<WslCommandResult & { exitCode: number | null }> {
  const timeoutMs = options.timeoutMs ?? WSL_COMMAND_TIMEOUT_MS;
  const maxOutputBytes = options.maxOutputBytes ?? MAX_OUTPUT_BYTES;
  return new Promise((resolve) => {
    let stdout = Buffer.alloc(0);
    let stderr = Buffer.alloc(0);
    let settled = false;
    let cancelled = false;
    let child: ChildProcess;

    const finish = (result: WslCommandResult & { exitCode: number | null }): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (options.signal) options.signal.removeEventListener('abort', onAbort);
      resolve(result);
    };

    const onAbort = (): void => {
      cancelled = true;
      try {
        child?.kill();
      } catch {
        // Ignore kill failures.
      }
      finish({
        ok: false,
        stdout: decodeWslOutput(stdout),
        stderr: decodeWslOutput(stderr),
        exitCode: null,
        error: 'Operation cancelled',
        cancelled: true,
      });
    };
    if (options.signal?.aborted) {
      resolve({ ok: false, stdout: '', stderr: '', exitCode: null, error: 'Operation cancelled', cancelled: true });
      return;
    }

    try {
      child = spawn(WSL_EXECUTABLE, args, {
        windowsHide: true,
        stdio: [options.input !== undefined ? 'pipe' : 'ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      resolve({
        ok: false,
        stdout: '',
        stderr: '',
        exitCode: null,
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }

    if (options.signal) options.signal.addEventListener('abort', onAbort, { once: true });
    try {
      options.onSpawn?.(child);
    } catch {
      // Observer callbacks must never break the command.
    }
    if (options.input !== undefined) {
      try {
        child.stdin?.end(options.input);
      } catch {
        // Process may already have exited.
      }
    }

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Ignore kill failures.
      }
      finish({
        ok: false,
        stdout: decodeWslOutput(stdout),
        stderr: decodeWslOutput(stderr),
        exitCode: null,
        error: `WSL command timed out after ${timeoutMs}ms`,
      });
    }, timeoutMs);

    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < maxOutputBytes) stdout = Buffer.concat([stdout, chunk]);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < maxOutputBytes) stderr = Buffer.concat([stderr, chunk]);
    });

    child.on('error', (error: NodeJS.ErrnoException) => {
      finish({
        ok: false,
        stdout: decodeWslOutput(stdout),
        stderr: decodeWslOutput(stderr),
        exitCode: null,
        error:
          error.code === 'ENOENT'
            ? 'WSL is not installed or wsl.exe is not on PATH'
            : error.message,
      });
    });

    child.on('close', (code, signal) => {
      if (cancelled) return;
      const out = decodeWslOutput(stdout);
      const err = decodeWslOutput(stderr);
      if (code === 0) {
        finish({ ok: true, stdout: out, stderr: err, exitCode: 0 });
      } else {
        finish({
          ok: false,
          stdout: out,
          stderr: err,
          exitCode: code,
          error: err.trim() || out.trim() || `wsl.exe exited with code ${code}${signal ? ` (${signal})` : ''}`,
        });
      }
    });
  });
}

function runWsl(args: string[], timeoutMs = WSL_COMMAND_TIMEOUT_MS): Promise<WslCommandResult> {
  return runWslCommand(args, { timeoutMs });
}

export async function listWslDistros(): Promise<WslListResult> {
  const result = await runWsl(['--list', '--verbose']);
  const combined = `${result.stdout} ${result.stderr} ${result.error ?? ''}`;
  if (/no installed distributions/i.test(combined)) {
    return { available: true, distros: [] };
  }
  if (!result.ok) {
    return { available: false, distros: [], error: result.error ?? 'Failed to query WSL distributions' };
  }
  return { available: true, distros: parseWslListVerbose(result.stdout) };
}

export async function probeWslDistro(distro: string): Promise<WslProbeResult> {
  if (!isValidDistroName(distro)) {
    return { reachable: false, distro, error: 'Invalid distribution name' };
  }

  const script =
    'printf "WRYX_KERNEL=%s\\n" "$(uname -sr)"; ' +
    'printf "WRYX_HOME=%s\\n" "$HOME"; ' +
    'printf "WRYX_SHELL=%s\\n" "${SHELL:-}"';

  // `--exec` avoids the default Linux shell expanding `$()`/`$VAR` before sh runs the script.
  // A stopped WSL distribution can take several seconds to cold-boot.
  const result = await runWsl(['-d', distro, '--exec', 'sh', '-lc', script], 20000);
  if (!result.ok) {
    return { reachable: false, distro, error: result.error ?? 'Distribution is not reachable' };
  }

  const readField = (key: string): string | undefined => {
    const line = result.stdout.split('\n').find((entry) => entry.startsWith(`${key}=`));
    const value = line ? line.slice(key.length + 1).trim() : '';
    return value || undefined;
  };

  return {
    reachable: true,
    distro,
    kernel: readField('WRYX_KERNEL'),
    home: readField('WRYX_HOME'),
    shell: readField('WRYX_SHELL'),
  };
}

type NodePtyModule = {
  spawn: (file: string, args: string[], options: Record<string, unknown>) => any;
};

let nodePtyCache: NodePtyModule | null | undefined;

function loadNodePty(): NodePtyModule | null {
  if (nodePtyCache !== undefined) return nodePtyCache;
  try {
    // Optional dependency: only used when the user installed node-pty.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const loaded = require('node-pty') as NodePtyModule;
    nodePtyCache = loaded && typeof loaded.spawn === 'function' ? loaded : null;
  } catch {
    nodePtyCache = null;
  }
  return nodePtyCache;
}

/** True when the optional node-pty native module is available. */
export function hasNativePty(): boolean {
  return loadNodePty() !== null;
}

export function createPtySession(options: CreatePtyOptions): CreatePtyResult {
  const { distro, callbacks } = options;
  if (!isValidDistroName(distro)) {
    return { ok: false, error: 'Invalid distribution name' };
  }

  const shell = normalizeShell(options.shell);
  const cols = clampDimension(options.cols, 80, 20, 400);
  const rows = clampDimension(options.rows, 24, 5, 200);
  const id = `pty-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  // `--exec` starts the allowlisted shell directly instead of wrapping it in the default shell.
  const args = ['-d', distro, '--exec', shell, '-il'];

  const nodePty = loadNodePty();
  if (nodePty) {
    try {
      const ptyProcess = nodePty.spawn(WSL_EXECUTABLE, args, {
        name: 'xterm-256color',
        cols,
        rows,
        env: { ...process.env, TERM: 'xterm-256color' },
      });
      let exited = false;
      ptyProcess.onData((data: string) => callbacks.onData(data));
      ptyProcess.onExit(({ exitCode, signal }: { exitCode?: number; signal?: number }) => {
        if (exited) return;
        exited = true;
        callbacks.onExit(exitCode ?? null, signal !== undefined ? String(signal) : null);
      });

      return {
        ok: true,
        handle: {
          id,
          distro,
          shell,
          pty: true,
          write: (data: string) => {
            try {
              ptyProcess.write(data);
            } catch {
              // Session may have exited.
            }
          },
          resize: (nextCols: number, nextRows: number) => {
            try {
              ptyProcess.resize(
                clampDimension(nextCols, cols, 20, 400),
                clampDimension(nextRows, rows, 5, 200),
              );
            } catch {
              // Resize is best-effort.
            }
          },
          kill: () => {
            try {
              ptyProcess.kill();
            } catch {
              // Already exited.
            }
          },
        },
      };
    } catch {
      // Fall through to pipe mode if node-pty fails to spawn.
    }
  }

  let child: ChildProcess;
  try {
    child = spawn(WSL_EXECUTABLE, args, {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        TERM: 'xterm-256color',
        COLUMNS: String(cols),
        LINES: String(rows),
      },
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  let exited = false;
  const emitExit = (code: number | null, signal: string | null): void => {
    if (exited) return;
    exited = true;
    callbacks.onExit(code, signal);
  };

  child.stdout?.on('data', (chunk: Buffer) => callbacks.onData(chunk.toString('utf8')));
  child.stderr?.on('data', (chunk: Buffer) => callbacks.onData(chunk.toString('utf8')));
  child.on('error', (error: NodeJS.ErrnoException) => {
    const message =
      error.code === 'ENOENT'
        ? 'WSL is not installed or wsl.exe is not on PATH'
        : error.message;
    callbacks.onData(`\r\n[wryxbridge] ${message}\r\n`);
    emitExit(127, null);
  });
  child.on('close', (code, signal) => {
    emitExit(code, signal ? String(signal) : null);
  });

  return {
    ok: true,
    handle: {
      id,
      distro,
      shell,
      pty: false,
      write: (data: string) => {
        try {
          child.stdin?.write(data);
        } catch {
          // Session may have exited.
        }
      },
      resize: () => {
        // Without a PTY there is no terminal size negotiation.
      },
      kill: () => {
        try {
          child.kill();
        } catch {
          // Already exited.
        }
      },
    },
  };
}
