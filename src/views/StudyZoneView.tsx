import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AiTutorScreen } from '@/components/study/AiTutorScreen';
import { AnalyticsScreen } from '@/components/study/AnalyticsScreen';
import { BootSequenceScreen } from '@/components/study/BootSequenceScreen';
import { DashboardScreen } from '@/components/study/DashboardScreen';
import { EntryLaunchScreen } from '@/components/study/EntryLaunchScreen';

import { FocusSessionScreen } from '@/components/study/FocusSessionScreen';
import { LeaderboardScreen } from '@/components/study/LeaderboardScreen';
import { QuickQuizScreen } from '@/components/study/QuickQuizScreen';
import { QuizResultsScreen } from '@/components/study/QuizResultsScreen';
import { StudyFullscreenContext } from '@/components/study/WorkspaceShell';
import {
  BASE_MISSIONS,
  BASE_SUBJECTS,
  CURATED_QUIZ_BANKS,
  SUBJECT_OPTIONS,
  WEEKDAYS,
} from '@/components/study/studyData';
import type {
  ActiveQuizConfig,
  AppNotification,
  ChatMessage,
  FocusSessionLog,
  FocusTimerState,
  LeaderboardEntry,
  QuizQuestion,
  QuizResultSummary,
  ScreenId,
  StudyFileRecord,
  SubjectMastery,
  TutorMode,
  WeeklyTrendPoint,
} from '@/components/study/types';
import {
  ApiError,
  apiEnabled,
  studyAiTutorAvailable,
  study as studyApi,
} from '@/api/client';
import '@/components/study/study.css';

const STUDY_THEME_KEY = 'wryxhub-study-theme';
const STUDY_ENTERED_KEY = 'wryxhub-study-entered';
const FOCUS_SETTINGS_KEY = 'wryxhub-study-focus-settings';
const DEFAULT_FOCUS_SECS = 25 * 60;
const DEFAULT_BREAK_SECS = 15 * 60;
const FOCUS_MIN_SECS = 1;
const FOCUS_MAX_SECS = 3 * 60 * 60;
const BREAK_MIN_SECS = 1;
const BREAK_MAX_SECS = 60 * 60;

const TAB_TO_SCREEN: Record<string, ScreenId> = {
  entry: 'entry',
  overview: 'dashboard',
  boot: 'boot',
  tutor: 'tutor',
  quiz: 'quiz',
  results: 'results',
  analytics: 'analytics',
  leaderboard: 'leaderboard',
  focus: 'focus',
};

const SCREEN_TO_TAB: Record<ScreenId, string | null> = {
  entry: 'entry',
  boot: 'boot',
  dashboard: 'overview',
  tutor: 'tutor',
  quiz: 'quiz',
  results: 'results',
  analytics: 'analytics',
  leaderboard: 'leaderboard',
  focus: 'focus',
};

function hasEnteredStudy(): boolean {
  try {
    return window.localStorage.getItem(STUDY_ENTERED_KEY) === '1';
  } catch {
    return false;
  }
}

function markStudyEntered() {
  try {
    window.localStorage.setItem(STUDY_ENTERED_KEY, '1');
  } catch {
    // Storage can be unavailable; the session still works.
  }
}

function screenFromTab(tab: string | null, entered = false): ScreenId {
  if (!tab) return entered ? 'dashboard' : 'entry';
  return TAB_TO_SCREEN[tab] ?? (entered ? 'dashboard' : 'entry');
}

interface StudyZoneViewProps {
  userName: string;
  userAvatar?: string;
}

function buildCuratedQuiz(
  subject: string,
  difficulty: string,
  requestedCount: number
): ActiveQuizConfig {
  const bank = CURATED_QUIZ_BANKS[subject] ?? CURATED_QUIZ_BANKS[SUBJECT_OPTIONS[0]];
  const limit = Math.max(1, Math.min(requestedCount, bank.length));
  const questions: QuizQuestion[] = bank.slice(0, limit).map((base, index) => ({
    ...base,
    id: `${base.id}-${index}`,
  }));
  return {
    subject,
    difficulty,
    questionCount: questions.length,
    questions,
    source: 'curated',
  };
}

function buildWeakTopicQuiz(result: QuizResultSummary): ActiveQuizConfig {
  const bank = CURATED_QUIZ_BANKS[result.subject] ?? CURATED_QUIZ_BANKS[SUBJECT_OPTIONS[0]];
  const weakNames = new Set<string>();
  result.missedQuestions.forEach((missed) => weakNames.add(missed.subtopic));
  result.subtopics.forEach((subtopic) => {
    if (subtopic.accuracy < 80) weakNames.add(subtopic.name);
  });
  const weakPool =
    weakNames.size > 0 ? bank.filter((question) => weakNames.has(question.subtopic)) : [];
  const pool = weakPool.length > 0 ? weakPool : bank;
  const questions: QuizQuestion[] = pool.map((base, index) => ({
    ...base,
    id: `${base.id}-weak-${index}`,
  }));
  return {
    subject: result.subject,
    difficulty: result.difficulty,
    questionCount: questions.length,
    questions,
    source: 'curated',
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function mapStudyFile(value: unknown, index: number): StudyFileRecord {
  const row = asRecord(value);
  const rawId = row._id ?? row.id;
  return {
    id: typeof rawId === 'string' ? rawId : `study-file-${index}`,
    fileName:
      typeof row.fileName === 'string' && row.fileName.trim().length > 0
        ? row.fileName
        : 'Untitled file',
    contentType: typeof row.contentType === 'string' ? row.contentType : undefined,
    size: typeof row.size === 'number' ? row.size : undefined,
    category: typeof row.category === 'string' ? row.category : undefined,
    textStatus: typeof row.textStatus === 'string' ? row.textStatus : undefined,
    createdAt: typeof row.createdAt === 'number' ? row.createdAt : undefined,
    url: typeof row.url === 'string' ? row.url : null,
  };
}

function formatApiError(err: unknown, action: string): string {
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return 'The Study Zone API is not configured (VITE_API_BASE_URL).';
    }
    if (err.status === 501) {
      return `The Study Zone backend does not implement ${action} yet (501).`;
    }
    return err.message || `Request failed (${err.status}).`;
  }
  return err instanceof Error ? err.message : `Could not ${action}.`;
}

function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function clampDuration(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function durationSecsToLoggedMins(totalSecs: number): number {
  return Math.max(1, Math.ceil(Math.max(0, totalSecs) / 60));
}

function readFocusSettings(): { focusSecs: number; breakSecs: number } {
  try {
    const raw = window.localStorage.getItem(FOCUS_SETTINGS_KEY);
    if (!raw) {
      return { focusSecs: DEFAULT_FOCUS_SECS, breakSecs: DEFAULT_BREAK_SECS };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const rawFocusSecs =
      typeof parsed.focusSecs === 'number'
        ? parsed.focusSecs
        : typeof parsed.focusMins === 'number'
          ? parsed.focusMins * 60
          : DEFAULT_FOCUS_SECS;
    const rawBreakSecs =
      typeof parsed.breakSecs === 'number'
        ? parsed.breakSecs
        : typeof parsed.breakMins === 'number'
          ? parsed.breakMins * 60
          : DEFAULT_BREAK_SECS;
    return {
      focusSecs: clampDuration(rawFocusSecs, FOCUS_MIN_SECS, FOCUS_MAX_SECS),
      breakSecs: clampDuration(rawBreakSecs, BREAK_MIN_SECS, BREAK_MAX_SECS),
    };
  } catch {
    return { focusSecs: DEFAULT_FOCUS_SECS, breakSecs: DEFAULT_BREAK_SECS };
  }
}

function writeFocusSettings(focusSecs: number, breakSecs: number) {
  try {
    window.localStorage.setItem(
      FOCUS_SETTINGS_KEY,
      JSON.stringify({ focusSecs, breakSecs })
    );
  } catch {
    // The timer still works without persisted preferences.
  }
}

type LocalFocusTimerState = FocusTimerState & { completionSeq: number };

/**
 * Study Zone workspace for /zones/study.
 *
 * Uses the Stitch Study UI inside the existing WryxHub shell. It reuses only
 * the existing Study API client (src/api/client.ts) and keeps unsupported
 * features in clear empty or error states.
 */
export function StudyZoneView({ userName, userAvatar }: StudyZoneViewProps) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(STUDY_THEME_KEY);
      if (saved === 'light') return false;
      if (saved === 'dark') return true;
    } catch {
      // Storage can be unavailable; use the app theme below.
    }
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STUDY_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage quota errors.
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark((prev) => !prev);

  const zoneRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const exitFullscreen = useCallback(async () => {
    setIsFullscreen(false);
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // CSS full-screen state is already cleared.
      }
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      await exitFullscreen();
      return;
    }
    setIsFullscreen(true);
    const node = zoneRef.current;
    if (
      node &&
      !document.fullscreenElement &&
      typeof node.requestFullscreen === 'function'
    ) {
      try {
        await node.requestFullscreen();
      } catch {
        // Browser fullscreen can be blocked; the expanded workspace still works.
      }
    }
  }, [exitFullscreen, isFullscreen]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const node = zoneRef.current;
      if (document.fullscreenElement && node && document.fullscreenElement === node) {
        setIsFullscreen(true);
      } else if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isFullscreen && !event.defaultPrevented) {
        event.preventDefault();
        void exitFullscreen();
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [exitFullscreen, isFullscreen]);

  useEffect(
    () => () => {
      if (document.fullscreenElement?.classList.contains('study-zone')) {
        void document.exitFullscreen().catch(() => {});
      }
    },
    []
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const [screen, setScreen] = useState<ScreenId>(() =>
    screenFromTab(searchParams.get('tab'), hasEnteredStudy())
  );

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (!tab && hasEnteredStudy()) {
      setScreen('dashboard');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'overview');
          return next;
        },
        { replace: true }
      );
      return;
    }
    setScreen(screenFromTab(tab, hasEnteredStudy()));
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (screen !== 'entry') markStudyEntered();
  }, [screen]);

  const navigateStudy = (nextScreen: ScreenId, options?: { replace?: boolean }) => {
    setScreen(nextScreen);
    const tab = SCREEN_TO_TAB[nextScreen];
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab) next.set('tab', tab);
      else next.delete('tab');
      return next;
    }, options);
  };

  const [postBootDestination, setPostBootDestination] = useState<ScreenId>('dashboard');

  const handleLaunch = (destinationAfterBoot: ScreenId = 'dashboard') => {
    markStudyEntered();
    setPostBootDestination(destinationAfterBoot);
    navigateStudy('boot');
  };

  const [quizResults, setQuizResults] = useState<QuizResultSummary[]>([]);
  const [focusLogs, setFocusLogs] = useState<FocusSessionLog[]>([]);
  const [focusTimer, setFocusTimer] = useState<LocalFocusTimerState>(() => {
    const settings = readFocusSettings();
    return {
      presetSecs: settings.focusSecs,
      focusSecs: settings.focusSecs,
      breakSecs: settings.breakSecs,
      mode: 'focus',
      remainingSecs: settings.focusSecs,
      isRunning: false,
      currentTask: '',
      justCompleted: false,
      completedKind: null,
      completionSeq: 0,
    };
  });
  const focusLogSeqRef = useRef(0);
  const handledCompletionSeqRef = useRef(0);

  useEffect(() => {
    writeFocusSettings(focusTimer.focusSecs, focusTimer.breakSecs);
  }, [focusTimer.focusSecs, focusTimer.breakSecs]);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const notificationSeqRef = useRef(0);
  const pushNotification = useCallback(
    (title: string, detail: string, targetScreen?: ScreenId) => {
      notificationSeqRef.current += 1;
      const id = `ntf-${Date.now()}-${notificationSeqRef.current}`;
      setNotifications((prev) =>
        [
          {
            id,
            title,
            detail,
            time: 'Just now',
            unread: true,
            targetScreen,
          },
          ...prev,
        ].slice(0, 12)
      );
    },
    []
  );

  const recordFocusSession = (
    task: string,
    minutes: number,
    kind: 'focus' | 'break'
  ) => {
    focusLogSeqRef.current += 1;
    const log: FocusSessionLog = {
      id: `fs-${Date.now()}-${focusLogSeqRef.current}`,
      task: task.trim() || (kind === 'break' ? 'Short Break' : 'Focused Study Session'),
      minutes,
      completedAt: new Date().toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      }),
      kind,
      xpEarned: kind === 'focus' ? 50 : 0,
    };
    setFocusLogs((prev) => [log, ...prev]);
    if (kind === 'focus') {
      pushNotification('Focus session logged', `${minutes} min • +50 XP`, 'focus');
    }
  };

  useEffect(() => {
    if (!focusTimer.isRunning) return;
    const id = window.setInterval(() => {
      setFocusTimer((prev) => {
        if (!prev.isRunning) return prev;
        if (prev.remainingSecs <= 1) {
          const kind = prev.mode;
          return {
            ...prev,
            remainingSecs: 0,
            isRunning: false,
            justCompleted: true,
            completedKind: kind,
            completionSeq: prev.completionSeq + 1,
          };
        }
        return { ...prev, remainingSecs: prev.remainingSecs - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusTimer.isRunning]);

  useEffect(() => {
    if (!focusTimer.justCompleted || focusTimer.remainingSecs !== 0) return;
    if (
      focusTimer.completionSeq <= 0 ||
      handledCompletionSeqRef.current === focusTimer.completionSeq
    ) {
      return;
    }
    handledCompletionSeqRef.current = focusTimer.completionSeq;
    const kind = focusTimer.completedKind ?? focusTimer.mode;
    recordFocusSession(
      focusTimer.currentTask,
      durationSecsToLoggedMins(focusTimer.presetSecs),
      kind
    );
    // recordFocusSession uses latest handlers intentionally; only completionSeq triggers logging.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTimer]);

  const [tutorMessages, setTutorMessages] = useState<ChatMessage[]>([]);
  const [tutorMode, setTutorMode] = useState<TutorMode>('concept');
  const [pendingTutorPrompt, setPendingTutorPrompt] = useState<string | null>(null);

  const [activeQuiz, setActiveQuiz] = useState<ActiveQuizConfig>(() =>
    buildCuratedQuiz(SUBJECT_OPTIONS[0], 'Adaptive', 10)
  );
  const [isGeneratingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  const [files, setFiles] = useState<StudyFileRecord[]>([]);
  const [filesStatus, setFilesStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [filesError, setFilesError] = useState<string | null>(null);

  const loadFiles = async () => {
    setFilesStatus('loading');
    setFilesError(null);
    if (!apiEnabled) {
      setFiles([]);
      setFilesStatus('error');
      setFilesError('The Study Zone API is not configured (VITE_API_BASE_URL).');
      return;
    }
    try {
      const data = await studyApi.files('study');
      const list = Array.isArray(data.files) ? data.files : [];
      setFiles(list.map(mapStudyFile));
      setFilesStatus('ready');
    } catch (err: unknown) {
      setFiles([]);
      setFilesStatus('error');
      setFilesError(formatApiError(err, 'list study files'));
    }
  };

  // Load indexed study files only when the tutor needs them.
  useEffect(() => {
    if (screen === 'tutor' && filesStatus === 'idle') {
      void loadFiles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, filesStatus]);

  const askTutor = async (
    question: string,
    fileIds: string[],
    mode: TutorMode
  ): Promise<string> => {
    if (!apiEnabled) {
      throw new Error('The Study Zone API is not configured (VITE_API_BASE_URL).');
    }
    if (!studyAiTutorAvailable) {
      throw new Error(
        'The AI Tutor is not connected yet. Curated quizzes and focus sessions work offline.'
      );
    }
    try {
      const data = await studyApi.askTutor({
        question,
        fileIds: fileIds.length > 0 ? fileIds : undefined,
        mode,
      });
      const answer = typeof data.answer === 'string' ? data.answer.trim() : '';
      if (!answer) throw new Error('The AI Tutor returned an empty answer.');
      return answer;
    } catch (err: unknown) {
      throw new Error(formatApiError(err, 'the AI Tutor'));
    }
  };

  const subjectMastery = useMemo<SubjectMastery[]>(
    () =>
      BASE_SUBJECTS.map((base) => {
        const results = quizResults.filter(
          (result) =>
            (result.subject.split('—')[0]?.trim().toLowerCase() ?? '') ===
            base.subject.toLowerCase()
        );
        if (results.length === 0) return base;
        const accuracy = Math.round(
          results.reduce((sum, result) => sum + result.scorePercent, 0) / results.length
        );
        const label =
          accuracy >= 80
            ? `${base.subject} (Strong)`
            : accuracy >= 60
              ? `${base.subject} (Steady)`
              : `${base.subject} (Needs Practice)`;
        return { ...base, accuracy, label };
      }),
    [quizResults]
  );

  const weeklyTrend = useMemo<WeeklyTrendPoint[]>(() => {
    const barClasses = [
      'bg-[#9d4edd]/60',
      'bg-[#9d4edd]/70',
      'bg-[#9d4edd]/80',
      'bg-[#3b82f6]/80',
      'bg-[#3b82f6]/90',
      'bg-[#00f5d4]/85',
      'bg-[#00f5d4]',
    ];
    return WEEKDAYS.map((day, index) => {
      const dayResults = quizResults.filter((result) => {
        if (typeof result.completedAtMs !== 'number') return false;
        return weekdayIndex(new Date(result.completedAtMs)) === index;
      });
      const accuracy =
        dayResults.length > 0
          ? Math.round(
              dayResults.reduce((sum, result) => sum + result.scorePercent, 0) /
                dayResults.length
            )
          : 0;
      return { day, accuracy, barClass: barClasses[index] };
    });
  }, [quizResults]);

  const totalQuizzes = quizResults.length;
  const totalQuestionsAnswered = quizResults.reduce(
    (sum, result) => sum + result.answeredCount,
    0
  );
  const avgAccuracy =
    totalQuizzes > 0
      ? Math.round(
          quizResults.reduce((sum, result) => sum + result.scorePercent, 0) / totalQuizzes
        )
      : 0;
  const quizXp = quizResults.reduce((sum, result) => sum + result.xpEarned, 0);
  const todayFocusMinutes = focusLogs
    .filter((log) => log.kind !== 'break')
    .reduce((sum, log) => sum + log.minutes, 0);
  const focusXp = focusLogs.reduce(
    (sum, log) => sum + (log.kind === 'break' ? 0 : (log.xpEarned ?? 50)),
    0
  );
  const quizMinutes = Math.round(
    quizResults.reduce((sum, result) => sum + result.durationSeconds, 0) / 60
  );
  const todayStudyMinutes = todayFocusMinutes + quizMinutes;
  const weeklyStudyHours = Number((todayStudyMinutes / 60).toFixed(1));
  const overallProgress = Math.min(100, totalQuizzes * 15 + todayFocusMinutes);
  const streakDays =
    quizResults.length > 0 || focusLogs.some((log) => log.kind !== 'break') ? 1 : 0;

  const missions = BASE_MISSIONS.map((mission) => {
    if (mission.id === 'm-1') {
      return {
        ...mission,
        completed: quizResults.some((result) => (result.answeredCount ?? 0) > 0),
      };
    }
    if (mission.id === 'm-2') return { ...mission, completed: todayStudyMinutes >= 30 };
    if (mission.id === 'm-3') {
      return { ...mission, completed: quizResults.some((result) => result.scorePercent >= 70) };
    }
    return mission;
  });
  const allMissionsCompleted =
    missions.length > 0 && missions.every((mission) => mission.completed);
  const totalXp = quizXp + focusXp + (allMissionsCompleted ? 150 : 0);

  const lastQuizResult =
    quizResults.length > 0 ? quizResults[quizResults.length - 1] : null;
  const previousScorePercent =
    quizResults.length > 1 ? quizResults[quizResults.length - 2].scorePercent : null;
  const leaderboard: LeaderboardEntry[] = [];

  const completedMissionSignature = missions
    .filter((mission) => mission.completed)
    .map((mission) => mission.id)
    .join('|');
  const previousMissionSignatureRef = useRef(completedMissionSignature);
  useEffect(() => {
    if (completedMissionSignature === previousMissionSignatureRef.current) return;
    const previous = new Set(
      previousMissionSignatureRef.current.split('|').filter(Boolean)
    );
    const newlyCompleted = missions.filter(
      (mission) => mission.completed && !previous.has(mission.id)
    );
    previousMissionSignatureRef.current = completedMissionSignature;
    newlyCompleted.forEach((mission, index) => {
      const isLastNew = index === newlyCompleted.length - 1;
      const rewardSuffix = allMissionsCompleted && isLastNew ? ' • +150 XP bonus' : '';
      pushNotification('Mission complete', `${mission.label}${rewardSuffix}`, 'dashboard');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedMissionSignature]);

  const displayScreen: ScreenId = screen === 'results' && !lastQuizResult ? 'quiz' : screen;

  useEffect(() => {
    if (screen === 'results' && !lastQuizResult) {
      navigateStudy('quiz', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, lastQuizResult]);

  const handleAskTutor = (prompt: string) => {
    setPendingTutorPrompt(prompt);
    navigateStudy('tutor');
  };

  const handleStartQuiz = (
    subject: string,
    difficulty: string,
    count: number,
    useAi: boolean
  ) => {
    setQuizError(null);
    if (useAi) {
      setQuizError(
        'AI quiz generation is not connected to the Study Zone backend yet. Choose a curated subject to keep practising.'
      );
      return;
    }
    setActiveQuiz(buildCuratedQuiz(subject, difficulty, count));
    navigateStudy('quiz');
  };

  const handleFinishQuiz = (result: QuizResultSummary) => {
    setQuizResults((prev) => [...prev, result]);
    pushNotification(
      'Quiz complete',
      `${result.scorePercent}% accuracy • +${result.xpEarned} XP`,
      'results'
    );
    navigateStudy('results');
  };

  const handleRetakeQuiz = () => {
    if (!lastQuizResult) return;
    setQuizError(null);
    setActiveQuiz(buildWeakTopicQuiz(lastQuizResult));
    navigateStudy('quiz');
  };

  const handleToggleFocusTimer = () => {
    setFocusTimer((prev) => {
      const total = prev.presetSecs;
      const startingFresh = prev.justCompleted || prev.remainingSecs <= 0;
      return {
        ...prev,
        remainingSecs: startingFresh ? total : prev.remainingSecs,
        isRunning: !prev.isRunning,
        justCompleted: false,
        completedKind: null,
      };
    });
  };

  const handleResetFocusTimer = () => {
    setFocusTimer((prev) => ({
      ...prev,
      isRunning: false,
      remainingSecs: prev.presetSecs,
      justCompleted: false,
      completedKind: null,
    }));
  };

  const handleSelectFocusPreset = (totalSecs: number, mode: 'focus' | 'break') => {
    const safeSecs =
      mode === 'break'
        ? clampDuration(totalSecs, BREAK_MIN_SECS, BREAK_MAX_SECS)
        : clampDuration(totalSecs, FOCUS_MIN_SECS, FOCUS_MAX_SECS);
    setFocusTimer((prev) => ({
      ...prev,
      focusSecs: mode === 'focus' ? safeSecs : prev.focusSecs,
      breakSecs: mode === 'break' ? safeSecs : prev.breakSecs,
      mode,
      presetSecs: safeSecs,
      remainingSecs: safeSecs,
      isRunning: false,
      justCompleted: false,
      completedKind: null,
    }));
  };

  const handleApplyFocusDurations = (focusSecs: number, breakSecs: number) => {
    const safeFocusSecs = clampDuration(focusSecs, FOCUS_MIN_SECS, FOCUS_MAX_SECS);
    const safeBreakSecs = clampDuration(breakSecs, BREAK_MIN_SECS, BREAK_MAX_SECS);
    setFocusTimer((prev) => ({
      ...prev,
      focusSecs: safeFocusSecs,
      breakSecs: safeBreakSecs,
      mode: 'focus',
      presetSecs: safeFocusSecs,
      remainingSecs: safeFocusSecs,
      isRunning: false,
      justCompleted: false,
      completedKind: null,
    }));
  };

  const handleChangeFocusTask = (task: string) => {
    setFocusTimer((prev) => ({ ...prev, currentTask: task }));
  };

  const handleCompleteFocusEarly = () => {
    const total = focusTimer.presetSecs;
    if (focusTimer.remainingSecs >= total) return;
    const kind = focusTimer.mode;
    const elapsedSecs = Math.max(0, total - focusTimer.remainingSecs);
    const minutes = durationSecsToLoggedMins(elapsedSecs);
    recordFocusSession(focusTimer.currentTask, minutes, kind);
    setFocusTimer((prev) => ({
      ...prev,
      isRunning: false,
      remainingSecs: prev.presetSecs,
      justCompleted: true,
      completedKind: kind,
    }));
  };

  const handleMarkNotificationsRead = () => {
    setNotifications((prev) => prev.map((notification) => ({ ...notification, unread: false })));
  };

  return (
    <StudyFullscreenContext.Provider
      value={{ isFullscreen, onToggleFullscreen: toggleFullscreen }}
    >
      <div
        ref={zoneRef}
        className={`study-zone ${
          isDark ? 'study-theme-dark' : 'study-theme-light'
        } ${
          isFullscreen
            ? 'study-fullscreen fixed inset-0 z-[80] h-screen w-screen rounded-none'
            : 'flex-1 min-h-0 min-w-0 lg:col-span-2 rounded-2xl'
        } flex flex-col overflow-hidden`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={displayScreen}
            className="flex-1 min-h-0 h-full flex flex-col"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            {displayScreen === 'entry' ? (
              <div className="flex-1 min-h-0 overflow-y-auto">
                <EntryLaunchScreen
                  isDark={isDark}
                  onToggleTheme={toggleTheme}
                  onLaunch={handleLaunch}
                  aiAvailable={studyAiTutorAvailable}
                />
              </div>
            ) : null}

            {displayScreen === 'boot' ? (
              <div className="flex-1 min-h-0 overflow-y-auto">
                <BootSequenceScreen
                  destination={postBootDestination}
                  onComplete={() => navigateStudy(postBootDestination, { replace: true })}
                />
              </div>
            ) : null}

            {displayScreen === 'dashboard' ? (
              <DashboardScreen
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onNavigate={navigateStudy}
                onAskTutorFromDashboard={handleAskTutor}
                onStartQuiz={handleStartQuiz}
                isGeneratingQuiz={isGeneratingQuiz}
                tutorAvailable={studyAiTutorAvailable}
                missions={missions}
                userName={userName}
                userAvatar={userAvatar}
                todayStudyMinutes={todayStudyMinutes}
                todayFocusMinutes={todayFocusMinutes}
                focusSecs={focusTimer.focusSecs}
                breakSecs={focusTimer.breakSecs}
                quizzesCompletedToday={totalQuizzes}
                totalQuizzes={totalQuizzes}
                avgAccuracy={avgAccuracy}
                streakDays={streakDays}
                overallProgress={overallProgress}
                totalXp={totalXp}
                lastQuizResult={lastQuizResult}
                subjectMastery={subjectMastery}
                leaderboard={leaderboard}
                notifications={notifications}
                onMarkNotificationsRead={handleMarkNotificationsRead}
              />
            ) : null}

            {displayScreen === 'tutor' ? (
              <AiTutorScreen
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onNavigate={navigateStudy}
                missions={missions}
                userName={userName}
                userAvatar={userAvatar}
                messages={tutorMessages}
                onUpdateMessages={setTutorMessages}
                tutorMode={tutorMode}
                onChangeTutorMode={setTutorMode}
                pendingPrompt={pendingTutorPrompt}
                onClearPendingPrompt={() => setPendingTutorPrompt(null)}
                onStartTopicQuiz={(subject) =>
                  handleStartQuiz(subject, 'Adaptive', 5, false)
                }
                fallbackSubject={activeQuiz.subject}
                tutorAvailable={studyAiTutorAvailable}
                files={files}
                filesStatus={filesStatus}
                filesError={filesError}
                onRefreshFiles={() => void loadFiles()}
                onAskTutor={askTutor}
              />
            ) : null}

            {displayScreen === 'quiz' ? (
              <QuickQuizScreen
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onNavigate={navigateStudy}
                missions={missions}
                quizConfig={activeQuiz}
                onStartQuiz={handleStartQuiz}
                isGeneratingQuiz={isGeneratingQuiz}
                quizError={quizError}
                onFinishQuiz={handleFinishQuiz}
              />
            ) : null}

            {displayScreen === 'results' && lastQuizResult ? (
              <QuizResultsScreen
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onNavigate={navigateStudy}
                missions={missions}
                userName={userName}
                result={lastQuizResult}
                previousScorePercent={previousScorePercent}
                tutorAvailable={studyAiTutorAvailable}
                onReviewMissedWithTutor={handleAskTutor}
                onRetakeQuiz={handleRetakeQuiz}
              />
            ) : null}

            {displayScreen === 'analytics' ? (
              <AnalyticsScreen
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onNavigate={navigateStudy}
                missions={missions}
                avgAccuracy={avgAccuracy}
                totalQuizzes={totalQuizzes}
                totalQuestionsAnswered={totalQuestionsAnswered}
                weeklyStudyHours={weeklyStudyHours}
                subjectMastery={subjectMastery}
                weeklyTrend={weeklyTrend}
              />
            ) : null}

            {displayScreen === 'leaderboard' ? (
              <LeaderboardScreen
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onNavigate={navigateStudy}
                missions={missions}
                leaderboard={leaderboard}
                userName={userName}
                totalXp={totalXp}
                avgAccuracy={avgAccuracy}
                totalQuizzes={totalQuizzes}
              />
            ) : null}

            {displayScreen === 'focus' ? (
              <FocusSessionScreen
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onNavigate={navigateStudy}
                missions={missions}
                todayFocusMinutes={todayFocusMinutes}
                focusLogs={focusLogs}
                timer={focusTimer}
                onToggleRun={handleToggleFocusTimer}
                onReset={handleResetFocusTimer}
                onSelectPreset={handleSelectFocusPreset}
                onApplyDurations={handleApplyFocusDurations}
                onChangeTask={handleChangeFocusTask}
                onCompleteEarly={handleCompleteFocusEarly}
              />
            ) : null}
          </motion.div>
        </AnimatePresence>

        {isFullscreen && (displayScreen === 'entry' || displayScreen === 'boot') ? (
          <button
            type="button"
            onClick={() => void exitFullscreen()}
            className="absolute bottom-4 right-4 z-[95] inline-flex items-center gap-2 rounded-[8px] border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/35 bg-light-surface-container-lowest/95 [.study-theme-dark_&]:bg-[#0d121c]/95 px-3 py-2 text-[0.75rem] font-semibold text-light-primary [.study-theme-dark_&]:text-[#00f5d4] shadow-lg backdrop-blur-md hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              fullscreen_exit
            </span>
            <span>Exit Fullscreen</span>
            <kbd className="ml-0.5 rounded-[4px] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.12] px-1.5 py-0.5 font-v4-mono text-[0.62rem] uppercase leading-none tracking-[0.08em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
              Esc
            </kbd>
          </button>
        ) : null}
      </div>
    </StudyFullscreenContext.Provider>
  );
}
