import React, { useMemo, useState } from 'react';
import type { PartyActionResult, PartyInvitation, PartySummary } from '../lib/party';
import {
  createPartyAction,
  joinPartyAction,
  respondPartyInvitationAction,
  usePartyActor,
  usePartyInvitations,
  usePartyList,
} from '../lib/party';
import { canJoinPartyCard, partyPresenceSummary } from '../utils/party';
import { useBackend } from '../lib/backend';
import { Icon } from '../components/Icon';
import { MotionMain } from '../components/MotionShell';
import {
  CreatePartyModal,
  type CreatePartyInput,
} from '../components/party/PartyModals';

/**
 * The party hub (the transformed Crew screen): live parties, invitations and
 * party creation. Joining opens the actual interactive party room — the hub
 * only adds membership; media, chat and moderation live in `PartyRoomView`,
 * driven by the global call engine.
 */

interface PartyHubViewProps {
  userAvatar?: string;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  /** Adds the media session and navigates to /party/<id>. */
  onOpenParty: (partyId: string, title: string) => void;
  onShowToast: (message: string) => void;
}

export const PartyHubView: React.FC<PartyHubViewProps> = (props) => {
  const backend = useBackend();
  if (!backend.enabled) {
    return (
      <MotionMain className="lg:col-span-2 h-full flex items-center justify-center p-gutter-lg">
        <div className="max-w-md text-center rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg flex flex-col gap-gutter-md">
          <Icon name="cloud_off" size={36} className="text-dark-on-surface-variant mx-auto" />
          <h1 className="font-headline text-headline-md text-dark-on-surface">
            Parties need a live backend
          </h1>
          <p className="font-body text-body-md text-dark-on-surface-variant">
            Real-time parties run on Supabase + native WebRTC. Set VITE_SUPABASE_URL to
            enable the party system.
          </p>
        </div>
      </MotionMain>
    );
  }
  return <PartyHubContent {...props} />;
};

const PartyHubContent: React.FC<PartyHubViewProps> = ({
  searchQuery,
  onSearchChange,
  onOpenParty,
  onShowToast,
}) => {
  const actor = usePartyActor();
  const partyRows = usePartyList(actor);
  const invitationRows = usePartyInvitations(actor);
  const [showCreate, setShowCreate] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const parties = partyRows ?? [];
  const invitations = (invitationRows ?? []) as PartyInvitation[];
  const loading = partyRows === undefined;

  const visibleParties = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return parties;
    return parties.filter(
      (party) =>
        party.name.toLowerCase().includes(query) ||
        (party.description ?? '').toLowerCase().includes(query) ||
        party.hostName.toLowerCase().includes(query)
    );
  }, [parties, searchQuery]);

  const enterParty = async (party: PartySummary) => {
    if (!actor) return;
    setBusyKey(party.externalId);
    // Idempotent: joining an active membership just refreshes presence.
    const result = await joinPartyAction(actor, party.externalId);
    setBusyKey(null);
    if (!result.ok) {
      onShowToast(result.message);
      return;
    }
    onOpenParty(party.externalId, party.name);
  };

  const acceptInvitation = async (invitation: PartyInvitation) => {
    if (!actor) return;
    setBusyKey(invitation.invitationId);
    const accepted = await respondPartyInvitationAction(actor, invitation.invitationId, 'accept');
    if (!accepted.ok) {
      setBusyKey(null);
      onShowToast(accepted.message);
      return;
    }
    const party = parties.find((row) => row.externalId === invitation.partyExternalId);
    if (party) {
      await enterParty(party);
      return;
    }
    setBusyKey(null);
    onShowToast('Invitation accepted. Open the party to join.');
  };

  const declineInvitation = async (invitation: PartyInvitation) => {
    if (!actor) return;
    setBusyKey(invitation.invitationId);
    const result = await respondPartyInvitationAction(actor, invitation.invitationId, 'decline');
    setBusyKey(null);
    onShowToast(result.message);
  };

  const handleCreate = async (input: CreatePartyInput) => {
    if (!actor) return { ok: false, message: 'Signed-in members only.' } as PartyActionResult;
    const result = await createPartyAction(actor, input);
    if (result.ok && result.externalId) {
      onShowToast('Party created.');
      onOpenParty(result.externalId, input.partyName);
    } else {
      onShowToast(result.message);
    }
    return result;
  };

  return (
    <>
      <MotionMain className="lg:col-span-2 h-full flex flex-col min-w-0 overflow-hidden gap-gutter-md">
        <header className="shrink-0 rounded-2xl bg-dark-surface-container-low clay-panel px-gutter-md lg:px-gutter-lg py-gutter-sm lg:py-gutter-md flex items-center gap-gutter-md">
          <div className="relative flex-1 min-w-[160px] max-w-2xl">
            <Icon
              name="search"
              size={20}
              className="text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search parties..."
              aria-label="Search parties"
              className="w-full pl-10 pr-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/50 transition-colors duration-150"
            />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-gutter-lg pb-gutter-lg flex flex-col gap-gutter-lg">
          {/* Summary / create card */}
          <section className="rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
            <div className="min-w-0">
              <h1 className="font-headline text-headline-md text-dark-on-surface flex items-center gap-gutter-sm">
                <Icon name="groups" size={24} className="text-dark-secondary" />
                Parties
              </h1>
              <p className="font-body text-body-sm text-dark-on-surface-variant mt-1">
                Live voice, video and screen-share rooms. Up to 8 people per party on
                the peer-to-peer mesh.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md shrink-0"
            >
              <Icon name="add" size={18} />
              <span>Create Party</span>
            </button>
          </section>

          {/* Invitations */}
          {invitations.length > 0 && (
            <section className="flex flex-col gap-gutter-sm" aria-label="Party invitations">
              <h2 className="font-title text-title-sm text-dark-on-surface">Invitations</h2>
              <ul className="flex flex-col gap-gutter-sm">
                {invitations.map((invitation) => (
                  <li
                    key={invitation.invitationId}
                    className="rounded-xl bg-dark-surface-container clay-card p-gutter-md flex items-center justify-between gap-gutter-md"
                  >
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-dark-on-surface truncate">
                        {invitation.partyName}
                      </p>
                      <p className="font-body text-body-xs text-dark-on-surface-variant">
                        {invitation.inviterName} invited you ·{' '}
                        {invitation.partyVisibility === 'private' ? 'Private' : 'Public'}
                      </p>
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <button
                        type="button"
                        disabled={busyKey === invitation.invitationId}
                        onClick={() => void acceptInvitation(invitation)}
                        className="px-gutter-md py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === invitation.invitationId}
                        onClick={() => void declineInvitation(invitation)}
                        className="px-gutter-md py-1.5 rounded-lg bg-dark-surface-container clay-pill font-label text-label-sm text-dark-on-surface-variant disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Active parties */}
          <section className="flex flex-col gap-gutter-sm" aria-label="Active parties">
            <h2 className="font-title text-title-sm text-dark-on-surface">
              Active Parties
              {!loading && (
                <span className="ml-gutter-sm font-mono text-mono-sm text-dark-on-surface-variant">
                  {visibleParties.length}
                </span>
              )}
            </h2>
            {loading ? (
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                Loading parties…
              </p>
            ) : visibleParties.length === 0 ? (
              <div className="rounded-xl bg-dark-surface-container clay-card p-gutter-lg text-center">
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  {parties.length === 0
                    ? 'No live parties right now. Create one and invite your squad.'
                    : 'No parties match your search.'}
                </p>
              </div>
            ) : (
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                {visibleParties.map((party) => {
                  const full = !canJoinPartyCard({
                    status: party.status,
                    joined: party.joined,
                    memberCount: party.memberCount,
                    maxParticipants: party.maxParticipants,
                  });
                  const busy = busyKey === party.externalId;
                  return (
                    <li
                      key={party.externalId}
                      className="rounded-xl bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-sm"
                    >
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <div className="min-w-0">
                          <h3 className="font-label text-label-lg text-dark-on-surface truncate">
                            {party.name}
                          </h3>
                          <p className="font-body text-body-xs text-dark-on-surface-variant truncate">
                            Hosted by {party.hostName} ·{' '}
                            {partyPresenceSummary({
                              onlineCount: party.onlineCount,
                              memberCount: party.memberCount,
                              maxParticipants: party.maxParticipants,
                            })}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-gutter-sm py-0.5 rounded-full font-label text-label-xs ${
                            party.visibility === 'public'
                              ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                              : 'bg-dark-surface-container-highest text-dark-on-surface-variant'
                          }`}
                        >
                          {party.visibility === 'public' ? 'Public' : 'Invite only'}
                        </span>
                      </div>
                      {party.description && (
                        <p className="font-body text-body-sm text-dark-on-surface-variant line-clamp-2">
                          {party.description}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
                        <span className="inline-flex items-center gap-1 font-label text-label-sm text-online">
                          <span className="w-2 h-2 rounded-full bg-online animate-pulse" aria-hidden="true" />
                          Live
                        </span>
                        <button
                          type="button"
                          disabled={busy || (full && !party.joined)}
                          onClick={() => void enterParty(party)}
                          className={`px-gutter-lg py-1.5 rounded-lg font-label text-label-sm shrink-0 disabled:opacity-50 ${
                            party.joined
                              ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                              : 'bg-dark-surface-container-high clay-pill text-dark-on-surface hover:text-dark-secondary'
                          }`}
                        >
                          {busy
                            ? 'Joining…'
                            : party.joined
                              ? 'Enter Party'
                              : full
                                ? 'Full'
                                : 'Join'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </MotionMain>

      {showCreate && (
        <CreatePartyModal
          onClose={() => setShowCreate(false)}
          onCreate={handleCreate}
        />
      )}
    </>
  );
};