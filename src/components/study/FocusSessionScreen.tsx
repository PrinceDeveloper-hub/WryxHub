import { DESIGN_IMAGES } from './studyData';
import { FocusSessionLog, FocusTimerState, MissionTask, ScreenId } from './types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface FocusSessionScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  todayFocusMinutes: number;
  focusLogs: FocusSessionLog[];
  timer: FocusTimerState;
  onToggleRun: () => void;
  onReset: () => void;
  onSelectPreset: (mins: number) => void;
  onChangeTask: (task: string) => void;
  onCompleteEarly: () => void;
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
  timer,
  onToggleRun,
  onReset,
  onSelectPreset,
  onChangeTask,
  onCompleteEarly,
}: FocusSessionScreenProps) {
  const { presetMins, remainingSecs, isRunning, currentTask, justCompleted } = timer;
  const isBreak = presetMins === 15;
  const totalSecs = presetMins * 60;

  const minsStr = Math.floor(remainingSecs / 60)
    .toString()
    .padStart(2, '0');
  const secsStr = (remainingSecs % 60).toString().padStart(2, '0');

  const circumference = 326.7;
  const strokeDashoffset = circumference * (1 - remainingSecs / Math.max(1, totalSecs));
  const ringTone = isBreak
    ? 'text-[#9d4edd] [.study-theme-dark_&]:text-[#a78bfa]'
    : 'text-light-primary [.study-theme-dark_&]:text-[#00f5d4]';

  const statusLabel = justCompleted
    ? isBreak
      ? 'Break complete — ready to focus'
      : 'Session logged! +50 XP'
    : isRunning
      ? isBreak
        ? 'Break running'
        : 'Focus mode active'
      : remainingSecs < totalSecs
        ? isBreak
          ? 'Break paused'
          : 'Session paused'
        : isBreak
          ? 'Ready for a break'
          : 'Ready to focus';

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] bg-light-surface-container-lowest/85 [.study-theme-dark_&]:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex flex-col min-w-0">
        <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
          {isBreak ? 'Short Break' : 'Deep Focus Session'}
        </span>
        <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] uppercase tracking-[0.08em] tabular-nums truncate">
          {isBreak ? 'Rest timer' : 'Distraction-free study timer'} • Today: {formatHm(todayFocusMinutes)}
        </span>
      </div>

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label="Toggle theme"
        className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary [.study-theme-dark_&]:focus-visible:outline-[#00f5d4]"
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
      <main className="flex-1 p-4 md:px-8 md:py-6 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Main Timer Stage (7 cols) */}
        <section className="lg:col-span-7 rounded-[10px] p-6 md:p-8 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-gradient-to-br [.study-theme-dark_&]:from-[#0d121c]/95 [.study-theme-dark_&]:to-[#131b29]/95 border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/35 [.study-theme-dark_&]:shadow-[inset_0_0_20px_rgba(0,245,212,0.05)] flex flex-col items-center text-center gap-6">
          <span
            className={`font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] px-3 py-1 rounded-[4px] border ${
              isBreak
                ? 'bg-[#9d4edd]/10 border-[#9d4edd]/30 text-[#9d4edd] [.study-theme-dark_&]:bg-[#a78bfa]/12 [.study-theme-dark_&]:border-[#a78bfa]/30 [.study-theme-dark_&]:text-[#a78bfa]'
                : 'bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/12 border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/30 text-light-primary [.study-theme-dark_&]:text-[#00f5d4]'
            }`}
          >
            {isBreak ? 'Short Break' : 'Deep Work Interval'}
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
                className="text-light-surface-container-high [.study-theme-dark_&]:text-white/[0.06]"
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
                className={`${ringTone} transition-all duration-300`}
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="font-v4-mono text-5xl font-bold tracking-[-0.04em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums">
                {minsStr}:{secsStr}
              </span>
              <span className="font-v4-mono text-[0.7rem] uppercase tracking-[0.06em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] mt-1">
                {statusLabel}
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
                  onClick={() => onSelectPreset(p.mins)}
                  aria-pressed={active}
                  className={
                    active
                      ? 'px-4 py-1.5 rounded-[4px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/10 text-light-primary [.study-theme-dark_&]:text-[#00f5d4] border border-light-primary [.study-theme-dark_&]:border-[#00f5d4] font-v4-mono text-xs tabular-nums cursor-pointer whitespace-nowrap'
                      : 'px-4 py-1.5 rounded-[4px] bg-transparent text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] hover:border-light-primary/50 [.study-theme-dark_&]:hover:border-white/25 font-v4-mono text-xs tabular-nums cursor-pointer whitespace-nowrap'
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
              onClick={onToggleRun}
              className={`inline-flex items-center gap-2 px-6 py-3 rounded-[6px] font-bold font-v4-mono text-xs uppercase tracking-[0.06em] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap ${
                isBreak
                  ? 'bg-[#9d4edd] text-white [.study-theme-dark_&]:bg-[#a78bfa] [.study-theme-dark_&]:text-black'
                  : 'bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isRunning ? 'pause' : 'play_arrow'}
              </span>
              <span>
                {isRunning ? 'Pause Session' : isBreak ? 'Start Break' : 'Start Focus Session'}
              </span>
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="Reset timer"
              className="inline-flex items-center justify-center w-10 h-10 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                replay
              </span>
            </button>

            {remainingSecs < totalSecs && !justCompleted ? (
              <button
                type="button"
                onClick={onCompleteEarly}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[6px] bg-[#0B825B]/10 [.study-theme-dark_&]:bg-[#06d6a0]/10 border border-[#0B825B]/30 [.study-theme-dark_&]:border-[#06d6a0]/30 text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0] font-v4-mono text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  check_circle
                </span>
                <span>{isBreak ? 'End Break' : 'Complete & Log'}</span>
              </button>
            ) : null}
          </div>
        </section>

        {/* Session Goal & Log (5 cols) */}
        <section className="lg:col-span-5 rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-4">
          <h1 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
            Session Goal
          </h1>

          <div className="overflow-hidden rounded-[8px] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]">
            <SmartImage
              src={DESIGN_IMAGES.focusAmbientDesk}
              alt="Calm futuristic study desk at night"
              className="w-full h-36 object-cover"
              fallbackIcon="self_improvement"
            />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
              Current Task
            </span>
            <input
              type="text"
              value={currentTask}
              onChange={(e) => onChangeTask(e.target.value)}
              placeholder={isBreak ? 'Optional — what are you taking a break from?' : 'What are you focusing on?'}
              className="w-full px-3 py-2.5 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#090c13] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-[0.84rem] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] placeholder:text-light-outline [.study-theme-dark_&]:placeholder:text-[#7f8ea3] focus:border-light-primary [.study-theme-dark_&]:focus:border-[#00f5d4] focus:ring-0 outline-none"
            />
          </label>

          <div className="flex flex-col gap-2">
            <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
              Today&apos;s Completed Sessions
            </span>
            <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
              {focusLogs.length === 0 ? (
                <span className="text-[0.76rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  No sessions logged yet. Sessions are kept for this visit only until the backend stores them.
                </span>
              ) : null}
              {focusLogs.map((log) => {
                const isBreakLog = log.kind === 'break';
                return (
                  <div
                    key={log.id}
                    className="px-3 py-2 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex items-center justify-between gap-2"
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="text-[0.78rem] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
                        {log.task}
                      </span>
                      <span className="font-v4-mono text-[0.62rem] uppercase tracking-[0.05em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] truncate">
                        {isBreakLog ? 'Break' : 'Focus'}
                        {log.completedAt ? ` • ${log.completedAt}` : ''}
                      </span>
                    </div>
                    <span
                      className={`font-v4-mono text-xs tabular-nums shrink-0 ${
                        isBreakLog
                          ? 'text-light-on-surface-variant [.study-theme-dark_&]:text-[#a78bfa]'
                          : 'text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0]'
                      }`}
                    >
                      {log.minutes} min
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex items-center justify-between">
            <span className="text-xs font-medium text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
              Today&apos;s Focused Time
            </span>
            <span className="font-v4-mono text-sm font-bold text-light-primary [.study-theme-dark_&]:text-[#00f5d4] tabular-nums">
              {formatHm(todayFocusMinutes)}
            </span>
          </div>
        </section>
      </main>
    </WorkspaceShell>
  );
}
