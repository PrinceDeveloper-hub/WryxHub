import { useEffect, useRef, useState } from 'react';
import { DESIGN_IMAGES, inferStudySubject } from './studyData';
import { ChatMessage, MissionTask, ScreenId, StudyFileRecord, TutorMode } from './types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface AiTutorScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  userName: string;
  userAvatar?: string;
  messages: ChatMessage[];
  onUpdateMessages: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  tutorMode: TutorMode;
  onChangeTutorMode: (mode: TutorMode) => void;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  onStartTopicQuiz: (subject: string) => void;
  fallbackSubject: string;
  tutorAvailable: boolean;
  files: StudyFileRecord[];
  filesStatus: 'idle' | 'loading' | 'ready' | 'error';
  filesError: string | null;
  onRefreshFiles: () => void;
  onAskTutor: (question: string, fileIds: string[], mode: TutorMode) => Promise<string>;
}

const TUTOR_MODES: Array<{ id: TutorMode; label: string; icon: string }> = [
  { id: 'concept', label: 'Concept Breakdown', icon: 'lightbulb' },
  { id: 'exam', label: 'Exam Preparation', icon: 'school' },
  { id: 'solver', label: 'Step-by-Step Solver', icon: 'calculate' },
];

const SUGGESTED_PROMPTS = [
  'Explain the difference between speed and velocity.',
  'Give me a simple way to remember the periodic table groups.',
  'Walk me through solving a quadratic equation.',
];

export function AiTutorScreen({
  isDark,
  onToggleTheme,
  onNavigate,
  missions,
  userName,
  userAvatar,
  messages,
  onUpdateMessages,
  tutorMode,
  onChangeTutorMode,
  pendingPrompt,
  onClearPendingPrompt,
  onStartTopicQuiz,
  fallbackSubject,
  tutorAvailable,
  files,
  filesStatus,
  filesError,
  onRefreshFiles,
  onAskTutor,
}: AiTutorScreenProps) {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const messageSeqRef = useRef(0);
  const consumedPromptRef = useRef<string | null>(null);

  useEffect(() => {
    if (messages.length === 0 && !isSending) return;
    const feed = chatEndRef.current?.parentElement;
    if (!feed) return;
    feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
  }, [messages, isSending]);

  const selectedFile = files.find((file) => file.id === selectedFileId) ?? null;
  const nextMessageId = (prefix: string) => {
    messageSeqRef.current += 1;
    return `${prefix}-${Date.now()}-${messageSeqRef.current}`;
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isSending) return;

    if (!tutorAvailable) {
      setErrorMsg(null);
      setNotice(
        'AI Tutor is not connected yet. Curated Quick Quizzes, Focus Sessions, and local Analytics are ready to use.'
      );
      setInput(trimmed);
      return;
    }

    setErrorMsg(null);
    setNotice(null);
    setInput('');

    const userMsg: ChatMessage = {
      id: nextMessageId('user'),
      role: 'user',
      content: trimmed,
      timestamp: 'Just now',
    };

    const assistantId = nextMessageId('assistant');
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      sourceLabel: selectedFile ? `Context: ${selectedFile.fileName}` : undefined,
      content: '',
      timestamp: 'Just now',
    };

    onUpdateMessages((prev) => [...prev, userMsg, placeholderAssistant]);
    setIsSending(true);

    try {
      const answer = await onAskTutor(
        trimmed,
        selectedFile ? [selectedFile.id] : [],
        tutorMode
      );
      onUpdateMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: answer } : m))
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Wryx AI Tutor.';
      setErrorMsg(msg);
      onUpdateMessages((prev) =>
        prev.filter((m) => m.id !== assistantId && m.id !== userMsg.id)
      );
      setInput((current) => (current.trim() ? current : trimmed));
    } finally {
      setIsSending(false);
    }
  };

  useEffect(() => {
    if (!pendingPrompt) {
      consumedPromptRef.current = null;
      return;
    }
    if (consumedPromptRef.current === pendingPrompt) return;
    consumedPromptRef.current = pendingPrompt;
    const prompt = pendingPrompt;
    onClearPendingPrompt();
    void sendMessage(prompt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] bg-light-surface-container-lowest/85 [.study-theme-dark_&]:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <SmartImage
          src={DESIGN_IMAGES.aiTutorOrb}
          alt="Wryx AI Tutor"
          className="w-9 h-9 rounded-full object-cover border-[1.5px] border-light-primary [.study-theme-dark_&]:border-[#00f5d4] shrink-0"
          fallbackIcon="auto_awesome"
        />
        <div className="flex flex-col min-w-0">
          <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
            Wryx AI Tutor
          </span>
          <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] uppercase tracking-[0.08em] hidden sm:inline truncate">
            {tutorAvailable
              ? 'Adaptive Study Assistant • Study Zone context'
              : 'Not connected yet • Local study tools ready'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span
          role="status"
          className={`hidden md:inline-flex items-center gap-1.5 font-v4-mono text-[0.72rem] px-3 py-1.5 rounded-full border whitespace-nowrap ${
            tutorAvailable
              ? 'bg-[#0B825B]/10 [.study-theme-dark_&]:bg-[#06d6a0]/10 border-[#0B825B]/30 [.study-theme-dark_&]:border-[#06d6a0]/30 text-[#0B825B] [.study-theme-dark_&]:text-[#06d6a0]'
              : 'bg-[#9F6607]/10 border-[#9F6607]/30 text-[#9F6607] [.study-theme-dark_&]:bg-[#ffb703]/10 [.study-theme-dark_&]:border-[#ffb703]/30 [.study-theme-dark_&]:text-[#ffb703]'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              tutorAvailable
                ? 'bg-[#0B825B] [.study-theme-dark_&]:bg-[#06d6a0]'
                : 'bg-[#9F6607] [.study-theme-dark_&]:bg-[#ffb703]'
            }`}
          />
          <span>
            {isSending
              ? 'Sending question...'
              : tutorAvailable
                ? 'AI Tutor'
                : 'AI Tutor • Not connected'}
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

        <SmartImage
          src={userAvatar ?? ''}
          alt={userName}
          className="w-[34px] h-[34px] rounded-full object-cover border-[1.5px] border-light-primary [.study-theme-dark_&]:border-[#00f5d4]"
          fallbackIcon="person"
        />
      </div>
    </header>
  );

  return (
    <WorkspaceShell
      activeScreen="tutor"
      onNavigate={onNavigate}
      missions={missions}
      headerContent={headerContent}
    >
      <main className="flex-1 p-4 md:px-8 md:py-6 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Context Panel (4 cols) */}
        <section className="lg:col-span-4 rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <h1 className="text-base font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                Study Context
              </h1>
              <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.06em] px-2 py-0.5 rounded-[4px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/12 border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/30 text-light-primary [.study-theme-dark_&]:text-[#00f5d4]">
                {selectedFile ? 'File selected' : 'Open'}
              </span>
            </div>

            {/* Tutoring Mode Selector */}
            <div className="flex flex-col gap-2">
              <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                Tutor Mode
              </span>
              <div className="grid grid-cols-1 gap-2">
                {TUTOR_MODES.map((mode) => {
                  const active = tutorMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onChangeTutorMode(mode.id)}
                      aria-pressed={active}
                      className={
                        active
                          ? 'text-left px-3.5 py-2.5 rounded-[6px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/10 text-light-primary [.study-theme-dark_&]:text-[#00f5d4] border border-light-primary [.study-theme-dark_&]:border-[#00f5d4] flex items-center gap-2.5 cursor-pointer font-semibold text-[0.82rem]'
                          : 'text-left px-3.5 py-2.5 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] hover:text-light-on-surface [.study-theme-dark_&]:hover:text-[#f0f4fc] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer text-[0.82rem]'
                      }
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {mode.icon}
                      </span>
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Attached Material from the existing Study files API */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Attached Study Material
                </span>
                <button
                  type="button"
                  onClick={onRefreshFiles}
                  disabled={filesStatus === 'loading'}
                  className="font-v4-mono text-[0.7rem] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {filesStatus === 'loading' ? 'Loading...' : 'Refresh'}
                </button>
              </div>

              {filesStatus === 'error' ? (
                tutorAvailable ? (
                  <div
                    role="alert"
                    className="p-3 rounded-[6px] bg-light-error-container [.study-theme-dark_&]:bg-dark-error-container text-light-on-error-container [.study-theme-dark_&]:text-dark-on-error-container flex flex-col gap-1.5 text-xs"
                  >
                    <span>{filesError ?? 'Could not load study files.'}</span>
                    <button
                      type="button"
                      onClick={onRefreshFiles}
                      className="self-start font-v4-mono text-[0.7rem] underline cursor-pointer"
                    >
                      Try again
                    </button>
                  </div>
                ) : (
                  <div className="p-3 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-[0.78rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    Attached study material is unavailable while the tutor backend is offline.
                  </div>
                )
              ) : filesStatus === 'loading' ? (
                <div className="p-3 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-[0.78rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Loading your study files...
                </div>
              ) : files.length === 0 ? (
                <div className="p-3 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-1">
                  <span className="text-[0.78rem] font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                    No indexed study files yet
                  </span>
                  <span className="text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] leading-relaxed">
                    Files uploaded through the Study Zone backend will appear here as tutor context.
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {files.map((file) => {
                    const active = selectedFileId === file.id;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => setSelectedFileId(active ? null : file.id)}
                        aria-pressed={active}
                        className={
                          active
                            ? 'text-left p-3 rounded-[6px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/10 border border-light-primary [.study-theme-dark_&]:border-[#00f5d4] flex items-center gap-2.5 cursor-pointer'
                            : 'text-left p-3 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] hover:border-light-primary/60 [.study-theme-dark_&]:hover:border-[#00f5d4]/50 flex items-center gap-2.5 cursor-pointer transition-colors'
                        }
                      >
                        <span
                          className="material-symbols-outlined text-[20px] text-light-primary [.study-theme-dark_&]:text-[#00f5d4] shrink-0"
                          aria-hidden="true"
                        >
                          description
                        </span>
                        <span className="flex flex-col min-w-0">
                          <span className="text-[0.8rem] font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
                            {file.fileName}
                          </span>
                          <span className="font-v4-mono text-[0.65rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] truncate">
                            {[file.category, file.textStatus].filter(Boolean).join(' • ') || 'Study file'}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const latestUser = [...messages]
                .reverse()
                .find((message) => message.role === 'user')?.content;
              const contextText = [
                selectedFile?.fileName,
                selectedFile?.category,
                latestUser,
              ]
                .filter(Boolean)
                .join(' ');
              onStartTopicQuiz(inferStudySubject(contextText) ?? fallbackSubject);
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[6px] bg-gradient-to-r from-[#9d4edd] to-[#3b82f6] text-white font-bold text-[0.82rem] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              quiz
            </span>
            <span>Test This Topic with Quick Quiz</span>
          </button>
        </section>

        {/* Right Conversation Stage (8 cols) */}
        <section className="lg:col-span-8 rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-gradient-to-br [.study-theme-dark_&]:from-[#0d121c]/95 [.study-theme-dark_&]:to-[#131b29]/95 border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/35 [.study-theme-dark_&]:shadow-[inset_0_0_20px_rgba(0,245,212,0.05)] flex flex-col justify-between gap-4 min-h-[380px] sm:min-h-[480px] lg:min-h-[540px]">
          {!tutorAvailable ? (
            <div
              role="status"
              className="p-3 rounded-[6px] bg-[#9F6607]/10 [.study-theme-dark_&]:bg-[#ffb703]/10 border border-[#9F6607]/30 [.study-theme-dark_&]:border-[#ffb703]/30 text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] flex items-start gap-2.5 text-xs leading-relaxed"
            >
              <span className="material-symbols-outlined text-[18px] text-[#9F6607] [.study-theme-dark_&]:text-[#ffb703] mt-0.5 shrink-0" aria-hidden="true">
                cloud_off
              </span>
              <span>
                AI Tutor is not connected yet. Curated Quick Quizzes, Focus Sessions, and local
                Analytics work without the backend.
              </span>
            </div>
          ) : null}

          {/* Messages Feed */}
          <div className="flex flex-col gap-4 overflow-y-auto max-h-[360px] sm:max-h-[480px] lg:max-h-[560px] pr-1">
            {messages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 py-10">
                <SmartImage
                  src={DESIGN_IMAGES.aiTutorOrb}
                  alt="Wryx AI Tutor"
                  className="w-16 h-16 rounded-full object-cover border-[1.5px] border-light-primary [.study-theme-dark_&]:border-[#00f5d4]"
                  fallbackIcon="auto_awesome"
                />
                <div className="flex flex-col gap-1">
                  <h2 className="text-base font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                    {tutorAvailable
                      ? 'Ask Wryx AI Tutor a study question'
                      : 'AI Tutor is not connected yet'}
                  </h2>
                  <p className="text-[0.82rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] max-w-md text-pretty">
                    {tutorAvailable
                      ? 'Pick a tutor mode and a study file, then ask for an explanation, an example or a step-by-step solution.'
                      : 'The tutor endpoint is unavailable in this build. Use Test This Topic below, or switch to Quick Quiz and Focus Session.'}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={!tutorAvailable || isSending}
                      onClick={() => void sendMessage(prompt)}
                      className="px-3 py-1.5 rounded-[6px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4] transition-colors cursor-pointer text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex items-start justify-end gap-3">
                  <div className="max-w-xl px-4 py-3 rounded-[8px] bg-light-primary-container [.study-theme-dark_&]:bg-[#131b29] text-light-on-primary-container [.study-theme-dark_&]:text-[#f0f4fc] border border-light-primary/25 [.study-theme-dark_&]:border-[#9d4edd]/45">
                    <p className="text-[0.86rem] leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </p>
                  </div>
                  <SmartImage
                    src={userAvatar ?? ''}
                    alt={userName}
                    className="w-8 h-8 rounded-full object-cover border-[1.5px] border-light-primary [.study-theme-dark_&]:border-[#00f5d4] shrink-0"
                    fallbackIcon="person"
                  />
                </div>
              ) : (
                <div key={msg.id} className="flex items-start gap-3">
                  <SmartImage
                    src={DESIGN_IMAGES.aiTutorOrb}
                    alt="Wryx AI Tutor"
                    className="w-8 h-8 rounded-full object-cover border-[1.5px] border-light-primary [.study-theme-dark_&]:border-[#00f5d4] shrink-0"
                    fallbackIcon="auto_awesome"
                  />
                  <div className="max-w-2xl px-4 py-3.5 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-2.5 flex-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-v4-mono text-[0.72rem] uppercase tracking-[0.06em] text-light-primary [.study-theme-dark_&]:text-[#00f5d4]">
                        Wryx AI Tutor
                      </span>
                      {msg.sourceLabel ? (
                        <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                          {msg.sourceLabel}
                        </span>
                      ) : null}
                    </div>

                    {msg.content ? (
                      <p className="text-[0.86rem] leading-relaxed text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] text-pretty whitespace-pre-wrap">
                        {msg.content}
                      </p>
                    ) : (
                      <div className="flex items-center gap-2 text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] py-1">
                        <span className="w-2 h-2 rounded-full bg-light-primary [.study-theme-dark_&]:bg-[#00f5d4] animate-pulse" />
                        <span className="font-v4-mono text-xs">Waiting for the tutor response...</span>
                      </div>
                    )}

                    {msg.formulaBlock ? (
                      <div className="px-3.5 py-2.5 rounded-[6px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#090c13] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]">
                        <code className="font-v4-mono text-[0.82rem] text-light-primary [.study-theme-dark_&]:text-[#00f5d4]">
                          {msg.formulaBlock}
                        </code>
                      </div>
                    ) : null}

                    {msg.followUpText ? (
                      <p className="text-[0.84rem] leading-relaxed text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] text-pretty">
                        {msg.followUpText}
                      </p>
                    ) : null}

                    {msg.followUps && msg.followUps.length > 0 ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {msg.followUps.map((chipText) => (
                          <button
                            key={chipText}
                            type="button"
                            disabled={!tutorAvailable || isSending}
                            onClick={() => void sendMessage(chipText)}
                            className="px-3 py-1.5 rounded-[6px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-[#00f5d4] transition-colors cursor-pointer text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {chipText}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              )
            )}
            <div ref={chatEndRef} />
          </div>

          {notice ? (
            <div
              role="status"
              className="p-3 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex items-center gap-2 text-xs text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                info
              </span>
              <span>{notice}</span>
            </div>
          ) : null}

          {errorMsg ? (
            <div
              role="alert"
              className="p-3 rounded-[6px] bg-light-error-container [.study-theme-dark_&]:bg-dark-error-container text-light-on-error-container [.study-theme-dark_&]:text-dark-on-error-container flex items-center gap-2 text-xs"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                error
              </span>
              <span>{errorMsg}</span>
            </div>
          ) : null}

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 p-1.5 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#090c13] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] focus-within:border-light-primary [.study-theme-dark_&]:focus-within:border-[#00f5d4] transition-colors"
          >
            <button
              type="button"
              onClick={() =>
                setNotice(
                  'File uploads are handled by the Study Zone backend and are not connected yet. Pick an indexed file from Study Context instead.'
                )
              }
              aria-label="Attach study material"
              title="Uploads need backend support"
              className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] hover:text-light-on-surface [.study-theme-dark_&]:hover:text-[#f0f4fc] transition-colors shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                attach_file
              </span>
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={!tutorAvailable || isSending}
              aria-label="Message AI Tutor"
              placeholder={
                tutorAvailable
                  ? 'Ask a follow-up question or paste a problem...'
                  : 'AI Tutor is not connected yet'
              }
              className="flex-1 bg-transparent border-none text-[0.84rem] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] placeholder:text-light-outline [.study-theme-dark_&]:placeholder:text-[#7f8ea3] focus:ring-0 outline-none min-w-0 disabled:cursor-not-allowed disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!tutorAvailable || isSending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-light-primary text-white [.study-theme-dark_&]:bg-[#00f5d4] [.study-theme-dark_&]:text-black font-bold font-v4-mono text-[0.75rem] hover:opacity-95 transition-opacity shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <span>{isSending ? 'Sending...' : 'Send'}</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                send
              </span>
            </button>
          </form>
        </section>
      </main>
    </WorkspaceShell>
  );
}
