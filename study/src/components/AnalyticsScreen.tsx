import { useState } from 'react';
import { DESIGN_IMAGES, WEEKLY_TREND_DATA } from '../data/studyData';
import { MissionTask, ScreenId, SubjectMastery } from '../types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface AnalyticsScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  avgAccuracy: number;
  totalQuizzes: number;
  totalQuestionsAnswered: number;
  weeklyStudyHours: number;
  subjectMastery: SubjectMastery[];
}

export function AnalyticsScreen({
  isDark,
  onToggleTheme,
  onNavigate,
  missions,
  avgAccuracy,
  totalQuizzes,
  totalQuestionsAnswered,
  weeklyStudyHours,
  subjectMastery,
}: AnalyticsScreenProps) {
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [aiInsight, setAiInsight] = useState(
    "You're doing well in Mathematics, but need more practice in Physics (Lenz's Law & Eddy Currents). Your accuracy in Programming improved by 14% this week.",
  );
  const [loadingInsight, setLoadingInsight] = useState(false);

  const handleRefreshInsight = async () => {
    setLoadingInsight(true);
    try {
      const response = await fetch('/api/analytics/insight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          overallAccuracy: avgAccuracy,
          totalQuizzes,
          subjectMastery: subjectMastery.map((s) => ({
            subject: s.subject,
            score: s.accuracy,
          })),
          weakTopics: ["Lenz's Law", 'Eddy Currents'],
        }),
      });
      if (response.ok) {
        const data = (await response.json()) as { insight?: string };
        if (data.insight) setAiInsight(data.insight);
      }
    } catch {
      // Keep current insight on transient error
    } finally {
      setLoadingInsight(false);
    }
  };

  const masteredCount = subjectMastery.filter((s) => s.accuracy >= 80).length * 3 + 3;
  const dailyAvg = (weeklyStudyHours / 7).toFixed(1);

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant dark:border-white/[0.08] bg-light-surface-container-lowest/85 dark:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex flex-col min-w-0">
        <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc] truncate">
          Detailed Learning Analytics
        </span>
        <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant dark:text-[#7f8ea3] uppercase tracking-[0.08em] truncate">
          Performance trends, mastery, and AI recommendations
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
      activeScreen="analytics"
      onNavigate={onNavigate}
      missions={missions}
      headerContent={headerContent}
    >
      <main className="flex-1 p-4 md:px-8 md:py-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
        {/* KPI Row */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
          <article className="bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] px-[1.15rem] py-4 flex justify-between items-start gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                Overall Quiz Accuracy
              </div>
              <div className="font-v4-mono text-[1.6rem] font-bold my-1 tracking-[-0.04em] tabular-nums text-light-on-surface dark:text-[#f0f4fc]">
                {avgAccuracy}%
              </div>
              <div className="text-[0.72rem] text-light-success dark:text-[#06d6a0]">
                +6% vs last week
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[22px] text-light-on-surface-variant dark:text-[#7f8ea3] opacity-50 shrink-0"
              aria-hidden="true"
            >
              verified
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] px-[1.15rem] py-4 flex justify-between items-start gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                Quizzes Completed
              </div>
              <div className="font-v4-mono text-[1.6rem] font-bold my-1 tracking-[-0.04em] tabular-nums text-light-on-surface dark:text-[#f0f4fc]">
                {totalQuizzes}
              </div>
              <div className="text-[0.72rem] text-light-on-surface-variant dark:text-[#7f8ea3] tabular-nums">
                {totalQuestionsAnswered} questions answered
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[22px] text-light-on-surface-variant dark:text-[#7f8ea3] opacity-50 shrink-0"
              aria-hidden="true"
            >
              task_alt
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] px-[1.15rem] py-4 flex justify-between items-start gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                Weekly Study Time
              </div>
              <div className="font-v4-mono text-[1.6rem] font-bold my-1 tracking-[-0.04em] tabular-nums text-light-on-surface dark:text-[#f0f4fc]">
                {weeklyStudyHours.toFixed(1)}h
              </div>
              <div className="text-[0.72rem] text-light-primary dark:text-[#00f5d4] tabular-nums">
                {dailyAvg}h daily average
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[22px] text-light-on-surface-variant dark:text-[#7f8ea3] opacity-50 shrink-0"
              aria-hidden="true"
            >
              schedule
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] rounded-[8px] px-[1.15rem] py-4 flex justify-between items-start gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                Mastered Topics
              </div>
              <div className="font-v4-mono text-[1.6rem] font-bold my-1 tracking-[-0.04em] tabular-nums text-light-on-surface dark:text-[#f0f4fc]">
                {Math.min(15, masteredCount)} / 15
              </div>
              <div className="text-[0.72rem] text-light-warning dark:text-[#ffb703]">
                {Math.max(0, 15 - Math.min(15, masteredCount))} topics need review
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[22px] text-light-on-surface-variant dark:text-[#7f8ea3] opacity-50 shrink-0"
              aria-hidden="true"
            >
              psychology
            </span>
          </article>
        </section>

        {/* Charts & Subject Performance */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* 7-Day Progress Chart */}
          <section className="lg:col-span-7 rounded-[10px] p-5 bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc]">
                  Learning Progress Over Time
                </h1>
                <p className="text-[0.72rem] text-light-on-surface-variant dark:text-[#7f8ea3]">
                  7-day quiz accuracy (%) trend
                </p>
              </div>
              <span className="font-v4-mono text-[0.72rem] px-2 py-0.5 rounded-[4px] bg-light-success/10 dark:bg-[#06d6a0]/10 text-light-success dark:text-[#06d6a0] font-bold tabular-nums">
                Peak 94%
              </span>
            </div>

            <div className="grid grid-cols-7 items-end gap-3 h-56 pt-4">
              {WEEKLY_TREND_DATA.map((bar) => {
                const isHovered = hoveredDay === bar.day;
                return (
                  <div
                    key={bar.day}
                    onMouseEnter={() => setHoveredDay(bar.day)}
                    onMouseLeave={() => setHoveredDay(null)}
                    className="flex flex-col items-center gap-1.5 h-full justify-end"
                  >
                    <span
                      className={`font-v4-mono text-xs tabular-nums transition-opacity duration-150 ${
                        isHovered
                          ? 'opacity-100 text-light-primary dark:text-[#00f5d4]'
                          : 'opacity-70 text-light-on-surface-variant dark:text-[#7f8ea3]'
                      }`}
                    >
                      {bar.accuracy}%
                    </span>
                    <div
                      className={`w-full max-w-10 rounded-t-[4px] transition-transform duration-150 ${bar.barClass} ${
                        isHovered ? '-translate-y-1' : ''
                      }`}
                      style={{ height: `${bar.accuracy}%` }}
                    />
                    <span
                      className={`font-v4-mono text-xs ${
                        bar.day === 'Sun'
                          ? 'text-light-on-surface dark:text-[#f0f4fc] font-bold'
                          : 'text-light-on-surface-variant dark:text-[#7f8ea3]'
                      }`}
                    >
                      {bar.day}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Subject Mastery & Actionable Insights */}
          <section className="lg:col-span-5 rounded-[10px] p-5 bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] flex flex-col justify-between gap-4">
            <h2 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc]">
              Subject-Wise Performance
            </h2>

            <div className="overflow-hidden rounded-[8px] border border-light-outline-variant dark:border-white/[0.08]">
              <SmartImage
                src={DESIGN_IMAGES.analyticsNeuralGraph}
                alt="3D neural knowledge mastery graph"
                className="w-full h-32 object-cover"
                fallbackIcon="insights"
              />
            </div>

            <div className="flex flex-col gap-2.5">
              {subjectMastery.map((item) => (
                <div key={item.subject} className="flex flex-col gap-1">
                  <div className="flex justify-between text-[0.76rem]">
                    <span className="text-light-on-surface dark:text-[#f0f4fc]">
                      {item.subject}
                    </span>
                    <span className={`font-v4-mono tabular-nums ${item.textColorClass}`}>
                      {item.accuracy}%
                    </span>
                  </div>
                  <div className="w-full h-1 rounded-full bg-light-surface-container-high dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full ${item.colorClass}`}
                      style={{ width: `${item.accuracy}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-[6px] bg-light-surface-container-low dark:bg-white/[0.02] border border-light-outline-variant dark:border-white/[0.08] flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <span
                  className="material-symbols-outlined text-[16px] text-light-primary dark:text-[#00f5d4] mt-0.5 shrink-0"
                  aria-hidden="true"
                >
                  auto_awesome
                </span>
                <p className="text-[0.74rem] text-light-on-surface-variant dark:text-[#7f8ea3] leading-relaxed text-balance">
                  {aiInsight}
                </p>
              </div>
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  disabled={loadingInsight}
                  onClick={handleRefreshInsight}
                  className="font-v4-mono text-[0.7rem] text-light-primary dark:text-[#00f5d4] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {loadingInsight ? 'Refreshing AI Advice...' : 'Refresh AI Advice'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </WorkspaceShell>
  );
}
