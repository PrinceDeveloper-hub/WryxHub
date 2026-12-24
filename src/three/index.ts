export { WryxSceneEngine } from './core/WryxSceneEngine';
export { RendererManager } from './core/RendererManager';
export { AssetManager } from './core/AssetManager';
export { WryxSceneCanvas } from './components/WryxSceneCanvas';
export { useLenisScroll } from './hooks/useLenisScroll';
export { sceneStore, useSceneStore } from './core/sceneStore';
export {
  SCROLL_SEGMENTS,
  buildScrollSceneTimeline,
  createInitialScrollRig,
} from './core/scrollTimeline';
export {
  WORKSTATION_CONFIGS,
  WRYX_PALETTE,
  MOTION_SPEED_SCALE,
  getWorkstationConfig,
} from './core/types';
export type { PerfTier, SceneSnapshot } from './core/sceneStore';
export type { ScrollRigState, ScrollSegmentSpec } from './core/scrollTimeline';
export type {
  CameraPose,
  InteractableMeta,
  MotionSpeedMode,
  QualityTier,
  ThemeMode,
  WorkstationConfigId,
  WorkstationConfigSpec,
} from './core/types';
