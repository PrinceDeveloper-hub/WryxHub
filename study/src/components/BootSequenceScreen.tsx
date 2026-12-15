import { useEffect, useRef, useState } from 'react';
import { ScreenId } from '../types';

interface BootSequenceScreenProps {
  destination?: ScreenId;
  onComplete: () => void;
}

const BOOT_MESSAGES = [
  { text: 'Preparing your learning environment...', tag: 'ENVIRONMENT', pct: '28%' },
  { text: 'Initializing AI Study Space...', tag: 'AI TUTOR', pct: '64%' },
  { text: 'Getting your workspace ready...', tag: 'ANALYTICS', pct: '92%' },
  { text: 'Welcome to Study Zone.', tag: 'READY', pct: '100%' },
];

const SUBSYSTEMS = [
  { label: 'AI Tutor Core', threshold: 0 },
  { label: 'Quiz Engine', threshold: 1 },
  { label: 'Analytics Graph', threshold: 2 },
  { label: 'Focus Timer', threshold: 3 },
];

const DESTINATION_LABELS: Partial<Record<ScreenId, string>> = {
  dashboard: 'Dashboard',
  tutor: 'AI Tutor',
  quiz: 'Quick Quiz',
  analytics: 'Analytics',
  leaderboard: 'Leaderboard',
  focus: 'Focus Session',
};

export function BootSequenceScreen({
  destination = 'dashboard',
  onComplete,
}: BootSequenceScreenProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [runKey, setRunKey] = useState(0);
  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const triggerComplete = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    completedRef.current = false;
    setStepIndex(0);
    const timers: ReturnType<typeof setTimeout>[] = [];

    BOOT_MESSAGES.forEach((_, idx) => {
      if (idx === 0) return;
      const t = setTimeout(() => {
        setStepIndex(idx);
      }, idx * 700);
      timers.push(t);
    });

    const autoOpenTimer = setTimeout(() => {
      triggerComplete();
    }, 2900);
    timers.push(autoOpenTimer);

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [runKey]);

  const current = BOOT_MESSAGES[stepIndex];
  const targetLabel = DESTINATION_LABELS[destination] ?? 'Dashboard';
  const isReady = stepIndex === BOOT_MESSAGES.length - 1;

  return (
    <div className="min-h-screen w-full grid grid-rows-[auto_1fr_auto] relative overflow-x-hidden font-v4-sans bg-light-background dark:bg-[#07090e] v4-workspace-bg text-light-on-background dark:text-[#f0f4fc] selection:bg-[#00f5d4] selection:text-black">
      {/* Ambient glow orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[15%] left-[18%] w-[420px] h-[420px] rounded-full bg-[radial-gradient(circle,rgba(157,78,221,0.18)_0%,transparent_70%)] blur-[80px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[12%] right-[20%] w-[480px] h-[480px] rounded-full bg-[radial-gradient(circle,rgba(0,245,212,0.12)_0%,transparent_70%)] blur-[90px]"
      />

      {/* Header bar */}
      <header className="min-h-[70px] px-4 md:px-8 py-4 flex flex-wrap gap-3 justify-between items-center border-b border-light-outline-variant dark:border-white/[0.08] bg-light-surface-container-lowest/85 dark:bg-[#0d121c]/60 backdrop-blur-md relative z-10">
        <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-[4px] border border-light-primary/30 dark:border-[#00f5d4]/30 bg-light-primary/10 dark:bg-[#00f5d4]/10 font-v4-mono text-[0.72rem] tracking-[0.12em] text-light-primary dark:text-[#00f5d4] uppercase">
          <span className="w-[7px] h-[7px] rounded-full bg-light-primary dark:bg-[#00f5d4] dark:shadow-[0_0_10px_#00f5d4]" />
          <span>WRYXHUB // STUDY ZONE BOOT</span>
        </div>
        <div className="font-v4-mono text-[0.7rem] tracking-[0.12em] text-light-on-surface-variant dark:text-[#7f8ea3] uppercase">
          HOST // OS_CORE: v4.9.1 :: SUB: ALPHA-ZONE
        </div>
      </header>

      {/* Center Main Terminal Area */}
      <main className="flex flex-col items-center justify-center relative z-10 max-w-[960px] mx-auto w-full px-4 md:px-8 py-8">
        <div className="w-full bg-light-surface-container-lowest dark:bg-gradient-to-br dark:from-[#0d121c]/95 dark:to-[#131b29]/95 border border-light-primary/30 dark:border-[#00f5d4]/35 rounded-[10px] backdrop-blur-xl p-6 sm:p-12 relative shadow-xl dark:shadow-[inset_0_0_20px_rgba(0,245,212,0.05),0_30px_80px_rgba(0,0,0,0.6)]">
          {/* Decorative corner brackets */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-px -left-px w-4 h-4 rounded-tl-[10px] border-t-2 border-l-2 border-light-primary dark:border-[#00f5d4]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-px -right-px w-4 h-4 rounded-br-[10px] border-b-2 border-r-2 border-light-primary dark:border-[#00f5d4]"
          />

          {/* Hero center */}
          <div className="flex flex-col items-center text-center mb-9">
            <div className="relative w-[110px] h-[110px] mb-7 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute -inset-3 border border-dashed border-light-primary/35 dark:border-[#00f5d4]/40 rounded-full"
              />
              <div className="w-[88px] h-[88px] rounded-[12px] bg-gradient-to-br from-[#9d4edd] via-[#3b82f6] to-[#00f5d4] flex items-center justify-center shadow-[0_10px_35px_rgba(0,245,212,0.3)] border border-white/20">
                <span
                  className="material-symbols-outlined text-[44px] text-black"
                  aria-hidden="true"
                >
                  neurology
                </span>
              </div>
            </div>

            <h1 className="text-[clamp(2rem,4.5vw,3.4rem)] font-bold leading-[1.06] tracking-[-0.035em] text-light-on-surface dark:text-[#f0f4fc] mb-3 uppercase">
              WryxHub Study Zone
            </h1>

            <p className="font-v4-mono text-base text-light-primary dark:text-[#00f5d4] tracking-[0.04em] min-h-7">
              {current.text}
            </p>
          </div>

          {/* Diagnostic Bar */}
          <div className="w-full mb-9">
            <div className="w-full h-2 bg-light-surface-container-high dark:bg-white/[0.06] border border-light-outline-variant dark:border-white/[0.08] rounded-full overflow-hidden mb-3">
              <div
                key={runKey}
                className="w-full h-full bg-gradient-to-r from-[#9d4edd] via-[#3b82f6] to-[#00f5d4] animate-boot-bar"
              />
            </div>
            <div className="flex justify-between font-v4-mono text-[0.72rem] tracking-[0.12em]">
              <span className="text-light-on-surface-variant dark:text-[#7f8ea3] uppercase">
                {isReady
                  ? `INITIALIZATION PROTOCOL // OPENING ${targetLabel.toUpperCase()}...`
                  : `INITIALIZATION PROTOCOL // ${current.tag}`}
              </span>
              <span className="text-light-on-surface dark:text-[#f0f4fc] font-bold tabular-nums">
                {current.pct}
              </span>
            </div>
          </div>

          {/* Diagnostics Module Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-9">
            {SUBSYSTEMS.map((subsystem) => {
              const ready = stepIndex >= subsystem.threshold;
              return (
                <div
                  key={subsystem.label}
                  className="bg-light-surface-container-low dark:bg-white/[0.02] border border-light-outline-variant dark:border-white/[0.08] px-3.5 py-3.5 rounded-[6px] flex items-center gap-2.5"
                >
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      ready
                        ? 'text-light-success dark:text-[#06d6a0]'
                        : 'text-light-on-surface-variant dark:text-[#7f8ea3]/50'
                    }`}
                    aria-hidden="true"
                  >
                    {ready ? 'check_circle' : 'pending'}
                  </span>
                  <span className="font-v4-mono text-[0.72rem] tracking-[0.06em] text-light-on-surface dark:text-[#f0f4fc] uppercase">
                    {subsystem.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Action Deck */}
          <div className="flex flex-col sm:flex-row justify-center items-center gap-4">
            <button
              type="button"
              onClick={() => setRunKey((k) => k + 1)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 font-v4-mono text-[0.78rem] font-bold tracking-[0.08em] uppercase px-7 py-3.5 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] text-light-on-surface dark:text-[#f0f4fc] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-[#7f8ea3]"
                aria-hidden="true"
              >
                replay
              </span>
              <span>Replay Sequence</span>
            </button>

            <button
              type="button"
              onClick={triggerComplete}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 font-v4-mono text-[0.78rem] font-bold tracking-[0.08em] uppercase px-7 py-3.5 rounded-[6px] bg-light-primary text-white dark:bg-[#00f5d4] dark:text-black border border-transparent dark:shadow-[0_0_20px_rgba(0,245,212,0.25)] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>{isReady ? `Opening ${targetLabel}...` : `Enter ${targetLabel}`}</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Footer coordinates */}
      <footer className="px-4 md:px-8 py-4 flex flex-wrap gap-3 justify-between items-center border-t border-light-outline-variant dark:border-white/[0.08] bg-light-surface-container-lowest/70 dark:bg-[#0d121c]/60 backdrop-blur-md font-v4-mono text-[0.68rem] text-light-on-surface-variant dark:text-[#7f8ea3] tracking-[0.1em] relative z-10 uppercase">
        <span>LATENCY // 14MS — MEM: SYNCED</span>
        <span className="text-light-success dark:text-[#06d6a0]">
          {isReady
            ? `SYSTEM OS READY — LAUNCHING ${targetLabel.toUpperCase()}`
            : 'INITIALIZING STUDY OS SUBSYSTEMS...'}
        </span>
        <span>ID // ST-90821-X</span>
      </footer>
    </div>
  );
}
