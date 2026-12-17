import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BOOT_MODES,
  BOOT_MODE_INFO,
  MAX_BOOT_TIMEOUT_SECONDS,
  clearBootLog,
  getBootLog,
  loadBootPreferences,
  resetBootPreferences,
  resolveStartupMode,
  saveBootPreferences,
  type BootLogEntry,
  type BootMode,
  type BootPreferences,
} from '../system/bootPreferences';
import {
  BOOT_MANAGER_VERSION,
  BOOT_STAGE_LABELS,
  BOOT_STAGE_SEQUENCE,
  bootManager,
  bootStageProgress,
  detectBootEnvironment,
  exportBootDiagnostics,
  type BootEnvironmentReport,
  type BootEvent,
  type BootStage,
} from '../system/boot';
import './boot.css';

type Phase = 'menu' | 'booting' | 'failed';

type MenuEntry =
  | {
      kind: 'mode';
      mode: BootMode;
      label: string;
      description: string;
      icon: string;
      badge: string;
    }
  | {
      kind: 'advanced';
      label: string;
      description: string;
      icon: string;
      badge: string;
    };

const MENU_ENTRIES: MenuEntry[] = [
  ...BOOT_MODES.map((mode) => ({
    kind: 'mode' as const,
    mode: mode.id,
    label: mode.label,
    description: mode.description,
    icon: mode.icon,
    badge: mode.essentialOnly
      ? 'Essential services'
      : mode.needsLinux
        ? 'Needs WryxBridge'
        : 'All services',
  })),
  {
    kind: 'advanced',
    label: 'Advanced Options',
    description:
      'Startup services, boot configuration, boot logs, environment diagnostics and recovery settings.',
    icon: 'tune',
    badge: 'Configuration',
  },
];

const LEVEL_COLOR: Record<BootLogEntry['level'], string> = {
  info: 'text-dark-on-surface-variant',
  ok: 'text-success',
  warn: 'text-warning',
  error: 'text-danger',
};

const LEVEL_ICON: Record<BootLogEntry['level'], string> = {
  info: 'info',
  ok: 'check_circle',
  warn: 'warning',
  error: 'error',
};

function formatClock(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour12: false });
}

export interface BootScreenProps {
  /** Called once the boot manager reaches `ready`. */
  onReady: (mode: BootMode) => void;
  /** Called when the user leaves the boot menu. */
  onCancel: () => void;
}

/**
 * WryxOS boot manager screen.
 *
 * The menu is a real bootloader front-end: it persists the selected mode, runs
 * the boot manager's stage machine and renders only the work that actually
 * happened. Keyboard, mouse and an optional timeout all select the same entries.
 */
export function BootScreen({ onReady, onCancel }: BootScreenProps) {
  const [prefs, setPrefs] = useState<BootPreferences>(() => loadBootPreferences());
  const [selected, setSelected] = useState(0);
  const [phase, setPhase] = useState<Phase>('menu');
  const [events, setEvents] = useState<BootEvent[]>([]);
  const [activeStage, setActiveStage] = useState<BootStage>('power_on');
  const [failure, setFailure] = useState<string | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [holdTimer, setHoldTimer] = useState(false);
  const [countdown, setCountdown] = useState(prefs.timeoutSeconds);
  const [env, setEnv] = useState<BootEnvironmentReport | null>(null);
  const [diagnosticsBusy, setDiagnosticsBusy] = useState(false);
  const [log, setLog] = useState<BootLogEntry[]>(() => getBootLog());
  const [notice, setNotice] = useState<string | null>(null);
  const [clock, setClock] = useState(() => new Date());
  const [draft, setDraft] = useState<BootPreferences>(prefs);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const startBoot = useCallback(
    async (mode: BootMode) => {
      setPhase('booting');
      setFailure(null);
      setEvents([]);
      setActiveStage('power_on');
      const result = await bootManager.boot(mode);
      setEnv(result.environment);
      setLog(getBootLog());
      if (result.ok) {
        onReady(mode);
        return;
      }
      setFailure(result.error ?? 'The boot sequence did not complete');
      setPhase('failed');
    },
    [onReady],
  );

  // Stream real boot events into the screen.
  useEffect(() => {
    return bootManager.subscribe((event) => {
      setEvents((previous) => [...previous.slice(-15), event]);
      setActiveStage(event.stage);
    });
  }, []);

  // Focus the boot surface so arrow keys work without a click.
  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Optional auto-boot timer. Any navigation input holds it.
  useEffect(() => {
    if (phase !== 'menu' || advanced || holdTimer) return;
    const total = prefs.timeoutSeconds;
    if (total <= 0) {
      setCountdown(0);
      return;
    }

    setCountdown(total);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const remaining = total - Math.floor((Date.now() - startedAt) / 1000);
      if (remaining <= 0) {
        window.clearInterval(timer);
        setCountdown(0);
        void startBoot(resolveStartupMode(prefs));
      } else {
        setCountdown(remaining);
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [phase, advanced, holdTimer, prefs, startBoot]);

  const moveSelection = useCallback(
    (delta: number) => {
      setHoldTimer(true);
      setSelected((index) => {
        const next = index + delta;
        if (next < 0) return MENU_ENTRIES.length - 1;
        if (next >= MENU_ENTRIES.length) return 0;
        return next;
      });
    },
    [],
  );

  const activateEntry = useCallback(
    (entry: MenuEntry | undefined) => {
      if (!entry) return;
      if (entry.kind === 'advanced') {
        setAdvanced(true);
        setDraft(prefs);
        return;
      }
      void startBoot(entry.mode);
    },
    [prefs, startBoot],
  );

  // Keyboard navigation: arrows, Enter, Escape.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (phase === 'booting') {
        if (event.key === 'Escape') {
          event.preventDefault();
          bootManager.abort();
        }
        return;
      }

      if (phase === 'failed') {
        if (event.key === 'Escape') {
          event.preventDefault();
          setPhase('menu');
          setFailure(null);
          bootManager.reset();
        }
        if (event.key === 'Enter') {
          event.preventDefault();
          void startBoot('safe');
        }
        return;
      }

      if (advanced) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setAdvanced(false);
        }
        return;
      }

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        moveSelection(event.key === 'ArrowDown' ? 1 : -1);
        return;
      }
      if (event.key === 'Home') {
        event.preventDefault();
        setHoldTimer(true);
        setSelected(0);
        return;
      }
      if (event.key === 'End') {
        event.preventDefault();
        setHoldTimer(true);
        setSelected(MENU_ENTRIES.length - 1);
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        activateEntry(MENU_ENTRIES[selected]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, advanced, selected, moveSelection, activateEntry, onCancel, startBoot]);

  const currentStage = useMemo<BootStage>(() => {
    if (activeStage !== 'boot_failed' && activeStage !== 'recovery') return activeStage;
    const last = [...events]
      .reverse()
      .find((event) => BOOT_STAGE_SEQUENCE.includes(event.stage));
    return last?.stage ?? 'power_on';
  }, [activeStage, events]);

  const currentIndex = BOOT_STAGE_SEQUENCE.indexOf(currentStage);
  const progress = Math.round(bootStageProgress(currentStage) * 100);
  const selectedEntry = MENU_ENTRIES[selected] ?? MENU_ENTRIES[0];

  const handleSavePreferences = () => {
    const next = saveBootPreferences(draft);
    setPrefs(next);
    setDraft(next);
    setHoldTimer(true);
    setNotice('Boot configuration saved');
  };

  const handleResetPreferences = () => {
    const next = resetBootPreferences();
    setPrefs(next);
    setDraft(next);
    setHoldTimer(true);
    setNotice('Boot configuration reset to defaults');
  };

  const handleRunDiagnostics = async () => {
    setDiagnosticsBusy(true);
    try {
      const report = await detectBootEnvironment(draft.defaultMode);
      setEnv(report);
      setNotice(
        report.warnings.length === 0
          ? 'Diagnostics complete · no warnings'
          : `Diagnostics complete · ${report.warnings.length} warning(s)`,
      );
    } finally {
      setDiagnosticsBusy(false);
    }
  };

  const handleExportDiagnostics = () => {
    const blob = new Blob([exportBootDiagnostics(env)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `wryxos-boot-diagnostics-${Date.now()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice('Diagnostics exported');
  };

  const handleClearLog = () => {
    clearBootLog();
    setLog([]);
    setNotice('Boot log cleared');
  };

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="application"
      aria-label="WryxOS Boot Manager"
      className="wryx-boot relative flex-1 min-h-0 w-full overflow-hidden bg-dark-surface-container-lowest text-dark-on-surface flex flex-col outline-none"
    >
      <div className="absolute inset-0 wryx-boot-grid" aria-hidden="true" />
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.25, 0.45, 0.25], scale: [1, 1.05, 1] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-48 -left-40 w-[36rem] h-[36rem] rounded-full bg-dark-primary-container/30 blur-3xl pointer-events-none"
      />
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.2, 0.4, 0.2], scale: [1, 1.08, 1] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -bottom-56 -right-40 w-[40rem] h-[40rem] rounded-full bg-dark-secondary/20 blur-3xl pointer-events-none"
      />

      <div className="relative z-10 flex-1 min-h-0 flex flex-col px-gutter-xl py-gutter-lg gap-gutter-lg overflow-auto">
        <header className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <motion.div
              animate={{ boxShadow: ['0 0 0 0 rgba(124,58,237,0.35)', '0 0 0 12px rgba(124,58,237,0)'] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut' }}
              className="w-12 h-12 rounded-2xl bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center font-headline text-headline-md"
            >
              W
            </motion.div>
            <div>
              <h1 className="font-headline text-headline-md tracking-[0.22em] text-dark-on-surface">
                WRYXOS
              </h1>
              <p className="font-mono text-mono-xs text-dark-on-surface-variant">
                Boot Manager {BOOT_MANAGER_VERSION} · WryxOS Core · WebAssembly
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-mono text-mono-xs text-dark-on-surface-variant">{formatClock(clock)}</p>
            <p className="font-mono text-mono-xs text-dark-secondary">
              {phase === 'booting'
                ? BOOT_STAGE_LABELS[activeStage]
                : phase === 'failed'
                  ? 'Boot failed'
                  : 'Awaiting selection'}
            </p>
          </div>
        </header>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_23rem] gap-gutter-lg">
          <section className="flex flex-col gap-gutter-sm min-h-0" aria-label="Boot entries">
            <AnimatePresence mode="wait">
              {advanced ? (
                <motion.div
                  key="advanced"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="flex flex-col gap-gutter-md min-h-0"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <h2 className="font-title text-title-sm text-dark-on-surface">
                      Advanced Options
                    </h2>
                    <button
                      type="button"
                      onClick={() => setAdvanced(false)}
                      className="px-2.5 py-1 rounded-full bg-dark-surface-container text-dark-on-surface-variant clay-pill font-label text-label-sm hover:text-dark-on-surface transition-colors"
                    >
                      Back to boot menu
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                    <div className="p-gutter-sm rounded-lg bg-dark-surface-container/85 border border-dark-outline-variant/50 flex flex-col gap-gutter-xs">
                      <span className="font-title text-title-sm text-dark-on-surface">
                        Boot configuration
                      </span>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-dark-on-surface-variant">
                          Default startup mode
                        </span>
                        <select
                          value={draft.defaultMode}
                          onChange={(event) =>
                            setDraft((previous) => ({
                              ...previous,
                              defaultMode: event.target.value as BootMode,
                            }))
                          }
                          className="px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none"
                        >
                          {BOOT_MODES.map((mode) => (
                            <option key={mode.id} value={mode.id}>
                              {mode.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-dark-on-surface-variant">
                          Menu timeout (0 disables auto-boot)
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={MAX_BOOT_TIMEOUT_SECONDS}
                          value={draft.timeoutSeconds}
                          onChange={(event) =>
                            setDraft((previous) => ({
                              ...previous,
                              timeoutSeconds: Number(event.target.value),
                            }))
                          }
                          className="px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none"
                        />
                      </label>

                      <label className="flex items-center gap-2 font-body text-body-sm text-dark-on-surface-variant">
                        <input
                          type="checkbox"
                          checked={draft.rememberLastMode}
                          onChange={(event) =>
                            setDraft((previous) => ({
                              ...previous,
                              rememberLastMode: event.target.checked,
                            }))
                          }
                          className="accent-dark-primary-container"
                        />
                        Remember the previous startup mode
                      </label>

                      <label className="flex items-center gap-2 font-body text-body-sm text-dark-on-surface-variant">
                        <input
                          type="checkbox"
                          checked={draft.verbose}
                          onChange={(event) =>
                            setDraft((previous) => ({
                              ...previous,
                              verbose: event.target.checked,
                            }))
                          }
                          className="accent-dark-primary-container"
                        />
                        Keep verbose boot diagnostics
                      </label>

                      <div className="flex flex-wrap gap-gutter-xs pt-1">
                        <button
                          type="button"
                          onClick={handleSavePreferences}
                          className="px-3 py-1 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm"
                        >
                          Save configuration
                        </button>
                        <button
                          type="button"
                          onClick={handleResetPreferences}
                          className="px-3 py-1 rounded-full bg-dark-surface-container-high text-dark-on-surface-variant clay-pill font-label text-label-sm"
                        >
                          Reset defaults
                        </button>
                      </div>
                      <p className="font-mono text-mono-xs text-dark-on-surface-variant">
                        Auto-boot target: {BOOT_MODE_INFO[resolveStartupMode(prefs)].label}
                      </p>
                    </div>

                    <div className="p-gutter-sm rounded-lg bg-dark-surface-container/85 border border-dark-outline-variant/50 flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-title text-title-sm text-dark-on-surface">
                          Environment diagnostics
                        </span>
                        <button
                          type="button"
                          onClick={handleRunDiagnostics}
                          disabled={diagnosticsBusy}
                          className="px-2.5 py-1 rounded-full bg-dark-surface-container-high text-dark-on-surface-variant clay-pill font-label text-label-sm disabled:opacity-50"
                        >
                          {diagnosticsBusy ? 'Probing…' : 'Run probe'}
                        </button>
                      </div>

                      {env ? (
                        <dl className="grid grid-cols-2 gap-x-gutter-sm gap-y-1 font-mono text-mono-xs">
                          <DiagnosticRow label="WebAssembly" ok={env.wasm} />
                          <DiagnosticRow label="OPFS" ok={env.opfs} />
                          <DiagnosticRow label="File System Access" ok={env.fileSystemAccess} />
                          <DiagnosticRow label="IndexedDB" ok={env.indexedDb} />
                          <DiagnosticRow label="Secure context" ok={env.secureContext} />
                          <DiagnosticRow label="SharedArrayBuffer" ok={env.sharedArrayBuffer} />
                          <div className="col-span-2 text-dark-on-surface-variant">
                            Companion:{' '}
                            <span className="text-dark-on-surface">{env.companion}</span>
                            {env.fsApiVersion !== null && (
                              <>
                                {' · FS API v'}
                                {env.fsApiVersion}
                              </>
                            )}
                          </div>
                          {env.warnings.map((warning) => (
                            <p key={warning} className="col-span-2 text-warning">
                              {warning}
                            </p>
                          ))}
                        </dl>
                      ) : (
                        <p className="font-body text-body-sm text-dark-on-surface-variant">
                          No probe has run yet. Diagnostics read real browser capabilities — nothing is
                          simulated.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="p-gutter-sm rounded-lg bg-dark-surface-container/85 border border-dark-outline-variant/50 flex flex-col gap-gutter-xs min-h-0">
                    <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                      <span className="font-title text-title-sm text-dark-on-surface">Boot log</span>
                      <div className="flex flex-wrap gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() => setLog(getBootLog())}
                          className="px-2.5 py-1 rounded-full bg-dark-surface-container-high text-dark-on-surface-variant clay-pill font-label text-label-sm"
                        >
                          Refresh
                        </button>
                        <button
                          type="button"
                          onClick={handleClearLog}
                          className="px-2.5 py-1 rounded-full bg-dark-surface-container-high text-dark-on-surface-variant clay-pill font-label text-label-sm"
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          onClick={handleExportDiagnostics}
                          className="px-2.5 py-1 rounded-full bg-dark-secondary-container text-dark-on-secondary-container clay-pill font-label text-label-sm"
                        >
                          Export diagnostics
                        </button>
                      </div>
                    </div>
                    <ul className="max-h-56 overflow-auto flex flex-col gap-0.5 font-mono text-mono-xs">
                      {log.length === 0 ? (
                        <li className="text-dark-on-surface-variant">
                          No boot entries recorded yet.
                        </li>
                      ) : (
                        log
                          .slice(-40)
                          .reverse()
                          .map((entry, index) => (
                            <li
                              key={`${entry.timestamp}-${index}`}
                              className="flex gap-2 items-start"
                            >
                              <span className="text-dark-outline shrink-0">
                                {formatClock(new Date(entry.timestamp))}
                              </span>
                              <span className={`shrink-0 ${LEVEL_COLOR[entry.level]}`}>
                                {entry.level.toUpperCase()}
                              </span>
                              <span className="text-dark-on-surface-variant break-words">
                                {entry.message}
                              </span>
                            </li>
                          ))
                      )}
                    </ul>
                  </div>
                </motion.div>
              ) : phase === 'failed' ? (
                <motion.div
                  key="failed"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="flex flex-col gap-gutter-md p-gutter-lg rounded-2xl bg-dark-surface-container/90 border border-dark-error/50"
                >
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-10 h-10 rounded-full bg-dark-error/20 text-dark-error flex items-center justify-center">
                      <span className="material-symbols-outlined" aria-hidden="true">
                        report
                      </span>
                    </span>
                    <div>
                      <h2 className="font-headline text-title-sm text-dark-on-surface">
                        WryxOS could not finish booting
                      </h2>
                      <p className="font-mono text-mono-xs text-dark-error break-words">
                        {failure}
                      </p>
                    </div>
                  </div>

                  <p className="font-body text-body-sm text-dark-on-surface-variant">
                    The boot manager ran a recovery pass and reported every step in the boot log.
                    Your files were not erased. Choose how to continue:
                  </p>

                  <div className="flex flex-wrap gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => void startBoot('safe')}
                      className="px-3 py-1.5 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
                    >
                      Continue in Safe Mode
                    </button>
                    <button
                      type="button"
                      onClick={() => void startBoot('recovery')}
                      className="px-3 py-1.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container clay-pill font-label text-label-md"
                    >
                      Open Recovery
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPhase('menu');
                        setFailure(null);
                        bootManager.reset();
                      }}
                      className="px-3 py-1.5 rounded-full bg-dark-surface-container-high text-dark-on-surface-variant clay-pill font-label text-label-md"
                    >
                      Back to boot menu
                    </button>
                  </div>

                  <div className="max-h-40 overflow-auto flex flex-col gap-0.5 font-mono text-mono-xs">
                    {events.slice(-10).map((event, index) => (
                      <span key={`${event.timestamp}-${index}`} className={LEVEL_COLOR[event.level]}>
                        {LEVEL_ICON[event.level]} {event.message}
                        {event.detail ? ` — ${event.detail}` : ''}
                      </span>
                    ))}
                  </div>
                </motion.div>
              ) : phase === 'booting' ? (
                <motion.div
                  key="booting"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="flex flex-col gap-gutter-md p-gutter-lg rounded-2xl bg-dark-surface-container/85 border border-dark-outline-variant/50 min-h-0"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <div>
                      <h2 className="font-headline text-title-sm text-dark-on-surface">
                        Starting {BOOT_MODE_INFO[bootManager.getMode()].label}
                      </h2>
                      <p className="font-mono text-mono-xs text-dark-on-surface-variant">
                        {BOOT_STAGE_LABELS[currentStage]} · {progress}%
                      </p>
                    </div>
                    <span className="material-symbols-outlined text-dark-secondary wryx-boot-spin" aria-hidden="true">
                      progress_activity
                    </span>
                  </div>

                  <div className="w-full h-1 rounded-full bg-dark-surface-container-high overflow-hidden">
                    <motion.div
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.35 }}
                      className="h-full bg-gradient-to-r from-dark-primary-container to-dark-secondary"
                    />
                  </div>

                  <ol className="flex flex-col gap-1 font-mono text-mono-sm">
                    {BOOT_STAGE_SEQUENCE.map((stage, index) => {
                      const state =
                        index < currentIndex ? 'done' : index === currentIndex ? 'active' : 'pending';
                      return (
                        <li
                          key={stage}
                          className={`flex items-center gap-2 ${
                            state === 'done'
                              ? 'text-success'
                              : state === 'active'
                                ? 'text-dark-secondary'
                                : 'text-dark-outline'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            {state === 'done'
                              ? 'check_circle'
                              : state === 'active'
                                ? 'progress_activity'
                                : 'radio_button_unchecked'}
                          </span>
                          {BOOT_STAGE_LABELS[stage]}
                        </li>
                      );
                    })}
                  </ol>

                  <div className="mt-auto max-h-40 overflow-auto flex flex-col gap-0.5 font-mono text-mono-xs">
                    {events.slice(-8).map((event, index) => (
                      <span key={`${event.timestamp}-${index}`} className={LEVEL_COLOR[event.level]}>
                        {event.message}
                        {event.detail ? ` — ${event.detail}` : ''}
                      </span>
                    ))}
                  </div>

                  <p className="font-mono text-mono-xs text-dark-on-surface-variant">
                    Press Esc to abort the boot sequence.
                  </p>
                </motion.div>
              ) : (
                <motion.ul
                  key="menu"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  role="listbox"
                  aria-label="WryxOS boot entries"
                  aria-activedescendant={`boot-entry-${selected}`}
                  className="flex flex-col gap-gutter-xs min-h-0"
                >
                  {MENU_ENTRIES.map((entry, index) => {
                    const isSelected = index === selected;
                    return (
                      <li key={entry.label}>
                        <button
                          type="button"
                          id={`boot-entry-${index}`}
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => {
                            setSelected(index);
                            setHoldTimer(true);
                          }}
                          onClick={() => activateEntry(entry)}
                          className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-xl border transition-colors ${
                            isSelected
                              ? 'bg-dark-primary-container/25 border-dark-primary/70 text-dark-on-surface'
                              : 'bg-dark-surface-container/70 border-dark-outline-variant/40 text-dark-on-surface-variant hover:border-dark-outline/60'
                          }`}
                        >
                          <span
                            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-dark-primary-container text-dark-on-primary-container'
                                : 'bg-dark-surface-container-high text-dark-on-surface-variant'
                            }`}
                          >
                            <span className="material-symbols-outlined" aria-hidden="true">
                              {entry.icon}
                            </span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-title text-title-sm">{entry.label}</span>
                              <span
                                className={`font-mono text-mono-xs px-1.5 py-0.5 rounded ${
                                  isSelected
                                    ? 'bg-dark-primary-container/40 text-dark-on-primary-container'
                                    : 'bg-dark-surface-container-high text-dark-on-surface-variant'
                                }`}
                              >
                                {entry.badge}
                              </span>
                            </span>
                            <span className="block font-body text-body-sm text-dark-on-surface-variant truncate">
                              {entry.description}
                            </span>
                          </span>
                          {isSelected && (
                            <span
                              className="material-symbols-outlined text-dark-primary shrink-0"
                              aria-hidden="true"
                            >
                              chevron_right
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </motion.ul>
              )}
            </AnimatePresence>
          </section>

          <aside className="flex flex-col gap-gutter-sm min-h-0" aria-label="Boot details">
            <div className="p-gutter-md rounded-xl bg-dark-surface-container/85 border border-dark-outline-variant/50 flex flex-col gap-gutter-sm">
              <span className="font-mono text-mono-xs text-dark-on-surface-variant uppercase tracking-widest">
                Selected entry
              </span>
              <h2 className="font-headline text-title-sm text-dark-on-surface">
                {selectedEntry.label}
              </h2>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                {selectedEntry.description}
              </p>
              <dl className="grid grid-cols-2 gap-y-1 font-mono text-mono-xs text-dark-on-surface-variant">
                <dt>Last mode</dt>
                <dd className="text-right text-dark-on-surface">
                  {prefs.lastMode ? BOOT_MODE_INFO[prefs.lastMode].shortLabel : '—'}
                </dd>
                <dt>Default mode</dt>
                <dd className="text-right text-dark-on-surface">
                  {BOOT_MODE_INFO[prefs.defaultMode].shortLabel}
                </dd>
                <dt>Timeout</dt>
                <dd className="text-right text-dark-on-surface">
                  {prefs.timeoutSeconds === 0 ? 'disabled' : `${prefs.timeoutSeconds}s`}
                </dd>
                <dt>Auto-boot</dt>
                <dd className="text-right text-dark-on-surface">
                  {BOOT_MODE_INFO[resolveStartupMode(prefs)].shortLabel}
                </dd>
              </dl>
            </div>

            <div className="p-gutter-md rounded-xl bg-dark-surface-container/70 border border-dark-outline-variant/40 flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-xs text-dark-on-surface-variant uppercase tracking-widest">
                Native bootloader
              </span>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                This is the WryxOS application-level boot manager. A bootable WryxOS image requires a
                separate UEFI bootloader, native kernel and driver set — it is not part of this
                environment and no firmware or partition is modified here.
              </p>
            </div>

            <div className="p-gutter-md rounded-xl bg-dark-surface-container/70 border border-dark-outline-variant/40 flex flex-col gap-1 font-mono text-mono-xs text-dark-on-surface-variant">
              <span className="text-dark-secondary uppercase tracking-widest">Keyboard</span>
              <span>↑ / ↓ — move selection</span>
              <span>Enter — boot selected entry</span>
              <span>Esc — {advanced ? 'close advanced options' : 'return to WryxHub'}</span>
            </div>
          </aside>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/30">
          <p className="font-mono text-mono-xs text-dark-on-surface-variant">
            {phase === 'menu' && !advanced && prefs.timeoutSeconds > 0 && !holdTimer
              ? `Auto-boot in ${countdown}s · press any arrow key to hold`
              : phase === 'menu'
                ? 'Select a boot entry'
                : phase === 'booting'
                  ? 'Boot sequence running…'
                  : 'Boot failed · choose a recovery path'}
          </p>
          <div className="flex items-center gap-gutter-xs">
            {phase === 'menu' && !advanced && (
              <button
                type="button"
                onClick={() => activateEntry(selectedEntry)}
                className="px-4 py-1.5 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
              >
                Boot {selectedEntry.kind === 'advanced' ? 'options' : selectedEntry.label}
              </button>
            )}
            {phase === 'booting' && (
              <button
                type="button"
                onClick={() => bootManager.abort()}
                className="px-4 py-1.5 rounded-full bg-dark-surface-container-high text-dark-on-surface-variant clay-pill font-label text-label-md"
              >
                Abort boot
              </button>
            )}
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-1.5 rounded-full bg-dark-surface-container text-dark-on-surface-variant clay-pill font-label text-label-md"
            >
              Leave Dev Zone
            </button>
          </div>
        </footer>
      </div>

      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="absolute bottom-gutter-lg left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-dark-surface-container-high/95 border border-dark-outline-variant/50 font-label text-label-sm text-dark-on-surface z-20"
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DiagnosticRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-dark-on-surface-variant">{label}</dt>
      <dd className={ok ? 'text-success' : 'text-warning'}>{ok ? 'available' : 'unavailable'}</dd>
    </div>
  );
}
