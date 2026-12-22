import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { silk } from '@/lib/motion';
import type {
  CrewActionResult,
  CrewPendingInvitation,
  CrewVisibility,
  DiscoverCrew,
  FriendProfile,
} from '../types';
import {
  CREW_DEFAULT_CAPACITY,
  cleanCrewDescription,
  cleanCrewName,
  validateCrewCapacity,
  validateCrewChannelName,
  validateCrewDescription,
  validateCrewName,
  validateCrewVisibility,
} from '../../shared/crewRules';
import { Icon } from './Icon';

interface ShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const CrewModalShell: React.FC<ShellProps> = ({ title, onClose, children }) => {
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

export interface CreateCrewInput {
  name: string;
  description: string;
  visibility: CrewVisibility;
  maxMembers: number;
}

export const CreateCrewModal: React.FC<{
  onClose: () => void;
  onCreate: (input: CreateCrewInput) => Promise<CrewActionResult>;
}> = ({ onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<CrewVisibility>('public');
  const [maxMembers, setMaxMembers] = useState(String(CREW_DEFAULT_CAPACITY));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const capacity = Number(maxMembers);
    const validation =
      validateCrewName(name) ||
      validateCrewDescription(description) ||
      validateCrewVisibility(visibility) ||
      validateCrewCapacity(capacity);
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await onCreate({
      name: cleanCrewName(name),
      description: cleanCrewDescription(description),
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
    <CrewModalShell title="Create Crew" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-gutter-sm">
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Crew name</span>
          <input
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            placeholder="Night Owls"
            maxLength={60}
            className={inputClass}
            required
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Description</span>
          <textarea
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              setError(null);
            }}
            placeholder="What is this crew for?"
            maxLength={500}
            rows={3}
            className={inputClass}
          />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className={labelClass}>Visibility</span>
            <select
              value={visibility}
              onChange={(event) => setVisibility(event.target.value as CrewVisibility)}
              className={inputClass}
            >
              <option value="public">Public — anyone can join</option>
              <option value="private">Private — invitation only</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelClass}>Maximum members</span>
            <input
              type="number"
              min={2}
              max={100000}
              value={maxMembers}
              onChange={(event) => {
                setMaxMembers(event.target.value);
                setError(null);
              }}
              className={inputClass}
              required
            />
          </label>
        </div>
        <FieldError message={error} />
        <div className="flex items-center justify-end gap-gutter-xs pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-sm py-2 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-gutter-md py-2 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-60"
          >
            {busy ? 'Creating…' : 'Create Crew'}
          </button>
        </div>
      </form>
    </CrewModalShell>
  );
};

export interface CrewSettingsInput {
  name: string;
  description: string;
  visibility: CrewVisibility;
  maxMembers: number;
  allowMemberInvites: boolean;
}

export const CrewSettingsModal: React.FC<{
  crew: DiscoverCrew;
  onClose: () => void;
  onSave: (input: CrewSettingsInput) => Promise<CrewActionResult>;
}> = ({ crew, onClose, onSave }) => {
  const [name, setName] = useState(crew.name);
  const [description, setDescription] = useState(crew.description ?? '');
  const [visibility, setVisibility] = useState<CrewVisibility>(crew.visibility);
  const [maxMembers, setMaxMembers] = useState(String(crew.maxMembers));
  const [allowMemberInvites, setAllowMemberInvites] = useState(crew.allowMemberInvites);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const capacity = Number(maxMembers);
    const validation =
      validateCrewName(name) ||
      validateCrewDescription(description) ||
      validateCrewVisibility(visibility) ||
      validateCrewCapacity(capacity);
    if (validation) {
      setError(validation);
      return;
    }
    if (capacity < crew.members) {
      setError(`Maximum members cannot be below the current member count (${crew.members}).`);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await onSave({
      name: cleanCrewName(name),
      description: cleanCrewDescription(description),
      visibility,
      maxMembers: capacity,
      allowMemberInvites,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onClose();
  };

  return (
    <CrewModalShell title={`Crew Settings — ${crew.name}`} onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-gutter-sm">
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Crew name</span>
          <input
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            maxLength={60}
            className={inputClass}
            required
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Description</span>
          <textarea
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              setError(null);
            }}
            maxLength={500}
            rows={3}
            className={inputClass}
          />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className={labelClass}>Visibility</span>
            <select
              value={visibility}
              onChange={(event) => setVisibility(event.target.value as CrewVisibility)}
              className={inputClass}
              disabled={crew.isDefault}
            >
              <option value="public">Public</option>
              <option value="private">Private</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelClass}>Maximum members</span>
            <input
              type="number"
              min={Math.max(2, crew.members)}
              max={100000}
              value={maxMembers}
              disabled={crew.isDefault}
              onChange={(event) => {
                setMaxMembers(event.target.value);
                setError(null);
              }}
              className={inputClass}
              required
            />
          </label>
        </div>
        <label className="inline-flex items-center gap-2 font-body text-body-sm text-dark-on-surface">
          <input
            type="checkbox"
            checked={allowMemberInvites}
            onChange={(event) => setAllowMemberInvites(event.target.checked)}
            className="accent-dark-primary"
          />
          Members can invite their friends
        </label>
        <FieldError message={error} />
        <div className="flex items-center justify-end gap-gutter-xs pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-sm py-2 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-gutter-md py-2 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </form>
    </CrewModalShell>
  );
};

export const InviteMemberModal: React.FC<{
  crewName: string;
  friends: FriendProfile[];
  pendingInvitations: CrewPendingInvitation[];
  onClose: () => void;
  onInvite: (input: { inviteeUserId?: string; identifier?: string }) => Promise<CrewActionResult>;
  onGoFriends: () => void;
}> = ({ crewName, friends, pendingInvitations, onClose, onInvite, onGoFriends }) => {
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<string[]>([]);
  const pendingIds = new Set(pendingInvitations.map((invite) => invite.invitee.userId));

  const invite = async (input: { inviteeUserId?: string; identifier?: string }, key: string) => {
    setBusyId(key);
    setError(null);
    const result = await onInvite(input);
    setBusyId(null);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    setSentIds((current) => (current.includes(key) ? current : [...current, key]));
    return true;
  };

  return (
    <CrewModalShell title={`Invite to ${crewName}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const value = identifier.trim();
          if (!value) return;
          void invite({ identifier: value }, `id:${value.toLowerCase()}`).then((ok) => {
            if (ok) setIdentifier('');
          });
        }}
        className="flex flex-col gap-1"
      >
        <label className={labelClass}>Invite by username or email</label>
        <div className="flex gap-gutter-xs">
          <input
            type="text"
            value={identifier}
            onChange={(event) => {
              setIdentifier(event.target.value);
              setError(null);
            }}
            placeholder="@username or name@example.com"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={!identifier.trim() || busyId !== null}
            className="px-gutter-sm py-2 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm whitespace-nowrap disabled:opacity-60"
          >
            Invite
          </button>
        </div>
      </form>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className={labelClass}>Friends</span>
          <button
            type="button"
            onClick={onGoFriends}
            className="font-label text-label-sm text-dark-secondary hover:underline"
          >
            Manage friends
          </button>
        </div>
        {friends.length === 0 ? (
          <p className="p-3 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
            No friends yet. Add friends first, then invite them here.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5 max-h-64 overflow-y-auto">
            {friends.map((friend) => {
              const pending = pendingIds.has(friend.id) || sentIds.includes(friend.id);
              return (
                <li
                  key={friend.id}
                  className="p-2.5 rounded-lg bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-sm text-dark-on-surface truncate">
                      {friend.name}
                    </span>
                    <span className="font-mono text-mono-sm text-dark-secondary truncate">
                      @{friend.username}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={pending || busyId !== null}
                    onClick={() => void invite({ inviteeUserId: friend.id }, friend.id)}
                    className="px-gutter-sm py-1.5 rounded-lg bg-dark-secondary-container text-dark-on-secondary-container clay-pill font-label text-label-sm disabled:opacity-60"
                  >
                    {pending ? 'Invited' : busyId === friend.id ? 'Sending…' : 'Invite'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <FieldError message={error} />
    </CrewModalShell>
  );
};

export const CreateChannelModal: React.FC<{
  crewName: string;
  onClose: () => void;
  onCreate: (input: { name: string; type: 'text' | 'voice' }) => Promise<CrewActionResult>;
}> = ({ crewName, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<'text' | 'voice'>('text');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validateCrewChannelName(name);
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await onCreate({ name: cleanCrewName(name), type });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onClose();
  };

  return (
    <CrewModalShell title={`New Channel — ${crewName}`} onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-gutter-sm">
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Channel name</span>
          <input
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            placeholder="scrim-prep"
            maxLength={40}
            className={inputClass}
            required
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Channel type</span>
          <select
            value={type}
            onChange={(event) => setType(event.target.value as 'text' | 'voice')}
            className={inputClass}
          >
            <option value="text">Text channel</option>
            <option value="voice">Voice channel</option>
          </select>
        </label>
        <FieldError message={error} />
        <div className="flex items-center justify-end gap-gutter-xs pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-sm py-2 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-gutter-md py-2 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-60"
          >
            {busy ? 'Creating…' : 'Create Channel'}
          </button>
        </div>
      </form>
    </CrewModalShell>
  );
};
