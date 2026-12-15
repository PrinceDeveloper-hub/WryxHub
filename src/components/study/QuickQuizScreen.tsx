import { useEffect, useState } from 'react';
import { SUBJECT_OPTIONS } from './studyData';
import { ActiveQuizConfig, MissionTask, QuizResultSummary, ScreenId } from './types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface QuickQuizScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  quizConfig: ActiveQuizConfig;
  onStartQuiz: (subject: string, difficulty: string, count: number, useAi: boolean) => void;
  isGeneratingQuiz: boolean;
  quizError: string | null;
  onFinishQuiz: (result: QuizResultSummary) => void;
}

const LETTERS = ['A', 'B', 'C', 'D'];

export function QuickQuizScreen({
  isDark,
  onToggleTheme,
  onNavigate,
  missions,
  quizConfig,
  onStartQuiz,
  isGeneratingQuiz,
  quizError,
  onFinishQuiz,
}: QuickQuizScreenProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [showHint, setShowHint] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);

  // Reset state whenever a new quiz starts
  useEffect(() => {
    setCurrentIdx(0);
    setAnswers({});
    setShowHint(false);
    setElapsedSeconds(0);
    setShowFinishConfirm(false);
  }, [quizConfig]);

  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [quizConfig]);

  useEffect(() => {
    if (!showFinishConfirm) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setShowFinishConfirm(false);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [showFinishConfirm]);

  const questions = quizConfig.questions;
  const currentQuestion = questions[currentIdx] ?? questions[0];
  const selectedOption = answers[currentIdx];
  const answeredCount = questions.reduce(
    (count, _question, idx) => (answers[idx] !== undefined ? count + 1 : count),
    0
  );

  const minsStr = Math.floor(elapsedSeconds / 60)
    .toString()
    .padStart(2, '0');
  const secsStr = (elapsedSeconds % 60).toString().padStart(2, '0');

  const handleSelectOption = (optionIdx: number) => {
    setAnswers((prev) => ({ ...prev, [currentIdx]: optionIdx }));
  };

  const handleComplete = () => {
    if (answeredCount === 0) return;
    setShowFinishConfirm(false);
    let correctCount = 0;
    const subtopicBuckets: Record<string, { correct: number; total: number }> = {};
    const missedQuestions: QuizResultSummary['missedQuestions'] = [];

    questions.forEach((q, idx) => {
      if (!subtopicBuckets[q.subtopic]) {
        subtopicBuckets[q.subtopic] = { correct: 0, total: 0 };
      }
      subtopicBuckets[q.subtopic].total += 1;

      const userChoiceIdx = answers[idx];
      if (userChoiceIdx === q.correctIndex) {
        correctCount += 1;
        subtopicBuckets[q.subtopic].correct += 1;
      } else {
        missedQuestions.push({
          questionNumber: idx + 1,
          question: q.question,
          userAnswer:
            userChoiceIdx !== undefined ? q.options[userChoiceIdx] : 'Skipped',
          correctAnswer: q.options[q.correctIndex],
          explanation: q.explanation,
          subtopic: q.subtopic,
        });
      }
    });

    const totalCount = questions.length;
    const scorePercent = Math.round((correctCount / Math.max(1, totalCount)) * 100);
    const xpEarned = correctCount * 15;

    const subtopics = Object.entries(subtopicBuckets).map(([name, counts]) => ({
      name,
      correct: counts.correct,
      total: counts.total,
      accuracy: Math.round((counts.correct / Math.max(1, counts.total)) * 100),
    }));

    onFinishQuiz({
      subject: quizConfig.subject,
      difficulty: quizConfig.difficulty,
      scorePercent,
      correctCount,
      answeredCount,
      totalCount,
      xpEarned,
      durationSeconds: Math.max(12, elapsedSeconds),
      completedAt: 'Just now',
      completedAtMs: Date.now(),
      subtopics,
      missedQuestions,
    });
  };

  const requestComplete = () => {
    if (answeredCount === 0) return;
    if (answeredCount < questions.length) {
      setShowFinishConfirm(true);
      return;
    }
    handleComplete();
  };

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] bg-light-surface-container-lowest/85 [.study-theme-dark_&]:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex flex-col min-w-0">
        <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
          {quizConfig.subject}
        </span>
        <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] uppercase tracking-[0.08em]">
          Quick Quiz • {questions.length} Questions
          {quizConfig.source === 'ai' ? ' • AI Generated' : ''}
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/10 border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/30">
          <span
            className="material-symbols-outlined text-[16px] text-light-primary [.study-theme-dark_&]:text-[#00f5d4]"
            aria-hidden="true"
          >
            timer
          </span>
          <span className="font-v4-mono text-[0.78rem] font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums">
            {minsStr}:{secsStr}
          </span>
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle theme"
          className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {isDark ? 'light_mode' : 'dark_mode'}
          </span>
        </button>
      </div>
    </header>
  );

  return (
    <WorkspaceShell
      activeScreen="quiz"
      onNavigate={onNavigate}
      missions={missions}
      sidebarMode="quiz-progress"
      quizProgress={{
        current: currentIdx + 1,
        total: questions.length,
        difficulty: quizConfig.difficulty,
      }}
      headerContent={headerContent}
    >
      <>
      <main className="flex-1 p-4 md:px-8 md:py-6 max-w-4xl w-full mx-auto flex flex-col justify-center gap-5">
        {/* Quick Subject Switcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[8px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
              Switch Topic:
            </span>
            <select
              value={quizConfig.subject}
              disabled={isGeneratingQuiz}
              aria-label="Select quiz subject"
              onChange={(e) =>
                onStartQuiz(e.target.value, quizConfig.difficulty, 10, false)
              }
              className="rounded-[4px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-[0.8rem] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] px-2.5 py-1.5 outline-none focus:border-light-primary [.study-theme-dark_&]:focus:border-[#00f5d4]"
            >
              {SUBJECT_OPTIONS.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled
            title="AI quiz generation is not connected to the Study Zone backend yet."
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-transparent border border-light-primary/40 [.study-theme-dark_&]:border-[#00f5d4]/40 text-light-primary [.study-theme-dark_&]:text-[#00f5d4] transition-colors opacity-50 cursor-not-allowed whitespace-nowrap font-v4-mono text-[0.72rem]"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              auto_awesome
            </span>
            <span>New AI Quiz</span>
          </button>
        </div>

        {quizError ? (
          <div
            role="alert"
            className="p-3.5 rounded-[8px] bg-light-error-container [.study-theme-dark_&]:bg-dark-error-container text-light-on-error-container [.study-theme-dark_&]:text-dark-on-error-container flex items-center gap-2 text-xs"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              error
            </span>
            <span>{quizError}</span>
          </div>
        ) : null}

        {/* Question Card */}
        <article className="rounded-[10px] p-6 md:p-8 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-v4-mono text-[0.7rem] uppercase tracking-[0.06em] px-2.5 py-1 rounded-[4px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/12 border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/30 text-light-primary [.study-theme-dark_&]:text-[#00f5d4] tabular-nums">
                Question {currentIdx + 1} of {questions.length}
              </span>
              <span className="font-v4-mono text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                {currentQuestion.subtopic}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              aria-expanded={showHint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors cursor-pointer whitespace-nowrap font-v4-mono text-[0.72rem]"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                lightbulb
              </span>
              <span>Hint</span>
            </button>
          </div>

          <h1 className="text-[1.25rem] md:text-[1.4rem] font-bold tracking-[-0.02em] leading-snug text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] text-balance">
            {currentQuestion.question}
          </h1>

          {currentQuestion.image ? (
            <div className="overflow-hidden rounded-[8px] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]">
              <SmartImage
                src={currentQuestion.image}
                alt={currentQuestion.imageAlt || 'Question diagram'}
                className="w-full h-44 md:h-52 object-cover"
                fallbackIcon="science"
              />
            </div>
          ) : null}

          {/* Collapsible Hint */}
          {showHint ? (
            <div className="p-3.5 rounded-[6px] bg-light-primary/5 [.study-theme-dark_&]:bg-[#00f5d4]/[0.06] border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/35 flex items-start gap-2.5">
              <span
                className="material-symbols-outlined text-[18px] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] mt-0.5 shrink-0"
                aria-hidden="true"
              >
                auto_awesome
              </span>
              <p className="text-[0.82rem] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] leading-relaxed">
                {currentQuestion.hint}
              </p>
            </div>
          ) : null}

          {/* Answer Options */}
          <div className="grid grid-cols-1 gap-2.5">
            {currentQuestion.options.map((opt, optIdx) => {
              const isSelected = selectedOption === optIdx;
              return (
                <button
                  key={`${currentQuestion.id}-opt-${optIdx}`}
                  type="button"
                  onClick={() => handleSelectOption(optIdx)}
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? 'text-left p-3.5 rounded-[8px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/[0.08] border border-light-primary [.study-theme-dark_&]:border-[#00f5d4] flex items-center gap-3 cursor-pointer'
                      : 'text-left p-3.5 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] hover:border-light-primary/60 [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors flex items-center gap-3 cursor-pointer'
                  }
                >
                  <span
                    className={
                      isSelected
                        ? 'w-7 h-7 rounded-[4px] bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black flex items-center justify-center font-v4-mono text-xs font-bold shrink-0'
                        : 'w-7 h-7 rounded-[4px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#131b29] flex items-center justify-center font-v4-mono text-xs text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] shrink-0'
                    }
                  >
                    {LETTERS[optIdx] || optIdx + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words text-[0.9rem] tabular-nums text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                    {opt}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Navigation Footer */}
          <div className="pt-4 border-t border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => {
                setShowHint(false);
                setCurrentIdx((i) => Math.max(0, i - 1));
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>Previous</span>
            </button>

            <div className="flex max-w-full flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={answeredCount === 0}
                title={answeredCount === 0 ? 'Answer at least one question to finish the quiz.' : 'Finish and review your answers'}
                onClick={requestComplete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-transparent border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap text-xs font-semibold"
              >
                <span>Finish Quiz</span>
              </button>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowHint(false);
                    setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-[6px] bg-gradient-to-r from-[#9d4edd] to-[#3b82f6] text-white font-bold text-xs hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>Next Question</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={answeredCount === 0}
                  title={answeredCount === 0 ? 'Answer at least one question to submit.' : 'Submit and view results'}
                  onClick={requestComplete}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-[6px] bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black font-bold font-v4-mono text-xs hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <span>Submit &amp; View Results</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    check_circle
                  </span>
                </button>
              )}
            </div>
          </div>
        </article>
      </main>

      {showFinishConfirm && answeredCount > 0 ? (
        <div
          role="presentation"
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-quiz-title"
            className="w-full max-w-sm rounded-[10px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.12] shadow-2xl p-5 flex flex-col gap-4"
          >
            <div className="flex items-start gap-3">
              <span
                className="material-symbols-outlined text-[22px] text-[#9F6607] [.study-theme-dark_&]:text-[#ffb703] shrink-0"
                aria-hidden="true"
              >
                help
              </span>
              <div className="flex flex-col gap-1">
                <h2
                  id="finish-quiz-title"
                  className="text-sm font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]"
                >
                  Submit with unanswered questions?
                </h2>
                <p className="text-xs leading-relaxed text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  You have {questions.length - answeredCount} unanswered{' '}
                  {questions.length - answeredCount === 1 ? 'question' : 'questions'}. They
                  will be marked as skipped and count toward your final score.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowFinishConfirm(false)}
                className="px-4 py-2 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] text-xs font-semibold cursor-pointer hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4]/50 transition-colors"
              >
                Keep Going
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFinishConfirm(false);
                  handleComplete();
                }}
                className="px-4 py-2 rounded-[6px] bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black text-xs font-bold cursor-pointer hover:opacity-95 transition-opacity"
              >
                Submit Quiz
              </button>
            </div>
          </div>
        </div>
      ) : null}
      </>
    </WorkspaceShell>
  );
}
