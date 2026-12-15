import { useState } from 'react';
import { DESIGN_IMAGES } from './studyData';
import {
  MissionTask,
  ScreenId,
  SubjectMastery,
  WeeklyTrendPoint,
} from './types';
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
  weeklyTrend: WeeklyTrendPoint[];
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
  weeklyTrend,
}: AnalyticsScreenProps) {
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const attempted = subjectMastery.filter((item) => item.accuracy > 0);
  const strongest = [...attempted].sort((a, b) => b.accuracy - a.accuracy)[0];
  const weakest = [...attempted].sort((a, b) => a.accuracy - b.accuracy)[0];
  const aiInsight =
    attempted.length === 0
      ? 'Complete a quick quiz to build your personal learning analytics. Your insights will appear here from your own results.'
      : weakest && strongest
        ? `You are strongest in ${strongest.subject} (${strongest.accuracy}% accuracy). ${weakest.subject} (${weakest.accuracy}%) is your lowest subject so far — review missed questions or try another quick quiz to strengthen it.`
        : `Your local quiz accuracy is ${avgAccuracy}%. Keep practising to unlock subject mastery details.`;

  const masteredCount = subjectMastery.filter((item) => item.accuracy >= 80).length;
  const reviewCount = attempted.filter((item) => item.accuracy < 80).length;
  const peakAccuracy = weeklyTrend.reduce((max, bar) => Math.max(max, bar.accuracy), 0);
  const hasTrendData = weeklyTrend.some((bar) => bar.accuracy > 0);

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] bg-light-surface-container-lowest/85 [.study-theme-dark_&]:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex flex-col min-w-0">
        <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
          Detailed Learning Analytics
        </span>
        <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] uppercase tracking-[0.08em] truncate">
          Performance trends, mastery, and local study insights
        </span>
      </div>

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label="Toggle theme"
        className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer shrink-0"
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
      <main className="flex-1 p-4 md:px-8 md:py-6 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
        {/* KPI Row */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
          <article className="bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[8px] px-[1.15rem] py-4 flex justify-between items-start gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Overall Quiz Accuracy
              </div>
              <div className="font-v4-mono text-[1.6rem] font-bold my-1 tracking-[-0.04em] tabular-nums text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                {avgAccuracy}%
              </div>
              <div className="text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                {totalQuizzes > 0 ? 'From your local quiz attempts' : 'No quiz attempts yet'}
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[22px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] opacity-50 shrink-0"
              aria-hidden="true"
            >
              verified
            </span>
          </article>

          <article className="bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[8px] px-[1.15rem] py-4 flex justify-between items-start gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Quizzes Completed
              </div>
              <div className="font-v4-mono text-[1.6rem] font-bold my-1 tracking-[-0.04em] tabular-nums text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                {totalQuizzes}
              </div>
              <div className="text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] tabular-nums">
                {totalQuestionsAnswered} questions answered
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[22px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] opacity-50 shrink-0"
              aria-hidden="true"
            >
              task_alt
            </span>
          </article>

          <article className="bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[8px] px-[1.15rem] py-4 flex justify-between items-start gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Session Study Time
              </div>
              <div className="font-v4-mono text-[1.6rem] font-bold my-1 tracking-[-0.04em] tabular-nums text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                {weeklyStudyHours.toFixed(1)}h
              </div>
              <div className="text-[0.72rem] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] tabular-nums">
                From this local session
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[22px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] opacity-50 shrink-0"
              aria-hidden="true"
            >
              schedule
            </span>
          </article>

          <article className="bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] rounded-[8px] px-[1.15rem] py-4 flex justify-between items-start gap-3">
            <div>
              <div className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Mastered Subjects
              </div>
              <div className="font-v4-mono text-[1.6rem] font-bold my-1 tracking-[-0.04em] tabular-nums text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                {masteredCount} / {subjectMastery.length}
              </div>
              <div className="text-[0.72rem] text-[#9F6607] [.study-theme-dark_&]:text-[#ffb703]">
                {reviewCount} subjects need review
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[22px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] opacity-50 shrink-0"
              aria-hidden="true"
            >
              psychology
            </span>
          </article>
        </section>

        {/* Charts & Subject Performance */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* 7-Day Progress Chart */}
          <section className="lg:col-span-7 rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                  Learning Progress Over Time
                </h1>
                <p className="text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  7-day quiz accuracy (%) trend from this session
                </p>
              </div>
              <span className="font-v4-mono text-[0.72rem] px-2 py-0.5 rounded-[4px] bg-[#0B825B]/10 [.study-theme-dark_&]:bg-[#06d6a0]/10 text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0] font-bold tabular-nums">
                {hasTrendData ? `Peak ${peakAccuracy}%` : 'No data yet'}
              </span>
            </div>

            {!hasTrendData ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 py-8 px-4 rounded-[8px] border border-dashed border-light-outline-variant [.study-theme-dark_&]:border-white/[0.12] bg-light-surface-container-low/60 [.study-theme-dark_&]:bg-white/[0.02] text-center">
                <span
                  className="material-symbols-outlined text-[30px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]"
                  aria-hidden="true"
                >
                  insights
                </span>
                <div className="flex flex-col gap-1">
                  <span className="text-[0.86rem] font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                    No quiz accuracy data yet
                  </span>
                  <span className="text-[0.76rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    Complete a quick quiz to start filling this chart with your own accuracy.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('quiz')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black font-v4-mono text-[0.72rem] font-bold uppercase tracking-[0.06em] cursor-pointer hover:opacity-95 transition-opacity"
                >
                  <span>Open Quick Quiz</span>
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1 sm:gap-3 h-56 pt-4 study-chart-grid rounded-[6px]">
                {weeklyTrend.map((bar) => {
                  const isHovered = hoveredDay === bar.day;
                  return (
                    <div
                      key={bar.day}
                      onMouseEnter={() => setHoveredDay(bar.day)}
                      onMouseLeave={() => setHoveredDay(null)}
                      className="flex flex-col items-center gap-1.5 h-full min-w-0"
                    >
                      <span
                        className={`font-v4-mono text-[0.65rem] sm:text-xs tabular-nums transition-opacity duration-150 ${
                          isHovered
                            ? 'opacity-100 text-light-primary [.study-theme-dark_&]:text-[#00f5d4]'
                            : 'opacity-70 text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]'
                        }`}
                      >
                        {bar.accuracy}%
                      </span>
                      <div className="flex-1 w-full min-h-0 flex items-end justify-center">
                        <div
                          className={`w-full max-w-10 rounded-t-[4px] transition-all duration-150 ${
                            bar.accuracy > 0
                              ? bar.barClass
                              : 'bg-light-surface-container-high [.study-theme-dark_&]:bg-white/[0.06]'
                          } ${isHovered && bar.accuracy > 0 ? '-translate-y-1' : ''}`}
                          style={{
                            height: `${bar.accuracy > 0 ? Math.max(bar.accuracy, 4) : 4}%`,
                          }}
                        />
                      </div>
                      <span
                        className={`font-v4-mono text-[0.65rem] sm:text-xs ${
                          bar.day === 'Sun'
                            ? 'text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] font-bold'
                            : 'text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]'
                        }`}
                      >
                        {bar.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Subject Mastery & Actionable Insights */}
          <section className="lg:col-span-5 rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col justify-between gap-4">
            <h2 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
              Subject-Wise Performance
            </h2>

            <div className="overflow-hidden rounded-[8px] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]">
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
                    <span className="text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                      {item.subject}
                    </span>
                    <span className={`font-v4-mono tabular-nums ${item.textColorClass}`}>
                      {item.accuracy}%
                    </span>
                  </div>
                  <div className="w-full h-1 rounded-full bg-light-surface-container-high [.study-theme-dark_&]:bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full ${item.colorClass}`}
                      style={{ width: `${item.accuracy}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <span
                  className="material-symbols-outlined text-[16px] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] mt-0.5 shrink-0"
                  aria-hidden="true"
                >
                  auto_awesome
                </span>
                <p className="text-[0.74rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] leading-relaxed text-balance">
                  {aiInsight}
                </p>
              </div>
              <div className="flex items-center justify-end">
                <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Based on local session data
                </span>
              </div>
            </div>
          </section>
        </div>
      </main>
    </WorkspaceShell>
  );
}
