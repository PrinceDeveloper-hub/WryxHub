import { DESIGN_IMAGES } from '../data/studyData';
import { ScreenId } from '../types';
import { SmartImage } from './SmartImage';

interface EntryLaunchScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onLaunch: (destinationAfterBoot?: ScreenId) => void;
}

export function EntryLaunchScreen({
  isDark,
  onToggleTheme,
  onLaunch,
}: EntryLaunchScreenProps) {
  const scrollToFeatures = () => {
    const el = document.getElementById('features');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-x-hidden font-v4-sans bg-light-background dark:bg-[#07090e] v4-workspace-bg text-light-on-background dark:text-[#f0f4fc] selection:bg-[#00f5d4] selection:text-black">
      {/* Subtle ambient light orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#9d4edd]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 w-96 h-96 rounded-full bg-[#00f5d4]/10 blur-3xl"
      />

      {/* Top OS Entry Bar */}
      <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant dark:border-white/[0.08] bg-light-surface-container-lowest/85 dark:bg-[#0d121c]/60 backdrop-blur-md">
        <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-[38px] h-[38px] rounded-[8px] bg-gradient-to-br from-[#9d4edd] to-[#00f5d4] flex items-center justify-center text-black shadow-[0_0_15px_rgba(0,245,212,0.3)] shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                neurology
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[1.15rem] font-bold tracking-[-0.02em] leading-[1.1] text-light-on-surface dark:text-[#f0f4fc] whitespace-nowrap">
                WryxHub
              </span>
              <span className="font-v4-mono text-[0.65rem] text-light-primary dark:text-[#00f5d4] tracking-[0.12em] uppercase whitespace-nowrap">
                Study Zone OS
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              role="status"
              className="hidden sm:inline-flex items-center gap-1.5 font-v4-mono text-[0.72rem] px-3 py-1.5 rounded-full bg-light-success/10 dark:bg-[#06d6a0]/10 border border-light-success/30 dark:border-[#06d6a0]/30 text-light-success dark:text-[#06d6a0] whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-light-success dark:bg-[#06d6a0]" />
              <span>AI Core Ready</span>
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle dark and light theme"
              className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low dark:bg-[#131b29] border border-light-outline-variant dark:border-white/[0.08] text-light-on-surface dark:text-[#f0f4fc] hover:border-light-primary dark:hover:border-white/25 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero Stage */}
      <main className="relative z-10 w-full max-w-[1440px] mx-auto px-4 md:px-8 py-8 md:py-12 flex-1 flex flex-col justify-center gap-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-12">
          {/* Left Column: Narrative & Primary Launch Actions */}
          <div className="lg:col-span-6 flex flex-col gap-5">
            <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-[4px] bg-light-primary/10 dark:bg-[#00f5d4]/12 border border-light-primary/30 dark:border-[#00f5d4]/30">
              <span
                className="material-symbols-outlined text-[15px] text-light-primary dark:text-[#00f5d4]"
                aria-hidden="true"
              >
                auto_awesome
              </span>
              <span className="font-v4-mono text-[0.7rem] uppercase tracking-[0.08em] text-light-primary dark:text-[#00f5d4] whitespace-nowrap">
                Personal AI Learning Environment
              </span>
            </div>

            <h1 className="text-[2.4rem] md:text-[3.25rem] font-bold tracking-[-0.035em] leading-[1.06] text-light-on-surface dark:text-[#f0f4fc] text-balance">
              Your Space to Think, Learn &amp; Grow.
            </h1>

            <p className="text-base text-light-on-surface-variant dark:text-[#7f8ea3] text-pretty max-w-prose leading-relaxed">
              Step into a distraction-free, AI-powered study operating system. Master complex concepts with an adaptive tutor, test retention with smart quizzes, and track every milestone in real time.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => onLaunch('dashboard')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-[6px] bg-light-primary text-white dark:bg-[#00f5d4] dark:text-black font-bold font-v4-mono text-[0.8rem] uppercase tracking-[0.06em] dark:shadow-[0_0_24px_rgba(0,245,212,0.28)] hover:opacity-95 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  rocket_launch
                </span>
                <span>Launch Study Zone</span>
              </button>

              <button
                type="button"
                onClick={scrollToFeatures}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-[6px] bg-light-surface-container-lowest dark:bg-[#0d121c] text-light-on-surface dark:text-[#f0f4fc] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 active:scale-95 transition-all font-v4-mono text-[0.8rem] uppercase tracking-[0.06em] cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Explore Features</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_downward
                </span>
              </button>
            </div>
          </div>

          {/* Right Column: Hero Visual Frame */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <div className="relative w-full max-w-xl p-4 rounded-[10px] bg-light-surface-container-lowest dark:bg-gradient-to-br dark:from-[#0d121c]/95 dark:to-[#131b29]/95 border border-light-primary/30 dark:border-[#00f5d4]/35 dark:shadow-[inset_0_0_20px_rgba(0,245,212,0.05),0_24px_60px_rgba(0,0,0,0.45)]">
              <div className="relative overflow-hidden rounded-[6px] border border-light-outline-variant dark:border-white/[0.08] animate-float-slow">
                <SmartImage
                  src={DESIGN_IMAGES.entryHero3d}
                  alt="Futuristic 3D abstract illustration of floating knowledge prisms and glowing neural rings"
                  className="w-full aspect-[4/3] object-cover"
                  fallbackIcon="neurology"
                  fallbackLabel="Study Zone OS"
                />
              </div>
              <div className="mt-3.5 flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-[6px] bg-light-surface-container-low dark:bg-[#090c13] border border-light-outline-variant dark:border-white/[0.08]">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-primary dark:text-[#00f5d4] shrink-0"
                    aria-hidden="true"
                  >
                    bolt
                  </span>
                  <span className="font-v4-mono text-[0.75rem] text-light-on-surface dark:text-[#f0f4fc] truncate">
                    WRYX-OS v4.2 // STUDY KERNEL
                  </span>
                </div>
                <span className="font-v4-mono text-[0.72rem] uppercase text-light-success dark:text-[#06d6a0] shrink-0">
                  Ready
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Feature Highlights Grid */}
        <section
          id="features"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch pt-2"
        >
          <button
            type="button"
            onClick={() => onLaunch('tutor')}
            className="text-left h-full p-5 rounded-[10px] bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors flex flex-col gap-3 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-[8px] bg-light-primary/10 dark:bg-[#00f5d4]/12 border border-light-primary/20 dark:border-[#00f5d4]/25 flex items-center justify-center text-light-primary dark:text-[#00f5d4]">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                auto_awesome
              </span>
            </div>
            <h2 className="text-base font-bold text-light-on-surface dark:text-[#f0f4fc]">
              AI Tutor
            </h2>
            <p className="text-[0.8rem] text-light-on-surface-variant dark:text-[#7f8ea3] leading-relaxed">
              Instant step-by-step explanations, exam prep, and smart study note synthesis.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onLaunch('analytics')}
            className="text-left h-full p-5 rounded-[10px] bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors flex flex-col gap-3 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-[8px] bg-electric-blue/10 dark:bg-[#3b82f6]/15 border border-electric-blue/25 flex items-center justify-center text-electric-blue dark:text-[#3b82f6]">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                analytics
              </span>
            </div>
            <h2 className="text-base font-bold text-light-on-surface dark:text-[#f0f4fc]">
              Quiz Analytics
            </h2>
            <p className="text-[0.8rem] text-light-on-surface-variant dark:text-[#7f8ea3] leading-relaxed">
              Pinpoint strong subjects and surface weak topics with actionable accuracy insights.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onLaunch('focus')}
            className="text-left h-full p-5 rounded-[10px] bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors flex flex-col gap-3 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-[8px] bg-violet-glow/10 dark:bg-[#9d4edd]/15 border border-violet-glow/25 flex items-center justify-center text-violet-glow dark:text-[#9d4edd]">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                timer
              </span>
            </div>
            <h2 className="text-base font-bold text-light-on-surface dark:text-[#f0f4fc]">
              Focus Sessions
            </h2>
            <p className="text-[0.8rem] text-light-on-surface-variant dark:text-[#7f8ea3] leading-relaxed">
              Deep-work 25m and 50m intervals with ambient progress rings and daily tracking.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onLaunch('leaderboard')}
            className="text-left h-full p-5 rounded-[10px] bg-light-surface-container-lowest dark:bg-[#0d121c] border border-light-outline-variant dark:border-white/[0.08] hover:border-light-primary dark:hover:border-[#00f5d4]/50 transition-colors flex flex-col gap-3 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-[8px] bg-light-warning/10 dark:bg-[#ffb703]/12 border border-light-warning/25 dark:border-[#ffb703]/30 flex items-center justify-center text-light-warning dark:text-[#ffb703]">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                emoji_events
              </span>
            </div>
            <h2 className="text-base font-bold text-light-on-surface dark:text-[#f0f4fc]">
              Leaderboard
            </h2>
            <p className="text-[0.8rem] text-light-on-surface-variant dark:text-[#7f8ea3] leading-relaxed">
              Stay motivated with weekly study streaks, XP rewards, and friendly peer rankings.
            </p>
          </button>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 w-full border-t border-light-outline-variant dark:border-white/[0.08] bg-light-surface-container-lowest/70 dark:bg-[#0d121c]/60 backdrop-blur-md">
        <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <span className="font-v4-mono text-[0.72rem] uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-[#7f8ea3]">
            WryxHub Multi-Zone Workspace • Study Zone
          </span>
          <span className="font-v4-mono text-[0.72rem] uppercase tracking-[0.08em] text-light-success dark:text-[#06d6a0]">
            Session Ready
          </span>
        </div>
      </footer>
    </div>
  );
}
