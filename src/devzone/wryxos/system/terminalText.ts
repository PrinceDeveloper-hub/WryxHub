//! Pure text helpers for Wryxterm's Linux (WSL PTY) tabs.
//!
//! Kept DOM-free so they can be unit-tested with `node:test` via
//! `src/utils/*.test.ts`.

/** Strip ANSI/VT escape sequences from PTY output for the line-oriented view. */
export function stripAnsi(input: string): string {
  return input
    // OSC sequences (e.g. window title) terminated by BEL or ST
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, '')
    // CSI sequences
    .replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '')
    // Charset / single-character escapes
    .replace(/\u001b[()][0-9A-Za-z]/g, '')
    .replace(/\u001b[@-Z\\-_]/g, '')
    .replace(/\r/g, '');
}

/** Format a duration as H:MM:SS, clamping negative values to zero. */
export function formatElapsed(ms: number): string {
  const totalSeconds = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Format a WryxFS path relative to /home/wryx for compact prompts. */
export function formatShortCwd(fullPath: string): string {
  if (fullPath === '/home/wryx') return '~';
  if (fullPath.startsWith('/home/wryx/')) return '~/' + fullPath.slice('/home/wryx/'.length);
  return fullPath;
}
