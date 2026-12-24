import { useSyncExternalStore } from 'react';
import type { MotionSpeedMode, WorkstationConfigId } from './types';

export type PerfTier = 'high' | 'low';

export interface SceneSnapshot {
  scrollProgress: number;
  scrollVelocity: number;
  pointerX: number;
  pointerY: number;
  activeConfig: WorkstationConfigId;
  motionSpeed: MotionSpeedMode;
  fps: number;
  drawCalls: number;
  tier: PerfTier;
}

const listeners = new Set<() => void>();

let state: SceneSnapshot = {
  scrollProgress: 0,
  scrollVelocity: 0,
  pointerX: 0,
  pointerY: 0,
  activeConfig: 'studio',
  motionSpeed: 'normal',
  fps: 60,
  drawCalls: 0,
  tier: 'high',
};

function emit() {
  for (const l of listeners) l();
}

/**
 * Minimal zero-dependency module store shared across Three.js scene layers,
 * Lenis scroll loop, and React UI via `useSyncExternalStore`.
 */
export const sceneStore = {
  getState: (): SceneSnapshot => state,
  subscribe: (cb: () => void): (() => void) => {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
  updateScroll: (progress: number, velocity: number): void => {
    state.scrollProgress = progress;
    state.scrollVelocity = velocity;
    // Do not spam React subscribers every wheel tick; Three.js reads getState() directly.
  },
  updatePointer: (nx: number, ny: number): void => {
    state.pointerX = nx;
    state.pointerY = ny;
  },
  setConfig: (config: WorkstationConfigId): void => {
    if (state.activeConfig === config) return;
    state = { ...state, activeConfig: config };
    emit();
  },
  setMotionSpeed: (speed: MotionSpeedMode): void => {
    if (state.motionSpeed === speed) return;
    state = { ...state, motionSpeed: speed };
    emit();
  },
  updatePerf: (fps: number, drawCalls: number, tier: PerfTier): void => {
    if (
      Math.abs(state.fps - fps) < 1 &&
      state.drawCalls === drawCalls &&
      state.tier === tier
    ) {
      return;
    }
    state = { ...state, fps, drawCalls, tier };
    emit();
  },
};

export function useSceneStore(): SceneSnapshot {
  return useSyncExternalStore(sceneStore.subscribe, sceneStore.getState, sceneStore.getState);
}
