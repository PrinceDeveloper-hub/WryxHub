import React, { useCallback, useRef, useState } from 'react';
import { useBackend } from '../lib/backend';
import { useAuth } from '../lib/auth';
import { describeStreamError } from '../utils/streams';
import { Icon } from '../components/Icon';
import { TopHeader } from '../components/TopHeader';
import { MotionMain } from '../components/MotionShell';

interface StreamSetupViewProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onNavigate: (screen: string) => void;
  onShowToast: (msg: string) => void;
}

/**
 * Streamer setup page: start a new livestream.
 *
 * Calls the server-authoritative `streams.createStream` action, which resolves
 * the caller identity from their verified Clerk session and enforces max 20
 * concurrent viewers. On success navigates to `/streams/live/<externalId>`.
 */
export const StreamSetupView: React.FC<StreamSetupViewProps> = ({
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onNavigate,
  onShowToast,
}) => {
  const backend = useBackend();
  const { user } = useAuth();
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      setIsCreating(true);

      const form = e.currentTarget as HTMLFormElement;
      const formData = new FormData(form);
      const externalId = String(formData.get('externalId') || '').trim();
      const title = String(formData.get('title') || '').trim() || 'My Stream';
      const description = String(formData.get('description') || '').trim();
      const category = String(formData.get('category') || 'general');
      const recordingEnabled = formData.get('recording') === 'on';

      if (!externalId) {
        setError('Please give your stream a short external id (slug).');
        setIsCreating(false);
        return;
      }

      try {
        const result = await backend.actions.createStream(
          {
            externalId,
            title,
            description,
            category,
            maxViewers: 20,
            recordingEnabled,
            clientKey: `stream-${externalId}`,
          },
          { name: user?.name ?? '', email: user?.email },
        );
        if (!result) {
          setError('Could not start stream — try again.');
          setIsCreating(false);
          return;
        }
        onNavigate('live-watch');
        onShowToast('Stream started.');
      } catch (err) {
        setError(describeStreamError(err));
        setIsCreating(false);
      }
    },
    [backend, user, onNavigate, onShowToast],
  );

  return (
    <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
      <TopHeader
        searchPlaceholder="Search streams..."
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        notificationCount={notificationCount}
        onClearNotifications={onClearNotifications}
        onOpenMembers={() => onNavigate('party')}
        onStartMeeting={() => onNavigate('streams')}
      />

      <section className="flex-1 min-h-0 flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg">
        <h2 className="font-headline text-headline-md text-dark-on-surface mb-gutter-md">
          Start a Livestream
        </h2>
        <p className="font-body text-body-sm text-dark-on-surface-variant mb-gutter-lg">
          Choose your stream id, title and category. Viewers watch your
          camera + screen in real time. Max 20 concurrent viewers.
        </p>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="flex flex-col gap-gutter-md max-w-xl"
        >
          <div className="flex flex-col gap-gutter-xs">
            <label className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
              Stream ID (slug)
            </label>
            <input
              name="externalId"
              type="text"
              placeholder="e.g. gaming-zone-final"
              required
              className="w-full px-gutter-sm py-2 rounded-lg bg-dark-surface-container text-dark-on-surface focus:ring-2 focus:ring-dark-primary outline-none"
            />
            <span className="font-body text-body-xs text-dark-tertiary italic">
              Lowercase letters, numbers and hyphens only.
            </span>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
              Title
            </label>
            <input
              name="title"
              type="text"
              placeholder="e.g. Cyber-Arena Finals — Squad Scrim"
              className="w-full px-gutter-sm py-2 rounded-lg bg-dark-surface-container text-dark-on-surface focus:ring-2 focus:ring-dark-primary outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
              Category
            </label>
            <select
              name="category"
              className="w-full px-gutter-sm py-2 rounded-lg bg-dark-surface-container text-dark-on-surface focus:ring-2 focus:ring-dark-primary outline-none"
            >
              <option value="general">General</option>
              <option value="gaming">Gaming</option>
              <option value="music">Music</option>
              <option value="design">Design</option>
              <option value="code">Coding</option>
            </select>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <input
              name="recording"
              type="checkbox"
              defaultChecked={true}
              className="rounded bg-dark-surface-container focus:ring-dark-primary"
            />
            <label className="font-label text-label-sm text-dark-on-surface cursor-pointer">
              Enable recording (records last 5-minute DVR buffer)
            </label>
          </div>

          {error && (
            <div className="rounded-lg bg-dark-error-container/40 border border-dark-error/30 p-gutter-sm">
              <span className="font-body text-body-sm text-dark-on-error">{error}</span>
            </div>
          )}

          <div className="flex items-center gap-gutter-sm">
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary disabled:opacity-60 hover:opacity-95 transition-opacity"
            >
              <Icon name="radio_button_on" size={16} filled />
              <span className="font-label text-label-md whitespace-nowrap">
                {isCreating ? 'Starting stream…' : 'Go Live'}
              </span>
            </button>
          </div>
        </form>

        <p className="mt-gutter-lg font-body text-body-sm text-dark-on-surface-variant">
          Once live, viewers open your stream at <code className="font-mono text-mono-sm">
            /streams/live/your-stream-id
          </code>.
        </p>
      </section>
    </MotionMain>
  );
};
