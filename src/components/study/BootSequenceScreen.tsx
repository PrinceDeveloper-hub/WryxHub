import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ScreenId } from './types';

interface BootSequenceScreenProps {
  destination?: ScreenId;
  onComplete: () => void;
}

// Mirrors the DevZone boot sequence (six lines, 320ms apart).
const BOOT_LINES = [
  'study bootloader 2.0',
  'loading learning modules...',
  'mounting /dev/study0',
  'starting focus timer',
  'starting study workspace',
  'workspace ready',
];

export function BootSequenceScreen({ onComplete }: BootSequenceScreenProps) {
  const [line, setLine] = useState(0);
  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    completedRef.current = false;
    setLine(0);
    const timers: ReturnType<typeof setTimeout>[] = [];

    BOOT_LINES.forEach((_, idx) => {
      if (idx === 0) return;
      timers.push(setTimeout(() => setLine(idx), idx * 320));
    });

    // Match DevZone timing: one extra 320ms tick after the last line, then 420ms.
    timers.push(
      setTimeout(() => {
        if (completedRef.current) return;
        completedRef.current = true;
        onCompleteRef.current();
      }, BOOT_LINES.length * 320 + 420)
    );

    return () => {
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <div className="min-h-full w-full relative flex items-center justify-center overflow-hidden font-v4-sans bg-light-background [.study-theme-dark_&]:bg-[#07090e] text-light-on-background [.study-theme-dark_&]:text-[#f0f4fc]">
      <div className="absolute inset-0 cyber-grid-bg opacity-40" aria-hidden="true" />

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="relative z-10 w-full max-w-sm flex flex-col items-center gap-gutter-md"
      >
        <motion.span
          animate={{ scale: [1, 1.06, 1], opacity: [0.85, 1, 0.85] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          className="w-16 h-16 rounded-2xl bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black flex items-center justify-center font-headline text-headline-lg"
        >
          W
        </motion.span>

        <span
          role="status"
          aria-live="polite"
          className="font-label text-label-md text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]"
        >
          Starting Study OS…
        </span>

        <div className="w-full h-1 rounded-full bg-light-surface-container-high [.study-theme-dark_&]:bg-white/[0.08] overflow-hidden">
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: `${((line + 1) / BOOT_LINES.length) * 100}%` }}
            transition={{ duration: 0.3 }}
            className="h-full bg-light-primary [.study-theme-dark_&]:bg-[#00f5d4]"
          />
        </div>

        <div className="w-full font-mono text-mono-sm text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] flex flex-col gap-0.5">
          {BOOT_LINES.slice(0, line + 1).map((text) => (
            <span key={text} className="truncate">
              <span className="text-light-primary [.study-theme-dark_&]:text-[#00f5d4]">ok</span>{' '}
              {text}
            </span>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
