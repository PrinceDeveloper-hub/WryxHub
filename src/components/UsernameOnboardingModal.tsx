import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { silk } from '@/lib/motion';
import { invokeApi } from '../lib/supabase/api';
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
  initialUsername?: string;
  onClaim: (username: string) => Promise<FriendActionResult>;
}

type UsernameAvailability = {
  available: boolean;
  valid?: boolean;
  message: string;
};

async function checkUsernameAvailability(
  username: string,
  email: string,
  ownerKey: string,
): Promise<UsernameAvailability> {
  const validationError = validateUsername(username);
  if (validationError) {
    return { available: false, valid: false, message: validationError };
  }
  // Without Supabase there is no shared directory to query; Clerk/local
  // account uniqueness is still enforced when the username is submitted.
  if (!supabaseConfigured) {
    return { available: true, valid: true, message: 'Username available' };
  }
  try {
    const result = await invokeApi<UsernameAvailability>(
      'users.checkUsernameAvailable',
      {
        username: usernameLower(username),
        email: email || undefined,
        ownerKey: ownerKey || undefined,
      },
      { timeoutMs: 5000 },
    );
    if (result && typeof result.available === 'boolean') return result;
    return { available: true, valid: true, message: 'Username available' };
  } catch {
    // Let the claim call be the final authority if the check cannot reach
    // the backend; the error surfaces on submit instead of blocking forever.
    return { available: true, valid: true, message: 'Username available' };
  }
}

/**
 * Blocking one-step gate shown after login until the account has a unique
 * gamertag. Every account (Google/Discord/Clerk/local) must land on this before
 * using the workspace; the `@` prefix is always shown in front of the input.
 */
export const UsernameOnboardingModal: React.FC<UsernameOnboardingModalProps> = ({
  name,
  email,
  ownerKey,
  initialUsername,
  onClaim,
}) => {
  const [value, setValue] = useState(() => cleanUsername(initialUsername));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<UsernameAvailability | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const validationError = validateUsername(value);
  const trimmed = value.trim();

  // Block page scrolling and keep keyboard focus inside the gate while it is
  // open, so nothing in the workspace can be used before a username is chosen.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = formRef.current;
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'input, button, [href], select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute('disabled') && element.tabIndex !== -1);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!root.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  // Debounced live uniqueness check as the visitor types their gamertag.
  useEffect(() => {
    if (!trimmed || validationError) {
      setChecking(false);
      setAvailability(null);
      return;
    }
    setChecking(true);
    setAvailability(null);
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const result = await checkUsernameAvailability(usernameLower(trimmed), email, ownerKey);
      if (cancelled) return;
      setChecking(false);
      setAvailability(result);
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmed, validationError, email, ownerKey]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (validationError) {
      setError(validationError);
      return;
    }
    if (checking) return;
    if (availability && !availability.available) {
      setError(availability.message || 'Username is not available.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const live = await checkUsernameAvailability(usernameLower(trimmed), email, ownerKey);
      setAvailability(live);
      if (!live.available) {
        setError(live.message || 'Username is not available.');
        return;
      }
      const result = await onClaim(cleanUsername(trimmed).toLowerCase());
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
    ? trimmed
      ? { kind: 'invalid' as const, text: validationError }
      : null
    : checking || (trimmed && !availability)
      ? { kind: 'checking' as const, text: 'Checking username...' }
      : availability?.available
        ? { kind: 'available' as const, text: `@${usernameLower(trimmed)} is available` }
        : availability
          ? { kind: 'taken' as const, text: availability.message || 'Username already taken' }
          : null;

  const canSubmit =
    !busy &&
    !validationError &&
    !checking &&
    Boolean(trimmed) &&
    availability?.available === true;

  return (
    <motion.div
      {...silk.backdrop}
      className="fixed inset-0 z-[350] flex items-center justify-center bg-black/75 backdrop-blur-md p-gutter-sm sm:p-gutter-lg overscroll-none select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="choose-username-heading"
      aria-describedby="choose-username-description"
    >
      <motion.form
        ref={formRef}
        {...silk.modal}
        onSubmit={submit}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md select-text"
      >
        <div className="flex items-center gap-gutter-sm">
          <span className="w-10 h-10 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
            <Icon name="alternate_email" size={20} />
          </span>
          <div className="flex flex-col min-w-0">
            <h2 id="choose-username-heading" className="font-headline text-headline-md text-dark-on-surface">
              Choose your unique username
            </h2>
            <p
              id="choose-username-description"
              className="font-body text-body-sm text-dark-on-surface-variant truncate"
            >
              {name || email || 'Your account'} - friends find you by your @gamertag
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="claim-username" className="font-label text-label-md text-dark-on-surface">
            Username
          </label>
          <div className="relative">
            <span
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-mono-md text-dark-primary"
            >
              @
            </span>
            <input
              id="claim-username"
              type="text"
              value={value}
              disabled={busy}
              onChange={(event) => {
                setValue(event.target.value.replace(/^@+/, ''));
                setError(null);
                setAvailability(null);
              }}
              maxLength={USERNAME_MAX_LENGTH + 1}
              placeholder="your_name"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              aria-describedby="claim-username-help claim-username-feedback"
              className="w-full pl-8 pr-10 py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-mono text-mono-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60 disabled:opacity-60"
            />
            {availability?.available && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <Icon name="check_circle" size={18} filled className="text-online" />
              </span>
            )}
          </div>
          <p id="claim-username-help" className="font-body text-body-sm text-dark-on-surface-variant">
            {USERNAME_MIN_LENGTH}-{USERNAME_MAX_LENGTH} characters. Letters, numbers, _ and . only.
            The @ is added automatically.
          </p>
          <div id="claim-username-feedback" aria-live="polite">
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
          </div>
          {error && (
            <p role="alert" className="font-body text-body-sm text-dark-error">
              {error}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          aria-busy={busy}
          className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {busy ? (
            <span
              aria-hidden="true"
              className="h-4 w-4 rounded-full border-2 border-dark-outline-variant border-t-dark-primary animate-spin"
            />
          ) : (
            <Icon name="check_circle" size={16} />
          )}
          <span className="font-label text-label-lg">
            {busy ? 'Claiming username...' : 'Claim @username & continue'}
          </span>
        </button>
      </motion.form>
    </motion.div>
  );
};
