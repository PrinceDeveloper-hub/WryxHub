import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { IncomingCall } from '../../types';
import { Icon } from '../Icon';

interface IncomingCallPopupProps {
  calls: IncomingCall[];
  onAccept: (call: IncomingCall) => void;
  onDecline: (call: IncomingCall) => void;
}

const RING_INTERVAL_MS = 2400;

/** Plays a short two-tone ring while a call is ringing. */
function useRingtone(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let ctx: AudioContext | null = null;
    let timer: number | undefined;

    const play = () => {
      try {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        if (!ctx) ctx = new Ctor();
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
        gain.connect(ctx.destination);
        for (const [freq, offset] of [
          [880, 0],
          [660, 0.32],
        ] as const) {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;
          osc.connect(gain);
          osc.start(now + offset);
          osc.stop(now + offset + 0.4);
        }
      } catch {
        // Autoplay is blocked before the first user gesture. Keep the visual ring.
      }
    };

    play();
    timer = window.setInterval(play, RING_INTERVAL_MS);
    return () => {
      if (timer) window.clearInterval(timer);
      if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
    };
  }, [active]);
}

/** Full-screen incoming call card; Convex owns ringing/declined state. */
export const IncomingCallPopup: React.FC<IncomingCallPopupProps> = ({
  calls,
  onAccept,
  onDecline,
}) => {
  const call = calls[0];
  useRingtone(Boolean(call));

  return (
    <AnimatePresence>
      {call && (
        <motion.div
          key="incoming-call-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-gutter-lg bg-dark-surface-container-lowest/70 backdrop-blur-sm"
          aria-live="assertive"
        >
          <motion.article
            key={call.clientKey}
            role="alertdialog"
            aria-modal="true"
            aria-label={`Incoming ${call.kind} call from ${call.startedBy}`}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="w-full max-w-sm p-gutter-lg rounded-3xl bg-dark-surface-container-lowest clay-panel border border-dark-outline-variant/60 shadow-2xl flex flex-col items-center gap-gutter-md text-center"
          >
            <div className="relative flex items-center justify-center">
              <span className="absolute w-20 h-20 rounded-full bg-dark-primary-container/30 animate-ping" />
              <span className="relative w-16 h-16 rounded-full bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center">
                <Icon name={call.kind === 'video' ? 'videocam' : 'call'} size={30} />
              </span>
            </div>

            <div className="flex flex-col items-center gap-gutter-xs">
              <span className="font-label text-label-sm uppercase tracking-wide text-dark-on-surface-variant">
                Incoming {call.kind === 'video' ? 'video' : 'voice'} call
              </span>
              <span className="font-headline text-headline-sm text-dark-on-surface break-words">
                {call.startedBy}
              </span>
              {call.title && call.title !== call.startedBy && (
                <span className="font-body text-body-sm text-dark-on-surface-variant break-words">
                  {call.title}
                </span>
              )}
              {calls.length > 1 && (
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  +{calls.length - 1} more incoming {calls.length - 1 === 1 ? 'call' : 'calls'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-gutter-md w-full">
              <button
                type="button"
                onClick={() => onDecline(call)}
                className="py-gutter-md rounded-2xl bg-dark-error-container text-dark-on-error-container clay-btn-danger font-label text-label-md flex items-center justify-center gap-gutter-xs"
              >
                <Icon name="call_end" size={18} />
                Decline
              </button>
              <button
                type="button"
                onClick={() => onAccept(call)}
                className="py-gutter-md rounded-2xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md flex items-center justify-center gap-gutter-xs"
              >
                <Icon name={call.kind === 'video' ? 'videocam' : 'call'} size={18} />
                Accept
              </button>
            </div>
          </motion.article>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
