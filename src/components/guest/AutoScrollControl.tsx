import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Pause, Play } from 'lucide-react';
import { getActiveLenis } from '../../three/hooks/useLenisScroll';
import { prefersReducedMotion } from '../../three/utils/capabilities';

/** Gentle downward speeds in CSS pixels per second. */
const SPEEDS = [
  { label: '0.5×', pxPerSec: 22 },
  { label: '1×', pxPerSec: 44 },
  { label: '1.5×', pxPerSec: 72 },
] as const;

/**
 * Optional, user-activated auto-scroll for the Launchpad:
 * - Off by default; never scrolls on its own after load.
 * - Moves smoothly downward through the active Lenis instance (or native scroll as fallback).
 * - Pauses on any manual wheel, touch, scroll-key or outside pointer interaction.
 * - Stops at the end of the document and waits for the user to start it again.
 */
export function AutoScrollControl() {
  const [active, setActive] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(1);
  const [reduced, setReduced] = useState(() => prefersReducedMotion());
  const controlRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Stop as soon as the user scrolls or interacts with the page outside this control.
  useEffect(() => {
    if (!active) return;

    const pause = (e: Event) => {
      if (e.target instanceof Node && controlRef.current?.contains(e.target)) return;
      if (e.type === 'keydown') {
        const key = (e as KeyboardEvent).key;
        if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(key)) return;
      }
      setActive(false);
    };

    window.addEventListener('wheel', pause, { passive: true });
    window.addEventListener('touchstart', pause, { passive: true });
    window.addEventListener('pointerdown', pause, true);
    window.addEventListener('keydown', pause);
    return () => {
      window.removeEventListener('wheel', pause);
      window.removeEventListener('touchstart', pause);
      window.removeEventListener('pointerdown', pause, true);
      window.removeEventListener('keydown', pause);
    };
  }, [active]);

  // Advance the scroll position every frame while active.
  useEffect(() => {
    if (!active) return;

    let frame = 0;
    let last = performance.now();
    const speed = SPEEDS[speedIndex].pxPerSec;

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      const lenis = getActiveLenis();
      const maxScroll = Math.max(
        0,
        lenis ? lenis.limit : document.documentElement.scrollHeight - window.innerHeight
      );
      const current = lenis ? lenis.scroll : window.scrollY;

      if (current >= maxScroll - 1) {
        setActive(false);
        return;
      }

      const next = Math.min(maxScroll, current + speed * dt);
      if (lenis) {
        lenis.scrollTo(next, { immediate: true, force: true });
      } else {
        window.scrollTo(0, next);
      }
      frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [active, speedIndex]);

  if (reduced) return null;

  const cycleSpeed = () => setSpeedIndex((i) => (i + 1) % SPEEDS.length);

  return (
    <div
      ref={controlRef}
      className="fixed right-4 sm:right-6 bottom-4 sm:bottom-6 z-30 flex items-center gap-1 rounded-full p-1 pointer-events-auto"
      style={{
        backgroundColor: 'var(--surface)',
        backdropFilter: 'blur(18px) saturate(140%)',
        WebkitBackdropFilter: 'blur(18px) saturate(140%)',
        border: '1px solid var(--line)',
        boxShadow: '0 10px 28px -14px rgba(0, 0, 0, 0.6)',
      }}
    >
      <button
        type="button"
        onClick={() => setActive((a) => !a)}
        aria-pressed={active}
        aria-label={active ? 'Pause auto-scroll' : 'Start auto-scroll'}
        title={active ? 'Pause auto-scroll' : 'Auto-scroll down the page'}
        data-cursor={active ? 'Pause' : 'Play'}
        className="wryx-focus h-8 pl-2 pr-3 rounded-full inline-flex items-center gap-1.5 text-[11.5px] font-medium transition-colors"
        style={{
          color: active ? 'var(--on-accent)' : 'var(--ink-2)',
          backgroundColor: active ? 'var(--accent-fill)' : 'transparent',
          fontFamily: 'var(--font-mono)',
        }}
      >
        {active ? (
          <Pause className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
        )}
        <span>{active ? 'Pause' : 'Auto-scroll'}</span>
        <ArrowDown className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
      </button>

      <span
        aria-hidden="true"
        className="w-px h-4 shrink-0"
        style={{ backgroundColor: 'var(--line)' }}
      />

      <button
        type="button"
        onClick={cycleSpeed}
        aria-label={`Auto-scroll speed ${SPEEDS[speedIndex].label}. Click to change.`}
        title="Change auto-scroll speed"
        data-cursor="Speed"
        className="wryx-focus h-8 px-2.5 rounded-full text-[11px] font-semibold transition-colors"
        style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-mono)' }}
      >
        {SPEEDS[speedIndex].label}
      </button>
    </div>
  );
}
