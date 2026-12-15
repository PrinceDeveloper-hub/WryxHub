import { DESIGN_IMAGES } from '../data/studyData';
import { MissionTask, QuizResultSummary, ScreenId } from '../types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface QuizResultsScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  result: QuizResultSummary;
  onReviewMissedWithTutor: (missedSummaryPrompt: string) => void;
  onRetakeQuiz: () => void;
}

function formatDurationMs(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export function QuizResultsScreen({
  isDark,
  onToggleTheme,
  onNavigate,
  missions,
  result,
  onReviewMissedWithTutor,
  onRetakeQuiz,
}: QuizResultsScreenProps) {
  const handleReviewMissed = () => {
    if (result.missedQuestions.length === 0) {
      onReviewMissedWithTutor(
        `I just scored ${result.scorePercent}% on ${result.subject}! Can you give me an advanced challenge problem on this topic?`,
      );
      return;
    }

    const summaryLines = result.missedQuestions
      .map(
        (m) =>
          `- Q${m.questionNumber} (${m.subtopic}): "${m.question}" — I answered "${m.userAnswer}", correct answer is "${m.correctAnswer}".`,
      )
      .join('\n');

    onReviewMissedWithTutor(
      `Can you help me review the questions I missed in my ${result.subject} quiz (${result.scorePercent}%)?\n${summaryLines}`,
    );
  };

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant dark:border-white/[0.08] bg-light-surface-container-lowest/85 dark:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('quiz')}
          aria-label="Back to Quick Quiz"
          className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-white/25 transition-colors cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
        </button>
        <div className="flex flex-col min-w-0">
          <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc] truncate">
            Quiz Results &amp; Breakdown
          </span>
          <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant dark:text-[#7f8ea3] uppercase tracking-[0.08em] truncate">
            {result.subject}
          </span>
        </div>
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
      activeScreen="results"
      onNavigate={onNavigate}
      missions={missions}
      headerContent={headerContent}
    >
      <main className="flex-1 p-4 md:px-8 md:py-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
        {/* Score Hero Banner */}
        <section className="rounded-[10px] p-6 bg-light-surface-container-lowest dark:bg-gradient-to-br dark:from-[#0d121c]/95 dark:to-[#131b29]/95 border border-light-primary/30 dark:border-[#00f5d4]/35 dark:shadow-[inset_0_0_20px_rgba(0,245,212,0.05)] grid grid-cols-1 md:grid-cols-12 items-center gap-6">
          <div className="md:col-span-7 flex flex-col gap-3">
            <span className="font-v4-mono text-[0.72rem] uppercase tracking-[0.08em] text-light-success dark:text-[#06d6a0]">
              Quiz Completed • +{result.xpEarned} XP Earned
            </span>
            <h1 className="text-[1.65rem] font-bold tracking-[-0.03em] leading-tight text-light-on-surface dark:text-[#f0f4fc]">
              {result.scorePercent >= 80
                ? 'Great momentum, Elena!'
                : 'Solid practice, Elena!'}
            </h1>
            <p className="text-[0.86rem] text-light-on-surface-variant dark:text-[#7f8ea3]">
              You scored{' '}
              <strong className="text-light-on-surface dark:text-[#f0f4fc] tabular-nums">
                {result.scorePercent}% ({result.correctCount}/{result.totalCount})
              </strong>{' '}
              in {formatDurationMs(result.durationSeconds)}—up{' '}
              <strong className="text-light-success dark:text-[#06d6a0] tabular-nums">
                +9%
              </strong>{' '}
              from your last session.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleReviewMissed}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-light-primary text-white dark:bg-[#00f5d4] dark:text-black font-bold font-v4-mono text-xs hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  auto_awesome
                </span>
                <span>
                  {result.missedQuestions.length > 0
                    ? 'Review Missed with AI Tutor'
                    : 'Practice Challenge with AI Tutor'}
                </span>
              </button>
              <button
                type="button"
                onClick={onRetakeQuiz}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors cursor-pointer whitespace-nowrap text-xs font-semibold"
              >
                <span>Retake Weak Topics</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col sm:flex-row items-center gap-4">
            <SmartImage
              src={DESIGN_IMAGES.quizMasteryTrophy}
              alt="3D crystal mastery trophy"
              className="w-24 h-24 md:w-28 md:h-28 rounded-[8px] object-cover border border-light-primary/30 dark:border-[#00f5d4]/40 shrink-0"
              fallbackIcon="emoji_events"
            />
            <div className="grid grid-cols-2 gap-3 flex-1 w-full">
              <div className="p-4 rounded-[8px] bg-light-surface-container-low dark:bg-[#090c13] border border-light-outline-variant dark:border-white/[0.08] flex flex-col gap-1">
                <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                  Score
                </span>
                <span className="font-v4-mono text-[1.5rem] font-bold text-light-success dark:text-[#06d6a0] tabular-nums">
                  {result.scorePercent}%
                </span>
              </div>
              <div className="p-4 rounded-[8px] bg-light-surface-container-low dark:bg-[#090c13] border border-light-outline-variant dark:border-white/[0.08] flex flex-col gap-1">
                <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                  Time Taken
                </span>
                <span className="font-v4-mono text-[1.5rem] font-bold text-light-on-surface dark:text-[#f0f4fc] tabular-nums">
                  {formatDurationMs(result.durationSeconds)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Topic Breakdown & Question Review */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <section className="lg:col-span-5 rounded-[10px] p-5 bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] flex flex-col gap-4">
            <h2 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc]">
              Subtopic Accuracy
            </h2>
            <div className="flex flex-col gap-3">
              {result.subtopics.map((sub) => {
                const isStrong = sub.accuracy >= 80;
                const isMedium = sub.accuracy >= 60 && sub.accuracy < 80;
                const textColor = isStrong
                  ? 'text-light-success dark:text-[#06d6a0]'
                  : isMedium
                    ? 'text-light-warning dark:text-[#ffb703]'
                    : 'text-light-error dark:text-dark-error';
                const barColor = isStrong
                  ? 'bg-light-success dark:bg-[#06d6a0]'
                  : isMedium
                    ? 'bg-light-warning dark:bg-[#ffb703]'
                    : 'bg-light-error dark:bg-dark-error';

                return (
                  <div key={sub.name} className="flex flex-col gap-1">
                    <div className="flex justify-between text-[0.76rem]">
                      <span className="text-light-on-surface dark:text-[#f0f4fc]">
                        {sub.name}
                      </span>
                      <span className={`font-v4-mono tabular-nums ${textColor}`}>
                        {sub.accuracy}%
                      </span>
                    </div>
                    <div className="w-full h-1 rounded-full bg-light-surface-container-high dark:bg-white/[0.08] overflow-hidden">
                      <div className={`h-full ${barColor}`} style={{ width: `${sub.accuracy}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-7 rounded-[10px] p-5 bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] flex flex-col gap-4">
            <h2 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc]">
              Questions to Review
            </h2>

            {result.missedQuestions.length === 0 ? (
              <div className="p-5 rounded-[8px] bg-light-surface-container-low dark:bg-white/[0.02] border border-light-outline-variant dark:border-white/[0.08] flex items-center gap-3.5">
                <span
                  className="material-symbols-outlined text-light-success dark:text-[#06d6a0] text-3xl"
                  aria-hidden="true"
                >
                  verified
                </span>
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-bold text-light-on-surface dark:text-[#f0f4fc]">
                    Flawless Run — 100% Accuracy!
                  </span>
                  <span className="text-xs text-light-on-surface-variant dark:text-[#7f8ea3]">
                    You answered every question correctly. Try generating an Advanced AI quiz to push further.
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {result.missedQuestions.map((item) => (
                  <div
                    key={item.questionNumber}
                    className="p-4 rounded-[8px] bg-light-surface-container-low dark:bg-white/[0.02] border border-light-outline-variant dark:border-white/[0.08] flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-error dark:text-dark-error mt-0.5 shrink-0"
                        aria-hidden="true"
                      >
                        cancel
                      </span>
                      <div className="flex flex-col gap-1">
                        <span className="text-[0.82rem] font-semibold text-light-on-surface dark:text-[#f0f4fc]">
                          Q{item.questionNumber}: {item.question}
                        </span>
                        <span className="font-v4-mono text-[0.72rem] text-light-on-surface-variant dark:text-[#7f8ea3]">
                          Your answer: {item.userAnswer} • Correct: {item.correctAnswer}
                        </span>
                        <span className="text-[0.76rem] text-light-on-surface-variant dark:text-[#7f8ea3] leading-relaxed">
                          {item.explanation}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </WorkspaceShell>
  );
}
