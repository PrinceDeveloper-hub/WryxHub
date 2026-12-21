import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CrewActionResult, DiscoverCrew, WorkspaceScreen } from '../types';
import { useBackend } from '../lib/backend';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { TopHeader } from '../components/TopHeader';
import { UserAvatar } from '../components/UserAvatar';
import {
  CreateChannelModal,
  CrewSettingsModal,
  InviteMemberModal,
} from '../components/CrewModals';

interface CrewViewProps {
  userAvatar?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onStartMeeting: (title?: string) => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onSelectZone: (zoneId: string) => void;
  onShowToast: (msg: string) => void;
  onCreateCrew: () => void;
}

function visibilityLabel(crew: DiscoverCrew) {
  return crew.visibility === 'private' ? 'Private' : 'Public';
}

function formatWhen(ts: number) {
  if (!ts) return '';
  const date = new Date(ts);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const CrewView: React.FC<CrewViewProps> = ({
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onStartMeeting,
  onNavigate,
  onShowToast,
  onCreateCrew,
}) => {
  const backend = useBackend();
  const crews = backend.crews;
  const actionsRef = useRef(backend.actions);
  actionsRef.current = backend.actions;

  const [selectedCrewId, setSelectedCrewId] = useState('');
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showChannelModal, setShowChannelModal] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [messageDraft, setMessageDraft] = useState('');

  const defaultCrew = useMemo(
    () => (crews ?? []).find((crew) => crew.isDefault) ?? null,
    [crews],
  );
  const myCrews = useMemo(
    () => (crews ?? []).filter((crew) => crew.joined && !crew.isDefault),
    [crews],
  );
  const discoverCrews = useMemo(
    () =>
      (crews ?? []).filter(
        (crew) =>
          !crew.joined &&
          !crew.isDefault &&
          (crew.visibility === 'public' || crew.invited),
      ),
    [crews],
  );
  const selectedCrew = useMemo(
    () => (crews ?? []).find((crew) => crew.id === selectedCrewId) ?? null,
    [crews, selectedCrewId],
  );
  const details =
    backend.crewDetails && backend.crewDetails.crew.id === selectedCrewId
      ? backend.crewDetails
      : null;
  const invitations = backend.crewInvitations ?? [];
  const friends = backend.friendList ?? [];
  const selectedChannel = useMemo(
    () => details?.channels.find((channel) => channel.id === selectedChannelId) ?? null,
    [details, selectedChannelId],
  );
  const channelMessages = backend.crewChannelMessages ?? [];
  const totalOnline = useMemo(
    () => (crews ?? []).reduce((sum, crew) => (crew.joined ? sum + crew.online : sum), 0),
    [crews],
  );

  useEffect(() => {
    if (!crews) return;
    if (selectedCrewId && crews.some((crew) => crew.id === selectedCrewId)) return;
    const fallback =
      crews.find((crew) => crew.isDefault) ??
      crews.find((crew) => crew.joined) ??
      crews[0];
    setSelectedCrewId(fallback?.id ?? '');
  }, [crews, selectedCrewId]);

  useEffect(() => {
    setSelectedChannelId(null);
    setMessageDraft('');
  }, [selectedCrewId]);

  useEffect(() => {
    if (!details) return;
    if (selectedChannelId && !details.channels.some((channel) => channel.id === selectedChannelId)) {
      setSelectedChannelId(null);
    }
  }, [details, selectedChannelId]);

  useEffect(() => {
    actionsRef.current.setActiveCrew(selectedCrewId || null);
  }, [selectedCrewId]);

  useEffect(() => {
    actionsRef.current.setActiveCrewChannel(selectedCrewId || null, selectedChannelId);
  }, [selectedCrewId, selectedChannelId]);

  useEffect(
    () => () => {
      actionsRef.current.setActiveCrew(null);
      actionsRef.current.setActiveCrewChannel(null, null);
    },
    [],
  );

  const runAction = async (
    key: string,
    run: () => Promise<CrewActionResult>,
    options: { silent?: boolean } = {},
  ) => {
    setBusyKey(key);
    const result = await run();
    setBusyKey(null);
    if (!options.silent) onShowToast(result.message);
    return result;
  };

  const handleJoin = async (crew: DiscoverCrew) => {
    const result = await runAction(`join:${crew.id}`, () => backend.actions.joinCrew(crew.id));
    if (result.ok) setSelectedCrewId(crew.id);
  };

  const handleLeave = async (crew: DiscoverCrew) => {
    if (!window.confirm(`Leave ${crew.name}?`)) return;
    const result = await runAction(`leave:${crew.id}`, () => backend.actions.leaveCrew(crew.id));
    if (result.ok) setSelectedCrewId(defaultCrew?.id ?? '');
  };

  const handleDelete = async (crew: DiscoverCrew) => {
    if (!window.confirm(`Delete ${crew.name}? This cannot be undone.`)) return;
    const result = await runAction(`delete:${crew.id}`, () =>
      backend.actions.deleteCrew(crew.id),
    );
    if (result.ok) setSelectedCrewId(defaultCrew?.id ?? '');
  };

  const handleInvitation = async (
    invitationId: string,
    action: 'accept' | 'decline',
  ) => {
    const result = await runAction(`invite:${invitationId}:${action}`, () =>
      backend.actions.respondCrewInvitation(invitationId, action),
    );
    if (result.ok && action === 'accept' && result.crewId) {
      setSelectedCrewId(result.crewId);
    }
  };

  const handleSendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = messageDraft.trim();
    if (!text || !selectedCrew || !selectedChannel) return;
    setMessageDraft('');
    const result = await backend.actions.sendCrewChannelMessage(
      selectedCrew.id,
      selectedChannel.id,
      text,
    );
    if (!result.ok) {
      setMessageDraft(text);
      onShowToast(result.message);
    }
  };

  const crewCard = (crew: DiscoverCrew, mode: 'select' | 'discover') => {
    const isSelected = crew.id === selectedCrewId;
    const full = crew.members >= crew.maxMembers;
    return (
      <article
        key={crew.id}
        className={`p-3 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-2 ${
          isSelected ? 'ring-2 ring-dark-primary/70' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center shrink-0">
              <Icon name={crew.isDefault ? 'groups' : crew.visibility === 'private' ? 'lock' : 'public'} size={18} />
            </span>
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-sm text-dark-on-surface truncate">
                {crew.name}
              </span>
              <span className="font-label text-label-sm text-dark-secondary truncate">
                {crew.members} / {crew.maxMembers} members · {crew.online} online
              </span>
            </div>
          </div>
          {crew.isDefault && (
            <span className="px-2 py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm shrink-0">
              Default
            </span>
          )}
          {!crew.isDefault && (
            <span className="px-2 py-0.5 rounded-full bg-dark-surface-container-high clay-pill text-dark-secondary font-label text-label-sm shrink-0">
              {visibilityLabel(crew)}
            </span>
          )}
        </div>
        {crew.description && (
          <p className="font-body text-body-sm text-dark-on-surface-variant line-clamp-2">
            {crew.description}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="font-body text-body-sm text-dark-secondary truncate">
            {crew.joined ? `Owner: ${crew.ownerName}` : `Created by ${crew.ownerName}`}
          </span>
          {mode === 'select' ? (
            <button
              type="button"
              onClick={() => setSelectedCrewId(crew.id)}
              className={`px-gutter-sm py-1 rounded-lg font-label text-label-sm shrink-0 ${
                isSelected
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'bg-dark-surface-container-high clay-pill text-dark-on-surface'
              }`}
            >
              {isSelected ? 'Open' : 'View'}
            </button>
          ) : crew.joined ? (
            <button
              type="button"
              onClick={() => setSelectedCrewId(crew.id)}
              className="px-gutter-sm py-1 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm shrink-0"
            >
              Open
            </button>
          ) : (
            <button
              type="button"
              disabled={full || busyKey === `join:${crew.id}`}
              onClick={() => void handleJoin(crew)}
              className="px-gutter-sm py-1 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm shrink-0 disabled:opacity-50"
            >
              {full ? 'Full' : busyKey === `join:${crew.id}` ? 'Joining…' : 'Join'}
            </button>
          )}
        </div>
      </article>
    );
  };

  const loading = backend.enabled && crews === undefined;
  const disabled = !backend.enabled;

  return (
    <>
      <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
        <TopHeader
          searchPlaceholder="Search crews or channels..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => {
            if (selectedCrew) {
              onShowToast(
                `${selectedCrew.name}: ${selectedCrew.online} online, ${selectedCrew.members} / ${selectedCrew.maxMembers} members.`,
              );
            } else {
              onShowToast('Select a crew to view its roster.');
            }
          }}
          onStartMeeting={() =>
            onStartMeeting(
              selectedCrew ? `${selectedCrew.name} · Voice Lobby` : 'Crew Voice Lobby',
            )
          }
        />

        <section
          aria-label="Crews and crew workspace"
          className="flex-1 min-h-0 flex flex-col gap-gutter-sm overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
        >
          <div className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-10 h-10 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
                <Icon name="groups" size={20} />
              </span>
              <div className="flex flex-col">
                <div className="flex items-center gap-gutter-xs flex-wrap">
                  <h1 className="font-headline text-headline-md text-dark-on-surface">Crew</h1>
                  <span className="px-gutter-xs py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm tabular-nums">
                    {selectedCrew ? `${selectedCrew.online} online` : `${totalOnline} online`}
                  </span>
                </div>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  {selectedCrew
                    ? `${selectedCrew.name} · ${selectedCrew.members} / ${selectedCrew.maxMembers} members`
                    : 'Default crew, your crews, and public discovery'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <button
                type="button"
                onClick={onCreateCrew}
                disabled={disabled}
                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg bg-dark-secondary-container text-dark-on-secondary-container clay-pill font-label text-label-sm disabled:opacity-50"
              >
                <Icon name="add" size={14} />
                <span>Create Crew</span>
              </button>
              <button
                type="button"
                onClick={() => setShowInvite(true)}
                disabled={!details?.canInvite}
                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-50"
              >
                <Icon name="person_add" size={14} />
                <span>Invite</span>
              </button>
            </div>
          </div>

          {disabled && (
            <div className="p-4 rounded-xl bg-dark-error-container text-dark-on-error-container clay-inset font-body text-body-sm">
              Crews need the live Supabase backend. Set VITE_SUPABASE_URL to create, join, and sync
              crews in real time.
            </div>
          )}
          {loading && (
            <div className="p-4 rounded-xl bg-dark-surface-container clay-inset font-body text-body-sm text-dark-on-surface-variant">
              Loading crews…
            </div>
          )}

          {!disabled && !loading && crews && (
            <>
              {invitations.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h2 className="font-headline text-headline-sm text-dark-on-surface">
                    Crew Invitations
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                    {invitations.map((invite) => (
                      <article
                        key={invite.id}
                        className="p-3 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-2"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-title-sm text-dark-on-surface truncate">
                            {invite.crewName}
                          </span>
                          <span className="font-body text-body-sm text-dark-secondary truncate">
                            {invite.inviterName} invited you
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleInvitation(invite.id, 'decline')}
                            className="px-2.5 py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleInvitation(invite.id, 'accept')}
                            className="px-2.5 py-1 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm"
                          >
                            Accept
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-headline-sm text-dark-on-surface">
                    Default Crew
                  </h2>
                </div>
                {defaultCrew ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                    {crewCard(defaultCrew, defaultCrew.joined ? 'select' : 'discover')}
                  </div>
                ) : (
                  <p className="p-3 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
                    The default crew is created when you sign in.
                  </p>
                )}
              </section>

              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-headline-sm text-dark-on-surface">
                    Your Crews
                  </h2>
                  <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                    {myCrews.length}
                  </span>
                </div>
                {myCrews.length === 0 ? (
                  <p className="p-3 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
                    You have not created or joined a crew yet. Use Create Crew to start one, or join
                    a public crew below.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                    {myCrews.map((crew) => crewCard(crew, 'select'))}
                  </div>
                )}
              </section>

              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-headline-sm text-dark-on-surface">
                    Discover Public Crews
                  </h2>
                  <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                    {discoverCrews.length}
                  </span>
                </div>
                {discoverCrews.length === 0 ? (
                  <p className="p-3 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
                    No public crews to join right now.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                    {discoverCrews.map((crew) => crewCard(crew, 'discover'))}
                  </div>
                )}
              </section>

              {selectedCrew && (
                <section className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-headline text-headline-md text-dark-on-surface">
                          {selectedCrew.name}
                        </h2>
                        <span className="px-2 py-0.5 rounded-full bg-dark-surface-container-high clay-pill text-dark-secondary font-label text-label-sm">
                          {visibilityLabel(selectedCrew)}
                        </span>
                        {selectedCrew.isDefault && (
                          <span className="px-2 py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm">
                            Default Crew
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-dark-on-surface-variant">
                        {selectedCrew.description || 'No description yet.'}
                      </p>
                      <p className="font-body text-body-sm text-dark-secondary tabular-nums">
                        Owner: {selectedCrew.ownerName} · {selectedCrew.members} /{' '}
                        {selectedCrew.maxMembers} members · {selectedCrew.online} online
                        {selectedCrew.createdAt
                          ? ` · Created ${formatWhen(selectedCrew.createdAt)}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {details?.canManage && (
                        <button
                          type="button"
                          onClick={() => setShowSettings(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                        >
                          <Icon name="settings" size={14} />
                          Settings
                        </button>
                      )}
                      {details?.canManage && (
                        <button
                          type="button"
                          onClick={() => setShowChannelModal(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                        >
                          <Icon name="add" size={14} />
                          New Channel
                        </button>
                      )}
                      {details?.canLeave && (
                        <button
                          type="button"
                          disabled={busyKey === `leave:${selectedCrew.id}`}
                          onClick={() => void handleLeave(selectedCrew)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface disabled:opacity-50"
                        >
                          <Icon name="logout" size={14} />
                          Leave
                        </button>
                      )}
                      {details?.canDelete && (
                        <button
                          type="button"
                          disabled={busyKey === `delete:${selectedCrew.id}`}
                          onClick={() => void handleDelete(selectedCrew)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-dark-error-container text-dark-on-error-container clay-pill font-label text-label-sm disabled:opacity-50"
                        >
                          <Icon name="delete" size={14} />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <h3 className="font-title text-title-sm text-dark-on-surface">
                      Crew Channels
                    </h3>
                    <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                      {details?.channels.length ?? 0} created
                    </span>
                  </div>

                  {!details ? (
                    <p className="p-3 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
                      Loading crew details…
                    </p>
                  ) : details.channels.length === 0 ? (
                    <p className="p-3 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
                      No channels yet. {details.canManage
                        ? 'Use New Channel to create the first channel.'
                        : 'Ask a crew owner or admin to create a channel.'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                      {details.channels.map((channel) => {
                        const active = channel.id === selectedChannelId;
                        return (
                          <article
                            key={channel.id}
                            className={`p-3 rounded-xl bg-dark-surface-container-low clay-card flex items-center justify-between gap-2 ${
                              active ? 'ring-2 ring-dark-primary/70' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-8 h-8 rounded-lg bg-dark-surface-container-lowest clay-inset text-dark-secondary flex items-center justify-center shrink-0">
                                <Icon name={channel.type === 'voice' ? 'volume_up' : 'tag'} size={17} />
                              </span>
                              <div className="flex flex-col min-w-0">
                                <span className="font-title text-title-sm text-dark-on-surface truncate">
                                  {channel.type === 'text' ? `#${channel.name}` : channel.name}
                                </span>
                                <span className="font-body text-body-sm text-dark-secondary truncate">
                                  {channel.type === 'voice' ? 'Voice channel' : 'Text channel'} ·{' '}
                                  {channel.createdByName}
                                </span>
                              </div>
                            </div>
                            {channel.type === 'voice' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onStartMeeting(`${selectedCrew.name} · ${channel.name}`)
                                }
                                className="px-gutter-sm py-1 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm shrink-0"
                              >
                                Join
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedChannelId(channel.id)}
                                className={`px-gutter-sm py-1 rounded-lg font-label text-label-sm shrink-0 ${
                                  active
                                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                                    : 'bg-dark-surface-container-high clay-pill text-dark-on-surface'
                                }`}
                              >
                                {active ? 'Open' : 'View'}
                              </button>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {selectedChannel && selectedChannel.type === 'text' && (
                    <div className="rounded-xl bg-dark-surface-container-lowest clay-inset p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="font-title text-title-sm text-dark-on-surface">
                          #{selectedChannel.name}
                        </span>
                        <span className="font-mono text-mono-sm text-dark-secondary">
                          {channelMessages.length} messages
                        </span>
                      </div>
                      <div className="flex flex-col gap-2 max-h-56 overflow-y-auto">
                        {channelMessages.length === 0 ? (
                          <p className="font-body text-body-sm text-dark-on-surface-variant">
                            No messages in this channel yet.
                          </p>
                        ) : (
                          channelMessages.map((message) => (
                            <div key={message.id} className="flex items-start gap-2">
                              <UserAvatar
                                userId={message.authorId}
                                name={message.authorName}
                                avatarUrl={message.authorAvatar}
                                initials={message.authorName.slice(0, 2).toUpperCase()}
                                className="w-7 h-7 rounded-full object-cover shrink-0"
                              />
                              <div className="flex flex-col min-w-0">
                                <div className="flex items-baseline gap-2">
                                  <span className="font-label text-label-sm text-dark-on-surface">
                                    {message.authorName}
                                  </span>
                                  <span className="font-mono text-mono-sm text-dark-secondary">
                                    {new Date(message.createdAt).toLocaleTimeString([], {
                                      hour: 'numeric',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                                <span className="font-body text-body-sm text-dark-on-surface-variant break-words">
                                  {message.text}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                      {selectedCrew.joined ? (
                        <form onSubmit={(event) => void handleSendMessage(event)} className="flex gap-2">
                          <input
                            type="text"
                            value={messageDraft}
                            onChange={(event) => setMessageDraft(event.target.value)}
                            placeholder={`Message #${selectedChannel.name}`}
                            maxLength={2000}
                            className="flex-1 rounded-lg border border-dark-outline-variant bg-dark-surface-container px-3 py-2 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:border-dark-primary focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!messageDraft.trim() || busyKey === 'send-message'}
                            className="px-gutter-sm py-2 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-50"
                          >
                            <Icon name="send" size={15} />
                          </button>
                        </form>
                      ) : (
                        <p className="font-body text-body-sm text-dark-secondary">
                          Join this crew to send messages.
                        </p>
                      )}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </section>
      </MotionMain>

      <MotionAside
        aria-label="Crew roster"
        className="h-full flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
      >
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-dark-on-surface">Crew Roster</h2>
            <span className="px-gutter-xs py-1 rounded-full bg-dark-surface-container clay-pill">
              <span className="font-mono text-mono-sm text-dark-tertiary tabular-nums">
                {details ? `${details.crew.online} Online` : '0 Online'}
              </span>
            </span>
          </div>
          {!selectedCrew ? (
            <p className="p-2.5 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
              Select a crew to view its roster.
            </p>
          ) : !details ? (
            <p className="p-2.5 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
              Loading roster…
            </p>
          ) : details.members.length === 0 ? (
            <p className="p-2.5 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
              No crew members yet. Invite people to fill the roster.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {details.members.map((member) => (
                <li
                  key={member.userId}
                  className="p-2.5 rounded-lg bg-dark-surface-container clay-card flex flex-col gap-1.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="relative shrink-0">
                      <UserAvatar
                        userId={member.userId}
                        name={member.name}
                        avatarUrl={member.avatarUrl}
                        avatarUpdatedAt={member.avatarUpdatedAt}
                        initials={member.name.slice(0, 2).toUpperCase()}
                        className="w-8 h-8 rounded-full object-cover"
                      />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-dark-surface-container ${
                          member.online ? 'bg-online' : 'bg-dark-outline'
                        }`}
                        title={member.online ? 'Online' : 'Offline'}
                      />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-label-sm text-dark-on-surface truncate">
                        {member.name}
                        {member.isSelf ? ' (You)' : ''}
                      </span>
                      <span className="font-mono text-mono-sm text-dark-secondary truncate">
                        {member.username ? `@${member.username} · ` : ''}
                        {member.online ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <span className="ml-auto px-2 py-0.5 rounded-full bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-secondary shrink-0">
                      {member.role}
                    </span>
                  </div>
                  {details.isOwner && member.role !== 'owner' && !member.isSelf && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {member.role === 'member' ? (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runAction(`role:${member.userId}`, () =>
                              backend.actions.setCrewMemberRole(
                                details.crew.id,
                                member.userId,
                                'admin',
                              ),
                            )
                          }
                          className="px-2 py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface disabled:opacity-50"
                        >
                          Make admin
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runAction(`role:${member.userId}`, () =>
                              backend.actions.setCrewMemberRole(
                                details.crew.id,
                                member.userId,
                                'member',
                              ),
                            )
                          }
                          className="px-2 py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface disabled:opacity-50"
                        >
                          Make member
                        </button>
                      )}
                      {details.canTransfer && (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => {
                            if (
                              !window.confirm(
                                `Make ${member.name} the owner of ${details.crew.name}?`,
                              )
                            ) {
                              return;
                            }
                            void runAction(`transfer:${member.userId}`, () =>
                              backend.actions.transferCrewOwnership(
                                details.crew.id,
                                member.userId,
                              ),
                            );
                          }}
                          className="px-2 py-1 rounded-lg bg-dark-tertiary-container text-dark-on-tertiary-container clay-pill font-label text-label-sm disabled:opacity-50"
                        >
                          Transfer owner
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => {
                          if (!window.confirm(`Remove ${member.name} from ${details.crew.name}?`)) {
                            return;
                          }
                          void runAction(`remove:${member.userId}`, () =>
                            backend.actions.removeCrewMember(details.crew.id, member.userId),
                          );
                        }}
                        className="px-2 py-1 rounded-lg bg-dark-error-container text-dark-on-error-container clay-pill font-label text-label-sm disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                  {!details.isOwner && details.canManage && member.role === 'member' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => {
                          if (!window.confirm(`Remove ${member.name} from ${details.crew.name}?`)) {
                            return;
                          }
                          void runAction(`remove:${member.userId}`, () =>
                            backend.actions.removeCrewMember(details.crew.id, member.userId),
                          );
                        }}
                        className="px-2 py-1 rounded-lg bg-dark-error-container text-dark-on-error-container clay-pill font-label text-label-sm disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {details && details.pendingInvitations.length > 0 && (
            <div className="p-2.5 rounded-lg bg-dark-surface-container-lowest clay-inset flex flex-col gap-1">
              <span className="font-label text-label-sm text-dark-on-surface-variant">
                Pending invitations
              </span>
              {details.pendingInvitations.map((invite) => (
                <span key={invite.id} className="font-body text-body-sm text-dark-on-surface">
                  {invite.invitee.name}
                  {invite.invitee.username ? ` (@${invite.invitee.username})` : ''}
                </span>
              ))}
            </div>
          )}
        </div>
      </MotionAside>

      {showSettings && selectedCrew && details && (
        <CrewSettingsModal
          crew={selectedCrew}
          onClose={() => setShowSettings(false)}
          onSave={(input) =>
            runAction(`settings:${selectedCrew.id}`, () =>
              backend.actions.updateCrewSettings(selectedCrew.id, input),
            )
          }
        />
      )}
      {showInvite && selectedCrew && (
        <InviteMemberModal
          crewName={selectedCrew.name}
          friends={friends}
          pendingInvitations={details?.pendingInvitations ?? []}
          onClose={() => setShowInvite(false)}
          onInvite={(input) =>
            runAction(`invite:${selectedCrew.id}`, () =>
              backend.actions.inviteCrewMember(selectedCrew.id, input),
            )
          }
          onGoFriends={() => {
            setShowInvite(false);
            onNavigate('friends');
          }}
        />
      )}
      {showChannelModal && selectedCrew && (
        <CreateChannelModal
          crewName={selectedCrew.name}
          onClose={() => setShowChannelModal(false)}
          onCreate={async (input) => {
            const result = await runAction(`channel:${selectedCrew.id}`, () =>
              backend.actions.createCrewChannel(selectedCrew.id, input),
            );
            if (result.ok && result.channelId) setSelectedChannelId(result.channelId);
            return result;
          }}
        />
      )}
    </>
  );
};

