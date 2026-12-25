import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { IMAGES } from '../data/mockData';
import { WorkspaceScreen, ZoneItem } from '../types';
import { resolveCustomImage } from '../utils/imageLogic';
import { SafeImage } from '../components/SafeImage';
import { Icon } from '../components/Icon';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter';
import { MIN_PASSWORD_LENGTH } from '../utils/passwordStrength';
import { cleanUsername, validateUsername } from '../utils/username';
import {
  OAuthLoadingOverlay,
  type OAuthProvider,
} from '../components/auth/OAuthLoadingOverlay';
import { AuthBackdrop } from '../components/auth/AuthBackdrop';
import { ThemeTogglePill } from '../components/guest/ThemeTogglePill';

export interface AuthSubmitResult {
  fullName: string;
  gamertag: string;
  email: string;
  password: string;
}

type VerificationType = 'email' | 'phone' | null;

interface AuthViewProps {
  mode: 'sign-in' | 'sign-up';
  zones: ZoneItem[];
  activeZoneId: string;
  onSelectZone: (zoneId: string) => void;
  authHeroImage?: string;
  partyImage?: string;
  onSwitchMode: (screen: WorkspaceScreen) => void;
  onCompleteAuth: (displayName?: string, handle?: string, starterZones?: string[]) => void;
  /** Real-time username availability check for the signup form. */
  onCheckUsername?: (
    username: string
  ) => Promise<{ available: boolean; message: string } | null>;
  /** Real sign-in. Returns an error message, or null on success. */
  onSubmitSignIn?: (
    email: string,
    password: string,
    remember: boolean
  ) => Promise<string | null>;
  /** Starts a Clerk social sign-in (Google or Discord). Returns an error message, or null if redirecting. */
  onOAuthSignIn?: (provider: OAuthProvider) => Promise<string | null>;
  /** Starts a password reset for the given email or gamertag. Returns an error message, or null on success. */
  onForgotPassword?: (identifier: string) => Promise<string | null>;
  /** Real sign-up. Returns an error message, or 'VERIFICATION_REQUIRED' if verification needed, or null on success. */
  onSubmitSignUp?: (
    payload: AuthSubmitResult,
    remember: boolean
  ) => Promise<string | null>;

  // Verification props (sign-up)
  verificationType?: VerificationType;
  onVerifyCode?: (code: string) => Promise<string | null>;
  onResendCode?: () => Promise<string | null>;
  onCancelVerification?: () => void;

  // Verification props (sign-in)
  signInVerificationType?: VerificationType;
  onSignInVerifyCode?: (code: string) => Promise<string | null>;
  onSignInResendCode?: () => Promise<string | null>;
  onSignInCancelVerification?: () => void;
}

const STARTER_ZONE_OPTIONS = [
  { id: 'gaming', label: 'Gaming', icon: 'sports_esports', iconColor: 'text-dark-tertiary' },
  { id: 'dev', label: 'Dev', icon: 'code', iconColor: 'text-dark-primary' },
  { id: 'design', label: 'Design', icon: 'palette', iconColor: 'text-dark-secondary' },
  { id: 'creative', label: 'Creative', icon: 'auto_awesome', iconColor: 'text-dark-tertiary' },
];

export const AuthView: React.FC<AuthViewProps> = ({
  mode,
  zones,
  activeZoneId,
  onSelectZone,
  authHeroImage,
  partyImage,
  onSwitchMode,
  onCompleteAuth,
  onCheckUsername,
  onSubmitSignIn,
  onOAuthSignIn,
  onForgotPassword,
  onSubmitSignUp,
  verificationType,
  onVerifyCode,
  onResendCode,
  onCancelVerification,
  signInVerificationType,
  onSignInVerifyCode,
  onSignInResendCode,
  onSignInCancelVerification,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [authZonesOpen, setAuthZonesOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<OAuthProvider | null>(null);

  useEffect(() => {
    if (!authZonesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthZonesOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authZonesOpen]);
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);

  // Recover from the browser's back-forward cache when a visitor cancels the
  // provider window and returns here: the page must not stay locked.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setOauthBusy(null);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  // Switching between sign-in and sign-up must never carry a stale error,
  // password or verification code across forms.
  useEffect(() => {
    setError(null);
    setPassword('');
    setSignupPassword('');
    setVerificationCode('');
    setVerificationError(null);
    setOauthBusy(null);
  }, [mode]);

  // Sign Up state
  const [fullName, setFullName] = useState('');
  const [gamertag, setGamertag] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [selectedZones, setSelectedZones] = useState<string[]>(['gaming', 'dev']);
  const [usernameFeedback, setUsernameFeedback] = useState<{
    kind: 'checking' | 'available' | 'taken' | 'invalid';
    text: string;
  } | null>(null);
  const checkUsernameRef = useRef(onCheckUsername);
  checkUsernameRef.current = onCheckUsername;

  useEffect(() => {
    if (mode !== 'sign-up') return;
    const raw = gamertag.trim();
    if (!raw) {
      setUsernameFeedback(null);
      return;
    }
    const validationError = validateUsername(raw);
    if (validationError) {
      setUsernameFeedback({ kind: 'invalid', text: validationError });
      return;
    }
    setUsernameFeedback({ kind: 'checking', text: 'Checking username...' });
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const checker = checkUsernameRef.current;
      if (!checker) {
        if (!cancelled) {
          setUsernameFeedback({ kind: 'available', text: 'Username available' });
        }
        return;
      }
      try {
        const result = await checker(cleanUsername(raw));
        if (cancelled) return;
        if (!result) {
          setUsernameFeedback({ kind: 'available', text: 'Username available' });
        } else if (result.available) {
          setUsernameFeedback({ kind: 'available', text: result.message || 'Username available' });
        } else {
          setUsernameFeedback({ kind: 'taken', text: result.message || 'Username already taken' });
        }
      } catch {
        if (!cancelled) {
          setUsernameFeedback({ kind: 'taken', text: 'Could not check username. Try again.' });
        }
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [gamertag, mode]);

  // Verification state
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const toggleZone = (id: string) => {
    setSelectedZones((prev) =>
      prev.includes(id) ? prev.filter((z) => z !== id) : [...prev, id]
    );
  };

  const handleSignIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!onSubmitSignIn) {
      onCompleteAuth();
      return;
    }
    setBusy(true);
    try {
      const message = await onSubmitSignIn(email.trim(), password, keepSignedIn);
      if (message) setError(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!onSubmitSignUp) {
      onCompleteAuth(
        fullName.trim() || 'New member',
        gamertag.trim() || '@member',
        selectedZones
      );
      return;
    }
    const usernameError = validateUsername(gamertag);
    if (usernameError) {
      setError(usernameError);
      return;
    }
    if (usernameFeedback?.kind === 'taken' || usernameFeedback?.kind === 'invalid') {
      setError(usernameFeedback.text);
      return;
    }
    setBusy(true);
    try {
      const message = await onSubmitSignUp(
        {
          fullName: fullName.trim(),
          gamertag: cleanUsername(gamertag),
          email: signupEmail.trim(),
          password: signupPassword,
        },
        keepSignedIn
      );
      if (message === 'VERIFICATION_REQUIRED') {
        // Verification UI will be shown via verificationType prop
        setVerificationCode('');
        setVerificationError(null);
        return;
      }
      if (message) setError(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-up failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleProvider = async (provider: OAuthProvider) => {
    if (busy || oauthBusy) return;
    setError(null);
    const label =
      provider === 'google' ? 'Google' : provider === 'discord' ? 'Discord' : 'GitHub';
    if (!onOAuthSignIn) {
      setError(`${label} sign-in is not available right now. Use your email or gamertag and password.`);
      return;
    }
    setOauthBusy(provider);
    try {
      const message = await onOAuthSignIn(provider);
      if (message) setError(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : `${label} sign-in failed. Please try again.`);
    } finally {
      setOauthBusy(null);
    }
  };

  const renderProviderSpinner = () => (
    <span
      aria-hidden="true"
      className="h-[18px] w-[18px] rounded-full border-2 border-dark-outline-variant border-t-dark-primary animate-spin"
    />
  );

  const handleForgotPassword = async () => {
    if (forgotBusy) return;
    setError(null);
    if (!onForgotPassword) {
      setError('Password reset is not available right now.');
      return;
    }
    setForgotBusy(true);
    try {
      const message = await onForgotPassword(email.trim());
      if (message) setError(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start password reset. Please try again.');
    } finally {
      setForgotBusy(false);
    }
  };

  const renderOAuthButtons = () => !onOAuthSignIn ? null : (
    <>
      <div className="grid grid-cols-3 gap-gutter-sm">
        <button
          type="button"
          onClick={() => void handleProvider('google')}
          disabled={Boolean(oauthBusy) || busy}
          aria-busy={oauthBusy === 'google'}
          className="py-gutter-sm px-gutter-md rounded-xl bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-on-surface flex items-center justify-center gap-gutter-xs transition-colors disabled:opacity-60 disabled:cursor-progress"
        >
          {oauthBusy === 'google' ? (
            renderProviderSpinner()
          ) : (
            <Icon name="account_circle" size={18} className="text-dark-tertiary" />
          )}
          <span className="font-label text-label-md">Google</span>
        </button>
        <button
          type="button"
          onClick={() => void handleProvider('discord')}
          disabled={Boolean(oauthBusy) || busy}
          aria-busy={oauthBusy === 'discord'}
          className="py-gutter-sm px-gutter-md rounded-xl bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-on-surface flex items-center justify-center gap-gutter-xs transition-colors disabled:opacity-60 disabled:cursor-progress"
        >
          {oauthBusy === 'discord' ? (
            renderProviderSpinner()
          ) : (
            <Icon name="headset_mic" size={18} className="text-dark-primary" />
          )}
          <span className="font-label text-label-md">Discord</span>
        </button>
        <button
          type="button"
          onClick={() => void handleProvider('github')}
          disabled={Boolean(oauthBusy) || busy}
          aria-busy={oauthBusy === 'github'}
          className="py-gutter-sm px-gutter-md rounded-xl bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-on-surface flex items-center justify-center gap-gutter-xs transition-colors disabled:opacity-60 disabled:cursor-progress"
        >
          {oauthBusy === 'github' ? (
            renderProviderSpinner()
          ) : (
            <Icon name="code" size={18} className="text-dark-on-surface" />
          )}
          <span className="font-label text-label-md">GitHub</span>
        </button>
      </div>

      <div className="flex items-center gap-gutter-md">
        <span className="flex-1 h-px bg-dark-outline-variant/60" />
        <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
          Or with email
        </span>
        <span className="flex-1 h-px bg-dark-outline-variant/60" />
      </div>
    </>
  );

  const handleVerifyCode = async () => {
    if (!onVerifyCode || !verificationCode || verificationCode.length !== 6) return;
    
    setVerificationBusy(true);
    setVerificationError(null);
    try {
      const message = await onVerifyCode(verificationCode);
      if (message === 'VERIFICATION_REQUIRED') {
        // Another verification step needed - UI will update via verificationType prop
        setVerificationCode('');
        return;
      }
      if (message) setVerificationError(message);
    } catch (err) {
      setVerificationError(err instanceof Error ? err.message : 'Verification failed. Please try again.');
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleResendCode = async () => {
    if (!onResendCode) return;
    
    setVerificationBusy(true);
    setVerificationError(null);
    try {
      const message = await onResendCode();
      if (message) {
        setVerificationError(message);
      } else {
        setVerificationCode('');
      }
    } catch (err) {
      setVerificationError(err instanceof Error ? err.message : 'Could not resend the code.');
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleCancelVerification = () => {
    setVerificationCode('');
    setVerificationError(null);
    if (onCancelVerification) onCancelVerification();
  };

  // Sign-in verification handlers
  const handleSignInVerifyCode = async () => {
    if (!onSignInVerifyCode || !verificationCode || verificationCode.length !== 6) return;
    
    setVerificationBusy(true);
    setVerificationError(null);
    try {
      const message = await onSignInVerifyCode(verificationCode);
      if (message === 'VERIFICATION_REQUIRED') {
        // Another verification step needed - UI will update via signInVerificationType prop
        setVerificationCode('');
        return;
      }
      if (message) setVerificationError(message);
    } catch (err) {
      setVerificationError(err instanceof Error ? err.message : 'Verification failed. Please try again.');
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleSignInResendCode = async () => {
    if (!onSignInResendCode) return;
    
    setVerificationBusy(true);
    setVerificationError(null);
    try {
      const message = await onSignInResendCode();
      if (message) {
        setVerificationError(message);
      } else {
        setVerificationCode('');
      }
    } catch (err) {
      setVerificationError(err instanceof Error ? err.message : 'Could not resend the code.');
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleSignInCancelVerification = () => {
    setVerificationCode('');
    setVerificationError(null);
    if (onSignInCancelVerification) onSignInCancelVerification();
  };

  // Render verification UI if needed
  const renderVerificationUI = () => {
    if (!verificationType) return null;

    return (
      <div className="mt-gutter-md p-gutter-md rounded-xl bg-dark-surface-container clay-card border border-dark-outline-variant">
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm text-center">
            <Icon
              name={verificationType === 'email' ? 'mail' : 'phone'}
              size={20}
              className="text-dark-primary"
            />
            <span className="font-label text-label-md text-dark-on-surface">
              {verificationType === 'email' ? 'Email' : 'Phone'} Verification
            </span>
          </div>
          <p className="font-body text-body-sm text-dark-on-surface-variant text-center">
            {verificationType === 'email'
              ? 'Enter the 6-digit code sent to your email'
              : 'Enter the 6-digit code sent via SMS'}
          </p>

          <div className="flex justify-center gap-gutter-xs mt-gutter-sm">
            {[...Array(6)].map((_, i) => (
              <input
                key={i}
                type="text"
                maxLength={1}
                value={verificationCode[i] || ''}
                onChange={(e) => {
                  const value = e.target.value.slice(0, 1);
                  if (!/^\d*$/.test(value)) return;
                  const newCode = verificationCode.split('');
                  newCode[i] = value;
                  setVerificationCode(newCode.join(''));
                  if (value && i < 5) {
                    const nextInput = document.querySelector(`[data-otp-index="${i + 1}"]`);
                    (nextInput as HTMLInputElement)?.focus();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Backspace' && !verificationCode[i] && i > 0) {
                    const prevInput = document.querySelector(`[data-otp-index="${i - 1}"]`);
                    (prevInput as HTMLInputElement)?.focus();
                  }
                }}
                data-otp-index={i}
                className="w-10 h-10 text-center font-mono text-lg rounded-lg bg-dark-surface-container clay-inset border border-dark-outline-variant focus:border-dark-primary focus:outline-none focus:ring-2 focus:ring-dark-primary/50"
                autoComplete="one-time-code"
                inputMode="numeric"
                disabled={verificationBusy}
              />
            ))}
          </div>

          {verificationError && (
            <p className="font-body text-body-sm text-dark-error text-center" role="alert">
              {verificationError}
            </p>
          )}

          <div className="flex flex-col gap-gutter-sm mt-gutter-sm">
            <button
              type="button"
              onClick={handleVerifyCode}
              disabled={verificationBusy || verificationCode.length !== 6}
              className="w-full py-gutter-md rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity flex items-center justify-center gap-gutter-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {verificationBusy ? (
                <>
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  <span className="font-label text-label-md">Verifying...</span>
                </>
              ) : (
                <span className="font-label text-label-lg">Verify &amp; Continue</span>
              )}
            </button>

            <button
              type="button"
              onClick={handleResendCode}
              disabled={verificationBusy}
              className="w-full py-gutter-md rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high transition-colors disabled:opacity-50"
            >
              {verificationBusy ? 'Sending...' : 'Resend Code'}
            </button>

            <button
              type="button"
              onClick={handleCancelVerification}
              disabled={verificationBusy}
              className="font-label text-label-md text-dark-secondary hover:underline disabled:opacity-50"
            >
              Change verification method
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Render sign-in verification UI if needed
  const renderSignInVerificationUI = () => {
    if (!signInVerificationType) return null;

    return (
      <div className="mt-gutter-md p-gutter-md rounded-xl bg-dark-surface-container clay-card border border-dark-outline-variant">
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm text-center">
            <Icon
              name={signInVerificationType === 'email' ? 'mail' : 'phone'}
              size={20}
              className="text-dark-primary"
            />
            <span className="font-label text-label-md text-dark-on-surface">
              {signInVerificationType === 'email' ? 'Email' : 'Phone'} Verification
            </span>
          </div>
          <p className="font-body text-body-sm text-dark-on-surface-variant text-center">
            {signInVerificationType === 'email'
              ? 'Enter the 6-digit code sent to your email'
              : 'Enter the 6-digit code sent via SMS'}
          </p>

          <div className="flex justify-center gap-gutter-xs mt-gutter-sm">
            {[...Array(6)].map((_, i) => (
              <input
                key={i}
                type="text"
                maxLength={1}
                value={verificationCode[i] || ''}
                onChange={(e) => {
                  const value = e.target.value.slice(0, 1);
                  if (!/^\d*$/.test(value)) return;
                  const newCode = verificationCode.split('');
                  newCode[i] = value;
                  setVerificationCode(newCode.join(''));
                  if (value && i < 5) {
                    const nextInput = document.querySelector(`[data-otp-index="${i + 1}"]`);
                    (nextInput as HTMLInputElement)?.focus();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Backspace' && !verificationCode[i] && i > 0) {
                    const prevInput = document.querySelector(`[data-otp-index="${i - 1}"]`);
                    (prevInput as HTMLInputElement)?.focus();
                  }
                }}
                data-otp-index={i}
                className="w-10 h-10 text-center font-mono text-lg rounded-lg bg-dark-surface-container clay-inset border border-dark-outline-variant focus:border-dark-primary focus:outline-none focus:ring-2 focus:ring-dark-primary/50"
                autoComplete="one-time-code"
                inputMode="numeric"
                disabled={verificationBusy}
              />
            ))}
          </div>

          {verificationError && (
            <p className="font-body text-body-sm text-dark-error text-center" role="alert">
              {verificationError}
            </p>
          )}

          <div className="flex flex-col gap-gutter-sm mt-gutter-sm">
            <button
              type="button"
              onClick={handleSignInVerifyCode}
              disabled={verificationBusy || verificationCode.length !== 6}
              className="w-full py-gutter-md rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity flex items-center justify-center gap-gutter-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {verificationBusy ? (
                <>
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  <span className="font-label text-label-md">Verifying...</span>
                </>
              ) : (
                <span className="font-label text-label-lg">Verify &amp; Continue</span>
              )}
            </button>

            <button
              type="button"
              onClick={handleSignInResendCode}
              disabled={verificationBusy}
              className="w-full py-gutter-md rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high transition-colors disabled:opacity-50"
            >
              {verificationBusy ? 'Sending...' : 'Resend Code'}
            </button>

            <button
              type="button"
              onClick={handleSignInCancelVerification}
              disabled={verificationBusy}
              className="font-label text-label-md text-dark-secondary hover:underline disabled:opacity-50"
            >
              Change verification method
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (mode === 'sign-up') {
    return (
      <div className="wryx-workshop auth-theme-scope relative min-h-screen w-full flex flex-col p-gutter-md sm:p-gutter-xl">
        <AuthBackdrop />
        <div className="relative z-20 flex justify-end mb-4">
          <ThemeTogglePill layoutId="auth-view-theme-thumb" />
        </div>
        <div className="relative z-10 flex-1 flex items-center justify-center">
        <motion.main
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          className="w-full max-w-5xl rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl grid grid-cols-1 lg:grid-cols-2 gap-gutter-xl items-center"
        >
          {/* Left 3D Squad Onboarding Panel */}
          <section
            aria-label="WryxHub squad perks"
            className="rounded-2xl bg-dark-surface-container clay-card p-gutter-xl flex flex-col justify-between gap-gutter-lg h-full relative"
          >
            <div className="flex items-center justify-between">
              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setAuthZonesOpen((p) => !p)}
                aria-expanded={authZonesOpen}
                aria-controls="signup-wryxhub-zones-panel"
                aria-label="WryxHub — Toggle zone options"
                className="flex items-center gap-gutter-sm rounded-xl pr-2 py-1 hover:bg-dark-surface-container-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
              >
                <span className="w-10 h-10 rounded-md bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center clay-btn-primary">
                  <Icon name="hub" size={22} filled />
                </span>
                <span className="font-headline text-headline-md text-dark-on-surface tracking-tight">
                  WryxHub
                </span>
                <motion.span
                  animate={{ rotate: authZonesOpen ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                  className="inline-flex text-dark-on-surface-variant"
                >
                  <Icon name="keyboard_arrow_down" size={18} />
                </motion.span>
              </motion.button>
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container">
                <span className="font-label text-label-sm">Free for Squads</span>
              </span>
            </div>

            <AnimatePresence initial={false}>
              {authZonesOpen && (
                <motion.section
                  id="signup-wryxhub-zones-panel"
                  aria-label="Your Zones"
                  initial={{ opacity: 0, height: 0, y: -6 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={{ opacity: 0, height: 0, y: -6 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className="overflow-hidden"
                >
                  <div className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Your Zones
                    </span>
                    <div className="grid grid-cols-2 gap-gutter-xs">
                      {zones.map((z) => {
                        const active = z.id === activeZoneId;
                        return (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => {
                              setAuthZonesOpen(false);
                              onSelectZone(z.id);
                            }}
                            className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg text-left transition-colors ${
                              active
                                ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                                : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                            }`}
                          >
                            <Icon name={z.icon} size={15} className={active ? '' : z.iconColorClass} />
                            <span className="font-label text-label-sm truncate">{z.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            <div className="rounded-2xl bg-dark-surface-container-lowest clay-inset overflow-hidden">
              <SafeImage
                src={resolveCustomImage(partyImage, IMAGES.parties3d)}
                alt="3D gaming squad in a neon lounge"
                fallbackIcon="sports_esports"
                className="w-full h-56 object-cover"
              />
            </div>

            <div className="flex flex-col gap-gutter-md">
              <h1 className="font-headline text-headline-lg text-dark-on-surface text-balance">
                Build your zone. Stream in 60fps.
              </h1>
              <ul className="flex flex-col gap-gutter-sm">
                <li className="flex items-center gap-gutter-sm">
                  <Icon name="check_circle" size={18} className="text-dark-tertiary" />
                  <span className="font-body text-body-md text-dark-on-surface-variant">
                    HD voice parties &amp; instant screen share
                  </span>
                </li>
                <li className="flex items-center gap-gutter-sm">
                  <Icon name="check_circle" size={18} className="text-dark-secondary" />
                  <span className="font-body text-body-md text-dark-on-surface-variant">
                    Auto-saved game replays &amp; highlight clips
                  </span>
                </li>
                <li className="flex items-center gap-gutter-sm">
                  <Icon name="check_circle" size={18} className="text-dark-primary" />
                  <span className="font-body text-body-md text-dark-on-surface-variant">
                    Custom zones for Gaming, Dev, and Design
                  </span>
                </li>
              </ul>
            </div>
          </section>

          {/* Right Sign Up Form */}
          <section
            aria-labelledby="signup-heading"
            className="flex flex-col gap-gutter-md px-gutter-md py-gutter-sm"
          >
            <div className="flex flex-col gap-gutter-xs">
              <h2 id="signup-heading" className="font-display text-display-lg text-dark-on-surface">
                Create account
              </h2>
              <p className="font-body text-body-md text-dark-on-surface-variant">
                Claim your gamertag and pick your starter zones.
              </p>
            </div>

            {!verificationType ? (
              <>
                {renderOAuthButtons()}
                <form onSubmit={handleSignUp} method="post" className="flex flex-col gap-gutter-xs">
                  {/* Name & Gamertag */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                    <div className="flex flex-col gap-gutter-xs">
                      <label htmlFor="signup-name" className="font-label text-label-md text-dark-on-surface">
                        Full Name
                      </label>
                      <input
                        id="signup-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Your name"
                        className="w-full px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                      />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label htmlFor="signup-handle" className="font-label text-label-md text-dark-on-surface">
                        Username
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-mono-sm text-dark-on-surface-variant">
                          @
                        </span>
                        <input
                          id="signup-handle"
                          type="text"
                          value={gamertag}
                          onChange={(e) => setGamertag(e.target.value.replace(/^@+/, ''))}
                          placeholder="your_name"
                          autoComplete="username"
                          aria-describedby="signup-username-feedback"
                          className="w-full pl-8 pr-10 py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-mono text-mono-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                        />
                        {usernameFeedback?.kind === 'available' && (
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                            <Icon name="check_circle" size={18} filled className="text-online" />
                          </span>
                        )}
                      </div>
                      {usernameFeedback && (
                        <span
                          id="signup-username-feedback"
                          role="status"
                          className={`font-body text-body-sm inline-flex items-center gap-1 ${
                            usernameFeedback.kind === 'available'
                              ? 'text-online'
                              : usernameFeedback.kind === 'checking'
                                ? 'text-dark-on-surface-variant'
                                : 'text-dark-error'
                          }`}
                        >
                          {usernameFeedback.kind === 'available' && (
                            <Icon name="check_circle" size={16} filled className="text-online shrink-0" />
                          )}
                          {usernameFeedback.text}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Email */}
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="signup-email" className="font-label text-label-md text-dark-on-surface">
                      Email
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                                              placeholder="you@example.com"
                      className="w-full px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                    />
                  </div>

                  {/* Password */}
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="signup-password" className="font-label text-label-md text-dark-on-surface">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="signup-password"
                        type={showPassword ? 'text' : 'password'}
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                        aria-describedby="signup-password-strength"
                        className="w-full pl-gutter-md pr-10 py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-on-surface-variant hover:text-dark-secondary"
                      >
                        <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={18} />
                      </button>
                    </div>
                    <PasswordStrengthMeter
                      password={signupPassword}
                      className="mt-1"
                      id="signup-password-strength"
                    />
                  </div>

                  {/* Starter Zone Chips */}
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-dark-on-surface">
                      Starter Zones
                    </span>
                    <div className="flex flex-wrap gap-gutter-xs">
                      {STARTER_ZONE_OPTIONS.map((z) => {
                        const active = selectedZones.includes(z.id);
                        return (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => toggleZone(z.id)}
                            className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-all whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                                : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                            }`}
                          >
                            <Icon name={z.icon} size={15} className={active ? '' : z.iconColor} />
                            <span className="font-label text-label-md">{z.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Validation message */}
                  {error && (
                    <p role="alert" className="font-body text-body-sm text-dark-error">
                      {error}
                    </p>
                  )}

                  {/* Primary CTA */}
                  <button
                    type="submit"
                    disabled={busy || Boolean(oauthBusy)}
                    className="mt-gutter-xs w-full py-gutter-md rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity flex items-center justify-center gap-gutter-sm disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <span className="font-label text-label-lg">{busy ? 'Creating account...' : 'Create WryxHub Account'}</span>
                    <Icon name="rocket_launch" size={18} />
                  </button>
                </form>

                <p className="font-body text-body-md text-dark-on-surface-variant text-center">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => onSwitchMode('sign-in')}
                    className="font-label text-label-lg text-dark-secondary hover:underline"
                  >
                    Sign In
                  </button>
                </p>
              </>
            ) : (
              // Verification UI
              renderVerificationUI()
            )}
          </section>
        </motion.main>
        </div>
        {oauthBusy && <OAuthLoadingOverlay provider={oauthBusy} phase="connect" />}
      </div>
    );
  }

  return (
    <div className="wryx-workshop auth-theme-scope relative min-h-screen w-full flex flex-col p-gutter-md sm:p-gutter-xl">
      <AuthBackdrop />
      <div className="relative z-20 flex justify-end mb-4">
        <ThemeTogglePill layoutId="auth-view-theme-thumb" />
      </div>
      <div className="relative z-10 flex-1 flex items-center justify-center">
      <motion.main
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className="w-full max-w-5xl rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl grid grid-cols-1 lg:grid-cols-2 gap-gutter-xl items-center"
      >
        {/* Left 3D Gaming Showcase Panel */}
        <section
          aria-label="WryxHub platform highlights"
          className="rounded-2xl bg-dark-surface-container clay-card p-gutter-xl flex flex-col justify-between gap-gutter-lg h-full"
        >
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setAuthZonesOpen((prev) => !prev)}
                aria-expanded={authZonesOpen}
                aria-label="WryxHub — Toggle zone options"
                className="flex items-center gap-gutter-sm rounded-xl pr-2 py-1 hover:bg-dark-surface-container-high/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
              >
                <span className="w-10 h-10 rounded-md bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center clay-btn-primary">
                  <Icon name="hub" size={22} filled />
                </span>
                <span className="font-headline text-headline-md text-dark-on-surface tracking-tight">
                  WryxHub
                </span>
                <motion.span
                  animate={{ rotate: authZonesOpen ? 180 : 0 }}
                  transition={{ duration: 0.2 }}
                  className="inline-flex text-dark-on-surface-variant"
                >
                  <Icon name="keyboard_arrow_down" size={18} />
                </motion.span>
              </motion.button>
            </div>

            <AnimatePresence initial={false}>
              {authZonesOpen && (
                <motion.section
                  id="signin-wryxhub-zones-panel"
                  aria-label="Your Zones"
                  initial={{ opacity: 0, height: 0, y: -6 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={{ opacity: 0, height: 0, y: -6 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className="overflow-hidden"
                >
                  <div className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Your Zones
                    </span>
                    <div className="grid grid-cols-2 gap-gutter-xs">
                      {zones.map((z) => {
                        const active = z.id === activeZoneId;
                        return (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => {
                              setAuthZonesOpen(false);
                              onSelectZone(z.id);
                            }}
                            className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg text-left transition-colors ${
                              active
                                ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                                : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                            }`}
                          >
                            <Icon name={z.icon} size={15} className={active ? '' : z.iconColorClass} />
                            <span className="font-label text-label-sm truncate">{z.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>

          <div className="rounded-2xl bg-dark-surface-container-lowest clay-inset p-gutter-md flex items-center justify-center overflow-hidden">
            <div className="w-full max-w-xs aspect-square rounded-xl overflow-hidden">
              <SafeImage
                src={resolveCustomImage(authHeroImage, IMAGES.authHero3d)}
                alt="3D WryxHub gaming headset, holographic chat bubbles, and controller diorama"
                fallbackIcon="sports_esports"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <h1 className="font-headline text-headline-lg text-dark-on-surface text-balance">
              Your squad&apos;s 3D command center.
            </h1>
            <p className="font-body text-body-md text-dark-on-surface-variant text-pretty">
              Jump into low-latency voice parties, 60fps screen shares, and saved game replays across every zone.
            </p>
          </div>
        </section>

        {/* Right Sign In Form Card */}
        <section
          aria-labelledby="signin-heading"
          className="flex flex-col gap-gutter-lg px-gutter-md py-gutter-lg"
        >
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="signin-heading" className="font-display text-display-lg text-dark-on-surface">
              Welcome back
            </h2>
            <p className="font-body text-body-md text-dark-on-surface-variant">
              Sign in to rejoin your zones, active calls, and replay vault.
            </p>
          </div>

          {/* Social / Gaming OAuth Alternatives */}
          {!signInVerificationType && renderOAuthButtons()}

          {!signInVerificationType ? (
            <>
              <form onSubmit={handleSignIn} method="post" className="flex flex-col gap-gutter-md">
                {/* Email */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="signin-email" className="font-label text-label-md text-dark-on-surface">
                    Email or @gamertag
                  </label>
                  <div className="relative">
                    <Icon
                      name="alternate_email"
                      size={18}
                      className="text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      id="signin-email"
                      type="text"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@wryxhub.gg or @gamertag"
                      className="w-full pl-10 pr-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                    />
                  </div>
                </div>

                {/* Password with Reveal */}
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <label htmlFor="signin-password" className="font-label text-label-md text-dark-on-surface">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleForgotPassword()}
                      disabled={forgotBusy || busy}
                      className="font-label text-label-sm text-dark-secondary hover:underline disabled:opacity-60 disabled:cursor-wait"
                    >
                      {forgotBusy ? 'Preparing reset...' : 'Forgot password?'}
                    </button>
                  </div>
                  <div className="relative">
                    <Icon
                      name="lock"
                      size={18}
                      className="text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      id="signin-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-10 py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-on-surface-variant hover:text-dark-secondary"
                    >
                      <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={18} />
                    </button>
                  </div>
                </div>

                {/* Remember Device */}
                <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepSignedIn}
                    onChange={(e) => setKeepSignedIn(e.target.checked)}
                    className="w-4 h-4 rounded bg-dark-surface-container-lowest border-dark-outline-variant text-dark-primary-container focus:ring-dark-secondary/50"
                  />
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    Keep me signed in on this rig
                  </span>
                </label>

                {/* Validation message */}
                {error && (
                  <p role="alert" className="font-body text-body-sm text-dark-error">
                    {error}
                  </p>
                )}

                {/* Primary Sign In Button */}
                <button
                  type="submit"
                  disabled={busy || forgotBusy || Boolean(oauthBusy)}
                  className="mt-gutter-xs w-full py-gutter-md rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity flex items-center justify-center gap-gutter-sm disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span className="font-label text-label-lg">{busy ? 'Signing in...' : 'Sign In to WryxHub'}</span>
                  <Icon name="arrow_forward" size={18} />
                </button>
              </form>

              <p className="font-body text-body-md text-dark-on-surface-variant text-center">
                New to WryxHub?{' '}
                <button
                  type="button"
                  onClick={() => onSwitchMode('sign-up')}
                  className="font-label text-label-lg text-dark-secondary hover:underline"
                >
                  Create an account
                </button>
              </p>
            </>
          ) : (
            // Sign-in Verification UI
            renderSignInVerificationUI()
          )}
        </section>
      </motion.main>
      </div>
      {oauthBusy && <OAuthLoadingOverlay provider={oauthBusy} phase="connect" />}
    </div>
  );
}