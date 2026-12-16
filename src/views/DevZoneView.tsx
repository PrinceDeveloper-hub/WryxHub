import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import WryxOS from '@/devzone/wryxos/App';

type Stage = 'confirm' | 'booting' | 'ready';

const BOOT_LINES = [
  'wryx bootloader 2.0',
  'loading kernel modules...',
  'mounting /dev/wryx0',
  'starting compositor',
  'starting Wryxterm (KERNEXT shell)',
  'desktop ready',
];

/**
 * WryxOS Dev Zone.
 *
 * Opens like a virtual machine: a full-screen layer over the app, with a
 * confirmation step, a boot animation, and F11 / button fullscreen. The
 * desktop itself lives in `src/devzone/wryxos/` (WryxOS desktop + Wryx
 * terminal engine) and is lazy-loaded with this route.
 */
export function DevZoneView({ onClose }: { onClose?: () => void }) {
  const [stage, setStage] = useState<Stage>('confirm');
  const [line, setLine] = useState(0);
  const shellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (stage !== 'booting') return;
    const timer = window.setInterval(() => {
      setLine((value) => {
        if (value >= BOOT_LINES.length - 1) {
          window.clearInterval(timer);
          window.setTimeout(() => setStage('ready'), 420);
          return value;
        }
        return value + 1;
      });
    }, 320);
    return () => window.clearInterval(timer);
  }, [stage]);

  const toggleFullscreen = useCallback(async () => {
    const node = shellRef.current;
    if (!node) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await node.requestFullscreen();
      }
    } catch {
      // The browser can refuse (permissions or an embedded frame); F11 still works.
    }
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'F11') return;
      event.preventDefault();
      void toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [toggleFullscreen]);

  const exit = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    onClose?.();
  };

  return (
    <div
      ref={shellRef}
      className="fixed inset-0 z-50 flex flex-col bg-dark-surface-container-lowest"
    >
      {stage === 'ready' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <WryxOS onQuit={exit} />
        </div>
      ) : (
        <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden">
          <div className="absolute inset-0 cyber-grid-bg opacity-40" aria-hidden="true" />

          {stage === 'confirm' ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative z-10 w-full max-w-md p-gutter-xl rounded-2xl bg-dark-surface-container-high clay-panel flex flex-col gap-gutter-md text-center"
            >
              <span className="mx-auto w-12 h-12 rounded-2xl bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">desktop_windows</span>
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-md text-dark-on-surface">
                  Enter WryxOS Dev Zone?
                </h2>
                <p className="font-body text-body-md text-dark-on-surface-variant">
                  This opens the WryxOS desktop with the Wryx terminal, files, browser and
                  settings. Press F11 for fullscreen. You can leave at any time.
                </p>
              </div>
              <div className="flex items-center justify-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setStage('booting')}
                  className="px-gutter-lg py-1.5 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
                >
                  Launch WryxOS
                </button>
                <button
                  type="button"
                  onClick={exit}
                  className="px-gutter-lg py-1.5 rounded-full bg-dark-surface-container text-dark-on-surface-variant clay-pill font-label text-label-md"
                >
                  Stay here
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="relative z-10 w-full max-w-sm flex flex-col items-center gap-gutter-md"
            >
              <motion.span
                animate={{ scale: [1, 1.06, 1], opacity: [0.85, 1, 0.85] }}
                transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                className="w-16 h-16 rounded-2xl bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center font-headline text-headline-lg"
              >
                W
              </motion.span>
              <span className="font-label text-label-md text-dark-on-surface-variant">
                Starting WryxOSâ€¦
              </span>
              <div className="w-full h-1 rounded-full bg-dark-surface-container-high overflow-hidden">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: `${((line + 1) / BOOT_LINES.length) * 100}%` }}
                  transition={{ duration: 0.3 }}
                  className="h-full bg-dark-secondary"
                />
              </div>
              <div className="w-full font-mono text-mono-sm text-dark-on-surface-variant flex flex-col gap-0.5">
                {BOOT_LINES.slice(0, line + 1).map((text) => (
                  <span key={text} className="truncate">
                    <span className="text-cyber-neon">ok</span> {text}
                  </span>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      )}
</div>
  );
}




