import { useState } from 'react';
import { DESIGN_IMAGES } from '../data/studyData';
import {
  AppNotification,
  LeaderboardEntry,
  MissionTask,
  QuizResultSummary,
  ScreenId,
  SubjectMastery,
} from '../types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface DashboardScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  onAskTutorFromDashboard: (prompt: string) => void;
  onStartQuiz: (subject: string, difficulty: string, count: number, useAi: boolean) => void;
  isGeneratingQuiz: boolean;
  missions: MissionTask[];
  todayStudyMinutes: number;
  todayFocusMinutes: number;
  quizzesCompletedToday: number;
  totalQuizzes: number;
  avgAccuracy: number;
  streakDays: number;
  overallProgress: number;
  lastQuizResult: QuizResultSummary;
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

export function DashboardScreen({
  isDark,
  onToggleTheme,
  onNavigate,
  onAskTutorFromDashboard,
  onStartQuiz,
  isGeneratingQuiz,
  missions,
  todayStudyMinutes,
  todayFocusMinutes,
  quizzesCompletedToday,
  totalQuizzes,
  avgAccuracy,
  streakDays,
  overallProgress,
  lastQuizResult,
  subjectMastery,
  leaderboard,
  notifications,
  onMarkNotificationsRead,
}: DashboardScreenProps) {
  const [tutorInput, setTutorInput] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);

  const unreadCount = notifications.filter((n) => n.unread).length;
  const currentUserRank =
    leaderboard.findIndex((entry) => entry.isCurrentUser) + 1 || 2;
  const currentUserEntry = leaderboard.find((entry) => entry.isCurrentUser);
  const weakestSubject =
    [...subjectMastery].sort((a, b) => a.accuracy - b.accuracy)[0] ?? subjectMastery[0];

  const handleTutorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tutorInput.trim();
    if (!trimmed) {
      onNavigate('tutor');
      return;
    }
    onAskTutorFromDashboard(trimmed);
  };

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant dark:border-white/[0.08] bg-light-surface-container-lowest/85 dark:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="lg:hidden w-8 h-8 rounded-[8px] bg-gradient-to-br from-[#9d4edd] to-[#00f5d4] flex items-center justify-center text-black shrink-0">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            neurology
          </span>
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc] truncate">
            Overview
          </span>
          <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant dark:text-[#7f8ea3] uppercase tracking-[0.08em] hidden sm:inline truncate">
            WryxHub Study Zone • Evening Session
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 md:gap-4 shrink-0 relative">
        <span
          role="status"
          className="hidden md:inline-flex items-center gap-1.5 font-v4-mono text-[0.72rem] px-3 py-1.5 rounded-full bg-light-success/10 dark:bg-[#06d6a0]/10 border border-light-success/30 dark:border-[#06d6a0]/30 text-light-success dark:text-[#06d6a0] whitespace-nowrap"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-light-success dark:bg-[#06d6a0]" />
          <span>{streakDays}d Streak</span>
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-white/25 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {isDark ? 'light_mode' : 'dark_mode'}
          </span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowNotifications((s) => !s)}
            aria-label={`Notifications (${unreadCount} unread)`}
            title={`Notifications (${unreadCount} unread)`}
            className="relative inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-white/25 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              notifications
            </span>
            {unreadCount > 0 ? (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-[#00f5d4]"
              />
            ) : null}
          </button>

          {showNotifications ? (
            <div className="absolute right-0 mt-2 w-80 rounded-[10px] bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.12] shadow-2xl p-4 z-40 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-light-on-surface dark:text-[#f0f4fc]">
                  Notifications
                </span>
                <button
                  type="button"
                  onClick={onMarkNotificationsRead}
                  className="font-v4-mono text-[0.7rem] text-light-primary dark:text-[#00f5d4] hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      if (notif.targetScreen) onNavigate(notif.targetScreen);
                    }}
                    className="text-left p-2.5 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-transparent hover:border-light-primary/40 dark:hover:border-[#00f5d4]/30 transition-colors flex flex-col gap-0.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-light-on-surface dark:text-[#f0f4fc]">
                        {notif.title}
                      </span>
                      <span className="font-v4-mono text-[11px] text-light-on-surface-variant dark:text-[#7f8ea3] shrink-0">
                        {notif.time}
                      </span>
                    </div>
                    <span className="text-[11px] text-light-on-surface-variant dark:text-[#7f8ea3]">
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
            src={DESIGN_IMAGES.avatarElena}
            alt="Elena Vance"
            className="w-[34px] h-[34px] rounded-full object-cover border-[1.5px] border-light-primary dark:border-[#00f5d4]"
            fallbackIcon="person"
          />
          <div className="hidden sm:flex flex-col text-left">
            <span className="text-[0.8rem] font-semibold text-light-on-surface dark:text-[#f0f4fc] whitespace-nowrap">
              Elena Vance
            </span>
            <span className="font-v4-mono text-[0.65rem] text-light-primary dark:text-[#00f5d4] whitespace-nowrap">
              Rank #{currentUserRank}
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
      <main className="flex-1 p-4 md:px-8 md:py-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
        {/* 1. Evening Sanctuary Hero Banner */}
        <section className="rounded-[12px] overflow-hidden bg-light-surface-container-lowest dark:bg-gradient-to-br dark:from-[#0d121c] dark:to-[#131b29] border border-light-primary/25 dark:border-[#00f5d4]/30 shadow-md dark:shadow-[inset_0_0_24px_rgba(0,245,212,0.05)] grid grid-cols-1 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 p-6 md:p-8 flex flex-col gap-4">
            <div className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded-[4px] bg-light-primary/10 dark:bg-[#00f5d4]/10 border border-light-primary/25 dark:border-[#00f5d4]/30">
              <span
                className="material-symbols-outlined text-[15px] text-light-primary dark:text-[#00f5d4]"
                aria-hidden="true"
              >
                nights_stay
              </span>
              <span className="font-v4-mono text-[0.66rem] uppercase tracking-[0.1em] text-light-primary dark:text-[#00f5d4]">
                Evening Study Sanctuary
              </span>
            </div>

            <div>
              <h1 className="text-[1.75rem] md:text-[2.1rem] font-bold tracking-[-0.03em] leading-tight text-light-on-surface dark:text-[#f0f4fc]">
                Good evening, Elena.
              </h1>
              <p className="text-sm text-light-on-surface-variant dark:text-[#7f8ea3] mt-1.5 max-w-xl">
                {weakestSubject
                  ? `Calm evening momentum — ${weakestSubject.subject} (${weakestSubject.accuracy}%) is queued next, or launch any Study Zone space directly.`
                  : 'Every quiet session brings you closer to mastery.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('focus')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-light-primary text-white dark:bg-[#00f5d4] dark:text-black font-bold font-v4-mono text-xs uppercase tracking-[0.06em] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  play_circle
                </span>
                <span>Start Evening Focus</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('tutor')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-light-surface-container-low dark:bg-white/[0.04] border border-light-outline-variant dark:border-white/[0.1] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors font-v4-mono text-xs uppercase tracking-[0.06em] cursor-pointer whitespace-nowrap"
              >
                <span>Open AI Tutor</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 h-full min-h-[210px] lg:min-h-[250px] relative overflow-hidden border-t lg:border-t-0 lg:border-l border-light-outline-variant dark:border-white/[0.08]">
            <SmartImage
              src={DESIGN_IMAGES.eveningHero}
              alt="Serene futuristic evening study sanctuary desk overlooking twilight skyline"
              className="w-full h-full object-cover"
              fallbackIcon="nights_stay"
              fallbackLabel="Evening Study Space"
            />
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
          <article className="bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] px-4 py-3.5 flex justify-between items-center gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                Study Time
              </div>
              <div className="font-v4-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-light-on-surface dark:text-[#f0f4fc] mt-0.5">
                {formatDurationHm(todayStudyMinutes)}
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[20px] text-light-primary dark:text-[#00f5d4]"
              aria-hidden="true"
            >
              schedule
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] px-4 py-3.5 flex justify-between items-center gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                Quizzes Today
              </div>
              <div className="font-v4-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-light-on-surface dark:text-[#f0f4fc] mt-0.5">
                {quizzesCompletedToday}
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[20px] text-light-success dark:text-[#06d6a0]"
              aria-hidden="true"
            >
              task_alt
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] px-4 py-3.5 flex justify-between items-center gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                Accuracy Avg
              </div>
              <div className="font-v4-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-light-on-surface dark:text-[#f0f4fc] mt-0.5">
                {avgAccuracy}%
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[20px] text-electric-blue dark:text-[#3b82f6]"
              aria-hidden="true"
            >
              insights
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] px-4 py-3.5 flex justify-between items-center gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                Rank &amp; XP
              </div>
              <div className="font-v4-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-light-on-surface dark:text-[#f0f4fc] mt-0.5">
                #{currentUserRank}
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[20px] text-light-warning dark:text-[#ffb703]"
              aria-hidden="true"
            >
              emoji_events
            </span>
          </article>
        </section>

        {/* 3. Primary Quick Launchers: AI Tutor & Quick Quiz */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {/* AI Tutor Card */}
          <div className="rounded-[10px] p-5 bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <SmartImage
                  src={DESIGN_IMAGES.aiTutorOrb}
                  alt="Wryx AI Tutor neural crystal orb"
                  className="w-14 h-14 rounded-[10px] object-cover border border-light-primary/30 dark:border-[#00f5d4]/40 shrink-0"
                  fallbackIcon="auto_awesome"
                />
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-light-on-surface dark:text-[#f0f4fc]">
                    AI Tutor
                  </h2>
                  <p className="text-xs text-light-on-surface-variant dark:text-[#7f8ea3] mt-0.5">
                    Ask a question or open the full interactive tutor route.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tutor')}
                aria-label="Open AI Tutor page"
                className="w-9 h-9 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4] flex items-center justify-center text-light-primary dark:text-[#00f5d4] transition-colors cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>

            <form
              onSubmit={handleTutorSubmit}
              className="bg-light-surface-container-low dark:bg-[#090c13] border border-light-outline-variant dark:border-white/[0.08] focus-within:border-light-primary dark:focus-within:border-[#00f5d4] rounded-[6px] flex items-center px-3 py-1.5 gap-2 transition-colors"
            >
              <input
                type="text"
                value={tutorInput}
                onChange={(e) => setTutorInput(e.target.value)}
                placeholder="Ask AI Tutor anything..."
                className="flex-1 bg-transparent border-none text-[0.82rem] text-light-on-surface dark:text-[#f0f4fc] placeholder:text-light-outline dark:placeholder:text-[#7f8ea3] focus:ring-0 outline-none min-w-0"
              />
              <button
                type="submit"
                className="bg-light-primary text-white dark:bg-[#00f5d4] dark:text-black font-bold font-v4-mono text-[0.72rem] px-3 py-1.5 rounded-[4px] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>Ask</span>
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  send
                </span>
              </button>
            </form>
          </div>

          {/* Quick Quiz Card */}
          <div className="rounded-[10px] p-5 bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <SmartImage
                  src={DESIGN_IMAGES.quizElectromagnetism3d}
                  alt="3D scientific crystal octahedron for Quick Quiz"
                  className="w-14 h-14 rounded-[10px] object-cover border border-violet-glow/35 shrink-0"
                  fallbackIcon="quiz"
                />
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-light-on-surface dark:text-[#f0f4fc]">
                    Quick Quiz
                  </h2>
                  <p className="text-xs text-light-on-surface-variant dark:text-[#7f8ea3] mt-0.5 truncate">
                    Last score: {lastQuizResult.scorePercent}% •{' '}
                    {lastQuizResult.subject.split('—')[1]?.trim() || lastQuizResult.subject}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                aria-label="Open Quick Quiz page"
                className="w-9 h-9 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4] flex items-center justify-center text-light-primary dark:text-[#00f5d4] transition-colors cursor-pointer shrink-0"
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
                onClick={() => onStartQuiz('Physics — Electromagnetism', 'Adaptive', 10, false)}
                className="flex-1 bg-gradient-to-r from-[#9d4edd] to-[#3b82f6] rounded-[6px] text-white font-bold text-xs py-2.5 px-4 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap hover:brightness-110 transition-all disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  play_arrow
                </span>
                <span>Start Quick Quiz</span>
              </button>
              <button
                type="button"
                disabled={isGeneratingQuiz}
                onClick={() => onStartQuiz('Physics — Electromagnetism', 'Adaptive', 5, true)}
                className="px-3.5 py-2.5 rounded-[6px] bg-transparent border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 text-light-primary dark:text-[#00f5d4] font-v4-mono text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  auto_awesome
                </span>
                <span>{isGeneratingQuiz ? 'Building...' : 'AI Quiz'}</span>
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
            className="text-left group rounded-[10px] overflow-hidden bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors flex flex-col cursor-pointer"
          >
            <div className="h-28 w-full overflow-hidden border-b border-light-outline-variant dark:border-white/[0.08]">
              <SmartImage
                src={DESIGN_IMAGES.analyticsNeuralGraph}
                alt="Holographic learning analytics graph"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                fallbackIcon="insights"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-light-on-surface dark:text-[#f0f4fc]">
                  Analytics
                </div>
                <div className="font-v4-mono text-[0.7rem] text-light-on-surface-variant dark:text-[#7f8ea3] mt-0.5 truncate">
                  {avgAccuracy}% accuracy • {totalQuizzes} quizzes
                </div>
              </div>
              <span
                className="material-symbols-outlined text-[18px] text-light-primary dark:text-[#00f5d4] shrink-0"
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
            className="text-left group rounded-[10px] overflow-hidden bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors flex flex-col justify-between cursor-pointer"
          >
            <div className="h-28 w-full px-4 py-3 bg-light-surface-container-low dark:bg-[#131b29]/70 border-b border-light-outline-variant dark:border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center -space-x-2">
                {leaderboard.slice(0, 3).map((peer) => (
                  <SmartImage
                    key={peer.id}
                    src={peer.avatar}
                    alt={peer.name}
                    className="w-10 h-10 rounded-full object-cover border-2 border-light-surface-container-lowest dark:border-[#0d121c]"
                    fallbackIcon="person"
                  />
                ))}
              </div>
              <div className="text-right">
                <div className="font-v4-mono text-lg font-bold text-light-primary dark:text-[#00f5d4] tabular-nums">
                  {currentUserEntry ? currentUserEntry.points.toLocaleString() : '2,840'} XP
                </div>
                <div className="font-v4-mono text-[0.65rem] uppercase text-light-on-surface-variant dark:text-[#7f8ea3]">
                  Weekly Rank #{currentUserRank}
                </div>
              </div>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-light-on-surface dark:text-[#f0f4fc]">
                  Leaderboard
                </div>
                <div className="font-v4-mono text-[0.7rem] text-light-on-surface-variant dark:text-[#7f8ea3] mt-0.5 truncate">
                  {streakDays}d active streak
                </div>
              </div>
              <span
                className="material-symbols-outlined text-[18px] text-light-warning dark:text-[#ffb703] shrink-0"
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
            className="text-left group rounded-[10px] overflow-hidden bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors flex flex-col cursor-pointer"
          >
            <div className="h-28 w-full overflow-hidden border-b border-light-outline-variant dark:border-white/[0.08]">
              <SmartImage
                src={DESIGN_IMAGES.focusAmbientDesk}
                alt="Evening deep focus desk with cyan ring light"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                fallbackIcon="timer"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-light-on-surface dark:text-[#f0f4fc]">
                  Focus Session
                </div>
                <div className="font-v4-mono text-[0.7rem] text-light-on-surface-variant dark:text-[#7f8ea3] mt-0.5 truncate">
                  25m / 50m timer • {formatDurationHm(todayFocusMinutes)} today
                </div>
              </div>
              <span
                className="material-symbols-outlined text-[18px] text-light-primary dark:text-[#00f5d4] shrink-0"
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
