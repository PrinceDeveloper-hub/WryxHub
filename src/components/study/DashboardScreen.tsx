import { useEffect, useRef, useState } from 'react';
import { DESIGN_IMAGES } from './studyData';
import {
  AppNotification,
  LeaderboardEntry,
  MissionTask,
  QuizResultSummary,
  ScreenId,
  SubjectMastery,
} from './types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface DashboardScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  onAskTutorFromDashboard: (prompt: string) => void;
  onStartQuiz: (subject: string, difficulty: string, count: number, useAi: boolean) => void;
  isGeneratingQuiz: boolean;
  tutorAvailable: boolean;
  missions: MissionTask[];
  userName: string;
  userAvatar?: string;
  todayStudyMinutes: number;
  todayFocusMinutes: number;
  focusSecs: number;
  breakSecs: number;
  quizzesCompletedToday: number;
  totalQuizzes: number;
  avgAccuracy: number;
  streakDays: number;
  overallProgress: number;
  totalXp: number;
  lastQuizResult: QuizResultSummary | null;
  subjectMastery: SubjectMastery[];
  leaderboard: LeaderboardEntry[];
  notifications: AppNotification[];
  onMarkNotificationsRead: () => void;
}

function formatDurationHm(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h ${m}m`;
}

function formatTimerLength(totalSecs: number): string {
  const hours = Math.floor(totalSecs / 3600);
  const minutes = Math.floor((totalSecs % 3600) / 60);
  const seconds = totalSecs % 60;
  if (hours > 0) {
    return seconds > 0
      ? `${hours}h ${minutes}m ${seconds}s`
      : minutes > 0
        ? `${hours}h ${minutes}m`
        : `${hours}h`;
  }
  if (seconds > 0) return `${minutes}m ${seconds}s`;
  return `${minutes}m`;
}

function getDayPhase() {
  const hour = new Date().getHours();
  if (hour < 12) {
    return {
      greeting: 'Good morning',
      period: 'Morning',
      badge: 'Morning Study Sanctuary',
      focusLabel: 'Start Morning Focus',
      momentum: 'Fresh morning momentum',
      icon: 'wb_sunny',
    };
  }
  if (hour < 17) {
    return {
      greeting: 'Good afternoon',
      period: 'Afternoon',
      badge: 'Afternoon Study Sanctuary',
      focusLabel: 'Start Afternoon Focus',
      momentum: 'Steady afternoon momentum',
      icon: 'light_mode',
    };
  }
  return {
    greeting: 'Good evening',
    period: 'Evening',
    badge: 'Evening Study Sanctuary',
    focusLabel: 'Start Evening Focus',
    momentum: 'Calm evening momentum',
    icon: 'nights_stay',
  };
}

export function DashboardScreen({
  isDark,
  onToggleTheme,
  onNavigate,
  onAskTutorFromDashboard,
  onStartQuiz,
  isGeneratingQuiz,
  tutorAvailable,
  missions,
  userName,
  userAvatar,
  todayStudyMinutes,
  todayFocusMinutes,
  focusSecs,
  breakSecs,
  quizzesCompletedToday,
  totalQuizzes,
  avgAccuracy,
  streakDays,
  overallProgress,
  totalXp,
  lastQuizResult,
  subjectMastery,
  leaderboard,
  notifications,
  onMarkNotificationsRead,
}: DashboardScreenProps) {
  const [tutorInput, setTutorInput] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const dayPhase = getDayPhase();

  useEffect(() => {
    if (!showNotifications) return;
    const handlePointerDown = (event: Event) => {
      const target = event.target as Node | null;
      if (target && notificationsRef.current && !notificationsRef.current.contains(target)) {
        setShowNotifications(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowNotifications(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showNotifications]);

  const roleLabel = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';
  const firstName = userName.trim().split(/\s+/)[0] || 'Learner';
  const unreadCount = notifications.filter((n) => n.unread).length;
  const currentUserRank = leaderboard.findIndex((entry) => entry.isCurrentUser) + 1;
  const weakestSubject =
    [...subjectMastery]
      .filter((item) => item.accuracy > 0)
      .sort((a, b) => a.accuracy - b.accuracy)[0] ?? null;

  const handleTutorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tutorAvailable) {
      onNavigate('tutor');
      return;
    }
    const trimmed = tutorInput.trim();
    if (!trimmed) {
      onNavigate('tutor');
      return;
    }
    onAskTutorFromDashboard(trimmed);
  };

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] bg-light-surface-container-lowest/85 [.study-theme-dark_&]:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="lg:hidden w-8 h-8 rounded-[8px] bg-gradient-to-br from-[#9d4edd] to-[#00f5d4] flex items-center justify-center text-black shrink-0">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            neurology
          </span>
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
            Overview
          </span>
          <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] uppercase tracking-[0.08em] hidden sm:inline truncate">
            WryxHub Study Zone • {dayPhase.period} Session
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 md:gap-4 shrink-0 relative">
        <span
          role="status"
          className="hidden md:inline-flex items-center gap-1.5 font-v4-mono text-[0.72rem] px-3 py-1.5 rounded-full bg-[#0B825B]/10 [.study-theme-dark_&]:bg-[#06d6a0]/10 border border-[#0B825B]/30 [.study-theme-dark_&]:border-[#06d6a0]/30 text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0] whitespace-nowrap"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#0B825B] [.study-theme-dark_&]:bg-[#06d6a0]" />
          <span>{streakDays > 0 ? 'Session active' : 'Session ready'}</span>
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={roleLabel}
          title={roleLabel}
          className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {isDark ? 'light_mode' : 'dark_mode'}
          </span>
        </button>

        <div className="relative" ref={notificationsRef}>
          <button
            type="button"
            onClick={() => setShowNotifications((s) => !s)}
            aria-label={`Notifications (${unreadCount} unread)`}
            aria-haspopup="dialog"
            aria-expanded={showNotifications}
            aria-controls="study-notifications-panel"
            title={`Notifications (${unreadCount} unread)`}
            className="relative inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              notifications
            </span>
            {unreadCount > 0 ? (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-light-primary [.study-theme-dark_&]:bg-[#00f5d4]"
              />
            ) : null}
          </button>

          {showNotifications ? (
            <div
              id="study-notifications-panel"
              role="dialog"
              aria-label="Notifications"
              className="absolute right-[-46px] md:right-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] max-h-[min(70vh,24rem)] overflow-y-auto rounded-[10px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.12] shadow-2xl p-4 z-40 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                  Notifications
                </span>
                <div className="flex items-center gap-2.5">
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={onMarkNotificationsRead}
                      className="font-v4-mono text-[0.7rem] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    aria-label="Close notifications"
                    className="inline-flex items-center justify-center w-6 h-6 rounded-[4px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] hover:text-light-on-surface [.study-theme-dark_&]:hover:text-[#f0f4fc] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                {notifications.length === 0 ? (
                  <span className="text-[11px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    No notifications yet. Complete a quiz, mission, or focus session to see updates here.
                  </span>
                ) : null}
                {notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      if (notif.unread) onMarkNotificationsRead();
                      if (notif.targetScreen) onNavigate(notif.targetScreen);
                    }}
                    className="text-left p-2.5 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-transparent hover:border-light-primary/40 [.study-theme-dark_&]:hover:border-[#00f5d4]/30 transition-colors flex flex-col gap-0.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                        {notif.title}
                      </span>
                      <span className="font-v4-mono text-[11px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] shrink-0">
                        {notif.time}
                      </span>
                    </div>
                    <span className="text-[11px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                      {notif.detail}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('leaderboard')}
          className="flex items-center gap-2.5 cursor-pointer text-left"
          title="View Leaderboard Rank"
        >
          <SmartImage
            src={userAvatar ?? ''}
            alt={userName}
            className="w-[34px] h-[34px] rounded-full object-cover border-[1.5px] border-light-primary [.study-theme-dark_&]:border-[#00f5d4]"
            fallbackIcon="person"
          />
          <div className="hidden sm:flex min-w-0 max-w-[140px] flex-col text-left">
            <span className="truncate text-[0.8rem] font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
              {userName}
            </span>
            <span className="truncate font-v4-mono text-[0.65rem] text-light-primary [.study-theme-dark_&]:text-[#00f5d4]">
              {currentUserRank > 0 ? `Rank #${currentUserRank}` : `${totalXp} XP this session`}
            </span>
          </div>
        </button>
      </div>
    </header>
  );

  return (
    <WorkspaceShell
      activeScreen="dashboard"
      onNavigate={onNavigate}
      missions={missions}
      headerContent={headerContent}
    >
      <main className="flex-1 p-4 md:px-8 md:py-4 max-w-[1440px] w-full mx-auto flex flex-col gap-4">
        {/* 1. Evening Sanctuary Hero Banner */}
        <section className="rounded-[12px] overflow-hidden bg-light-surface-container-lowest [.study-theme-dark_&]:bg-gradient-to-br [.study-theme-dark_&]:from-[#0d121c] [.study-theme-dark_&]:to-[#131b29] border border-light-primary/25 [.study-theme-dark_&]:border-[#00f5d4]/30 shadow-md [.study-theme-dark_&]:shadow-[inset_0_0_24px_rgba(0,245,212,0.05)] grid grid-cols-1 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 p-5 md:p-6 flex flex-col gap-4">
            <div className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded-[4px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/10 border border-light-primary/25 [.study-theme-dark_&]:border-[#00f5d4]/30">
              <span
                className="material-symbols-outlined text-[15px] text-light-primary [.study-theme-dark_&]:text-[#00f5d4]"
                aria-hidden="true"
              >
                {dayPhase.icon}
              </span>
              <span className="font-v4-mono text-[0.66rem] uppercase tracking-[0.1em] text-light-primary [.study-theme-dark_&]:text-[#00f5d4]">
                {dayPhase.badge}
              </span>
            </div>

            <div>
              <h1 className="text-[1.75rem] md:text-[2.1rem] font-bold tracking-[-0.03em] leading-tight text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                {dayPhase.greeting}, {firstName}.
              </h1>
              <p className="text-sm text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] mt-1.5 max-w-xl">
                {weakestSubject
                  ? `${dayPhase.momentum} — ${weakestSubject.subject} (${weakestSubject.accuracy}%) is queued next, or launch any Study Zone space directly.`
                  : 'Start a quiz or a focus session to build your own learning progress.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('focus')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black font-bold font-v4-mono text-xs uppercase tracking-[0.06em] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  play_circle
                </span>
                <span>{dayPhase.focusLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('tutor')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.04] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.1] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors font-v4-mono text-xs uppercase tracking-[0.06em] cursor-pointer whitespace-nowrap"
              >
                <span>Open AI Tutor</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 h-full min-h-[200px] lg:min-h-[220px] relative overflow-hidden border-t lg:border-t-0 lg:border-l border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]">
            <div className="absolute inset-0">
              <SmartImage
                src={DESIGN_IMAGES.eveningHero}
                alt="Serene futuristic study desk overlooking a twilight skyline"
                className="w-full h-full object-cover"
                fallbackIcon={dayPhase.icon}
                fallbackLabel={`${dayPhase.period} Study Space`}
              />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090e]/70 via-transparent to-transparent"
            />
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between px-3 py-1.5 rounded-[6px] bg-[#07090e]/75 backdrop-blur-md border border-white/10">
              <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.08em] text-[#f0f4fc]">
                Today&apos;s Focus: {formatDurationHm(todayFocusMinutes)}
              </span>
              <span className="font-v4-mono text-[0.65rem] uppercase text-[#00f5d4]">
                {overallProgress}% Goal
              </span>
            </div>
          </div>
        </section>

        {/* 2. Clean 4-KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          <article className="bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[8px] px-4 py-3.5 flex justify-between items-center gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Study Time
              </div>
              <div className="font-v4-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] mt-0.5">
                {formatDurationHm(todayStudyMinutes)}
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[20px] text-light-primary [.study-theme-dark_&]:text-[#00f5d4]"
              aria-hidden="true"
            >
              schedule
            </span>
          </article>

          <article className="bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[8px] px-4 py-3.5 flex justify-between items-center gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Quizzes Taken
              </div>
              <div className="font-v4-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] mt-0.5">
                {quizzesCompletedToday}
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[20px] text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0]"
              aria-hidden="true"
            >
              task_alt
            </span>
          </article>

          <article className="bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[8px] px-4 py-3.5 flex justify-between items-center gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Accuracy Avg
              </div>
              <div className="font-v4-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] mt-0.5">
                {avgAccuracy}%
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[20px] text-[#3b82f6] [.study-theme-dark_&]:text-[#3b82f6]"
              aria-hidden="true"
            >
              insights
            </span>
          </article>

          <article className="bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[8px] px-4 py-3.5 flex justify-between items-center gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Session XP
              </div>
              <div className="font-v4-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] mt-0.5">
                {totalXp}
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[20px] text-[#9F6607] [.study-theme-dark_&]:text-[#ffb703]"
              aria-hidden="true"
            >
              emoji_events
            </span>
          </article>
        </section>

        {/* 3. Primary Quick Launchers: AI Tutor & Quick Quiz */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {/* AI Tutor Card */}
          <div className="rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <SmartImage
                  src={DESIGN_IMAGES.aiTutorOrb}
                  alt="Wryx AI Tutor neural crystal orb"
                  className="w-14 h-14 rounded-[10px] object-cover border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/40 shrink-0"
                  fallbackIcon="auto_awesome"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                      AI Tutor
                    </h2>
                    {!tutorAvailable ? (
                      <span className="font-v4-mono text-[0.62rem] uppercase tracking-[0.06em] px-1.5 py-0.5 rounded-[3px] border border-[#9F6607]/30 bg-[#9F6607]/10 text-[#9F6607] [.study-theme-dark_&]:border-[#ffb703]/30 [.study-theme-dark_&]:bg-[#ffb703]/10 [.study-theme-dark_&]:text-[#ffb703]">
                        Not connected
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] mt-0.5">
                    {tutorAvailable
                      ? 'Ask a question or open the full interactive tutor route.'
                      : 'Tutor chat is offline. Curated quizzes and focus sessions are ready.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tutor')}
                aria-label="Open AI Tutor page"
                className="w-9 h-9 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4] flex items-center justify-center text-light-primary [.study-theme-dark_&]:text-[#00f5d4] transition-colors cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>

            <form
              onSubmit={handleTutorSubmit}
              className="bg-light-surface-container-low [.study-theme-dark_&]:bg-[#090c13] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] focus-within:border-light-primary [.study-theme-dark_&]:focus-within:border-[#00f5d4] rounded-[6px] flex items-center px-3 py-1.5 gap-2 transition-colors"
            >
              <input
                type="text"
                value={tutorInput}
                onChange={(e) => setTutorInput(e.target.value)}
                disabled={!tutorAvailable}
                aria-label="Ask AI Tutor a question"
                placeholder={
                  tutorAvailable ? 'Ask AI Tutor anything...' : 'AI Tutor is not connected yet'
                }
                className="flex-1 bg-transparent border-none text-[0.82rem] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] placeholder:text-light-outline [.study-theme-dark_&]:placeholder:text-[#7f8ea3] focus:ring-0 outline-none min-w-0 disabled:cursor-not-allowed disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!tutorAvailable}
                className="bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black font-bold font-v4-mono text-[0.72rem] px-3 py-1.5 rounded-[4px] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>Ask</span>
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  send
                </span>
              </button>
            </form>
          </div>

          {/* Quick Quiz Card */}
          <div className="rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <SmartImage
                  src={DESIGN_IMAGES.quizElectromagnetism3d}
                  alt="3D scientific crystal octahedron for Quick Quiz"
                  className="w-14 h-14 rounded-[10px] object-cover border border-[#9d4edd]/35 shrink-0"
                  fallbackIcon="quiz"
                />
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                    Quick Quiz
                  </h2>
                  <p className="text-xs text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] mt-0.5 truncate">
                    {lastQuizResult
                      ? `Last score: ${lastQuizResult.scorePercent}% • ${
                          lastQuizResult.subject.split('—')[1]?.trim() || lastQuizResult.subject
                        }`
                      : 'No quiz attempts yet'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                aria-label="Open Quick Quiz page"
                className="w-9 h-9 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4] flex items-center justify-center text-light-primary [.study-theme-dark_&]:text-[#00f5d4] transition-colors cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isGeneratingQuiz}
                onClick={() =>
                  onStartQuiz(
                    lastQuizResult?.subject ?? 'Physics — Electromagnetism',
                    lastQuizResult?.difficulty ?? 'Adaptive',
                    10,
                    false
                  )
                }
                className="flex-1 bg-gradient-to-r from-[#9d4edd] to-[#3b82f6] rounded-[6px] text-white font-bold text-xs py-2.5 px-4 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap hover:brightness-110 transition-all disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  play_arrow
                </span>
                <span>Start Quick Quiz</span>
              </button>
              <button
                type="button"
                disabled
                title="AI quiz generation is not connected to a backend yet."
                className="px-3.5 py-2.5 rounded-[6px] bg-transparent border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] font-v4-mono text-xs flex items-center gap-1.5 cursor-not-allowed whitespace-nowrap opacity-50"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  auto_awesome
                </span>
                <span>AI Quiz</span>
              </button>
            </div>
          </div>
        </section>

        {/* 4. Separated Module Cards: Analytics, Leaderboard, Focus Session */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          {/* Analytics Module */}
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="text-left group rounded-[10px] overflow-hidden bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors flex flex-col cursor-pointer"
          >
            <div className="h-24 w-full overflow-hidden border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]">
              <SmartImage
                src={DESIGN_IMAGES.analyticsNeuralGraph}
                alt="Holographic learning analytics graph"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                fallbackIcon="insights"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                  Analytics
                </div>
                <div className="font-v4-mono text-[0.7rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] mt-0.5 truncate">
                  {avgAccuracy}% accuracy • {totalQuizzes} quizzes
                </div>
              </div>
              <span
                className="material-symbols-outlined text-[18px] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] shrink-0"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </div>
          </button>

          {/* Leaderboard Module */}
          <button
            type="button"
            onClick={() => onNavigate('leaderboard')}
            className="text-left group rounded-[10px] overflow-hidden bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors flex flex-col justify-between cursor-pointer"
          >
            <div className="h-24 w-full px-4 py-3 bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29]/70 border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex items-center justify-between gap-3 overflow-hidden">
              {leaderboard.length > 0 ? (
                <div className="flex items-center -space-x-2">
                  {leaderboard.slice(0, 3).map((peer) => (
                    <SmartImage
                      key={peer.id}
                      src={peer.avatar}
                      alt={peer.name}
                      className="w-10 h-10 rounded-full object-cover border-2 border-light-surface-container-lowest [.study-theme-dark_&]:border-[#0d121c]"
                      fallbackIcon="person"
                    />
                  ))}
                </div>
              ) : null}
              <div className="text-right shrink-0 ml-auto">
                <div className="font-v4-mono text-lg font-bold text-light-primary [.study-theme-dark_&]:text-[#00f5d4] tabular-nums">
                  {totalXp.toLocaleString()} XP
                </div>
                <div className="font-v4-mono text-[0.65rem] uppercase text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  {currentUserRank > 0 ? `Weekly Rank #${currentUserRank}` : 'Local session'}
                </div>
              </div>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                  Leaderboard
                </div>
                <div className="font-v4-mono text-[0.7rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] mt-0.5 truncate">
                  {leaderboard.length > 0 ? `${streakDays}d active streak` : 'Rankings need backend data'}
                </div>
              </div>
              <span
                className="material-symbols-outlined text-[18px] text-[#9F6607] [.study-theme-dark_&]:text-[#ffb703] shrink-0"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </div>
          </button>

          {/* Focus Session Module */}
          <button
            type="button"
            onClick={() => onNavigate('focus')}
            className="text-left group rounded-[10px] overflow-hidden bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors flex flex-col cursor-pointer"
          >
            <div className="h-24 w-full overflow-hidden border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]">
              <SmartImage
                src={DESIGN_IMAGES.focusAmbientDesk}
                alt="Evening deep focus desk with cyan ring light"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                fallbackIcon="timer"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                  Focus Session
                </div>
                <div className="font-v4-mono text-[0.7rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] mt-0.5 truncate">
                  {formatTimerLength(focusSecs)} focus • {formatTimerLength(breakSecs)} break • {formatDurationHm(todayFocusMinutes)} today
                </div>
              </div>
              <span
                className="material-symbols-outlined text-[18px] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] shrink-0"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </div>
          </button>
        </section>
      </main>
    </WorkspaceShell>
  );
}
