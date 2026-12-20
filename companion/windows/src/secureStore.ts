//! WryxBridge secure credential storage
//!
//! Sensitive companion material (device identity, paired session HMAC keys)
//! is encrypted with Windows DPAPI (CurrentUser scope) before it is written
//! to disk. Nothing in this module stores plaintext secrets in a file.

import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const SECURE_DIR = path.join(os.homedir(), '.wryxos', 'secure');
const FILE_MODE = 0o600;

const PROTECT_SCRIPT = [
  'Add-Type -AssemblyName System.Security',
  '$inText = [Console]::In.ReadToEnd().Trim()',
  '$bytes = [Convert]::FromBase64String($inText)',
  '$out = [System.Security.Cryptography.ProtectedData]::Protect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
  '[Console]::Out.Write([Convert]::ToBase64String($out))',
].join('\n');

const UNPROTECT_SCRIPT = [
  'Add-Type -AssemblyName System.Security',
  '$inText = [Console]::In.ReadToEnd().Trim()',
  '$bytes = [Convert]::FromBase64String($inText)',
  '$out = [System.Security.Cryptography.ProtectedData]::Unprotect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
  '[Console]::Out.Write([Convert]::ToBase64String($out))',
].join('\n');

function runProtectedData(script: string, inputBase64: string, operation: string): string {
  if (process.platform !== 'win32') {
    throw new Error(`DPAPI ${operation} is only available on Windows`);
  }
  const result = spawnSync(
    'powershell.exe',
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script],
    {
      input: inputBase64,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 20_000,
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  if (result.error) {
    throw new Error(`DPAPI ${operation} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim().slice(0, 300);
    throw new Error(`DPAPI ${operation} failed${detail ? `: ${detail}` : ''}`);
  }
  const output = (result.stdout || '').trim();
  if (!output) throw new Error(`DPAPI ${operation} returned no data`);
  return output;
}

export function dpapiProtect(plain: Buffer): Buffer {
  const protectedB64 = runProtectedData(PROTECT_SCRIPT, plain.toString('base64'), 'protect');
  return Buffer.from(protectedB64, 'base64');
}

export function dpapiUnprotect(protectedBytes: Buffer): Buffer {
  const plainB64 = runProtectedData(UNPROTECT_SCRIPT, protectedBytes.toString('base64'), 'unprotect');
  return Buffer.from(plainB64, 'base64');
}

export function getSecureStoreDir(): string {
  if (!fs.existsSync(SECURE_DIR)) {
    fs.mkdirSync(SECURE_DIR, { recursive: true, mode: 0o700 });
  }
  return SECURE_DIR;
}

function resolveStoreName(name: string): string {
  if (!/^[a-zA-Z0-9._-]{1,96}$/.test(name)) {
    throw new Error('Invalid secure store name');
  }
  return path.join(getSecureStoreDir(), `${name}.dpapi`);
}

/** Load and decrypt a JSON document protected by DPAPI. Missing files return null. */
export function secureLoadJson<T>(name: string): T | null {
  const filePath = resolveStoreName(name);
  if (!fs.existsSync(filePath)) return null;
  const encrypted = fs.readFileSync(filePath);
  if (encrypted.length === 0) return null;
  const decrypted = dpapiUnprotect(encrypted);
  return JSON.parse(decrypted.toString('utf8')) as T;
}

/** Encrypt a JSON document with DPAPI and atomically replace the stored file. */
export function secureSaveJson<T>(name: string, value: T): void {
  const filePath = resolveStoreName(name);
  const plain = Buffer.from(JSON.stringify(value), 'utf8');
  const encrypted = dpapiProtect(plain);
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, encrypted, { mode: FILE_MODE });
  fs.renameSync(tempPath, filePath);
  try {
    fs.chmodSync(filePath, FILE_MODE);
  } catch {
    // Windows ACLs are inherited from the user profile directory.
  }
}

export function secureDelete(name: string): boolean {
  const filePath = resolveStoreName(name);
  if (!fs.existsSync(filePath)) return false;
  fs.unlinkSync(filePath);
  return true;
}

/** Read a small JSON file without secrets (e.g. hashed session index). */
export function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonFileAtomic(filePath: string, value: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(value, null, 2), { mode: FILE_MODE });
  fs.renameSync(tempPath, filePath);
}
