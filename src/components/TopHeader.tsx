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
  callTimer = '00:24:18',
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
    <header className="shrink-0 rounded-2xl bg-dark-surface-container-low clay-panel px-gutter-md py-gutter-sm lg:px-gutter-lg lg:py-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm lg:gap-gutter-md relative z-20">
      {/* Wide Search Bar */}
      <div className="relative flex-1 min-w-[160px] max-w-2xl">
        <Icon
          name="search"
          size={20}
          className="text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="w-full pl-10 pr-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/50 transition-colors duration-150"
        />
      </div>

      {/* Right Header Controls */}
      <div className="flex items-center gap-gutter-sm shrink-0">
        {inCall && (
          <div className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container clay-pill">
            <span className="w-2 h-2 rounded-full bg-online" aria-hidden="true" />
            <span className="font-mono text-mono-sm text-dark-tertiary tabular-nums">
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
            className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-secondary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
          >
            <Icon name="notifications" size={20} />
            {notificationCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-dark-error-container text-dark-on-error-container flex items-center justify-center tabular-nums">
                <span className="font-label text-label-sm">{notificationCount}</span>
              </span>
            )}
          </button>

          <AnimatePresence>
            {notifOpen && (
              <motion.div
                {...silk.popover}
                className="absolute right-0 top-12 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-dark-surface-container clay-panel p-gutter-md flex flex-col gap-gutter-sm z-40"
              >
                <div className="flex items-center justify-between">
                  <span className="font-headline text-title-md text-dark-on-surface">
                    Notifications
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearNotifications();
                      setNotifOpen(false);
                    }}
                    className="font-label text-label-sm text-dark-secondary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
                  >
                    Clear all
                  </button>
                </div>
                <div className="flex flex-col gap-gutter-xs text-body-sm">
                  <div className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset">
                    <p className="text-dark-on-surface-variant">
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
