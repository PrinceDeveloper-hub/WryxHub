import type { QualityTier } from '../core/types';

let cachedWebGLSupport: boolean | null = null;

/** Checks whether the browser supports a usable WebGL2 or WebGL1 context. */
export function isWebGLAvailable(): boolean {
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    cachedWebGLSupport = false;
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { powerPreference: 'default' }) ||
      canvas.getContext('webgl', { powerPreference: 'default' }) ||
      canvas.getContext('experimental-webgl');
    cachedWebGLSupport = Boolean(gl);
    // Explicitly drop our probe context so we don't leak a context slot.
    if (gl && 'getExtension' in gl) {
      const ext = gl.getExtension('WEBGL_lose_context');
      ext?.loseContext();
    }
  } catch {
    cachedWebGLSupport = false;
  }
  return cachedWebGLSupport;
}

/** True when the user prefers reduced motion via OS/browser accessibility settings. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Subscribes to changes in prefers-reduced-motion. Returns an unsubscribe fn. */
export function subscribeReducedMotion(onChange: (reduced: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const handler = (event: MediaQueryListEvent) => onChange(event.matches);
  mq.addEventListener('change', handler);
  return () => mq.removeEventListener('change', handler);
}

/** True on mobile/touch-first narrow viewports where simplified scenes are preferred. */
export function isCompactViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return window.innerWidth < 768 || (coarse && window.innerWidth < 1024);
}

/**
 * Computes an adaptive rendering quality tier without user configuration.
 * - `low`: mobile/compact screens or low core count
 * - `medium`: standard laptops / tablets
 * - `high`: desktop GPUs / wide screens
 */
export function detectQualityTier(): QualityTier {
  if (typeof window === 'undefined') return 'medium';
  if (isCompactViewport()) return 'low';
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const dpr = window.devicePixelRatio || 1;
  if (cores <= 4 && dpr <= 1.5) return 'medium';
  return 'high';
}

/** Adaptive devicePixelRatio cap per quality tier (`dpr={[1, 1.5]}`). */
export function getAdaptivePixelRatio(quality: QualityTier): number {
  const native = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  if (quality === 'low') return Math.min(native, 1.25);
  return Math.min(native, 1.5);
}

/** Reads the current guest/workspace theme polarity from the document root. */
export function readDocumentTheme(): 'dark' | 'light' {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}
