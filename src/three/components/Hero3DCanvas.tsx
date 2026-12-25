import { useEffect, useRef, useState } from 'react';
import type { MotionSpeedMode, ThemeMode, WorkstationConfigId } from '../core/types';
import { CommunicationCore3DScene } from '../scenes/CommunicationCore3D';
import { isWebGLAvailable, prefersReducedMotion, readDocumentTheme } from '../utils/capabilities';

export interface Hero3DCanvasProps {
  configId: WorkstationConfigId;
  motionSpeed: MotionSpeedMode;
}

/**
 * Full-viewport backdrop mount for guest sub-pages (/manifesto, /arsenal, /signal).
 * Reuses the bloom-enabled CommunicationCore3DScene with zero per-frame allocations.
 */
export function Hero3DCanvas({ configId, motionSpeed }: Hero3DCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CommunicationCore3DScene | null>(null);
  const [fallback, setFallback] = useState<boolean>(() => !isWebGLAvailable());
  const [theme, setTheme] = useState<ThemeMode>(() => readDocumentTheme());

  useEffect(() => {
    const host = hostRef.current;
    if (!host || fallback) return;

    const scene = new CommunicationCore3DScene({
      container: host,
      initialTheme: readDocumentTheme(),
      initialPreset: motionSpeed,
      reducedMotion: prefersReducedMotion(),
      variant: 'backdrop',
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
    // Mount once per session; props sync below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallback]);

  useEffect(() => {
    sceneRef.current?.setMotionPreset(motionSpeed);
  }, [motionSpeed]);

  useEffect(() => {
    sceneRef.current?.focusConfig(configId);
  }, [configId]);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 z-0 pointer-events-none"
        style={{
          width: '100vw',
          height: '100vh',
          maxWidth: 'none',
          overflow: 'visible',
          background:
            theme === 'dark'
              ? 'radial-gradient(circle at 72% 45%, rgba(181, 244, 92, 0.08), transparent 45%), radial-gradient(circle at 28% 70%, rgba(69, 201, 237, 0.06), transparent 45%), #0B0D10'
              : 'radial-gradient(circle at 72% 45%, rgba(101, 163, 13, 0.08), transparent 45%), radial-gradient(circle at 28% 70%, rgba(2, 132, 199, 0.06), transparent 45%), #F5F5F0',
        }}
      />
    );
  }

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        maxWidth: 'none',
        overflow: 'visible',
        zIndex: 0,
        background: 'transparent',
      }}
    />
  );
}
