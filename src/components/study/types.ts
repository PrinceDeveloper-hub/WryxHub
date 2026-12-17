export type ScreenId =
  | 'entry'
  | 'boot'
  | 'dashboard'
  | 'tutor'
  | 'quiz'
  | 'results'
  | 'analytics'
  | 'leaderboard'
  | 'focus';

export type TutorMode = 'concept' | 'exam' | 'solver';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sourceLabel?: string;
  formulaBlock?: string;
  followUpText?: string;
  followUps?: string[];
  timestamp: string;
}

export interface QuizQuestion {
  id: string;
  subtopic: string;
  question: string;
  image?: string;
  imageAlt?: string;
  options: string[];
  correctIndex: number;
  hint: string;
  explanation: string;
}

export interface ActiveQuizConfig {
  subject: string;
  difficulty: string;
  questionCount: number;
  questions: QuizQuestion[];
  source: 'curated' | 'ai';
}

export interface QuizResultSummary {
  subject: string;
  difficulty: string;
  scorePercent: number;
  correctCount: number;
  answeredCount: number;
  totalCount: number;
  xpEarned: number;
  durationSeconds: number;
  completedAt: string;
  completedAtMs?: number;
  subtopics: Array<{
    name: string;
    accuracy: number;
    correct: number;
    total: number;
  }>;
  missedQuestions: Array<{
    questionNumber: number;
    question: string;
    userAnswer: string;
    correctAnswer: string;
    explanation: string;
    subtopic: string;
  }>;
}

export interface SubjectMastery {
  subject: string;
  label: string;
  accuracy: number;
  colorClass: string;
  textColorClass: string;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  avatar: string;
  points: number;
  streakDays: number;
  avgAccuracy: number;
  isCurrentUser?: boolean;
}

export interface FocusSessionLog {
  id: string;
  task: string;
  minutes: number;
  completedAt: string;
  kind?: 'focus' | 'break';
  xpEarned?: number;
}

export interface FocusTimerState {
  presetSecs: number;
  focusSecs: number;
  breakSecs: number;
  mode: 'focus' | 'break';
  remainingSecs: number;
  isRunning: boolean;
  currentTask: string;
  justCompleted: boolean;
  completedKind: 'focus' | 'break' | null;
}

export interface MissionTask {
  id: string;
  label: string;
  completed: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  unread: boolean;
  targetScreen?: ScreenId;
}

/** A study file returned by the existing GET /api/zones/study/files route. */
export interface StudyFileRecord {
  id: string;
  fileName: string;
  contentType?: string;
  size?: number;
  category?: string;
  textStatus?: string;
  createdAt?: number;
  url?: string | null;
}

export interface WeeklyTrendPoint {
  day: string;
  accuracy: number;
  barClass: string;
}
