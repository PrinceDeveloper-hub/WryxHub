import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { BootEvent, BootStage } from '../system/boot';
import {
  CINEMATIC_PHASE_DWELL_MS,
  CINEMATIC_PHASES,
  cinematicPhaseAt,
} from '../system/bootPresentation';

const SEQUENCE_TOTAL_MS = CINEMATIC_PHASES.reduce(
  (sum, phase) => sum + CINEMATIC_PHASE_DWELL_MS[phase],
  0,
);

/** Absolute timestamp (ms from sequence start) at which each phase ends. */
const PHASE_END_MS: number[] = (() => {
  let elapsed = 0;
  return CINEMATIC_PHASES.map((phase) => {
    elapsed += CINEMATIC_PHASE_DWELL_MS[phase];
    return elapsed;
  });
})();

const WORDMARK = ['W', 'R', 'Y', 'X', 'O', 'S'];

const FACETS = [
  { points: '48,52 116,52 238,272 170,272', grad: 1 },
  { points: '170,272 238,272 292,112 228,112', grad: 2 },
  { points: '228,112 292,112 350,272 282,272', grad: 3 },
  { points: '282,272 350,272 472,52 404,52', grad: 4 },
] as const;

const CORE_FACET = '260,186 290,264 260,242 230,264';

const BEVELS = [
  '48,52 68,52 190,272 170,272',
  '170,272 188,272 246,112 228,112',
  '274,112 292,112 350,272 332,272',
  '452,52 472,52 350,272 330,272',
] as const;

/** Approximate the tilted orbit ellipse as a path for animateMotion nodes. */
function tiltedEllipsePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotationDeg: number,
  steps = 64,
): string {
  const rotation = (rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rotation);
  const sinR = Math.sin(rotation);
  const points: string[] = [];
  for (let index = 0; index <= steps; index++) {
    const angle = (index / steps) * Math.PI * 2;
    const x = rx * Math.cos(angle);
    const y = ry * Math.sin(angle);
    points.push(
      `${(cx + x * cosR - y * sinR).toFixed(1)} ${(cy + x * sinR + y * cosR).toFixed(1)}`,
    );
  }
  return `M ${points.join(' L ')} Z`;
}

const ORBIT_PATH = tiltedEllipsePath(350, 210, 315, 118, -16);

function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

interface ParticleStyle {
  style: CSSProperties;
}

const STARS: ParticleStyle[] = (() => {
  const random = seededRandom(20261217);
  const colors = ['#e0e7ff', '#c4b5fd', '#bae6fd', '#ffffff', '#a5b4fc'];
  return Array.from({ length: 74 }, () => {
    const size = 1 + random() * 1.7;
    return {
      style: {
        left: `${(random() * 100).toFixed(2)}%`,
        top: `${(random() * 66 + 1).toFixed(2)}%`,
        width: `${size.toFixed(2)}px`,
        height: `${size.toFixed(2)}px`,
        '--star-color': colors[Math.floor(random() * colors.length)],
        '--twinkle-dur': `${(2.6 + random() * 4.8).toFixed(2)}s`,
        '--twinkle-delay': `${(-random() * 7).toFixed(2)}s`,
        '--star-base': `${(0.28 + random() * 0.5).toFixed(2)}`,
      } as CSSProperties,
    };
  });
})();

const CONVERGE_SPARKS: ParticleStyle[] = (() => {
  const random = seededRandom(424242);
  return Array.from({ length: 18 }, (_, index) => {
    const angle = (index / 18) * Math.PI * 2 + random() * 0.5;
    const radius = 150 + random() * 190;
    const size = 1.8 + random() * 2.2;
    return {
      style: {
        '--dx': `${(Math.cos(angle) * radius).toFixed(1)}px`,
        '--dy': `${(Math.sin(angle) * radius * 0.72).toFixed(1)}px`,
        '--size': `${size.toFixed(2)}px`,
        '--spark-delay': `${(random() * 1.5).toFixed(2)}s`,
        '--spark-color': random() > 0.5 ? '#c4b5fd' : '#7dd3fc',
      } as CSSProperties,
    };
  });
})();

function CosmicMark({ idPrefix, className }: { idPrefix: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 520 330" aria-hidden="true">
      <defs>
        <linearGradient id={`${idPrefix}-grad-1`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3b1a8a" />
          <stop offset="48%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#a78bfa" />
        </linearGradient>
        <linearGradient id={`${idPrefix}-grad-2`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#5b21b6" />
          <stop offset="55%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#c4b5fd" />
        </linearGradient>
        <linearGradient id={`${idPrefix}-grad-3`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4338ca" />
          <stop offset="52%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id={`${idPrefix}-grad-4`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#bae6fd" />
        </linearGradient>
        <linearGradient id={`${idPrefix}-grad-core`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="50%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id={`${idPrefix}-sweep`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="50%" stopColor="#f0f9ff" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${idPrefix}-clip`}>
          {FACETS.map((facet) => (
            <polygon key={facet.grad} points={facet.points} />
          ))}
          <polygon points={CORE_FACET} />
        </clipPath>
      </defs>

      <g className="wryx-cosmos-facets">
        {FACETS.map((facet) => (
          <polygon
            key={facet.grad}
            className={`wryx-cosmos-facet wryx-cosmos-facet-${facet.grad}`}
            points={facet.points}
            fill={`url(#${idPrefix}-grad-${facet.grad})`}
          />
        ))}
        <polygon
          className="wryx-cosmos-facet wryx-cosmos-facet-core"
          points={CORE_FACET}
          fill={`url(#${idPrefix}-grad-core)`}
        />
        {BEVELS.map((points, index) => (
          <polygon
            key={points}
            className={`wryx-cosmos-bevel wryx-cosmos-bevel-${index + 1}`}
            points={points}
            fill="rgba(255,255,255,0.16)"
          />
        ))}
      </g>

      <g clipPath={`url(#${idPrefix}-clip)`}>
        <rect
          className="wryx-cosmos-logo-sweep"
          x="0"
          y="0"
          width="150"
          height="330"
          fill={`url(#${idPrefix}-sweep)`}
        />
      </g>
    </svg>
  );
}

function CosmicBackdrop() {
  return (
    <div className="wryx-cine-bg" aria-hidden="true">
      <div className="wryx-cosmos-sky" />
      <div className="wryx-cosmos-nebula wryx-cosmos-nebula-a" />
      <div className="wryx-cosmos-nebula wryx-cosmos-nebula-b" />
      <div className="wryx-cosmos-stars">
        {STARS.map((star, index) => (
          <span key={index} className="wryx-cosmos-star" style={star.style} />
        ))}
      </div>
      <div className="wryx-cine-vignette" />
    </div>
  );
}

function CosmicLandscape() {
  return (
    <div className="wryx-cosmos-landscape" aria-hidden="true">
      <div className="wryx-cosmos-horizon-bloom" />
      <svg
        className="wryx-cosmos-mountains"
        viewBox="0 0 1600 220"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="wryxCineRidgeBack" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#11103a" />
            <stop offset="100%" stopColor="#050718" />
          </linearGradient>
          <linearGradient id="wryxCineRidgeFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0a0d2b" />
            <stop offset="100%" stopColor="#02040d" />
          </linearGradient>
        </defs>
        <path
          d="M0 170 L120 120 L240 155 L360 90 L500 150 L640 110 L780 160 L900 120 L1040 165 L1180 105 L1320 150 L1450 115 L1600 160 L1600 220 L0 220 Z"
          fill="url(#wryxCineRidgeBack)"
        />
        <path
          d="M0 190 L160 150 L300 178 L440 130 L600 175 L760 140 L900 180 L1050 150 L1220 182 L1380 142 L1520 172 L1600 158 L1600 220 L0 220 Z"
          fill="url(#wryxCineRidgeFront)"
        />
      </svg>
      <div className="wryx-cosmos-horizon-glow" />
    </div>
  );
}

function CosmicWater() {
  return (
    <div className="wryx-cosmos-water" aria-hidden="true">
      <div className="wryx-cosmos-water-glow" />
      <div className="wryx-cosmos-reflection">
        <CosmicMark idPrefix="wryxCineReflect" className="wryx-cosmos-mark-static" />
        <span className="wryx-cosmos-wordmark-reflection">WRYXOS</span>
      </div>
      <div className="wryx-cosmos-shimmer wryx-cosmos-shimmer-a" />
      <div className="wryx-cosmos-shimmer wryx-cosmos-shimmer-b" />
      <div className="wryx-cosmos-shimmer wryx-cosmos-shimmer-c" />
    </div>
  );
}

export interface BootCinematicProps {
  stage: BootStage;
  /** True only after bootManager.boot() resolved with ok. */
  ready: boolean;
  /** True during the short fade-out into the real desktop. */
  exiting: boolean;
  onComplete: () => void;
  onAbort: () => void;
}

/**
 * Fullscreen cinematic WryxOS boot identity.
 *
 * The animation phases advance toward the phase represented by the real boot
 * stage (power-on → core → filesystem → services → desktop), never beyond it.
 * The full identity sequence runs about 30 seconds; if initialization takes
 * longer the completed logo holds with ambient motion, and if it fails the
 * boot screen swaps in the failure view immediately. Desktop hand-off is only
 * requested once `ready` is true AND the sequence has settled on its final
 * signature.
 */
export function BootCinematic({
  stage,
  ready,
  exiting,
  onComplete,
  onAbort,
}: BootCinematicProps) {
  const reducedMotion = useReducedMotion() ?? false;
  const [phaseIndex, setPhaseIndex] = useState(0);
  const startedAtRef = useRef(Date.now());

  // Advance on an absolute 30-second wall-clock timeline. Using absolute
  // boundaries (instead of chaining relative timers) keeps the total duration
  // exact even if a frame or timer is delayed.
  useEffect(() => {
    if (phaseIndex >= CINEMATIC_PHASES.length - 1) return;
    const nextBoundary = PHASE_END_MS[phaseIndex];
    const delay = Math.max(0, nextBoundary - (Date.now() - startedAtRef.current));

    const timer = window.setTimeout(() => {
      setPhaseIndex((current) =>
        current < CINEMATIC_PHASES.length - 1 ? current + 1 : current,
      );
    }, delay);

    return () => window.clearTimeout(timer);
  }, [phaseIndex]);

  // Complete only after real initialization succeeded AND the 30-second
  // sequence has fully played. If initialization finishes early the sequence
  // still runs to the end; if it takes longer the completed logo holds with
  // ambient motion until `ready` becomes true.
  useEffect(() => {
    if (!ready) return;
    if (phaseIndex < CINEMATIC_PHASES.length - 1) return;
    const remaining = Math.max(0, SEQUENCE_TOTAL_MS - (Date.now() - startedAtRef.current));
    const timer = window.setTimeout(onComplete, remaining);
    return () => window.clearTimeout(timer);
  }, [ready, phaseIndex, onComplete]);

  const activePhase = cinematicPhaseAt(phaseIndex);

  return (
    <div
      className={`wryx-cine wryx-cine--${activePhase}${
        reducedMotion ? ' is-reduced' : ''
      }${exiting ? ' wryx-cine--exiting' : ''}`}
      data-stage={stage}
      role="status"
      aria-live="polite"
      aria-label="Initializing WryxOS"
    >
      <CosmicBackdrop />
      <CosmicLandscape />
      <CosmicWater />

      <div className="wryx-cine-stage wryx-cosmos-hero">
        <div className="wryx-cine-logo-wrap">
          <svg className="wryx-cine-orbit" viewBox="0 0 700 420" aria-hidden="true">
            <defs>
              <linearGradient id="wryxCineOrbitGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.1" />
                <stop offset="30%" stopColor="#a78bfa" stopOpacity="0.95" />
                <stop offset="68%" stopColor="#38bdf8" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.15" />
              </linearGradient>
            </defs>
            <g transform="rotate(-16 350 210)">
              <ellipse
                className="wryx-orbit-base"
                cx="350"
                cy="210"
                rx="315"
                ry="118"
                pathLength={1}
              />
              <ellipse
                className="wryx-orbit-trail wryx-orbit-trail-a"
                cx="350"
                cy="210"
                rx="315"
                ry="118"
                pathLength={1}
              />
              <ellipse
                className="wryx-orbit-trail wryx-orbit-trail-b"
                cx="350"
                cy="210"
                rx="296"
                ry="108"
                pathLength={1}
              />
            </g>
            <circle r="4.4" className="wryx-orbit-node wryx-orbit-node-a">
              <animateMotion dur="8.5s" repeatCount="indefinite" path={ORBIT_PATH} />
            </circle>
            <circle r="2.4" className="wryx-orbit-node wryx-orbit-node-b">
              <animateMotion
                dur="13.5s"
                repeatCount="indefinite"
                path={ORBIT_PATH}
                keyPoints="1;0"
                keyTimes="0;1"
                calcMode="linear"
              />
            </circle>
          </svg>

          <div className="wryx-cosmos-logo-glow" aria-hidden="true" />
          <CosmicMark idPrefix="wryxCineLogo" className="wryx-cosmos-logo" />

          {CONVERGE_SPARKS.map((spark, index) => (
            <span key={index} className="wryx-cine-spark" style={spark.style} />
          ))}
        </div>

        <div className="wryx-cosmos-wordmark" aria-hidden="true">
          {WORDMARK.map((letter, index) => (
            <span
              key={letter}
              className="wryx-cosmos-wordmark-letter"
              style={{ '--letter-index': index } as CSSProperties}
            >
              {letter}
            </span>
          ))}
        </div>
      </div>

      <div className="wryx-cosmos-caption" aria-hidden="true">
        <span className="wryx-cosmos-caption-text">Initializing WryxOS...</span>
        <span className="wryx-cosmos-caption-line" />
      </div>

      <div className="wryx-cosmos-vignette" aria-hidden="true" />

      {!exiting && (
        <button
          type="button"
          className="wryx-cine-abort"
          onClick={onAbort}
          aria-label="Abort boot sequence"
        >
          Esc · Abort
        </button>
      )}
    </div>
  );
}

export interface BootFailureScreenProps {
  failure: string;
  events: BootEvent[];
  onSafeMode: () => void;
  onRecovery: () => void;
  onBackToMenu: () => void;
  onCancel: () => void;
}

/** Tasteful cinematic error state shown only when real initialization fails. */
export function BootFailureScreen({
  failure,
  events,
  onSafeMode,
  onRecovery,
  onBackToMenu,
  onCancel,
}: BootFailureScreenProps) {
  const recent = events.slice(-3);

  return (
    <div className="wryx-cine wryx-cine--failed is-reduced" role="alert">
      <CosmicBackdrop />
      <div className="wryx-cine-failure">
        <CosmicMark
          idPrefix="wryxCineFail"
          className="wryx-cine-failure-logo wryx-cosmos-mark-static"
        />
        <p className="wryx-cine-failure-eyebrow">WryxOS boot interrupted</p>
        <h2 className="wryx-cine-failure-title">WryxOS could not finish booting</h2>
        <p className="wryx-cine-failure-message">{failure}</p>
        <p className="wryx-cine-failure-help">
          The boot manager ran a recovery pass and recorded every step. Your files were not
          erased. Choose how to continue:
        </p>
        <div className="wryx-cine-failure-actions">
          <button type="button" className="wryx-cine-btn wryx-cine-btn-primary" onClick={onSafeMode}>
            Continue in Safe Mode
          </button>
          <button type="button" className="wryx-cine-btn wryx-cine-btn-secondary" onClick={onRecovery}>
            Open Recovery
          </button>
          <button type="button" className="wryx-cine-btn wryx-cine-btn-ghost" onClick={onBackToMenu}>
            Back to boot menu
          </button>
        </div>
        {recent.length > 0 && (
          <ul className="wryx-cine-failure-log">
            {recent.map((event, index) => (
              <li key={`${event.timestamp}-${index}`}>
                {event.message}
                {event.detail ? ` — ${event.detail}` : ''}
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="wryx-cine-failure-leave" onClick={onCancel}>
          Leave Dev Zone
        </button>
      </div>
    </div>
  );
}
