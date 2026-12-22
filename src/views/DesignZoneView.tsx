import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WryxStudio } from '@/devzone/wryxstudio/WryxStudio';
import { silk, silkTransition } from '@/lib/motion';

type Stage = 'confirm' | 'booting' | 'ready';

const BOOT_LINES = [
  'loading wryxstudio.wasm',
  'linking rust canvas core',
  'allocating document buffer',
  'building layer stack',
  'starting design shell',
  'studio ready',
];

/**
 * WryxStudio — the Design zone.
 *
 * Opens a full-screen layer over the app, like the Dev zone virtual machine,
 * then mounts the WryxStudio editor. The editor engine is Rust compiled to
 * WebAssembly (`wryxstudio/` crate); this view is only the launcher and frame.
 */
export function DesignZoneView({ onClose }: { onClose?: () => void }) {
  const [stage, setStage] = useState<Stage>('confirm');
  const [line, setLine] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const shellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (stage !== 'booting') return;
    const timer = window.setInterval(() => {
      setLine((value) => {
        if (value >= BOOT_LINES.length - 1) {
          window.clearInterval(timer);
          window.setTimeout(() => setStage('ready'), 380);
          return value;
        }
        return value + 1;
      });
    }, 300);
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
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'F11') return;
      event.preventDefault();
      void toggleFullscreen();
    };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
    };
  }, [toggleFullscreen]);

  const exit = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    onClose?.();
  };

  return (
    <motion.div
      ref={shellRef}
      {...silk.backdrop}
      className="fixed inset-0 z-50 h-dvh w-full flex flex-col bg-dark-surface-container-lowest overflow-hidden"
    >
      <AnimatePresence mode="wait" initial={false}>
      {stage === 'ready' ? (
        <motion.div key="studio-ready" {...silk.backdrop} className="flex-1 min-h-0 flex flex-col">
          <WryxStudio />
        </motion.div>
      ) : (
        <motion.div
          key="studio-launch"
          {...silk.backdrop}
          className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden p-gutter-md"
        >
          <div className="absolute inset-0 cyber-grid-bg opacity-40" aria-hidden="true" />

          {stage === 'confirm' ? (
            <motion.div
              {...silk.modal}
              className="relative z-10 w-full max-w-md max-h-[90dvh] overflow-y-auto p-gutter-lg sm:p-gutter-xl rounded-2xl bg-dark-surface-container-high clay-panel flex flex-col gap-gutter-md text-center"
            >
              <span className="mx-auto w-12 h-12 rounded-2xl bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">palette</span>
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-md text-dark-on-surface">
                  Enter WryxStudio Design Zone?
                </h2>
                <p className="font-body text-body-md text-dark-on-surface-variant">
                  This opens WryxStudio, a layered design editor that runs on a Rust
                  WebAssembly core. Brush, shapes, text, filters and layers are all
                  handled by the studio engine. Press F11 for fullscreen.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
                <motion.button
                  type="button"
                  {...silk.hover}
                  {...silk.press}
                  onClick={() => setStage('booting')}
                  className="px-gutter-lg py-1.5 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
                >
                  Launch WryxStudio
                </motion.button>
                <motion.button
                  type="button"
                  {...silk.press}
                  onClick={exit}
                  className="px-gutter-lg py-1.5 rounded-full bg-dark-surface-container text-dark-on-surface-variant clay-pill font-label text-label-md"
                >
                  Stay here
                </motion.button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              {...silk.entrance}
              className="relative z-10 w-full max-w-sm flex flex-col items-center gap-gutter-md"
            >
              <span className="w-16 h-16 rounded-2xl bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center font-headline text-headline-lg">
                W
              </span>
              <span className="font-label text-label-md text-dark-on-surface-variant">
                Starting WryxStudio…
              </span>
              <div className="w-full h-1 rounded-full bg-dark-surface-container-high overflow-hidden">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: `${((line + 1) / BOOT_LINES.length) * 100}%` }}
                  transition={silkTransition.base}
                  className="h-full bg-dark-secondary"
                />
              </div>
              <div className="w-full font-mono text-mono-sm text-dark-on-surface-variant flex flex-col gap-0.5">
                {BOOT_LINES.slice(0, line + 1).map((text) => (
                  <span key={text} className="truncate">
                    <span className="text-dark-tertiary">ok</span> {text}
                  </span>
                ))}
              </div>
            </motion.div>
          )}
        </motion.div>
      )}
      </AnimatePresence>

      {/* Studio controls: fullscreen and exit */}
      <div className="absolute top-3 right-3 z-[60] flex items-center gap-1 px-1 py-1 rounded-full bg-dark-surface-container-high/90 clay-pill">
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          aria-label={isFullscreen ? 'Exit fullscreen (F11)' : 'Enter fullscreen (F11)'}
          title={isFullscreen ? 'Exit fullscreen (F11)' : 'Fullscreen (F11)'}
          className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface"
        >
          <span className="material-symbols-outlined text-[16px]">
            {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
          </span>
        </button>
        <button
          type="button"
          onClick={exit}
          aria-label="Close WryxStudio"
          title="Close WryxStudio"
          className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface"
        >
          <span className="material-symbols-outlined text-[16px]">close</span>
        </button>
      </div>
    </motion.div>
  );
}
