import { CodeFile, FsEntry, ProcessItem } from '../types/wryxos';

export const AVATAR_ALEX_SRC = '/avatar_alex_1797261702337.jpg';
export const WALLPAPER_SRC = '/wryxos_wallpaper_1797261702838.jpg';

const byteSize = (text: string): string => String(new TextEncoder().encode(text).length);

const BOOT_FILE = `import { loadBootPreferences, resolveStartupMode } from './bootPreferences';

export interface BootResult {
  ok: boolean;
  stage: BootStage;
  mode: BootMode;
  recovered: boolean;
  error?: string;
}

export class BootManager {
  async boot(mode?: BootMode): Promise<BootResult> {
    const target = mode ?? resolveStartupMode(loadBootPreferences());
    this.mode = target;
    return this.runBoot(target);
  }
}`;

const FS_FILE = `import { fsOp, fsApiVersion } from './kernextWasm';

export async function getApiVersion(): Promise<number> {
  return fsApiVersion();
}

export async function readFile(path: string) {
  const result = await fsOp({ op: 'readFile', path });
  if (!result.ok) throw new Error(result.error);
  return result.content;
}`;

const PACKAGES_FILE = `export async function fetchRegistry() {
  const remoteUrl = getRemoteRegistryUrl();
  if (!remoteUrl) return getBuiltinRegistry();

  try {
    const response = await fetch(remoteUrl, { cache: 'no-store' });
    if (!response.ok) throw new Error(\`HTTP \${response.status}\`);
    return parseRemoteRegistryPayload(await response.json());
  } catch {
    return getBuiltinRegistry();
  }
}`;

const SCHEMA_FILE = `import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  zones: defineTable({
    ownerKey: v.optional(v.string()),
    externalId: v.string(),
    name: v.string(),
  }).index('by_owner', ['ownerKey']),

  chatMessages: defineTable({
    ownerKey: v.optional(v.string()),
    zoneId: v.string(),
    channelId: v.string(),
    content: v.string(),
  }).index('by_owner_zone', ['ownerKey', 'zoneId']),
});`;

const WRYXOS_APP_FILE = `import { useEffect } from 'react';
import { bootManager } from './system/boot';

export function WryxOSDesktop() {
  useEffect(() => {
    void bootManager.boot('normal');
  }, []);

  return (
    <main className="relative h-full w-full">
      {/* Desktop shell mounts after the boot manager reports ready. */}
    </main>
  );
}`;

const PACKAGE_JSON_FILE = `{
  "name": "wryxhub",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "typecheck": "tsc -b",
    "test": "tsx --test src/utils/*.test.ts"
  },
  "dependencies": {
    "convex": "^1.51.2",
    "react": "^19.1.1",
    "react-dom": "^19.1.1"
  }
}`;

export const INITIAL_CODE_FILES: CodeFile[] = [
  {
    id: 'boot',
    name: 'boot.ts',
    path: 'src/devzone/wryxos/system/boot.ts',
    folder: 'src/devzone/wryxos/system',
    language: 'typescript',
    content: BOOT_FILE,
  },
  {
    id: 'fs-api',
    name: 'fs.ts',
    path: 'src/devzone/wryxos/system/fs.ts',
    folder: 'src/devzone/wryxos/system',
    language: 'typescript',
    content: FS_FILE,
  },
  {
    id: 'packages',
    name: 'packages.ts',
    path: 'src/devzone/wryxos/system/packages.ts',
    folder: 'src/devzone/wryxos/system',
    language: 'typescript',
    content: PACKAGES_FILE,
  },
  {
    id: 'schema',
    name: 'schema.ts',
    path: 'convex/schema.ts',
    folder: 'convex',
    language: 'typescript',
    content: SCHEMA_FILE,
  },
  {
    id: 'wryxos',
    name: 'App.tsx',
    path: 'src/devzone/wryxos/App.tsx',
    folder: 'src/devzone/wryxos',
    language: 'tsx',
    content: WRYXOS_APP_FILE,
  },
  {
    id: 'package-json',
    name: 'package.json',
    path: 'package.json',
    folder: '',
    language: 'json',
    content: PACKAGE_JSON_FILE,
  },
];

export const INITIAL_FS_ENTRIES: Record<string, FsEntry[]> = {
  '/home/wryx': [
    { name: 'Desktop', type: 'dir', path: '/home/wryx/Desktop', size: '4096', modified: 'Dec 14 07:01', permissions: 'drwxr-xr-x' },
    { name: 'Documents', type: 'dir', path: '/home/wryx/Documents', size: '4096', modified: 'Dec 14 06:40', permissions: 'drwxr-xr-x' },
    { name: 'Downloads', type: 'dir', path: '/home/wryx/Downloads', size: '4096', modified: 'Dec 14 06:55', permissions: 'drwxr-xr-x' },
    { name: 'projects', type: 'dir', path: '/home/wryx/projects', size: '4096', modified: 'Dec 14 07:08', permissions: 'drwxr-xr-x' },
  ],
  '/home/wryx/Desktop': [
    { name: 'WryxCode.desktop', type: 'file', path: '/home/wryx/Desktop/WryxCode.desktop', size: '412', modified: 'Dec 14 06:15', permissions: '-rw-r--r--' },
    { name: 'Terminal.desktop', type: 'file', path: '/home/wryx/Desktop/Terminal.desktop', size: '384', modified: 'Dec 14 06:15', permissions: '-rw-r--r--' },
  ],
  '/home/wryx/Documents': [
    { name: 'wryxos-architecture.md', type: 'file', path: '/home/wryx/Documents/wryxos-architecture.md', size: '2410', modified: 'Dec 14 06:42', permissions: '-rw-r--r--' },
  ],
  '/home/wryx/Downloads': [
    { name: 'kernext_core.wasm', type: 'file', path: '/home/wryx/Downloads/kernext_core.wasm', size: '193508', modified: 'Dec 17 22:36', permissions: '-rw-r--r--' },
  ],
  '/home/wryx/projects': [
    { name: 'wryxhub', type: 'dir', path: '/home/wryx/projects/wryxhub', size: '4096', modified: 'Dec 14 07:08', permissions: 'drwxr-xr-x' },
    { name: 'companion', type: 'dir', path: '/home/wryx/projects/companion', size: '4096', modified: 'Dec 14 06:30', permissions: 'drwxr-xr-x' },
  ],
  '/home/wryx/projects/wryxhub': [
    { name: 'convex', type: 'dir', path: '/home/wryx/projects/wryxhub/convex', size: '4096', modified: 'Dec 14 07:04', permissions: 'drwxr-xr-x' },
    { name: 'src', type: 'dir', path: '/home/wryx/projects/wryxhub/src', size: '4096', modified: 'Dec 14 07:08', permissions: 'drwxr-xr-x' },
    { name: 'terminal', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'package.json', type: 'file', path: '/home/wryx/projects/wryxhub/package.json', size: byteSize(PACKAGE_JSON_FILE), modified: 'Dec 14 06:58', permissions: '-rw-r--r--', linkedFileId: 'package-json' },
  ],
  // The pasted KERNEXT project that powers the WryxOS terminal.
  '/home/wryx/projects/wryxhub/terminal': [
    { name: 'apps', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/apps', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'crates', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/crates', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'docs', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/docs', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'scripts', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/scripts', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'Cargo.toml', type: 'file', path: '/home/wryx/projects/wryxhub/terminal/Cargo.toml', size: '1180', modified: 'Dec 16 09:12', permissions: '-rw-r--r--' },
    { name: 'AGENTS.md', type: 'file', path: '/home/wryx/projects/wryxhub/terminal/AGENTS.md', size: '8442', modified: 'Dec 16 09:12', permissions: '-rw-r--r--' },
    { name: 'README.md', type: 'file', path: '/home/wryx/projects/wryxhub/terminal/README.md', size: '4210', modified: 'Dec 16 09:12', permissions: '-rw-r--r--' },
  ],
  '/home/wryx/projects/wryxhub/terminal/crates': [
    { name: 'shell-core', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/crates/shell-core', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'shell-builtins', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/crates/shell-builtins', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'shell-runtime', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/crates/shell-runtime', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'shell-config', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/crates/shell-config', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'shell-api', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/crates/shell-api', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'shell-line-editor', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/crates/shell-line-editor', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
  ],
  '/home/wryx/projects/wryxhub/terminal/apps': [
    { name: 'shell-cli', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/apps/shell-cli', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'shell-server', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/apps/shell-server', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'web', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/apps/web', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'desktop', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal/apps/desktop', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
  ],
  '/home/wryx/projects/wryxhub/convex': [
    { name: 'schema.ts', type: 'file', path: '/home/wryx/projects/wryxhub/convex/schema.ts', size: byteSize(SCHEMA_FILE), modified: 'Dec 14 06:59', permissions: '-rw-r--r--', linkedFileId: 'schema' },
  ],
  '/home/wryx/projects/wryxhub/src': [
    { name: 'devzone', type: 'dir', path: '/home/wryx/projects/wryxhub/src/devzone', size: '4096', modified: 'Dec 14 07:08', permissions: 'drwxr-xr-x' },
  ],
  '/home/wryx/projects/wryxhub/src/devzone': [
    { name: 'wryxos', type: 'dir', path: '/home/wryx/projects/wryxhub/src/devzone/wryxos', size: '4096', modified: 'Dec 14 07:08', permissions: 'drwxr-xr-x' },
  ],
  '/home/wryx/projects/wryxhub/src/devzone/wryxos': [
    { name: 'App.tsx', type: 'file', path: '/home/wryx/projects/wryxhub/src/devzone/wryxos/App.tsx', size: byteSize(WRYXOS_APP_FILE), modified: 'Dec 14 07:08', permissions: '-rw-r--r--', linkedFileId: 'wryxos' },
    { name: 'system', type: 'dir', path: '/home/wryx/projects/wryxhub/src/devzone/wryxos/system', size: '4096', modified: 'Dec 14 07:08', permissions: 'drwxr-xr-x' },
  ],
  '/home/wryx/projects/wryxhub/src/devzone/wryxos/system': [
    { name: 'boot.ts', type: 'file', path: '/home/wryx/projects/wryxhub/src/devzone/wryxos/system/boot.ts', size: byteSize(BOOT_FILE), modified: 'Dec 14 07:08', permissions: '-rw-r--r--', linkedFileId: 'boot' },
    { name: 'fs.ts', type: 'file', path: '/home/wryx/projects/wryxhub/src/devzone/wryxos/system/fs.ts', size: byteSize(FS_FILE), modified: 'Dec 14 07:08', permissions: '-rw-r--r--', linkedFileId: 'fs-api' },
    { name: 'packages.ts', type: 'file', path: '/home/wryx/projects/wryxhub/src/devzone/wryxos/system/packages.ts', size: byteSize(PACKAGES_FILE), modified: 'Dec 14 07:08', permissions: '-rw-r--r--', linkedFileId: 'packages' },
  ],
  '/home/wryx/projects/companion': [
    { name: 'wryxbridge-protocol.md', type: 'file', path: '/home/wryx/projects/companion/wryxbridge-protocol.md', size: '1490', modified: 'Dec 14 06:30', permissions: '-rw-r--r--' },
  ],
};

// WryxOS runtime services tracked by the in-app process manager. These are
// browser-side services that actually exist in this build; host Linux
// processes are not visible to the browser and are not listed here.
export const INITIAL_PROCESSES: ProcessItem[] = [
  { pid: 1000, name: 'kernext-core', command: 'kernext-core.wasm — KERNEXT kernel', user: 'wryx', cpu: 0, memoryMb: 0, state: 'Running', protected: true },
  { pid: 1001, name: 'wryxfs', command: 'wryxfs — KERNEXT KernelFs + storage backend', user: 'wryx', cpu: 0, memoryMb: 0, state: 'Running', protected: true },
  { pid: 1002, name: 'wryxwm', command: 'wryxwm — desktop shell (React)', user: 'wryx', cpu: 0, memoryMb: 0, state: 'Running', protected: true },
];
