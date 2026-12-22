import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { silk } from '@/lib/motion';
import type { FriendProfile } from '../../types';
import type { PartyActionResult, PartyDetails } from '../../lib/party';
import {
  PARTY_DEFAULT_CAPACITY,
  PARTY_MAX_CAPACITY,
  PARTY_MIN_CAPACITY,
  cleanPartyDescription,
  cleanPartyName,
  validatePartyCapacity,
  validatePartyDescription,
  validatePartyName,
  validatePartyVisibility,
  type PartyVisibility,
} from '../../../shared/partyRules';
import { Icon } from '../Icon';

/**
 * Party dialogs: create, invite and settings. They mirror the crew modal
 * patterns (backdrop, Escape, clay panel) and the shared party rules, and all
 * validation happens client-side for UX — the Convex functions re-check
 * everything server-side.
 */

interface ShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const PartyModalShell: React.FC<ShellProps> = ({ title, onClose, children }) => {
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <motion.div
      {...silk.backdrop}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-sm p-gutter-sm sm:p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <motion.div
        {...silk.modal}
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-headline-md text-dark-on-surface">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-lg bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
};

const inputClass =
  'w-full rounded-lg border border-dark-outline-variant bg-dark-surface-container px-3 py-2 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:border-dark-primary focus:outline-none disabled:opacity-60';
const labelClass = 'font-label text-label-sm text-dark-on-surface-variant';

function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="font-body text-body-sm text-dark-error">{message}</p>;
}

export interface CreatePartyInput {
  partyName: string;
  description: string;
  visibility: PartyVisibility;
  maxMembers: number;
}

export const CreatePartyModal: React.FC<{
  onClose: () => void;
  onCreate: (input: CreatePartyInput) => Promise<PartyActionResult & { externalId?: string }>;
}> = ({ onClose, onCreate }) => {
  const [partyName, setPartyName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<PartyVisibility>('public');
  const [maxMembers, setMaxMembers] = useState(String(PARTY_DEFAULT_CAPACITY));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const capacity = Number(maxMembers);
    const validation =
      validatePartyName(partyName) ||
      validatePartyDescription(description) ||
      validatePartyVisibility(visibility) ||
      validatePartyCapacity(capacity);
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await onCreate({
      partyName: cleanPartyName(partyName),
      description: cleanPartyDescription(description),
      visibility,
      maxMembers: capacity,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onClose();
  };

  return (
    <PartyModalShell title="Create Party" onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <label className={labelClass} htmlFor="party-name">
            Party name
          </label>
          <input
            id="party-name"
            className={inputClass}
            value={partyName}
            onChange={(event) => setPartyName(event.target.value)}
            placeholder="Night Ops Squad"
            maxLength={60}
            disabled={busy}
          />
        </div>
        <div className="flex flex-col gap-gutter-xs">
          <label className={labelClass} htmlFor="party-description">
            Description (optional)
          </label>
          <textarea
            id="party-description"
            className={`${inputClass} min-h-[72px] resize-y`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What is this party for?"
            maxLength={500}
            disabled={busy}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className={labelClass}>Visibility</span>
            <div className="grid grid-cols-2 gap-gutter-sm">
              {(['public', 'private'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  disabled={busy}
                  onClick={() => setVisibility(option)}
                  className={`py-2 rounded-lg font-label text-label-sm capitalize transition-colors ${
                    visibility === option
                      ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                      : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label className={labelClass} htmlFor="party-capacity">
              Max members ({PARTY_MIN_CAPACITY}-{PARTY_MAX_CAPACITY}, P2P mesh)
            </label>
            <input
              id="party-capacity"
              type="number"
              min={PARTY_MIN_CAPACITY}
              max={PARTY_MAX_CAPACITY}
              className={inputClass}
              value={maxMembers}
              onChange={(event) => setMaxMembers(event.target.value)}
              disabled={busy}
            />
          </div>
        </div>
        <FieldError message={error} />
        <div className="flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-gutter-lg py-2 rounded-xl bg-dark-surface-container clay-pill font-label text-label-md text-dark-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md disabled:opacity-60"
          >
            <Icon name="groups" size={18} />
            <span>{busy ? 'Creating…' : 'Create Party'}</span>
          </button>
        </div>
      </form>
    </PartyModalShell>
  );
};

export const InvitePartyModal: React.FC<{
  partyName: string;
  friends: FriendProfile[];
  onClose: () => void;
  onInvite: (input: { inviteeUserId?: string; identifier?: string }) => Promise<PartyActionResult>;
}> = ({ partyName, friends, onClose, onInvite }) => {
  const [identifier, setIdentifier] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const invite = async (key: string, input: { inviteeUserId?: string; identifier?: string }) => {
    setBusyKey(key);
    setNotice(null);
    const result = await onInvite(input);
    setBusyKey(null);
    setNotice({ ok: result.ok, message: result.message });
    if (result.ok) setIdentifier('');
  };

  return (
    <PartyModalShell title={`Invite to ${partyName}`} onClose={onClose}>
      <div className="flex flex-col gap-gutter-md">
        <form
          className="flex flex-col gap-gutter-xs"
          onSubmit={(event) => {
            event.preventDefault();
            const clean = identifier.trim();
            if (!clean) return;
            void invite('identifier', { identifier: clean });
          }}
        >
          <label className={labelClass} htmlFor="party-invite-identifier">
            Invite by @username or email
          </label>
          <div className="flex items-center gap-gutter-sm">
            <input
              id="party-invite-identifier"
              className={inputClass}
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="@username or name@email.com"
              disabled={busyKey === 'identifier'}
            />
            <button
              type="submit"
              disabled={busyKey === 'identifier' || !identifier.trim()}
              className="shrink-0 px-gutter-md py-2 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-50"
            >
              {busyKey === 'identifier' ? 'Sending…' : 'Invite'}
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-gutter-xs">
          <span className={labelClass}>Friends</span>
          {friends.length === 0 ? (
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              No friends yet. Add friends to invite them faster.
            </p>
          ) : (
            <ul className="flex flex-col gap-gutter-xs max-h-64 overflow-y-auto pr-1">
              {friends.map((friend) => (
                <li
                  key={friend.id}
                  className="flex items-center justify-between gap-gutter-sm rounded-lg bg-dark-surface-container px-gutter-sm py-1.5"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-label text-label-sm text-dark-on-surface">
                      {friend.name}
                    </span>
                    <span className="block truncate font-body text-body-xs text-dark-on-surface-variant">
                      {friend.username ? `@${friend.username}` : friend.email}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={busyKey === friend.id}
                    onClick={() => void invite(friend.id, { inviteeUserId: friend.id })}
                    className="shrink-0 inline-flex items-center gap-1 px-gutter-sm py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface disabled:opacity-50"
                  >
                    <Icon name="person_add" size={14} />
                    {busyKey === friend.id ? '…' : 'Invite'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {notice && (
          <p
            className={`font-body text-body-sm ${
              notice.ok ? 'text-online' : 'text-dark-error'
            }`}
          >
            {notice.message}
          </p>
        )}
      </div>
    </PartyModalShell>
  );
};

export const PartySettingsModal: React.FC<{
  party: PartyDetails;
  onClose: () => void;
  onSave: (input: CreatePartyInput) => Promise<PartyActionResult>;
}> = ({ party, onClose, onSave }) => {
  const [partyName, setPartyName] = useState(party.name);
  const [description, setDescription] = useState(party.description ?? '');
  const [visibility, setVisibility] = useState<PartyVisibility>(party.visibility);
  const [maxMembers, setMaxMembers] = useState(String(party.maxParticipants));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeCount = party.members.filter((member) => member.status === 'active').length;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const capacity = Number(maxMembers);
    const validation =
      validatePartyName(partyName) ||
      validatePartyDescription(description) ||
      validatePartyVisibility(visibility) ||
      validatePartyCapacity(capacity);
    if (validation) {
      setError(validation);
      return;
    }
    if (capacity < activeCount) {
      setError(`Capacity cannot be below the current ${activeCount} member(s).`);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await onSave({
      partyName: cleanPartyName(partyName),
      description: cleanPartyDescription(description),
      visibility,
      maxMembers: capacity,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onClose();
  };

  return (
    <PartyModalShell title="Party Settings" onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <label className={labelClass} htmlFor="party-settings-name">
            Party name
          </label>
          <input
            id="party-settings-name"
            className={inputClass}
            value={partyName}
            onChange={(event) => setPartyName(event.target.value)}
            maxLength={60}
            disabled={busy}
          />
        </div>
        <div className="flex flex-col gap-gutter-xs">
          <label className={labelClass} htmlFor="party-settings-description">
            Description
          </label>
          <textarea
            id="party-settings-description"
            className={`${inputClass} min-h-[72px] resize-y`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            disabled={busy}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className={labelClass}>Visibility</span>
            <div className="grid grid-cols-2 gap-gutter-sm">
              {(['public', 'private'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  disabled={busy}
                  onClick={() => setVisibility(option)}
                  className={`py-2 rounded-lg font-label text-label-sm capitalize transition-colors ${
                    visibility === option
                      ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                      : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label className={labelClass} htmlFor="party-settings-capacity">
              Max members ({activeCount} in party)
            </label>
            <input
              id="party-settings-capacity"
              type="number"
              min={PARTY_MIN_CAPACITY}
              max={PARTY_MAX_CAPACITY}
              className={inputClass}
              value={maxMembers}
              onChange={(event) => setMaxMembers(event.target.value)}
              disabled={busy}
            />
          </div>
        </div>
        <FieldError message={error} />
        <div className="flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-gutter-lg py-2 rounded-xl bg-dark-surface-container clay-pill font-label text-label-md text-dark-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-gutter-lg py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </form>
    </PartyModalShell>
  );
};