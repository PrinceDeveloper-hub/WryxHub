import { useEffect, useRef, useState } from 'react';
import type { MotionSpeedMode, ThemeMode } from '../core/types';
import { DigitalUniverse3DScene } from '../scenes/DigitalUniverse3D';
import { isWebGLAvailable, prefersReducedMotion, readDocumentTheme } from '../utils/capabilities';

export interface DigitalUniverseCanvasProps {
  motionSpeed?: MotionSpeedMode;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Full-viewport 3D digital universe visualization with floating organic stars.
 * Matches WryxHub dark-mode cyan/lime aesthetic with zero per-frame allocations.
 */
export function DigitalUniverseCanvas({
  motionSpeed = 'normal',
  className,
  style,
}: DigitalUniverseCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DigitalUniverse3DScene | null>(null);
  const [fallback, setFallback] = useState<boolean>(() => !isWebGLAvailable());
  const [theme, setTheme] = useState<ThemeMode>(() => readDocumentTheme());

  useEffect(() => {
    const host = hostRef.current;
    if (!host || fallback) return;

    const scene = new DigitalUniverse3DScene({
      container: host,
      initialTheme: readDocumentTheme(),
      initialPreset: motionSpeed,
      reducedMotion: prefersReducedMotion(),
      onContextLost: () => setFallback(true),
    });
    const canvas = host.querySelector('canvas');
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) {
      scene.dispose();
      setFallback(true);
      return;
    }
    sceneRef.current = scene;

    const themeObs = new MutationObserver(() => {
      const next = readDocumentTheme();
      setTheme(next);
      scene.setTheme(next);
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      themeObs.disconnect();
      scene.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallback]);

  // Sync motion preset changes
  useEffect(() => {
    sceneRef.current?.setMotionPreset(motionSpeed);
  }, [motionSpeed]);

  // Theme sync from state changes
  useEffect(() => {
    sceneRef.current?.setTheme(theme);
  }, [theme]);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className={`absolute top-0 left-0 z-0 pointer-events-none ${className || ''}`}
        style={{
          width: '100%',
          height: '100%',
          background:
            theme === 'dark'
              ? 'radial-gradient(circle at 72% 45%, rgba(181, 244, 92, 0.08), transparent 45%), radial-gradient(circle at 28% 70%, rgba(69, 201, 237, 0.06), transparent 45%), #0B0D10'
              : 'radial-gradient(circle at 72% 45%, rgba(101, 163, 13, 0.08), transparent 45%), radial-gradient(circle at 28% 70%, rgba(2, 132, 199, 0.06), transparent 45%), #F5F5F0',
          ...style,
        }}
      />
    );
  }

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`absolute top-0 left-0 z-0 pointer-events-none ${className || ''}`}
      style={{
        width: '100%',
        height: '100%',
        ...style,
      }}
    />
  );
}