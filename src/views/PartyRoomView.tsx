import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { silk } from '@/lib/motion';
import type { CallParticipant, WebRTCRoomConfig, WorkspaceScreen } from '../types';
import type { PartyDetails, PartyMessage } from '../lib/party';
import {
  deletePartyMessageAction,
  editPartyMessageAction,
  invitePartyMemberAction,
  joinPartyAction,
  removePartyMemberAction,
  sendPartyMessageAction,
  setPartyMemberRoleAction,
  transferPartyOwnershipAction,
  updatePartySettingsAction,
  usePartyActor,
  usePartyDetails,
  usePartyMessages,
} from '../lib/party';
import {
  describePartyError,
  formatPartyClock,
  groupPartyMessages,
  partyPresenceSummary,
  type GroupedPartyMessage,
  type PartyMessageLike,
} from '../utils/party';
import { useBackend } from '../lib/backend';
import { useCallEngine } from '../components/calling/CallEngineProvider';
import { WebRTCStage } from '../components/calling/WebRTCStage';
import type { WebRTCStageActions } from '../components/calling/WebRTCStage';
import { usePeerSpeaking } from '../hooks/usePeerSpeaking';
import { Icon } from '../components/Icon';
import { UserAvatar } from '../components/UserAvatar';
import { MotionMain } from '../components/MotionShell';
import {
  CreatePartyInput,
  EndPartyConfirmModal,
  InvitePartyModal,
  PartySettingsModal,
} from '../components/party/PartyModals';

/**
 * The dedicated party room: main video/screen stage, chat side panel, member
 * panel with moderation, and bottom media controls. Media is presentation
 * only — the global call engine (mounted above the router) owns the WebRTC
 * session, so navigating away or minimizing leaves the party connected and
 * shows the floating overlay instead.
 */

interface PartyRoomViewProps {
  partyId: string;
  webRTCConfig: WebRTCRoomConfig | null;
  /** True when this client's media session is the party's call room. */
  mediaJoined: boolean;
  participants: CallParticipant[];
  caller: { name: string; email?: string };
  /** Starts (or re-starts) the media session and stays on this screen. */
  onJoinMedia: (partyId: string, title: string) => void;
  onLeave: () => void;
  onEndParty: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (message: string) => void;
}

export const PartyRoomView: React.FC<PartyRoomViewProps> = (props) => {
  const backend = useBackend();
  if (!backend.enabled) {
    return (
      <MotionMain className="lg:col-span-2 h-full flex items-center justify-center p-gutter-lg">
        <div className="max-w-md text-center rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg flex flex-col gap-gutter-md">
          <Icon name="cloud_off" size={36} className="text-dark-on-surface-variant mx-auto" />
          <h1 className="font-headline text-headline-md text-dark-on-surface">
            Party rooms need a live backend
          </h1>
          <p className="font-body text-body-md text-dark-on-surface-variant">
            Set VITE_SUPABASE_URL to join real-time parties.
          </p>
        </div>
      </MotionMain>
    );
  }
  return <PartyRoomContent {...props} />;
};

const PartyRoomContent: React.FC<PartyRoomViewProps> = ({
  partyId,
  webRTCConfig,
  mediaJoined,
  participants,
  caller,
  onJoinMedia,
  onLeave,
  onEndParty,
  onNavigate,
  onShowToast,
}) => {
  const backend = useBackend();
  const actor = usePartyActor();
  const details = usePartyDetails(actor, partyId);
  const messageRows = usePartyMessages(actor, partyId);
  const callEngine = useCallEngine();

  const [rightTab, setRightTab] = useState<'chat' | 'members'>('chat');
  const [panelOpen, setPanelOpen] = useState(false);
  // Theater mode collapses the sidebar so the stage (esp. screen shares)
  // expands across the full width.
  const [theater, setTheater] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [chatSending, setChatSending] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const stageActionsRef = useRef<WebRTCStageActions | null>(null);

  const messages = useMemo<PartyMessage[]>(() => messageRows ?? [], [messageRows]);
  const grouped = useMemo(() => groupPartyMessages(messages), [messages]);
  const chatLoading = messageRows === undefined;

  // Keep the chat pinned to the newest line while the party is live.
  useEffect(() => {
    const node = chatScrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, rightTab, panelOpen]);

  // Speaking rings for the member list: map members to their call roster rows.
  const matchParticipant = (member: { name: string; email?: string }) => {
    const email = member.email?.trim().toLowerCase();
    const name = member.name.trim().toLowerCase();
    return (
      participants.find((person) => email && person.email?.trim().toLowerCase() === email) ??
      participants.find((person) => person.name.trim().toLowerCase() === name) ??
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
  }, [details?.members, participants, callEngine.remoteStreams, callEngine.localStream]);
  const speaking = usePeerSpeaking(speakingSources, mediaJoined);

  // Enrich the call roster with user ids so every tile avatar resolves through
  // the shared avatar directory. Safe before the early returns: details?.members
  // is optional-chained and defaults to [] while loading/not-found/ended.
  const stageParticipants = useMemo(() => {
    const members = details?.members ?? [];
    return participants.map((person) => {
      const email = person.email?.trim().toLowerCase();
      const name = person.name.trim().toLowerCase();
      const member =
        members.find((row) => email && row.email?.trim().toLowerCase() === email) ??
        members.find((row) => row.name.trim().toLowerCase() === name);
      return member?.userId ? { ...person, userId: member.userId } : person;
    });
  }, [participants, details?.members]);

  const runAction = async (
    key: string,
    run: () => Promise<{ ok: boolean; message: string }>,
    options?: { silent?: boolean }
  ) => {
    setBusyKey(key);
    try {
      const result = await run();
      if (!result.ok || !options?.silent) onShowToast(result.message);
      return result;
    } catch (error) {
      onShowToast(describePartyError(error));
      return { ok: false, message: describePartyError(error) };
    } finally {
      setBusyKey(null);
    }
  };

  const enterRoom = async (): Promise<{ ok: boolean; message: string }> => {
    if (!actor || !details) return { ok: false, message: 'Party is not ready yet.' };
    if (!details.joined) {
      const result = await joinPartyAction(actor, partyId);
      if (!result.ok) return result;
    }
    onJoinMedia(partyId, details.name);
    return { ok: true, message: '' };
  };

  const submitChat = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !actor || chatSending) return;
    setChatSending(true);
    try {
      if (editingId) {
        const result = await editPartyMessageAction(actor, partyId, editingId, text);
        if (!result.ok) onShowToast(result.message);
        else setEditingId(null);
      } else {
        const result = await sendPartyMessageAction(actor, partyId, text);
        if (!result.ok) onShowToast(result.message);
      }
      setDraft('');
    } finally {
      setChatSending(false);
    }
  };

  const startEdit = (message: PartyMessageLike) => {
    setEditingId(message.id);
    setDraft(message.text);
    setRightTab('chat');
    setPanelOpen(true);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft('');
  };

  const removeMessage = async (message: PartyMessageLike) => {
    if (!actor) return;
    if (!window.confirm('Delete this message for everyone?')) return;
    await runAction(`msg-del:${message.id}`, () =>
      deletePartyMessageAction(actor, partyId, message.id)
    );
  };

  const handleSaveSettings = async (input: CreatePartyInput) => {
    if (!actor || !details) return { ok: false, message: 'Not ready yet.' };
    return runAction('party-settings', () =>
      updatePartySettingsAction(actor, partyId, {
        partyName: input.partyName,
        description: input.description,
        visibility: input.visibility,
        maxMembers: input.maxMembers,
      })
    );
  };

  const inviteMember = async (input: { inviteeUserId?: string; identifier?: string }) => {
    if (!actor) return { ok: false, message: 'Signed-in members only.' };
    return invitePartyMemberAction(actor, partyId, input);
  };

  // ============ States: loading / ended / private / not joined ============

  if (details === undefined) {
    return (
      <MotionMain className="lg:col-span-2 h-full flex items-center justify-center">
        <div className="flex flex-col items-center gap-gutter-sm">
          <span className="block h-10 w-10 animate-spin rounded-full border-b-2 border-dark-primary" />
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            Loading party…
          </span>
        </div>
      </MotionMain>
    );
  }

  if (details === null) {
    return (
      <PartyStateShell
        icon="lock"
        title="Party unavailable"
        body="This party is private or no longer exists. Ask a member for an invitation."
        actionLabel="Back to parties"
        onAction={() => onNavigate('party')}
      />
    );
  }

  if (details.status === 'ended') {
    return (
      <PartyStateShell
        icon="flag"
        title={`${details.name} has ended`}
        body="This party is no longer active. Browse live parties to join the next one."
        actionLabel="Back to parties"
        onAction={() => onNavigate('party')}
      />
    );
  }

  // Header connection pill (the stage no longer renders it in party rooms).
  const connectionLabel =
    callEngine.connectionState === 'connected'
      ? 'Connected · P2P mesh'
      : callEngine.connectionState === 'failed'
        ? 'Connection failed'
        : callEngine.connectionState === 'disconnected'
          ? 'Reconnecting…'
          : 'Connecting…';
  const connectionDotClass =
    callEngine.connectionState === 'connected'
      ? 'bg-online'
      : callEngine.connectionState === 'failed'
        ? 'bg-dark-error'
        : 'bg-amber-400';

  const summary = partyPresenceSummary({
    onlineCount: details.onlineCount,
    memberCount: details.memberCount,
    maxParticipants: details.maxParticipants,
  });

  const stageReady = Boolean(webRTCConfig?.configured) && mediaJoined;

  const sidePanel = (
    <SidePanel
      rightTab={rightTab}
      onRightTab={setRightTab}
      details={details}
      messages={messages}
      grouped={grouped}
      chatLoading={chatLoading}
      chatScrollRef={chatScrollRef}
      draft={draft}
      onDraftChange={setDraft}
      editingId={editingId}
      chatSending={chatSending}
      onSubmitChat={submitChat}
      onStartEdit={startEdit}
      onCancelEdit={cancelEdit}
      onDeleteMessage={removeMessage}
      speaking={speaking}
      matchParticipant={matchParticipant}
      busyKey={busyKey}
      onRoleChange={(member, role) =>
        actor &&
        void runAction(`role:${member.userId}`, () =>
          setPartyMemberRoleAction(actor, partyId, member.userId, role)
        )
      }
      onTransfer={(member) =>
        actor &&
        window.confirm(`Transfer ownership to ${member.name}?`) &&
        void runAction(`transfer:${member.userId}`, () =>
          transferPartyOwnershipAction(actor, partyId, member.userId)
        )
      }
      onRemove={(member) =>
        actor &&
        window.confirm(`Remove ${member.name} from the party?`) &&
        void runAction(`remove:${member.userId}`, () =>
          removePartyMemberAction(actor, partyId, member.userId)
        )
      }
      onInvite={() => setShowInvite(true)}
    />
  );

  return (
    <>
      <MotionMain className="lg:col-span-2 h-full w-full min-w-0 flex flex-col overflow-hidden">
        {/* Header: flush bar — no nested card — with the connection pill beside LIVE */}
        <header className="shrink-0 border-b border-dark-outline-variant/40 bg-dark-surface-container-low/50 px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('party')}
              aria-label="Back to parties"
              className="w-9 h-9 rounded-lg bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface shrink-0"
            >
              <Icon name="arrow_back" size={18} />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-gutter-sm">
                <h1 className="font-title text-title-md text-dark-on-surface truncate">
                  {details.name}
                </h1>
                <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-online animate-pulse" aria-hidden="true" />
                  <span className="font-label text-label-xs">LIVE</span>
                </span>
                {stageReady && (
                  <span className="inline-flex items-center gap-1.5 px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill shrink-0">
                    <span
                      className={`w-2 h-2 rounded-full ${connectionDotClass}`}
                      aria-hidden="true"
                    />
                    <span className="font-label text-label-xs text-dark-on-surface">
                      {connectionLabel}
                    </span>
                  </span>
                )}
              </div>
              <p className="font-body text-body-xs text-dark-on-surface-variant truncate">
                {summary} · Hosted by {details.hostName}
                {callEngine.session && callEngine.session.clientKey === partyId
                  ? ` · ${callEngine.elapsedLabel}`
                  : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-sm shrink-0">
            {details.canInvite && (
              <button
                type="button"
                onClick={() => setShowInvite(true)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-surface-container clay-pill font-label text-label-sm text-dark-on-surface hover:text-dark-secondary transition-colors min-h-[40px]"
              >
                <Icon name="person_add" size={16} />
                <span className="hidden sm:inline">Invite</span>
              </button>
            )}
            {details.canManage && (
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                aria-label="Party settings"
                className="w-9 h-9 rounded-lg bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface shrink-0"
              >
                <Icon name="settings" size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setTheater((prev) => !prev)}
              aria-label={theater ? 'Show sidebar' : 'Hide sidebar (theater mode)'}
              title={theater ? 'Show sidebar' : 'Theater mode'}
              className="hidden lg:flex w-9 h-9 rounded-lg bg-dark-surface-container clay-pill items-center justify-center text-dark-on-surface-variant hover:text-dark-secondary shrink-0"
            >
              <Icon name={theater ? 'panel_right_open' : 'panel_right_close'} size={18} />
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              aria-label="Open party panel"
              className="w-9 h-9 rounded-lg bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface-variant hover:text-dark-secondary lg:hidden shrink-0"
            >
              <Icon name="chat" size={18} />
            </button>
          </div>
        </header>

        {/* Body: full-bleed stage + flush sidebar (no nested cards) */}
        <div className="flex-1 min-h-0 flex">
          <section
            aria-label="Party media"
            className="relative flex-1 min-w-0 min-h-0 overflow-hidden bg-dark-surface-container-lowest"
          >
            {stageReady && webRTCConfig ? (
              <WebRTCStage
                config={webRTCConfig}
                caller={caller}
                participants={stageParticipants}
                actionsRef={stageActionsRef}
                showConnectionPill={false}
                speakingPeerIds={speaking}
                selfSpeaking={speaking.has('self')}
                theater={theater}
                onToggleTheater={() => setTheater((prev) => !prev)}
                onError={(message) => onShowToast(message)}
              />
            ) : (
                <div className="h-full flex flex-col items-center justify-center gap-gutter-md text-center p-gutter-lg">
                  {details.joined ? (
                    <>
                      <span className="block h-10 w-10 animate-spin rounded-full border-b-2 border-dark-primary" />
                      <span className="font-title text-title-md text-dark-on-surface">
                        Connecting party media…
                      </span>
                      <span className="max-w-sm font-body text-body-sm text-dark-on-surface-variant">
                        Setting up the peer-to-peer mesh for {details.name}. If this
                        takes too long, restart the media session.
                      </span>
                      <button
                        type="button"
                        onClick={() => onJoinMedia(partyId, details.name)}
                        className="px-gutter-lg py-2 rounded-xl bg-dark-surface-container-high clay-pill font-label text-label-md text-dark-on-surface hover:text-dark-secondary transition-colors"
                      >
                        Restart media
                      </button>
                    </>
                  ) : (
                    <>
                      <Icon name="groups" size={40} className="text-dark-secondary" />
                      <span className="font-title text-title-md text-dark-on-surface">
                        You are watching {details.name}
                      </span>
                      <span className="max-w-sm font-body text-body-sm text-dark-on-surface-variant">
                        {details.visibility === 'private'
                          ? 'You have an invitation to this party. Join to talk, share video and chat live.'
                          : 'Join to talk, share video and chat live with the party.'}
                      </span>
                      <button
                        type="button"
                        disabled={busyKey === 'join-room' || details.memberCount >= details.maxParticipants}
                        onClick={() => void runAction('join-room', enterRoom, { silent: true })}
                        className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md disabled:opacity-50"
                      >
                        <Icon name="videocam" size={18} />
                        <span>
                          {busyKey === 'join-room'
                            ? 'Joining…'
                            : details.memberCount >= details.maxParticipants
                              ? 'Party is full'
                              : 'Join Party'}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              )}

            {/* Floating control dock: centered at the bottom of the stage. */}
            {stageReady && (
              <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 flex items-center gap-gutter-xs rounded-2xl border border-dark-secondary/30 bg-dark-surface-container-lowest/90 clay-panel px-gutter-sm py-gutter-xs backdrop-blur-sm">
                <ControlButton
                  label={callEngine.trackState.audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
                  icon={callEngine.trackState.audioEnabled ? 'mic' : 'mic_off'}
                  active={callEngine.trackState.audioEnabled}
                  onClick={() => void callEngine.toggleAudio()}
                />
                <ControlButton
                  label={callEngine.deafened ? 'Undeafen' : 'Deafen'}
                  icon={callEngine.deafened ? 'headphones_off' : 'headphones'}
                  active={!callEngine.deafened}
                  onClick={() => callEngine.setDeafened(!callEngine.deafened)}
                />
                <ControlButton
                  label={callEngine.trackState.videoEnabled ? 'Turn camera off' : 'Turn camera on'}
                  icon={callEngine.trackState.videoEnabled ? 'videocam' : 'videocam_off'}
                  active={callEngine.trackState.videoEnabled}
                  onClick={() => void callEngine.toggleVideo()}
                />
                <ControlButton
                  label={callEngine.trackState.screenSharing ? 'Stop sharing' : 'Share screen'}
                  icon="present_to_all"
                  active={callEngine.trackState.screenSharing}
                  onClick={() => {
                    if (callEngine.trackState.screenSharing) {
                      void callEngine.stopScreenShare();
                    } else {
                      void callEngine.startScreenShare();
                    }
                  }}
                />
                <span className="mx-gutter-sm h-7 w-px bg-dark-outline-variant/60" aria-hidden="true" />
                <button
                  type="button"
                  onClick={onLeave}
                  aria-label="Leave party"
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded-xl bg-dark-error-container text-dark-on-error-container font-label text-label-md hover:brightness-110 transition-colors min-h-[44px]"
                >
                  <Icon name="call_end" size={18} />
                  <span className="hidden sm:inline">Leave</span>
                </button>
                {details.canEnd && (
                  <>
                    <span className="mx-gutter-sm h-7 w-px bg-dark-outline-variant/60" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => setShowEndConfirm(true)}
                      className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded-xl bg-dark-surface-container clay-pill font-label text-label-md text-dark-error hover:brightness-110 transition-colors min-h-[44px]"
                    >
                      <Icon name="block" size={16} />
                      <span className="hidden md:inline">End Party</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Desktop side panel: fixed 340-360px, full height, flush border. */}
          <aside
            className={`w-[340px] xl:w-[360px] shrink-0 flex-col min-h-0 border-l border-dark-outline-variant/40 ${
              theater ? 'hidden' : 'hidden lg:flex'
            }`}
          >
            {sidePanel}
          </aside>
        </div>
      </MotionMain>

      {/* Mobile side panel drawer */}
      <AnimatePresence>
        {panelOpen && (
          <motion.div
            {...silk.backdrop}
            className="fixed inset-0 z-[65] bg-black/60 backdrop-blur-sm lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Party panel"
            onClick={() => setPanelOpen(false)}
          >
            <motion.div
              {...silk.drawerRight}
              className="absolute right-0 top-0 bottom-0 w-[min(360px,92vw)] bg-dark-surface-container-low flex flex-col min-h-0 shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="Close party panel"
                className="self-end m-gutter-sm w-9 h-9 rounded-lg bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface-variant"
              >
                <Icon name="close" size={18} />
              </button>
              <div className="flex-1 min-h-0 flex flex-col px-gutter-sm pb-gutter-sm">{sidePanel}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {showInvite && (
        <InvitePartyModal
          partyName={details.name}
          friends={backend.friendList ?? []}
          onClose={() => setShowInvite(false)}
          onInvite={inviteMember}
        />
      )}

      {showSettings && (
        <PartySettingsModal
          party={details}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveSettings}
        />
      )}

      <AnimatePresence>
        {showEndConfirm && (
          <EndPartyConfirmModal
            onCancel={() => setShowEndConfirm(false)}
            onConfirm={() => {
              setShowEndConfirm(false);
              onEndParty();
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
};

// ============ Presentational parts =================

function PartyStateShell({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: string;
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <MotionMain className="h-full flex items-center justify-center p-gutter-lg">
      <div className="max-w-md w-full text-center rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg flex flex-col gap-gutter-md">
        <Icon name={icon} size={36} className="text-dark-on-surface-variant mx-auto" />
        <h1 className="font-headline text-headline-md text-dark-on-surface">{title}</h1>
        <p className="font-body text-body-md text-dark-on-surface-variant">{body}</p>
        <button
          type="button"
          onClick={onAction}
          className="px-gutter-lg py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
        >
          {actionLabel}
        </button>
      </div>
    </MotionMain>
  );
}

function ControlButton({
  label,
  icon,
  active,
  disabled,
  onClick,
}: {
  label: string;
  icon: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={!active}
      title={label}
      className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
        active
          ? 'bg-dark-surface-container clay-pill text-dark-on-surface hover:text-dark-on-surface'
          : 'bg-dark-error-container text-dark-on-error-container'
      }`}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

interface SidePanelProps {
  rightTab: 'chat' | 'members';
  onRightTab: (tab: 'chat' | 'members') => void;
  details: PartyDetails;
  messages: PartyMessage[];
  grouped: GroupedPartyMessage[];
  chatLoading: boolean;
  chatScrollRef: React.RefObject<HTMLDivElement | null>;
  draft: string;
  onDraftChange: (value: string) => void;
  editingId: string | null;
  chatSending: boolean;
  onSubmitChat: (event: React.FormEvent) => void;
  onStartEdit: (message: PartyMessageLike) => void;
  onCancelEdit: () => void;
  onDeleteMessage: (message: PartyMessageLike) => void;
  speaking: ReadonlySet<string>;
  matchParticipant: (member: { name: string; email?: string }) => CallParticipant | null;
  busyKey: string | null;
  onRoleChange: (member: PartyDetails['members'][number], role: 'admin' | 'member') => void;
  onTransfer: (member: PartyDetails['members'][number]) => void;
  onRemove: (member: PartyDetails['members'][number]) => void;
  onInvite: () => void;
}

const SidePanel: React.FC<SidePanelProps> = ({
  rightTab,
  onRightTab,
  details,
  messages,
  grouped,
  chatLoading,
  chatScrollRef,
  draft,
  onDraftChange,
  editingId,
  chatSending,
  onSubmitChat,
  onStartEdit,
  onCancelEdit,
  onDeleteMessage,
  speaking,
  matchParticipant,
  busyKey,
  onRoleChange,
  onTransfer,
  onRemove,
  onInvite,
}) => {
  const activeMembers = details.members.filter((member) => member.status === 'active');
  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden bg-dark-surface-container-low/40">
      <div
        className="shrink-0 grid grid-cols-2 gap-1 p-gutter-sm border-b border-dark-outline-variant/40"
        role="tablist"
        aria-label="Party panel tabs"
      >
        {(['chat', 'members'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={rightTab === tab}
            onClick={() => onRightTab(tab)}
            className={`py-1.5 rounded-lg font-label text-label-sm capitalize transition-colors ${
              rightTab === tab
                ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                : 'text-dark-on-surface-variant hover:text-dark-on-surface'
            }`}
          >
            {tab === 'chat' ? 'Chat' : `Members (${activeMembers.length})`}
          </button>
        ))}
      </div>

      {rightTab === 'chat' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto px-gutter-md flex flex-col gap-gutter-sm">
            {chatLoading ? (
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                Loading chat…
              </p>
            ) : grouped.length === 0 ? (
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                No messages yet. Say hi to the party.
              </p>
            ) : (
              grouped.map((group) => (
                <div key={group.key} className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center gap-gutter-xs">
                    <UserAvatar
                      userId={group.authorUserId}
                      name={group.authorName}
                      avatarUrl={group.authorAvatar}
                      initials={group.authorInitials}
                      className="w-6 h-6 rounded-full object-cover"
                    />
                    <span className="font-label text-label-sm text-dark-on-surface truncate">
                      {group.authorName}
                    </span>
                    <span className="font-body text-body-xs text-dark-on-surface-variant shrink-0">
                      {formatPartyClock(group.createdAt)}
                    </span>
                  </div>
                  {group.messages.map((message) => (
                    <div key={message.id} className="group/msg flex items-start gap-gutter-xs pl-8">
                      <p
                        className={`flex-1 min-w-0 rounded-lg px-gutter-sm py-1.5 font-body text-body-sm ${
                          message.deletedAt
                            ? 'italic text-dark-on-surface-variant bg-dark-surface-container'
                            : 'text-dark-on-surface bg-dark-surface-container'
                        }`}
                      >
                        {message.deletedAt ? 'Message deleted' : message.text}
                        {message.editedAt && !message.deletedAt && (
                          <span className="ml-1 font-body text-body-xs text-dark-on-surface-variant">
                            (edited)
                          </span>
                        )}
                      </p>
                      {!message.deletedAt && (message.canEdit || message.canDelete) && (
                        <span className="shrink-0 flex items-center gap-0.5 opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 transition-opacity">
                          {message.canEdit && (
                            <button
                              type="button"
                              onClick={() => onStartEdit(message)}
                              aria-label="Edit message"
                              className="w-6 h-6 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface"
                            >
                              <Icon name="edit" size={13} />
                            </button>
                          )}
                          {message.canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteMessage(message)}
                              aria-label="Delete message"
                              className="w-6 h-6 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:text-dark-error"
                            >
                              <Icon name="delete" size={13} />
                            </button>
                          )}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
          <form onSubmit={onSubmitChat} className="shrink-0 p-gutter-md flex items-center gap-gutter-sm">
            <div className="flex-1 min-w-0 relative">
              <input
                type="text"
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                placeholder={editingId ? 'Edit message…' : 'Message the party…'}
                aria-label={editingId ? 'Edit message' : 'Message the party'}
                maxLength={2000}
                className="w-full rounded-lg border border-dark-outline-variant bg-dark-surface-container px-3 py-2 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:border-dark-primary focus:outline-none"
              />
            </div>
            {editingId && (
              <button
                type="button"
                onClick={onCancelEdit}
                aria-label="Cancel edit"
                className="w-9 h-9 rounded-lg bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface-variant shrink-0"
              >
                <Icon name="close" size={16} />
              </button>
            )}
            <button
              type="submit"
              disabled={chatSending || !draft.trim()}
              aria-label={editingId ? 'Save edit' : 'Send message'}
              className="w-9 h-9 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0 disabled:opacity-50"
            >
              <Icon name={editingId ? 'check' : 'send'} size={16} />
            </button>
          </form>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto px-gutter-md pb-gutter-md flex flex-col gap-gutter-xs">
          {details.canInvite && (
            <button
              type="button"
              onClick={onInvite}
              className="self-start inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface hover:text-dark-secondary transition-colors"
            >
              <Icon name="person_add" size={14} />
              Invite
            </button>
          )}
          {activeMembers.map((member) => {
            const participant = matchParticipant(member);
            const peerId = participant?.id ?? '';
            const isSpeaking = member.isSelf ? false : peerId ? speaking.has(peerId) : false;
            const muted = member.isSelf
              ? false
              : participant
                ? participant.isMuted === true
                : false;
            const cameraOn = member.isSelf ? true : participant?.isCameraOn !== false;
            return (
              <div
                key={member.userId}
                className="rounded-xl bg-dark-surface-container px-gutter-sm py-gutter-sm flex items-center gap-gutter-sm"
              >
                <div className="relative shrink-0">
                  <span
                    className={`block rounded-full ${
                      isSpeaking ? 'ring-2 ring-online' : 'ring-1 ring-dark-outline-variant'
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
                    className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-dark-surface-container-low ${
                      member.online ? 'bg-online' : 'bg-dark-outline'
                    }`}
                    aria-label={member.online ? 'Online' : 'Offline'}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-label text-label-sm text-dark-on-surface truncate">
                    {member.name}
                    {member.isSelf && ' (You)'}
                  </p>
                  <p className="font-body text-body-xs text-dark-on-surface-variant flex items-center gap-1">
                    <span
                      className={`px-1.5 rounded-full ${
                        member.role === 'owner'
                          ? 'bg-dark-primary-container text-dark-on-primary-container'
                          : member.role === 'admin'
                            ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                            : 'bg-dark-surface-container-highest text-dark-on-surface-variant'
                      }`}
                    >
                      {member.role}
                    </span>
                    {muted && <Icon name="mic_off" size={12} className="text-dark-error" />}
                    {!cameraOn && <Icon name="videocam_off" size={12} className="text-dark-on-surface-variant" />}
                    {!member.online && <span>offline</span>}
                  </p>
                </div>
                {details.myRole === 'owner' && !member.isSelf && (
                  <div className="shrink-0 flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={busyKey === `role:${member.userId}`}
                      onClick={() =>
                        onRoleChange(member, member.role === 'admin' ? 'member' : 'admin')
                      }
                      aria-label={member.role === 'admin' ? 'Demote to member' : 'Promote to admin'}
                      title={member.role === 'admin' ? 'Demote to member' : 'Promote to admin'}
                      className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface disabled:opacity-40"
                    >
                      <Icon name={member.role === 'admin' ? 'arrow_downward' : 'arrow_upward'} size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `transfer:${member.userId}`}
                      onClick={() => onTransfer(member)}
                      aria-label={`Transfer ownership to ${member.name}`}
                      title="Transfer ownership"
                      className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface disabled:opacity-40"
                    >
                      <Icon name="switch_account" size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `remove:${member.userId}`}
                      onClick={() => onRemove(member)}
                      aria-label={`Remove ${member.name}`}
                      title="Remove from party"
                      className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:text-dark-error disabled:opacity-40"
                    >
                      <Icon name="person_remove" size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {activeMembers.length === 0 && (
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              No active members.
            </p>
          )}
          {/* Roster media state (server-owned) is shown above; the local roster
              keeps tiles in WebRTCStage in sync. */}
          <span className="sr-only">{messages.length} messages loaded</span>
        </div>
      )}
    </div>
  );
};