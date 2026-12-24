import React from 'react';
import { AuthBackdrop } from './auth/AuthBackdrop';
import { ThemeTogglePill } from './guest/ThemeTogglePill';

interface AuthShellProps {
  eyebrow: string;
  title: string;
  sub: string;
  points?: string[];
  /** Optional caption for the rule under the form (hidden when omitted). */
  kicker?: string;
  heading?: string;
  lead: string;
  alt?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Dual dark/light clay auth layout using `tokens.css` variables only:
 * - Same shader-field + 6%-grid backdrop (no orbs, no dust, no node network, no cursor).
 * - Top-right ThemeTogglePill (shared with navbar: Moon dark / Sun light).
 * - Centered raised clay card (max-width 420px).
 */
export const AuthShell = ({
  eyebrow,
  title,
  sub,
  kicker,
  heading,
  lead,
  alt,
  children,
}: AuthShellProps) => {
  return (
    <div className="wryx-workshop relative min-h-screen w-full flex flex-col">
      <AuthBackdrop />

      {/* Top-right shared theme toggle */}
      <header className="relative z-20 w-full px-4 sm:px-6 pt-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className="clay-surface-lime w-8 h-8 rounded-full flex items-center justify-center shrink-0 font-bold text-[13px]"
            style={{ fontFamily: 'var(--font-mono)' }}
            aria-hidden="true"
          >
            W
          </span>
          <span
            className="text-[16px] font-semibold tracking-tight"
            style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}
          >
            WryxHub
          </span>
        </div>
        <ThemeTogglePill layoutId="auth-theme-thumb" />
      </header>

      <main className="relative z-10 flex-1 w-full flex items-center justify-center px-4 py-8">
        <section
          aria-label={title}
          className="clay-surface-raised w-full max-w-[420px] p-7 sm:p-8 flex flex-col gap-5"
        >
          <div className="relative z-10 flex flex-col gap-1.5">
            <p
              className="text-[11px] uppercase tracking-wider font-semibold"
              style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}
            >
              {eyebrow}
            </p>
            <h1
              className="text-[28px] font-semibold leading-tight tracking-tight"
              style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}
            >
              {title}
            </h1>
            <p className="text-[14px] leading-relaxed" style={{ color: 'var(--ink-2)' }}>
              {lead || sub}
            </p>
          </div>

          <div className="relative z-10">{children}</div>

          {(kicker || heading) && (
            <div className="relative z-10 flex flex-col gap-2">
              <div
                className="flex items-center gap-3 text-[11px] uppercase"
                style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}
              >
                <span className="h-px flex-1" style={{ backgroundColor: 'var(--line)' }} />
                <span>{kicker}</span>
                <span className="h-px flex-1" style={{ backgroundColor: 'var(--line)' }} />
              </div>
              {heading && (
                <p className="text-[13px]" style={{ color: 'var(--ink-2)' }}>
                  {heading}
                </p>
              )}
            </div>
          )}

          {alt && (
            <div className="relative z-10 text-[13px]" style={{ color: 'var(--ink-2)' }}>
              {alt}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export const GoogleButton: React.ComponentType = ({ className, ...rest }: any) => (
  <button
    type="button"
    className={
      className ||
      'clay-surface-raised clay-surface-raised-hover flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-medium wryx-focus'
    }
    style={{ borderRadius: 'var(--r-chip)', color: 'var(--ink)' }}
    {...rest}
  >
    <span
      aria-hidden="true"
      className="flex h-5 w-5 items-center justify-center rounded-full text-[12px] font-bold"
      style={{ backgroundColor: 'var(--surface-2)', color: 'var(--ink)' }}
    >
      G
    </span>
    Continue with Google
  </button>
);
