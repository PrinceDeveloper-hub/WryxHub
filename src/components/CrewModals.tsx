import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { silk, silkTransition } from '@/lib/motion';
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

const CLAN_EMBLEMS = [
  { id: 'groups', label: 'Squad' },
  { id: 'rocket_launch', label: 'Launch' },
  { id: 'terminal', label: 'Builders' },
  { id: 'sports_esports', label: 'Gaming' },
  { id: 'headphones', label: 'Voice' },
  { id: 'palette', label: 'Design' },
  { id: 'auto_stories', label: 'Study' },
  { id: 'local_fire_department', label: 'Hangout' },
] as const;

const CLAN_SWATCHES = [
  { id: 'violet', label: 'Electric Violet', className: 'bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9]' },
  { id: 'cyan', label: 'Signal Cyan', className: 'bg-gradient-to-br from-[#22D3EE] to-[#0284C7]' },
  { id: 'mint', label: 'Live Mint', className: 'bg-gradient-to-br from-[#34D399] to-[#059669]' },
  { id: 'amber', label: 'Sunset Amber', className: 'bg-gradient-to-br from-[#FBBF24] to-[#D97706]' },
  { id: 'rose', label: 'Rose Pulse', className: 'bg-gradient-to-br from-[#FB7185] to-[#E11D48]' },
  { id: 'indigo', label: 'Cobalt Blue', className: 'bg-gradient-to-br from-[#60A5FA] to-[#4F46E5]' },
] as const;

const CAPACITY_PRESETS = [10, 25, 50, 100] as const;

const formatClanValidation = (message: string) =>
  message
    .replace(/\bCrew\b/g, 'Clan')
    .replace(/\bcrew\b/g, 'clan');

export const CreateCrewModal: React.FC<{
  onClose: () => void;
  onCreate: (input: CreateCrewInput) => Promise<CrewActionResult>;
}> = ({ onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<CrewVisibility>('public');
  const [maxMembers, setMaxMembers] = useState(String(CREW_DEFAULT_CAPACITY));
  const [emblem, setEmblem] = useState<string>(CLAN_EMBLEMS[0].id);
  const [swatchId, setSwatchId] = useState<string>(CLAN_SWATCHES[0].id);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeSwatch = CLAN_SWATCHES.find((s) => s.id === swatchId) ?? CLAN_SWATCHES[0];
  const parsedCapacity = Number(maxMembers);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const capacity = Number(maxMembers);
    const validation =
      validateCrewName(name) ||
      validateCrewDescription(description) ||
      validateCrewVisibility(visibility) ||
      validateCrewCapacity(capacity);
    if (validation) {
      setError(formatClanValidation(validation));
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
      setError(formatClanValidation(result.message));
      return;
    }
    onClose();
  };

  const clanInputClass =
    'w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline transition-[border-color,box-shadow] duration-150 focus:border-light-primary-container dark:focus:border-dark-primary focus:shadow-[0_0_0_3px_rgba(124,58,237,0.16)] dark:focus:shadow-[0_0_0_3px_rgba(210,187,255,0.16)] focus:outline-none disabled:opacity-60';

  return (
    <motion.div
      {...silk.backdrop}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-clan-title"
      aria-describedby="create-clan-subtitle"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 28, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={silkTransition.drawer}
        onClick={(event) => event.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/40 shadow-[0_24px_60px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_60px_rgba(3,5,14,0.82)]"
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden flex justify-center pt-2.5 shrink-0" aria-hidden="true">
          <span className="h-1.5 w-11 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant/70" />
        </div>

        {/* Fixed header */}
        <div className="shrink-0 flex items-start justify-between gap-gutter-md px-gutter-lg sm:px-gutter-xl pt-gutter-md sm:pt-gutter-lg pb-gutter-sm">
          <div className="flex flex-col gap-1 min-w-0">
            <h2
              id="create-clan-title"
              className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface leading-tight"
            >
              Create Clan
            </h2>
            <p
              id="create-clan-subtitle"
              className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug"
            >
              Spin up a dedicated home base for your squad to hang out, share screens, and build
              together.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Create Clan dialog"
            className="w-9 h-9 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/40 flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Form wraps scrollable content + sticky footer */}
        <form
          onSubmit={(event) => void submit(event)}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-gutter-lg sm:px-gutter-xl pb-gutter-md flex flex-col gap-gutter-md">
            {/* Tactile Clan Emblem & Live Preview */}
            <div className="rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/35 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-md min-w-0">
                <motion.div
                  key={`${emblem}-${swatchId}`}
                  initial={{ scale: 0.9, rotate: -4 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={silkTransition.fast}
                  className={`w-14 h-14 rounded-2xl ${activeSwatch.className} text-white flex items-center justify-center shrink-0 shadow-[0_10px_24px_rgba(15,23,42,0.18)] ring-2 ring-white/40 dark:ring-white/15`}
                >
                  <Icon name={emblem} size={28} filled />
                </motion.div>
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate leading-tight">
                    {name.trim() || 'Your Clan'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/40 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <Icon name={visibility === 'public' ? 'public' : 'lock'} size={12} />
                      <span>{visibility === 'public' ? 'Public' : 'Private'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/40 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {Number.isInteger(parsedCapacity) && parsedCapacity >= 2
                        ? `${parsedCapacity} max`
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Icon presets */}
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-outline dark:text-dark-on-surface-variant uppercase tracking-wider">
                  Emblem
                </span>
                <div className="grid grid-cols-8 gap-1.5">
                  {CLAN_EMBLEMS.map((item) => {
                    const selected = emblem === item.id;
                    return (
                      <motion.button
                        key={item.id}
                        type="button"
                        {...silk.press}
                        onClick={() => setEmblem(item.id)}
                        aria-label={`Use ${item.label} emblem`}
                        aria-pressed={selected}
                        title={item.label}
                        className={`aspect-square rounded-xl flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary ${
                          selected
                            ? 'bg-light-primary-container dark:bg-dark-primary-container text-white shadow-sm'
                            : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant/60 dark:border-dark-outline-variant/40 hover:text-light-on-surface dark:hover:text-dark-on-surface'
                        }`}
                      >
                        <Icon name={item.id} size={18} filled={selected} />
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Vibrant color swatches */}
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-sm text-light-outline dark:text-dark-on-surface-variant uppercase tracking-wider">
                  Color
                </span>
                <div className="flex items-center gap-2">
                  {CLAN_SWATCHES.map((swatch) => {
                    const selected = swatchId === swatch.id;
                    return (
                      <motion.button
                        key={swatch.id}
                        type="button"
                        {...silk.press}
                        onClick={() => setSwatchId(swatch.id)}
                        aria-label={`Use ${swatch.label} color`}
                        aria-pressed={selected}
                        title={swatch.label}
                        className={`w-7 h-7 rounded-full ${swatch.className} text-white flex items-center justify-center transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary dark:focus-visible:ring-offset-dark-surface-container ${
                          selected
                            ? 'ring-2 ring-light-on-surface dark:ring-white ring-offset-2 ring-offset-light-surface-container dark:ring-offset-dark-surface-container scale-105'
                            : 'opacity-85 hover:opacity-100 hover:scale-105'
                        }`}
                      >
                        {selected && <Icon name="check" size={14} />}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Clan name */}
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Clan name
              </span>
              <input
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError(null);
                }}
                placeholder="e.g. Late Night Builders"
                maxLength={60}
                className={clanInputClass}
                autoFocus
                required
              />
            </label>

            {/* Description */}
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Description{' '}
                  <span className="font-body text-body-sm text-light-outline dark:text-dark-outline">
                    (optional)
                  </span>
                </span>
                <span className="font-mono text-mono-sm text-light-outline dark:text-dark-outline tabular-nums">
                  {description.length}/500
                </span>
              </div>
              <textarea
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setError(null);
                }}
                placeholder="What's the vibe or goal for this clan?"
                maxLength={500}
                rows={2}
                className={`${clanInputClass} resize-none`}
              />
            </label>

            {/* Visibility clickable cards */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Visibility
              </span>
              <div
                role="radiogroup"
                aria-label="Clan visibility"
                className="grid grid-cols-2 gap-gutter-sm"
              >
                {(
                  [
                    {
                      value: 'public' as CrewVisibility,
                      title: 'Public',
                      icon: 'public',
                      desc: 'Anyone in WryxHub can discover and join',
                    },
                    {
                      value: 'private' as CrewVisibility,
                      title: 'Private',
                      icon: 'lock',
                      desc: 'Invite-only space for your inner circle',
                    },
                  ] as const
                ).map((option) => {
                  const selected = visibility === option.value;
                  return (
                    <motion.button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      {...silk.press}
                      onClick={() => {
                        setVisibility(option.value);
                        setError(null);
                      }}
                      className={`p-gutter-sm rounded-2xl border text-left flex flex-col gap-1.5 transition-[background-color,border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary ${
                        selected
                          ? 'bg-light-secondary-container/70 dark:bg-dark-primary-container/20 border-light-primary-container dark:border-dark-primary shadow-[0_4px_14px_rgba(124,58,237,0.12)]'
                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border-light-outline-variant/70 dark:border-dark-outline-variant/50 hover:bg-light-background dark:hover:bg-dark-surface-container-high'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                            selected
                              ? 'bg-light-primary-container dark:bg-dark-primary-container text-white'
                              : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          <Icon name={option.icon} size={17} filled={selected} />
                        </span>
                        <span
                          aria-hidden="true"
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                            selected
                              ? 'border-light-primary-container dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary text-white dark:text-dark-on-primary'
                              : 'border-light-outline-variant dark:border-dark-outline-variant'
                          }`}
                        >
                          {selected && <Icon name="check" size={11} />}
                        </span>
                      </div>
                      <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                        {option.title}
                      </span>
                      <span className="font-body text-body-xs leading-snug text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {option.desc}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Maximum members quick-tap pills + custom input */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Maximum members
              </span>
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <div
                  role="group"
                  aria-label="Squad size presets"
                  className="flex items-center gap-1.5"
                >
                  {CAPACITY_PRESETS.map((preset) => {
                    const selected = parsedCapacity === preset;
                    return (
                      <motion.button
                        key={preset}
                        type="button"
                        {...silk.press}
                        aria-pressed={selected}
                        onClick={() => {
                          setMaxMembers(String(preset));
                          setError(null);
                        }}
                        className={`px-3 py-2 rounded-xl font-mono text-mono-sm tabular-nums transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary ${
                          selected
                            ? 'bg-light-primary-container dark:bg-dark-primary-container text-white border-transparent shadow-sm'
                            : 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-light-outline-variant/70 dark:border-dark-outline-variant/50 hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
                        }`}
                      >
                        {preset}
                      </motion.button>
                    );
                  })}
                </div>
                <input
                  type="number"
                  min={2}
                  max={100000}
                  value={maxMembers}
                  onChange={(event) => {
                    setMaxMembers(event.target.value);
                    setError(null);
                  }}
                  aria-label="Custom maximum members"
                  placeholder="Custom"
                  className="flex-1 min-w-[84px] rounded-xl border border-light-outline-variant dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary-container dark:focus:border-dark-primary focus:shadow-[0_0_0_3px_rgba(124,58,237,0.16)] focus:outline-none"
                  required
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-gutter-xs rounded-xl bg-light-error-container dark:bg-dark-error-container px-3 py-2.5 text-light-on-error-container dark:text-dark-on-error-container"
              >
                <Icon name="error" size={16} className="shrink-0" />
                <p className="font-body text-body-sm">{error}</p>
              </div>
            )}
          </div>

          {/* Sticky footer buttons */}
          <div className="shrink-0 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/40 bg-light-surface-container-low/95 dark:bg-dark-surface-container-low/95 backdrop-blur-sm px-gutter-lg sm:px-gutter-xl pt-gutter-sm pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial px-gutter-lg py-2.5 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant/50 text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high font-label text-label-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary"
            >
              Cancel
            </button>
            <motion.button
              type="submit"
              {...silk.press}
              disabled={busy}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-gutter-xs px-gutter-xl py-2.5 rounded-xl bg-light-primary-container hover:bg-light-primary dark:bg-dark-primary-container dark:hover:brightness-110 text-white clay-btn-primary font-label text-label-lg transition-[background-color,filter] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary"
            >
              <Icon name={busy ? 'progress_activity' : 'add'} size={18} className={busy ? 'animate-spin' : ''} />
              <span>{busy ? 'Creating…' : 'Create Clan'}</span>
            </motion.button>
          </div>
        </form>
      </motion.div>
    </motion.div>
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
