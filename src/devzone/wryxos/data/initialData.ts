import avatarUser from '../assets/images/avatar_user_1797282079853.jpg';
import wallpaperAurora from '../assets/images/wallpaper_aurora_light_1797282076558.jpg';
import wallpaperCyber from '../assets/images/wallpaper_cyber_grid_1797282076842.jpg';
import wallpaperGeometric from '../assets/images/wallpaper_geometric_violet_1797282077185.jpg';
import {
  AppDefinition,
  DesktopIconState,
  FileSystemMap,
  MailMessage,
  NotificationItem,
  ProcessItem,
  StoreApp,
  WallpaperKey,
  WidgetState,
  WindowState,
} from '../types/os';

export const USER_AVATAR = avatarUser;

export const WALLPAPERS: Record<
  WallpaperKey,
  { name: string; src: string; modeHint: 'light' | 'dark' | 'cyber' }
> = {
  geometric: {
    name: 'Violet Prism',
    src: wallpaperGeometric,
    modeHint: 'dark',
  },
  cyber: {
    name: 'Cyber Horizon',
    src: wallpaperCyber,
    modeHint: 'cyber',
  },
  aurora: {
    name: 'Aurora Glass',
    src: wallpaperAurora,
    modeHint: 'light',
  },
};

export const APPS: AppDefinition[] = [
  { id: 'files', name: 'WryxOS Files', icon: 'folder_open', category: 'system', color: 'text-light-primary dark:text-dark-primary' },
  { id: 'browser', name: 'WryxOS Browser', icon: 'public', category: 'productivity', color: 'text-cyan-glow' },
  { id: 'terminal', name: 'WryxOS Terminal', icon: 'terminal', category: 'system', color: 'text-cyber-neon' },
  { id: 'settings', name: 'WryxOS Settings', icon: 'settings', category: 'system', color: 'text-light-on-surface-variant dark:text-dark-on-surface-variant' },
  { id: 'store', name: 'WryxOS Store', icon: 'shopping_bag', category: 'productivity', color: 'text-light-secondary dark:text-dark-secondary' },
  { id: 'mail', name: 'WryxOS Mail', icon: 'mail', category: 'productivity', color: 'text-light-primary dark:text-dark-primary' },
  { id: 'calendar', name: 'WryxOS Calendar', icon: 'calendar_month', category: 'productivity', color: 'text-light-error dark:text-dark-error' },
  { id: 'photos', name: 'WryxOS Photos', icon: 'photo_library', category: 'productivity', color: 'text-light-secondary dark:text-dark-secondary' },
  { id: 'music', name: 'WryxOS Music', icon: 'music_note', category: 'productivity', color: 'text-light-tertiary dark:text-dark-tertiary' },
  { id: 'monitor', name: 'WryxOS Monitor', icon: 'monitoring', category: 'system', color: 'text-cyan-glow' },
  { id: 'cyber', name: 'WryxOS Cyber Center', icon: 'shield_lock', category: 'security', color: 'text-cyber-neon' },
];

export const INITIAL_FILES: FileSystemMap = {
  '/home/alex': [
    { name: 'Documents', type: 'folder', size: '--', modified: 'Today, 10:15 AM' },
    { name: 'Projects', type: 'folder', size: '--', modified: 'Today, 09:42 AM' },
    { name: 'CyberVault', type: 'folder', size: '--', modified: 'Yesterday' },
    {
      name: 'wryxoc',
      type: 'folder',
      size: '--',
      modified: 'Just now',
      preview: 'Directory renamed from "noa" to "wryxoc".\nContains workspace modules and enclave configs.',
    },
    { name: 'Downloads', type: 'folder', size: '--', modified: 'Dec 12' },
    {
      name: 'kernel_audit_2026.log',
      type: 'log',
      size: '48 KB',
      modified: 'Today, 12:10 PM',
      preview:
        '[INFO] WryxOSKernel 6.12 LTS boot verified\n[OK] Zero-Trust Sandbox initialized\n[OK] WireGuard interface wg0 up (10.8.0.2)\n[PASS] No unsigned kernel modules loaded.',
    },
    {
      name: 'architecture_spec.md',
      type: 'doc',
      size: '14 KB',
      modified: 'Dec 13',
      preview:
        '# WryxOS Spatial Kernel\n\nModular microkernel architecture with isolated user-space drivers, adaptive glass compositor, and hardware-backed enclave telemetry.',
    },
    {
      name: 'network_topology.json',
      type: 'code',
      size: '6.2 KB',
      modified: 'Dec 11',
      preview: '{\n  "gateway": "192.168.1.1",\n  "nodes": 6,\n  "firewall": "strict",\n  "tls": "1.3"\n}',
    },
  ],
  '/home/alex/wryxoc': [
    {
      name: 'wryxoc_manifest.json',
      type: 'code',
      size: '3.4 KB',
      modified: 'Just now',
      preview: '{\n  "workspace": "wryxoc",\n  "previousName": "noa",\n  "enclave": "verified"\n}',
    },
    {
      name: 'notes.md',
      type: 'doc',
      size: '1.9 KB',
      modified: 'Today',
      preview: '# wryxoc\n\nRenamed from noa via WryxOS Files Explorer.',
    },
  ],
  '/home/alex/Documents': [
    {
      name: 'Q4_Security_Briefing.pdf',
      type: 'doc',
      size: '1.8 MB',
      modified: 'Dec 10',
      preview: 'Confidential internal security posture summary for Q4 2026.',
    },
    {
      name: 'WryxOS_Shortcuts.txt',
      type: 'doc',
      size: '2.1 KB',
      modified: 'Dec 08',
      preview: 'Meta+Space: Launcher | Meta+E: Files | Meta+T: Terminal | Meta+D: Desktop | Alt+Tab: Switch',
    },
  ],
  '/home/alex/Projects': [
    { name: 'wryxos-compositor', type: 'folder', size: '--', modified: 'Today' },
    {
      name: 'zero-trust-daemon.rs',
      type: 'code',
      size: '24 KB',
      modified: 'Yesterday',
      preview: 'pub fn verify_enclave_signature(pkt: &Packet) -> bool {\n    pkt.hash_valid() && pkt.port_allowed()\n}',
    },
  ],
  '/home/alex/Projects/wryxos-compositor': [
    {
      name: 'glass_shader.wgsl',
      type: 'code',
      size: '8.7 KB',
      modified: 'Today',
      preview: '@fragment\nfn fs_main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {\n  return frosted_blur(uv, 20.0);\n}',
    },
  ],
  '/home/alex/CyberVault': [
    {
      name: 'firewall_rules.conf',
      type: 'code',
      size: '4.5 KB',
      modified: 'Today',
      preview: 'DENY INCOMING ANY PORT 22\nALLOW OUTBOUND HTTPS 443\nALLOW WIREGUARD UDP 51820',
    },
    {
      name: 'enclave_keys.pub',
      type: 'log',
      size: '1.2 KB',
      modified: 'Dec 01',
      preview: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIWryxOS2026SecureEnclave',
    },
  ],
  '/home/alex/Downloads': [
    {
      name: 'wryxos-sdk-2.6.tar.gz',
      type: 'archive',
      size: '142 MB',
      modified: 'Dec 12',
      preview: 'Compressed developer SDK archive.',
    },
  ],
};

export const INITIAL_WINDOWS: WindowState[] = [
  {
    id: 'win-files',
    appId: 'files',
    title: 'WryxOS Files',
    x: 120,
    y: 18,
    w: 820,
    h: 492,
    minW: 440,
    minH: 320,
    minimized: false,
    maximized: false,
    z: 24,
  },
  {
    id: 'win-monitor',
    appId: 'monitor',
    title: 'WryxOS Monitor',
    x: 520,
    y: 268,
    w: 560,
    h: 400,
    minW: 380,
    minH: 300,
    minimized: false,
    maximized: false,
    z: 22,
  },
];

export const INITIAL_DESKTOP_ICONS: DesktopIconState[] = [
  { id: 'ico-home', label: 'Home', icon: 'home', appId: 'files', arg: '/home/alex', x: 24, y: 24 },
  { id: 'ico-projects', label: 'Projects', icon: 'code', appId: 'files', arg: '/home/alex/Projects', x: 24, y: 120 },
  { id: 'ico-vault', label: 'CyberVault', icon: 'encrypted', appId: 'cyber', x: 24, y: 216 },
  { id: 'ico-term', label: 'Terminal', icon: 'terminal', appId: 'terminal', x: 24, y: 312 },
  { id: 'ico-trash', label: 'Recycle Bin', icon: 'delete', appId: 'files', arg: '/home/alex/Downloads', x: 24, y: 408 },
];

export const INITIAL_WIDGETS: WidgetState[] = [
  { id: 'w-clock', type: 'clock', title: 'System Clock', x: 1120, y: 24, visible: true },
  { id: 'w-cyber', type: 'cyber', title: 'Cyber Shield', x: 1120, y: 164, visible: true },
  { id: 'w-notes', type: 'notes', title: 'Quick Notes', x: 1120, y: 304, visible: true },
  { id: 'w-perf', type: 'perf', title: 'CPU & Memory', x: 1120, y: 468, visible: false },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n1',
    title: 'Zero-Trust Firewall Active',
    body: 'All 14 outbound rules verified. 0 anomalies.',
    time: '2m ago',
    type: 'security',
  },
  {
    id: 'n2',
    title: 'WryxOS 2.6.1 Ready',
    body: 'Adaptive compositor & kernel security patch.',
    time: '18m ago',
    type: 'update',
  },
  {
    id: 'n3',
    title: 'Download Complete',
    body: 'wryxos-sdk-2.6.tar.gz saved to Downloads.',
    time: '1h ago',
    type: 'download',
  },
];

export const INITIAL_STORE_APPS: StoreApp[] = [
  {
    id: 's1',
    name: 'WireGuard Studio',
    cat: 'Security',
    ver: '4.2',
    installed: true,
    desc: 'Visual mesh VPN tunnel manager with live latency graphs.',
  },
  {
    id: 's2',
    name: 'Helix Code',
    cat: 'Developer',
    ver: '2.1',
    installed: false,
    desc: 'GPU-accelerated modal code editor with built-in LSP.',
  },
  {
    id: 's3',
    name: 'PacketLens',
    cat: 'Security',
    ver: '1.9',
    installed: false,
    desc: 'Safe educational packet inspector for local sandbox interfaces.',
  },
  {
    id: 's4',
    name: 'Aurora Notes',
    cat: 'Workspace',
    ver: '3.0',
    installed: true,
    desc: 'Encrypted local-first markdown notebook.',
  },
];

export const INITIAL_PROCESSES: ProcessItem[] = [
  { pid: 104, name: 'wryxos-compositor', cpu: '4.2%', mem: '310 MB', status: 'Running' },
  { pid: 218, name: 'zero-trust-daemon', cpu: '1.8%', mem: '128 MB', status: 'Protected' },
  { pid: 412, name: 'wryxos-files-idx', cpu: '0.9%', mem: '94 MB', status: 'Idle' },
  { pid: 689, name: 'wryxos-terminal', cpu: '1.1%', mem: '68 MB', status: 'Running' },
  { pid: 804, name: 'telemetry-agent', cpu: '2.4%', mem: '112 MB', status: 'Running' },
];

export const INITIAL_MAILS: MailMessage[] = [
  {
    id: 'm1',
    from: 'WryxOS Security Team',
    email: 'security@wryxos.local',
    sub: 'Weekly Enclave Integrity Report',
    time: '11:20 AM',
    unread: true,
    body: 'All hardware-backed enclave keys rotated cleanly at 04:00 UTC. Zero unauthorized outbound socket attempts were observed across interface wg0.',
  },
  {
    id: 'm2',
    from: 'Kernel Maintainers',
    email: 'kernel@wryxos.local',
    sub: 'WryxOSKernel 6.12.4 LTS Released',
    time: 'Yesterday',
    body: 'WryxOSKernel 6.12.4 introduces lower-latency frosted glass compositing and improved ARM/x86_64 scheduler isolation for sandboxed desktop windows.',
  },
  {
    id: 'm3',
    from: 'Design Studio',
    email: 'design@wryxos.local',
    sub: 'Adaptive Glass Tokens v2',
    time: 'Dec 11',
    body: 'Updated color elevation scales for Violet Prism, Cyber Horizon, and Aurora Glass themes are now live across all WryxOS system applications.',
  },
];

export const MUSIC_TRACKS = [
  { title: 'Aurora Drift', artist: 'Ambient Synth', duration: '03:42' },
  { title: 'Zero-Trust Pulse', artist: 'Cyberwave', duration: '04:15' },
  { title: 'Kernel Rain', artist: 'Lo-Fi Focus', duration: '02:58' },
];
