//! WryxOS Windows Companion - Main Entry Point
//!
//! Secure native application launcher for WryxOS.

import { startServer } from './server';
import { getConfig, resetConfig, getApprovedApps } from './config';
import { installCompanion, uninstallCompanion } from './install';

async function main(): Promise<void> {
  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log('║  WryxOS Windows Companion v0.1.0                            ║');
  console.log('║  Secure Native Application Launcher                         ║');
  console.log('╚═══════════════════════════════════════════════════════════╝');
  console.log('');

  // Initialize configuration
  const config = getConfig();
  console.log(`Configuration loaded:`);
  console.log(`  Host: ${config.host}`);
  console.log(`  Port: ${config.port}`);
  console.log(`  Log level: ${config.logLevel}`);
  console.log(`  WSL integration: ${config.wslEnabled === false ? 'disabled' : 'enabled'}`);
  console.log(`  TLS: ${config.tlsCertPath && config.tlsKeyPath ? 'wss/https' : 'ws/http (loopback only)'}`);
  console.log('');

  // Initialize approved apps
  const apps = getApprovedApps();
  console.log(`Approved applications: ${apps.length}`);
  for (const app of apps) {
    console.log(`  - ${app.name} (${app.id}) [${app.category}]`);
  }
  console.log('');

  // Handle graceful shutdown
  const shutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}, shutting down gracefully...`);
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  try {
    await startServer();
    console.log('Companion server started successfully.');
    console.log('Waiting for connections from WryxOS...');
  } catch (error) {
    console.error('Failed to start companion server:', error);
    process.exit(1);
  }
}

// CLI commands
if (require.main === module) {
  const args = process.argv.slice(2);
  const command = args[0];

  switch (command) {
    case 'install': {
      void installCompanion().catch((error) => {
        console.error('Installation failed:', error);
        process.exit(1);
      });
      break;
    }
    case 'uninstall': {
      void uninstallCompanion().catch((error) => {
        console.error('Uninstallation failed:', error);
        process.exit(1);
      });
      break;
    }
    case 'config': {
      const config = getConfig();
      console.log(JSON.stringify(config, null, 2));
      break;
    }
    case 'add-app': {
      // Interactive app addition
      console.log('Add approved application (not implemented in CLI yet; edit ~/.wryxos/approved-apps.json)');
      break;
    }
    case 'list-apps': {
      const apps = getApprovedApps();
      console.log('Approved Applications:');
      for (const app of apps) {
        console.log(`  ${app.id}: ${app.name} -> ${app.executablePath}`);
      }
      break;
    }
    case 'reset-config': {
      resetConfig();
      console.log('Configuration reset to defaults (~/.wryxos/companion-config.json removed)');
      break;
    }
    default: {
      main().catch((error) => {
        console.error('Fatal error:', error);
        process.exit(1);
      });
    }
  }
}

export { main };