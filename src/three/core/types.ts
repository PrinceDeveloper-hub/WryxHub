import type * as THREE from 'three';

export type ThemeMode = 'dark' | 'light';

export type MotionSpeedMode = 'calm' | 'normal' | 'brisk';

export type WorkstationConfigId = 'studio' | 'display' | 'audio' | 'workbench';

export type QualityTier = 'high' | 'medium' | 'low';

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  parallax: number;
}

export interface WorkstationConfigSpec {
  id: WorkstationConfigId;
  label: string;
  eyebrow: string;
  caption: string;
  metric: string;
  desktopPose: CameraPose;
  mobilePose: CameraPose;
  headphoneLift: number;
  panelSpread: number;
  waveformGain: number;
  networkOpacity: number;
}

export interface InteractableMeta {
  id: string;
  configId: WorkstationConfigId;
  title: string;
  subtitle: string;
  metric: string;
}

export interface InteractableEntry {
  object: THREE.Object3D;
  meta: InteractableMeta;
}

/** Industrial Dieter Rams / Teenage Engineering palette */
export const WRYX_PALETTE = {
  graphite: 0x0b0c0e,
  surfaceDark: 0x131519,
  deskGraphite: 0x1a1d23,
  bone: 0xf4f3ef,
  surfaceLight: 0xfaf9f5,
  inkLight: 0x141413,
  accent: 0xb4f461,
  accentLight: 0x8ce02c,
  cobalt: 0x0284c7,
  cyan: 0x38bdf8,
  muted: 0x6e6d67,
} as const;

export const MOTION_SPEED_SCALE: Record<MotionSpeedMode, number> = {
  calm: 0.45,
  normal: 1.0,
  brisk: 1.65,
};

/**
 * Telephoto-style 28° FOV poses across all 4 Smart Zone Preview modes.
 * On desktop (1280px+), `studio` places the workstation cleanly on the right third
 * and slightly higher so the left hero column (max-width 560px) and bottom 56px
 * tab bar never collide with the monitor or desk legs.
 */
export const WORKSTATION_CONFIGS: readonly WorkstationConfigSpec[] = [
  {
    id: 'studio',
    label: 'Studio Wide',
    eyebrow: 'Workspace overview',
    caption: 'Curved desk, live monitor UI, wireless headset, and quiet node graph framed on the right third.',
    metric: '35mm · f/2.8 · 11.4ms',
    desktopPose: {
      position: [2.6, 1.55, 7.6],
      target: [-1.22, 0.36, -0.08],
      fov: 28,
      parallax: 0.12,
    },
    mobilePose: {
      position: [2.2, 1.95, 9.2],
      target: [0.0, 0.72, -0.08],
      fov: 32,
      parallax: 0.04,
    },
    headphoneLift: 0.06,
    panelSpread: 1.0,
    waveformGain: 1.0,
    networkOpacity: 0.85,
  },
  {
    id: 'display',
    label: 'Command Display',
    eyebrow: 'Main screen focus',
    caption: 'Pushes toward the curved monitor so you can read the active rooms, audio wave, and feed.',
    metric: '34" OLED · 144Hz',
    desktopPose: {
      position: [0.22, 0.92, 4.1],
      target: [-0.42, 0.62, -0.18],
      fov: 28,
      parallax: 0.08,
    },
    mobilePose: {
      position: [0.16, 1.05, 5.8],
      target: [0.0, 0.68, -0.18],
      fov: 32,
      parallax: 0.04,
    },
    headphoneLift: 0.04,
    panelSpread: 0.9,
    waveformGain: 0.85,
    networkOpacity: 0.65,
  },
  {
    id: 'audio',
    label: 'Spatial Audio',
    eyebrow: 'Voice hardware',
    caption: 'Swings toward the wireless headset and acoustic bar readout.',
    metric: '48kHz PCM · Opus',
    desktopPose: {
      position: [2.85, 0.95, 3.85],
      target: [0.72, 0.48, 0.08],
      fov: 28,
      parallax: 0.09,
    },
    mobilePose: {
      position: [2.5, 1.15, 5.1],
      target: [1.0, 0.48, 0.08],
      fov: 32,
      parallax: 0.04,
    },
    headphoneLift: 0.2,
    panelSpread: 1.12,
    waveformGain: 1.55,
    networkOpacity: 0.9,
  },
  {
    id: 'workbench',
    label: 'Workbench',
    eyebrow: 'WryxOS terminal surface',
    caption: 'Low angle across the keyboard and shell window.',
    metric: 'TTY1 · WryxOS 6.12',
    desktopPose: {
      position: [-1.45, 0.98, 4.35],
      target: [-0.36, 0.34, 0.12],
      fov: 28,
      parallax: 0.1,
    },
    mobilePose: {
      position: [-1.3, 1.18, 5.6],
      target: [-0.15, 0.38, 0.12],
      fov: 32,
      parallax: 0.04,
    },
    headphoneLift: 0.02,
    panelSpread: 1.06,
    waveformGain: 0.75,
    networkOpacity: 0.72,
  },
];

export function getWorkstationConfig(id: WorkstationConfigId): WorkstationConfigSpec {
  return WORKSTATION_CONFIGS.find((c) => c.id === id) ?? WORKSTATION_CONFIGS[0];
}
