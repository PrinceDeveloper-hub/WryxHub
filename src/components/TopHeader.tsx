import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from './Icon';

interface TopHeaderProps {
  searchPlaceholder: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onOpenMembers: () => void;
  onStartMeeting: () => void;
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
  onOpenMembers,
  onStartMeeting,
  compact: _compact = false,
  inCall = false,
  callTimer = '00:24:18',
  onEndCall,
}) => {
  void _compact;
  const [notifOpen, setNotifOpen] = useState(false);

  return (
    <header className="shrink-0 rounded-2xl bg-dark-surface-container-low clay-panel px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md relative z-20">
      {/* Wide Search Bar */}
      <div className="relative flex-1 min-w-[200px] max-w-2xl">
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

        {/* Notification Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={`Notifications, ${notificationCount} unread`}
            className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-secondary transition-colors duration-150"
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
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="absolute right-0 top-12 w-72 rounded-2xl bg-dark-surface-container clay-panel p-gutter-md flex flex-col gap-gutter-sm z-40"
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
                    className="font-label text-label-sm text-dark-secondary hover:underline"
                  >
                    Clear all
                  </button>
                </div>
                <div className="flex flex-col gap-gutter-xs text-body-sm">
                  <div className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset">
                    <p className="text-dark-on-surface font-medium">Riya Sharma invited you</p>
                    <p className="text-dark-on-surface-variant">Crystal Citadel Raid voice party</p>
                  </div>
                  <div className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset">
                    <p className="text-dark-on-surface font-medium">DevSquad Sprint Sync</p>
                    <p className="text-dark-on-surface-variant">Today at 4:30 PM · General Room</p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Friends / Members Icon */}
        <button
          type="button"
          onClick={onOpenMembers}
          aria-label="Friends and members"
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-secondary transition-colors duration-150"
        >
          <Icon name="group" size={20} />
        </button>

        {/* Start Meeting or End Call */}
        {inCall ? (
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={onEndCall}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-dark-error-container text-dark-on-error-container clay-btn-danger hover:opacity-95 transition-opacity duration-150 whitespace-nowrap shrink-0"
          >
            <Icon name="call_end" size={18} />
            <span className="font-label text-label-lg whitespace-nowrap">End Call</span>
          </motion.button>
        ) : (
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={onStartMeeting}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-navy-action text-on-navy-action clay-btn-teal hover:opacity-95 transition-opacity duration-150 whitespace-nowrap shrink-0"
          >
            <Icon name="videocam" size={18} />
            <span className="font-label text-label-lg whitespace-nowrap">Start Meeting</span>
          </motion.button>
        )}
      </div>
    </header>
  );
};
