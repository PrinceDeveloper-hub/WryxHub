import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";

/**
 * Study Zone backend.
 *
 * Identity: the app signs in locally, so every call carries the actor's email.
 * Ownership checks below compare that email, which matches the rest of
 * `convex/`. It is not a security boundary until a real identity provider is
 * connected; the AI key and file storage never reach the browser.
 */

const ZONE_SLUG = "study";
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_CHUNKS = 120;
const MAX_CHUNK_CHARS = 1400;
const MAX_MESSAGE_CHARS = 4000;
const AI_LIMIT_PER_HOUR = 40;

const categoryValidator = v.union(
  v.literal("Lecture Notes"),
  v.literal("Assignments"),
  v.literal("Question Papers"),
  v.literal("Presentations"),
  v.literal("Reference Books"),
  v.literal("Other Resources"),
);

const difficultyValidator = v.union(
  v.literal("easy"),
  v.literal("medium"),
  v.literal("hard"),
);

const questionValidator = v.object({
  type: v.union(
    v.literal("multiple-choice"),
    v.literal("true-false"),
    v.literal("short-answer"),
  ),
  prompt: v.string(),
  options: v.array(v.string()),
  answer: v.string(),
  explanation: v.string(),
});

const ALLOWED_CONTENT_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "image/png",
  "image/jpeg",
  "application/octet-stream",
]);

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

function cleanEmail(email: string): string {
  const value = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
    throw new Error("A signed-in account is required");
  }
  return value;
}

function cleanText(value: string, max: number, label: string): string {
  const text = value.trim();
  if (!text) throw new Error(`${label} cannot be empty`);
  if (text.length > max) throw new Error(`${label} is too long`);
  return text;
}

export function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Split extracted text into numbered chunks for retrieval. */
export function chunkPages(
  pages: { text: string; page?: number }[],
): { text: string; page?: number }[] {
  const chunks: { text: string; page?: number }[] = [];
  for (const entry of pages) {
    const text = entry.text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    for (let start = 0; start < text.length; start += MAX_CHUNK_CHARS) {
      chunks.push({
        text: text.slice(start, start + MAX_CHUNK_CHARS),
        page: entry.page,
      });
      if (chunks.length >= MAX_CHUNKS) return chunks;
    }
  }
  return chunks;
}

// ============ Files =================

export const generateStudyUploadUrl = mutation({
  args: { actorEmail: v.string() },
  handler: async (ctx, args) => {
    cleanEmail(args.actorEmail);
    return await ctx.storage.generateUploadUrl();
  },
});

export const saveStudyFile = mutation({
  args: {
    actorEmail: v.string(),
    actorName: v.string(),
    actorAvatar: v.optional(v.string()),
    storageId: v.id("_storage"),
    fileName: v.string(),
    contentType: v.string(),
    category: categoryValidator,
  },
  handler: async (ctx, args) => {
    const actorEmail = cleanEmail(args.actorEmail);
    const fileName = cleanText(args.fileName, 200, "File name");
    const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      throw new Error("That file type is not supported");
    }

    const claimedType = args.contentType.trim().toLowerCase();
    if (!ALLOWED_CONTENT_TYPES.has(claimedType)) {
      throw new Error("That file type is not supported");
    }

    const metadata = await ctx.db.system.get("_storage", args.storageId);
    if (!metadata) throw new Error("The uploaded file was not found");
    if (metadata.size <= 0) throw new Error("The file is empty");
    if (metadata.size > MAX_FILE_BYTES) {
      throw new Error("Files must be 15 MB or smaller");
    }
    const storedType = (metadata.contentType || claimedType).toLowerCase();
    if (!ALLOWED_CONTENT_TYPES.has(storedType)) {
      throw new Error("The file content type is not supported");
    }

    // Reject the same bytes from the same member twice, so a double click
    // cannot create two rows for one upload.
    if (metadata.sha256) {
      const recent = await ctx.db
        .query("studyFiles")
        .withIndex("by_uploader", (q) => q.eq("uploaderEmail", actorEmail))
        .order("desc")
        .take(30);
      if (recent.some((file) => file.sha256 === metadata.sha256)) {
        throw new Error("This file is already in the Study File Hub");
      }
    }

    const fileId = await ctx.db.insert("studyFiles", {
      zoneSlug: ZONE_SLUG,
      uploaderEmail: actorEmail,
      uploaderName: args.actorName.trim() || actorEmail,
      uploaderAvatar: args.actorAvatar,
      storageId: args.storageId,
      sha256: metadata.sha256,
      fileName,
      contentType: storedType,
      size: metadata.size,
      category: args.category,
      textStatus: "pending",
      createdAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, internal.studyExtract.extractFileText, { fileId });
    return fileId;
  },
});

export const listStudyFiles = query({
  args: { zoneSlug: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const zoneSlug = args.zoneSlug ?? ZONE_SLUG;
    const files = await ctx.db
      .query("studyFiles")
      .withIndex("by_zone_created", (q) => q.eq("zoneSlug", zoneSlug))
      .order("desc")
      .take(100);

    return await Promise.all(
      files.map(async (file) => ({
        ...file,
        url: await ctx.storage.getUrl(file.storageId),
      })),
    );
  },
});

export const deleteStudyFile = mutation({
  args: {
    fileId: v.id("studyFiles"),
    actorEmail: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    const actorEmail = cleanEmail(args.actorEmail);
    const file = await ctx.db.get(args.fileId);
    if (!file) throw new Error("File not found");
    if (file.uploaderEmail !== actorEmail && args.actorRole !== "admin") {
      throw new Error("Only the uploader or an admin can delete this file");
    }

    const chunks = await ctx.db
      .query("studyFileChunks")
      .withIndex("by_file", (q) => q.eq("fileId", file._id))
      .collect();
    for (const chunk of chunks) await ctx.db.delete(chunk._id);

    await ctx.storage.delete(file.storageId);
    await ctx.db.delete(file._id);
    return true;
  },
});

export const getFileForExtract = internalQuery({
  args: { fileId: v.id("studyFiles") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.fileId);
  },
});

export const replaceFileChunks = internalMutation({
  args: {
    fileId: v.id("studyFiles"),
    status: v.union(
      v.literal("ready"),
      v.literal("unsupported"),
      v.literal("failed"),
    ),
    chunks: v.array(
      v.object({ text: v.string(), page: v.optional(v.number()) }),
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("studyFileChunks")
      .withIndex("by_file", (q) => q.eq("fileId", args.fileId))
      .collect();
    for (const chunk of existing) await ctx.db.delete(chunk._id);

    for (let index = 0; index < args.chunks.length; index += 1) {
      await ctx.db.insert("studyFileChunks", {
        fileId: args.fileId,
        chunkIndex: index,
        text: args.chunks[index].text,
        page: args.chunks[index].page,
      });
    }

    await ctx.db.patch(args.fileId, { textStatus: args.status });
  },
});

export const aiDocumentContext = internalQuery({
  args: { fileId: v.id("studyFiles"), question: v.string(), limit: v.number() },
  handler: async (ctx, args) => {
    const file = await ctx.db.get(args.fileId);
    if (!file) return null;
    if (file.textStatus !== "ready") {
      return { file, chunks: [] as { text: string; page?: number }[] };
    }

    const chunks = await ctx.db
      .query("studyFileChunks")
      .withIndex("by_file", (q) => q.eq("fileId", args.fileId))
      .order("asc")
      .take(MAX_CHUNKS);

    const words = args.question
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 3);
    const scored = chunks.map((chunk) => {
      const text = chunk.text.toLowerCase();
      const score = words.reduce(
        (total, word) => total + (text.includes(word) ? 1 : 0),
        0,
      );
      return { chunk, score };
    });
    scored.sort((a, b) => b.score - a.score || a.chunk.chunkIndex - b.chunk.chunkIndex);

    const limit = Math.max(1, Math.min(args.limit, 20));
    return {
      file,
      chunks: scored.slice(0, limit).map(({ chunk }) => ({
        text: chunk.text,
        page: chunk.page,
      })),
    };
  },
});

// ============ Tutor conversations =================

export const listStudyConversations = query({
  args: { ownerEmail: v.string() },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    return await ctx.db
      .query("studyConversations")
      .withIndex("by_owner_updated", (q) => q.eq("ownerEmail", ownerEmail))
      .order("desc")
      .take(20);
  },
});

export const getStudyConversation = query({
  args: { conversationId: v.id("studyConversations"), ownerEmail: v.string() },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation || conversation.ownerEmail !== ownerEmail) {
      throw new Error("Conversation not found");
    }
    const messages = await ctx.db
      .query("studyMessages")
      .withIndex("by_conversation_created", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .order("asc")
      .take(200);
    return { conversation, messages };
  },
});

export const clearStudyConversation = mutation({
  args: { conversationId: v.id("studyConversations"), ownerEmail: v.string() },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation || conversation.ownerEmail !== ownerEmail) {
      throw new Error("Conversation not found");
    }
    const messages = await ctx.db
      .query("studyMessages")
      .withIndex("by_conversation_created", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .collect();
    for (const message of messages) await ctx.db.delete(message._id);
    await ctx.db.patch(conversation._id, { updatedAt: Date.now() });
    return true;
  },
});

export const deleteStudyConversation = mutation({
  args: { conversationId: v.id("studyConversations"), ownerEmail: v.string() },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation || conversation.ownerEmail !== ownerEmail) {
      throw new Error("Conversation not found");
    }
    const messages = await ctx.db
      .query("studyMessages")
      .withIndex("by_conversation_created", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .collect();
    for (const message of messages) await ctx.db.delete(message._id);
    await ctx.db.delete(args.conversationId);
  },
});

export const ensureStudyConversation = internalMutation({
  args: {
    ownerEmail: v.string(),
    conversationId: v.optional(v.id("studyConversations")),
  },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    if (args.conversationId) {
      const existing = await ctx.db.get(args.conversationId);
      if (existing && existing.ownerEmail === ownerEmail) return existing._id;
    }
    const now = Date.now();
    return await ctx.db.insert("studyConversations", {
      ownerEmail,
      zoneSlug: ZONE_SLUG,
      title: "New conversation",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const getTutorConversation = internalQuery({
  args: { conversationId: v.id("studyConversations"), ownerEmail: v.string() },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation || conversation.ownerEmail !== ownerEmail) {
      throw new Error("Conversation not found");
    }
    return await ctx.db
      .query("studyMessages")
      .withIndex("by_conversation_created", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .order("asc")
      .take(200);
  },
});

export const appendStudyMessage = internalMutation({
  args: {
    conversationId: v.id("studyConversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    citations: v.optional(
      v.array(
        v.object({
          fileName: v.string(),
          page: v.optional(v.number()),
          snippet: v.string(),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const content = args.content.trim();
    if (!content) throw new Error("Message cannot be empty");
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) throw new Error("Conversation not found");
    const now = Date.now();
    const messageId = await ctx.db.insert("studyMessages", {
      conversationId: args.conversationId,
      role: args.role,
      content: content.slice(0, 12000),
      citations: args.citations,
      createdAt: now,
    });

    const patch: Partial<Doc<"studyConversations">> = { updatedAt: now };
    if (conversation.title === "New conversation" && args.role === "user") {
      patch.title = content.slice(0, 60);
    }
    await ctx.db.patch(conversation._id, patch);
    return messageId;
  },
});

export const recordStudyAiUsage = internalMutation({
  args: {
    ownerEmail: v.string(),
    kind: v.union(v.literal("tutor"), v.literal("quiz")),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("studyAiUsage", {
      ownerEmail: cleanEmail(args.ownerEmail),
      kind: args.kind,
      createdAt: Date.now(),
    });
  },
});

export const studyAiUsageSince = internalQuery({
  args: {
    ownerEmail: v.string(),
    kind: v.union(v.literal("tutor"), v.literal("quiz")),
    since: v.number(),
  },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("studyAiUsage")
      .withIndex("by_owner_kind_created", (q) =>
        q.eq("ownerEmail", args.ownerEmail).eq("kind", args.kind).gte("createdAt", args.since),
      )
      .collect();
    return rows.length;
  },
});

export const STUDY_AI_LIMIT = AI_LIMIT_PER_HOUR;
export const STUDY_MAX_MESSAGE = MAX_MESSAGE_CHARS;

// ============ Quizzes =================

export function validateQuestions(
  raw: unknown,
): { type: "multiple-choice" | "true-false" | "short-answer"; prompt: string; options: string[]; answer: string; explanation: string }[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("The quiz has no questions");
  }
  return raw.slice(0, 20).map((item) => {
    const q = item as Record<string, unknown>;
    const type =
      q.type === "true-false" || q.type === "short-answer"
        ? q.type
        : "multiple-choice";
    const prompt = typeof q.prompt === "string" ? q.prompt.trim() : "";
    const answer = typeof q.answer === "string" ? q.answer.trim() : "";
    const explanation =
      typeof q.explanation === "string" ? q.explanation.trim() : "";
    let options = Array.isArray(q.options)
      ? q.options.map((option) => String(option).trim()).filter(Boolean)
      : [];
    if (type === "true-false") options = ["True", "False"];
    if (!prompt || !answer || !explanation) {
      throw new Error("The AI returned an incomplete question");
    }
    if (type === "multiple-choice" && options.length < 2) {
      throw new Error("A multiple choice question needs at least two options");
    }
    return {
      type,
      prompt: prompt.slice(0, 1000),
      options: options.slice(0, 6),
      answer: answer.slice(0, 500),
      explanation: explanation.slice(0, 1500),
    };
  });
}

/** Saves a validated quiz. Only the AI action writes here. */
export const saveStudyQuiz = internalMutation({
  args: {
    ownerEmail: v.string(),
    title: v.string(),
    source: v.string(),
    difficulty: difficultyValidator,
    questions: v.array(questionValidator),
  },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    if (args.questions.length === 0) throw new Error("The quiz has no questions");
    return await ctx.db.insert("studyQuizzes", {
      ownerEmail,
      title: cleanText(args.title, 120, "Quiz title"),
      source: cleanText(args.source, 200, "Quiz source"),
      difficulty: args.difficulty,
      questions: args.questions.map((question) => ({
        ...question,
        prompt: question.prompt.slice(0, 1000),
        answer: question.answer.slice(0, 500),
        explanation: question.explanation.slice(0, 1500),
        options: question.options.slice(0, 6),
      })),
      createdAt: Date.now(),
    });
  },
});

export const submitStudyQuiz = mutation({
  args: {
    quizId: v.id("studyQuizzes"),
    ownerEmail: v.string(),
    answers: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const quiz = await ctx.db.get(args.quizId);
    if (!quiz) throw new Error("Quiz not found");
    if (quiz.ownerEmail !== ownerEmail) {
      throw new Error("This quiz belongs to another account");
    }
    if (args.answers.length > quiz.questions.length) {
      throw new Error("Too many answers");
    }

    const graded = quiz.questions.map((question, index) => {
      const response = (args.answers[index] ?? "").slice(0, 500);
      const correct =
        normalizeAnswer(response) === normalizeAnswer(question.answer);
      return {
        questionIndex: index,
        response,
        correct,
        correctAnswer: question.answer,
        explanation: question.explanation,
      };
    });
    const score = graded.filter((answer) => answer.correct).length;

    const attemptId = await ctx.db.insert("studyQuizAttempts", {
      quizId: args.quizId,
      ownerEmail,
      score,
      total: quiz.questions.length,
      answers: graded,
      createdAt: Date.now(),
    });

    return { attemptId, score, total: quiz.questions.length, answers: graded };
  },
});

export const deleteStudyQuiz = mutation({
  args: { quizId: v.id("studyQuizzes"), ownerEmail: v.string() },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const quiz = await ctx.db.get(args.quizId);
    if (!quiz || quiz.ownerEmail !== ownerEmail) throw new Error("Quiz not found");
    const attempts = await ctx.db
      .query("studyQuizAttempts")
      .withIndex("by_quiz", (q) => q.eq("quizId", args.quizId))
      .collect();
    for (const attempt of attempts) await ctx.db.delete(attempt._id);
    await ctx.db.delete(args.quizId);
  },
});

export const listStudyQuizzes = query({
  args: { ownerEmail: v.string() },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const quizzes = await ctx.db
      .query("studyQuizzes")
      .withIndex("by_owner_created", (q) => q.eq("ownerEmail", ownerEmail))
      .order("desc")
      .take(20);
    const attempts = await ctx.db
      .query("studyQuizAttempts")
      .withIndex("by_owner_created", (q) => q.eq("ownerEmail", ownerEmail))
      .order("desc")
      .take(20);
    return { quizzes, attempts };
  },
});

// ============ Planner =================

export const createStudyGoal = mutation({
  args: {
    ownerEmail: v.string(),
    subject: v.string(),
    topic: v.string(),
    deadline: v.number(),
  },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const subject = cleanText(args.subject, 80, "Subject");
    const topic = cleanText(args.topic, 120, "Topic");
    if (!Number.isFinite(args.deadline) || args.deadline <= 0) {
      throw new Error("Choose a valid deadline");
    }
    const goalId = await ctx.db.insert("studyGoals", {
      ownerEmail,
      subject,
      topic,
      deadline: args.deadline,
      createdAt: Date.now(),
    });
    await ctx.db.insert("studyTasks", {
      goalId,
      ownerEmail,
      title: topic,
      kind: "topic",
      dueAt: args.deadline,
      completed: false,
      createdAt: Date.now(),
    });
    return goalId;
  },
});

export const createStudyTask = mutation({
  args: {
    ownerEmail: v.string(),
    goalId: v.id("studyGoals"),
    title: v.string(),
    kind: v.union(v.literal("topic"), v.literal("revision")),
    dueAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const goal = await ctx.db.get(args.goalId);
    if (!goal || goal.ownerEmail !== ownerEmail) throw new Error("Goal not found");
    const title = cleanText(args.title, 120, "Task title");
    if (args.dueAt !== undefined && (!Number.isFinite(args.dueAt) || args.dueAt <= 0)) {
      throw new Error("Choose a valid due date");
    }
    return await ctx.db.insert("studyTasks", {
      goalId: args.goalId,
      ownerEmail,
      title,
      kind: args.kind,
      dueAt: args.dueAt,
      completed: false,
      createdAt: Date.now(),
    });
  },
});

export const setStudyTaskCompleted = mutation({
  args: {
    taskId: v.id("studyTasks"),
    ownerEmail: v.string(),
    completed: v.boolean(),
  },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const task = await ctx.db.get(args.taskId);
    if (!task || task.ownerEmail !== ownerEmail) throw new Error("Task not found");
    await ctx.db.patch(args.taskId, {
      completed: args.completed,
      completedAt: args.completed ? Date.now() : undefined,
    });
  },
});

export const deleteStudyGoal = mutation({
  args: { goalId: v.id("studyGoals"), ownerEmail: v.string() },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const goal = await ctx.db.get(args.goalId);
    if (!goal || goal.ownerEmail !== ownerEmail) throw new Error("Goal not found");
    const tasks = await ctx.db
      .query("studyTasks")
      .withIndex("by_goal", (q) => q.eq("goalId", args.goalId))
      .collect();
    for (const task of tasks) await ctx.db.delete(task._id);
    await ctx.db.delete(args.goalId);
  },
});

export const studyPlannerData = query({
  args: { ownerEmail: v.string() },
  handler: async (ctx, args) => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const goals = await ctx.db
      .query("studyGoals")
      .withIndex("by_owner_created", (q) => q.eq("ownerEmail", ownerEmail))
      .order("desc")
      .take(100);
    const tasks = await ctx.db
      .query("studyTasks")
      .withIndex("by_owner_completed", (q) => q.eq("ownerEmail", ownerEmail))
      .collect();
    const attempts = await ctx.db
      .query("studyQuizAttempts")
      .withIndex("by_owner_created", (q) => q.eq("ownerEmail", ownerEmail))
      .order("desc")
      .take(10);
    return { goals, tasks, attempts };
  },
});

export type StudyFile = Doc<"studyFiles">;
export type StudyQuiz = Doc<"studyQuizzes">;
export type StudyGoal = Doc<"studyGoals">;
export type StudyTask = Doc<"studyTasks">;
export type StudyConversationId = Id<"studyConversations">;
