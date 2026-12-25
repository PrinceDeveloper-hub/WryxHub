import { useEffect, useRef, useState } from 'react';
import type { MotionSpeedMode, WorkstationConfigId } from '../../three/core/types';
import { CosmicEngine } from '../../three/cosmic/CosmicEngine';
import { isWebGLAvailable, prefersReducedMotion, readDocumentTheme } from '../../three/utils/capabilities';

export interface CosmicEnvironmentProps {
  showHeroCore: boolean;
  configId: WorkstationConfigId;
  motionSpeed: MotionSpeedMode;
}

/**
 * Global edge-to-edge cosmic universe mounted ONCE inside GuestLayout:
 * - Deep-space CSS atmospheric backdrop (near-black charcoal with navy/cyan/lime undertones)
 * - Single persistent transparent Three.js WebGL canvas (`alpha: true`, `pointer-events: none`)
 * - 3-layer starfield + drifting dust + foreground bokeh + subtle wisps persist across ALL guest routes
 * - Seamlessly hosts the hero dark-glass communication core on `/` with zero black rectangle
 */
export function CosmicEnvironment({
  showHeroCore,
  configId,
  motionSpeed,
}: CosmicEnvironmentProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CosmicEngine | null>(null);
  const [fallback, setFallback] = useState<boolean>(() => !isWebGLAvailable());

  useEffect(() => {
    const host = hostRef.current;
    if (!host || fallback) return;

    const engine = new CosmicEngine({
      container: host,
      initialTheme: readDocumentTheme(),
      initialPreset: motionSpeed,
      initialShowHeroCore: showHeroCore,
      reducedMotion: prefersReducedMotion(),
      onContextLost: () => setFallback(true),
    });

    const canvas = host.querySelector('canvas');
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) {
      engine.dispose();
      setFallback(true);
      return;
    }
    engineRef.current = engine;

    const themeObs = new MutationObserver(() => {
      engine.setTheme(readDocumentTheme());
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      themeObs.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
    // Mount once per GuestLayout lifetime so particles stay continuous across route changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallback]);

  useEffect(() => {
    engineRef.current?.setShowHeroCore(showHeroCore);
  }, [showHeroCore]);

  useEffect(() => {
    engineRef.current?.setMotionPreset(motionSpeed);
  }, [motionSpeed]);

  useEffect(() => {
    engineRef.current?.focusConfig(configId);
  }, [configId]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 w-full h-full overflow-hidden pointer-events-none z-0"
    >
      {/* Layer 0: Deep-space full-bleed base gradient (dark) */}
      <div
        className="absolute inset-0 hidden dark:block"
        style={{
          background:
            'radial-gradient(ellipse 75% 60% at 74% 38%, rgba(16, 48, 66, 0.42) 0%, rgba(10, 22, 34, 0.18) 46%, transparent 74%), radial-gradient(ellipse 52% 46% at 82% 20%, rgba(44, 78, 28, 0.14) 0%, transparent 70%), radial-gradient(ellipse 68% 58% at 16% 84%, rgba(12, 34, 52, 0.28) 0%, transparent 72%), linear-gradient(180deg, #06090F 0%, #080C12 48%, #06080D 100%)',
        }}
      />

      {/* Layer 0: Clean full-bleed base (light mode) */}
      <div
        className="absolute inset-0 dark:hidden"
        style={{
          background:
            'radial-gradient(ellipse 68% 54% at 72% 40%, rgba(2, 132, 199, 0.06) 0%, transparent 70%), radial-gradient(ellipse 46% 42% at 82% 22%, rgba(101, 163, 13, 0.05) 0%, transparent 70%), #F5F5F0',
        }}
      />

      {/* Layer 1: Single persistent transparent Three.js universe + hero core canvas */}
      {!fallback && (
        <div
          ref={hostRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      )}
    </div>
  );
}
