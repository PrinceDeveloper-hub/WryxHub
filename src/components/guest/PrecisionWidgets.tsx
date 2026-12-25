import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { animated, useSpring } from '@react-spring/web';
import type { MotionSpeedMode } from '../../three';

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789·:-/';

const SPRING_CONFIGS: Record<MotionSpeedMode, { tension: number; friction: number }> = {
  calm: { tension: 140, friction: 22 },
  normal: { tension: 280, friction: 24 },
  brisk: { tension: 460, friction: 20 },
};

/* ============================================================================
 * REACT BITS: Text Scramble Badge, Spotlight Card, Kinetic Grid
 * ========================================================================== */

export function ScrambleBadge({
  text,
  className = '',
  dotColor = 'var(--accent-fill)',
}: {
  text: string;
  className?: string;
  dotColor?: string;
}) {
  const [display, setDisplay] = useState(text);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setDisplay(text);
  }, [text]);

  const triggerScramble = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    if (timerRef.current) window.clearInterval(timerRef.current);
    let iteration = 0;
    timerRef.current = window.setInterval(() => {
      setDisplay(
        text
          .split('')
          .map((ch, idx) => {
            if (ch === ' ') return ' ';
            if (idx < iteration) return text[idx];
            return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
          })
          .join('')
      );
      iteration += 0.65;
      if (iteration >= text.length) {
        if (timerRef.current) window.clearInterval(timerRef.current);
        setDisplay(text);
      }
    }, 24);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  return (
    <span
      onMouseEnter={triggerScramble}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-medium type-telemetry select-none ${className}`}
      style={{
        backgroundColor: 'var(--surface-2)',
        border: '1px solid var(--line)',
        color: 'var(--ink-2)',
      }}
    >
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} aria-hidden="true" />
      <span>{display}</span>
    </span>
  );
}

export function SpotlightCard({
  children,
  className = '',
  motionSpeed = 'normal',
}: {
  children: ReactNode;
  className?: string;
  motionSpeed?: MotionSpeedMode;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ x: 50, y: 50, active: false });

  const [springStyle, api] = useSpring(() => ({
    rotateX: 0,
    rotateY: 0,
    scale: 1,
    config: SPRING_CONFIGS[motionSpeed],
  }));

  return (
    <animated.div
      ref={cardRef}
      onPointerMove={(e) => {
        const el = cardRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        setCoords({ x: px, y: py, active: true });
        const rx = ((py - 50) / 50) * -2.2;
        const ry = ((px - 50) / 50) * 2.2;
        api.start({ rotateX: rx, rotateY: ry, scale: 1.005, config: SPRING_CONFIGS[motionSpeed] });
      }}
      onPointerLeave={() => {
        setCoords((prev) => ({ ...prev, active: false }));
        api.start({ rotateX: 0, rotateY: 0, scale: 1, config: SPRING_CONFIGS[motionSpeed] });
      }}
      style={{
        transform: springStyle.scale.to(
          (s) => `perspective(900px) rotateX(${springStyle.rotateX.get()}deg) rotateY(${springStyle.rotateY.get()}deg) scale(${s})`
        ),
      }}
      className={`clay-surface-raised relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: coords.active ? 1 : 0,
          background: `radial-gradient(380px circle at ${coords.x}% ${coords.y}%, var(--accent-cobalt-soft), transparent 65%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </animated.div>
  );
}

export function KineticGrid({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 opacity-45 ${className}`}
      style={{
        backgroundImage:
          'linear-gradient(to right, var(--line) 1px, transparent 1px), linear-gradient(to bottom, var(--line) 1px, transparent 1px)',
        backgroundSize: '36px 36px',
        maskImage: 'radial-gradient(ellipse 80% 70% at 50% 45%, #000 40%, transparent 100%)',
        WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 45%, #000 40%, transparent 100%)',
      }}
    />
  );
}

/* ============================================================================
 * MAGIC UI: BorderBeam, ShimmerButton, DockNav
 * ========================================================================== */

export function BorderBeam({ durationSec = 7 }: { durationSec?: number }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-[inherit] p-[1px] overflow-hidden"
      style={{
        mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
        WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
        maskComposite: 'exclude',
        WebkitMaskComposite: 'xor',
      }}
    >
      <div
        className="absolute -inset-[100%]"
        style={{
          background:
            'conic-gradient(from 0deg, transparent 0deg, transparent 275deg, var(--accent-fill) 315deg, var(--accent-cobalt) 345deg, transparent 360deg)',
          animation: `border-beam-spin ${durationSec}s linear infinite`,
        }}
      />
    </div>
  );
}

export function ShimmerButton({
  children,
  onClick,
  className = '',
  cursorLabel = 'Start',
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  cursorLabel?: string;
}) {
  return (
    <button
      type="button"
      data-cursor={cursorLabel}
      onClick={onClick}
      className={`clay-surface-lime group relative overflow-hidden inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full text-[14px] font-semibold wryx-focus ${className}`}
      style={{ borderRadius: 'var(--r-chip)' }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/30 blur-[2px] opacity-0 group-hover:opacity-100"
        style={{ animation: 'shimmer-sweep 1.2s ease-out infinite' }}
      />
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
}

export interface DockNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  active: boolean;
  onClick: () => void;
}

export function DockNav({
  items,
  layoutId = 'dock-active-pill',
}: {
  items: readonly DockNavItem[];
  layoutId?: string;
}) {
  return (
    <div
      className="clay-toggle-track inline-flex flex-wrap items-center gap-1 p-1.5"
      role="tablist"
      aria-label="Workspace preview dock"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={item.active}
          onClick={item.onClick}
          className="relative px-3.5 py-2 rounded-full inline-flex items-center gap-2 text-[12px] font-medium transition-colors wryx-focus"
          style={{
            color: item.active ? 'var(--thumb-ink)' : 'var(--ink-2)',
            fontFamily: 'var(--font-mono)',
          }}
        >
          {item.active && (
            <motion.span
              layoutId={layoutId}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className="clay-thumb-active absolute inset-0"
              aria-hidden="true"
            />
          )}
          <span className="relative z-10">{item.icon}</span>
          <span className="relative z-10">{item.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ============================================================================
 * MOTION PRIMITIVES: SlidingNumber & TextLoop
 * ========================================================================== */

export function SlidingNumber({
  value,
  suffix = '',
  className = '',
}: {
  value: number | string;
  suffix?: string;
  className?: string;
}) {
  const str = String(value);
  return (
    <span
      className={`inline-flex items-baseline overflow-hidden tabular-nums ${className}`}
      style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}
    >
      {str.split('').map((char, idx) => (
        <span key={`${idx}-${char}`} className="relative inline-block overflow-hidden h-[1.2em] leading-[1.2em]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={char}
              initial={{ y: '75%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              exit={{ y: '-75%', opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="inline-block"
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
      {suffix && <span className="ml-0.5 text-[0.82em] opacity-80">{suffix}</span>}
    </span>
  );
}

export function TextLoop({
  items,
  intervalMs = 2800,
  className = '',
}: {
  items: readonly string[];
  intervalMs?: number;
  className?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [items.length, intervalMs]);

  return (
    <span className={`relative inline-flex overflow-hidden align-bottom ${className}`}>
      <AnimatePresence mode="wait">
        <motion.span
          key={items[index]}
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -14, opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block"
        >
          {items[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ============================================================================
 * REACT SPRING: Tactile Machined Rotary Dial
 * ========================================================================== */

export function TactileDial({
  value,
  onChange,
  label = 'GAIN',
  motionSpeed = 'normal',
}: {
  value: number;
  onChange: (next: number) => void;
  label?: string;
  motionSpeed?: MotionSpeedMode;
}) {
  const angle = -135 + (value / 100) * 270;
  const spring = useSpring({
    rotation: angle,
    config: SPRING_CONFIGS[motionSpeed],
  });

  const handleStep = () => {
    const next = value >= 95 ? 25 : Math.min(100, value + 15);
    onChange(next);
  };

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <button
        type="button"
        onClick={handleStep}
        aria-label={`${label} dial (${value}%)`}
        className="relative w-12 h-12 rounded-full flex items-center justify-center wryx-focus"
        style={{
          background: 'var(--track-bg)',
          border: '1px solid var(--line-strong)',
          boxShadow: 'var(--clay-shadow-sunken)',
        }}
      >
        <animated.span
          style={{
            transform: spring.rotation.to((r) => `rotate(${r}deg)`),
            background: 'var(--thumb-bg)',
            border: '1px solid var(--line-strong)',
            boxShadow: 'var(--thumb-shadow)',
          }}
          className="w-9 h-9 rounded-full flex items-start justify-center pt-1.5"
        >
          <span
            className="w-1 h-2 rounded-full"
            style={{ backgroundColor: 'var(--accent-fill)' }}
            aria-hidden="true"
          />
        </animated.span>
      </button>
      <span className="text-[10px] type-telemetry" style={{ color: 'var(--ink-3)' }}>
        {label} {value}%
      </span>
    </div>
  );
}
