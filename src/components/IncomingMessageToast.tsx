import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { silkTransition } from '@/lib/motion';
import { Icon } from './Icon';
import { UserAvatar } from './UserAvatar';

export interface IncomingMessageToastData {
  id: string;
  threadId: string;
  senderUserId?: string;
  senderName: string;
  senderAvatar?: string;
  senderAvatarUpdatedAt?: number;
  senderInitials?: string;
  preview: string;
  timestamp?: string;
  isOnline: boolean;
}

interface IncomingMessageToastProps {
  toast: IncomingMessageToastData | null;
  onOpen: (threadId: string) => void;
  onDismiss: () => void;
  autoDismissMs?: number;
}

/**
 * Global incoming DM notification toast.
 * Positioned top-center on mobile and bottom-right on desktop (`z-50`),
 * pauses its auto-dismiss timer while hovered, and jumps straight to the
 * sender's conversation thread in `/inbox` when clicked.
 */
export const IncomingMessageToast: React.FC<IncomingMessageToastProps> = ({
  toast,
  onOpen,
  onDismiss,
  autoDismissMs = 5000,
}) => {
  const remainingRef = useRef(autoDismissMs);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const hoveredRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const startTimer = (delay: number) => {
    clearTimer();
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      startedAtRef.current = null;
      onDismiss();
    }, Math.max(0, delay));
  };

  useEffect(() => {
    if (!toast) {
      clearTimer();
      return;
    }
    remainingRef.current = autoDismissMs;
    hoveredRef.current = false;
    startTimer(autoDismissMs);
    return clearTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast?.id, autoDismissMs]);

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    hoveredRef.current = true;
    if (startedAtRef.current !== null) {
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      startedAtRef.current = null;
    }
    clearTimer();
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    hoveredRef.current = false;
    if (toast && remainingRef.current > 0) {
      startTimer(remainingRef.current);
    } else if (toast) {
      onDismiss();
    }
  };

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.96 }}
          transition={silkTransition.base}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          className="fixed top-4 inset-x-4 sm:top-auto sm:left-auto sm:bottom-5 sm:right-5 sm:w-full sm:max-w-sm z-50 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel border border-light-primary-container/35 dark:border-dark-primary/40 shadow-[0_18px_40px_rgba(15,23,42,0.18)] dark:shadow-[0_18px_42px_rgba(3,5,14,0.78)] flex items-stretch overflow-hidden"
        >
          <button
            type="button"
            onClick={() => onOpen(toast.threadId)}
            aria-label={`Open message from ${toast.senderName}`}
            className="flex-1 min-w-0 flex items-center gap-gutter-sm p-gutter-md pr-2 text-left hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary"
          >
            <span className="relative shrink-0">
              <UserAvatar
                userId={toast.senderUserId}
                name={toast.senderName}
                avatarUrl={toast.senderAvatar}
                avatarUpdatedAt={toast.senderAvatarUpdatedAt}
                initials={
                  toast.senderInitials || toast.senderName.slice(0, 2).toUpperCase()
                }
                className="w-11 h-11 rounded-full object-cover ring-2 ring-light-primary-container/25 dark:ring-dark-primary/35"
              />
              {toast.isOnline && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-online ring-2 ring-light-surface-container-low dark:ring-dark-surface-container-low shadow-[0_0_8px_rgba(16,185,129,0.65)]"
                />
              )}
            </span>

            <span className="flex-1 min-w-0 flex flex-col gap-1">
              <span className="flex items-center justify-between gap-2 min-w-0">
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {toast.senderName}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-primary-container/25 text-light-on-secondary-container dark:text-dark-primary font-label text-label-sm whitespace-nowrap shrink-0 tabular-nums">
                  <span>New message</span>
                  {toast.timestamp && <span className="opacity-75">• {toast.timestamp}</span>}
                </span>
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {toast.preview}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="shrink-0 w-10 flex items-center justify-center text-light-outline dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary"
          >
            <Icon name="close" size={18} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
