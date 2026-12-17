//! Presentation mapping between real boot stages and the cinematic boot
//! animation phases. Kept separate from the React component so the timing
//! contract can be unit-tested in Node.

import type { BootStage } from './boot';

export type CinematicPhase = 'intro' | 'construct' | 'reveal' | 'energy' | 'signature';

export const CINEMATIC_PHASES: CinematicPhase[] = [
  'intro',
  'construct',
  'reveal',
  'energy',
  'signature',
];

/**
 * Minimum time each animation phase stays on screen. The animation only
 * advances toward the phase demanded by the real boot stage, so a fast boot
 * completes the remaining phases gracefully instead of snapping.
 */
export const CINEMATIC_PHASE_DWELL_MS: Record<CinematicPhase, number> = {
  intro: 3200,
  construct: 6800,
  reveal: 5600,
  energy: 7600,
  signature: 6800,
};

/**
 * Map real boot stages onto the animation phase they represent:
 * - power-on / probing / mode selection → dark intro + energy field
 * - KERNEXT core initialization        → logo construction
 * - WryxFS mount / snapshot restore    → logo reveal + wordmark
 * - service / application startup      → energy orbit + ambient pulse
 * - desktop hand-off / ready           → final signature
 */
export function cinematicPhaseIndexForStage(stage: BootStage): number {
  switch (stage) {
    case 'core_initializing':
      return 1;
    case 'filesystem_initializing':
      return 2;
    case 'service_initializing':
    case 'application_initializing':
      return 3;
    case 'desktop_loading':
    case 'ready':
      return 4;
    case 'boot_failed':
    case 'recovery':
    case 'power_on':
    case 'boot_initializing':
    case 'environment_check':
    case 'mode_selected':
    default:
      return 0;
  }
}

export function cinematicPhaseAt(index: number): CinematicPhase {
  const clamped = Math.min(Math.max(Math.floor(index), 0), CINEMATIC_PHASES.length - 1);
  return CINEMATIC_PHASES[clamped];
}
