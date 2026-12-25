import { useEffect } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { sceneStore } from '../core/sceneStore';
import { prefersReducedMotion } from '../utils/capabilities';

gsap.registerPlugin(ScrollTrigger);

let activeLenis: Lenis | null = null;

/** Returns the site's active Lenis instance (null under reduced motion or outside GuestLayout). */
export function getActiveLenis(): Lenis | null {
  return activeLenis;
}

/**
 * Integrates Lenis smooth scrolling cleanly with GSAP ScrollTrigger and feeds
 * normalized scroll progress + live velocity directly into `sceneStore` without
 * triggering React re-renders on every wheel tick.
 * Turns Lenis off inside scrollable panels marked with `data-lenis-prevent`.
 */
export function useLenisScroll(): void {
  useEffect(() => {
    if (prefersReducedMotion()) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.4,
    });
    activeLenis = lenis;

    lenis.on('scroll', (instance: { progress: number; velocity: number }) => {
      ScrollTrigger.update();
      const p = Math.max(0, Math.min(1, instance.progress || 0));
      const v = instance.velocity || 0;
      sceneStore.updateScroll(p, v);
    });

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      if (activeLenis === lenis) activeLenis = null;
      lenis.destroy();
    };
  }, []);
}
