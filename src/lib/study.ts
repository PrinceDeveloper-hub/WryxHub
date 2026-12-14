import { makeFunctionReference } from "convex/server";

/**
 * Study Zone client API.
 *
 * Function references are built by path, so the frontend does not import the
 * generated backend types. The browser only receives URLs and data, never the
 * AI key or storage credentials.
 */

export const STUDY_ZONE_SLUG = "study";
export const MAX_STUDY_FILE_BYTES = 15 * 1024 * 1024;

export const STUDY_CATEGORIES = [
  "Lecture Notes",
  "Assignments",
  "Question Papers",
  "Presentations",
  "Reference Books",
  "Other Resources",
] as const;

export type StudyCategory = (typeof STUDY_CATEGORIES)[number];

export type StudyFileRow = {
  _id: string;
  fileName: string;
  contentType: string;
  size: number;
  category: StudyCategory;
  uploaderName: string;
  uploaderEmail: string;
  uploaderAvatar?: string;
  textStatus?: "pending" | "ready" | "unsupported" | "failed";
  createdAt: number;
  url: string | null;
};

export type StudyCitation = {
  fileName: string;
  page?: number;
  snippet: string;
};

export type StudyTutorMessage = {
  _id: string;
  role: "user" | "assistant";
  content: string;
  citations?: StudyCitation[];
  createdAt: number;
};

export type StudyConversationRow = {
  _id: string;
  title: string;
  updatedAt: number;
};

export type StudyQuizQuestion = {
  type: "multiple-choice" | "true-false" | "short-answer";
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
};

export type StudyQuizRow = {
  _id: string;
  title: string;
  source: string;
  difficulty: "easy" | "medium" | "hard";
  questions: StudyQuizQuestion[];
  createdAt: number;
};

export type StudyAttemptRow = {
  _id: string;
  quizId: string;
  score: number;
  total: number;
  answers: {
    questionIndex: number;
    response: string;
    correct: boolean;
    correctAnswer: string;
    explanation: string;
  }[];
  createdAt: number;
};

export type StudyGoalRow = {
  _id: string;
  subject: string;
  topic: string;
  deadline: number;
  createdAt: number;
};

export type StudyTaskRow = {
  _id: string;
  goalId: string;
  title: string;
  kind: "topic" | "revision";
  dueAt?: number;
  completed: boolean;
  createdAt: number;
};

export type TutorActionResult =
  | {
      ok: true;
      conversationId: string;
      messageId: string;
      content: string;
      citations: StudyCitation[];
    }
  | { ok: false; code: string; error: string; conversationId?: string };

export type QuizActionResult =
  | { ok: true; quizId: string; title: string; questions: StudyQuizQuestion[] }
  | { ok: false; code: string; error: string };

export const hasConvexBackend = Boolean(import.meta.env.VITE_CONVEX_URL);

const ref = <T extends "query" | "mutation" | "action", A extends Record<string, unknown>, R>(
  _type: T,
  path: string,
) => makeFunctionReference<T, A, R>(path);

export const listStudyFilesRef = ref<"query", { zoneSlug: string }, StudyFileRow[]>(
  "query",
  "study:listStudyFiles",
);

export const generateStudyUploadUrlRef = ref<
  "mutation",
  { actorEmail: string },
  string
>("mutation", "study:generateStudyUploadUrl");

export const saveStudyFileRef = ref<
  "mutation",
  {
    actorEmail: string;
    actorName: string;
    actorAvatar?: string;
    storageId: string;
    fileName: string;
    contentType: string;
    category: StudyCategory;
  },
  string
>("mutation", "study:saveStudyFile");

export const deleteStudyFileRef = ref<
  "mutation",
  { fileId: string; actorEmail: string; actorRole: string },
  boolean
>("mutation", "study:deleteStudyFile");

export const askStudyTutorRef = ref<
  "action",
  {
    ownerEmail: string;
    conversationId?: string;
    message: string;
    fileId?: string;
    mode?: "chat" | "summary" | "notes" | "questions";
  },
  TutorActionResult
>("action", "studyAi:askStudyTutor");

export const listStudyConversationsRef = ref<
  "query",
  { ownerEmail: string },
  StudyConversationRow[]
>("query", "study:listStudyConversations");

export const getStudyConversationRef = ref<
  "query",
  { conversationId: string; ownerEmail: string },
  { conversation: StudyConversationRow; messages: StudyTutorMessage[] }
>("query", "study:getStudyConversation");

export const clearStudyConversationRef = ref<
  "mutation",
  { conversationId: string; ownerEmail: string },
  boolean
>("mutation", "study:clearStudyConversation");

export const studyPlannerDataRef = ref<
  "query",
  { ownerEmail: string },
  { goals: StudyGoalRow[]; tasks: StudyTaskRow[]; attempts: StudyAttemptRow[] }
>("query", "study:studyPlannerData");

export const createStudyGoalRef = ref<
  "mutation",
  { ownerEmail: string; subject: string; topic: string; deadline: number },
  string
>("mutation", "study:createStudyGoal");

export const createStudyTaskRef = ref<
  "mutation",
  {
    ownerEmail: string;
    goalId: string;
    title: string;
    kind: "topic" | "revision";
    dueAt?: number;
  },
  string
>("mutation", "study:createStudyTask");

export const setStudyTaskCompletedRef = ref<
  "mutation",
  { taskId: string; ownerEmail: string; completed: boolean },
  null
>("mutation", "study:setStudyTaskCompleted");

export const deleteStudyGoalRef = ref<
  "mutation",
  { goalId: string; ownerEmail: string },
  null
>("mutation", "study:deleteStudyGoal");

export const generateStudyQuizRef = ref<
  "action",
  {
    ownerEmail: string;
    sourceType: "document" | "subject" | "topic";
    topic?: string;
    subject?: string;
    fileId?: string;
    difficulty: "easy" | "medium" | "hard";
    count: number;
    questionTypes: ("multiple-choice" | "true-false" | "short-answer")[];
  },
  QuizActionResult
>("action", "studyAi:generateStudyQuiz");

export const submitStudyQuizRef = ref<
  "mutation",
  { quizId: string; ownerEmail: string; answers: string[] },
  {
    attemptId: string;
    score: number;
    total: number;
    answers: StudyAttemptRow["answers"];
  }
>("mutation", "study:submitStudyQuiz");

export const listStudyQuizzesRef = ref<
  "query",
  { ownerEmail: string },
  { quizzes: StudyQuizRow[]; attempts: StudyAttemptRow[] }
>("query", "study:listStudyQuizzes");

const ALLOWED_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "txt",
  "png",
  "jpg",
  "jpeg",
]);

export function fileExtension(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

export function validateStudyFile(file: File): string | null {
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_STUDY_FILE_BYTES) {
    return `${file.name} is larger than ${formatBytes(MAX_STUDY_FILE_BYTES)}.`;
  }
  if (!ALLOWED_EXTENSIONS.has(fileExtension(file.name))) {
    return `${file.name} is not a supported file type.`;
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatWhen(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDay(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function fileIcon(fileName: string): string {
  const ext = fileExtension(fileName);
  if (ext === "pdf") return "picture_as_pdf";
  if (ext === "png" || ext === "jpg" || ext === "jpeg") return "image";
  if (ext === "ppt" || ext === "pptx") return "slideshow";
  if (ext === "doc" || ext === "docx") return "description";
  if (ext === "txt") return "article";
  return "draft";
}
