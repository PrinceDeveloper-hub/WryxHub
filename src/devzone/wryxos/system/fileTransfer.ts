//! WryxBridge streaming file transfer client.
//!
//! Large files are moved through the companion's chunked protocol instead of
//! base64 JSON `wsl_fs_request` payloads: downloads arrive as ordered chunks
//! acknowledged through a backpressure window, uploads stream chunks that the
//! companion stages, SHA-256 verifies and atomically renames without ever
//! overwriting an existing file. Progress, cancellation (`AbortSignal`) and
//! resume (transferId/offset) are supported for both directions.

import {
  getStatus,
  onCompanionMessage,
  sendCompanionRequest,
  sendSignedNotification,
} from './companion';
import { Sha256, isSha256Hex } from './sha256';

export type FileTransferPhase =
  | 'hashing'
  | 'starting'
  | 'transferring'
  | 'verifying'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface FileTransferProgress {
  direction: 'upload' | 'download';
  transferId?: string;
  path: string;
  transferredBytes: number;
  totalBytes: number;
  phase: FileTransferPhase;
  resumed?: boolean;
  error?: string;
}

export interface DownloadFileOptions {
  /** Bytes per chunk (64 KiB .. 16 MiB; companion clamps to its configured default). */
  chunkSize?: number;
  /** Resume offset in the source file (use with the same `path`). */
  offset?: number;
  onProgress?: (progress: FileTransferProgress) => void;
  /** Stream each chunk to a sink (e.g. a file handle). Awaited before acking. */
  onChunk?: (chunk: Uint8Array, offset: number) => void | Promise<void>;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface DownloadFileResult {
  ok: boolean;
  data?: Uint8Array;
  size?: number;
  sha256?: string;
  transferId?: string;
  error?: string;
  code?: string;
  cancelled?: boolean;
}

export interface UploadFileOptions {
  /** Bytes per chunk (64 KiB .. 16 MiB; companion clamps to its configured default). */
  chunkSize?: number;
  /** Resume a previously interrupted upload (transferId + bytes already written). */
  transferId?: string;
  offset?: number;
  onProgress?: (progress: FileTransferProgress) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
  finishTimeoutMs?: number;
}

export interface UploadFileResult {
  ok: boolean;
  transferId?: string;
  size?: number;
  sha256?: string;
  error?: string;
  code?: string;
  cancelled?: boolean;
}

const DOWNLOAD_START_TIMEOUT_MS = 30_000;
const UPLOAD_START_TIMEOUT_MS = 30_000;
const UPLOAD_CHUNK_TIMEOUT_MS = 120_000;
const UPLOAD_FINISH_TIMEOUT_MS = 180_000;
const CANCEL_TIMEOUT_MS = 10_000;
const HASH_SLICE_BYTES = 1024 * 1024;
const MIN_CHUNK_BYTES = 64 * 1024;
const MAX_CHUNK_BYTES = 16 * 1024 * 1024;
const EARLY_MESSAGE_LIMIT = 16;
const DISTRO_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function isSafeTransferPath(path: unknown): path is string {
  if (typeof path !== 'string' || path.length === 0 || path.length > 4096) return false;
  if (!path.startsWith('/') || /[\0\r\n]/.test(path)) return false;
  if (path.split('/').some((segment) => segment === '..' || segment === '.')) return false;
  return true;
}

export function isValidTransferDistro(distro: unknown): distro is string {
  return typeof distro === 'string' && DISTRO_PATTERN.test(distro);
}

export function clampTransferChunkSize(requested?: number): number | undefined {
  if (typeof requested !== 'number' || !Number.isFinite(requested)) return undefined;
  return Math.max(MIN_CHUNK_BYTES, Math.min(MAX_CHUNK_BYTES, Math.floor(requested)));
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  const step = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += step) {
    const slice = bytes.subarray(offset, Math.min(bytes.length, offset + step));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/* -------------------------------------------------------------------------- */
/* Message routing hub                                                        */
/* -------------------------------------------------------------------------- */

type TransferMessage = Record<string, any>;
type TransferHandler = (message: TransferMessage) => void;

const transferHandlers = new Map<string, TransferHandler>();
const earlyTransferMessages = new Map<string, TransferMessage[]>();
let hubAttached = false;

function ensureTransferHub(): void {
  if (hubAttached) return;
  hubAttached = true;
  onCompanionMessage((message: TransferMessage) => {
    if (!message || typeof message.transferId !== 'string') return;
    if (typeof message.type !== 'string' || !message.type.startsWith('ft_')) return;
    const handler = transferHandlers.get(message.transferId);
    if (handler) {
      handler(message);
      return;
    }
    if (
      message.type === 'ft_download_chunk' ||
      message.type === 'ft_download_complete' ||
      message.type === 'ft_download_error'
    ) {
      const buffered = earlyTransferMessages.get(message.transferId) ?? [];
      if (buffered.length < EARLY_MESSAGE_LIMIT) buffered.push(message);
      earlyTransferMessages.set(message.transferId, buffered);
      if (earlyTransferMessages.size > 32) {
        const oldest = earlyTransferMessages.keys().next().value;
        if (oldest !== undefined && oldest !== message.transferId) earlyTransferMessages.delete(oldest);
      }
    }
  });
}

function registerTransferHandler(transferId: string, handler: TransferHandler): () => void {
  ensureTransferHub();
  transferHandlers.set(transferId, handler);
  const early = earlyTransferMessages.get(transferId);
  if (early) {
    earlyTransferMessages.delete(transferId);
    for (const message of early) handler(message);
  }
  return () => {
    if (transferHandlers.get(transferId) === handler) transferHandlers.delete(transferId);
  };
}

function reportProgress(
  callback: DownloadFileOptions['onProgress'] | UploadFileOptions['onProgress'],
  progress: FileTransferProgress,
): void {
  try {
    callback?.(progress);
  } catch {
    // Progress listener errors must never break a transfer.
  }
}

function abortError(signal?: AbortSignal): string {
  const reason = signal?.reason;
  if (reason instanceof Error && reason.message) return reason.message;
  if (typeof reason === 'string' && reason) return reason;
  return 'Transfer cancelled';
}

/* -------------------------------------------------------------------------- */
/* Downloads                                                                  */
/* -------------------------------------------------------------------------- */

type HubMessage = {
  type: string;
  transferId: string;
  index?: number;
  offset?: number;
  length?: number;
  data?: string;
  size?: number;
  sha256?: string;
  error?: string;
  code?: string;
};

export async function downloadLinuxFileStream(
  distro: string,
  path: string,
  options: DownloadFileOptions = {},
): Promise<DownloadFileResult> {
  if (!isValidTransferDistro(distro)) return { ok: false, error: 'Invalid distribution name', code: 'invalid' };
  if (!isSafeTransferPath(path)) return { ok: false, error: 'Invalid Linux file path', code: 'invalid' };
  if (getStatus().paired !== true) {
    return { ok: false, error: 'Not paired with companion', code: 'not_connected' };
  }
  if (options.signal?.aborted) {
    return { ok: false, error: abortError(options.signal), code: 'cancelled', cancelled: true };
  }

  const requestedOffset =
    typeof options.offset === 'number' && Number.isInteger(options.offset) && options.offset >= 0
      ? options.offset
      : 0;
  const chunkSize = clampTransferChunkSize(options.chunkSize);
  reportProgress(options.onProgress, {
    direction: 'download',
    path,
    transferredBytes: requestedOffset,
    totalBytes: 0,
    phase: 'starting',
    resumed: requestedOffset > 0,
  });

  let start: any;
  try {
    start = await sendCompanionRequest(
      {
        type: 'ft_download_start',
        distro,
        path,
        offset: requestedOffset,
        ...(chunkSize ? { chunkSize } : {}),
      },
      options.timeoutMs ?? DOWNLOAD_START_TIMEOUT_MS,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    reportProgress(options.onProgress, {
      direction: 'download',
      path,
      transferredBytes: requestedOffset,
      totalBytes: 0,
      phase: 'error',
      error: message,
    });
    return { ok: false, error: message, code: 'failed' };
  }

  if (!start?.ok || typeof start.transferId !== 'string') {
    const message = typeof start?.error === 'string' ? start.error : 'Unable to start download';
    reportProgress(options.onProgress, {
      direction: 'download',
      path,
      transferredBytes: requestedOffset,
      totalBytes: 0,
      phase: 'error',
      error: message,
    });
    return {
      ok: false,
      error: message,
      code: typeof start?.code === 'string' ? start.code : 'failed',
      transferId: typeof start?.transferId === 'string' ? start.transferId : undefined,
    };
  }

  const transferId: string = start.transferId;
  const totalSize = Number(start.size) || 0;
  const startOffset = typeof start.offset === 'number' ? start.offset : requestedOffset;
  let nextOffset = startOffset;
  let sessionReceived = 0;
  let lastProgressAt = 0;
  const hasher = startOffset === 0 ? new Sha256() : null;
  const collected: Uint8Array[] = [];
  let finished = false;
  let queue: Promise<void> = Promise.resolve();

  const emitProgress = (phase: FileTransferPhase, transferred: number, error?: string, force = false): void => {
    const now = Date.now();
    if (!force && phase === 'transferring' && now - lastProgressAt < 100) return;
    lastProgressAt = now;
    reportProgress(options.onProgress, {
      direction: 'download',
      transferId,
      path,
      transferredBytes: transferred,
      totalBytes: totalSize,
      phase,
      resumed: startOffset > 0,
      error,
    });
  };

  emitProgress('transferring', startOffset, undefined, true);

  return new Promise<DownloadFileResult>((resolve) => {
    const abortListener = (): void => {
      if (finished) return;
      void sendCompanionRequest(
        { type: 'ft_download_cancel', transferId },
        CANCEL_TIMEOUT_MS,
      ).catch(() => undefined);
      complete({
        ok: false,
        transferId,
        error: abortError(options.signal),
        code: 'cancelled',
        cancelled: true,
      });
    };

    let unregister = (): void => {};
    const cleanup = (): void => {
      if (options.signal) options.signal.removeEventListener('abort', abortListener);
      unregister();
    };

    const complete = (result: DownloadFileResult): void => {
      if (finished) return;
      finished = true;
      cleanup();
      if (!result.ok && !result.cancelled) {
        emitProgress('error', startOffset + sessionReceived, result.error, true);
      } else if (result.cancelled) {
        emitProgress('cancelled', startOffset + sessionReceived, result.error, true);
      }
      resolve(result);
    };

    const processMessage = async (message: HubMessage): Promise<void> => {
      if (finished) return;
      if (message.type === 'ft_download_error') {
        const code = typeof message.code === 'string' ? message.code : 'failed';
        complete({
          ok: false,
          transferId,
          error: typeof message.error === 'string' ? message.error : 'Download failed',
          code,
          cancelled: code === 'cancelled',
        });
        return;
      }
      if (message.type === 'ft_download_chunk') {
        const offset = Number(message.offset);
        const length = Number(message.length);
        if (!Number.isInteger(offset) || offset !== nextOffset) {
          void sendCompanionRequest({ type: 'ft_download_cancel', transferId }, CANCEL_TIMEOUT_MS).catch(
            () => undefined,
          );
          complete({
            ok: false,
            transferId,
            error: `Unexpected chunk offset ${String(offset)} (expected ${nextOffset})`,
            code: 'integrity',
          });
          return;
        }
        if (typeof message.data !== 'string' || !Number.isInteger(length) || length <= 0) {
          void sendCompanionRequest({ type: 'ft_download_cancel', transferId }, CANCEL_TIMEOUT_MS).catch(
            () => undefined,
          );
          complete({
            ok: false,
            transferId,
            error: 'Malformed download chunk',
            code: 'integrity',
          });
          return;
        }
        let bytes: Uint8Array<ArrayBuffer>;
        try {
          bytes = base64ToBytes(message.data);
        } catch {
          void sendCompanionRequest({ type: 'ft_download_cancel', transferId }, CANCEL_TIMEOUT_MS).catch(
            () => undefined,
          );
          complete({ ok: false, transferId, error: 'Invalid base64 download chunk', code: 'integrity' });
          return;
        }
        if (bytes.length !== length) {
          void sendCompanionRequest({ type: 'ft_download_cancel', transferId }, CANCEL_TIMEOUT_MS).catch(
            () => undefined,
          );
          complete({
            ok: false,
            transferId,
            error: `Chunk length mismatch (${bytes.length} != ${length})`,
            code: 'integrity',
          });
          return;
        }
        try {
          if (hasher) hasher.update(bytes);
          if (options.onChunk) await options.onChunk(bytes, offset);
          else collected.push(bytes);
        } catch (error) {
          void sendCompanionRequest({ type: 'ft_download_cancel', transferId }, CANCEL_TIMEOUT_MS).catch(
            () => undefined,
          );
          complete({
            ok: false,
            transferId,
            error: error instanceof Error ? error.message : String(error),
            code: 'failed',
          });
          return;
        }
        nextOffset += bytes.length;
        sessionReceived += bytes.length;
        emitProgress('transferring', startOffset + sessionReceived);
        // Acknowledge only after the sink has processed the chunk: backpressure.
        await sendSignedNotification({
          type: 'ft_download_ack',
          transferId,
          receivedBytes: sessionReceived,
        });
        return;
      }
      if (message.type === 'ft_download_complete') {
        const expectedSize = typeof message.size === 'number' ? message.size : totalSize;
        if (nextOffset !== expectedSize) {
          complete({
            ok: false,
            transferId,
            error: `Download incomplete: received through byte ${nextOffset} of ${expectedSize}`,
            code: 'integrity',
          });
          return;
        }
        const serverSha = typeof message.sha256 === 'string' ? message.sha256.toLowerCase() : '';
        if (!isSha256Hex(serverSha)) {
          complete({ ok: false, transferId, error: 'Companion did not report a SHA-256 checksum', code: 'integrity' });
          return;
        }
        emitProgress('verifying', expectedSize, undefined, true);
        let clientSha: string | undefined;
        if (hasher) {
          clientSha = hasher.hex();
          if (clientSha !== serverSha) {
            complete({
              ok: false,
              transferId,
              error: 'SHA-256 mismatch after download; data may be corrupted',
              code: 'integrity',
            });
            return;
          }
        }
        let data: Uint8Array | undefined;
        if (!options.onChunk) {
          const total = collected.reduce((sum, part) => sum + part.length, 0);
          const merged = new Uint8Array(total);
          let cursor = 0;
          for (const part of collected) {
            merged.set(part, cursor);
            cursor += part.length;
          }
          data = merged;
        }
        emitProgress('completed', expectedSize, undefined, true);
        complete({
          ok: true,
          data,
          size: expectedSize,
          sha256: serverSha,
          transferId,
        });
      }
    };

    unregister = registerTransferHandler(transferId, (message) => {
      queue = queue
        .then(() => processMessage(message as HubMessage))
        .catch((error) => {
          complete({
            ok: false,
            transferId,
            error: error instanceof Error ? error.message : String(error),
            code: 'failed',
          });
        });
    });

    if (options.signal) {
      if (options.signal.aborted) {
        abortListener();
        return;
      }
      options.signal.addEventListener('abort', abortListener, { once: true });
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Uploads                                                                    */
/* -------------------------------------------------------------------------- */

function isBlobLike(value: unknown): value is Blob {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Blob).size === 'number' &&
    typeof (value as Blob).slice === 'function' &&
    typeof (value as Blob).arrayBuffer === 'function'
  );
}

async function hashSource(
  source: Blob | Uint8Array,
  onProgress?: UploadFileOptions['onProgress'],
  path?: string,
): Promise<{ size: number; sha256: string }> {
  const hasher = new Sha256();
  if (isBlobLike(source)) {
    for (let offset = 0; offset < source.size; offset += HASH_SLICE_BYTES) {
      const end = Math.min(source.size, offset + HASH_SLICE_BYTES);
      const buffer = await source.slice(offset, end).arrayBuffer();
      hasher.update(new Uint8Array(buffer));
      if (path) {
        reportProgress(onProgress, {
          direction: 'upload',
          path,
          transferredBytes: 0,
          totalBytes: source.size,
          phase: 'hashing',
        });
      }
    }
    return { size: source.size, sha256: hasher.hex() };
  }
  hasher.update(source);
  return { size: source.length, sha256: hasher.hex() };
}

async function readSourceSlice(source: Blob | Uint8Array, start: number, end: number): Promise<Uint8Array> {
  if (isBlobLike(source)) {
    return new Uint8Array(await source.slice(start, end).arrayBuffer());
  }
  return source.subarray(start, end);
}

export async function uploadLinuxFileStream(
  distro: string,
  path: string,
  source: Blob | Uint8Array,
  options: UploadFileOptions = {},
): Promise<UploadFileResult> {
  if (!isValidTransferDistro(distro)) return { ok: false, error: 'Invalid distribution name', code: 'invalid' };
  if (!isSafeTransferPath(path) || path === '/') {
    return { ok: false, error: 'Invalid Linux destination path', code: 'invalid' };
  }
  if (!isBlobLike(source) && !(source instanceof Uint8Array)) {
    return { ok: false, error: 'Unsupported upload source', code: 'invalid' };
  }
  const baseName = path.slice(path.lastIndexOf('/') + 1);
  if (baseName.startsWith('.wryx-upload-')) {
    return { ok: false, error: 'Destination name is reserved for upload staging', code: 'invalid' };
  }
  if (options.signal?.aborted) {
    return { ok: false, error: abortError(options.signal), code: 'cancelled', cancelled: true };
  }

  const resumeTransferId =
    typeof options.transferId === 'string' && /^[a-f0-9]{32}$/.test(options.transferId)
      ? options.transferId
      : undefined;
  const resumeOffset =
    resumeTransferId &&
    typeof options.offset === 'number' &&
    Number.isInteger(options.offset) &&
    options.offset >= 0
      ? options.offset
      : 0;

  reportProgress(options.onProgress, {
    direction: 'upload',
    path,
    transferredBytes: resumeOffset,
    totalBytes: 0,
    phase: 'hashing',
    resumed: resumeOffset > 0,
  });

  let size: number;
  let sha256: string;
  try {
    const hashed = await hashSource(source, options.onProgress, path);
    size = hashed.size;
    sha256 = hashed.sha256;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    reportProgress(options.onProgress, {
      direction: 'upload',
      path,
      transferredBytes: 0,
      totalBytes: 0,
      phase: 'error',
      error: message,
    });
    return { ok: false, error: message, code: 'failed' };
  }

  if (resumeOffset > size) {
    return { ok: false, error: 'Resume offset exceeds file size', code: 'invalid' };
  }
  if (options.signal?.aborted) {
    return { ok: false, error: abortError(options.signal), code: 'cancelled', cancelled: true };
  }

  const chunkSize = clampTransferChunkSize(options.chunkSize) ?? 2 * 1024 * 1024;
  let transferId: string | undefined = resumeTransferId;

  const cancelledResult = (): UploadFileResult => {
    if (transferId) {
      void sendCompanionRequest(
        { type: 'ft_upload_cancel', transferId },
        CANCEL_TIMEOUT_MS,
      ).catch(() => undefined);
    }
    const error = abortError(options.signal);
    reportProgress(options.onProgress, {
      direction: 'upload',
      transferId,
      path,
      transferredBytes: resumeOffset,
      totalBytes: size,
      phase: 'cancelled',
      resumed: resumeOffset > 0,
      error,
    });
    return { ok: false, transferId, error, code: 'cancelled', cancelled: true };
  };

  const fail = (message: string, code: string): UploadFileResult => {
    reportProgress(options.onProgress, {
      direction: 'upload',
      transferId,
      path,
      transferredBytes: resumeOffset,
      totalBytes: size,
      phase: 'error',
      resumed: resumeOffset > 0,
      error: message,
    });
    return { ok: false, transferId, error: message, code };
  };

  let start: any;
  try {
    start = await sendCompanionRequest(
      {
        type: 'ft_upload_start',
        distro,
        path,
        size,
        sha256,
        ...(resumeTransferId ? { transferId: resumeTransferId, offset: resumeOffset } : {}),
      },
      options.timeoutMs ?? UPLOAD_START_TIMEOUT_MS,
    );
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error), 'failed');
  }

  if (!start?.ok || typeof start.transferId !== 'string') {
    return {
      ok: false,
      error: typeof start?.error === 'string' ? start.error : 'Unable to start upload',
      code: typeof start?.code === 'string' ? start.code : 'failed',
      transferId: typeof start?.transferId === 'string' ? start.transferId : undefined,
    };
  }
  transferId = start.transferId;
  const startOffset = typeof start.offset === 'number' ? start.offset : resumeOffset;

  reportProgress(options.onProgress, {
    direction: 'upload',
    transferId,
    path,
    transferredBytes: startOffset,
    totalBytes: size,
    phase: 'starting',
    resumed: resumeOffset > 0,
  });

  let sent = startOffset;
  let lastProgressAt = 0;
  try {
    for (let offset = startOffset; offset < size; offset += chunkSize) {
      if (options.signal?.aborted) return cancelledResult();
      const end = Math.min(size, offset + chunkSize);
      let bytes: Uint8Array;
      try {
        bytes = await readSourceSlice(source, offset, end);
      } catch (error) {
        return fail(error instanceof Error ? error.message : String(error), 'failed');
      }
      const payload = bytesToBase64(bytes);
      if (options.signal?.aborted) return cancelledResult();

      const response = await sendCompanionRequest(
        {
          type: 'ft_upload_chunk',
          transferId,
          offset,
          data: payload,
        },
        options.timeoutMs ?? UPLOAD_CHUNK_TIMEOUT_MS,
      );
      if (options.signal?.aborted) return cancelledResult();
      if (!response?.ok) {
        const code = typeof response?.code === 'string' ? response.code : 'failed';
        return {
          ok: false,
          transferId,
          error: typeof response?.error === 'string' ? response.error : 'Upload chunk rejected',
          code,
          cancelled: code === 'cancelled',
        };
      }
      sent = offset + bytes.length;
      const now = Date.now();
      if (now - lastProgressAt >= 100 || sent >= size) {
        lastProgressAt = now;
        reportProgress(options.onProgress, {
          direction: 'upload',
          transferId,
          path,
          transferredBytes: sent,
          totalBytes: size,
          phase: 'transferring',
          resumed: resumeOffset > 0,
        });
      }
    }

    if (options.signal?.aborted) return cancelledResult();
    reportProgress(options.onProgress, {
      direction: 'upload',
      transferId,
      path,
      transferredBytes: size,
      totalBytes: size,
      phase: 'verifying',
      resumed: resumeOffset > 0,
    });

    const finish = await sendCompanionRequest(
      { type: 'ft_upload_finish', transferId },
      options.finishTimeoutMs ?? UPLOAD_FINISH_TIMEOUT_MS,
    );
    if (!finish?.ok) {
      return {
        ok: false,
        transferId,
        error: typeof finish?.error === 'string' ? finish.error : 'Upload verification failed',
        code: typeof finish?.code === 'string' ? finish.code : 'failed',
        cancelled: finish?.code === 'cancelled',
      };
    }
    if (finish.size !== size || String(finish.sha256).toLowerCase() !== sha256) {
      return fail('Upload verification mismatch between local and companion checksums', 'integrity');
    }
    reportProgress(options.onProgress, {
      direction: 'upload',
      transferId,
      path,
      transferredBytes: size,
      totalBytes: size,
      phase: 'completed',
      resumed: resumeOffset > 0,
    });
    return { ok: true, transferId, size, sha256 };
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error), 'failed');
  }
}

/** Export progress helper so service caches can format consistent progress text. */
export function formatTransferProgress(progress: FileTransferProgress): string {
  const total = progress.totalBytes > 0 ? progress.totalBytes : progress.transferredBytes;
  const percent = total > 0 ? Math.min(100, Math.round((progress.transferredBytes / total) * 100)) : 0;
  const mb = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  switch (progress.phase) {
    case 'hashing':
      return `Hashing ${progress.path} (${mb(progress.totalBytes)})...`;
    case 'starting':
      return `Starting ${progress.direction} ${progress.path}...`;
    case 'transferring':
      return `${progress.direction === 'upload' ? 'Uploading' : 'Downloading'} ${progress.path}: ${percent}% (${mb(progress.transferredBytes)} / ${mb(total)})`;
    case 'verifying':
      return `Verifying SHA-256 for ${progress.path}...`;
    case 'completed':
      return `${progress.direction === 'upload' ? 'Uploaded' : 'Downloaded'} ${progress.path} (${mb(total)})`;
    case 'cancelled':
      return `Cancelled ${progress.path}`;
    default:
      return progress.error ?? `Transfer failed for ${progress.path}`;
  }
}
