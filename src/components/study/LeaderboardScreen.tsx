import { LeaderboardEntry, MissionTask, ScreenId } from './types';
import { SmartImage } from './SmartImage';
import { WorkspaceShell } from './WorkspaceShell';

interface LeaderboardScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  missions: MissionTask[];
  leaderboard: LeaderboardEntry[];
  userName: string;
  totalXp: number;
  avgAccuracy: number;
  totalQuizzes: number;
}

export function LeaderboardScreen({
  isDark,
  onToggleTheme,
  onNavigate,
  missions,
  leaderboard,
  userName,
  totalXp,
  avgAccuracy,
  totalQuizzes,
}: LeaderboardScreenProps) {
  const rank1 = leaderboard[0];
  const rank2 = leaderboard[1];
  const rank3 = leaderboard[2];

  const headerContent = (
    <header className="sticky top-0 z-20 min-h-[70px] border-b border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] bg-light-surface-container-lowest/85 [.study-theme-dark_&]:bg-[#0d121c]/60 backdrop-blur-md flex items-center justify-between px-4 md:px-8 py-3 gap-4 shrink-0">
      <div className="flex flex-col min-w-0">
        <span className="text-base font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
          Study Zone Leaderboard
        </span>
        <span className="font-v4-mono text-[0.68rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] uppercase tracking-[0.08em] truncate">
          {leaderboard.length === 0
            ? 'Peer rankings are not connected yet'
            : 'Weekly peer rankings, streaks, and XP'}
        </span>
      </div>

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label="Toggle theme"
        className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] hover:border-light-primary [.study-theme-dark_&]:hover:border-white/25 transition-colors cursor-pointer shrink-0"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          {isDark ? 'light_mode' : 'dark_mode'}
        </span>
      </button>
    </header>
  );

  return (
    <WorkspaceShell
      activeScreen="leaderboard"
      onNavigate={onNavigate}
      missions={missions}
      headerContent={headerContent}
    >
      <main className="flex-1 p-4 md:px-8 md:py-6 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
        {leaderboard.length === 0 ? (
          <>
            <section className="rounded-[10px] p-6 md:p-8 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-gradient-to-br [.study-theme-dark_&]:from-[#0d121c]/95 [.study-theme-dark_&]:to-[#131b29]/95 border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/35 [.study-theme-dark_&]:shadow-[inset_0_0_20px_rgba(0,245,212,0.05)] flex flex-col items-center text-center gap-4">
              <div className="w-14 h-14 rounded-[10px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/12 border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/30 flex items-center justify-center text-light-primary [.study-theme-dark_&]:text-[#00f5d4]">
                <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                  leaderboard
                </span>
              </div>
              <div className="flex flex-col gap-1.5 max-w-lg">
                <h1 className="text-[1.05rem] font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                  Leaderboard data is not connected yet
                </h1>
                <p className="text-[0.82rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] leading-relaxed text-pretty">
                  Real student rankings need leaderboard data from the Study Zone backend. No
                  sample scores or names are shown here.
                </p>
              </div>
            </section>

            <section className="rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                  Your Local Session
                </h2>
                <span className="font-v4-mono text-[0.7rem] uppercase tracking-[0.06em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Not ranked until backend data is ready
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-1">
                  <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    Learner
                  </span>
                  <span className="text-sm font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
                    {userName}
                  </span>
                </div>
                <div className="p-4 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-1">
                  <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    XP Earned
                  </span>
                  <span className="font-v4-mono text-xl font-bold text-light-primary [.study-theme-dark_&]:text-[#00f5d4] tabular-nums">
                    {totalXp}
                  </span>
                </div>
                <div className="p-4 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-1">
                  <span className="font-v4-mono text-[0.65rem] uppercase tracking-[0.1em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    Quiz Accuracy
                  </span>
                  <span className="font-v4-mono text-xl font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums">
                    {avgAccuracy}%{' '}
                    <span className="text-xs font-normal text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                      ({totalQuizzes} {totalQuizzes === 1 ? 'quiz' : 'quizzes'})
                    </span>
                  </span>
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            {/* Top 3 Podium */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              {rank2 ? (
                <article
                  className={`order-2 md:order-1 h-full p-5 rounded-[10px] flex flex-col items-center text-center gap-2.5 ${
                    rank2.isCurrentUser
                      ? 'bg-light-primary/5 [.study-theme-dark_&]:bg-gradient-to-br [.study-theme-dark_&]:from-[#0d121c]/95 [.study-theme-dark_&]:to-[#131b29]/95 border border-light-primary [.study-theme-dark_&]:border-[#00f5d4]/50 [.study-theme-dark_&]:shadow-[inset_0_0_20px_rgba(0,245,212,0.05)]'
                      : 'bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]'
                  }`}
                >
                  <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.06em] px-2.5 py-0.5 rounded-[4px] bg-light-primary/10 [.study-theme-dark_&]:bg-[#00f5d4]/12 border border-light-primary/30 [.study-theme-dark_&]:border-[#00f5d4]/30 text-light-primary [.study-theme-dark_&]:text-[#00f5d4] tabular-nums">
                    #2{rank2.isCurrentUser ? ' • You' : ''}
                  </span>
                  <SmartImage
                    src={rank2.avatar}
                    alt={rank2.name}
                    className="w-16 h-16 rounded-full object-cover border-2 border-light-primary [.study-theme-dark_&]:border-[#00f5d4]"
                    fallbackIcon="person"
                  />
                  <h2 className="text-base font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                    {rank2.name}
                  </h2>
                  <span className="font-v4-mono text-2xl font-bold text-light-primary [.study-theme-dark_&]:text-[#00f5d4] tabular-nums">
                    {rank2.points.toLocaleString()} pts
                  </span>
                  <span className="font-v4-mono text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    {rank2.streakDays}d streak • {rank2.avgAccuracy}% quiz avg
                  </span>
                </article>
              ) : null}

              {rank1 ? (
                <article
                  className={`order-1 md:order-2 h-full p-5 rounded-[10px] flex flex-col items-center text-center gap-2.5 ${
                    rank1.isCurrentUser
                      ? 'bg-light-primary/5 [.study-theme-dark_&]:bg-gradient-to-br [.study-theme-dark_&]:from-[#0d121c]/95 [.study-theme-dark_&]:to-[#131b29]/95 border border-light-primary [.study-theme-dark_&]:border-[#00f5d4]/50'
                      : 'bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-[#9F6607]/40 [.study-theme-dark_&]:border-[#ffb703]/40'
                  }`}
                >
                  <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.06em] px-2.5 py-0.5 rounded-[4px] bg-[#9F6607]/10 [.study-theme-dark_&]:bg-[#ffb703]/12 border border-[#9F6607]/30 [.study-theme-dark_&]:border-[#ffb703]/30 text-[#9F6607] [.study-theme-dark_&]:text-[#ffb703] tabular-nums">
                    #1 • Leader{rank1.isCurrentUser ? ' (You)' : ''}
                  </span>
                  <SmartImage
                    src={rank1.avatar}
                    alt={rank1.name}
                    className="w-16 h-16 rounded-full object-cover border-2 border-[#9F6607] [.study-theme-dark_&]:border-[#ffb703]"
                    fallbackIcon="person"
                  />
                  <h2 className="text-base font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                    {rank1.name}
                  </h2>
                  <span className="font-v4-mono text-2xl font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums">
                    {rank1.points.toLocaleString()} pts
                  </span>
                  <span className="font-v4-mono text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    {rank1.streakDays}d streak • {rank1.avgAccuracy}% quiz avg
                  </span>
                </article>
              ) : null}

              {rank3 ? (
                <article className="order-3 h-full p-5 rounded-[10px] bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col items-center text-center gap-2.5">
                  <span className="font-v4-mono text-[0.68rem] uppercase tracking-[0.06em] px-2.5 py-0.5 rounded-[4px] bg-light-surface-container-low [.study-theme-dark_&]:bg-[#131b29] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] tabular-nums">
                    #3{rank3.isCurrentUser ? ' • You' : ''}
                  </span>
                  <SmartImage
                    src={rank3.avatar}
                    alt={rank3.name}
                    className="w-16 h-16 rounded-full object-cover border border-light-outline-variant [.study-theme-dark_&]:border-white/20"
                    fallbackIcon="person"
                  />
                  <h2 className="text-base font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                    {rank3.name}
                  </h2>
                  <span className="font-v4-mono text-2xl font-bold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] tabular-nums">
                    {rank3.points.toLocaleString()} pts
                  </span>
                  <span className="font-v4-mono text-[0.72rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                    {rank3.streakDays}d streak • {rank3.avgAccuracy}% quiz avg
                  </span>
                </article>
              ) : null}
            </section>

            {/* Full Rankings List */}
            <section className="rounded-[10px] p-5 bg-light-surface-container-lowest [.study-theme-dark_&]:bg-[#0d121c] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08] flex flex-col gap-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h1 className="text-[0.95rem] font-bold tracking-[-0.01em] text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]">
                  Weekly Rankings
                </h1>
                <span className="font-v4-mono text-[0.7rem] uppercase tracking-[0.06em] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]">
                  Resets Sunday 11:59 PM
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {leaderboard.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={
                      entry.isCurrentUser
                        ? 'flex items-center justify-between gap-3 px-4 py-3 rounded-[8px] bg-light-primary/5 [.study-theme-dark_&]:bg-[#00f5d4]/[0.05] border border-light-primary [.study-theme-dark_&]:border-[#00f5d4]'
                        : 'flex items-center justify-between gap-3 px-4 py-3 rounded-[8px] bg-light-surface-container-low [.study-theme-dark_&]:bg-white/[0.02] border border-light-outline-variant [.study-theme-dark_&]:border-white/[0.08]'
                    }
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-v4-mono text-sm w-5 text-center tabular-nums shrink-0 ${
                          entry.isCurrentUser
                            ? 'text-light-primary [.study-theme-dark_&]:text-[#00f5d4] font-bold'
                            : idx === 0
                              ? 'text-[#9F6607] [.study-theme-dark_&]:text-[#ffb703] font-bold'
                              : 'text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <SmartImage
                        src={entry.avatar}
                        alt={entry.name}
                        className={`w-9 h-9 rounded-full object-cover shrink-0 ${
                          entry.isCurrentUser
                            ? 'border-[1.5px] border-light-primary [.study-theme-dark_&]:border-[#00f5d4]'
                            : 'border border-light-outline-variant [.study-theme-dark_&]:border-white/15'
                        }`}
                        fallbackIcon="person"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-semibold text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc] truncate">
                          {entry.name}
                          {entry.isCurrentUser ? ' (You)' : ''}
                        </span>
                        <span className="font-v4-mono text-[0.7rem] text-light-on-surface-variant [.study-theme-dark_&]:text-[#7f8ea3] truncate">
                          {entry.streakDays}d streak • {entry.avgAccuracy}% accuracy
                        </span>
                      </div>
                    </div>
                    <span
                      className={`font-v4-mono text-sm font-bold tabular-nums shrink-0 ${
                        entry.isCurrentUser
                          ? 'text-light-primary [.study-theme-dark_&]:text-[#00f5d4]'
                          : 'text-light-on-surface [.study-theme-dark_&]:text-[#f0f4fc]'
                      }`}
                    >
                      {entry.points.toLocaleString()} pts
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </WorkspaceShell>
  );
}
