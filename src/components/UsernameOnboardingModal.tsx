import React, { useState } from 'react';
import { useApiQuery } from '../lib/supabase/live';
import { supabaseConfigured } from '../lib/supabase/client';
import { FriendActionResult } from '../types';
import { Icon } from './Icon';
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  cleanUsername,
  usernameLower,
  validateUsername,
} from '../utils/username';

interface UsernameOnboardingModalProps {
  name: string;
  email: string;
  ownerKey: string;
  onClaim: (username: string) => Promise<FriendActionResult>;
}

/**
 * One-step modal shown when a signed-in account (Clerk/OAuth or an older local
 * account) has no unique username yet. Uses a live Convex availability query.
 */
export const UsernameOnboardingModal: React.FC<UsernameOnboardingModalProps> = ({
  name,
  email,
  ownerKey,
  onClaim,
}) => {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const validationError = validateUsername(value);
  const lower = usernameLower(value);
  const availability = useApiQuery<{ available: boolean; valid?: boolean; message: string }>(
    supabaseConfigured && !validationError ? 'users.checkUsernameAvailable' : null,
    { username: lower, email: email || undefined, ownerKey: ownerKey || undefined },
    ['users'],
  );

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!availability?.available) {
      setError(availability?.message || 'Username is not available.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await onClaim(cleanUsername(value));
      if (result.status !== 'ok') {
        setError(result.message || 'Could not claim that username.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim that username.');
    } finally {
      setBusy(false);
    }
  };

  const feedback = validationError
    ? value.trim()
      ? { kind: 'invalid' as const, text: validationError }
      : null
    : availability?.available
      ? { kind: 'available' as const, text: availability.message }
      : availability
        ? { kind: 'taken' as const, text: availability.message }
        : { kind: 'checking' as const, text: 'Checking username...' };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="choose-username-heading"
    >
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-md"
      >
        <div className="flex items-center gap-gutter-sm">
          <span className="w-10 h-10 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
            <Icon name="alternate_email" size={20} />
          </span>
          <div className="flex flex-col min-w-0">
            <h2 id="choose-username-heading" className="font-headline text-headline-md text-dark-on-surface">
              Choose Your Unique Username
            </h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant truncate">
              {name || email || 'Your account'} · friends use this to find you
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="claim-username" className="font-label text-label-md text-dark-on-surface">
            Username
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-mono-md text-dark-on-surface-variant">
              @
            </span>
            <input
              id="claim-username"
              type="text"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
              maxLength={USERNAME_MAX_LENGTH + 1}
              placeholder="your_name"
              autoComplete="username"
              autoFocus
              aria-describedby="claim-username-feedback"
              className="w-full pl-8 pr-10 py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-mono text-mono-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
            />
            {availability?.available && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <Icon name="check_circle" size={18} filled className="text-online" />
              </span>
            )}
          </div>
          <p id="claim-username-feedback" className="font-body text-body-sm text-dark-on-surface-variant">
            {USERNAME_MIN_LENGTH}-{USERNAME_MAX_LENGTH} characters. Letters, numbers, _ and . only.
          </p>
          {feedback && (
            <p
              role="status"
              className={`font-body text-body-sm inline-flex items-center gap-1 ${
                feedback.kind === 'available'
                  ? 'text-online'
                  : feedback.kind === 'checking'
                    ? 'text-dark-on-surface-variant'
                    : 'text-dark-error'
              }`}
            >
              {feedback.kind === 'available' && (
                <Icon name="check_circle" size={16} filled className="text-online shrink-0" />
              )}
              {feedback.text}
            </p>
          )}
          {error && (
            <p role="alert" className="font-body text-body-sm text-dark-error">
              {error}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={busy || Boolean(validationError) || !availability?.available}
          className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary disabled:opacity-50"
        >
          <Icon name="check_circle" size={16} />
          <span className="font-label text-label-lg">
            {busy ? 'Claiming...' : 'Continue to Workspace'}
          </span>
        </button>
      </form>
    </div>
  );
};
