import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { animate } from 'animejs';
import { Activity, Radio } from 'lucide-react';
import { BorderBeam, SlidingNumber } from '../PrecisionWidgets';

/**
 * Compact dark-glass Live Mesh Telemetry panel underneath hero shortcuts:
 * - Header: LIVE MESH TELEMETRY | 24 BUILDERS ONLINE
 * - Content: Green online dot · TOKYO ↔ SF · OPUS 48KHZ | Live latency 11.2ms
 * - Restrained animated cyan SVG waveform driven by Anime.js
 */
export function MeshTelemetry() {
  const [rtt, setRtt] = useState('11.2');
  const wavePathRef = useRef<SVGPathElement | null>(null);
  const pulseRef = useRef<SVGCircleElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = (10.9 + Math.random() * 0.7).toFixed(1);
      setRtt(next);
    }, 2400);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const anims: ReturnType<typeof animate>[] = [];
    if (wavePathRef.current) {
      // Gentle phase/vertical breathing on a complete full-width waveform (never half-erased)
      anims.push(
        animate(wavePathRef.current, {
          translateX: [0, -56],
          duration: 3200,
          loop: true,
          ease: 'linear',
        })
      );
    }
    if (pulseRef.current) {
      anims.push(
        animate(pulseRef.current, {
          scale: [1, 2.0],
          opacity: [0.85, 0],
          duration: 1500,
          loop: true,
          ease: 'outQuad',
        })
      );
    }
    return () => anims.forEach((a) => a.pause());
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.56, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-full max-w-[490px] rounded-[14px] p-[14px] flex flex-col gap-[10px] overflow-hidden"
      style={{
        backgroundColor: 'var(--surface)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        border: '1px solid var(--line)',
        boxShadow: '0 14px 36px -18px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.04)',
      }}
    >
      <BorderBeam durationSec={11} />

      <div className="relative z-10 flex items-center justify-between gap-[10px]">
        <div className="flex items-center gap-[6px]">
          <Radio
            className="w-[12px] h-[12px] shrink-0"
            style={{ color: 'var(--accent-text)' }}
            aria-hidden="true"
          />
          <span
            className="text-[10px] font-medium type-telemetry tracking-[0.09em]"
            style={{ color: 'var(--ink-2)' }}
          >
            LIVE MESH TELEMETRY
          </span>
        </div>
        <span
          className="text-[10px] font-medium type-telemetry tracking-[0.08em]"
          style={{ color: 'var(--accent-cobalt)' }}
        >
          24 BUILDERS ONLINE
        </span>
      </div>

      <div
        className="relative z-10 rounded-[10px] px-[12px] py-[10px] flex flex-col gap-[6px]"
        style={{
          backgroundColor: 'var(--surface-well)',
          border: '1px solid var(--line)',
        }}
      >
        <div className="flex items-center justify-between gap-[8px]">
          <div className="flex items-center gap-[7px] min-w-0">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0">
              <circle
                ref={pulseRef}
                cx="5"
                cy="5"
                r="2.5"
                fill="var(--status-live)"
                style={{ transformOrigin: '5px 5px' }}
              />
              <circle cx="5" cy="5" r="2.5" fill="var(--status-live)" />
            </svg>
            <span
              className="text-[10px] font-medium truncate type-telemetry tracking-[0.07em]"
              style={{ color: 'var(--ink-2)' }}
            >
              TOKYO ↔ SF · OPUS 48KHZ
            </span>
          </div>
          <div
            className="flex items-center gap-[5px] shrink-0 text-[11px] font-semibold"
            style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}
          >
            <Activity className="w-[11px] h-[11px]" aria-hidden="true" />
            <SlidingNumber value={rtt} suffix="ms" />
          </div>
        </div>

        <svg
          viewBox="0 0 420 32"
          className="w-full h-[30px] overflow-hidden"
          style={{
            maskImage: 'linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%)',
          }}
          aria-hidden="true"
        >
          <defs>
            <filter id="mesh-wave-glow" x="-10%" y="-40%" width="120%" height="180%">
              <feGaussianBlur stdDeviation="1.3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <line x1="0" y1="16" x2="420" y2="16" stroke="var(--line)" strokeDasharray="3 4" />
          <path
            ref={wavePathRef}
            d="M0 16 C 14 7, 28 25, 42 16 C 56 7, 70 25, 84 16 C 98 5, 112 27, 126 16 C 140 8, 154 24, 168 16 C 182 4, 196 28, 210 16 C 224 7, 238 25, 252 16 C 266 9, 280 23, 294 16 C 308 5, 322 27, 336 16 C 350 7, 364 25, 378 16 C 392 8, 406 24, 420 16 C 434 7, 448 25, 462 16 C 476 7, 490 25, 504 16"
            fill="none"
            stroke="var(--accent-cobalt)"
            strokeWidth="1.5"
            strokeLinecap="round"
            filter="url(#mesh-wave-glow)"
          />
        </svg>
      </div>
    </motion.div>
  );
}
