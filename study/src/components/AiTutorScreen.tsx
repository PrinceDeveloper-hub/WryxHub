import { useEffect, useRef, useState } from 'react';
import { DESIGN_IMAGES } from '../data/studyData';
import { ChatMessage, MissionTask, ScreenId, TutorMode } from '../types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface AiTutorScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  messages: ChatMessage[];
  onUpdateMessages: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  tutorMode: TutorMode;
  onChangeTutorMode: (mode: TutorMode) => void;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  onStartTopicQuiz: () => void;
}

const TUTOR_MODES: Array<{ id: TutorMode; label: string; icon: string }> = [
  { id: 'concept', label: 'Concept Breakdown', icon: 'lightbulb' },
  { id: 'exam', label: 'Exam Preparation', icon: 'school' },
  { id: 'solver', label: 'Step-by-Step Solver', icon: 'calculate' },
];

export function AiTutorScreen({
  isDark,
  onToggleTheme,
  onNavigate,
  missions,
  messages,
  onUpdateMessages,
  tutorMode,
  onChangeTutorMode,
  pendingPrompt,
  onClearPendingPrompt,
  onStartTopicQuiz,
}: AiTutorScreenProps) {
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attachedDocName, setAttachedDocName] = useState('Faraday_Law_Notes.pdf');
  const [attachedDocPages, setAttachedDocPages] = useState('12 pages indexed');
  const [attachedDocContent, setAttachedDocContent] = useState(
    "Faraday's Law of Electromagnetic Induction: ε = -N (dΦ_B / dt). Magnetic flux Φ_B = B · A · cos(θ). Lenz's Law gives the minus sign: induced current creates a magnetic field opposing the change in magnetic flux. Eddy currents circulate in bulk conductors and are reduced by laminating transformer cores.",
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isStreaming) return;

    setErrorMsg(null);
    setInput('');

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: 'Just now',
    };

    const assistantId = `assistant-${Date.now() + 1}`;
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      sourceLabel: `From ${attachedDocName}`,
      content: '',
      timestamp: 'Just now',
    };

    const historyPayload = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: [m.content, m.formulaBlock, m.followUpText].filter(Boolean).join('\n'),
    }));

    onUpdateMessages((prev) => [...prev, userMsg, placeholderAssistant]);
    setIsStreaming(true);

    try {
      const response = await fetch('/api/tutor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyPayload,
          mode: tutorMode,
          attachedDocName,
          attachedDocContent,
          topic: 'Physics — Electromagnetism & Calculus II',
        }),
      });

      if (!response.ok) {
        let message = `Request failed (${response.status})`;
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // ignore JSON parse error
        }
        throw new Error(message);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Unable to read streaming response.');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (!trimmedLine.startsWith('data:')) continue;
          const payloadStr = trimmedLine.slice(5).trim();
          if (!payloadStr) continue;
          try {
            const parsed = JSON.parse(payloadStr) as {
              text?: string;
              done?: boolean;
              error?: string;
            };
            if (parsed.error) {
              throw new Error(parsed.error);
            }
            if (parsed.text) {
              accumulated += parsed.text;
              onUpdateMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: accumulated } : m,
                ),
              );
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
              throw parseErr;
            }
          }
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Wryx AI Tutor.';
      setErrorMsg(msg);
      onUpdateMessages((prev) => prev.filter((m) => m.id !== assistantId));
    } finally {
      setIsStreaming(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt) {
      const prompt = pendingPrompt;
      onClearPendingPrompt();
      void sendMessage(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachedDocName(file.name);
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    setAttachedDocPages(`${sizeKb} KB indexed`);

    if (file.type.startsWith('text/') || /\.(txt|md|csv|json|py|ts|js)$/i.test(file.name)) {
      const text = await file.text();
      setAttachedDocContent(text.slice(0, 6000));
    } else {
      setAttachedDocContent(`Student attached study document: ${file.name} (${sizeKb} KB).`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant dark:border-white/[0.08] bg-light-surface-container-lowest/85 dark:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <SmartImage
          src={DESIGN_IMAGES.aiTutorOrb}
          alt="Wryx AI Tutor"
          className="w-9 h-9 rounded-full object-cover border-[1.5px] border-light-primary dark:border-[#00f5d4] shrink-0"
          fallbackIcon="auto_awesome"
        />
        <div className="flex flex-col min-w-0">
          <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc] truncate">
            Wryx AI Tutor
          </span>
          <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant dark:text-[#7f8ea3] uppercase tracking-[0.08em] hidden sm:inline truncate">
            Adaptive Study Assistant • Physics &amp; Calculus Context
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span
          role="status"
          className="hidden md:inline-flex items-center gap-1.5 font-v4-mono text-[0.72rem] px-3 py-1.5 rounded-full bg-light-success/10 dark:bg-[#06d6a0]/10 border border-light-success/30 dark:border-[#06d6a0]/30 text-light-success dark:text-[#06d6a0] whitespace-nowrap"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-light-success dark:bg-[#06d6a0]" />
          <span>{isStreaming ? 'AI Thinking...' : 'AI Online'}</span>
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle theme"
          className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-white/25 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {isDark ? 'light_mode' : 'dark_mode'}
          </span>
        </button>

        <SmartImage
          src={DESIGN_IMAGES.avatarElena}
          alt="Elena Vance"
          className="w-[34px] h-[34px] rounded-full object-cover border-[1.5px] border-light-primary dark:border-[#00f5d4]"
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
      <main className="flex-1 p-4 md:px-8 md:py-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Context Panel (4 cols) */}
        <section className="lg:col-span-4 rounded-[10px] p-5 bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <h1 className="text-base font-bold tracking-[-0.01em] text-light-on-surface dark:text-[#f0f4fc]">
                Study Context
              </h1>
              <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.06em] px-2 py-0.5 rounded-[4px] bg-light-primary/10 dark:bg-[#00f5d4]/12 border border-light-primary/30 dark:border-[#00f5d4]/30 text-light-primary dark:text-[#00f5d4]">
                Active
              </span>
            </div>

            {/* Tutoring Mode Selector */}
            <div className="flex flex-col gap-2">
              <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface-variant dark:text-[#7f8ea3]">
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
                      className={
                        active
                          ? 'text-left px-3.5 py-2.5 rounded-[6px] bg-light-primary/10 dark:bg-[#00f5d4]/10 text-light-primary dark:text-[#00f5d4] border border-light-primary dark:border-[#00f5d4] flex items-center gap-2.5 cursor-pointer font-semibold text-[0.82rem]'
                          : 'text-left px-3.5 py-2.5 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] text-light-on-surface-variant dark:text-[#7f8ea3] hover:text-light-on-surface dark:hover:text-[#f0f4fc] border border-light-outline-variant dark:border-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer text-[0.82rem]'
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

            {/* Attached Material */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.08em] text-light-on-surface-variant dark:text-[#7f8ea3]">
                  Attached Study Material
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="font-v4-mono text-[0.7rem] text-light-primary dark:text-[#00f5d4] hover:underline cursor-pointer"
                >
                  Change
                </button>
              </div>
              <div className="p-3 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="material-symbols-outlined text-[20px] text-light-primary dark:text-[#00f5d4] shrink-0"
                    aria-hidden="true"
                  >
                    description
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[0.8rem] font-semibold text-light-on-surface dark:text-[#f0f4fc] truncate">
                      {attachedDocName}
                    </span>
                    <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant dark:text-[#7f8ea3]">
                      {attachedDocPages}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartTopicQuiz}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[6px] bg-gradient-to-r from-[#9d4edd] to-[#3b82f6] text-white font-bold text-[0.82rem] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              quiz
            </span>
            <span>Test This Topic with Quick Quiz</span>
          </button>
        </section>

        {/* Right Conversation Stage (8 cols) */}
        <section className="lg:col-span-8 rounded-[10px] p-5 bg-light-surface-container-lowest dark:bg-gradient-to-br dark:from-[#0d121c]/95 dark:to-[#131b29]/95 border border-light-primary/30 dark:border-[#00f5d4]/35 dark:shadow-[inset_0_0_20px_rgba(0,245,212,0.05)] flex flex-col justify-between gap-4 min-h-[540px]">
          {/* Messages Feed */}
          <div className="flex flex-col gap-4 overflow-y-auto max-h-[560px] pr-1">
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex items-start justify-end gap-3">
                  <div className="max-w-xl px-4 py-3 rounded-[8px] bg-light-primary-container dark:bg-[#131b29] text-light-on-primary-container dark:text-[#f0f4fc] border border-light-primary/25 dark:border-[#9d4edd]/45">
                    <p className="text-[0.86rem] leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </p>
                  </div>
                  <SmartImage
                    src={DESIGN_IMAGES.avatarElena}
                    alt="Elena Vance"
                    className="w-8 h-8 rounded-full object-cover border-[1.5px] border-light-primary dark:border-[#00f5d4] shrink-0"
                    fallbackIcon="person"
                  />
                </div>
              ) : (
                <div key={msg.id} className="flex items-start gap-3">
                  <SmartImage
                    src={DESIGN_IMAGES.aiTutorOrb}
                    alt="Wryx AI Tutor"
                    className="w-8 h-8 rounded-full object-cover border-[1.5px] border-light-primary dark:border-[#00f5d4] shrink-0"
                    fallbackIcon="auto_awesome"
                  />
                  <div className="max-w-2xl px-4 py-3.5 rounded-[8px] bg-light-surface-container-low dark:bg-white/[0.02] border border-light-outline-variant dark:border-white/[0.08] flex flex-col gap-2.5 flex-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-v4-mono text-[0.72rem] uppercase tracking-[0.06em] text-light-primary dark:text-[#00f5d4]">
                        Wryx AI Tutor
                      </span>
                      {msg.sourceLabel ? (
                        <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant dark:text-[#7f8ea3]">
                          {msg.sourceLabel}
                        </span>
                      ) : null}
                    </div>

                    {msg.content ? (
                      <p className="text-[0.86rem] leading-relaxed text-light-on-surface dark:text-[#f0f4fc] text-pretty whitespace-pre-wrap">
                        {msg.content}
                      </p>
                    ) : (
                      <div className="flex items-center gap-2 text-light-on-surface-variant dark:text-[#7f8ea3] py-1">
                        <span className="w-2 h-2 rounded-full bg-light-primary dark:bg-[#00f5d4] animate-pulse" />
                        <span className="font-v4-mono text-xs">Analyzing your question...</span>
                      </div>
                    )}

                    {msg.formulaBlock ? (
                      <div className="px-3.5 py-2.5 rounded-[6px] bg-light-surface-container-lowest dark:bg-[#090c13] border border-light-outline-variant dark:border-white/[0.08]">
                        <code className="font-v4-mono text-[0.82rem] text-light-primary dark:text-[#00f5d4]">
                          {msg.formulaBlock}
                        </code>
                      </div>
                    ) : null}

                    {msg.followUpText ? (
                      <p className="text-[0.84rem] leading-relaxed text-light-on-surface-variant dark:text-[#7f8ea3] text-pretty">
                        {msg.followUpText}
                      </p>
                    ) : null}

                    {msg.followUps && msg.followUps.length > 0 ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {msg.followUps.map((chipText) => (
                          <button
                            key={chipText}
                            type="button"
                            onClick={() => void sendMessage(chipText)}
                            className="px-3 py-1.5 rounded-[6px] bg-light-surface-container-lowest dark:bg-white/[0.02] border border-light-outline-variant dark:border-white/[0.08] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-[#00f5d4] transition-colors cursor-pointer text-xs"
                          >
                            {chipText}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ),
            )}
            <div ref={chatEndRef} />
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="p-3 rounded-[6px] bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container flex items-center gap-2 text-xs"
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
            className="flex items-center gap-2 p-1.5 rounded-[6px] bg-light-surface-container-low dark:bg-[#090c13] border border-light-outline-variant dark:border-white/[0.08] focus-within:border-light-primary dark:focus-within:border-[#00f5d4] transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.pdf,.json"
              onChange={handleFileAttach}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach study material"
              className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] text-light-on-surface-variant dark:text-[#7f8ea3] hover:text-light-on-surface dark:hover:text-[#f0f4fc] transition-colors shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                attach_file
              </span>
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a follow-up question or paste a problem..."
              className="flex-1 bg-transparent border-none text-[0.84rem] text-light-on-surface dark:text-[#f0f4fc] placeholder:text-light-outline dark:placeholder:text-[#7f8ea3] focus:ring-0 outline-none min-w-0"
            />
            <button
              type="submit"
              disabled={isStreaming || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-light-primary text-white dark:bg-[#00f5d4] dark:text-black font-bold font-v4-mono text-[0.75rem] hover:opacity-95 transition-opacity shrink-0 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <span>{isStreaming ? 'Sending...' : 'Send'}</span>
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
