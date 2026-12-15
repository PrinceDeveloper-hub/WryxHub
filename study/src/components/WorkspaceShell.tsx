import { ReactNode } from 'react';
import { MissionTask, ScreenId } from '../types';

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

const MOBILE_NAV_ITEMS: Array<{ id: ScreenId; label: string; icon: string }> = [
  { id: 'dashboard', label: 'Overview', icon: 'space_dashboard' },
  { id: 'tutor', label: 'Tutor', icon: 'auto_awesome' },
  { id: 'quiz', label: 'Quiz', icon: 'quiz' },
  { id: 'analytics', label: 'Stats', icon: 'insights' },
  { id: 'focus', label: 'Focus', icon: 'timer' },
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
  const effectiveActive: ScreenId =
    activeScreen === 'results' ? 'quiz' : activeScreen;

  const completedCount = missions.filter((m) => m.completed).length;
  const missionPercent =
    missions.length > 0 ? Math.round((completedCount / missions.length) * 100) : 0;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row font-v4-sans bg-light-background dark:bg-[#07090e] v4-workspace-bg text-light-on-background dark:text-[#f0f4fc] selection:bg-[#00f5d4] selection:text-black">
      {/* Persistent Left OS Navigation Rail (Desktop/Laptop) */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:justify-between min-h-screen sticky top-0 h-screen px-5 py-6 bg-light-surface-container-lowest dark:bg-[#0d121c] border-r border-light-outline-variant dark:border-white/[0.08] shrink-0">
        <div>
          {/* Study Zone Brand */}
          <button
            type="button"
            onClick={() => onNavigate('entry')}
            className="flex items-center gap-3.5 text-left cursor-pointer group"
            title="Return to WryxHub Launch"
          >
            <div className="w-[38px] h-[38px] rounded-[8px] bg-gradient-to-br from-[#9d4edd] to-[#00f5d4] flex items-center justify-center text-black shadow-[0_0_15px_rgba(0,245,212,0.3)] shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                neurology
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[1.15rem] font-bold tracking-[-0.02em] leading-[1.1] text-light-on-surface dark:text-[#f0f4fc] whitespace-nowrap">
                Study Zone
              </span>
              <span className="font-v4-mono text-[0.65rem] text-light-primary dark:text-[#00f5d4] tracking-[0.12em] uppercase whitespace-nowrap">
                WryxHub OS
              </span>
            </div>
          </button>

          {/* Primary Navigation */}
          <nav aria-label="Study Zone navigation" className="mt-8 flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => {
              const isActive = effectiveActive === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={
                    isActive
                      ? 'flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[6px] text-[0.85rem] font-semibold bg-light-primary text-light-on-primary dark:bg-[#00f5d4] dark:text-black dark:shadow-[0_0_16px_rgba(0,245,212,0.25)] cursor-pointer text-left transition-colors'
                      : 'flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[6px] text-[0.85rem] font-medium text-light-on-surface-variant dark:text-[#7f8ea3] hover:text-light-on-surface dark:hover:text-[#f0f4fc] hover:bg-light-surface-container-low dark:hover:bg-white/[0.03] border border-transparent cursor-pointer text-left transition-colors'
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
                  <span
                    className={`material-symbols-outlined text-[16px] shrink-0 ${
                      isActive ? 'opacity-90' : 'opacity-40'
                    }`}
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Card: Daily Learning Mission or Quiz Session Progress */}
        {sidebarMode === 'quiz-progress' && quizProgress ? (
          <section
            aria-label="Quiz Progress"
            className="bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[0.75rem] font-semibold text-light-on-surface dark:text-[#f0f4fc]">
                Session Progress
              </span>
              <span className="font-v4-mono text-[0.7rem] text-light-primary dark:text-[#00f5d4] tabular-nums">
                {quizProgress.current} / {quizProgress.total}
              </span>
            </div>
            <div className="w-full h-1 rounded-full bg-light-surface-container-highest dark:bg-white/[0.08] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#9d4edd] to-[#00f5d4] transition-all duration-surface-enter"
                style={{
                  width: `${Math.round((quizProgress.current / Math.max(1, quizProgress.total)) * 100)}%`,
                }}
              />
            </div>
            <span className="text-[0.72rem] text-light-on-surface-variant dark:text-[#7f8ea3]">
              Difficulty: {quizProgress.difficulty}
            </span>
          </section>
        ) : (
          <section
            aria-label="Daily Learning Mission"
            className="bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.75rem] font-semibold text-light-on-surface dark:text-[#f0f4fc]">
                Daily Learning Mission
              </span>
              <span className="font-v4-mono text-[0.7rem] text-light-primary dark:text-[#00f5d4] tabular-nums">
                {completedCount}/{missions.length}
              </span>
            </div>
            <div className="w-full h-1 rounded-full bg-light-surface-container-highest dark:bg-white/[0.08] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#9d4edd] to-[#00f5d4] transition-all duration-surface-enter"
                style={{ width: `${missionPercent}%` }}
              />
            </div>
            <ul className="flex flex-col gap-1.5 text-[0.72rem]">
              {missions.map((task) => (
                <li key={task.id} className="flex items-center gap-2">
                  <span
                    className={`material-symbols-outlined text-[15px] shrink-0 ${
                      task.completed
                        ? 'text-light-success dark:text-[#06d6a0]'
                        : 'text-light-primary dark:text-[#00f5d4]'
                    }`}
                    aria-hidden="true"
                  >
                    {task.completed ? 'check_circle' : 'radio_button_unchecked'}
                  </span>
                  <span
                    className={
                      task.completed
                        ? 'text-light-on-surface-variant dark:text-white/35 line-through'
                        : 'text-light-on-surface-variant dark:text-[#7f8ea3]'
                    }
                  >
                    {task.label}
                  </span>
                </li>
              ))}
            </ul>
            <div className="pt-2.5 flex items-center justify-between border-t border-light-outline-variant dark:border-white/[0.08] text-[0.7rem]">
              <span className="text-light-on-surface-variant dark:text-[#7f8ea3]">
                Completion Reward
              </span>
              <span className="font-v4-mono font-bold text-light-warning dark:text-[#ffb703] tabular-nums">
                {completedCount === missions.length ? 'Claimed +150 XP' : '+150 XP'}
              </span>
            </div>
          </section>
        )}
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {headerContent}
        {children}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Study Zone navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 px-2 py-1.5 bg-light-surface-container-lowest/95 dark:bg-[#0d121c]/95 backdrop-blur-xl border-t border-light-outline-variant dark:border-white/[0.08] grid grid-cols-5 gap-1"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const isActive = effectiveActive === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center py-1 cursor-pointer ${
                isActive
                  ? 'text-light-primary dark:text-[#00f5d4]'
                  : 'text-light-on-surface-variant dark:text-[#7f8ea3]'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {item.icon}
              </span>
              <span className="text-[11px] font-medium whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
