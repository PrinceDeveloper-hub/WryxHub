import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AnimatePresence,
  motion,
  useAnimationFrame,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { sceneStore, useSceneStore } from '../../three';
import { prefersReducedMotion } from '../../three/utils/capabilities';

gsap.registerPlugin(ScrollTrigger);

function useFinePointerDesktop(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fine = window.matchMedia('(pointer: fine) and (min-width: 768px)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setEnabled(fine.matches && !reduced.matches);
    update();
    fine.addEventListener('change', update);
    reduced.addEventListener('change', update);
    return () => {
      fine.removeEventListener('change', update);
      reduced.removeEventListener('change', update);
    };
  }, []);

  return enabled;
}

/**
 * Custom 28px clay dot + lagging ring cursor (spring stiffness 500, damping 40).
 * Morphs into a 72px pill with label ("Open", "Join", etc.) over links/buttons.
 * Hidden on touch devices, <768px viewports, and prefers-reduced-motion.
 */
export function ClayCursor() {
  const enabled = useFinePointerDesktop();
  const [visible, setVisible] = useState(false);
  const [label, setLabel] = useState<string | null>(null);

  const rawX = useMotionValue(-100);
  const rawY = useMotionValue(-100);
  const dotX = useSpring(rawX, { stiffness: 700, damping: 42 });
  const dotY = useSpring(rawY, { stiffness: 700, damping: 42 });
  const ringX = useSpring(rawX, { stiffness: 500, damping: 40 });
  const ringY = useSpring(rawY, { stiffness: 500, damping: 40 });

  useEffect(() => {
    if (!enabled) {
      document.documentElement.classList.remove('wryx-custom-cursor-active');
      return;
    }

    document.documentElement.classList.add('wryx-custom-cursor-active');

    const resolveLabel = (target: EventTarget | null): string | null => {
      if (!(target instanceof Element)) return null;
      const el = target.closest('[data-cursor], a, button');
      if (!el) return null;
      const explicit = el.getAttribute('data-cursor');
      if (explicit) return explicit;
      if (el.tagName === 'A') return 'Open';
      const txt = el.textContent?.trim().toLowerCase() ?? '';
      if (txt.includes('join') || txt.includes('start') || txt.includes('create')) return 'Join';
      if (txt.includes('open') || txt.includes('explore') || txt.includes('view')) return 'Open';
      return 'Tap';
    };

    const onMove = (e: PointerEvent) => {
      rawX.set(e.clientX);
      rawY.set(e.clientY);
      setVisible(true);
      setLabel(resolveLabel(e.target));
    };

    const onLeave = () => setVisible(false);

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      document.documentElement.classList.remove('wryx-custom-cursor-active');
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [enabled, rawX, rawY]);

  if (!enabled) return null;

  const expanded = label !== null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70]">
      {/* Lagging outer ring */}
      <motion.div
        style={{ x: ringX, y: ringY, translateX: '-50%', translateY: '-50%' }}
        animate={{
          width: expanded ? 72 : 42,
          height: expanded ? 34 : 42,
          opacity: visible ? 1 : 0,
          borderRadius: 999,
        }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="fixed top-0 left-0 flex items-center justify-center"
      >
        <div
          className="w-full h-full rounded-full flex items-center justify-center"
          style={{
            backgroundColor: expanded ? 'var(--clay-lime)' : 'transparent',
            border: expanded ? '0' : '1.5px solid var(--accent-text)',
            boxShadow: expanded ? 'var(--clay-shadow-lime)' : 'none',
            color: 'var(--on-accent)',
            fontFamily: 'var(--font-mono)',
          }}
        >
          {expanded && (
            <span className="text-[11px] font-semibold uppercase tracking-wider leading-none">
              {label}
            </span>
          )}
        </div>
      </motion.div>

      {/* Core 28px clay dot (collapses when pill label displays) */}
      <motion.div
        style={{ x: dotX, y: dotY, translateX: '-50%', translateY: '-50%' }}
        animate={{
          width: expanded ? 0 : 12,
          height: expanded ? 0 : 12,
          opacity: visible && !expanded ? 1 : 0,
        }}
        transition={{ duration: 0.14 }}
        className="fixed top-0 left-0 rounded-full"
      >
        <div
          className="w-full h-full rounded-full"
          style={{
            backgroundImage: 'var(--clay-bg-lime)',
            boxShadow: 'var(--clay-shadow-lime)',
          }}
        />
      </motion.div>
    </div>
  );
}

/**
 * Magnetic CTA button shifting up to 8px toward pointer using Motion useSpring.
 * Disabled on touch/mobile and prefers-reduced-motion.
 */
export interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'lime' | 'graphite' | 'raised';
  cursorLabel?: string;
  children: ReactNode;
}

export function MagneticButton({
  variant = 'lime',
  cursorLabel,
  className = '',
  children,
  style,
  type = 'button',
  ...rest
}: MagneticButtonProps) {
  const enabled = useFinePointerDesktop();
  const ref = useRef<HTMLButtonElement>(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 380, damping: 28 });
  const sy = useSpring(my, { stiffness: 380, damping: 28 });

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!enabled || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width - 0.5) * 16;
    const dy = ((e.clientY - r.top) / r.height - 0.5) * 12;
    mx.set(Math.max(-8, Math.min(8, dx)));
    my.set(Math.max(-6, Math.min(6, dy)));
  };

  const reset = () => {
    mx.set(0);
    my.set(0);
  };

  const clayClass =
    variant === 'lime'
      ? 'clay-surface-lime'
      : variant === 'graphite'
      ? 'clay-surface-graphite'
      : 'clay-surface-raised clay-surface-raised-hover';

  return (
    <motion.button
      ref={ref}
      type={type}
      data-cursor={cursorLabel}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      whileHover={enabled ? { y: -2, scale: 1.015 } : undefined}
      whileTap={enabled ? { scale: 0.97 } : undefined}
      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
      className={`${clayClass} wryx-focus rounded-[999px] ${className}`}
      style={{ x: sx, y: sy, ...style }}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
}

/**
 * Kinetic split-line hero headline: rises from mask line-by-line on load
 * (GSAP power4.out, stagger 0.06s) + subtle Lenis velocity skew (<=2deg).
 */
export function KineticHeadline({
  lines,
  accentLineIndex,
  accentSuffix,
  className = '',
  style,
}: {
  lines: string[];
  accentLineIndex?: number;
  accentSuffix?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const containerRef = useRef<HTMLHeadingElement>(null);
  const skew = useMotionValue(0);
  const smoothSkew = useSpring(skew, { stiffness: 180, damping: 26 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (prefersReducedMotion()) return;
    const targets = el.querySelectorAll<HTMLElement>('[data-kline]');
    gsap.fromTo(
      targets,
      { yPercent: 112, opacity: 0 },
      {
        yPercent: 0,
        opacity: 1,
        duration: 0.85,
        stagger: 0.06,
        ease: 'power4.out',
        clearProps: 'transform',
      }
    );
  }, []);

  useAnimationFrame(() => {
    if (prefersReducedMotion()) return;
    const vel = sceneStore.getState().scrollVelocity;
    const clamped = Math.max(-2, Math.min(2, vel * 0.04));
    skew.set(clamped);
  });

  return (
    <motion.h1
      ref={containerRef}
      className={className}
      style={{ skewY: smoothSkew, transformOrigin: 'left center', ...style }}
    >
      {lines.map((line, i) => (
        <span key={line} className="block overflow-hidden pb-1 -mb-1">
          <span
            data-kline
            className="inline-block relative will-change-transform"
          >
            {line}
            {accentLineIndex === i && accentSuffix}
          </span>
        </span>
      ))}
    </motion.h1>
  );
}

/**
 * Raised clay pill marquee strip with zone names (marked demo).
 * Horizontal speed responds to scroll velocity via Motion useVelocity + useTransform.
 * Static wrapped strip under prefers-reduced-motion.
 */
const DEMO_MARQUEE_ZONES = [
  'general',
  'strategy',
  'dev',
  'off-topic',
  'design-crit',
  'quiet-focus',
];

export function ZoneMarqueeBand() {
  const [reduced, setReduced] = useState(() => prefersReducedMotion());
  const baseX = useMotionValue(0);
  const { scrollY } = useScroll();
  const scrollVelocity = useVelocity(scrollY);
  const smoothVelocity = useSpring(scrollVelocity, { damping: 50, stiffness: 400 });
  const velocityFactor = useTransform(smoothVelocity, [0, 1200], [0, 4], { clamp: false });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useAnimationFrame((_t, delta) => {
    if (reduced) return;
    const boost = Math.min(Math.abs(velocityFactor.get()), 6);
    const dir = velocityFactor.get() < -0.1 ? 1 : -1;
    let next = baseX.get() + dir * (0.025 + boost * 0.04) * (delta / 16.67) * 2.2;
    if (next <= -50) next += 50;
    if (next > 0) next -= 50;
    baseX.set(next);
  });

  const x = useTransform(baseX, (v) => `${v}%`);

  if (reduced) {
    return (
      <section aria-label="Sample zones" className="w-full py-2">
        <div className="flex flex-wrap items-center justify-center gap-3">
          {DEMO_MARQUEE_ZONES.map((z) => (
            <span
              key={z}
              className="clay-surface-raised px-5 py-2.5 inline-flex items-center gap-2 text-[14px] font-medium"
              style={{ borderRadius: 'var(--r-chip)', color: 'var(--ink)', fontFamily: 'var(--font-mono)' }}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent-fill)' }} aria-hidden="true" />
              #{z}
              <span className="text-[11px] uppercase" style={{ color: 'var(--ink-3)' }}>demo</span>
            </span>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Sample zones marquee"
      className="relative w-full overflow-hidden py-4 select-none"
    >
      <motion.div style={{ x }} className="flex w-max items-center gap-4 will-change-transform">
        {[0, 1].map((dup) => (
          <div key={dup} aria-hidden={dup > 0} className="flex items-center gap-4 pr-4 shrink-0">
            {DEMO_MARQUEE_ZONES.map((z) => (
              <span
                key={`${dup}-${z}`}
                className="clay-surface-raised px-5 py-2.5 inline-flex items-center gap-2.5 text-[14px] font-medium whitespace-nowrap"
                style={{
                  borderRadius: 'var(--r-chip)',
                  color: 'var(--ink)',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--accent-fill)' }}
                  aria-hidden="true"
                />
                #{z}
                <span
                  className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    color: 'var(--ink-3)',
                  }}
                >
                  demo
                </span>
              </span>
            ))}
          </div>
        ))}
      </motion.div>
    </section>
  );
}

/**
 * Raised clay card with pointer tilt (<=10deg) and `--mx`/`--my` glare highlight.
 * Uses Motion values only; disabled on touch/mobile/reduced-motion.
 */
export interface TiltClayCardProps extends React.HTMLAttributes<HTMLElement> {
  variant?: 'raised' | 'lime' | 'sunken';
  tiltMax?: number;
  cursorLabel?: string;
  children: ReactNode;
}

export function TiltClayCard({
  variant = 'raised',
  tiltMax = 8,
  cursorLabel,
  className = '',
  style,
  children,
  ...rest
}: TiltClayCardProps) {
  const enabled = useFinePointerDesktop() && variant !== 'sunken';
  const ref = useRef<HTMLElement>(null);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 320, damping: 28 });
  const sry = useSpring(ry, { stiffness: 320, damping: 28 });

  const handleMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!enabled || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    ry.set((px - 0.5) * tiltMax * 2);
    rx.set(-(py - 0.5) * tiltMax * 2);
    ref.current.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    ref.current.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  };

  const reset = () => {
    rx.set(0);
    ry.set(0);
  };

  const clayClass =
    variant === 'lime'
      ? 'clay-surface-lime'
      : variant === 'sunken'
      ? 'clay-surface-sunken'
      : 'clay-surface-raised clay-surface-raised-hover';

  return (
    <motion.article
      ref={ref}
      data-cursor={cursorLabel}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      style={{
        rotateX: srx,
        rotateY: sry,
        transformPerspective: 1000,
        ...style,
      }}
      className={`${clayClass} overflow-hidden ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {enabled && (
        <span
          aria-hidden="true"
          className="clay-glare pointer-events-none absolute inset-0 rounded-[inherit] z-0"
        />
      )}
      <div className="relative z-10 h-full w-full flex flex-col justify-between">{children}</div>
    </motion.article>
  );
}

/**
 * Sticky stacked card deck for Four Core Principles: as each card arrives,
 * previous cards scale gently toward 0.95.
 */
export interface PrincipleCardItem {
  title: string;
  body: string;
  tag: string;
  icon: ReactNode;
}

export function StackedPrinciples({ items }: { items: PrincipleCardItem[] }) {
  const [reduced, setReduced] = useState(() => prefersReducedMotion());

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  if (reduced) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {items.map((item) => (
          <article key={item.title} className="clay-surface-raised p-7 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[12px] uppercase tracking-wider" style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}>
                {item.tag}
              </span>
              {item.icon}
            </div>
            <h3 className="text-[22px] font-semibold" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
              {item.title}
            </h3>
            <p className="text-[15px] leading-relaxed" style={{ color: 'var(--ink-2)' }}>{item.body}</p>
          </article>
        ))}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-6 pb-8">
      {items.map((item, idx) => (
        <motion.div
          key={item.title}
          initial={{ opacity: 0, y: 40, filter: 'blur(8px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.48, delay: idx * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
          className="md:sticky"
          style={{
            top: `${96 + idx * 18}px`,
            zIndex: idx + 1,
            transform: `scale(${1 - (items.length - 1 - idx) * 0.012})`,
          }}
        >
          <TiltClayCard
            tiltMax={4}
            className="p-7 sm:p-9 min-h-[168px]"
            style={{
              boxShadow: 'var(--clay-shadow-raised-hover)',
            }}
          >
            <div className="flex items-center justify-between gap-4 mb-4">
              <span
                className="clay-surface-sunken px-3 py-1 rounded-full text-[11px] uppercase tracking-wider"
                style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}
              >
                0{idx + 1} · {item.tag}
              </span>
              <span
                className="clay-surface-sunken w-10 h-10 rounded-full inline-flex items-center justify-center"
                style={{ color: 'var(--accent-text)' }}
              >
                {item.icon}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <h3
                className="md:col-span-6 text-[24px] sm:text-[30px] font-semibold leading-tight tracking-tight"
                style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}
              >
                {item.title}
              </h3>
              <p
                className="md:col-span-6 text-[15px] sm:text-[16px] leading-relaxed"
                style={{ color: 'var(--ink-2)' }}
              >
                {item.body}
              </p>
            </div>
          </TiltClayCard>
        </motion.div>
      ))}
    </div>
  );
}

/**
 * ScrollTrigger.batch reveal for card lists: rise 40px from blur(8px) to 0, stagger 0.08.
 */
export function useScrollBatchReveal(selector: string, scopeRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const scope = scopeRef.current;
    if (!scope || prefersReducedMotion()) return;
    const els = scope.querySelectorAll<HTMLElement>(selector);
    if (els.length === 0) return;

    gsap.set(els, { opacity: 0, y: 40, filter: 'blur(8px)' });
    const triggers = ScrollTrigger.batch(els, {
      start: 'top 88%',
      once: true,
      onEnter: (batch) => {
        gsap.to(batch, {
          opacity: 1,
          y: 0,
          filter: 'blur(0px)',
          duration: 0.56,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'filter,transform',
        });
      },
    });

    return () => {
      triggers.forEach((t) => t.kill());
    };
  }, [selector, scopeRef]);
}

/**
 * ~700ms clay panel route transition wipe: slides up to cover page, drops away
 * to reveal the new route. Disabled under prefers-reduced-motion.
 */
export function RouteTransitionWipe({ pathname }: { pathname: string }) {
  const [wipeKey, setWipeKey] = useState<string | null>(null);
  const firstRef = useRef(true);

  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    if (prefersReducedMotion()) return;
    setWipeKey(pathname);
    const id = window.setTimeout(() => setWipeKey(null), 680);
    return () => window.clearTimeout(id);
  }, [pathname]);

  return (
    <AnimatePresence>
      {wipeKey && (
        <motion.div
          key={wipeKey}
          aria-hidden="true"
          initial={{ y: '100%' }}
          animate={{ y: ['100%', '0%', '0%', '-100%'] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.68, times: [0, 0.36, 0.56, 1], ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[80] pointer-events-none flex items-center justify-center"
          style={{
            backgroundImage: 'var(--clay-bg-graphite)',
            boxShadow: 'inset 0 4px 12px rgba(255,255,255,0.08)',
          }}
        >
          <div className="clay-surface-lime w-14 h-14 rounded-[20px] flex items-center justify-center text-[22px] font-bold" style={{ fontFamily: 'var(--font-mono)' }}>
            W
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * 40px raised clay icon chip used ONLY in section headers (18px icon, stroke 1.75).
 * Icon color is `--accent-text` (#B7F34A on dark / #345E00 on light, >6:1 contrast).
 */
export function SectionIconChip({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="clay-surface-raised w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0"
      style={{
        borderRadius: 'var(--r-chip)',
        color: 'var(--accent-text)',
      }}
    >
      {children}
    </span>
  );
}

/**
 * Live perf overlay toggled with `?debug=perf`. Shows FPS, draw calls, and active tier.
 */
export function PerfOverlay() {
  const snap = useSceneStore();
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setEnabled(params.get('debug') === 'perf');
  }, []);

  if (!enabled) return null;

  return (
    <aside
      aria-label="Performance debug overlay"
      className="clay-surface-sunken fixed bottom-4 left-4 z-[75] px-3.5 py-2 flex items-center gap-3 text-[12px]"
      style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink)' }}
    >
      <span>FPS: <strong style={{ color: 'var(--accent-text)' }}>{snap.fps}</strong></span>
      <span>Calls: <strong>{snap.drawCalls}</strong></span>
      <span>Tier: <strong className="uppercase">{snap.tier}</strong></span>
    </aside>
  );
}
