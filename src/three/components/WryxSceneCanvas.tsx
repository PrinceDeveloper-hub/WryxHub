import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WryxSceneEngine } from '../core/WryxSceneEngine';
import type {
  InteractableMeta,
  MotionSpeedMode,
  ThemeMode,
  WorkstationConfigId,
} from '../core/types';
import { isWebGLAvailable, readDocumentTheme } from '../utils/capabilities';

export interface WryxSceneCanvasProps {
  configId: WorkstationConfigId;
  motionSpeed: MotionSpeedMode;
  onConfigChange: (config: WorkstationConfigId) => void;
}

/**
 * Full-viewport fixed Three.js workstation canvas with NO white overlay,
 * reading tokens live from CSS custom properties and reacting to Calm/Normal/Brisk.
 */
export function WryxSceneCanvas({
  configId,
  motionSpeed,
  onConfigChange,
}: WryxSceneCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WryxSceneEngine | null>(null);
  const onConfigRef = useRef(onConfigChange);
  onConfigRef.current = onConfigChange;

  const [ready, setReady] = useState(false);
  const [fallback, setFallback] = useState<boolean>(() => !isWebGLAvailable());
  const [hovered, setHovered] = useState<InteractableMeta | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || fallback) return;

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    const engine = new WryxSceneEngine({
      canvas,
      initialConfig: configId,
      initialTheme: readDocumentTheme(),
      initialSpeed: motionSpeed,
      onReady: () => setReady(true),
      onConfigRequest: (next) => onConfigRef.current(next),
      onHover: (meta) => setHovered(meta),
      onContextLost: () => setFallback(true),
    });

    if (!engine.isReady()) {
      canvas.remove();
      setFallback(true);
      return;
    }

    engineRef.current = engine;

    const onResize = () => engine.resize(window.innerWidth, window.innerHeight);
    const onMove = (e: PointerEvent) => engine.handlePointerMove(e.clientX, e.clientY);
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, a, input, textarea, select, [role="dialog"]')) return;
      engine.handleBackgroundClick(e.clientX, e.clientY);
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('click', onClick, { passive: true });

    const themeObs = new MutationObserver(() => {
      const next: ThemeMode = readDocumentTheme();
      engine.setTheme(next);
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      themeObs.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('click', onClick);
      engine.dispose();
      engineRef.current = null;
      canvas.remove();
    };
    // Mount once per guest session; props sync via effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallback]);

  useEffect(() => {
    engineRef.current?.setConfig(configId);
  }, [configId]);

  useEffect(() => {
    engineRef.current?.setMotionSpeed(motionSpeed);
  }, [motionSpeed]);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none"
        style={{ backgroundColor: 'var(--bg)' }}
      />
    );
  }

  return (
    <>
      <div
        ref={hostRef}
        aria-hidden="true"
        style={{ transform: 'translateZ(0)' }}
        className="fixed inset-0 z-0 w-screen h-screen pointer-events-none overflow-hidden"
      />

      {/* Minimal flat loading state while first WebGL frame compiles */}
      <AnimatePresence>
        {!ready && (
          <motion.div
            key="wryx-poster-loader"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.38 }}
            className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none"
            style={{ backgroundColor: 'var(--bg)', color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}
          >
            <span className="text-[12px] tracking-wider uppercase">Loading 3D scene…</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Solid matte hover label (no blur/translucency) */}
      <AnimatePresence>
        {ready && hovered && (
          <motion.div
            key={hovered.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-5 right-5 z-30 pointer-events-none px-3 py-1.5 rounded-[4px] flex items-center gap-2"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--line-strong)',
              color: 'var(--ink)',
            }}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent-fill)' }} aria-hidden="true" />
            <span className="text-[13px] font-medium">{hovered.title}</span>
            <span className="text-[12px]" style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink-3)' }}>
              {hovered.metric}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
