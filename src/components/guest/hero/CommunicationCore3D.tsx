import { useEffect, useRef, useState } from 'react';
import type { MotionSpeedMode, ThemeMode, WorkstationConfigId } from '../../../three/core/types';
import { CommunicationCore3DScene } from '../../../three/scenes/CommunicationCore3D';
import { isWebGLAvailable, prefersReducedMotion, readDocumentTheme } from '../../../three/utils/capabilities';

export interface CommunicationCore3DProps {
  configId: WorkstationConfigId;
  motionSpeed: MotionSpeedMode;
  className?: string;
}

/**
 * Isolated right-column Three.js mount for the futuristic glass communication core.
 * Handles WebGL lifecycle, theme synchronization, and graceful CSS fallback.
 */
export function CommunicationCore3D({
  configId,
  motionSpeed,
  className = '',
}: CommunicationCore3DProps) {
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
      variant: 'hero',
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
    // Mount once; props sync in dedicated effects below.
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
        className={`relative flex items-center justify-center ${className}`}
      >
        <div
          className="w-[340px] h-[340px] rounded-full"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle at 38% 34%, rgba(69,201,237,0.34), rgba(181,244,92,0.12) 48%, rgba(11,13,16,0.2) 72%, transparent 100%)'
                : 'radial-gradient(circle at 38% 34%, rgba(2,132,199,0.22), rgba(101,163,13,0.12) 52%, transparent 78%)',
            border: '1px solid var(--line)',
            boxShadow: 'inset 0 0 60px rgba(69, 201, 237, 0.22)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      aria-label="Interactive 3D futuristic communication network sphere"
      role="img"
      className={`relative w-full h-full pointer-events-auto cursor-grab active:cursor-grabbing ${className}`}
    />
  );
}
