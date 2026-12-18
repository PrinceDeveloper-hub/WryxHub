export type AppId = 'terminal' | 'editor' | 'monitor' | 'files' | 'browser' | 'settings' | 'wryxpkg';

export type VmStatus = 'running' | 'restarting' | 'stopped';

export type HubSection =
  | 'overview'
  | 'inbox'
  | 'discover'
  | 'crew'
  | 'streams'
  | 'general'
  | 'gaming'
  | 'study'
  | 'design'
  | 'dev-zone'
  | 'hub-settings';

export type WindowLayoutMode = 'desktop' | 'focused-terminal' | 'focused-editor' | 'focused-monitor';

export interface WindowState {
  id: AppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CodeFile {
  id: string;
  name: string;
  path: string;
  folder: string;
  language: 'typescript' | 'tsx' | 'json' | 'yaml';
  content: string;
  dirty?: boolean;
}

export interface FsEntry {
  name: string;
  type: 'dir' | 'file';
  path: string;
  size: string;
  modified: string;
  permissions: string;
  linkedFileId?: string;
}

export interface ProcessItem {
  pid: number;
  name: string;
  command: string;
  user: string;
  cpu: number;
  memoryMb: number;
  state: 'Running' | 'Sleeping';
  protected?: boolean;
}

export interface TelemetrySnapshot {
  cpuTotal: number;
  cores: [number, number, number, number];
  ramUsedGb: number;
  ramTotalGb: number;
  swapUsedGb: number;
  swapTotalGb: number;
  diskUsedGb: number;
  diskTotalGb: number;
  rxMbps: number;
  txMbps: number;
  latencyMs: number;
}
