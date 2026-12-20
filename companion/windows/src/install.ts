//! WryxOS Windows Companion Installation Script
//!
//! Sets up the companion as a Windows service/startup application.

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as http from 'http';
import { execSync, spawn } from 'child_process';
import { getConfig } from './config';

const COMPANION_NAME = 'WryxOS Companion';
const COMPANION_EXECUTABLE = 'wryxos-companion.exe';
const RUNTIME_DEPENDENCIES = ['ws', 'node-pty'];

function getInstallPaths() {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const installDir = path.join(appData, 'WryxOS', 'Companion');
  const executablePath = path.join(installDir, COMPANION_EXECUTABLE);
  const configDir = path.join(os.homedir(), '.wryxos');
  const startupDir = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');

  return { installDir, executablePath, configDir, startupDir };
}

function copyRuntimeDependencies(installDir: string): void {
  // pnpm links packages into the project; dereference copies the real files so
  // the installed companion runs without depending on the repo path.
  const projectRoot = path.resolve(__dirname, '..');
  for (const dep of RUNTIME_DEPENDENCIES) {
    try {
      const pkgJsonPath = require.resolve(`${dep}/package.json`, { paths: [projectRoot] });
      const sourceDir = path.dirname(pkgJsonPath);
      const targetDir = path.join(installDir, 'node_modules', dep);
      fs.rmSync(targetDir, { recursive: true, force: true });
      fs.mkdirSync(path.dirname(targetDir), { recursive: true });
      fs.cpSync(sourceDir, targetDir, { recursive: true, force: true, dereference: true });
      console.log(`Copied runtime dependency: ${dep}`);
    } catch (error) {
      console.warn(`Failed to copy runtime dependency "${dep}":`, error);
    }
  }
}

function waitForHealth(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const attempt = () => {
      const req = http.get(
        { host: '127.0.0.1', port, path: '/health', timeout: 1000 },
        (res) => {
          res.resume();
          if (res.statusCode === 200) {
            resolve(true);
          } else if (Date.now() < deadline) {
            setTimeout(attempt, 300);
          } else {
            resolve(false);
          }
        },
      );
      req.on('error', () => {
        if (Date.now() < deadline) setTimeout(attempt, 300);
        else resolve(false);
      });
      req.on('timeout', () => {
        req.destroy();
      });
    };
    attempt();
  });
}

export async function installCompanion(): Promise<void> {
  console.log('Installing WryxOS Companion...');

  const { installDir, executablePath, configDir, startupDir } = getInstallPaths();

  // Create directories
  if (!fs.existsSync(installDir)) {
    fs.mkdirSync(installDir, { recursive: true });
    console.log(`Created install directory: ${installDir}`);
  }

  if (!fs.existsSync(configDir)) {
    fs.mkdirSync(configDir, { recursive: true });
    console.log(`Created config directory: ${configDir}`);
  }

  // Copy the built companion files so the launcher points at a real entrypoint.
  const distDir = __dirname;
  const entryPath = path.join(installDir, 'main.js');
  try {
    if (fs.existsSync(path.join(distDir, 'main.js'))) {
      fs.cpSync(distDir, installDir, { recursive: true });
      console.log(`Copied companion files from ${distDir}`);
      copyRuntimeDependencies(installDir);
    } else {
      console.warn('Built companion files (main.js) were not found; run "pnpm build" before installing.');
    }
  } catch (error) {
    console.warn('Failed to copy companion files:', error);
  }

  // Visible launcher for manual runs; prints logs to its console.
  const launcherScript = `@echo off\r\ncd /d "${installDir}"\r\nnode "${entryPath}" %*\r\n`;
  const launcherPath = path.join(installDir, 'wryxos-companion.bat');
  fs.writeFileSync(launcherPath, launcherScript);
  console.log('Created launcher script');

  // Hidden launcher used at login so no console window pops up.
  const nodeExe = process.execPath;
  const hiddenLauncherPath = path.join(installDir, 'wryxos-companion-hidden.vbs');
  const vbsQuote = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const hiddenLauncher = [
    'Set shell = CreateObject("WScript.Shell")',
    `shell.CurrentDirectory = ${vbsQuote(installDir)}`,
    `shell.Run ${vbsQuote(vbsQuote(nodeExe) + ' ' + vbsQuote(entryPath))}, 0, False`,
    '',
  ].join('\r\n');
  fs.writeFileSync(hiddenLauncherPath, hiddenLauncher);
  console.log('Created hidden launcher script');

  // Create startup shortcut that launches the hidden script at every logon.
  const shortcutPath = path.join(startupDir, 'WryxOS Companion.lnk');
  const wscriptPath = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wscript.exe');

  try {
    if (!fs.existsSync(startupDir)) fs.mkdirSync(startupDir, { recursive: true });
    // Use PowerShell to create shortcut
    const psScript = `
$WshShell = New-Object -comObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut("${shortcutPath}")
$Shortcut.TargetPath = "${wscriptPath}"
$Shortcut.Arguments = '"${hiddenLauncherPath}"'
$Shortcut.WorkingDirectory = "${installDir}"
$Shortcut.WindowStyle = 7
$Shortcut.Description = "WryxOS Companion - Secure Native Application Launcher"
$Shortcut.Save()
`;
    fs.writeFileSync(path.join(installDir, 'create-shortcut.ps1'), psScript);
    execSync(`powershell -ExecutionPolicy Bypass -File "${path.join(installDir, 'create-shortcut.ps1')}"`, { stdio: 'inherit' });
    console.log(`Created startup shortcut: ${shortcutPath}`);
  } catch (error) {
    console.warn('Failed to create startup shortcut:', error);
  }

  // Add firewall rule for the companion port
  try {
    const port = getConfig().port;
    execSync(`netsh advfirewall firewall add rule name="WryxOS Companion" dir=in action=allow protocol=TCP localport=${port} enable=yes`, { stdio: 'inherit' });
    console.log(`Added firewall rule for port ${port}`);
  } catch (error) {
    console.warn('Failed to add firewall rule (may require admin):', error);
  }

  // Save install info
  const installInfo = {
    version: '0.1.0',
    installDate: new Date().toISOString(),
    installDir,
    executablePath,
    configDir,
    launcherPath,
    hiddenLauncherPath,
    startupShortcutPath: shortcutPath,
    nodeExe,
  };
  fs.writeFileSync(path.join(configDir, 'install-info.json'), JSON.stringify(installInfo, null, 2));

  // Start it now (hidden) so the bridge is available without a reboot/logout.
  if (fs.existsSync(entryPath)) {
    try {
      const child = spawn(wscriptPath, [hiddenLauncherPath], {
        cwd: installDir,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
    } catch (error) {
      console.warn('Failed to start companion automatically:', error);
    }
    const port = getConfig().port;
    const healthy = await waitForHealth(port, 8000);
    if (healthy) {
      console.log(`Companion is running and healthy on ws://127.0.0.1:${port}`);
    } else {
      console.warn(`Companion did not respond on http://127.0.0.1:${port}/health yet; see ${installDir}`);
    }
  }

  console.log('');
  console.log('Installation complete!');
  console.log(`Install directory: ${installDir}`);
  console.log(`Config directory: ${configDir}`);
  console.log('');
  console.log('The companion will start automatically every time you sign in to Windows.');
  console.log('To start it manually now: wryxos-companion (or run the Startup shortcut).');
}

export async function uninstallCompanion(): Promise<void> {
  console.log('Uninstalling WryxOS Companion...');

  const { installDir, configDir } = getInstallPaths();

  // Remove firewall rule
  try {
    execSync('netsh advfirewall firewall delete rule name="WryxOS Companion"', { stdio: 'ignore' });
    console.log('Removed firewall rule');
  } catch {
    console.warn('Failed to remove firewall rule (may require admin)');
  }

  // Remove startup shortcut
  const { startupDir } = getInstallPaths();
  const shortcutPath = path.join(startupDir, 'WryxOS Companion.lnk');
  if (fs.existsSync(shortcutPath)) {
    fs.unlinkSync(shortcutPath);
    console.log('Removed startup shortcut');
  }

  // Remove install directory
  if (fs.existsSync(installDir)) {
    fs.rmSync(installDir, { recursive: true, force: true });
    console.log(`Removed install directory: ${installDir}`);
  }

  // Keep config directory but remove install info
  const installInfoPath = path.join(configDir, 'install-info.json');
  if (fs.existsSync(installInfoPath)) {
    fs.unlinkSync(installInfoPath);
  }

  console.log('');
  console.log('Uninstallation complete!');
  console.log('Note: Configuration and approved apps preserved in ~/.wryxos/');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args[0] === 'uninstall') {
    uninstallCompanion().catch(console.error);
  } else {
    installCompanion().catch(console.error);
  }
}