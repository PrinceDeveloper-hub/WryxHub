//! WryxBridge chunked, resumable, backpressured file transfers
//!
//! Downloads stream bytes out of a real WSL distribution in configurable chunks
//! with an acknowledgement window (backpressure). Uploads stream chunks into a
//! hidden `.wryx-upload-<id>.part` file in the destination directory, verify the
//! exact size and SHA-256, and atomically move into place without ever
//! overwriting an existing path. Temporary files and manifests are removed on
//! cancel/failure; interrupted uploads can be resumed by transfer id + offset.

import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import * as crypto from 'crypto';
import * as path from 'path';
import WebSocket from 'ws';
import { getConfig } from './config';
import { normalizeLinuxPath, type WslFsErrorCode } from './linuxSystem';
import { auditEvent } from './security';
import {
  isValidDistroName,
  runWslCommand,
} from './wsl';
import type {
  FileTransferErrorCode,
  FtDownloadAckMessage,
  FtDownloadCancelMessage,
  FtDownloadCompleteMessage,
  FtDownloadErrorMessage,
  FtDownloadStartRequest,
  FtDownloadStartResponse,
  FtUploadCancelRequest,
  FtUploadChunkRequest,
  FtUploadChunkResponse,
  FtUploadFinishRequest,
  FtUploadFinishResponse,
  FtUploadStartRequest,
  FtUploadStartResponse,
} from './types';

const MIN_CHUNK_BYTES = 64 * 1024;
const MAX_CHUNK_BYTES = 16 * 1024 * 1024;
const DEFAULT_CHUNK_BYTES = 2 * 1024 * 1024;
const DISK_RESERVE_BYTES = 8 * 1024 * 1024;
const UPLOAD_RESUME_TTL_MS = 60 * 60 * 1000;
const STAT_TIMEOUT_MS = 20_000;
const HASH_TIMEOUT_MS = 120_000;
const UPLOAD_FINISH_TIMEOUT_MS = 60_000;
const MAX_STDERR_BYTES = 8 * 1024;
const TRANSFER_ID_PATTERN = /^[a-f0-9]{32}$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/;

type SendFn = (ws: WebSocket, message: Record<string, unknown>) => void;

interface TransferBase {
  kind: 'download' | 'upload';
  transferId: string;
  owner: WebSocket;
  distro: string;
  filePath: string;
  createdAt: number;
}

interface DownloadRecord extends TransferBase {
  kind: 'download';
  size: number;
  chunkSize: number;
  startOffset: number;
  nextOffset: number;
  nextIndex: number;
  child: ChildProcessWithoutNullStreams;
  base64Carry: string;
  pending: Buffer;
  unackedBytes: number;
  ackedBytes: number;
  windowBytes: number;
  streamEnded: boolean;
  closedOk: boolean;
  cancelled: boolean;
  finalizing: boolean;
  paused: boolean;
  stderr: string;
  emittedBytes: number;
}

interface UploadRecord extends TransferBase {
  kind: 'upload';
  size: number;
  sha256: string;
  tempPath: string;
  manifestPath: string;
  child: ChildProcessWithoutNullStreams | null;
  writtenBytes: number;
  childClosed: boolean;
  childExitCode: number | null;
  childError?: string;
  stderr: string;
  ending: boolean;
  pendingWrite: boolean;
  cancelled: boolean;
}

type TransferRecord = DownloadRecord | UploadRecord;

const transfers = new Map<string, TransferRecord>();

function sendJson(ws: WebSocket, message: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function clampChunkSize(requested: unknown): number {
  const config = getConfig();
  const fallback = config.transferChunkSizeBytes ?? DEFAULT_CHUNK_BYTES;
  if (typeof requested !== 'number' || !Number.isFinite(requested)) {
    return Math.max(MIN_CHUNK_BYTES, Math.min(MAX_CHUNK_BYTES, fallback));
  }
  return Math.max(MIN_CHUNK_BYTES, Math.min(MAX_CHUNK_BYTES, Math.floor(requested)));
}

function maxTransferBytes(): number {
  return getConfig().maxTransferBytes ?? 4 * 1024 * 1024 * 1024;
}

function maxConcurrentTransfers(): number {
  return Math.max(1, getConfig().maxConcurrentTransfers ?? 6);
}

function activeCountFor(ws: WebSocket): number {
  let count = 0;
  for (const record of transfers.values()) {
    if (record.owner === ws) count++;
  }
  return count;
}

function classifyWslError(stderr: string, stdout = '', error?: string): { code: FileTransferErrorCode; error: string } {
  const text = `${stderr}\n${stdout}\n${error ?? ''}`.trim();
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
    return { code: 'exists', error: 'Destination already exists' };
  }
  if (/No space left on device|ENOSPC/i.test(text)) {
    return { code: 'no_space', error: 'Not enough free space in the Ubuntu distribution' };
  }
  if (/Permission denied|Operation not permitted|Read-only file system|EACCES/i.test(text)) {
    return { code: 'permission_denied', error: text.slice(0, 500) || 'Permission denied' };
  }
  return { code: 'failed', error: text.slice(0, 800) || 'File transfer operation failed' };
}

function toWslErrorCode(code: WslFsErrorCode): FileTransferErrorCode {
  switch (code) {
    case 'invalid':
      return 'invalid';
    case 'not_found':
      return 'not_found';
    case 'permission_denied':
      return 'permission_denied';
    case 'exists':
      return 'exists';
    case 'too_large':
      return 'too_large';
    case 'not_directory':
      return 'not_directory';
    case 'is_directory':
      return 'is_directory';
    default:
      return 'failed';
  }
}

function baseArgs(distro: string): string[] {
  return ['-d', distro, '--exec', 'env', 'LC_ALL=C', 'LANG=C'];
}

function spawnExec(distro: string, argv: string[]): ChildProcessWithoutNullStreams {
  return spawn('wsl.exe', [...baseArgs(distro), ...argv], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

async function runScript(
  distro: string,
  script: string,
  args: string[],
  options: { timeoutMs?: number; input?: string; maxOutputBytes?: number } = {},
): Promise<{ ok: boolean; stdout: string; stderr: string; exitCode: number | null; error?: string }> {
  const result = await runWslCommand(
    [...baseArgs(distro), 'sh', '-c', script, 'wryxft', ...args],
    {
      timeoutMs: options.timeoutMs ?? STAT_TIMEOUT_MS,
      input: options.input,
      maxOutputBytes: options.maxOutputBytes ?? 64 * 1024,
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

const STAT_SIZE_SCRIPT = [
  'p="$1"',
  'if [ ! -e "$p" ] && [ ! -L "$p" ]; then printf "ENOENT" >&2; exit 2; fi',
  'if [ ! -f "$p" ]; then printf "EISDIR" >&2; exit 2; fi',
  'stat -c %s -- "$p"',
].join('\n');

const EXISTS_SCRIPT = 'if [ -e "$1" ] || [ -L "$1" ]; then exit 0; else exit 1; fi';

const UPLOAD_PREPARE_SCRIPT = [
  'tmp="$1"; manifest="$2"',
  'if [ -e "$tmp" ] && [ ! -f "$tmp" ]; then printf "EISDIR" >&2; exit 2; fi',
  'cat > "$manifest" || exit 2',
].join('\n');

const UPLOAD_WRITE_NEW_SCRIPT = 'p="$1"; rm -f -- "$p" 2>/dev/null; cat > "$p"';

const UPLOAD_WRITE_RESUME_SCRIPT = [
  'p="$1"; off="$2"',
  'if [ ! -f "$p" ]; then printf "ENOENT" >&2; exit 2; fi',
  'sz=$(stat -c %s -- "$p") || exit 2',
  'if [ "$sz" -lt "$off" ]; then printf "ESIZE %s" "$sz" >&2; exit 3; fi',
  'if [ "$sz" -gt "$off" ]; then truncate -s "$off" -- "$p" || exit 2; fi',
  'cat >> "$p"',
].join('\n');

const UPLOAD_COMMIT_SCRIPT = [
  'tmp="$1"; dst="$2"; manifest="$3"',
  'if [ -e "$dst" ] || [ -L "$dst" ]; then printf "EEXIST" >&2; exit 17; fi',
  'mv -- "$tmp" "$dst" || exit 2',
  'rm -f -- "$manifest" 2>/dev/null || true',
].join('\n');

const UPLOAD_CLEANUP_SCRIPT = 'rm -f -- "$1" "$2" 2>/dev/null || true';

async function statSize(distro: string, target: string): Promise<{ ok: boolean; size?: number; code?: FileTransferErrorCode; error?: string }> {
  const result = await runScript(distro, STAT_SIZE_SCRIPT, [target], { timeoutMs: STAT_TIMEOUT_MS });
  if (!result.ok) {
    return { ok: false, ...classifyWslError(result.stderr, result.stdout, result.error) };
  }
  const size = Number(result.stdout.trim());
  if (!Number.isFinite(size) || size < 0) {
    return { ok: false, code: 'failed', error: 'Unable to parse file size' };
  }
  return { ok: true, size };
}

async function pathExists(distro: string, target: string): Promise<{ ok: boolean; exists?: boolean; error?: string; code?: FileTransferErrorCode }> {
  const result = await runScript(distro, EXISTS_SCRIPT, [target]);
  if (result.ok) return { ok: true, exists: true };
  if (result.exitCode === 1) return { ok: true, exists: false };
  return { ok: false, ...classifyWslError(result.stderr, result.stdout, result.error) };
}

async function directoryExists(distro: string, dir: string): Promise<{ ok: boolean; exists?: boolean; error?: string; code?: FileTransferErrorCode }> {
  const result = await runScript(distro, 'if [ -d "$1" ]; then exit 0; else exit 1; fi', [dir]);
  if (result.ok) return { ok: true, exists: true };
  if (result.exitCode === 1) return { ok: true, exists: false };
  return { ok: false, ...classifyWslError(result.stderr, result.stdout, result.error) };
}

export function hasSufficientDiskSpace(availableBytes: number, neededBytes: number): boolean {
  return Number.isFinite(availableBytes) && Number.isFinite(neededBytes) && availableBytes >= neededBytes + DISK_RESERVE_BYTES;
}

async function availableDiskBytes(distro: string, dir: string): Promise<{ ok: boolean; available?: number; error?: string; code?: FileTransferErrorCode }> {
  const result = await runWslCommand([...baseArgs(distro), 'df', '-Pk', '--', dir], {
    timeoutMs: STAT_TIMEOUT_MS,
    maxOutputBytes: 16 * 1024,
  });
  if (!result.ok) return { ok: false, ...classifyWslError(result.stderr, result.stdout, result.error) };
  const lines = result.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
  const parts = (lines[lines.length - 1] ?? '').split(/\s+/);
  const availKb = Number(parts[3]);
  if (!Number.isFinite(availKb) || availKb < 0) {
    return { ok: false, code: 'failed', error: 'Unable to read free space from df output' };
  }
  return { ok: true, available: availKb * 1024 };
}

async function sha256InDistro(distro: string, target: string): Promise<{ ok: boolean; sha256?: string; error?: string }> {
  const result = await runWslCommand([...baseArgs(distro), 'sha256sum', '--', target], {
    timeoutMs: HASH_TIMEOUT_MS,
    maxOutputBytes: 4 * 1024,
  });
  if (!result.ok) return { ok: false, error: classifyWslError(result.stderr, result.stdout, result.error).error };
  const match = result.stdout.trim().match(/^([a-f0-9]{64})\b/i);
  if (!match) return { ok: false, error: 'Unable to parse sha256sum output' };
  return { ok: true, sha256: match[1].toLowerCase() };
}

async function cleanupUploadFiles(distro: string, tempPath: string, manifestPath: string): Promise<void> {
  await runScript(distro, UPLOAD_CLEANUP_SCRIPT, [tempPath, manifestPath], { timeoutMs: STAT_TIMEOUT_MS }).catch(() => undefined);
}

function releaseTransfer(record: TransferRecord): void {
  transfers.delete(record.transferId);
}

function killChild(child: ChildProcessWithoutNullStreams | null): void {
  if (!child) return;
  try {
    child.kill();
  } catch {
    // Process may already have exited.
  }
}

/* -------------------------------------------------------------------------- */
/* Downloads                                                                  */
/* -------------------------------------------------------------------------- */

const DOWNLOAD_SCRIPT = [
  'p="$1"; off="$2"',
  'if [ ! -e "$p" ] && [ ! -L "$p" ]; then printf "ENOENT" >&2; exit 2; fi',
  'if [ ! -f "$p" ]; then printf "EISDIR" >&2; exit 2; fi',
  'if [ "$off" -gt 0 ]; then tail -c +"$((off + 1))" -- "$p" | base64 -w 0; else base64 -w 0 -- "$p"; fi',
].join('\n');

function sendDownloadError(ws: WebSocket, record: DownloadRecord, code: FileTransferErrorCode, error: string): void {
  const message: FtDownloadErrorMessage = {
    type: 'ft_download_error',
    transferId: record.transferId,
    error,
    code,
  };
  sendJson(ws, message as unknown as Record<string, unknown>);
}

function pauseDownloadStream(record: DownloadRecord): void {
  if (record.paused || record.streamEnded) return;
  record.paused = true;
  try {
    record.child.stdout.pause();
  } catch {
    // Stream may already be closed.
  }
}

function resumeDownloadStream(record: DownloadRecord): void {
  if (!record.paused || record.streamEnded) return;
  record.paused = false;
  try {
    record.child.stdout.resume();
  } catch {
    // Stream may already be closed.
  }
}

function decodeBase64Chunk(record: DownloadRecord, data: Buffer): boolean {
  const text = data.toString('ascii').replace(/\s+/g, '');
  if (!text) return true;
  record.base64Carry += text;
  const usable = Math.floor(record.base64Carry.length / 4) * 4;
  if (usable <= 0) return true;
  const block = record.base64Carry.slice(0, usable);
  record.base64Carry = record.base64Carry.slice(usable);
  if (!BASE64_PATTERN.test(block)) return false;
  const decoded = Buffer.from(block, 'base64');
  if (decoded.length > 0) {
    record.pending = record.pending.length === 0 ? decoded : Buffer.concat([record.pending, decoded]);
  }
  return true;
}

async function finalizeDownload(record: DownloadRecord): Promise<void> {
  if (record.finalizing || record.cancelled || !transfers.has(record.transferId)) return;
  record.finalizing = true;
  const expected = record.size - record.startOffset;
  if (record.emittedBytes !== expected) {
    sendDownloadError(
      record.owner,
      record,
      'integrity',
      `Download byte count mismatch (sent ${record.emittedBytes} of ${expected} bytes)`,
    );
    releaseTransfer(record);
    return;
  }
  const hash = await sha256InDistro(record.distro, record.filePath);
  if (!transfers.has(record.transferId) || record.cancelled) return;
  if (!hash.ok || !hash.sha256) {
    sendDownloadError(record.owner, record, 'failed', hash.error ?? 'Unable to hash source file');
    releaseTransfer(record);
    return;
  }
  const complete: FtDownloadCompleteMessage = {
    type: 'ft_download_complete',
    transferId: record.transferId,
    size: record.size,
    sha256: hash.sha256,
  };
  sendJson(record.owner, complete as unknown as Record<string, unknown>);
  releaseTransfer(record);
  auditEvent('transfer_download', 'allowed', {
    transferId: record.transferId,
    distro: record.distro,
    size: record.size,
    startOffset: record.startOffset,
  });
}

function pumpDownload(record: DownloadRecord): void {
  if (record.cancelled || !transfers.has(record.transferId)) return;
  while (true) {
    if (record.unackedBytes >= record.windowBytes) {
      pauseDownloadStream(record);
      return;
    }
    const remaining = record.pending.length;
    if (!record.streamEnded && remaining < record.chunkSize) return;
    if (record.streamEnded && remaining === 0) {
      if (record.closedOk && record.unackedBytes === 0) {
        void finalizeDownload(record);
      }
      return;
    }
    const length = Math.min(record.chunkSize, remaining);
    const chunk = record.pending.subarray(0, length);
    record.pending = record.pending.subarray(length);
    const chunkOffset = record.nextOffset;
    const index = record.nextIndex++;
    record.nextOffset += length;
    record.unackedBytes += length;
    record.emittedBytes += length;
    sendJson(record.owner, {
      type: 'ft_download_chunk',
      transferId: record.transferId,
      index,
      offset: chunkOffset,
      length,
      data: chunk.toString('base64'),
    });
  }
}

async function handleDownloadStart(
  ws: WebSocket,
  message: FtDownloadStartRequest,
  send: SendFn,
): Promise<void> {
  const requestId = message.requestId;
  const base: Pick<FtDownloadStartResponse, 'type' | 'requestId' | 'ok' | 'distro' | 'path'> = {
    type: 'ft_download_start_response',
    requestId,
    ok: false,
    distro: String(message.distro ?? ''),
    path: String(message.path ?? ''),
  };
  const reject = (code: FileTransferErrorCode, error: string): void => {
    const response: FtDownloadStartResponse = { ...base, ok: false, code, error };
    send(ws, response as unknown as Record<string, unknown>);
  };

  if (!isValidDistroName(message.distro)) return reject('invalid', 'Invalid distribution name');
  const target = normalizeLinuxPath(message.path);
  if (!target) return reject('invalid', 'Path must be a clean absolute Linux path without traversal segments');
  if (transfers.size >= maxConcurrentTransfers()) return reject('busy', 'Too many concurrent file transfers');
  if (activeCountFor(ws) >= maxConcurrentTransfers()) return reject('busy', 'Too many concurrent file transfers for this client');

  try {
    const stat = await statSize(message.distro, target);
    if (!stat.ok || stat.size === undefined) return reject(stat.code ?? 'failed', stat.error ?? 'Unable to stat file');
    const limit = maxTransferBytes();
    if (stat.size > limit) return reject('too_large', `File exceeds the configured transfer limit (${limit} bytes)`);
    const chunkSize = clampChunkSize(message.chunkSize);
    const offset = message.offset === undefined ? 0 : message.offset;
    if (!Number.isInteger(offset) || offset < 0 || offset > stat.size) {
      return reject('invalid', 'Invalid resume offset');
    }

    // Re-check concurrency after await in case another transfer started.
    if (transfers.size >= maxConcurrentTransfers()) return reject('busy', 'Too many concurrent file transfers');

    const transferId = crypto.randomBytes(16).toString('hex');
    const child = spawnExec(message.distro, ['sh', '-c', DOWNLOAD_SCRIPT, 'wryxft', target, String(offset)]);
    const record: DownloadRecord = {
      kind: 'download',
      transferId,
      owner: ws,
      distro: message.distro,
      filePath: target,
      createdAt: Date.now(),
      size: stat.size,
      chunkSize,
      startOffset: offset,
      nextOffset: offset,
      nextIndex: 0,
      child,
      base64Carry: '',
      pending: Buffer.alloc(0),
      unackedBytes: 0,
      ackedBytes: 0,
      windowBytes: Math.max(chunkSize * 4, 8 * 1024 * 1024),
      streamEnded: false,
      closedOk: false,
      cancelled: false,
      finalizing: false,
      paused: false,
      stderr: '',
      emittedBytes: 0,
    };
    transfers.set(transferId, record);

    const response: FtDownloadStartResponse = {
      type: 'ft_download_start_response',
      requestId,
      ok: true,
      distro: message.distro,
      path: target,
      transferId,
      size: stat.size,
      chunkSize,
      offset,
    };
    send(ws, response as unknown as Record<string, unknown>);
    auditEvent('transfer_download_start', 'allowed', {
      transferId,
      distro: message.distro,
      path: target,
      offset,
      size: stat.size,
    });

    child.stdout.on('data', (data: Buffer) => {
      if (record.cancelled || record.finalizing) return;
      if (!decodeBase64Chunk(record, data)) {
        record.cancelled = true;
        sendDownloadError(ws, record, 'integrity', 'Corrupt base64 stream from WSL');
        killChild(child);
        releaseTransfer(record);
        return;
      }
      pumpDownload(record);
    });
    child.stdout.on('end', () => {
      if (record.cancelled) return;
      if (record.base64Carry.length > 0) {
        // A non-empty remainder means the stream was truncated mid-base64 block.
        if (!/^[=A-Za-z0-9+/]+$/.test(record.base64Carry)) {
          record.cancelled = true;
          sendDownloadError(ws, record, 'integrity', 'Truncated base64 stream from WSL');
          killChild(child);
          releaseTransfer(record);
          return;
        }
        // Padding-only or short final block: decode best effort.
        try {
          const tail = Buffer.from(record.base64Carry, 'base64');
          if (tail.length > 0) record.pending = Buffer.concat([record.pending, tail]);
        } catch {
          // Ignore malformed tail; total size check below catches truncation.
        }
        record.base64Carry = '';
      }
      record.streamEnded = true;
      pumpDownload(record);
    });
    child.stderr.on('data', (data: Buffer) => {
      if (record.stderr.length < MAX_STDERR_BYTES) {
        record.stderr += data.toString('utf8').slice(0, MAX_STDERR_BYTES - record.stderr.length);
      }
    });
    child.on('error', (error) => {
      if (record.cancelled) return;
      record.cancelled = true;
      const classified = classifyWslError('', '', error.message);
      sendDownloadError(ws, record, classified.code, classified.error);
      releaseTransfer(record);
    });
    child.on('close', (code, signal) => {
      if (record.cancelled) return;
      if (code !== 0) {
        record.cancelled = true;
        const classified = classifyWslError(record.stderr, '', `wsl.exe exited with code ${code}${signal ? ` (${signal})` : ''}`);
        sendDownloadError(ws, record, classified.code, classified.error);
        releaseTransfer(record);
        return;
      }
      record.closedOk = true;
      // If stdout 'end' already fired, streamEnded is true; pump drains.
      if (record.streamEnded) pumpDownload(record);
    });
  } catch (error) {
    reject('failed', error instanceof Error ? error.message : String(error));
  }
}

function handleDownloadAck(ws: WebSocket, message: FtDownloadAckMessage): void {
  const record = transfers.get(typeof message.transferId === 'string' ? message.transferId : '');
  if (!record || record.kind !== 'download' || record.owner !== ws) return;
  const received = typeof message.receivedBytes === 'number' && Number.isFinite(message.receivedBytes)
    ? Math.floor(message.receivedBytes)
    : record.ackedBytes;
  const clamped = Math.max(record.ackedBytes, Math.min(received, record.ackedBytes + record.unackedBytes));
  const delta = clamped - record.ackedBytes;
  record.ackedBytes = clamped;
  record.unackedBytes = Math.max(0, record.unackedBytes - delta);
  if (!record.child.stdin.destroyed) {
    // Upload-style stdin is unused for downloads; keep the pipe closed.
  }
  if (record.unackedBytes < record.windowBytes) {
    resumeDownloadStream(record);
    pumpDownload(record);
  }
}

function handleDownloadCancel(
  ws: WebSocket,
  message: FtDownloadCancelMessage,
  send: SendFn,
): void {
  const transferId = typeof message.transferId === 'string' ? message.transferId : '';
  const record = transfers.get(transferId);
  const requestId = typeof message.requestId === 'string' ? message.requestId : transferId;
  if (!record || record.kind !== 'download' || record.owner !== ws) {
    send(ws, {
      type: 'ft_download_cancel_response',
      requestId,
      ok: false,
      transferId,
      error: 'Unknown or unauthorized transfer',
    });
    return;
  }
  record.cancelled = true;
  killChild(record.child);
  releaseTransfer(record);
  auditEvent('transfer_download_cancel', 'allowed', { transferId, distro: record.distro });
  send(ws, { type: 'ft_download_cancel_response', requestId, ok: true, transferId });
}

/* -------------------------------------------------------------------------- */
/* Uploads                                                                    */
/* -------------------------------------------------------------------------- */

function uploadPaths(target: string, transferId: string): { tempPath: string; manifestPath: string; dir: string } {
  const dir = path.posix.dirname(target) || '/';
  const tempPath = `${dir === '/' ? '' : dir}/.wryx-upload-${transferId}.part`;
  const manifestPath = `${dir === '/' ? '' : dir}/.wryx-upload-${transferId}.json`;
  return { tempPath, manifestPath, dir };
}

interface UploadManifest {
  version: 1;
  transferId: string;
  distro: string;
  path: string;
  size: number;
  sha256: string;
  tempPath: string;
  createdAt: number;
}

function rejectUploadStart(
  ws: WebSocket,
  send: SendFn,
  message: FtUploadStartRequest,
  code: FileTransferErrorCode,
  error: string,
): void {
  const response: FtUploadStartResponse = {
    type: 'ft_upload_start_response',
    requestId: message.requestId,
    ok: false,
    distro: String(message.distro ?? ''),
    path: String(message.path ?? ''),
    code,
    error,
  };
  send(ws, response as unknown as Record<string, unknown>);
}

async function handleUploadStart(
  ws: WebSocket,
  message: FtUploadStartRequest,
  send: SendFn,
): Promise<void> {
  if (!isValidDistroName(message.distro)) return rejectUploadStart(ws, send, message, 'invalid', 'Invalid distribution name');
  const target = normalizeLinuxPath(message.path);
  if (!target || target === '/') return rejectUploadStart(ws, send, message, 'invalid', 'Invalid destination path');
  const baseName = target.slice(target.lastIndexOf('/') + 1);
  if (baseName.startsWith('.wryx-upload-')) {
    return rejectUploadStart(ws, send, message, 'invalid', 'Destination name is reserved for upload staging');
  }
  const size = message.size;
  if (!Number.isInteger(size) || size < 0) return rejectUploadStart(ws, send, message, 'invalid', 'Invalid file size');
  const limit = maxTransferBytes();
  if (size > limit) return rejectUploadStart(ws, send, message, 'too_large', `File exceeds the configured transfer limit (${limit} bytes)`);
  const expectedSha = String(message.sha256 ?? '').toLowerCase();
  if (!SHA256_PATTERN.test(expectedSha)) return rejectUploadStart(ws, send, message, 'invalid', 'Invalid SHA-256 checksum');
  const offset = message.offset === undefined ? 0 : message.offset;
  if (!Number.isInteger(offset) || offset < 0 || offset > size) return rejectUploadStart(ws, send, message, 'invalid', 'Invalid resume offset');
  if (transfers.size >= maxConcurrentTransfers()) return rejectUploadStart(ws, send, message, 'busy', 'Too many concurrent file transfers');
  if (activeCountFor(ws) >= maxConcurrentTransfers()) return rejectUploadStart(ws, send, message, 'busy', 'Too many concurrent file transfers for this client');

  const isResume = typeof message.transferId === 'string' && message.transferId.length > 0;
  let transferId: string;
  if (isResume) {
    if (!TRANSFER_ID_PATTERN.test(message.transferId!)) return rejectUploadStart(ws, send, message, 'invalid', 'Invalid transfer id');
    transferId = message.transferId!;
  } else {
    if (offset !== 0) return rejectUploadStart(ws, send, message, 'invalid', 'A resume offset requires a transfer id');
    transferId = crypto.randomBytes(16).toString('hex');
  }
  const { tempPath, manifestPath, dir } = uploadPaths(target, transferId);

  try {
    const dirCheck = await directoryExists(message.distro, dir);
    if (!dirCheck.ok) return rejectUploadStart(ws, send, message, dirCheck.code ?? 'failed', dirCheck.error ?? 'Unable to inspect destination directory');
    if (!dirCheck.exists) return rejectUploadStart(ws, send, message, 'not_found', `Destination directory does not exist: ${dir}`);

    const destCheck = await pathExists(message.distro, target);
    if (!destCheck.ok) return rejectUploadStart(ws, send, message, destCheck.code ?? 'failed', destCheck.error ?? 'Unable to check destination');
    if (destCheck.exists) return rejectUploadStart(ws, send, message, 'exists', 'Destination already exists; refusing to overwrite');

    const manifest: UploadManifest = {
      version: 1,
      transferId,
      distro: message.distro,
      path: target,
      size,
      sha256: expectedSha,
      tempPath,
      createdAt: Date.now(),
    };

    if (isResume) {
      const manifestResult = await runWslCommand([...baseArgs(message.distro), 'cat', '--', manifestPath], {
        timeoutMs: STAT_TIMEOUT_MS,
        maxOutputBytes: 16 * 1024,
      });
      if (!manifestResult.ok) {
        return rejectUploadStart(ws, send, message, 'not_found', 'Upload session not found or already completed');
      }
      let stored: UploadManifest;
      try {
        stored = JSON.parse(manifestResult.stdout) as UploadManifest;
      } catch {
        await cleanupUploadFiles(message.distro, tempPath, manifestPath);
        return rejectUploadStart(ws, send, message, 'integrity', 'Upload manifest is corrupt');
      }
      const sameRequest =
        stored?.version === 1 &&
        stored.transferId === transferId &&
        stored.distro === message.distro &&
        stored.path === target &&
        stored.size === size &&
        stored.sha256 === expectedSha &&
        stored.tempPath === tempPath;
      if (!sameRequest) {
        return rejectUploadStart(ws, send, message, 'invalid', 'Upload resume metadata does not match this file');
      }
      if (!Number.isFinite(stored.createdAt) || Date.now() - stored.createdAt > UPLOAD_RESUME_TTL_MS) {
        await cleanupUploadFiles(message.distro, tempPath, manifestPath);
        return rejectUploadStart(ws, send, message, 'not_found', 'Upload session expired; start a new upload');
      }
      if (offset > 0) {
        const tempStat = await statSize(message.distro, tempPath);
        if (!tempStat.ok || tempStat.size === undefined || tempStat.size < offset) {
          return rejectUploadStart(
            ws,
            send,
            message,
            'invalid',
            `Upload resume offset mismatch (staging file has ${tempStat.size ?? 0} bytes, requested ${offset})`,
          );
        }
        if (tempStat.size > size) {
          return rejectUploadStart(ws, send, message, 'invalid', 'Upload staging file is larger than the declared size');
        }
      }
    } else {
      const prepared = await runScript(message.distro, UPLOAD_PREPARE_SCRIPT, [tempPath, manifestPath], {
        input: JSON.stringify(manifest),
        timeoutMs: STAT_TIMEOUT_MS,
      });
      if (!prepared.ok) {
        const classified = classifyWslError(prepared.stderr, prepared.stdout, prepared.error);
        return rejectUploadStart(ws, send, message, classified.code, classified.error);
      }
    }

    const disk = await availableDiskBytes(message.distro, dir);
    if (!disk.ok || disk.available === undefined) {
      if (!isResume) await cleanupUploadFiles(message.distro, tempPath, manifestPath);
      return rejectUploadStart(ws, send, message, disk.code ?? 'failed', disk.error ?? 'Unable to check free disk space');
    }
    if (!hasSufficientDiskSpace(disk.available, size - offset)) {
      if (!isResume) await cleanupUploadFiles(message.distro, tempPath, manifestPath);
      return rejectUploadStart(ws, send, message, 'no_space', 'Not enough free space in the Ubuntu distribution for this upload');
    }

    let child: ChildProcessWithoutNullStreams | null = null;
    if (!isResume) {
      // Always spawn the writer, including for zero-byte files so staging is
      // created through the same path.
      child = spawnExec(message.distro, ['sh', '-c', UPLOAD_WRITE_NEW_SCRIPT, 'wryxft', tempPath]);
    } else if (offset < size) {
      child = spawnExec(message.distro, ['sh', '-c', UPLOAD_WRITE_RESUME_SCRIPT, 'wryxft', tempPath, String(offset)]);
    }

    const record: UploadRecord = {
      kind: 'upload',
      transferId,
      owner: ws,
      distro: message.distro,
      filePath: target,
      createdAt: Date.now(),
      size,
      sha256: expectedSha,
      tempPath,
      manifestPath,
      child,
      writtenBytes: offset,
      childClosed: child === null,
      childExitCode: child === null ? 0 : null,
      stderr: '',
      ending: false,
      pendingWrite: false,
      cancelled: false,
    };
    transfers.set(transferId, record);

    if (child) {
      child.stderr.on('data', (data: Buffer) => {
        if (record.stderr.length < MAX_STDERR_BYTES) {
          record.stderr += data.toString('utf8').slice(0, MAX_STDERR_BYTES - record.stderr.length);
        }
      });
      child.on('error', (error) => {
        record.childClosed = true;
        record.childExitCode = -1;
        record.childError = error.message;
      });
      child.on('close', (code) => {
        record.childClosed = true;
        record.childExitCode = code;
      });
    }

    const response: FtUploadStartResponse = {
      type: 'ft_upload_start_response',
      requestId: message.requestId,
      ok: true,
      distro: message.distro,
      path: target,
      transferId,
      offset,
      resumed: isResume,
    };
    send(ws, response as unknown as Record<string, unknown>);
    auditEvent('transfer_upload_start', 'allowed', {
      transferId,
      distro: message.distro,
      path: target,
      size,
      offset,
      resumed: isResume,
    });
  } catch (error) {
    rejectUploadStart(ws, send, message, 'failed', error instanceof Error ? error.message : String(error));
  }
}

function writeUploadChunk(record: UploadRecord, data: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = record.child;
    if (!child || !child.stdin || child.stdin.destroyed || record.childClosed) {
      reject(new Error(record.childError || record.stderr.trim() || 'Upload staging process is not running'));
      return;
    }
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      child.stdin.off('error', onError);
      if (error) reject(error);
      else resolve();
    };
    const onError = (error: Error) => finish(error);
    child.stdin.once('error', onError);
    try {
      child.stdin.write(data, (error?: Error | null) => {
        if (error) finish(error);
        else finish();
      });
    } catch (error) {
      finish(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

async function handleUploadChunk(
  ws: WebSocket,
  message: FtUploadChunkRequest,
  send: SendFn,
): Promise<void> {
  const requestId = message.requestId;
  const failure = (code: FileTransferErrorCode, error: string): void => {
    const response: FtUploadChunkResponse = {
      type: 'ft_upload_chunk_response',
      requestId,
      ok: false,
      transferId: typeof message.transferId === 'string' ? message.transferId : undefined,
      code,
      error,
    };
    send(ws, response as unknown as Record<string, unknown>);
  };
  const record = transfers.get(typeof message.transferId === 'string' ? message.transferId : '');
  if (!record || record.kind !== 'upload' || record.owner !== ws) {
    return failure('invalid', 'Unknown or unauthorized upload transfer');
  }
  if (record.cancelled || record.ending) return failure('invalid', 'Upload is no longer accepting chunks');
  if (record.pendingWrite) return failure('busy', 'Previous upload chunk is still being written');
  const offset = message.offset;
  if (!Number.isInteger(offset) || offset !== record.writtenBytes) {
    return failure('invalid', `Chunk offset mismatch (expected ${record.writtenBytes})`);
  }
  const raw = typeof message.data === 'string' ? message.data : '';
  if (!raw || raw.length % 4 !== 0 || !BASE64_PATTERN.test(raw) || raw.length > (MAX_CHUNK_BYTES * 4) / 3 + 4) {
    return failure('invalid', 'Invalid base64 chunk payload');
  }
  const data = Buffer.from(raw, 'base64');
  if (data.length === 0) return failure('invalid', 'Empty upload chunk');
  if (record.writtenBytes + data.length > record.size) {
    return failure('too_large', 'Chunk exceeds declared upload size');
  }

  record.pendingWrite = true;
  try {
    await writeUploadChunk(record, data);
    record.pendingWrite = false;
    if (!transfers.has(record.transferId) || record.cancelled) return;
    record.writtenBytes += data.length;
    const response: FtUploadChunkResponse = {
      type: 'ft_upload_chunk_response',
      requestId,
      ok: true,
      transferId: record.transferId,
      received: record.writtenBytes,
    };
    send(ws, response as unknown as Record<string, unknown>);
  } catch (error) {
    record.pendingWrite = false;
    const classified = classifyWslError(record.stderr, '', error instanceof Error ? error.message : String(error));
    if (transfers.has(record.transferId)) {
      record.cancelled = true;
      killChild(record.child);
      releaseTransfer(record);
      await cleanupUploadFiles(record.distro, record.tempPath, record.manifestPath);
    }
    failure(classified.code, classified.error);
  }
}

function waitForChildClose(record: UploadRecord, timeoutMs: number): Promise<void> {
  if (!record.child || record.childClosed) return Promise.resolve();
  return new Promise((resolve) => {
    const child = record.child!;
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      killChild(child);
      done();
    }, timeoutMs);
    child.once('close', done);
  });
}

async function handleUploadFinish(
  ws: WebSocket,
  message: FtUploadFinishRequest,
  send: SendFn,
): Promise<void> {
  const requestId = message.requestId;
  const fail = (
    record: UploadRecord | undefined,
    code: FileTransferErrorCode,
    error: string,
  ): void => {
    const response: FtUploadFinishResponse = {
      type: 'ft_upload_finish_response',
      requestId,
      ok: false,
      distro: record?.distro ?? '',
      path: record?.filePath ?? '',
      transferId: record?.transferId ?? (typeof message.transferId === 'string' ? message.transferId : undefined),
      code,
      error,
    };
    send(ws, response as unknown as Record<string, unknown>);
  };
  const record = transfers.get(typeof message.transferId === 'string' ? message.transferId : '');
  if (!record || record.kind !== 'upload' || record.owner !== ws) {
    return fail(undefined, 'invalid', 'Unknown or unauthorized upload transfer');
  }
  if (record.ending) return fail(record, 'busy', 'Upload finish is already in progress');
  record.ending = true;

  if (record.writtenBytes !== record.size) {
    record.ending = false;
    return fail(record, 'invalid', `Upload incomplete: received ${record.writtenBytes} of ${record.size} bytes`);
  }

  if (record.child) {
    try {
      record.child.stdin.end();
    } catch {
      // Stdin may already be closed if the process exited early.
    }
    await waitForChildClose(record, UPLOAD_FINISH_TIMEOUT_MS);
  }

  if (record.childExitCode !== 0) {
    const classified = classifyWslError(record.stderr, '', record.childError ?? `Upload writer exited with code ${String(record.childExitCode)}`);
    record.cancelled = true;
    releaseTransfer(record);
    await cleanupUploadFiles(record.distro, record.tempPath, record.manifestPath);
    return fail(record, classified.code, classified.error);
  }

  const hash = await sha256InDistro(record.distro, record.tempPath);
  if (!hash.ok || !hash.sha256) {
    releaseTransfer(record);
    await cleanupUploadFiles(record.distro, record.tempPath, record.manifestPath);
    return fail(record, 'failed', hash.error ?? 'Unable to hash staging file');
  }
  if (hash.sha256 !== record.sha256) {
    releaseTransfer(record);
    await cleanupUploadFiles(record.distro, record.tempPath, record.manifestPath);
    return fail(record, 'integrity', 'SHA-256 checksum mismatch; upload was discarded');
  }

  const commit = await runScript(
    record.distro,
    UPLOAD_COMMIT_SCRIPT,
    [record.tempPath, record.filePath, record.manifestPath],
    { timeoutMs: STAT_TIMEOUT_MS },
  );
  if (!commit.ok) {
    const classified =
      commit.exitCode === 17 || /EEXIST/.test(commit.stderr)
        ? { code: 'exists' as const, error: 'Destination already exists; refusing to overwrite' }
        : classifyWslError(commit.stderr, commit.stdout, commit.error);
    releaseTransfer(record);
    await cleanupUploadFiles(record.distro, record.tempPath, record.manifestPath);
    return fail(record, classified.code, classified.error);
  }

  releaseTransfer(record);
  auditEvent('transfer_upload_complete', 'allowed', {
    transferId: record.transferId,
    distro: record.distro,
    path: record.filePath,
    size: record.size,
    sha256: record.sha256,
  });
  const response: FtUploadFinishResponse = {
    type: 'ft_upload_finish_response',
    requestId,
    ok: true,
    distro: record.distro,
    path: record.filePath,
    transferId: record.transferId,
    size: record.size,
    sha256: record.sha256,
  };
  send(ws, response as unknown as Record<string, unknown>);
}

async function handleUploadCancel(
  ws: WebSocket,
  message: FtUploadCancelRequest,
  send: SendFn,
): Promise<void> {
  const requestId = message.requestId;
  const transferId = typeof message.transferId === 'string' ? message.transferId : '';
  const record = transfers.get(transferId);
  if (!record || record.kind !== 'upload' || record.owner !== ws) {
    send(ws, {
      type: 'ft_upload_cancel_response',
      requestId,
      ok: false,
      transferId,
      error: 'Unknown or unauthorized transfer',
    });
    return;
  }
  record.cancelled = true;
  killChild(record.child);
  releaseTransfer(record);
  await cleanupUploadFiles(record.distro, record.tempPath, record.manifestPath);
  auditEvent('transfer_upload_cancel', 'allowed', { transferId, distro: record.distro });
  send(ws, { type: 'ft_upload_cancel_response', requestId, ok: true, transferId });
}

/* -------------------------------------------------------------------------- */
/* Public routing + cleanup                                                   */
/* -------------------------------------------------------------------------- */

/** Returns true when the message was a file-transfer message. */
export async function handleFileTransferMessage(
  ws: WebSocket,
  message: Record<string, unknown> & { type?: string },
  send: SendFn,
): Promise<boolean> {
  switch (message.type) {
    case 'ft_download_start':
      await handleDownloadStart(ws, message as unknown as FtDownloadStartRequest, send);
      return true;
    case 'ft_download_ack':
      handleDownloadAck(ws, message as unknown as FtDownloadAckMessage);
      return true;
    case 'ft_download_cancel':
      handleDownloadCancel(ws, message as unknown as FtDownloadCancelMessage, send);
      return true;
    case 'ft_upload_start':
      await handleUploadStart(ws, message as unknown as FtUploadStartRequest, send);
      return true;
    case 'ft_upload_chunk':
      await handleUploadChunk(ws, message as unknown as FtUploadChunkRequest, send);
      return true;
    case 'ft_upload_finish':
      await handleUploadFinish(ws, message as unknown as FtUploadFinishRequest, send);
      return true;
    case 'ft_upload_cancel':
      await handleUploadCancel(ws, message as unknown as FtUploadCancelRequest, send);
      return true;
    default:
      return false;
  }
}

/** Called when a WebSocket closes: download streams are aborted, uploads keep staging files for resume. */
export function cleanupClientTransfers(ws: WebSocket): void {
  for (const [transferId, record] of Array.from(transfers.entries())) {
    if (record.owner !== ws) continue;
    if (record.kind === 'download') {
      record.cancelled = true;
      killChild(record.child);
      transfers.delete(transferId);
    } else {
      record.cancelled = true;
      killChild(record.child);
      transfers.delete(transferId);
    }
  }
}

export function getActiveTransferCount(): number {
  return transfers.size;
}

export { toWslErrorCode };
