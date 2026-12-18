//! Shared presentational primitives for the WryxPKG application window.

import React from 'react';
import type { PackageLifecycleStage, PkgOrigin, PkgQueueTask } from '../../system';
import { formatPkgBytes } from '../../system';

export const OriginBadge: React.FC<{ origin: PkgOrigin }> = ({ origin }) => {
  const isWryxos = origin === 'wryxos';
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-label text-[10px] uppercase tracking-wide border shrink-0 ${
        isWryxos
          ? 'bg-dark-primary-container/30 border-dark-primary/50 text-dark-primary'
          : 'bg-warning/15 border-warning/40 text-warning'
      }`}
    >
      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
        {isWryxos ? 'deployed_code' : 'terminal'}
      </span>
      {isWryxos ? 'WryxOS' : 'Linux / Ubuntu'}
    </span>
  );
};

const STAGE_CLASS: Record<PackageLifecycleStage, string> = {
  Waiting: 'bg-dark-surface-container-high text-dark-on-surface-variant border-dark-outline-variant/50',
  Preparing: 'bg-dark-primary-container/25 text-dark-primary border-dark-primary/40',
  Downloading: 'bg-dark-secondary-container/30 text-dark-secondary border-dark-secondary/40',
  Installing: 'bg-dark-primary-container/25 text-dark-primary border-dark-primary/40',
  Configuring: 'bg-dark-tertiary-container/25 text-dark-tertiary border-dark-tertiary/40',
  Completed: 'bg-success/15 text-success border-success/40',
  Failed: 'bg-danger/15 text-danger border-danger/40',
  Cancelled: 'bg-warning/15 text-warning border-warning/40',
};

export const StageBadge: React.FC<{ stage: PackageLifecycleStage }> = ({ stage }) => (
  <span
    className={`inline-flex items-center px-1.5 py-0.5 rounded font-label text-[10px] border shrink-0 ${STAGE_CLASS[stage]}`}
  >
    {stage}
  </span>
);

export const isActiveStage = (stage: PackageLifecycleStage): boolean =>
  stage === 'Waiting' ||
  stage === 'Preparing' ||
  stage === 'Downloading' ||
  stage === 'Installing' ||
  stage === 'Configuring';

/** Find a non-terminal queue task for a package so actions can be disabled honestly. */
export function activeQueueTaskFor(
  tasks: PkgQueueTask[],
  origin: PkgOrigin,
  packageId: string,
): PkgQueueTask | undefined {
  return tasks.find(
    (task) => task.origin === origin && task.packageId === packageId && isActiveStage(task.stage),
  );
}

export { formatPkgBytes };

export const IndeterminateBar: React.FC<{ label?: string }> = ({ label }) => (
  <div className="flex flex-col gap-1" role="status" aria-live="polite">
    <div className="h-1.5 w-full rounded-full bg-dark-surface-container-high overflow-hidden relative">
      <div className="indeterminate-bar absolute inset-y-0 left-0 w-1/3 rounded-full bg-dark-primary" />
    </div>
    {label && <span className="font-body text-body-xs text-dark-on-surface-variant">{label}</span>}
  </div>
);

type PkgButtonVariant = 'primary' | 'neutral' | 'danger' | 'ghost';

const BUTTON_CLASS: Record<PkgButtonVariant, string> = {
  primary:
    'bg-dark-primary-container text-dark-on-primary-container hover:bg-dark-primary hover:text-dark-on-primary border border-dark-primary/40',
  neutral:
    'bg-dark-surface-container-high text-dark-on-surface hover:bg-dark-surface-bright border border-dark-outline-variant/50',
  danger: 'bg-danger/10 text-danger hover:bg-danger/20 border border-danger/40',
  ghost:
    'bg-transparent text-dark-on-surface-variant hover:text-dark-on-surface hover:bg-dark-surface-container-high border border-transparent',
};

export const PkgButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: PkgButtonVariant; small?: boolean }
> = ({ variant = 'neutral', small = false, className = '', type = 'button', ...rest }) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-1 rounded font-label ${
      small ? 'px-1.5 py-0.5 text-label-sm' : 'px-2.5 py-1.5 text-label-sm'
    } transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary disabled:opacity-40 disabled:cursor-not-allowed ${BUTTON_CLASS[variant]} ${className}`}
    {...rest}
  />
);

export const Panel: React.FC<{
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, actions, children, className = '' }) => (
  <section
    className={`rounded-lg bg-dark-surface-container border border-dark-outline-variant/40 p-gutter-sm flex flex-col gap-gutter-sm min-w-0 ${className}`}
  >
    {(title || actions) && (
      <div className="flex items-start justify-between gap-gutter-sm flex-wrap">
        <div className="min-w-0">
          {title && <h3 className="font-title text-title-sm text-dark-on-surface">{title}</h3>}
          {subtitle && (
            <p className="font-body text-body-xs text-dark-on-surface-variant mt-0.5">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex items-center gap-gutter-xs flex-wrap shrink-0">{actions}</div>}
      </div>
    )}
    {children}
  </section>
);

export const EmptyState: React.FC<{ icon?: string; title: string; body?: React.ReactNode }> = ({
  icon = 'inventory_2',
  title,
  body,
}) => (
  <div className="flex flex-col items-center justify-center text-center gap-1.5 py-8 px-gutter-md">
    <span className="material-symbols-outlined text-headline-lg text-dark-on-surface-variant/70" aria-hidden="true">
      {icon}
    </span>
    <span className="font-title text-title-xs text-dark-on-surface">{title}</span>
    {body && <div className="font-body text-body-xs text-dark-on-surface-variant max-w-md">{body}</div>}
  </div>
);

export const ErrorNotice: React.FC<{ message: string; onDismiss?: () => void }> = ({ message, onDismiss }) => (
  <div
    role="alert"
    className="flex items-start gap-gutter-sm rounded bg-danger/10 border border-danger/35 px-gutter-sm py-1.5"
  >
    <span className="material-symbols-outlined text-body-md text-danger shrink-0" aria-hidden="true">
      error
    </span>
    <span className="font-body text-body-xs text-danger whitespace-pre-wrap break-words flex-1 min-w-0">{message}</span>
    {onDismiss && (
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss error"
        className="text-danger/80 hover:text-danger shrink-0"
      >
        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
          close
        </span>
      </button>
    )}
  </div>
);

export const Notice: React.FC<{ tone?: 'info' | 'warning'; children: React.ReactNode }> = ({
  tone = 'info',
  children,
}) => (
  <div
    className={`flex items-start gap-gutter-sm rounded border px-gutter-sm py-1.5 font-body text-body-xs ${
      tone === 'warning'
        ? 'bg-warning/10 border-warning/35 text-warning'
        : 'bg-dark-surface-container-high/70 border-dark-outline-variant/40 text-dark-on-surface-variant'
    }`}
  >
    <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
      {tone === 'warning' ? 'warning' : 'info'}
    </span>
    <div className="min-w-0 break-words">{children}</div>
  </div>
);

export function formatTimestamp(timestamp?: number): string {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return 'Unknown';
  try {
    return new Date(timestamp).toLocaleString();
  } catch {
    return 'Unknown';
  }
}

export function formatDuration(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

export const StatusPill: React.FC<{ tone: 'ok' | 'warn' | 'bad' | 'muted'; children: React.ReactNode }> = ({
  tone,
  children,
}) => {
  const cls =
    tone === 'ok'
      ? 'bg-success/15 text-success border-success/40'
      : tone === 'warn'
        ? 'bg-warning/15 text-warning border-warning/40'
        : tone === 'bad'
          ? 'bg-danger/15 text-danger border-danger/40'
          : 'bg-dark-surface-container-high text-dark-on-surface-variant border-dark-outline-variant/50';
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-label text-[10px] ${cls}`}>
      {children}
    </span>
  );
};
