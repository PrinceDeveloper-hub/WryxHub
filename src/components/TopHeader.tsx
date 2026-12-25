import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from './Icon';
import { ThemeTogglePill } from './guest/ThemeTogglePill';
import { silk } from '@/lib/motion';

interface TopHeaderProps {
  searchPlaceholder: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onOpenMembers?: () => void;
  onStartMeeting?: () => void;
  compact?: boolean;
  inCall?: boolean;
  callTimer?: string;
  onEndCall?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  searchPlaceholder,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  compact: _compact = false,
  inCall = false,
  callTimer = '00:00:00',
  onEndCall,
}) => {
  void _compact;
  const [notifOpen, setNotifOpen] = useState(false);

  React.useEffect(() => {
    if (!notifOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notifOpen]);

  return (
    <header className="shrink-0 rounded-2xl bg-[var(--surface-solid)] border border-[var(--line)] shadow-xs px-gutter-md py-2.5 lg:px-gutter-lg flex flex-wrap items-center justify-between gap-gutter-sm lg:gap-gutter-md relative z-20 transition-colors duration-200">
      {/* Rounded-full Search Bar */}
      <div className="relative flex-1 min-w-[160px] max-w-xl">
        <Icon
          name="search"
          size={17}
          className="text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="w-full pl-10 pr-4 py-2 rounded-full bg-[#F8FAFC] dark:bg-[#161C24] border border-slate-200 dark:border-slate-800 font-body text-body-md text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/40 focus:border-[#0284C7] transition-colors duration-150"
        />
      </div>

      {/* Right Header Controls */}
      <div className="flex items-center gap-gutter-sm shrink-0">
        {inCall && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--status-online-soft)] border border-[var(--status-online-border)]/40">
            <span className="w-2 h-2 rounded-full bg-[var(--status-online)]" aria-hidden="true" />
            <span className="font-mono text-mono-sm text-[var(--status-online)] tabular-nums">
              {callTimer}
            </span>
          </div>
        )}

        {/* Shared Light / Dark theme toggle next to the notification bell */}
        <ThemeTogglePill layoutId="workspace-theme-thumb" />

        {/* Notification Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={`Notifications, ${notificationCount} unread`}
            aria-expanded={notifOpen}
            aria-haspopup="dialog"
            className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--surface-solid)] border border-[var(--line)] text-[var(--ink-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] transition-colors duration-150 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
          >
            <Icon name="notifications" size={18} />
            {notificationCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[var(--error-bg)] text-[var(--error-text)] flex items-center justify-center tabular-nums font-bold">
                <span className="font-label text-[10px]">{notificationCount}</span>
              </span>
            )}
          </button>

          <AnimatePresence>
            {notifOpen && (
              <motion.div
                {...silk.popover}
                className="absolute right-0 top-12 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-lg p-gutter-md flex flex-col gap-gutter-sm z-40"
              >
                <div className="flex items-center justify-between">
                  <span className="font-headline text-title-md text-[var(--text-primary)]">
                    Notifications
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearNotifications();
                      setNotifOpen(false);
                    }}
                    className="font-label text-label-sm text-[var(--accent-cobalt)] hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
                  >
                    Clear all
                  </button>
                </div>
                <div className="flex flex-col gap-gutter-xs text-body-sm">
                  <div className="p-gutter-sm rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                    <p className="text-[var(--text-secondary)]">
                      {notificationCount > 0
                        ? `You have ${notificationCount} unread notification${
                            notificationCount === 1 ? '' : 's'
                          }.`
                        : 'No notifications yet.'}
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* End Call when a call is active */}
        {inCall && (
          <motion.button
            type="button"
            {...silk.hover}
            {...silk.press}
            onClick={onEndCall}
            className="inline-flex items-center justify-center gap-gutter-xs sm:gap-gutter-sm px-gutter-md sm:px-gutter-lg py-gutter-sm rounded-xl bg-dark-error-container text-dark-on-error-container clay-btn-danger hover:opacity-95 transition-opacity duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-error"
          >
            <Icon name="call_end" size={18} />
            <span className="font-label text-label-md sm:text-label-lg whitespace-nowrap">End Call</span>
          </motion.button>
        )}
      </div>
    </header>
  );
};
