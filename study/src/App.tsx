import { useCallback, useEffect, useState } from 'react';
import { AiTutorScreen } from './components/AiTutorScreen';
import { AnalyticsScreen } from './components/AnalyticsScreen';
import { BootSequenceScreen } from './components/BootSequenceScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { EntryLaunchScreen } from './components/EntryLaunchScreen';
import { FocusSessionScreen } from './components/FocusSessionScreen';
import { LeaderboardScreen } from './components/LeaderboardScreen';
import { QuickQuizScreen } from './components/QuickQuizScreen';
import { QuizResultsScreen } from './components/QuizResultsScreen';
import {
  CURATED_QUIZ_BANKS,
  INITIAL_FOCUS_LOGS,
  INITIAL_LEADERBOARD,
  INITIAL_MISSIONS,
  INITIAL_NOTIFICATIONS,
  INITIAL_QUIZ_RESULT,
  INITIAL_SUBJECT_MASTERY,
  INITIAL_TUTOR_MESSAGES,
  SUBJECT_OPTIONS,
} from './data/studyData';
import {
  ActiveQuizConfig,
  AppNotification,
  ChatMessage,
  FocusSessionLog,
  LeaderboardEntry,
  MissionTask,
  QuizQuestion,
  QuizResultSummary,
  ScreenId,
  SubjectMastery,
  TutorMode,
} from './types';

function buildCuratedQuiz(
  subject: string,
  difficulty: string,
  requestedCount: number,
): ActiveQuizConfig {
  const bank = CURATED_QUIZ_BANKS[subject] ?? CURATED_QUIZ_BANKS[SUBJECT_OPTIONS[0]];
  const questions: QuizQuestion[] = [];
  for (let i = 0; i < requestedCount; i++) {
    const base = bank[i % bank.length];
    questions.push({
      ...base,
      id: `${base.id}-${i}`,
    });
  }
  return {
    subject,
    difficulty,
    questionCount: requestedCount,
    questions,
    source: 'curated',
  };
}

const SCREEN_TO_PATH: Record<ScreenId, string> = {
  entry: '/',
  boot: '/boot',
  dashboard: '/overview',
  tutor: '/tutor',
  quiz: '/quiz',
  results: '/results',
  analytics: '/analytics',
  leaderboard: '/leaderboard',
  focus: '/focus',
};

const PATH_TO_SCREEN: Record<string, ScreenId> = {
  '/': 'entry',
  '/boot': 'boot',
  '/overview': 'dashboard',
  '/dashboard': 'dashboard',
  '/tutor': 'tutor',
  '/quiz': 'quiz',
  '/results': 'results',
  '/analytics': 'analytics',
  '/leaderboard': 'leaderboard',
  '/focus': 'focus',
};

function getScreenFromPath(pathname: string): ScreenId {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_SCREEN[normalized] ?? 'entry';
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('wryxhub-theme');
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [screen, setScreen] = useState<ScreenId>(() =>
    getScreenFromPath(window.location.pathname),
  );
  const [postBootDestination, setPostBootDestination] = useState<ScreenId>('dashboard');

  const navigateTo = useCallback((nextScreen: ScreenId, replace = false) => {
    setScreen(nextScreen);
    const targetPath = SCREEN_TO_PATH[nextScreen] ?? '/';
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState({ screen: nextScreen }, '', targetPath);
      } else {
        window.history.pushState({ screen: nextScreen }, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setScreen(getScreenFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Shared user progress & workspace state
  const [missions, setMissions] = useState<MissionTask[]>(INITIAL_MISSIONS);
  const [todayStudyMinutes, setTodayStudyMinutes] = useState(165); // 2h 45m
  const [todayFocusMinutes, setTodayFocusMinutes] = useState(100); // 1h 40m
  const [quizzesCompletedToday, setQuizzesCompletedToday] = useState(4);
  const [totalQuizzes, setTotalQuizzes] = useState(18);
  const [totalQuestionsAnswered, setTotalQuestionsAnswered] = useState(180);
  const [weeklyStudyHours, setWeeklyStudyHours] = useState(14.5);
  const [streakDays] = useState(14);
  const [overallProgress, setOverallProgress] = useState(78);

  const [subjectMastery, setSubjectMastery] = useState<SubjectMastery[]>(
    INITIAL_SUBJECT_MASTERY,
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(INITIAL_LEADERBOARD);
  const [focusLogs, setFocusLogs] = useState<FocusSessionLog[]>(INITIAL_FOCUS_LOGS);
  const [notifications, setNotifications] = useState<AppNotification[]>(
    INITIAL_NOTIFICATIONS,
  );

  // AI Tutor state
  const [tutorMessages, setTutorMessages] = useState<ChatMessage[]>(
    INITIAL_TUTOR_MESSAGES,
  );
  const [tutorMode, setTutorMode] = useState<TutorMode>('concept');
  const [pendingTutorPrompt, setPendingTutorPrompt] = useState<string | null>(null);

  // Quick Quiz & Results state
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuizConfig>(() =>
    buildCuratedQuiz('Physics — Electromagnetism', 'Adaptive', 10),
  );
  const [lastQuizResult, setLastQuizResult] =
    useState<QuizResultSummary>(INITIAL_QUIZ_RESULT);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('wryxhub-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage quota
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark((d) => !d);

  const avgAccuracy = Math.round(
    subjectMastery.reduce((acc, s) => acc + s.accuracy, 0) /
      Math.max(1, subjectMastery.length),
  );

  const awardElenaXp = useCallback((xp: number) => {
    setLeaderboard((prev) => {
      const updated = prev.map((entry) =>
        entry.isCurrentUser
          ? { ...entry, points: entry.points + xp }
          : entry,
      );
      return [...updated].sort((a, b) => b.points - a.points);
    });
  }, []);

  const handleLaunch = (destination: ScreenId = 'dashboard') => {
    setPostBootDestination(destination);
    navigateTo('boot');
  };

  const handleAskTutor = (prompt: string) => {
    setPendingTutorPrompt(prompt);
    navigateTo('tutor');
  };

  const handleStartQuiz = async (
    subject: string,
    difficulty: string,
    count: number,
    useAi: boolean,
  ) => {
    setQuizError(null);
    if (!useAi) {
      setActiveQuiz(buildCuratedQuiz(subject, difficulty, count));
      navigateTo('quiz');
      return;
    }

    setIsGeneratingQuiz(true);
    try {
      const res = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, difficulty, count }),
      });

      if (!res.ok) {
        let message = `Failed to generate AI quiz (${res.status})`;
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // ignore
        }
        throw new Error(message);
      }

      const data = (await res.json()) as {
        questions?: Array<{
          subtopic: string;
          question: string;
          options: string[];
          correctIndex: number;
          hint: string;
          explanation: string;
        }>;
      };

      if (!data.questions || data.questions.length === 0) {
        throw new Error('AI returned an empty question set.');
      }

      const mapped: QuizQuestion[] = data.questions.map((q, idx) => ({
        id: `ai-q-${Date.now()}-${idx}`,
        subtopic: q.subtopic || 'Core Concept',
        question: q.question,
        options: Array.isArray(q.options) && q.options.length === 4 ? q.options : ['A', 'B', 'C', 'D'],
        correctIndex:
          typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3
            ? q.correctIndex
            : 0,
        hint: q.hint || 'Break the problem down into fundamental principles.',
        explanation: q.explanation || '',
      }));

      setActiveQuiz({
        subject,
        difficulty,
        questionCount: mapped.length,
        questions: mapped,
        source: 'ai',
      });
      navigateTo('quiz');
    } catch (err: unknown) {
      setQuizError(err instanceof Error ? err.message : 'Unable to generate AI quiz.');
      navigateTo('quiz');
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleFinishQuiz = (result: QuizResultSummary) => {
    setLastQuizResult(result);
    setQuizzesCompletedToday((c) => c + 1);
    setTotalQuizzes((c) => c + 1);
    setTotalQuestionsAnswered((q) => q + result.totalCount);
    setTodayStudyMinutes((m) => m + Math.max(1, Math.round(result.durationSeconds / 60)));
    setOverallProgress((p) => Math.min(100, p + 1));

    const subjectKey = result.subject.split('—')[0]?.trim() || 'Physics';
    setSubjectMastery((prev) =>
      prev.map((item) => {
        if (item.subject !== subjectKey) return item;
        const blended = Math.round(item.accuracy * 0.7 + result.scorePercent * 0.3);
        return { ...item, accuracy: blended };
      }),
    );

    if (result.scorePercent >= 70) {
      setMissions((prev) =>
        prev.map((m) => (m.id === 'm-3' ? { ...m, completed: true } : m)),
      );
    }

    awardElenaXp(result.xpEarned);
    navigateTo('results');
  };

  const handleCompleteFocusSession = useCallback(
    (task: string, minutes: number) => {
      setFocusLogs((prev) => [
        {
          id: `fs-${Date.now()}`,
          task,
          minutes,
          completedAt: 'Just now',
        },
        ...prev,
      ]);
      setTodayFocusMinutes((m) => m + minutes);
      setTodayStudyMinutes((m) => m + minutes);
      setWeeklyStudyHours((h) => Number((h + minutes / 60).toFixed(1)));
      awardElenaXp(50);
    },
    [awardElenaXp],
  );

  const handleMarkNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  if (screen === 'entry') {
    return (
      <EntryLaunchScreen
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onLaunch={handleLaunch}
      />
    );
  }

  if (screen === 'boot') {
    return (
      <BootSequenceScreen
        destination={postBootDestination}
        onComplete={() => navigateTo(postBootDestination, true)}
      />
    );
  }

  if (screen === 'tutor') {
    return (
      <AiTutorScreen
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onNavigate={navigateTo}
        missions={missions}
        messages={tutorMessages}
        onUpdateMessages={setTutorMessages}
        tutorMode={tutorMode}
        onChangeTutorMode={setTutorMode}
        pendingPrompt={pendingTutorPrompt}
        onClearPendingPrompt={() => setPendingTutorPrompt(null)}
        onStartTopicQuiz={() =>
          void handleStartQuiz('Physics — Electromagnetism', 'Adaptive', 10, false)
        }
      />
    );
  }

  if (screen === 'quiz') {
    return (
      <QuickQuizScreen
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onNavigate={navigateTo}
        missions={missions}
        quizConfig={activeQuiz}
        onStartQuiz={handleStartQuiz}
        isGeneratingQuiz={isGeneratingQuiz}
        quizError={quizError}
        onFinishQuiz={handleFinishQuiz}
      />
    );
  }

  if (screen === 'results') {
    return (
      <QuizResultsScreen
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onNavigate={navigateTo}
        missions={missions}
        result={lastQuizResult}
        onReviewMissedWithTutor={handleAskTutor}
        onRetakeQuiz={() =>
          void handleStartQuiz(
            lastQuizResult.subject,
            lastQuizResult.difficulty,
            lastQuizResult.totalCount,
            false,
          )
        }
      />
    );
  }

  if (screen === 'analytics') {
    return (
      <AnalyticsScreen
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onNavigate={navigateTo}
        missions={missions}
        avgAccuracy={avgAccuracy}
        totalQuizzes={totalQuizzes}
        totalQuestionsAnswered={totalQuestionsAnswered}
        weeklyStudyHours={weeklyStudyHours}
        subjectMastery={subjectMastery}
      />
    );
  }

  if (screen === 'leaderboard') {
    return (
      <LeaderboardScreen
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onNavigate={navigateTo}
        missions={missions}
        leaderboard={leaderboard}
      />
    );
  }

  if (screen === 'focus') {
    return (
      <FocusSessionScreen
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onNavigate={navigateTo}
        missions={missions}
        todayFocusMinutes={todayFocusMinutes}
        focusLogs={focusLogs}
        onCompleteFocusSession={handleCompleteFocusSession}
      />
    );
  }

  return (
    <DashboardScreen
      isDark={isDark}
      onToggleTheme={toggleTheme}
      onNavigate={navigateTo}
      onAskTutorFromDashboard={handleAskTutor}
      onStartQuiz={handleStartQuiz}
      isGeneratingQuiz={isGeneratingQuiz}
      missions={missions}
      todayStudyMinutes={todayStudyMinutes}
      todayFocusMinutes={todayFocusMinutes}
      quizzesCompletedToday={quizzesCompletedToday}
      totalQuizzes={totalQuizzes}
      avgAccuracy={avgAccuracy}
      streakDays={streakDays}
      overallProgress={overallProgress}
      lastQuizResult={lastQuizResult}
      subjectMastery={subjectMastery}
      leaderboard={leaderboard}
      notifications={notifications}
      onMarkNotificationsRead={handleMarkNotificationsRead}
    />
  );
}
