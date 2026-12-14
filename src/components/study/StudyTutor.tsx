import { useEffect, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useAuth } from "@/lib/auth";
import { Icon } from "../Icon";
import { ConfigNotice } from "./StudyFileHub";
import {
  STUDY_ZONE_SLUG,
  askStudyTutorRef,
  clearStudyConversationRef,
  getStudyConversationRef,
  hasConvexBackend,
  listStudyConversationsRef,
  listStudyFilesRef,
  type StudyCitation,
  type StudyFileRow,
} from "@/lib/study";

type Mode = "chat" | "summary" | "notes" | "questions";

const QUICK_TOOLS: { mode: Mode; label: string; icon: string }[] = [
  { mode: "summary", label: "Summarize", icon: "summarize" },
  { mode: "notes", label: "Revision notes", icon: "edit_note" },
  { mode: "questions", label: "Practice questions", icon: "quiz" },
];

/**
 * Wryx AI Tutor. Only rendered inside the Study zone. All provider calls run in
 * a Convex action, so the API key never reaches this component.
 */
export const StudyTutor = ({ onShowToast }: { onShowToast: (message: string) => void }) => {
  const { user } = useAuth();
  const files = useQuery(listStudyFilesRef, { zoneSlug: STUDY_ZONE_SLUG });
  const conversations = useQuery(
    listStudyConversationsRef,
    user ? { ownerEmail: user.email } : "skip",
  );
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [fileId, setFileId] = useState("");
  const thread = useQuery(
    getStudyConversationRef,
    user && conversationId ? { conversationId, ownerEmail: user.email } : "skip",
  );
  const ask = useAction(askStudyTutorRef);
  const clearThread = useMutation(clearStudyConversationRef);

  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [lastRequest, setLastRequest] = useState<
    | {
        message: string;
        mode: Mode;
        fileId?: string;
        conversationId?: string;
      }
    | null
  >(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const documents = (files ?? []).filter((file) => file.textStatus !== "unsupported");
  const selectedFile = documents.find((file) => file._id === fileId);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [thread?.messages.length, pending]);

  const run = async (request: {
    message: string;
    mode: Mode;
    fileId?: string;
    conversationId?: string;
  }) => {
    if (!user || pending) return;
    setPending(true);
    setError(null);
    setLastRequest(request);
    try {
      const result = await ask({
        ownerEmail: user.email,
        conversationId: request.conversationId,
        message: request.message,
        fileId: request.fileId,
        mode: request.mode,
      });
      if (!result.ok) {
        setError({ code: result.code, message: result.error });
        if (result.conversationId) setConversationId(result.conversationId);
      } else {
        setConversationId(result.conversationId);
        setDraft("");
      }
    } catch (caught) {
      setError({
        code: "client_error",
        message: caught instanceof Error ? caught.message : "The AI request failed.",
      });
    } finally {
      setPending(false);
    }
  };

  const send = (event?: React.FormEvent) => {
    event?.preventDefault();
    const message = draft.trim();
    if (!message || pending || !user) return;
    void run({
      message,
      mode: "chat",
      fileId: fileId || undefined,
      conversationId,
    });
  };

  const runQuickTool = (mode: Mode) => {
    if (!fileId || pending) {
      if (!fileId) onShowToast("Choose a Study document first.");
      return;
    }
    void run({
      message:
        mode === "summary"
          ? "Summarize this document for revision."
          : mode === "notes"
            ? "Create revision notes from this document."
            : "Give me practice questions from this document.",
      mode,
      fileId,
      conversationId,
    });
  };

  const handleClear = async () => {
    if (!conversationId || !user) return;
    try {
      await clearThread({ conversationId, ownerEmail: user.email });
      setError(null);
      onShowToast("Conversation cleared.");
    } catch (caught) {
      onShowToast(caught instanceof Error ? caught.message : "Could not clear the conversation.");
    }
  };

  if (!hasConvexBackend) {
    return (
      <ConfigNotice
        title="AI Tutor is not connected"
        body="Set VITE_CONVEX_URL in .env.local, then start the app again."
      />
    );
  }

  const messages = thread?.messages ?? [];

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-gutter-md">
      <div className="shrink-0 rounded-2xl bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-dark-primary to-dark-secondary text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
            <Icon name="smart_toy" size={20} filled />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-title text-title-md text-dark-on-surface">Wryx AI Tutor</h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              Ask about any subject, or choose a Study file for document answers.
            </p>
          </div>
          <select
            aria-label="AI conversation"
            value={conversationId ?? ""}
            onChange={(event) => setConversationId(event.target.value || undefined)}
            className="rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface max-w-[12rem] focus:outline-none"
          >
            <option value="">New conversation</option>
            {(conversations ?? []).map((conversation) => (
              <option key={conversation._id} value={conversation._id}>
                {conversation.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleClear()}
            disabled={!conversationId}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm disabled:opacity-50"
          >
            <Icon name="delete_sweep" size={16} />
            Clear
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label className="flex items-center gap-gutter-sm font-label text-label-sm text-dark-on-surface-variant min-w-0">
            Document
            <select
              aria-label="Study document for the AI"
              value={fileId}
              onChange={(event) => setFileId(event.target.value)}
              className="rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface max-w-[16rem] focus:outline-none"
            >
              <option value="">No document · general tutor</option>
              {documents.map((file: StudyFileRow) => (
                <option key={file._id} value={file._id}>
                  {file.fileName}
                </option>
              ))}
            </select>
          </label>
          {QUICK_TOOLS.map((tool) => (
            <button
              key={tool.mode}
              type="button"
              onClick={() => runQuickTool(tool.mode)}
              disabled={pending}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-full bg-dark-surface-container-high text-dark-on-surface-variant hover:text-dark-secondary clay-pill font-label text-label-sm disabled:opacity-50"
            >
              <Icon name={tool.icon} size={15} />
              {tool.label}
            </button>
          ))}
          {selectedFile && (
            <span className="font-label text-label-xs text-dark-on-surface-variant ml-auto">
              {selectedFile.textStatus === "ready"
                ? "Document text ready"
                : selectedFile.textStatus === "pending"
                  ? "Extracting text…"
                  : "Text unavailable for this file"}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 flex flex-col gap-gutter-md">
        {messages.length === 0 && !pending ? (
          <div className="rounded-2xl bg-dark-surface-container clay-card p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <Icon name="auto_awesome" size={20} className="text-dark-secondary" />
              <h3 className="font-title text-title-md text-dark-on-surface">
                Your study companion
              </h3>
            </div>
            <ul className="grid sm:grid-cols-2 gap-gutter-xs font-body text-body-sm text-dark-on-surface-variant">
              <li>· Explain concepts with simple examples</li>
              <li>· Solve maths and physics step by step</li>
              <li>· Debug and explain programming code</li>
              <li>· Practice data structures and algorithms</li>
              <li>· Summarize and quiz uploaded documents</li>
              <li>· Build revision notes from your material</li>
            </ul>
            <p className="font-body text-body-xs text-dark-on-surface-variant">
              Document answers cite the file name and page. If the text is not in the document,
              the tutor says so.
            </p>
          </div>
        ) : (
          messages.map((message) => (
            <article
              key={message._id}
              className={`flex items-start gap-gutter-sm ${message.role === "user" ? "justify-end" : ""}`}
            >
              {message.role === "assistant" && (
                <span className="w-8 h-8 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
                  <Icon name="smart_toy" size={16} filled />
                </span>
              )}
              <div
                className={`max-w-[85%] rounded-2xl px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs ${
                  message.role === "user"
                    ? "bg-dark-surface-container-high clay-pill"
                    : "bg-dark-surface-container clay-card"
                }`}
              >
                <p className="font-body text-body-md text-dark-on-surface whitespace-pre-wrap break-words">
                  {message.content}
                </p>
                {message.citations && message.citations.length > 0 && (
                  <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-dark-outline-variant/50">
                    <span className="font-label text-label-xs text-dark-secondary">Sources</span>
                    {message.citations.map((citation: StudyCitation, index: number) => (
                      <p
                        key={`${message._id}-cite-${index}`}
                        className="font-body text-body-xs text-dark-on-surface-variant"
                      >
                        {citation.fileName}
                        {citation.page ? `, page ${citation.page}` : ""} — {citation.snippet}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))
        )}

        {pending && (
          <div className="flex items-center gap-gutter-sm text-dark-on-surface-variant">
            <span className="w-8 h-8 rounded-full bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center">
              <Icon name="smart_toy" size={16} filled />
            </span>
            <span className="inline-flex items-center gap-1 font-body text-body-sm">
              Wryx AI Tutor is thinking
              <span className="animate-pulse">…</span>
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-dark-error/40 bg-dark-error/10 p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <Icon name="error" size={18} className="text-dark-error" />
              <span className="font-title text-title-sm text-dark-on-surface">
                {error.code === "missing_credentials" ? "AI Tutor needs configuration" : "AI request failed"}
              </span>
            </div>
            <p className="font-body text-body-sm text-dark-on-surface-variant">{error.message}</p>
            {error.code !== "missing_credentials" && lastRequest && (
              <button
                type="button"
                onClick={() => void run(lastRequest)}
                disabled={pending}
                className="self-start inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface disabled:opacity-50"
              >
                <Icon name="refresh" size={15} />
                Retry
              </button>
            )}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={send}
        className="shrink-0 flex items-center gap-gutter-sm p-gutter-sm rounded-2xl bg-dark-surface-container-lowest clay-inset"
      >
        <input
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask the AI Tutor a question…"
          aria-label="Message the AI Tutor"
          disabled={pending}
          className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-1.5 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
        />
        <button
          type="submit"
          disabled={pending || !draft.trim()}
          aria-label="Send to AI Tutor"
          className="w-10 h-9 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 flex items-center justify-center disabled:opacity-50"
        >
          <Icon name="send" size={18} />
        </button>
      </form>
    </div>
  );
};
