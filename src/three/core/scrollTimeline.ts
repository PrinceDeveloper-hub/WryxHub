import gsap from 'gsap';

export interface ScrollRigState {
  camYaw: number;
  camZoom: number;
  camLift: number;
  camTargetX: number;
  camTargetY: number;
  orbSpread: number;
  orbCluster: number;
  orbSinkY: number;
  gridSpeed: number;
  gridTiltDeg: number;
  networkDensity: number;
  limeTint: number;
  screenGlow: number;
  dustFactor: number;
  fogNear: number;
  fogFar: number;
}

export interface ScrollSegmentSpec {
  id: string;
  duration: number;
  values: Partial<ScrollRigState>;
}

/**
 * Single declarative scroll timeline matching section IDs.
 * Adding a new section only requires appending one labeled entry here.
 */
export const SCROLL_SEGMENTS: readonly ScrollSegmentSpec[] = [
  {
    id: 'hero',
    duration: 1,
    values: {
      camYaw: 0,
      camZoom: 0,
      camLift: 0,
      camTargetX: 0,
      camTargetY: 0,
      orbSpread: 0,
      orbCluster: 0,
      orbSinkY: 0,
      gridSpeed: 1.0,
      gridTiltDeg: 0,
      networkDensity: 0.45,
      limeTint: 1.0,
      screenGlow: 1.0,
      dustFactor: 1.0,
      fogNear: 14,
      fogFar: 32,
    },
  },
  {
    id: 'live-spaces',
    duration: 1,
    values: {
      camYaw: 0.35, // ~20 degrees orbit
      camZoom: -0.7,
      camLift: 0.12,
      camTargetX: 0.25,
      camTargetY: 0.05,
      orbSpread: 1.0, // fan orbs outward left & right
      orbCluster: 0,
      orbSinkY: 0.2,
      gridSpeed: 2.8,
      gridTiltDeg: 2,
      networkDensity: 0.68,
      limeTint: 0.9,
      screenGlow: 1.12,
      dustFactor: 1.0,
      fogNear: 12,
      fogFar: 29,
    },
  },
  {
    id: 'voice',
    duration: 1,
    values: {
      camYaw: 0.48,
      camZoom: -1.9,
      camLift: -0.18,
      camTargetX: 0.72, // headset zone
      camTargetY: 0.12,
      orbSpread: 0.15,
      orbCluster: 1.0, // cluster around headset
      orbSinkY: 0.0,
      gridSpeed: 1.6,
      gridTiltDeg: 4,
      networkDensity: 1.0, // peak density
      limeTint: 0.3, // lime tint drops to 30%
      screenGlow: 1.05,
      dustFactor: 0.75,
      fogNear: 10,
      fogFar: 26,
    },
  },
  {
    id: 'wryxos',
    duration: 1,
    values: {
      camYaw: -0.06,
      camZoom: -2.4, // push in close on monitor
      camLift: 0.06,
      camTargetX: 0.12,
      camTargetY: 0.22,
      orbSpread: 0.4,
      orbCluster: 0,
      orbSinkY: -2.2, // orbs sink below desk line
      gridSpeed: 2.2,
      gridTiltDeg: 8, // grid tilts 8 degrees
      networkDensity: 0.55,
      limeTint: 0.55,
      screenGlow: 1.75, // screen glow rises
      dustFactor: 0.45,
      fogNear: 9,
      fogFar: 24,
    },
  },
  {
    id: 'pricing',
    duration: 1,
    values: {
      camYaw: 0.22,
      camZoom: 2.8, // wide overhead pullback
      camLift: 2.6,
      camTargetX: 0.0,
      camTargetY: -0.1,
      orbSpread: 0.75,
      orbCluster: 0,
      orbSinkY: 0.65, // orbs rise back into view
      gridSpeed: 0.6,
      gridTiltDeg: 0,
      networkDensity: 0.4,
      limeTint: 0.7,
      screenGlow: 0.95,
      dustFactor: 0.0, // dust stops
      fogNear: 18,
      fogFar: 42,
    },
  },
];

export function createInitialScrollRig(): ScrollRigState {
  return {
    camYaw: 0,
    camZoom: 0,
    camLift: 0,
    camTargetX: 0,
    camTargetY: 0,
    orbSpread: 0,
    orbCluster: 0,
    orbSinkY: 0,
    gridSpeed: 1.0,
    gridTiltDeg: 0,
    networkDensity: 0.45,
    limeTint: 1.0,
    screenGlow: 1.0,
    dustFactor: 1.0,
    fogNear: 14,
    fogFar: 32,
  };
}

/**
 * Builds one paused GSAP timeline scrubbed directly by normalized page scroll
 * progress (0..1), with labeled segments matching section IDs.
 */
export function buildScrollSceneTimeline(rig: ScrollRigState): gsap.core.Timeline {
  const tl = gsap.timeline({ paused: true });
  const first = SCROLL_SEGMENTS[0];
  tl.addLabel(first.id, 0);

  for (let i = 1; i < SCROLL_SEGMENTS.length; i++) {
    const seg = SCROLL_SEGMENTS[i];
    const startAt = tl.duration();
    tl.addLabel(seg.id, startAt);
    tl.to(
      rig,
      {
        ...seg.values,
        duration: seg.duration,
        ease: 'power2.inOut',
      },
      startAt
    );
  }
  return tl;
}
