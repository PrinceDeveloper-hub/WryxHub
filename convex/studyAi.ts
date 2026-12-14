import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import {
  STUDY_AI_LIMIT,
  STUDY_MAX_MESSAGE,
  validateQuestions,
} from "./study";

/**
 * Server-side AI calls for the Study Zone.
 *
 * The browser never sees the key: it lives in the Convex deployment env.
 * Supported variables:
 * Supported variables:
 *   GROQ_API_KEY     required (preferred; Groq is used for the Study Zone)
 *   OPENAI_API_KEY   accepted as a fallback for the same purpose
 *   GROQ_MODEL / OPENAI_MODEL            optional, defaults to openai/gpt-oss-120b
 *   GROQ_BASE_URL / OPENAI_BASE_URL      optional, defaults to https://api.groq.com/openai/v1
 */

const HOUR = 60 * 60 * 1000;
const MAX_CONTEXT_CHARS = 14000;

type Citation = { fileName: string; page?: number; snippet: string };

type AskTutorResult =
  | { ok: true; conversationId: Id<"studyConversations">; messageId: Id<"studyMessages">; content: string; citations: Citation[] }
  | { ok: false; code: string; error: string; conversationId?: Id<"studyConversations"> };

type QuizResult =
  | { ok: true; quizId: Id<"studyQuizzes">; title: string; questions: GeneratedQuestion[] }
  | { ok: false; code: string; error: string };

function cleanEmail(email: string): string {
  const value = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
    throw new Error("A signed-in account is required");
  }
  return value;
}

function aiConfig() {
  const key = process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY;
  const model =
    process.env.GROQ_MODEL || process.env.OPENAI_MODEL || "openai/gpt-oss-120b";
  const baseUrl = (
    process.env.GROQ_BASE_URL ||
    process.env.OPENAI_BASE_URL ||
    "https://api.groq.com/openai/v1"
  ).replace(/\/+$/, "");
  return { key, model, baseUrl };
}

const MISSING_KEY_MESSAGE =
  "Wryx AI Tutor is not configured. Add GROQ_API_KEY to the Convex deployment environment (npx convex env set GROQ_API_KEY <key>), then try again.";

async function callAi(
  system: string,
  messages: { role: "user" | "assistant"; content: string }[],
): Promise<{ ok: true; content: string } | { ok: false; code: string; error: string }> {
  const { key, model, baseUrl } = aiConfig();
  if (!key) {
    return { ok: false, code: "missing_credentials", error: MISSING_KEY_MESSAGE };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [{ role: "system", content: system }, ...messages],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      return {
        ok: false,
        code: "provider_error",
        error: `The AI provider returned ${response.status}. ${detail}`,
      };
    }

    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = payload.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return {
        ok: false,
        code: "empty_response",
        error: "The AI provider returned an empty answer. Please retry.",
      };
    }
    return { ok: true, content };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return {
      ok: false,
      code: "network_error",
      error: aborted
        ? "The AI request timed out. Please retry."
        : "The AI service could not be reached. Please retry.",
    };
  } finally {
    clearTimeout(timer);
  }
}

// ============ Tutor =================

export const askStudyTutor = action({
  args: {
    ownerEmail: v.string(),
    conversationId: v.optional(v.id("studyConversations")),
    message: v.string(),
    fileId: v.optional(v.id("studyFiles")),
    mode: v.optional(
      v.union(
        v.literal("chat"),
        v.literal("summary"),
        v.literal("notes"),
        v.literal("questions"),
      ),
    ),
  },
  handler: async (ctx, args): Promise<AskTutorResult> => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const message = args.message.trim();
    if (!message) return { ok: false as const, code: "invalid", error: "Type a question first." };
    if (message.length > STUDY_MAX_MESSAGE) {
      return {
        ok: false as const,
        code: "invalid",
        error: `Questions must be ${STUDY_MAX_MESSAGE} characters or fewer.`,
      };
    }

    const used = await ctx.runQuery(internal.study.studyAiUsageSince, {
      ownerEmail,
      kind: "tutor",
      since: Date.now() - HOUR,
    });
    if (used >= STUDY_AI_LIMIT) {
      return {
        ok: false as const,
        code: "rate_limited",
        error: `You reached the limit of ${STUDY_AI_LIMIT} AI questions per hour. Please try again later.`,
      };
    }

    const conversationId = await ctx.runMutation(
      internal.study.ensureStudyConversation,
      { ownerEmail, conversationId: args.conversationId },
    );

    await ctx.runMutation(internal.study.appendStudyMessage, {
      conversationId,
      role: "user",
      content: message,
    });

    const mode = args.mode ?? "chat";
    let documentBlock = "";
    const citations: Citation[] = [];

    if (args.fileId) {
      const context = await ctx.runQuery(internal.study.aiDocumentContext, {
        fileId: args.fileId,
        question: mode === "chat" ? message : "",
        limit: mode === "chat" ? 6 : 12,
      });
      if (!context) {
        return { ok: false as const, code: "not_found", error: "That document is no longer available." };
      }
      if (context.chunks.length === 0) {
        documentBlock = `The selected document is "${context.file.fileName}", but no readable text could be extracted (status: ${context.file.textStatus}). Tell the student you cannot read this file and ask them to upload a PDF, DOCX, PPTX or TXT version.`;
      } else {
        let usedChars = 0;
        const parts: string[] = [];
        for (const chunk of context.chunks) {
          if (usedChars + chunk.text.length > MAX_CONTEXT_CHARS) break;
          usedChars += chunk.text.length;
          const label = chunk.page
            ? `[${context.file.fileName}, page ${chunk.page}]`
            : `[${context.file.fileName}]`;
          parts.push(`${label}\n${chunk.text}`);
          citations.push({
            fileName: context.file.fileName,
            page: chunk.page,
            snippet: chunk.text.slice(0, 180),
          });
        }
        documentBlock = `Selected document: "${context.file.fileName}". Use the excerpts below first. If the answer is not in them, say that the document does not cover it. Cite the file name and page number when you use an excerpt.\n\n${parts.join("\n\n---\n\n")}`;
      }
    }

    const modeInstruction =
      mode === "summary"
        ? "Write a clear summary of the selected document: purpose, key ideas, and 3-5 revision points."
        : mode === "notes"
          ? "Create concise revision notes from the selected document, with headings and bullet points."
          : mode === "questions"
            ? "Create 5 important practice questions from the selected document. Put answers at the end."
            : "Answer the student's question. Teach the reasoning step by step, and point out where mistakes usually happen.";

    const system = [
      "You are Wryx AI Tutor, a helpful academic tutor inside the Study Zone of WryxHub.",
      "Help with mathematics, physics, chemistry, programming, data structures and algorithms, and other academic subjects.",
      "Use simple examples. Show steps. When a student shows a mistake, explain the cause and how to avoid it.",
      "Never claim that a document contains something you cannot see. If the provided excerpts do not answer the question, say so clearly.",
      modeInstruction,
      documentBlock,
    ]
      .filter(Boolean)
      .join("\n\n");

    const history = await ctx.runQuery(internal.study.getTutorConversation, {
      conversationId,
      ownerEmail,
    });
    const recent = history.slice(-10).map((entry) => ({
      role: entry.role,
      content: entry.content.slice(0, 3000),
    }));

    const result = await callAi(system, recent);
    if (!result.ok) {
      return { ok: false as const, code: result.code, error: result.error, conversationId };
    }

    const uniqueCitations = citations.filter(
      (citation, index, list) =>
        list.findIndex(
          (item) =>
            item.fileName === citation.fileName &&
            item.page === citation.page &&
            item.snippet === citation.snippet,
        ) === index,
    );

    const messageId = await ctx.runMutation(internal.study.appendStudyMessage, {
      conversationId,
      role: "assistant",
      content: result.content,
      citations: uniqueCitations.length > 0 ? uniqueCitations : undefined,
    });

    await ctx.runMutation(internal.study.recordStudyAiUsage, {
      ownerEmail,
      kind: "tutor",
    });

    return {
      ok: true as const,
      conversationId,
      messageId,
      content: result.content,
      citations: uniqueCitations,
    };
  },
});

// ============ Quiz generation =================

type GeneratedQuestion = {
  type: "multiple-choice" | "true-false" | "short-answer";
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
};

function parseJsonObject(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON found");
  return JSON.parse(candidate.slice(start, end + 1));
}

export const generateStudyQuiz = action({
  args: {
    ownerEmail: v.string(),
    sourceType: v.union(
      v.literal("document"),
      v.literal("subject"),
      v.literal("topic"),
    ),
    topic: v.optional(v.string()),
    subject: v.optional(v.string()),
    fileId: v.optional(v.id("studyFiles")),
    difficulty: v.union(v.literal("easy"), v.literal("medium"), v.literal("hard")),
    count: v.number(),
    questionTypes: v.array(
      v.union(
        v.literal("multiple-choice"),
        v.literal("true-false"),
        v.literal("short-answer"),
      ),
    ),
  },
  handler: async (ctx, args): Promise<QuizResult> => {
    const ownerEmail = cleanEmail(args.ownerEmail);
    const count = Math.round(args.count);
    if (!Number.isFinite(count) || count < 3 || count > 15) {
      return { ok: false as const, code: "invalid", error: "Choose between 3 and 15 questions." };
    }
    if (args.questionTypes.length === 0) {
      return { ok: false as const, code: "invalid", error: "Pick at least one question type." };
    }
    const { key } = aiConfig();
    if (!key) {
      return { ok: false as const, code: "missing_credentials", error: MISSING_KEY_MESSAGE };
    }

    const used = await ctx.runQuery(internal.study.studyAiUsageSince, {
      ownerEmail,
      kind: "quiz",
      since: Date.now() - HOUR,
    });
    if (used >= 15) {
      return {
        ok: false as const,
        code: "rate_limited",
        error: "You reached the quiz limit for this hour. Please try again later.",
      };
    }

    const topic = (args.topic || "").trim().slice(0, 200);
    const subject = (args.subject || "").trim().slice(0, 120);
    let sourceText = "";
    let sourceLabel = topic || subject || "Study topic";

    if (args.sourceType === "document") {
      if (!args.fileId) {
        return { ok: false as const, code: "invalid", error: "Choose a Study file first." };
      }
      const context = await ctx.runQuery(internal.study.aiDocumentContext, {
        fileId: args.fileId,
        question: topic,
        limit: 20,
      });
      if (!context) {
        return { ok: false as const, code: "not_found", error: "That document is no longer available." };
      }
      if (context.chunks.length === 0) {
        return {
          ok: false as const,
          code: "no_text",
          error: "No readable text was extracted from that file. Upload a PDF, DOCX, PPTX or TXT version.",
        };
      }
      sourceLabel = context.file.fileName;
      let usedChars = 0;
      sourceText = context.chunks
        .filter((chunk) => {
          if (usedChars >= MAX_CONTEXT_CHARS) return false;
          usedChars += chunk.text.length;
          return true;
        })
        .map((chunk) => (chunk.page ? `[page ${chunk.page}] ${chunk.text}` : chunk.text))
        .join("\n\n");
    } else if (!sourceLabel) {
      return { ok: false as const, code: "invalid", error: "Enter a subject or topic." };
    }

    const typeList = args.questionTypes.join(", ");
    const prompt = [
      `Create a ${args.difficulty} quiz with exactly ${count} questions.`,
      `Question types to use: ${typeList}.`,
      sourceText
        ? `Use ONLY this source material:\n\n${sourceText}`
        : `Use this ${args.sourceType === "subject" ? "subject" : "topic"}: ${sourceLabel}.`,
      "Return JSON only, in this shape:",
      '{"title":"short title","questions":[{"type":"multiple-choice|true-false|short-answer","prompt":"...","options":["..."],"answer":"...","explanation":"..."}]}',
      "For true-false questions, the options may be []. For short-answer, options must be []. The answer must match one option exactly for multiple-choice. The explanation must say why the answer is correct.",
    ].join("\n");

    const result = await callAi(
      "You are an exam writer. Return valid JSON only. Do not add unrelated questions, and never invent facts beyond the given source.",
      [{ role: "user", content: prompt }],
    );
    if (!result.ok) {
      return { ok: false as const, code: result.code, error: result.error };
    }

    let questions: GeneratedQuestion[];
    let title = sourceLabel.slice(0, 100);
    try {
      const parsed = parseJsonObject(result.content) as {
        title?: string;
        questions?: unknown;
      };
      if (typeof parsed.title === "string" && parsed.title.trim()) {
        title = parsed.title.trim().slice(0, 100);
      }
      questions = validateQuestions(parsed.questions) as GeneratedQuestion[];
    } catch {
      return {
        ok: false as const,
        code: "parse_error",
        error: "The AI returned a quiz that could not be read. Please retry.",
      };
    }

    const quizId = await ctx.runMutation(internal.study.saveStudyQuiz, {
      ownerEmail,
      title,
      source: sourceLabel,
      difficulty: args.difficulty,
      questions,
    });

    await ctx.runMutation(internal.study.recordStudyAiUsage, {
      ownerEmail,
      kind: "quiz",
    });

    return { ok: true as const, quizId, title, questions };
  },
});
