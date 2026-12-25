import React, { useState } from 'react';
import { IMAGES } from '../data/mockData';
import { UserSettings, WorkspaceScreen } from '../types';
import { resolveCustomImage } from '../utils/imageLogic';
import { initialsForName } from '../utils/avatar';
import { ChangeableImage } from '../components/ChangeableImage';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { TopHeader } from '../components/TopHeader';

interface SettingsViewProps {
  settings: UserSettings;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onUpdateSettings: (next: UserSettings) => void;
  onChangeAvatar: () => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
  onSignOut: () => void;
  userEmail: string | null;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onUpdateSettings,
  onChangeAvatar,
  onStartMeeting,
  onNavigate,
  onShowToast,
  onSignOut,
  userEmail,
}) => {
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(settings.displayName);
  const [draftHandle, setDraftHandle] = useState(settings.handle);

  const handleSave = () => {
    onUpdateSettings({
      ...settings,
      displayName: draftName.trim() || settings.displayName,
      handle: draftHandle.trim() || settings.handle,
    });
    setEditingProfile(false);
    onShowToast('Workspace settings saved!');
  };

  return (
    <>
      {/* 2. CENTER MAIN WORKSPACE — SETTINGS */}
      <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
        <TopHeader
          searchPlaceholder="Search settings..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('party')}
          onStartMeeting={onStartMeeting}
        />

        <section
          aria-label="Account and workspace settings"
          className="flex-1 min-h-0 flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
        >
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <h1 className="font-headline text-headline-lg text-dark-on-surface">
                Workspace Settings
              </h1>
              <button
                type="button"
                onClick={handleSave}
                className="px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
              >
                <span className="font-label text-label-md">Save Changes</span>
              </button>
            </div>

            {/* Profile Identity Card */}
            <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-md min-w-0 flex-1">
                <ChangeableImage
                  src={resolveCustomImage(settings.avatarUrl, IMAGES.avatarDefault)}
                  alt={settings.displayName}
                  fallbackText={initialsForName(settings.displayName)}
                  editLabel="Change profile avatar"
                  buttonPosition="avatar"
                  wrapperClassName="shrink-0"
                  className="w-16 h-16 rounded-full object-cover ring-2 ring-dark-primary/70"
                  onEdit={onChangeAvatar}
                />
                {editingProfile ? (
                  <div className="flex flex-col sm:flex-row gap-gutter-sm flex-1">
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      aria-label="Display Name"
                      className="px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                    />
                    <input
                      type="text"
                      value={draftHandle}
                      onChange={(e) => setDraftHandle(e.target.value)}
                      aria-label="Handle"
                      className="px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-mono text-mono-sm text-dark-secondary focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col min-w-0">
                    <span className="font-headline text-headline-md text-dark-on-surface truncate">
                      {settings.displayName}
                    </span>
                    <span className="font-mono text-mono-sm text-dark-secondary truncate">
                      {settings.handle} · Pro Squad Host
                    </span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-gutter-xs shrink-0">
                <button
                  type="button"
                  onClick={onChangeAvatar}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-xl bg-dark-secondary-container text-dark-on-secondary-container clay-pill hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                >
                  <Icon name="photo_camera" size={16} />
                  <span className="font-label text-label-md">Change Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (editingProfile) {
                      handleSave();
                    } else {
                      setDraftName(settings.displayName);
                      setDraftHandle(settings.handle);
                      setEditingProfile(true);
                    }
                  }}
                  className="px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface hover:bg-dark-surface-container-highest transition-colors whitespace-nowrap shrink-0"
                >
                  <span className="font-label text-label-md">
                    {editingProfile ? 'Apply Profile' : 'Edit Profile'}
                  </span>
                </button>
              </div>
            </article>

            {/* Audio, Video & Stream Capture */}
            <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-dark-on-surface">
                Stream &amp; Voice Capture
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset flex items-center justify-between gap-gutter-sm cursor-pointer">
                  <div>
                    <span className="font-label text-label-md text-dark-on-surface block">
                      60fps Replay Buffer
                    </span>
                    <span className="font-body text-body-sm text-dark-on-surface-variant">
                      Auto-save last 5 minutes
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.replayBuffer60fps}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        replayBuffer60fps: e.target.checked,
                      })
                    }
                    aria-label="60fps Replay Buffer"
                    className="w-5 h-5 rounded bg-dark-surface-container border-dark-outline-variant text-dark-primary-container focus:ring-dark-secondary/50"
                  />
                </label>
                <label className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset flex items-center justify-between gap-gutter-sm cursor-pointer">
                  <div>
                    <span className="font-label text-label-md text-dark-on-surface block">
                      AI Noise Suppression
                    </span>
                    <span className="font-body text-body-sm text-dark-on-surface-variant">
                      Filter keyboard &amp; fan noise
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.aiNoiseSuppression}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        aiNoiseSuppression: e.target.checked,
                      })
                    }
                    aria-label="AI Noise Suppression"
                    className="w-5 h-5 rounded bg-dark-surface-container border-dark-outline-variant text-dark-primary-container focus:ring-dark-secondary/50"
                  />
                </label>
              </div>
            </article>
          </div>

          {/* Isolated Destructive / Sign Out Row */}
          <div className="p-gutter-md rounded-2xl bg-dark-surface-container-lowest clay-inset flex flex-wrap items-center justify-between gap-gutter-md">
            <div>
              <span className="font-title text-title-md text-dark-on-surface block">
                Session &amp; Security
              </span>
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                Signed in as {userEmail ?? "this account"} on Desktop
              </span>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-error-container text-dark-on-error-container clay-btn-danger hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              <Icon name="logout" size={18} />
              <span className="font-label text-label-md">Sign Out</span>
            </button>
          </div>
        </section>
      </MotionMain>

      {/* 3. FULL-HEIGHT RIGHT SIDEBAR — RIG DIAGNOSTICS */}
      <MotionAside
        aria-label="Rig and network diagnostics"
        className="h-full flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
      >
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Rig Telemetry
            </h2>
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container">
              <span className="font-label text-label-sm">Optimal</span>
            </span>
          </div>

          <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-dark-on-surface-variant">
                Voice Ping
              </span>
              <span className="font-mono text-mono-sm text-online tabular-nums">14 ms</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-dark-on-surface-variant">
                Encoder
              </span>
              <span className="font-mono text-mono-sm text-dark-secondary">
                {settings.replayBuffer60fps ? 'NVENC H.265' : 'Paused'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-dark-on-surface-variant">
                Replay Storage
              </span>
              <span className="font-mono text-mono-sm text-dark-primary tabular-nums">
                14.2 / 50 GB
              </span>
            </div>
          </article>

          <button
            type="button"
            onClick={() => onNavigate('admin-overview')}
            className="w-full py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-secondary hover:bg-dark-surface-container-high font-label text-label-md flex items-center justify-center gap-gutter-xs"
          >
            <Icon name="admin_panel_settings" size={18} />
            <span>Open Admin Control Plane</span>
          </button>
        </div>

        <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">
            WryxHub Desktop v2.4
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            All zone services &amp; 60fps stream relays online.
          </span>
        </div>
      </MotionAside>
    </>
  );
};
