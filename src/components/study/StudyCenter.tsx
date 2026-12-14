import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useAuth } from "@/lib/auth";
import { Icon } from "../Icon";
import { ConfigNotice } from "./StudyFileHub";
import {
  STUDY_ZONE_SLUG,
  createStudyGoalRef,
  createStudyTaskRef,
  deleteStudyGoalRef,
  formatDay,
  generateStudyQuizRef,
  hasConvexBackend,
  listStudyFilesRef,
  listStudyQuizzesRef,
  setStudyTaskCompletedRef,
  studyPlannerDataRef,
  submitStudyQuizRef,
  type StudyAttemptRow,
  type StudyQuizQuestion,
  type StudyQuizRow,
} from "@/lib/study";

type QuestionType = "multiple-choice" | "true-false" | "short-answer";

const tomorrowEvening = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(18, 0, 0, 0);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

/**
 * Smart Study Center: planner, progress, quiz generator and quiz history.
 * Study data is stored per account in Convex.
 */
export const StudyCenter = ({ onShowToast }: { onShowToast: (message: string) => void }) => {
  const { user } = useAuth();
  const planner = useQuery(
    studyPlannerDataRef,
    user ? { ownerEmail: user.email } : "skip",
  );
  const quizData = useQuery(
    listStudyQuizzesRef,
    user ? { ownerEmail: user.email } : "skip",
  );
  const files = useQuery(listStudyFilesRef, { zoneSlug: STUDY_ZONE_SLUG });

  const createGoal = useMutation(createStudyGoalRef);
  const createTask = useMutation(createStudyTaskRef);
  const toggleTask = useMutation(setStudyTaskCompletedRef);
  const deleteGoal = useMutation(deleteStudyGoalRef);
  const submitQuiz = useMutation(submitStudyQuizRef);
  const generateQuiz = useAction(generateStudyQuizRef);

  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [goalDate, setGoalDate] = useState(tomorrowEvening().slice(0, 10));
  const [revisionDate, setRevisionDate] = useState(tomorrowEvening());
  const [savingGoal, setSavingGoal] = useState(false);

  const [sourceType, setSourceType] = useState<"document" | "subject" | "topic">("topic");
  const [quizSource, setQuizSource] = useState("");
  const [quizFileId, setQuizFileId] = useState("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [count, setCount] = useState(5);
  const [types, setTypes] = useState<QuestionType[]>(["multiple-choice", "true-false"]);
  const [generating, setGenerating] = useState(false);
  const [quizError, setQuizError] = useState<{ code: string; message: string } | null>(null);

  const [activeQuiz, setActiveQuiz] = useState<{
    id: string;
    title: string;
    questions: StudyQuizQuestion[];
  } | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [result, setResult] = useState<
    { score: number; total: number; answers: StudyAttemptRow["answers"] } | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  if (!hasConvexBackend) {
    return (
      <ConfigNotice
        title="Smart Study Center is not connected"
        body="Set VITE_CONVEX_URL in .env.local, then start the app again."
      />
    );
  }

  if (!user) {
    return <ConfigNotice title="Sign in to study" body="Your goals and quizzes are saved to your account." />;
  }

  const goals = planner?.goals ?? [];
  const tasks = planner?.tasks ?? [];
  const attempts = planner?.attempts ?? [];
  const quizzes = quizData?.quizzes ?? [];
  const history = quizData?.attempts ?? [];
  const completed = tasks.filter((task) => task.completed).length;
  const pending = tasks.length - completed;
  const nextDeadline = goals
    .map((goal) => goal.deadline)
    .filter((deadline) => deadline > Date.now())
    .sort((a, b) => a - b)[0];
  const quizAverage =
    attempts.length > 0
      ? Math.round(
          (attempts.reduce((total, attempt) => total + attempt.score / attempt.total, 0) /
            attempts.length) *
            100,
        )
      : null;
  const documents = (files ?? []).filter((file) => file.textStatus === "ready");

  const addGoal = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!subject.trim() || !topic.trim()) {
      onShowToast("Add a subject and a topic.");
      return;
    }
    const deadline = new Date(`${goalDate}T18:00:00`).getTime();
    if (!Number.isFinite(deadline)) {
      onShowToast("Choose a goal date.");
      return;
    }
    setSavingGoal(true);
    try {
      await createGoal({
        ownerEmail: user.email,
        subject: subject.trim(),
        topic: topic.trim(),
        deadline,
      });
      setSubject("");
      setTopic("");
      onShowToast("Study goal added.");
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : "Could not add the goal.");
    } finally {
      setSavingGoal(false);
    }
  };

  const addRevision = async (goalId: string) => {
    const dueAt = new Date(revisionDate).getTime();
    if (!Number.isFinite(dueAt)) {
      onShowToast("Choose a revision date.");
      return;
    }
    try {
      await createTask({
        ownerEmail: user.email,
        goalId,
        title: "Revision session",
        kind: "revision",
        dueAt,
      });
      onShowToast("Revision session scheduled.");
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : "Could not add the session.");
    }
  };

  const runQuizGeneration = async (event: React.FormEvent) => {
    event.preventDefault();
    if (generating) return;
    if (types.length === 0) {
      onShowToast("Pick at least one question type.");
      return;
    }
    if (sourceType === "document" && !quizFileId) {
      onShowToast("Choose a Study file.");
      return;
    }
    if (sourceType !== "document" && !quizSource.trim()) {
      onShowToast(sourceType === "subject" ? "Enter a subject." : "Enter a topic.");
      return;
    }
    setGenerating(true);
    setQuizError(null);
    try {
      const response = await generateQuiz({
        ownerEmail: user.email,
        sourceType,
        topic: sourceType === "document" ? quizSource.trim() || undefined : quizSource.trim(),
        subject: sourceType === "subject" ? quizSource.trim() : undefined,
        fileId: sourceType === "document" ? quizFileId : undefined,
        difficulty,
        count,
        questionTypes: types,
      });
      if (!response.ok) {
        setQuizError({ code: response.code, message: response.error });
        return;
      }
      setActiveQuiz({
        id: response.quizId,
        title: response.title,
        questions: response.questions,
      });
      setAnswers(response.questions.map(() => ""));
      setResult(null);
      onShowToast("Quiz generated.");
    } catch (error) {
      setQuizError({
        code: "client_error",
        message: error instanceof Error ? error.message : "Quiz generation failed.",
      });
    } finally {
      setGenerating(false);
    }
  };

  const submitAnswers = async () => {
    if (!activeQuiz || submitting) return;
    setSubmitting(true);
    try {
      const graded = await submitQuiz({
        quizId: activeQuiz.id,
        ownerEmail: user.email,
        answers,
      });
      setResult({ score: graded.score, total: graded.total, answers: graded.answers });
      onShowToast(`Score: ${graded.score}/${graded.total}`);
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : "The quiz could not be scored.");
    } finally {
      setSubmitting(false);
    }
  };

  const retake = (quiz: StudyQuizRow) => {
    setActiveQuiz({ id: quiz._id, title: quiz.title, questions: quiz.questions });
    setAnswers(quiz.questions.map(() => ""));
    setResult(null);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 flex flex-col gap-gutter-lg">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-gutter-sm">
        {[
          { label: "Study goals", value: String(goals.length), icon: "flag" },
          { label: "Completed topics", value: String(completed), icon: "task_alt" },
          { label: "Pending topics", value: String(pending), icon: "pending_actions" },
          {
            label: "Next deadline",
            value: nextDeadline ? formatDay(nextDeadline) : "None",
            icon: "event",
          },
          {
            label: "Quiz average",
            value: quizAverage === null ? "—" : `${quizAverage}%`,
            icon: "insights",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-xs"
          >
            <Icon name={stat.icon} size={18} className="text-dark-secondary" />
            <span className="font-title text-title-md text-dark-on-surface">{stat.value}</span>
            <span className="font-label text-label-sm text-dark-on-surface-variant">{stat.label}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg items-start">
        {/* Planner */}
        <section className="rounded-2xl bg-dark-surface-container clay-card p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <Icon name="event_note" size={20} className="text-dark-secondary" />
            <h2 className="font-title text-title-md text-dark-on-surface">Study planner</h2>
          </div>

          <form onSubmit={addGoal} className="flex flex-col gap-gutter-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <input
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="Subject (e.g. Physics)"
                aria-label="Goal subject"
                className="rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none"
              />
              <input
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                placeholder="Topic (e.g. Optics)"
                aria-label="Goal topic"
                className="rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <input
                type="date"
                value={goalDate}
                onChange={(event) => setGoalDate(event.target.value)}
                aria-label="Goal deadline"
                className="rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingGoal}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md disabled:opacity-60"
              >
                <Icon name="add" size={16} />
                Add goal
              </button>
            </div>
          </form>

          {goals.length === 0 ? (
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              No goals yet. Add a subject and topic to start tracking progress.
            </p>
          ) : (
            <div className="flex flex-col gap-gutter-sm">
              {goals.map((goal) => {
                const goalTasks = tasks.filter((task) => task.goalId === goal._id);
                return (
                  <article
                    key={goal._id}
                    className="rounded-xl bg-dark-surface-container-lowest clay-inset p-gutter-md flex flex-col gap-gutter-sm"
                  >
                    <div className="flex items-start gap-gutter-sm">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-title text-title-sm text-dark-on-surface">{goal.topic}</h3>
                        <p className="font-body text-body-sm text-dark-on-surface-variant">
                          {goal.subject} · due {formatDay(goal.deadline)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete the "${goal.topic}" goal and its tasks?`)) {
                            void deleteGoal({ goalId: goal._id, ownerEmail: user.email }).catch((error) =>
                              onShowToast(error instanceof Error ? error.message : "Could not delete the goal."),
                            );
                          }
                        }}
                        aria-label={`Delete ${goal.topic} goal`}
                        className="w-7 h-7 rounded-lg text-dark-on-surface-variant hover:bg-dark-error/20 hover:text-dark-error flex items-center justify-center"
                      >
                        <Icon name="delete" size={16} />
                      </button>
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      {goalTasks.map((task) => (
                        <label key={task._id} className="flex items-center gap-gutter-sm">
                          <input
                            type="checkbox"
                            checked={task.completed}
                            onChange={(event) =>
                              void toggleTask({
                                taskId: task._id,
                                ownerEmail: user.email,
                                completed: event.target.checked,
                              })
                            }
                            className="accent-dark-primary"
                          />
                          <span
                            className={`font-body text-body-sm ${
                              task.completed
                                ? "text-dark-on-surface-variant line-through"
                                : "text-dark-on-surface"
                            }`}
                          >
                            {task.title}
                            {task.dueAt ? ` · ${formatDay(task.dueAt)}` : ""}
                            {task.kind === "revision" ? " · revision" : ""}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <input
                        type="datetime-local"
                        value={revisionDate}
                        onChange={(event) => setRevisionDate(event.target.value)}
                        aria-label={`Revision date for ${goal.topic}`}
                        className="rounded-lg bg-dark-surface-container clay-inset px-gutter-sm py-1 font-body text-body-xs text-dark-on-surface focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void addRevision(goal._id)}
                        className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface"
                      >
                        <Icon name="schedule" size={14} />
                        Add revision
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Quiz generator */}
        <section className="rounded-2xl bg-dark-surface-container clay-card p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <Icon name="quiz" size={20} className="text-dark-secondary" />
            <h2 className="font-title text-title-md text-dark-on-surface">AI quiz generator</h2>
          </div>

          <form onSubmit={runQuizGeneration} className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap gap-gutter-xs">
              {(
                [
                  ["document", "Study file"],
                  ["subject", "Subject"],
                  ["topic", "Topic"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSourceType(value)}
                  className={`px-gutter-sm py-1 rounded-full font-label text-label-sm transition-colors ${
                    sourceType === value
                      ? "bg-dark-secondary-container text-dark-on-secondary-container clay-pill"
                      : "bg-dark-surface-container-high text-dark-on-surface-variant"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {sourceType === "document" ? (
              <select
                value={quizFileId}
                onChange={(event) => setQuizFileId(event.target.value)}
                aria-label="Quiz source document"
                className="rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface focus:outline-none"
              >
                <option value="">Choose a Study file…</option>
                {documents.map((file) => (
                  <option key={file._id} value={file._id}>
                    {file.fileName}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={quizSource}
                onChange={(event) => setQuizSource(event.target.value)}
                placeholder={sourceType === "subject" ? "Subject (e.g. Chemistry)" : "Topic (e.g. Linked lists)"}
                aria-label="Quiz topic"
                className="rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none"
              />
            )}

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <select
                value={difficulty}
                onChange={(event) => setDifficulty(event.target.value as typeof difficulty)}
                aria-label="Quiz difficulty"
                className="rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface focus:outline-none"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <label className="flex items-center gap-gutter-xs font-label text-label-sm text-dark-on-surface-variant">
                Questions
                <input
                  type="number"
                  min={3}
                  max={15}
                  value={count}
                  onChange={(event) => setCount(Number(event.target.value))}
                  className="w-16 rounded-lg bg-dark-surface-container-lowest clay-inset px-gutter-sm py-1 font-body text-body-sm text-dark-on-surface focus:outline-none"
                />
              </label>
              {(
                [
                  ["multiple-choice", "Multiple choice"],
                  ["true-false", "True/False"],
                  ["short-answer", "Short answer"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex items-center gap-gutter-xs font-label text-label-sm text-dark-on-surface-variant">
                  <input
                    type="checkbox"
                    checked={types.includes(value)}
                    onChange={(event) =>
                      setTypes((current) =>
                        event.target.checked
                          ? [...current, value]
                          : current.filter((type) => type !== value),
                      )
                    }
                    className="accent-dark-primary"
                  />
                  {label}
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={generating}
              className="self-start inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md disabled:opacity-60"
            >
              <Icon name="auto_awesome" size={17} />
              {generating ? "Generating…" : "Generate quiz"}
            </button>
          </form>

          {quizError && (
            <div className="rounded-xl border border-dark-error/40 bg-dark-error/10 p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-title text-title-sm text-dark-on-surface">
                {quizError.code === "missing_credentials" ? "Quiz AI needs configuration" : "Quiz generation failed"}
              </span>
              <p className="font-body text-body-sm text-dark-on-surface-variant">{quizError.message}</p>
            </div>
          )}

          {activeQuiz && (
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-title text-title-md text-dark-on-surface">{activeQuiz.title}</h3>
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuiz(null);
                    setResult(null);
                  }}
                  className="font-label text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface"
                >
                  Close
                </button>
              </div>

              {activeQuiz.questions.map((question, index) => {
                const graded = result?.answers.find((answer) => answer.questionIndex === index);
                return (
                  <fieldset
                    key={`${activeQuiz.id}-q-${index}`}
                    className={`rounded-xl p-gutter-md flex flex-col gap-gutter-xs ${
                      graded
                        ? graded.correct
                          ? "bg-online/10 border border-online/40"
                          : "bg-dark-error/10 border border-dark-error/40"
                        : "bg-dark-surface-container-lowest clay-inset"
                    }`}
                  >
                    <legend className="font-label text-label-sm text-dark-on-surface-variant">
                      Question {index + 1} · {question.type.replace("-", " ")}
                    </legend>
                    <p className="font-body text-body-md text-dark-on-surface">{question.prompt}</p>
                    {question.type === "short-answer" ? (
                      <input
                        value={answers[index] ?? ""}
                        onChange={(event) =>
                          setAnswers((current) =>
                            current.map((answer, answerIndex) =>
                              answerIndex === index ? event.target.value : answer,
                            ),
                          )
                        }
                        disabled={Boolean(result)}
                        placeholder="Your answer"
                        aria-label={`Answer for question ${index + 1}`}
                        className="rounded-lg bg-dark-surface-container clay-inset px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface focus:outline-none"
                      />
                    ) : (
                      <div className="flex flex-col gap-gutter-xs">
                        {(question.type === "true-false" ? ["True", "False"] : question.options).map(
                          (option) => (
                            <label key={option} className="flex items-center gap-gutter-sm font-body text-body-sm text-dark-on-surface">
                              <input
                                type="radio"
                                name={`${activeQuiz.id}-${index}`}
                                checked={(answers[index] ?? "") === option}
                                onChange={() =>
                                  setAnswers((current) =>
                                    current.map((answer, answerIndex) =>
                                      answerIndex === index ? option : answer,
                                    ),
                                  )
                                }
                                disabled={Boolean(result)}
                                className="accent-dark-primary"
                              />
                              {option}
                            </label>
                          ),
                        )}
                      </div>
                    )}
                    {graded && (
                      <div className="font-body text-body-sm text-dark-on-surface-variant flex flex-col gap-1">
                        <span>
                          {graded.correct ? "Correct." : `Correct answer: ${graded.correctAnswer}`}
                        </span>
                        <span>{graded.explanation}</span>
                      </div>
                    )}
                  </fieldset>
                );
              })}

              {result ? (
                <div className="rounded-xl bg-dark-surface-container-high clay-pill px-gutter-md py-gutter-sm flex items-center justify-between">
                  <span className="font-title text-title-md text-dark-on-surface">
                    Score: {result.score}/{result.total}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers(activeQuiz.questions.map(() => ""));
                      setResult(null);
                    }}
                    className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-dark-secondary hover:underline"
                  >
                    <Icon name="refresh" size={15} />
                    Try again
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void submitAnswers()}
                  disabled={submitting}
                  className="self-start inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md disabled:opacity-60"
                >
                  <Icon name="task_alt" size={17} />
                  {submitting ? "Scoring…" : "Submit answers"}
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* History */}
      <section className="rounded-2xl bg-dark-surface-container clay-card p-gutter-lg flex flex-col gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <Icon name="history" size={20} className="text-dark-secondary" />
          <h2 className="font-title text-title-md text-dark-on-surface">Quiz history</h2>
        </div>
        {history.length === 0 ? (
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            Completed quizzes will appear here with their scores.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
            {history.map((attempt) => {
              const quiz = quizzes.find((row) => row._id === attempt.quizId);
              return (
                <div
                  key={attempt._id}
                  className="rounded-xl bg-dark-surface-container-lowest clay-inset p-gutter-md flex items-center justify-between gap-gutter-sm"
                >
                  <div className="min-w-0">
                    <p className="font-title text-title-sm text-dark-on-surface truncate">
                      {quiz?.title ?? "Quiz"}
                    </p>
                    <p className="font-body text-body-sm text-dark-on-surface-variant">
                      {formatDay(attempt.createdAt)} · {attempt.score}/{attempt.total}
                    </p>
                  </div>
                  {quiz && (
                    <button
                      type="button"
                      onClick={() => retake(quiz)}
                      className="font-label text-label-sm text-dark-secondary hover:underline shrink-0"
                    >
                      Retake
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
