import { useEffect, useState } from 'react';
import { DESIGN_IMAGES } from '../data/studyData';
import { FocusSessionLog, MissionTask, ScreenId } from '../types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface FocusSessionScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  todayFocusMinutes: number;
  focusLogs: FocusSessionLog[];
  onCompleteFocusSession: (task: string, minutes: number) => void;
}

function formatHm(totalMins: number): string {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h ${m}m`;
}

export function FocusSessionScreen({
  isDark,
  onToggleTheme,
  onNavigate,
  missions,
  todayFocusMinutes,
  focusLogs,
  onCompleteFocusSession,
}: FocusSessionScreenProps) {
  const [presetMins, setPresetMins] = useState(25);
  const [remainingSecs, setRemainingSecs] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [currentTask, setCurrentTask] = useState('Finish Physics Problem Set 4');
  const [justCompleted, setJustCompleted] = useState(false);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => {
      setRemainingSecs((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          setJustCompleted(true);
          onCompleteFocusSession(
            currentTask.trim() || 'Focused Study Session',
            presetMins,
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [isRunning, currentTask, presetMins, onCompleteFocusSession]);

  const handleSelectPreset = (mins: number) => {
    setIsRunning(false);
    setJustCompleted(false);
    setPresetMins(mins);
    setRemainingSecs(mins * 60);
  };

  const handleReset = () => {
    setIsRunning(false);
    setJustCompleted(false);
    setRemainingSecs(presetMins * 60);
  };

  const handleLogEarly = () => {
    const elapsedMins = Math.max(
      1,
      Math.round((presetMins * 60 - remainingSecs) / 60) || presetMins,
    );
    setIsRunning(false);
    setJustCompleted(true);
    onCompleteFocusSession(
      currentTask.trim() || 'Focused Study Session',
      elapsedMins,
    );
    setRemainingSecs(presetMins * 60);
  };

  const minsStr = Math.floor(remainingSecs / 60)
    .toString()
    .padStart(2, '0');
  const secsStr = (remainingSecs % 60).toString().padStart(2, '0');

  const totalSecs = presetMins * 60;
  const circumference = 326.7;
  const strokeDashoffset =
    remainingSecs === totalSecs && !isRunning
      ? 81.6
      : circumference * (1 - remainingSecs / Math.max(1, totalSecs));

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant dark:border-white/[0.08] bg-light-surface-container-lowest/85 dark:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex flex-col min-w-0">
        <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc] truncate">
          Deep Focus Session
        </span>
        <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant dark:text-[#7f8ea3] uppercase tracking-[0.08em] tabular-nums truncate">
          Distraction-free study timer • Today: {formatHm(todayFocusMinutes)}
        </span>
      </div>

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label="Toggle theme"
        className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-white/25 transition-colors cursor-pointer shrink-0"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          {isDark ? 'light_mode' : 'dark_mode'}
        </span>
      </button>
    </header>
  );

  return (
    <WorkspaceShell
      activeScreen="focus"
      onNavigate={onNavigate}
      missions={missions}
      headerContent={headerContent}
    >
      <main className="flex-1 p-4 md:px-8 md:py-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Main Timer Stage (7 cols) */}
        <section className="lg:col-span-7 rounded-[10px] p-6 md:p-8 bg-light-surface-container-lowest dark:bg-gradient-to-br dark:from-[#0d121c]/95 dark:to-[#131b29]/95 border border-light-primary/30 dark:border-[#00f5d4]/35 dark:shadow-[inset_0_0_20px_rgba(0,245,212,0.05)] flex flex-col items-center text-center gap-6">
          <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] px-3 py-1 rounded-[4px] bg-light-primary/10 dark:bg-[#00f5d4]/12 border border-light-primary/30 dark:border-[#00f5d4]/30 text-light-primary dark:text-[#00f5d4]">
            {presetMins === 15 ? 'Short Break' : 'Deep Work Interval'}
          </span>

          {/* Large Circular Ring */}
          <div className="relative w-56 h-56 flex items-center justify-center">
            <svg className="w-56 h-56 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
              <circle
                cx="60"
                cy="60"
                r="52"
                stroke="currentColor"
                strokeWidth="8"
                fill="none"
                className="text-light-surface-container-high dark:text-white/[0.06]"
              />
              <circle
                cx="60"
                cy="60"
                r="52"
                stroke="currentColor"
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="text-light-primary dark:text-[#00f5d4] transition-all duration-300"
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="font-v4-mono text-5xl font-bold tracking-[-0.04em] text-light-on-surface dark:text-[#f0f4fc] tabular-nums">
                {minsStr}:{secsStr}
              </span>
              <span className="font-v4-mono text-[0.7rem] uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-[#7f8ea3] mt-1">
                {justCompleted
                  ? 'Session logged! +50 XP'
                  : isRunning
                    ? 'Focus mode active'
                    : remainingSecs < totalSecs
                      ? 'Session paused'
                      : 'Ready to focus'}
              </span>
            </div>
          </div>

          {/* Presets */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {[
              { mins: 25, label: '25 min' },
              { mins: 50, label: '50 min' },
              { mins: 15, label: '15 min Break' },
            ].map((p) => {
              const active = presetMins === p.mins;
              return (
                <button
                  key={p.mins}
                  type="button"
                  onClick={() => handleSelectPreset(p.mins)}
                  className={
                    active
                      ? 'px-4 py-1.5 rounded-[4px] bg-light-primary/10 dark:bg-[#00f5d4]/10 text-light-primary dark:text-[#00f5d4] border border-light-primary dark:border-[#00f5d4] font-v4-mono text-xs tabular-nums cursor-pointer whitespace-nowrap'
                      : 'px-4 py-1.5 rounded-[4px] bg-transparent text-light-on-surface-variant dark:text-[#7f8ea3] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary/50 dark:hover:border-white/25 font-v4-mono text-xs tabular-nums cursor-pointer whitespace-nowrap'
                  }
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Primary Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setJustCompleted(false);
                if (remainingSecs === 0) {
                  setRemainingSecs(presetMins * 60);
                }
                setIsRunning((r) => !r);
              }}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-[6px] bg-light-primary text-white dark:bg-[#00f5d4] dark:text-black font-bold font-v4-mono text-xs uppercase tracking-[0.06em] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isRunning ? 'pause' : 'play_arrow'}
              </span>
              <span>{isRunning ? 'Pause Session' : 'Start Focus Session'}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset timer"
              className="inline-flex items-center justify-center w-10 h-10 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-white/25 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                replay
              </span>
            </button>

            {remainingSecs < totalSecs && !justCompleted ? (
              <button
                type="button"
                onClick={handleLogEarly}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[6px] bg-light-success/10 dark:bg-[#06d6a0]/10 border border-light-success/30 dark:border-[#06d6a0]/30 text-light-success dark:text-[#06d6a0] font-v4-mono text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  check_circle
                </span>
                <span>Complete &amp; Log</span>
              </button>
            ) : null}
          </div>
        </section>

        {/* Session Goal & Log (5 cols) */}
        <section className="lg:col-span-5 rounded-[10px] p-5 bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] flex flex-col gap-4">
          <h1 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc]">
            Session Goal
          </h1>

          <div className="overflow-hidden rounded-[8px] border border-light-outline-variant dark:border-white/[0.08]">
            <SmartImage
              src={DESIGN_IMAGES.focusAmbientDesk}
              alt="Calm futuristic study desk at night"
              className="w-full h-36 object-cover"
              fallbackIcon="self_improvement"
            />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface-variant dark:text-[#7f8ea3]">
              Current Task
            </span>
            <input
              type="text"
              value={currentTask}
              onChange={(e) => setCurrentTask(e.target.value)}
              className="w-full px-3 py-2.5 rounded-[6px] bg-light-surface-container-low dark:bg-[#090c13] border border-light-outline-variant dark:border-white/[0.08] text-[0.84rem] text-light-on-surface dark:text-[#f0f4fc] focus:border-light-primary dark:focus:border-[#00f5d4] focus:ring-0 outline-none"
            />
          </label>

          <div className="flex flex-col gap-2">
            <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface-variant dark:text-[#7f8ea3]">
              Today&apos;s Completed Sessions
            </span>
            <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
              {focusLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-3 py-2 rounded-[6px] bg-light-surface-container-low dark:bg-white/[0.02] border border-light-outline-variant dark:border-white/[0.08] flex items-center justify-between gap-2"
                >
                  <span className="text-[0.78rem] text-light-on-surface dark:text-[#f0f4fc] truncate">
                    {log.task}
                  </span>
                  <span className="font-v4-mono text-xs text-light-success dark:text-[#06d6a0] tabular-nums shrink-0">
                    {log.minutes} min
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-light-outline-variant dark:border-white/[0.08] flex items-center justify-between">
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-[#7f8ea3]">
              Today&apos;s Focused Time
            </span>
            <span className="font-v4-mono text-sm font-bold text-light-primary dark:text-[#00f5d4] tabular-nums">
              {formatHm(todayFocusMinutes)}
            </span>
          </div>
        </section>
      </main>
    </WorkspaceShell>
  );
}
