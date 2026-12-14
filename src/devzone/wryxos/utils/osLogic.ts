import {
  AppId,
  FileItem,
  FileSystemMap,
  IconColorConfig,
  IconColorPreset,
  TerminalLine,
  TerminalTab,
  ThemeMode,
  WallpaperKey,
} from '../types/os';

export interface IconPresetDefinition {
  id: Exclude<IconColorPreset, 'custom'>;
  label: string;
  swatch: string;
  hex: string | null;
}

export const ICON_COLOR_PRESETS: IconPresetDefinition[] = [
  { id: 'default', label: 'WryxOS Multi', swatch: 'linear-gradient(135deg,#A1C9FF,#10B981,#D3BBFF)', hex: null },
  { id: 'cobalt', label: 'Cobalt', swatch: '#60A5FA', hex: '#60A5FA' },
  { id: 'emerald', label: 'Cyber Neon', swatch: '#10B981', hex: '#10B981' },
  { id: 'violet', label: 'Prism Violet', swatch: '#C084FC', hex: '#C084FC' },
  { id: 'cyan', label: 'Holo Cyan', swatch: '#22D3EE', hex: '#22D3EE' },
  { id: 'amber', label: 'Solar Amber', swatch: '#FBBF24', hex: '#FBBF24' },
  { id: 'rose', label: 'Crimson Rose', swatch: '#FB7185', hex: '#FB7185' },
  { id: 'mono', label: 'Silver Mono', swatch: '#CBD5E1', hex: '#CBD5E1' },
];

export const DEFAULT_ICON_COLORS: IconColorConfig = {
  preset: 'default',
  customHex: '#A1C9FF',
  perApp: {},
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeHexColor(input: string, fallback = '#A1C9FF'): string {
  const trimmed = input.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function resolveIconColor(
  config: IconColorConfig,
  appId?: AppId
): string | undefined {
  if (appId) {
    const override = config.perApp[appId];
    if (override && HEX_COLOR_RE.test(override)) {
      return override;
    }
  }
  if (config.preset === 'default') return undefined;
  if (config.preset === 'custom') {
    return normalizeHexColor(config.customHex);
  }
  const found = ICON_COLOR_PRESETS.find((p) => p.id === config.preset);
  return found?.hex ?? undefined;
}

export function getNextTheme(current: ThemeMode): ThemeMode {
  const order: ThemeMode[] = ['dark', 'cyber', 'light'];
  return order[(order.indexOf(current) + 1) % order.length];
}

export function resolveThemeTransition(
  mode: ThemeMode,
  currentWallpaper: WallpaperKey
): { theme: ThemeMode; wallpaper: WallpaperKey; matrixEnabled: boolean } {
  if (mode === 'cyber') {
    return { theme: 'cyber', wallpaper: 'cyber', matrixEnabled: true };
  }
  if (mode === 'light') {
    return {
      theme: 'light',
      wallpaper: currentWallpaper === 'cyber' || currentWallpaper === 'geometric' ? 'aurora' : currentWallpaper,
      matrixEnabled: false,
    };
  }
  return {
    theme: 'dark',
    wallpaper: currentWallpaper === 'aurora' || currentWallpaper === 'cyber' ? 'geometric' : currentWallpaper,
    matrixEnabled: false,
  };
}

export function filterAndSortFiles(
  items: FileItem[],
  searchQuery: string,
  sortMode: 'name' | 'type'
): FileItem[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = q ? items.filter((f) => f.name.toLowerCase().includes(q)) : items;
  return [...filtered].sort((a, b) => {
    if (sortMode === 'name') {
      return (
        (a.type === 'folder' ? -1 : 1) - (b.type === 'folder' ? -1 : 1) ||
        a.name.localeCompare(b.name)
      );
    }
    return a.type.localeCompare(b.type) || a.name.localeCompare(b.name);
  });
}

export function renameFileInMap(
  filesMap: FileSystemMap,
  dirPath: string,
  oldName: string,
  newName: string
): { nextMap: FileSystemMap; updatedItem: FileItem | null } {
  const trimmed = newName.trim();
  const dir = filesMap[dirPath] || [];
  const target = dir.find((x) => x.name === oldName);
  if (!target || !trimmed || trimmed === oldName) {
    return { nextMap: filesMap, updatedItem: null };
  }
  const updatedItem: FileItem = { ...target, name: trimmed, modified: 'Just now' };
  const nextMap: FileSystemMap = {
    ...filesMap,
    [dirPath]: dir.map((x) => (x.name === oldName ? updatedItem : x)),
  };
  if (target.type === 'folder' && filesMap[`${dirPath}/${oldName}`]) {
    nextMap[`${dirPath}/${trimmed}`] = filesMap[`${dirPath}/${oldName}`];
    delete nextMap[`${dirPath}/${oldName}`];
  }
  return { nextMap, updatedItem };
}

export function executeTerminalCommand(
  tab: TerminalTab,
  rawCmd: string,
  filesMap: FileSystemMap,
  theme: ThemeMode
): { nextTab: TerminalTab; themeChange?: ThemeMode } {
  const cmd = rawCmd.trim();
  if (!cmd) return { nextTab: tab };

  const promptPrefix = `alex@wryxos:${tab.cwd === '/home/alex' ? '~' : tab.cwd}$ ${cmd}`;
  const nextHistory = [...tab.history, cmd];
  const parts = cmd.split(/\s+/);
  const base = parts[0].toLowerCase();
  const arg = parts.slice(1).join(' ');

  if (base === 'clear') {
    return { nextTab: { ...tab, history: nextHistory, lines: [] } };
  }

  const newLines: TerminalLine[] = [...tab.lines, { type: 'cmd', text: promptPrefix }];
  let nextCwd = tab.cwd;
  let themeChange: ThemeMode | undefined;

  if (base === 'help') {
    newLines.push({
      type: 'out',
      text: 'Available commands:\n  help          Show this help\n  neofetch      Display WryxOS system info\n  ls            List current directory\n  pwd           Print working directory\n  cd <dir>      Change directory\n  cat <file>    Inspect file preview\n  whoami        Show active user\n  date          Show system date/time\n  scan          Run safe simulated security audit\n  netstat       Show active local sockets\n  ping <host>   Safe simulated ICMP check\n  theme <mode>  Switch theme (dark | cyber | light)\n  clear         Clear terminal buffer',
    });
  } else if (base === 'pwd') {
    newLines.push({ type: 'out', text: tab.cwd });
  } else if (base === 'whoami') {
    newLines.push({
      type: 'out',
      text: 'alex (uid=1000, groups=wheel,sec-architect,wryxos)',
    });
  } else if (base === 'date') {
    newLines.push({ type: 'out', text: new Date().toString() });
  } else if (base === 'ls') {
    const list = filesMap[tab.cwd] || [];
    newLines.push({
      type: 'out',
      text: list.map((i) => (i.type === 'folder' ? `${i.name}/` : i.name)).join('   '),
    });
  } else if (base === 'cd') {
    if (!arg || arg === '~') nextCwd = '/home/alex';
    else if (arg === '..') {
      const p = tab.cwd.split('/').filter(Boolean);
      nextCwd = p.length > 2 ? '/' + p.slice(0, -1).join('/') : '/home/alex';
    } else if (filesMap[`${tab.cwd}/${arg}`]) nextCwd = `${tab.cwd}/${arg}`;
    else newLines.push({ type: 'err', text: `cd: no such directory: ${arg}` });
  } else if (base === 'cat') {
    const item = (filesMap[tab.cwd] || []).find((f) => f.name === arg);
    if (item && item.preview) newLines.push({ type: 'out', text: item.preview });
    else newLines.push({ type: 'err', text: `cat: ${arg || '(missing)'}: No readable file` });
  } else if (base === 'neofetch') {
    newLines.push({
      type: 'out',
      text: ` __        __                 ___  ____  \n \\ \\      / / __ _   ___  __ / _ \\/ ___| \n  \\ \\ /\\ / / '__| | | \\ \\/ /| | | \\___ \\ \n   \\ V  V /| |  | |_| |>  < | |_| |___) |\n    \\_/\\_/ |_|   \\__, /_/\\_\\ \\___/|____/ \n                 |___/                   \n\n OS: WryxOS 2.6.0 LTS (x86_64)\n Kernel: WryxOSKernel 6.12.4-cyber\n Theme: ${theme.toUpperCase()}\n CPU: WryxOSSilicon M4 Ultra (12 cores)\n Memory: 11.4 GiB / 32.0 GiB`,
    });
  } else if (base === 'scan') {
    newLines.push({
      type: 'ok',
      text: '[SAFE AUDIT] Scanning local interfaces...\n[PASS] Firewall: ACTIVE (14 rules)\n[PASS] Enclave Integrity: VERIFIED\n[OK] 0 unauthorized listeners detected.',
    });
  } else if (base === 'netstat') {
    newLines.push({
      type: 'out',
      text: 'Proto  Local Address        State\ntcp6   127.0.0.1:443        LISTEN (wryxos-enclave)\nudp    10.8.0.2:51820       ESTABLISHED (wg0)',
    });
  } else if (base === 'ping') {
    const host = arg || 'wryxos.local';
    newLines.push({
      type: 'ok',
      text: `PING ${host}: 56 data bytes\n64 bytes from ${host}: icmp_seq=0 ttl=64 time=1.42 ms\n64 bytes from ${host}: icmp_seq=1 ttl=64 time=1.38 ms`,
    });
  } else if (base === 'theme') {
    if (arg === 'light' || arg === 'dark' || arg === 'cyber') {
      themeChange = arg;
      newLines.push({
        type: 'ok',
        text: `Theme switched to ${arg.toUpperCase()} mode.`,
      });
    } else {
      newLines.push({ type: 'err', text: 'Usage: theme <dark|cyber|light>' });
    }
  } else if (base === 'echo') {
    newLines.push({ type: 'out', text: arg });
  } else {
    newLines.push({
      type: 'err',
      text: `wryxos-zsh: command not found: ${base}. Type "help" for commands.`,
    });
  }

  return {
    nextTab: { ...tab, cwd: nextCwd, history: nextHistory, lines: newLines },
    themeChange,
  };
}
