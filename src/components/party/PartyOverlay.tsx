import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useCallEngine } from '../calling/CallEngineProvider';
import { usePeerSpeaking } from '../../hooks/usePeerSpeaking';
import { useBackend } from '../../lib/backend';
import { usePartyActor, usePartyDetails } from '../../lib/party';
import { partyPresenceSummary } from '../../utils/party';
import { Icon } from '../Icon';
import { UserAvatar } from '../UserAvatar';

/**
 * Persistent floating party overlay. It lives inside the workspace app (which
 * never remounts across routes), so navigating, minimizing or opening PiP
 * never tears down the WebRTC session — the global call engine keeps the
 * media alive and this card only mirrors its state.
 */

interface PartyOverlayProps {
  partyId: string;
  onExpand: () => void;
  onLeave: () => void;
  onEnd: () => void;
}

export const PartyOverlay: React.FC<PartyOverlayProps> = ({
  partyId,
  onExpand,
  onLeave,
  onEnd,
}) => {
  const [expanded, setExpanded] = useState(true);
  const backend = useBackend();
  const actor = usePartyActor();
  const details = usePartyDetails(actor, partyId);
  const callEngine = useCallEngine();

  // Match party members to the live call roster so avatar rings can show the
  // real mic/speaking state (roster rows are keyed by participant id).
  const roster = backend.activeCallParticipants ?? [];
  const matchParticipant = (member: { name: string; email?: string }) => {
    const email = member.email?.trim().toLowerCase();
    const name = member.name.trim().toLowerCase();
    return (
      roster.find((person) => email && person.email?.trim().toLowerCase() === email) ??
      roster.find((person) => person.name.trim().toLowerCase() === name) ??
      null
    );
  };

  const activeMembers = (details?.members ?? []).filter(
    (member) => member.status === 'active'
  );
  const speakingSources = useMemo(() => {
    const sources = activeMembers.map((member) => {
      const participant = matchParticipant(member);
      const peerId = participant?.id ?? '';
      return {
        id: peerId,
        stream: peerId ? callEngine.remoteStreams.get(peerId) ?? null : null,
      };
    });
    sources.push({ id: 'self', stream: callEngine.localStream });
    return sources;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    details?.members,
    roster,
    callEngine.remoteStreams,
    callEngine.localStream,
  ]);
  const speaking = usePeerSpeaking(speakingSources, Boolean(callEngine.session));
  const selfSpeaking = speaking.has('self');

  const toggleMute = () => void callEngine.toggleAudio();
  const toggleCamera = () => void callEngine.toggleVideo();
  const toggleShare = () => {
    if (callEngine.trackState.screenSharing) void callEngine.stopScreenShare();
    else void callEngine.startScreenShare();
  };
  const toggleDeafen = () => callEngine.setDeafened(!callEngine.deafened);

  const summary = details
    ? partyPresenceSummary({
        onlineCount: details.onlineCount,
        memberCount: details.memberCount,
        maxParticipants: details.maxParticipants,
      })
    : 'Connecting…';
  // Deafen silences remote playback only; the local mic state is independent.
  const micOn = callEngine.trackState.audioEnabled;
  const speakerLabel = callEngine.session?.title ?? details?.name ?? 'Party';

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-gutter-sm">
      <AnimatePresence mode="wait" initial={false}>
        {expanded ? (
          <motion.aside
            key="expanded"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            aria-label="Party overlay"
            className="w-[320px] max-w-[calc(100vw-2.5rem)] rounded-2xl bg-dark-surface-container-low clay-panel border border-dark-secondary/30 p-gutter-md flex flex-col gap-gutter-sm"
          >
            <header className="flex items-start justify-between gap-gutter-sm">
              <div className="min-w-0">
                <div className="flex items-center gap-gutter-xs">
                  <span className="w-2 h-2 rounded-full bg-online shrink-0 animate-pulse" aria-hidden="true" />
                  <span className="font-label text-label-xs text-online uppercase tracking-wide">
                    Live party
                  </span>
                </div>
                <h2 className="font-headline text-headline-sm text-dark-on-surface truncate">
                  {details?.name ?? speakerLabel}
                </h2>
                <p className="font-body text-body-xs text-dark-on-surface-variant">
                  {summary} · {callEngine.elapsedLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Minimize party overlay"
                className="w-8 h-8 rounded-lg bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface shrink-0"
              >
                <Icon name="expand_more" size={18} />
              </button>
            </header>

            <ul className="flex flex-wrap gap-gutter-xs" aria-label="Party members">
              {activeMembers.slice(0, 8).map((member) => {
                const participant = matchParticipant(member);
                const peerId = participant?.id ?? '';
                const isSpeaking = peerId ? speaking.has(peerId) : false;
                const isSelf = member.isSelf;
                const memberSpeaking = isSelf ? selfSpeaking : isSpeaking;
                const muted = isSelf ? !callEngine.trackState.audioEnabled : participant?.isMuted === true;
                return (
                  <li key={member.userId} className="relative" title={member.name}>
                    <span
                      className={`block rounded-full ${
                        memberSpeaking ? 'ring-2 ring-online' : 'ring-1 ring-dark-outline-variant'
                      }`}
                    >
                      <UserAvatar
                        userId={member.userId}
                        name={member.name}
                        avatarUrl={member.avatar}
                        initials={member.initials}
                        className="w-9 h-9 rounded-full object-cover"
                      />
                    </span>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-dark-surface-container-low flex items-center justify-center ${
                        member.online ? 'bg-online' : 'bg-dark-outline'
                      }`}
                      aria-label={member.online ? 'Online' : 'Offline'}
                    />
                    {muted && (
                      <span className="absolute -top-1 -right-1 text-dark-error" aria-label="Muted">
                        <Icon name="mic_off" size={12} filled />
                      </span>
                    )}
                  </li>
                );
              })}
              {activeMembers.length > 8 && (
                <li className="w-9 h-9 rounded-full bg-dark-surface-container clay-pill flex items-center justify-center font-label text-label-xs text-dark-on-surface-variant">
                  +{activeMembers.length - 8}
                </li>
              )}
            </ul>

            <div className="flex items-center justify-between gap-gutter-xs">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
                aria-pressed={!micOn}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                  micOn
                    ? 'bg-dark-surface-container clay-pill text-dark-on-surface hover:text-dark-on-surface'
                    : 'bg-dark-error-container text-dark-on-error-container'
                }`}
              >
                <Icon name={micOn ? 'mic' : 'mic_off'} size={18} />
              </button>
              <button
                type="button"
                onClick={toggleDeafen}
                aria-label={callEngine.deafened ? 'Undeafen' : 'Deafen'}
                aria-pressed={callEngine.deafened}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                  callEngine.deafened
                    ? 'bg-dark-error-container text-dark-on-error-container'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:text-dark-on-surface'
                }`}
              >
                <Icon name={callEngine.deafened ? 'headphones_off' : 'headphones'} size={18} />
              </button>
              <button
                type="button"
                onClick={toggleCamera}
                aria-label={callEngine.trackState.videoEnabled ? 'Turn camera off' : 'Turn camera on'}
                aria-pressed={!callEngine.trackState.videoEnabled}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                  callEngine.trackState.videoEnabled
                    ? 'bg-dark-surface-container clay-pill text-dark-on-surface hover:text-dark-on-surface'
                    : 'bg-dark-error-container text-dark-on-error-container'
                }`}
              >
                <Icon name={callEngine.trackState.videoEnabled ? 'videocam' : 'videocam_off'} size={18} />
              </button>
              <button
                type="button"
                onClick={toggleShare}
                aria-label={callEngine.trackState.screenSharing ? 'Stop sharing screen' : 'Share screen'}
                aria-pressed={callEngine.trackState.screenSharing}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                  callEngine.trackState.screenSharing
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:text-dark-on-surface'
                }`}
              >
                <Icon name="present_to_all" size={18} />
              </button>
              <button
                type="button"
                onClick={onExpand}
                aria-label="Open party room"
                className="w-10 h-10 rounded-xl bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface hover:text-dark-secondary transition-colors"
              >
                <Icon name="open_in_full" size={18} />
              </button>
              <button
                type="button"
                onClick={onLeave}
                aria-label="Leave party"
                className="w-10 h-10 rounded-xl bg-dark-error-container text-dark-on-error-container flex items-center justify-center hover:brightness-110 transition-colors"
              >
                <Icon name="call_end" size={18} />
              </button>
            </div>

            {details?.canEnd && (
              <button
                type="button"
                onClick={onEnd}
                className="w-full py-1.5 rounded-lg bg-dark-surface-container clay-pill font-label text-label-sm text-dark-error hover:brightness-110 transition-colors"
              >
                End party for everyone
              </button>
            )}
          </motion.aside>
        ) : (
          <motion.button
            key="collapsed"
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={onExpand}
            aria-label="Expand party overlay"
            className="inline-flex items-center gap-gutter-sm pl-gutter-md pr-gutter-sm py-2 rounded-full bg-dark-surface-container-low clay-panel border border-dark-secondary/30 text-dark-on-surface hover:border-dark-secondary/60 transition-colors max-w-[calc(100vw-2.5rem)]"
          >
            <span className="w-2 h-2 rounded-full bg-online shrink-0 animate-pulse" aria-hidden="true" />
            <span className="font-label text-label-sm truncate max-w-[10rem]">
              {details?.name ?? speakerLabel}
            </span>
            <span className="font-mono text-mono-xs text-dark-on-surface-variant shrink-0">
              {details ? `${details.onlineCount} online` : ''}
            </span>
            <span className="w-7 h-7 rounded-full bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface-variant shrink-0">
              <Icon name="open_in_full" size={14} />
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
};