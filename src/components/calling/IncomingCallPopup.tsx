import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { IncomingCall } from '../../types';
import { Icon } from '../Icon';

interface IncomingCallPopupProps {
  calls: IncomingCall[];
  onAccept: (call: IncomingCall) => void;
  onDecline: (call: IncomingCall) => void;
}

/** Discord-style incoming call cards; Convex owns ringing/declined state. */
export const IncomingCallPopup: React.FC<IncomingCallPopupProps> = ({
  calls,
  onAccept,
  onDecline,
}) => (
  <div
    className="fixed bottom-gutter-lg left-gutter-lg z-[80] flex flex-col gap-gutter-sm pointer-events-none"
    aria-live="polite"
  >
    <AnimatePresence initial={false}>
      {calls.slice(0, 3).map((call) => (
        <motion.article
          key={call.clientKey}
          initial={{ opacity: 0, x: -18, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: -18, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          className="pointer-events-auto w-72 p-gutter-md rounded-2xl bg-dark-surface-container-lowest clay-panel border border-dark-outline-variant/60 shadow-xl flex flex-col gap-gutter-sm"
        >
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="w-10 h-10 rounded-full bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center shrink-0">
              <Icon name={call.kind === 'video' ? 'videocam' : 'headphones'} size={19} />
            </span>
            <div className="min-w-0 flex-1">
              <span className="block font-label text-label-md text-dark-on-surface truncate">
                {call.startedBy} is calling
              </span>
              <span className="block font-body text-body-sm text-dark-on-surface-variant truncate">
                {call.title}
              </span>
            </div>
            <span className="w-2 h-2 rounded-full bg-online ring-2 ring-dark-primary-container/40 shrink-0" />
          </div>
          <div className="grid grid-cols-2 gap-gutter-xs">
            <button
              type="button"
              onClick={() => onDecline(call)}
              className="py-gutter-xs rounded-xl bg-dark-error-container text-dark-on-error-container clay-btn-danger font-label text-label-md"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => onAccept(call)}
              className="py-gutter-xs rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
            >
              Join
            </button>
          </div>
        </motion.article>
      ))}
    </AnimatePresence>
  </div>
);
