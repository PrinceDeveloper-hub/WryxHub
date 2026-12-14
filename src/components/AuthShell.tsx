import React from "react";
import { Icon } from "./Icon";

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
 * Two-panel auth layout in the WryxHub dark clay style: brand and selling points
 * on the left, the form card on the right. Collapses to one column on mobile.
 */
export const AuthShell = ({
  eyebrow,
  title,
  sub,
  points,
  kicker,
  heading,
  lead,
  alt,
  children,
}: AuthShellProps) => {
  return (
    <main className="min-h-screen w-full flex items-center justify-center p-gutter-md lg:p-gutter-xl">
      <div className="w-full max-w-5xl overflow-hidden rounded-2xl clay-panel bg-dark-surface-container-low lg:grid lg:grid-cols-[1.05fr_1fr]">
        {/* Brand / value panel */}
        <aside className="hidden lg:flex flex-col justify-between gap-section border-r border-dark-outline-variant/40 bg-gradient-to-br from-sky-pastel via-dark-surface-container-low to-lilac-pastel p-section">
          <div>
            <div className="flex items-center gap-gutter-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary">
                <Icon name="hub" size={22} filled />
              </span>
              <span className="font-display text-headline-md text-dark-on-surface">WryxHub</span>
            </div>
            <p className="mt-section font-display text-display-lg leading-tight text-dark-on-surface">
              One space.
              <br />
              Every conversation.
            </p>
            <p className="mt-gutter-md text-body-lg text-dark-on-surface-variant">{sub}</p>
          </div>

          {points && points.length > 0 && (
            <ul className="flex flex-col gap-gutter-md">
              {points.map((point) => (
                <li key={point} className="flex items-start gap-gutter-md">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container">
                    <Icon name="check" size={16} />
                  </span>
                  <span className="text-body-md text-dark-on-surface-variant">{point}</span>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* Form panel */}
        <section className="flex flex-col justify-center p-section">
          <div className="mx-auto w-full max-w-sm">
            <div className="mb-gutter-xl lg:hidden flex items-center gap-gutter-sm">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-dark-primary-container text-dark-on-primary-container">
                <Icon name="hub" size={20} filled />
              </span>
              <span className="font-display text-headline-md text-dark-on-surface">WryxHub</span>
            </div>

            <p className="text-label-sm uppercase tracking-widest text-dark-secondary">{eyebrow}</p>
            <h1 className="mt-gutter-xs font-display text-headline-lg text-dark-on-surface">
              {title}
            </h1>
            <p className="mt-gutter-sm text-body-md text-dark-on-surface-variant">{lead}</p>

            <div className="mt-gutter-xl">{children}</div>

            {(kicker || heading) && (
              <>
                <div className="mt-gutter-lg flex items-center gap-gutter-md text-label-md text-dark-outline">
                  <span className="h-px flex-1 bg-dark-outline-variant/50" />
                  <span>{kicker}</span>
                  <span className="h-px flex-1 bg-dark-outline-variant/50" />
                </div>
                {heading && (
                  <p className="mt-gutter-md text-body-sm text-dark-outline">{heading}</p>
                )}
              </>
            )}

            {alt && (
              <div className="mt-gutter-lg text-body-sm text-dark-on-surface-variant">{alt}</div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};

export const GoogleButton: React.ComponentType = ({ className, ...rest }: any) => (
  <button
    type="button"
    className={
      className ||
      "flex w-full items-center justify-center gap-gutter-sm rounded-full border border-dark-outline-variant bg-dark-surface-container px-gutter-lg py-gutter-md text-label-lg text-dark-on-surface transition-colors hover:bg-dark-surface-container-high focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-primary"
    }
    {...rest}
  >
    <span
      aria-hidden="true"
      className="flex h-5 w-5 items-center justify-center rounded-full bg-white font-display text-label-md text-[#4285F4]"
    >
      G
    </span>
    Continue with Google
  </button>
);
