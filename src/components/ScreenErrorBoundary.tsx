import React from 'react';
import { Icon } from '@/components/Icon';

interface ScreenErrorBoundaryProps {
  /** Name shown in the fallback, e.g. "Dev Zone". */
  screen: string;
  children: React.ReactNode;
}

interface ScreenErrorBoundaryState {
  error: Error | null;
}

/**
 * Keeps a broken screen inside its own route. Without this, an error thrown by
 * a heavy module (for example the WryxOS WebAssembly runtime in the Dev Zone)
 * unmounts the whole workspace. Here only the page inside shows the message.
 */
export class ScreenErrorBoundary extends React.Component<
  ScreenErrorBoundaryProps,
  ScreenErrorBoundaryState
> {
  state: ScreenErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ScreenErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`[WryxHub] ${this.props.screen} failed to render`, error);
  }

  render() {
    const { error } = this.state;
    if (error) {
      return (
        <div className="lg:col-span-2 min-w-0 flex flex-col">
          <section className="rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-sm">
            <span className="inline-flex items-center gap-gutter-xs text-dark-error font-label text-label-md">
              <Icon name="error" size={18} />
              {this.props.screen} is not available
            </span>
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              This page stopped on its own
            </h2>
            <p className="font-body text-body-md text-dark-on-surface-variant">
              Other pages still work. Reload the page, or pick another zone from the sidebar.
            </p>
            <p className="font-mono text-mono-sm text-dark-on-surface-variant break-words">
              {error.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="self-start px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
            >
              Try again
            </button>
          </section>
        </div>
      );
    }
    return this.props.children;
  }
}
