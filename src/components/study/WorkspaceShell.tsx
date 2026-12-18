import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MissionTask, ScreenId } from './types';

export interface StudyFullscreenControl {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export const StudyFullscreenContext = createContext<StudyFullscreenControl>({
  isFullscreen: false,
  onToggleFullscreen: () => {},
});

interface WorkspaceShellProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  sidebarMode?: 'mission' | 'quiz-progress';
  quizProgress?: { current: number; total: number; difficulty: string };
  headerContent: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: ScreenId; label: string; icon: string }> = [
  { id: 'dashboard', label: 'Overview', icon: 'space_dashboard' },
  { id: 'tutor', label: 'AI Tutor', icon: 'auto_awesome' },
  { id: 'quiz', label: 'Quick Quiz', icon: 'quiz' },
  { id: 'analytics', label: 'Analytics', icon: 'insights' },
  { id: 'leaderboard', label: 'Leaderboard', icon: 'leaderboard' },
  { id: 'focus', label: 'Focus Session', icon: 'timer' },
];

export function WorkspaceShell({
  activeScreen,
  onNavigate,
  missions,
  sidebarMode = 'mission',
  quizProgress,
  headerContent,
  children,
}: WorkspaceShellProps) {
  const { isFullscreen, onToggleFullscreen } = useContext(StudyFullscreenContext);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const effectiveActive: ScreenId =
    activeScreen === 'results' ? 'quiz' : activeScreen;

  const completedCount = missions.filter((m) => m.completed).length;
  const allMissionsComplete = missions.length > 0 && completedCount === missions.length;
  const missionPercent =
    missions.length > 0 ? Math.round((completedCount / missions.length) * 100) : 0;
  const showQuizProgress = sidebarMode === 'quiz-progress' && Boolean(quizProgress);
  const progressPercent = quizProgress
    ? Math.round((quizProgress.current / Math.max(1, quizProgress.total)) * 100)
    : 0;

  useEffect(() => {
    setMobileNavOpen(false);
  }, [activeScreen]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const drawer = drawerRef.current;
    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = drawer
      ? Array.from(
          drawer.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        )
      : [];
    focusable[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setMobileNavOpen(false);
        return;
      }
      if (event.key !== 'Tab' || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !drawer?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !drawer?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      const previous = previouslyFocusedRef.current;
      if (previous && document.contains(previous)) previous.focus();
    };
  }, [mobileNavOpen]);

  const handleNavigate = (screen: ScreenId) => {
    setMobileNavOpen(false);
    onNavigate(screen);
  };

  const missionCard = showQuizProgress && quizProgress ? (
    <section
      aria-label="Quiz Progress"
      className="bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[10px] p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.78rem] font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
          Session Progress
        </span>
        <span className="font-v4-mono text-[0.72rem] text-teal-600 [.study-theme-dark_&]:text-teal-400 tabular-nums">
          {quizProgress.current} / {quizProgress.total}
        </span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-light-surface-container-highest [.study-theme-dark_&]:bg-white/[0.08] overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#9d4edd] to-[#00f5d4] transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
      <span className="text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
        Difficulty: {quizProgress.difficulty}
      </span>
    </section>
  ) : (
    <section
      aria-label="Daily Learning Mission"
      className="bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[10px] p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.78rem] font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
          Daily Learning Mission
        </span>
        <span className="font-v4-mono text-[0.72rem] font-semibold text-teal-600 [.study-theme-dark_&]:text-teal-400 tabular-nums">
          {completedCount}/{missions.length}
        </span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-light-surface-container-highest [.study-theme-dark_&]:bg-white/[0.08] overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#9d4edd] to-[#00f5d4] transition-all duration-300"
          style={{ width: `${missionPercent}%` }}
        />
      </div>
      <ul className="flex flex-col gap-2">
        {missions.map((task) => (
          <li key={task.id} className="flex items-start gap-2 text-[0.74rem] leading-snug">
            <span
              className={`material-symbols-outlined text-[16px] shrink-0 mt-[1px] ${
                task.completed
                  ? 'text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0]'
                  : 'text-light-outline [.study-theme-dark_&]:text-[#7f8ea3]'
              }`}
              aria-hidden="true"
            >
              {task.completed ? 'check_circle' : 'radio_button_unchecked'}
            </span>
            <span
              className={
                task.completed
                  ? 'text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]/70 line-through'
                  : 'text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]'
              }
            >
              {task.label}
            </span>
          </li>
        ))}
      </ul>
      <div className="pt-2.5 flex items-center justify-between gap-2 border-t border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-[0.72rem]">
        <span className="text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
          {allMissionsComplete ? 'Reward Earned' : 'Completion Reward'}
        </span>
        <span className="inline-flex items-center gap-1 font-v4-mono font-bold text-amber-600 [.study-theme-dark_&]:text-[#ffb703] tabular-nums">
          {allMissionsComplete ? (
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              check_circle
            </span>
          ) : null}
          <span>+150 XP</span>
        </span>
      </div>
    </section>
  );

  const renderSidebarContent = (mode: 'desktop' | 'drawer') => (
    <div className="flex min-h-full flex-col justify-between gap-6">
      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex items-center gap-3 text-left cursor-pointer group min-w-0"
            title="Go to Study Overview"
          >
            <div className="w-10 h-10 rounded-[8px] bg-gradient-to-br from-[#9d4edd] to-[#00f5d4] flex items-center justify-center text-black shadow-[0_0_15px_rgba(0,245,212,0.3)] shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                neurology
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[1.05rem] font-bold tracking-[-0.02em] leading-[1.1] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] whitespace-nowrap">
                Study Zone
              </span>
              <span className="font-v4-mono text-[0.62rem] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] tracking-[0.12em] uppercase whitespace-nowrap">
                WryxHub OS
              </span>
            </div>
          </button>

          {mode === 'drawer' ? (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close Study Zone navigation"
              className="inline-flex items-center justify-center w-8 h-8 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
              title={isFullscreen ? 'Exit full screen (Esc)' : 'Expand Study OS to full screen'}
              className={`inline-flex items-center justify-center w-9 h-9 rounded-[6px] border transition-colors cursor-pointer shrink-0 ${
                isFullscreen
                  ? 'border-light-primary/50 [.study-theme-dark_&]:border-[#00f5d4]/50 bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/10 text-light-primary [.study-theme-dark_&]:text-[#00f5d4] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]'
                  : 'bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
              </span>
            </button>
          )}
        </div>

        <nav aria-label="Study Zone navigation" className="mt-8 flex flex-col gap-1.5">
          {NAV_ITEMS.map((item) => {
            const isActive = effectiveActive === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={
                  isActive
                    ? 'flex w-full items-center justify-between gap-2 rounded-[6px] px-3.5 py-2.5 text-[0.85rem] font-semibold bg-teal-400 text-slate-950 shadow-[0_0_16px_rgba(45,212,191,0.22)] cursor-pointer text-left transition-colors'
                    : 'flex w-full items-center justify-between gap-2 rounded-[6px] px-3.5 py-2.5 text-[0.85rem] font-medium text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] hover:text-light-on-surface [.study-theme-dark_&]:hover:text-[#f0f4fc] hover:bg-light-surface-container-low [.study-theme-dark_&]:hover:bg-white/[0.04] border border-transparent cursor-pointer text-left transition-colors'
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`material-symbols-outlined text-[20px] shrink-0 ${
                      isActive ? 'material-symbols-filled' : ''
                    }`}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {isActive ? (
                  <span
                    className="material-symbols-outlined text-[17px] shrink-0"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto flex flex-col gap-2.5">
        {isFullscreen ? (
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="group flex w-full items-center justify-between gap-2 rounded-[8px] border border-light-primary/25 [.study-theme-dark_&]:border-[#00f5d4]/25 bg-light-primary/[0.06] [.study-theme-dark_&]:bg-[#00f5d4]/[0.06] px-3 py-2 text-left text-[0.72rem] font-semibold text-light-primary [.study-theme-dark_&]:text-[#00f5d4] hover:bg-light-primary/10 [.study-theme-dark_&]:hover:bg-[#00f5d4]/10 hover:border-light-primary/50 [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                fullscreen_exit
              </span>
              <span className="truncate">Exit Fullscreen</span>
            </span>
            <kbd className="shrink-0 rounded-[4px] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.12] px-1.5 py-0.5 font-v4-mono text-[0.62rem] uppercase leading-none tracking-[0.08em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
              Esc
            </kbd>
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => handleNavigate('entry')}
          className="flex w-full items-center gap-2 rounded-[8px] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] px-3 py-2 text-left text-[0.74rem] font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to Study Home</span>
        </button>
        {missionCard}
      </div>
    </div>
  );

  return (
    <div className="h-full min-h-0 w-full min-w-0 flex flex-col xl:flex-row font-v4-sans bg-light-background [.study-theme-dark_&]:bg-[#07090e] v4-workspace-bg text-light-on-background [.study-theme-dark_&]:text-[#f0f4fc] selection:bg-[#00f5d4] selection:text-black overflow-hidden">
      {/* Persistent full-height Study OS sidebar (desktop) */}
      <aside
        aria-label="Study Zone sidebar"
        className="hidden xl:flex w-64 shrink-0 h-full min-h-full flex-col justify-between border-r border-white/10 [.study-theme-light_&]:border-light-outline-variant bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] px-5 py-6 overflow-y-auto"
      >
        {renderSidebarContent('desktop')}
      </aside>

      {/* Main workspace column */}
      <div className={`study-workspace-column study-screen-${activeScreen} flex min-h-0 min-w-0 flex-1 flex-col`}>
        {/* Compact navigation bar for tablet/mobile where the sidebar is collapsible */}
        <div className="xl:hidden shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border-b border-light-outline-variant [.study-theme-dark_&]:border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open Study Zone navigation"
              aria-expanded={mobileNavOpen}
              aria-controls="study-mobile-navigation"
              className="inline-flex items-center justify-center w-8 h-8 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                menu
              </span>
            </button>
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-[7px] bg-gradient-to-br from-[#9d4edd] to-[#00f5d4] flex items-center justify-center text-black shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  neurology
                </span>
              </span>
              <span className="flex flex-col min-w-0">
                <span className="text-[0.82rem] font-bold tracking-[-0.02em] leading-[1.1] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
                  Study Zone
                </span>
                <span className="font-v4-mono text-[0.55rem] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] tracking-[0.12em] uppercase truncate">
                  WryxHub OS
                </span>
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
            title={isFullscreen ? 'Exit full screen (Esc)' : 'Expand Study OS to full screen'}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-[6px] border transition-colors cursor-pointer shrink-0 ${
              isFullscreen
                ? 'border-light-primary/50 [.study-theme-dark_&]:border-[#00f5d4]/50 bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/10 text-light-primary [.study-theme-dark_&]:text-[#00f5d4] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]'
                : 'bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
            </span>
          </button>
        </div>

        {headerContent}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
          {children}
        </div>
      </div>

      {/* Off-canvas sidebar for tablet/mobile */}
      <AnimatePresence>
        {mobileNavOpen ? (
          <motion.div
            key="study-mobile-nav"
            className="xl:hidden fixed inset-0 z-[120] flex"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.aside
              ref={drawerRef}
              id="study-mobile-navigation"
              role="dialog"
              aria-modal="true"
              aria-label="Study Zone navigation drawer"
              className="relative z-10 flex h-full w-64 max-w-[85vw] flex-col justify-between border-r border-white/10 [.study-theme-light_&]:border-light-outline-variant bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] px-5 py-6 overflow-y-auto shadow-2xl"
              initial={{ x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -24, opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              {renderSidebarContent('drawer')}
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
