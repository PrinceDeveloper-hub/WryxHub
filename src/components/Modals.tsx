import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ZoneItem } from '../types';
import { Icon } from './Icon';

interface ModalWrapperProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalWrapper: React.FC<ModalWrapperProps> = ({ title, onClose, children }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ duration: 0.16 }}
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-gutter-lg"
    role="dialog"
    aria-modal="true"
    aria-label={title}
    onClick={onClose}
  >
    <motion.div
      initial={{ opacity: 0, scale: 0.94, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 8 }}
      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-lg"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-headline text-headline-md text-dark-on-surface">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="w-8 h-8 rounded-lg bg-dark-surface-container clay-pill flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      {children}
    </motion.div>
  </motion.div>
);

interface CreateZoneModalProps {
  onClose: () => void;
  onCreate: (name: string, icon: string, description: string) => void;
}

export const CreateZoneModal: React.FC<CreateZoneModalProps> = ({ onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('sports_esports');
  const [description, setDescription] = useState('');

  const iconOptions = [
    'sports_esports',
    'code',
    'palette',
    'music_note',
    'bolt',
    'rocket_launch',
  ];

  return (
    <ModalWrapper title="Create New Zone" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onCreate(
            name.trim(),
            icon,
            description.trim() || `Collaborative space for ${name.trim()}.`
          );
          onClose();
        }}
        className="flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col gap-gutter-xs">
          <label className="font-label text-label-md text-dark-on-surface">Zone Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Esports Scrims"
            className="w-full px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
            autoFocus
          />
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">Zone Icon</span>
          <div className="flex items-center gap-gutter-sm flex-wrap">
            {iconOptions.map((ic) => (
              <button
                key={ic}
                type="button"
                onClick={() => setIcon(ic)}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                  icon === ic
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant'
                }`}
              >
                <Icon name={ic} size={20} />
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label className="font-label text-label-md text-dark-on-surface">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What happens in this zone?"
            className="w-full px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
          />
        </div>

        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container clay-pill font-label text-label-md text-dark-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
          >
            Create Zone
          </button>
        </div>
      </form>
    </ModalWrapper>
  );
};

interface ManageZonesModalProps {
  zones: ZoneItem[];
  activeZoneId: string;
  onSelectZone: (id: string) => void;
  onDeleteZone: (id: string) => void;
  onClose: () => void;
}

export const ManageZonesModal: React.FC<ManageZonesModalProps> = ({
  zones,
  activeZoneId,
  onSelectZone,
  onDeleteZone,
  onClose,
}) => (
  <ModalWrapper title="Manage Your Zones" onClose={onClose}>
    <div className="flex flex-col gap-gutter-sm max-h-72 overflow-y-auto pr-1">
      {zones.map((z) => (
        <div
          key={z.id}
          className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
        >
          <button
            type="button"
            onClick={() => {
              onSelectZone(z.id);
              onClose();
            }}
            className="flex items-center gap-gutter-sm text-left min-w-0 flex-1"
          >
            <Icon name={z.icon} size={18} className={z.iconColorClass} />
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-md text-dark-on-surface truncate">
                {z.name} {z.id === activeZoneId ? '(Active)' : ''}
              </span>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                {z.onlineMembers} online · {z.messageCount} msgs
              </span>
            </div>
          </button>
          {z.id !== 'general' && (
            <button
              type="button"
              onClick={() => onDeleteZone(z.id)}
              aria-label={`Remove ${z.name}`}
              className="px-gutter-sm py-1 rounded-lg bg-dark-error-container text-dark-on-error-container font-label text-label-sm"
            >
              Remove
            </button>
          )}
        </div>
      ))}
    </div>
    <button
      type="button"
      onClick={onClose}
      className="w-full py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
    >
      Done
    </button>
  </ModalWrapper>
);

interface CreatePartyModalProps {
  onClose: () => void;
  onStartCall: (roomTitle: string) => void;
}

export const CreatePartyModal: React.FC<CreatePartyModalProps> = ({
  onClose,
  onStartCall,
}) => {
  const [roomName, setRoomName] = useState('General · Arena Sync');
  const [quality, setQuality] = useState('1080p · 60fps');

  return (
    <ModalWrapper title="Create or Join Party" onClose={onClose}>
      <div className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <label className="font-label text-label-md text-dark-on-surface">Party Room Name</label>
          <input
            type="text"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            className="w-full px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
          />
        </div>
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">Stream Preset</span>
          <div className="grid grid-cols-2 gap-gutter-sm">
            {['1080p · 60fps', '1440p · 60fps'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setQuality(preset)}
                className={`py-gutter-sm rounded-xl font-mono text-mono-sm transition-colors ${
                  quality === preset
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container clay-pill font-label text-label-md text-dark-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onStartCall(roomName.trim() || 'General · Arena Sync');
              onClose();
            }}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
          >
            <Icon name="videocam" size={18} />
            <span>Launch Party</span>
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
};

interface GenericInfoModalProps {
  title: string;
  body: string;
  primaryLabel: string;
  onPrimary: () => void;
  onClose: () => void;
}

export const InfoActionModal: React.FC<GenericInfoModalProps> = ({
  title,
  body,
  primaryLabel,
  onPrimary,
  onClose,
}) => (
  <ModalWrapper title={title} onClose={onClose}>
    <p className="font-body text-body-md text-dark-on-surface-variant">{body}</p>
    <div className="flex items-center justify-end gap-gutter-sm">
      <button
        type="button"
        onClick={onClose}
        className="px-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container clay-pill font-label text-label-md text-dark-on-surface-variant"
      >
        Close
      </button>
      <button
        type="button"
        onClick={() => {
          onPrimary();
          onClose();
        }}
        className="px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
      >
        {primaryLabel}
      </button>
    </div>
  </ModalWrapper>
);
