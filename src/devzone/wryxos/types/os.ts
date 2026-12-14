export type ThemeMode = 'light' | 'dark' | 'cyber';

export type WallpaperKey = 'aurora' | 'cyber' | 'geometric';

export type IconColorPreset =
  | 'default'
  | 'cobalt'
  | 'emerald'
  | 'violet'
  | 'cyan'
  | 'amber'
  | 'rose'
  | 'mono'
  | 'custom';

export interface IconColorConfig {
  preset: IconColorPreset;
  customHex: string;
  perApp: Partial<Record<AppId, string>>;
}

export type AppId =
  | 'files'
  | 'browser'
  | 'terminal'
  | 'settings'
  | 'store'
  | 'mail'
  | 'calendar'
  | 'photos'
  | 'music'
  | 'monitor'
  | 'cyber';

export type AppCategory = 'system' | 'security' | 'productivity';

export interface AppDefinition {
  id: AppId;
  name: string;
  icon: string;
  category: AppCategory;
  color: string;
}

export interface FileItem {
  name: string;
  type: 'folder' | 'log' | 'doc' | 'code' | 'archive';
  size: string;
  modified: string;
  preview?: string;
}

export type FileSystemMap = Record<string, FileItem[]>;

export interface WindowState {
  id: string;
  appId: AppId;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW: number;
  minH: number;
  minimized: boolean;
  maximized: boolean;
  z: number;
}

export interface DesktopIconState {
  id: string;
  label: string;
  icon: string;
  appId: AppId;
  arg?: string;
  x: number;
  y: number;
}

export interface WidgetState {
  id: string;
  type: 'clock' | 'cyber' | 'notes' | 'perf';
  title: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  type: 'security' | 'update' | 'download';
}

export interface TerminalLine {
  type: 'cmd' | 'out' | 'ok' | 'err';
  text: string;
}

export interface TerminalTab {
  id: string;
  title: string;
  cwd: string;
  history: string[];
  lines: TerminalLine[];
}

export interface CyberLog {
  time: string;
  level: 'INFO' | 'PASS' | 'WARN';
  msg: string;
}

export interface BrowserTab {
  id: string;
  title: string;
  url: string;
}

export interface StoreApp {
  id: string;
  name: string;
  cat: 'Security' | 'Developer' | 'Workspace';
  ver: string;
  installed: boolean;
  desc: string;
}

export interface ProcessItem {
  pid: number;
  name: string;
  cpu: string;
  mem: string;
  status: string;
}

export interface MailMessage {
  id: string;
  from: string;
  email: string;
  sub: string;
  time: string;
  body: string;
  unread?: boolean;
}

export interface ContextMenuItem {
  label: string;
  icon?: string;
  action: () => void;
}

export interface ContextMenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
}
