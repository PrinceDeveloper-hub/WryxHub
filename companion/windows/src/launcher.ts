//! WryxOS Windows Companion Application Launcher
//!
//! Securely launches approved native applications with proper validation.

import { spawn, ChildProcess, SpawnOptions } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { getConfig, getApprovedApps, validateOrigin } from './config';
import { validatePairingToken } from './pairing';
import {
  ApprovedApplication,
  LaunchRequest,
  LaunchResponse,
  StatusRequest,
  StatusResponse,
  ListAppsRequest,
  ListAppsResponse,
  NativeProcessInfo,
} from './types';

const runningProcesses = new Map<number, NativeProcessInfo>();
const requestHandlers = new Map<string, (response: any) => void>();

export function verifyExecutableHash(executablePath: string, expectedHash?: string): boolean {
  if (!expectedHash) return true;

  try {
    const buffer = fs.readFileSync(executablePath);
    const hash = crypto.createHash('sha256').update(buffer).digest('hex');
    return hash === expectedHash;
  } catch {
    return false;
  }
}

export function checkInstanceLimit(appId: string, maxInstances?: number): boolean {
  if (!maxInstances) return true;

  let count = 0;
  for (const info of runningProcesses.values()) {
    if (info.appId === appId) count++;
  }
  return count < maxInstances;
}

export function handleLaunchRequest(request: LaunchRequest, origin: string): LaunchResponse {
  const config = getConfig();

  // Validate pairing token
  const validation = validatePairingToken(request.token, origin);
  if (!validation.valid) {
    return {
      type: 'launch_response',
      requestId: request.requestId,
      success: false,
      error: validation.error,
    };
  }

  // Get approved apps
  const apps = getApprovedApps();
  const app = apps.find((a) => a.id === request.appId);

  if (!app) {
    return {
      type: 'launch_response',
      requestId: request.requestId,
      success: false,
      error: `Application ${request.appId} not found or not approved`,
    };
  }

  // Validate origin against app's allowed origins
  if (!validateOrigin(origin, app.allowedOrigins)) {
    return {
      type: 'launch_response',
      requestId: request.requestId,
      success: false,
      error: 'Origin not allowed for this application',
    };
  }

  // Check instance limit
  if (!checkInstanceLimit(app.id, app.maxInstances)) {
    return {
      type: 'launch_response',
      requestId: request.requestId,
      success: false,
      error: `Maximum instances (${app.maxInstances}) reached for ${app.name}`,
    };
  }

  // Verify executable exists
  if (!fs.existsSync(app.executablePath)) {
    return {
      type: 'launch_response',
      requestId: request.requestId,
      success: false,
      error: `Executable not found: ${app.executablePath}`,
    };
  }

  // Verify hash if provided
  if (!verifyExecutableHash(app.executablePath, app.hash)) {
    return {
      type: 'launch_response',
      requestId: request.requestId,
      success: false,
      error: 'Executable hash verification failed',
    };
  }

  // Prepare spawn options
  const spawnOptions: SpawnOptions = {
    cwd: app.workingDirectory || path.dirname(app.executablePath),
    env: {
      ...process.env,
      ...app.environment,
      ...request.env,
    },
    detached: false,
    windowsHide: false,
  };

  // Combine default args with request args
  const args = [...(app.args || []), ...(request.args || [])];

  try {
    const childProcess = spawn(app.executablePath, args, spawnOptions);

    if (!childProcess.pid) {
      throw new Error('Failed to get process PID');
    }

    const processInfo: NativeProcessInfo = {
      pid: childProcess.pid,
      appId: app.id,
      startTime: Date.now(),
      token: request.token,
      childProcess,
    };

    runningProcesses.set(childProcess.pid, processInfo);

    childProcess.on('exit', (code, signal) => {
      runningProcesses.delete(childProcess.pid!);
      console.log(`Process ${childProcess.pid} (${app.name}) exited with code ${code}, signal ${signal}`);
    });

    childProcess.on('error', (error) => {
      runningProcesses.delete(childProcess.pid!);
      console.error(`Process ${childProcess.pid} (${app.name}) error:`, error);
    });

    return {
      type: 'launch_response',
      requestId: request.requestId,
      success: true,
      pid: childProcess.pid,
    };
  } catch (error) {
    return {
      type: 'launch_response',
      requestId: request.requestId,
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function handleStatusRequest(request: StatusRequest, origin: string): StatusResponse {
  const validation = validatePairingToken(request.token, origin);
  if (!validation.valid) {
    return {
      type: 'status_response',
      requestId: request.requestId,
      running: false,
      error: validation.error,
    };
  }

  // Find process by token (in a real implementation, you'd track by requestId or appId)
  let foundProcess: NativeProcessInfo | undefined;
  for (const info of runningProcesses.values()) {
    if (info.token === request.token) {
      foundProcess = info;
      break;
    }
  }

  if (!foundProcess) {
    return {
      type: 'status_response',
      requestId: request.requestId,
      running: false,
    };
  }

  const uptime = Date.now() - foundProcess.startTime;
  let memoryUsage = 0;

  try {
    // On Windows, we can use tasklist or WMI to get memory
    // For now, return 0
  } catch {
    // Ignore
  }

  return {
    type: 'status_response',
    requestId: request.requestId,
    running: true,
    pid: foundProcess.pid,
    uptime,
    memoryUsage,
  };
}

export function handleListAppsRequest(request: ListAppsRequest, origin: string): ListAppsResponse {
  const validation = validatePairingToken(request.token, origin);
  if (!validation.valid) {
    return {
      type: 'list_apps_response',
      requestId: request.requestId,
      apps: [],
    };
  }

  const apps = getApprovedApps();
  const allowedApps = apps.filter((app) => validateOrigin(origin, app.allowedOrigins));

  return {
    type: 'list_apps_response',
    requestId: request.requestId,
    apps: allowedApps,
  };
}

export function terminateProcess(pid: number, token: string): boolean {
  const processInfo = runningProcesses.get(pid);
  if (!processInfo) return false;

  if (processInfo.token !== token) return false;

  try {
    processInfo.childProcess.kill('SIGTERM');
    return true;
  } catch {
    return false;
  }
}

export function getRunningProcesses(token?: string): NativeProcessInfo[] {
  const processes: NativeProcessInfo[] = [];
  for (const info of runningProcesses.values()) {
    if (!token || info.token === token) {
      processes.push(info);
    }
  }
  return processes;
}

export function registerRequestHandler(requestId: string, handler: (response: any) => void): void {
  requestHandlers.set(requestId, handler);
}

export function unregisterRequestHandler(requestId: string): void {
  requestHandlers.delete(requestId);
}

export function resolveRequest(requestId: string, response: any): boolean {
  const handler = requestHandlers.get(requestId);
  if (!handler) return false;

  handler(response);
  requestHandlers.delete(requestId);
  return true;
}