import { DESIGN_IMAGES } from './studyData';
import { MissionTask, QuizResultSummary, ScreenId } from './types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface QuizResultsScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  userName: string;
  result: QuizResultSummary;
  previousScorePercent: number | null;
  tutorAvailable: boolean;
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
  userName,
  result,
  previousScorePercent,
  tutorAvailable,
  onReviewMissedWithTutor,
  onRetakeQuiz,
}: QuizResultsScreenProps) {
  const firstName = userName.trim().split(/\s+/)[0] || 'Learner';
  const weakTopicNames = new Set<string>();
  result.missedQuestions.forEach((missed) => weakTopicNames.add(missed.subtopic));
  result.subtopics.forEach((subtopic) => {
    if (subtopic.accuracy < 80) weakTopicNames.add(subtopic.name);
  });
  const hasWeakTopics = weakTopicNames.size > 0;
  const handleReviewMissed = () => {
    if (!tutorAvailable) return;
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
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] bg-light-surface-container-lowest/85 [.study-theme-dark_&]:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('quiz')}
          aria-label="Back to Quick Quiz"
          className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
        </button>
        <div className="flex flex-col min-w-0">
          <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
            Quiz Results &amp; Breakdown
          </span>
          <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] uppercase tracking-[0.08em] truncate">
            {result.subject}
          </span>
        </div>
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
      activeScreen="results"
      onNavigate={onNavigate}
      missions={missions}
      headerContent={headerContent}
    >
      <main className="flex-1 p-4 md:px-8 md:py-6 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
        {/* Score Hero Banner */}
        <section className="rounded-[10px] p-6 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-gradient-to-br [.study-theme-dark_&]:from-[#0d121c]/95 [.study-theme-dark_&]:to-[#131b29]/95 border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/35 [.study-theme-dark_&]:shadow-[inset_0_0_20px_rgba(0,245,212,0.05)] grid grid-cols-1 md:grid-cols-12 items-center gap-6">
          <div className="md:col-span-7 flex flex-col gap-3">
            <span className="font-v4-mono text-[0.72rem] uppercase tracking-[0.08em] text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0]">
              Quiz Completed • +{result.xpEarned} XP Earned
            </span>
            <h1 className="text-[1.65rem] font-bold tracking-[-0.03em] leading-tight text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
              {result.scorePercent >= 80
                ? `Great momentum, ${firstName}!`
                : `Solid practice, ${firstName}!`}
            </h1>
            <p className="text-[0.86rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
              You scored{' '}
              <strong className="text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums">
                {result.scorePercent}% ({result.correctCount}/{result.totalCount})
              </strong>{' '}
              in {formatDurationMs(result.durationSeconds)}.{' '}
              {previousScorePercent !== null
                ? `Your previous quiz score was ${previousScorePercent}%.`
                : 'This is your first quiz in this session.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleReviewMissed}
                disabled={!tutorAvailable}
                title={tutorAvailable ? undefined : 'AI Tutor is not connected yet.'}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black font-bold font-v4-mono text-xs hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {tutorAvailable ? 'auto_awesome' : 'cloud_off'}
                </span>
                <span>
                  {!tutorAvailable
                    ? 'AI Tutor Not Connected'
                    : result.missedQuestions.length > 0
                      ? 'Review Missed with AI Tutor'
                      : 'Practice Challenge with AI Tutor'}
                </span>
              </button>
              <button
                type="button"
                onClick={onRetakeQuiz}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors cursor-pointer whitespace-nowrap text-xs font-semibold"
              >
                <span>{hasWeakTopics ? 'Retake Weak Topics' : 'Practice Quiz Again'}</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col sm:flex-row items-center gap-4">
            <SmartImage
              src={DESIGN_IMAGES.quizElectromagnetism3d}
              alt="3D crystal mastery badge"
              className="w-24 h-24 md:w-28 md:h-28 rounded-[8px] object-cover border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/40 shrink-0"
              fallbackIcon="emoji_events"
            />
            <div className="grid grid-cols-2 gap-3 flex-1 w-full">
              <div className="p-4 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#090c13] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-1">
                <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Score
                </span>
                <span className="font-v4-mono text-[1.5rem] font-bold text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0] tabular-nums">
                  {result.scorePercent}%
                </span>
              </div>
              <div className="p-4 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#090c13] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-1">
                <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Time Taken
                </span>
                <span className="font-v4-mono text-[1.5rem] font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums">
                  {formatDurationMs(result.durationSeconds)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Topic Breakdown & Question Review */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <section className="lg:col-span-5 rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-4">
            <h2 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
              Subtopic Accuracy
            </h2>
            <div className="flex flex-col gap-3">
              {result.subtopics.map((sub) => {
                const isStrong = sub.accuracy >= 80;
                const isMedium = sub.accuracy >= 60 && sub.accuracy < 80;
                const textColor = isStrong
                  ? 'text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0]'
                  : isMedium
                    ? 'text-[#9F6607] [.study-theme-dark_&]:text-[#ffb703]'
                    : 'text-light-error [.study-theme-dark_&]:text-dark-error';
                const barColor = isStrong
                  ? 'bg-[#0B825B] [.study-theme-dark_&]:bg-[#06d6a0]'
                  : isMedium
                    ? 'bg-[#9F6607] [.study-theme-dark_&]:bg-[#ffb703]'
                    : 'bg-light-error [.study-theme-dark_&]:bg-dark-error';

                return (
                  <div key={sub.name} className="flex flex-col gap-1">
                    <div className="flex justify-between text-[0.76rem]">
                      <span className="text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                        {sub.name}
                      </span>
                      <span className={`font-v4-mono tabular-nums ${textColor}`}>
                        {sub.accuracy}%
                      </span>
                    </div>
                    <div className="w-full h-1 rounded-full bg-light-surface-container-high [.study-theme-dark_&]:bg-white/[0.08] overflow-hidden">
                      <div className={`h-full ${barColor}`} style={{ width: `${sub.accuracy}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-7 rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-4">
            <h2 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
              Questions to Review
            </h2>

            {result.missedQuestions.length === 0 ? (
              <div className="p-5 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex items-center gap-3.5">
                <span
                  className="material-symbols-outlined text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0] text-3xl"
                  aria-hidden="true"
                >
                  verified
                </span>
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                    Flawless Run — 100% Accuracy!
                  </span>
                  <span className="text-xs text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    You answered every question correctly. Practice again or try another
                    subject from Quick Quiz to keep the momentum going.
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {result.missedQuestions.map((item) => (
                  <div
                    key={item.questionNumber}
                    className="p-4 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex items-start justify-between gap-3"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-error [.study-theme-dark_&]:text-dark-error mt-0.5 shrink-0"
                        aria-hidden="true"
                      >
                        cancel
                      </span>
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="break-words text-[0.82rem] font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                          Q{item.questionNumber}: {item.question}
                        </span>
                        <span className="break-words font-v4-mono text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                          Your answer: {item.userAnswer} • Correct: {item.correctAnswer}
                        </span>
                        <span className="break-words text-[0.76rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] leading-relaxed">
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
