//! WryxOS Windows Companion Installation Script
//!
//! Sets up the companion as a Windows service/startup application.

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execSync } from 'child_process';

const COMPANION_NAME = 'WryxOS Companion';
const COMPANION_EXECUTABLE = 'wryxos-companion.exe';

function getInstallPaths() {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const installDir = path.join(appData, 'WryxOS', 'Companion');
  const executablePath = path.join(installDir, COMPANION_EXECUTABLE);
  const configDir = path.join(os.homedir(), '.wryxos');

  return { installDir, executablePath, configDir };
}

export async function installCompanion(): Promise<void> {
  console.log('Installing WryxOS Companion...');

  const { installDir, executablePath, configDir } = getInstallPaths();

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
  try {
    if (fs.existsSync(path.join(distDir, 'main.js'))) {
      fs.cpSync(distDir, installDir, { recursive: true });
      console.log(`Copied companion files from ${distDir}`);
    } else {
      console.warn('Built companion files (main.js) were not found; run "pnpm build" before installing.');
    }
  } catch (error) {
    console.warn('Failed to copy companion files:', error);
  }

  const launcherScript = `
@echo off
cd /d "${installDir}"
node "${path.join(installDir, 'main.js')}" %*
`;
  fs.writeFileSync(path.join(installDir, 'wryxos-companion.bat'), launcherScript);
  console.log('Created launcher script');

  // Create startup shortcut
  const startupDir = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
  const shortcutPath = path.join(startupDir, 'WryxOS Companion.lnk');

  try {
    // Use PowerShell to create shortcut
    const psScript = `
$WshShell = New-Object -comObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut("${shortcutPath}")
$Shortcut.TargetPath = "${path.join(installDir, 'wryxos-companion.bat')}"
$Shortcut.WorkingDirectory = "${installDir}"
$Shortcut.Description = "WryxOS Companion - Secure Native Application Launcher"
$Shortcut.Save()
`;
    fs.writeFileSync(path.join(installDir, 'create-shortcut.ps1'), psScript);
    execSync(`powershell -ExecutionPolicy Bypass -File "${path.join(installDir, 'create-shortcut.ps1')}"`, { stdio: 'inherit' });
    console.log('Created startup shortcut');
  } catch (error) {
    console.warn('Failed to create startup shortcut:', error);
  }

  // Add firewall rule for the companion port
  try {
    const config = await import('./config');
    const port = config.getConfig().port;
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
  };
  fs.writeFileSync(path.join(configDir, 'install-info.json'), JSON.stringify(installInfo, null, 2));

  console.log('');
  console.log('Installation complete!');
  console.log(`Install directory: ${installDir}`);
  console.log(`Config directory: ${configDir}`);
  console.log('');
  console.log('To start the companion, run: wryxos-companion');
  console.log('Or restart your computer to launch automatically.');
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
  const startupDir = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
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