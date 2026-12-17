import { useEffect, useState } from 'react';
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
  onSelectPreset: (totalSecs: number, mode: 'focus' | 'break') => void;
  onApplyDurations: (focusSecs: number, breakSecs: number) => void;
  onChangeTask: (task: string) => void;
  onCompleteEarly: () => void;
}

const FOCUS_MIN_SECS = 1;
const FOCUS_MAX_SECS = 3 * 60 * 60;
const BREAK_MIN_SECS = 1;
const BREAK_MAX_SECS = 60 * 60;
const QUICK_PRESETS: Array<{ secs: number; label: string; mode: 'focus' | 'break' }> = [
  { secs: 25 * 60, label: '25 min', mode: 'focus' },
  { secs: 50 * 60, label: '50 min', mode: 'focus' },
  { secs: 15 * 60, label: '15 min Break', mode: 'break' },
];

interface ClockDraft {
  hours: string;
  minutes: string;
  seconds: string;
}

function pad2(value: number): string {
  return Math.max(0, Math.floor(value)).toString().padStart(2, '0');
}

function splitClock(totalSecs: number) {
  const safeSecs = Math.max(0, Math.round(totalSecs));
  const hours = Math.floor(safeSecs / 3600);
  const minutes = Math.floor((safeSecs % 3600) / 60);
  const seconds = safeSecs % 60;
  return { hours, minutes, seconds };
}

function formatClock(totalSecs: number): string {
  const { hours, minutes, seconds } = splitClock(totalSecs);
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

function clockDraftFromSecs(totalSecs: number): ClockDraft {
  const { hours, minutes, seconds } = splitClock(totalSecs);
  return { hours: pad2(hours), minutes: pad2(minutes), seconds: pad2(seconds) };
}

function normalizeClockSegment(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 2);
  return digits ? pad2(Number(digits)) : '00';
}

function parseClockDraft(draft: ClockDraft): { totalSecs: number; error: string | null } {
  const hours = Number(draft.hours || '0');
  const minutes = Number(draft.minutes || '0');
  const seconds = Number(draft.seconds || '0');
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds) ||
    hours < 0 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return {
      totalSecs: 0,
      error: 'Use HH:MM:SS with minutes and seconds from 00 to 59.',
    };
  }
  return {
    totalSecs: Math.round(hours) * 3600 + Math.round(minutes) * 60 + Math.round(seconds),
    error: null,
  };
}

function formatDurationLabel(totalSecs: number): string {
  const { hours, minutes, seconds } = splitClock(totalSecs);
  if (hours > 0) {
    if (seconds > 0) return `${hours}h ${minutes}m ${seconds}s`;
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (seconds > 0) return `${minutes}m ${seconds}s`;
  return `${minutes} min`;
}

function formatHm(totalMins: number): string {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h ${m}m`;
}

function ClockFields({
  value,
  onChange,
  ariaPrefix,
  size = 'sm',
}: {
  value: ClockDraft;
  onChange: (next: ClockDraft) => void;
  ariaPrefix: string;
  size?: 'sm' | 'lg';
}) {
  const inputClass =
    size === 'lg'
      ? 'w-9 sm:w-10 bg-transparent border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.18] text-center font-v4-mono text-[1.45rem] sm:text-[1.7rem] font-bold tracking-[-0.04em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums focus:border-light-primary [.study-theme-dark_&]:focus:border-[#00f5d4] outline-none'
      : 'w-9 px-1 py-1.5 rounded-[5px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#090c13] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-center font-v4-mono text-[0.82rem] font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums focus:border-light-primary [.study-theme-dark_&]:focus:border-[#00f5d4] outline-none';
  const colonClass =
    size === 'lg'
      ? 'font-v4-mono text-[1.3rem] font-bold text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]'
      : 'font-v4-mono text-[0.85rem] font-bold text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]';

  const updatePart = (key: keyof ClockDraft, raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    onChange({ ...value, [key]: digits });
  };

  const normalizePart = (key: keyof ClockDraft) => {
    onChange({ ...value, [key]: normalizeClockSegment(value[key]) });
  };

  return (
    <div className="inline-flex items-center justify-center gap-1">
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        autoComplete="off"
        value={value.hours}
        onChange={(event) => updatePart('hours', event.target.value)}
        onBlur={() => normalizePart('hours')}
        aria-label={`${ariaPrefix} hours`}
        placeholder="00"
        className={inputClass}
      />
      <span className={colonClass} aria-hidden="true">
        :
      </span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        autoComplete="off"
        value={value.minutes}
        onChange={(event) => updatePart('minutes', event.target.value)}
        onBlur={() => normalizePart('minutes')}
        aria-label={`${ariaPrefix} minutes`}
        placeholder="00"
        className={inputClass}
      />
      <span className={colonClass} aria-hidden="true">
        :
      </span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        autoComplete="off"
        value={value.seconds}
        onChange={(event) => updatePart('seconds', event.target.value)}
        onBlur={() => normalizePart('seconds')}
        aria-label={`${ariaPrefix} seconds`}
        placeholder="00"
        className={inputClass}
      />
    </div>
  );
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
  onApplyDurations,
  onChangeTask,
  onCompleteEarly,
}: FocusSessionScreenProps) {
  const { presetSecs, remainingSecs, isRunning, currentTask, justCompleted } = timer;
  const [draftFocus, setDraftFocus] = useState<ClockDraft>(() =>
    clockDraftFromSecs(timer.focusSecs)
  );
  const [draftBreak, setDraftBreak] = useState<ClockDraft>(() =>
    clockDraftFromSecs(timer.breakSecs)
  );
  const [customError, setCustomError] = useState<string | null>(null);
  const [isEditingClock, setIsEditingClock] = useState(false);
  const [clockDraft, setClockDraft] = useState<ClockDraft>(() =>
    clockDraftFromSecs(timer.presetSecs)
  );
  const [clockError, setClockError] = useState<string | null>(null);

  const isBreak = timer.mode === 'break';
  const totalSecs = presetSecs;
  const presetOptions = [
    QUICK_PRESETS[0],
    QUICK_PRESETS[1],
    ...(timer.focusSecs !== QUICK_PRESETS[0].secs && timer.focusSecs !== QUICK_PRESETS[1].secs
      ? [
          {
            secs: timer.focusSecs,
            label: `${formatDurationLabel(timer.focusSecs)} Focus`,
            mode: 'focus' as const,
          },
        ]
      : []),
    QUICK_PRESETS[2],
    ...(timer.breakSecs !== QUICK_PRESETS[2].secs
      ? [
          {
            secs: timer.breakSecs,
            label: `${formatDurationLabel(timer.breakSecs)} Break`,
            mode: 'break' as const,
          },
        ]
      : []),
  ];

  useEffect(() => {
    setDraftFocus(clockDraftFromSecs(timer.focusSecs));
    setDraftBreak(clockDraftFromSecs(timer.breakSecs));
    setCustomError(null);
  }, [timer.focusSecs, timer.breakSecs]);

  const openClockEditor = () => {
    setClockDraft(clockDraftFromSecs(timer.presetSecs));
    setClockError(null);
    setIsEditingClock(true);
  };

  const closeClockEditor = () => {
    setClockError(null);
    setIsEditingClock(false);
  };

  const handleSaveClockTimer = () => {
    const parsed = parseClockDraft(clockDraft);
    if (parsed.error) {
      setClockError(parsed.error);
      return;
    }
    const minSecs = isBreak ? BREAK_MIN_SECS : FOCUS_MIN_SECS;
    const maxSecs = isBreak ? BREAK_MAX_SECS : FOCUS_MAX_SECS;
    if (parsed.totalSecs < minSecs || parsed.totalSecs > maxSecs) {
      setClockError(
        `${isBreak ? 'Break' : 'Focus'} time must be between ${formatClock(minSecs)} and ${formatClock(maxSecs)}.`
      );
      return;
    }
    setClockError(null);
    setIsEditingClock(false);
    onSelectPreset(parsed.totalSecs, timer.mode);
  };

  const handleApplyCustomClocks = () => {
    const parsedFocus = parseClockDraft(draftFocus);
    if (parsedFocus.error) {
      setCustomError(`Focus: ${parsedFocus.error}`);
      return;
    }
    if (parsedFocus.totalSecs < FOCUS_MIN_SECS || parsedFocus.totalSecs > FOCUS_MAX_SECS) {
      setCustomError(
        `Focus time must be between ${formatClock(FOCUS_MIN_SECS)} and ${formatClock(FOCUS_MAX_SECS)}.`
      );
      return;
    }
    const parsedBreak = parseClockDraft(draftBreak);
    if (parsedBreak.error) {
      setCustomError(`Break: ${parsedBreak.error}`);
      return;
    }
    if (parsedBreak.totalSecs < BREAK_MIN_SECS || parsedBreak.totalSecs > BREAK_MAX_SECS) {
      setCustomError(
        `Break time must be between ${formatClock(BREAK_MIN_SECS)} and ${formatClock(BREAK_MAX_SECS)}.`
      );
      return;
    }
    setCustomError(null);
    setDraftFocus(clockDraftFromSecs(parsedFocus.totalSecs));
    setDraftBreak(clockDraftFromSecs(parsedBreak.totalSecs));
    onApplyDurations(parsedFocus.totalSecs, parsedBreak.totalSecs);
  };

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
          {isBreak ? 'Break Session' : 'Deep Focus Session'}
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
            {isBreak ? 'Break Clock' : 'Focus Clock'}
          </span>

          {/* Clock Section (HH:MM:SS) */}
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

            {isEditingClock ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSaveClockTimer();
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    closeClockEditor();
                  }
                }}
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-2"
              >
                <span className="font-v4-mono text-[0.58rem] uppercase tracking-[0.08em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Set {isBreak ? 'break' : 'focus'} time
                </span>
                <ClockFields
                  value={clockDraft}
                  onChange={setClockDraft}
                  ariaPrefix="Timer"
                  size="lg"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-[4px] bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black font-v4-mono text-[0.62rem] font-bold uppercase tracking-[0.04em] cursor-pointer hover:opacity-95 transition-opacity"
                  >
                    Set
                  </button>
                  <button
                    type="button"
                    onClick={closeClockEditor}
                    className="px-3 py-1 rounded-[4px] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.12] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] font-v4-mono text-[0.62rem] font-bold uppercase tracking-[0.04em] cursor-pointer hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={openClockEditor}
                aria-label={`Current timer ${formatClock(remainingSecs)}. Click to set a new HH:MM:SS timer time.`}
                title="Click to set timer (HH:MM:SS)"
                className="absolute inset-0 rounded-full flex flex-col items-center justify-center cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-light-primary [.study-theme-dark_&]:focus-visible:outline-[#00f5d4]"
              >
                <span className="font-v4-mono text-[2.2rem] sm:text-[2.5rem] font-bold tracking-[-0.04em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums whitespace-nowrap group-hover:text-light-primary [.study-theme-dark_&]:group-hover:text-[#00f5d4] transition-colors">
                  {formatClock(remainingSecs)}
                </span>
                <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.05em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] mt-1 inline-flex items-center gap-1 max-w-[11.5rem]">
                  <span className="truncate">{statusLabel}</span>
                  <span className="material-symbols-outlined text-[12px] shrink-0" aria-hidden="true">
                    edit
                  </span>
                </span>
              </button>
            )}
          </div>

          {isEditingClock && clockError ? (
            <span
              role="alert"
              className="-mt-3 max-w-sm text-[0.72rem] text-light-error [.study-theme-dark_&]:text-[#ff8fa3]"
            >
              {clockError}
            </span>
          ) : null}

          {/* Presets */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {presetOptions.map((p) => {
              const active = timer.mode === p.mode && presetSecs === p.secs;
              return (
                <button
                  key={`${p.mode}-${p.secs}`}
                  type="button"
                  onClick={() => onSelectPreset(p.secs, p.mode)}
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

          {/* Custom clocks */}
          <form
            noValidate
            className="w-full max-w-md rounded-[8px] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] bg-light-surface-container-low/60 [.study-theme-dark_&]:bg-white/[0.02] p-3.5 flex flex-col gap-2.5 text-left"
            onSubmit={(event) => {
              event.preventDefault();
              handleApplyCustomClocks();
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                Custom clocks
              </span>
              <span className="font-v4-mono text-[0.62rem] uppercase tracking-[0.05em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                HH:MM:SS
              </span>
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-v4-mono text-[0.64rem] uppercase tracking-[0.06em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Focus
                </span>
                <ClockFields
                  value={draftFocus}
                  onChange={setDraftFocus}
                  ariaPrefix="Custom focus time"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-v4-mono text-[0.64rem] uppercase tracking-[0.06em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Break
                </span>
                <ClockFields
                  value={draftBreak}
                  onChange={setDraftBreak}
                  ariaPrefix="Custom break time"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="text-[0.66rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Focus max {formatClock(FOCUS_MAX_SECS)} • Break max {formatClock(BREAK_MAX_SECS)}
              </span>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#131b29] border border-light-primary/40 [.study-theme-dark_&]:border-[#00f5d4]/40 text-light-primary [.study-theme-dark_&]:text-[#00f5d4] font-v4-mono text-[0.72rem] font-bold whitespace-nowrap cursor-pointer hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4] transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  save
                </span>
                <span>Apply &amp; Reset</span>
              </button>
            </div>
            {customError ? (
              <span role="alert" className="text-[0.7rem] text-light-error [.study-theme-dark_&]:text-[#ff8fa3]">
                {customError}
              </span>
            ) : (
              <span className="text-[0.66rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Click the clock to set any HH:MM:SS duration directly, or save both focus and
                break clocks here. Applying resets the active timer.
              </span>
            )}
          </form>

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
