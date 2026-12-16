import { CodeFile, FsEntry, ProcessItem } from '../types/wryxos';

export const AVATAR_ALEX_SRC = '/avatar_alex_1797261702337.jpg';
export const WALLPAPER_SRC = '/wryxos_wallpaper_1797261702838.jpg';

export const INITIAL_CODE_FILES: CodeFile[] = [
  {
    id: 'desktop-session',
    name: 'desktop-session.ts',
    path: 'src/dev-zone/desktop-session.ts',
    folder: 'src/dev-zone',
    language: 'typescript',
    content: `export async function connectVncSession(vmId: string) {
  const token = await convex.action(api.vm.issueToken, { vmId });
  const socket = new WebSocket(token.wssEndpoint);
  socket.binaryType = "arraybuffer";
  return { socket, expiresAt: token.expiresAt };
}`,
  },
  {
    id: 'vm',
    name: 'vm.ts',
    path: 'convex/vm.ts',
    folder: 'convex',
    language: 'typescript',
    content: `import { action } from "./_generated/server";
import { v } from "convex/values";

export const issueVncSession = action({
  args: { vmId: v.id("vms") },
  handler: async (ctx, { vmId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthorized");
    return await provisioner.createShortLivedToken(vmId, identity.subject);
  },
});`,
  },
  {
    id: 'schema',
    name: 'schema.ts',
    path: 'convex/schema.ts',
    folder: 'convex',
    language: 'typescript',
    content: `import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  vms: defineTable({
    ownerId: v.string(),
    hostname: v.string(),
    region: v.string(),
    status: v.union(v.literal("running"), v.literal("stopped")),
    vcpus: v.number(),
    memoryGb: v.number(),
  }).index("by_owner", ["ownerId"]),
});`,
  },
  {
    id: 'wryxos',
    name: 'WryxOS.tsx',
    path: 'src/dev-zone/WryxOS.tsx',
    folder: 'src/dev-zone',
    language: 'tsx',
    content: `import { useEffect, useState } from "react";
import { connectVncSession } from "./desktop-session";

export function WryxOSDesktop({ vmId }: { vmId: string }) {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    connectVncSession(vmId).then(() => setConnected(true));
  }, [vmId]);

  return (
    <div className="relative h-full w-full bg-dark-surface">
      <span>{connected ? "noVNC Live" : "Connecting..."}</span>
    </div>
  );
}`,
  },
  {
    id: 'package-json',
    name: 'package.json',
    path: 'package.json',
    folder: '',
    language: 'json',
    content: `{
  "name": "wryxhub-cloud-workspace",
  "version": "2.4.0",
  "private": true,
  "scripts": {
    "dev": "vite --port=3000",
    "convex": "convex dev",
    "build": "vite build"
  },
  "dependencies": {
    "convex": "^1.17.4",
    "react": "^19.0.1"
  }
}`,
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
    { name: 'architecture-notes.md', type: 'file', path: '/home/wryx/Documents/architecture-notes.md', size: '2410', modified: 'Dec 14 06:42', permissions: '-rw-r--r--' },
  ],
  '/home/wryx/Downloads': [
    { name: 'ubuntu-24.04-cloud.tar.zst', type: 'file', path: '/home/wryx/Downloads/ubuntu-24.04-cloud.tar.zst', size: '4194304', modified: 'Dec 13 22:18', permissions: '-rw-r--r--' },
  ],
  '/home/wryx/projects': [
    { name: 'wryxhub', type: 'dir', path: '/home/wryx/projects/wryxhub', size: '4096', modified: 'Dec 14 07:08', permissions: 'drwxr-xr-x' },
    { name: 'vm-provisioner', type: 'dir', path: '/home/wryx/projects/vm-provisioner', size: '4096', modified: 'Dec 14 06:30', permissions: 'drwxr-xr-x' },
    { name: 'docker-compose.yml', type: 'file', path: '/home/wryx/projects/docker-compose.yml', size: '1240', modified: 'Dec 14 06:12', permissions: '-rw-r--r--' },
  ],
  '/home/wryx/projects/wryxhub': [
    { name: 'convex', type: 'dir', path: '/home/wryx/projects/wryxhub/convex', size: '4096', modified: 'Dec 14 07:04', permissions: 'drwxr-xr-x' },
    { name: 'src', type: 'dir', path: '/home/wryx/projects/wryxhub/src', size: '4096', modified: 'Dec 14 07:08', permissions: 'drwxr-xr-x' },
    { name: 'terminal', type: 'dir', path: '/home/wryx/projects/wryxhub/terminal', size: '4096', modified: 'Dec 16 09:12', permissions: 'drwxr-xr-x' },
    { name: 'package.json', type: 'file', path: '/home/wryx/projects/wryxhub/package.json', size: '1842', modified: 'Dec 14 06:58', permissions: '-rw-r--r--', linkedFileId: 'package-json' },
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
    { name: 'vm.ts', type: 'file', path: '/home/wryx/projects/wryxhub/convex/vm.ts', size: '940', modified: 'Dec 14 07:04', permissions: '-rw-r--r--', linkedFileId: 'vm' },
    { name: 'schema.ts', type: 'file', path: '/home/wryx/projects/wryxhub/convex/schema.ts', size: '780', modified: 'Dec 14 06:59', permissions: '-rw-r--r--', linkedFileId: 'schema' },
  ],
  '/home/wryx/projects/wryxhub/src': [
    { name: 'desktop-session.ts', type: 'file', path: '/home/wryx/projects/wryxhub/src/desktop-session.ts', size: '620', modified: 'Dec 14 07:08', permissions: '-rw-r--r--', linkedFileId: 'desktop-session' },
    { name: 'WryxOS.tsx', type: 'file', path: '/home/wryx/projects/wryxhub/src/WryxOS.tsx', size: '1120', modified: 'Dec 14 07:08', permissions: '-rw-r--r--', linkedFileId: 'wryxos' },
  ],
  '/home/wryx/projects/vm-provisioner': [
    { name: 'kvm-namespace.sh', type: 'file', path: '/home/wryx/projects/vm-provisioner/kvm-namespace.sh', size: '1490', modified: 'Dec 14 06:30', permissions: '-rwxr-xr-x' },
  ],
};

export const INITIAL_PROCESSES: ProcessItem[] = [
  { pid: 1188, name: 'x11vnc', command: '/usr/bin/x11vnc -display :0 -rfbport 5900', user: 'wryx', cpu: 11.8, memoryMb: 264, state: 'Running', protected: true },
  { pid: 1842, name: 'chromium-browser', command: '/usr/bin/chromium --app=http://localhost:3000', user: 'wryx', cpu: 8.4, memoryMb: 612, state: 'Running' },
  { pid: 1042, name: 'node wryx-agent.js', command: 'node /opt/wryx/wryx-agent.js', user: 'wryx', cpu: 4.2, memoryMb: 172, state: 'Running', protected: true },
  { pid: 1620, name: 'vite-dev-server', command: 'node node_modules/.bin/vite --port 3000', user: 'wryx', cpu: 3.1, memoryMb: 148, state: 'Running' },
  { pid: 1409, name: 'wryxterm', command: 'wryxterm', user: 'wryx', cpu: 0.3, memoryMb: 5.4, state: 'Sleeping' },
  { pid: 904, name: 'novnc-proxy', command: '/usr/bin/websockify 6080 localhost:5900', user: 'wryx', cpu: 0.6, memoryMb: 38, state: 'Running', protected: true },
];

