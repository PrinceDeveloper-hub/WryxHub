import { useRive } from '@rive-app/react-canvas';
import { Moon, Radio, Sun, Terminal } from 'lucide-react';

interface RiveIconPlaceholderProps {
  kind: 'theme-toggle' | 'wryxos-status' | 'connection-pulse';
  isDark?: boolean;
  rivSrc?: string;
  className?: string;
}

/**
 * Rive-powered state-machine icon component using `@rive-app/react-canvas`.
 * Renders the interactive Rive canvas when a `.riv` state-machine asset is supplied,
 * with a crisp vector fallback for offline/built-in icons.
 */
export function RiveIconPlaceholder({
  kind,
  isDark = true,
  rivSrc,
  className = 'w-4 h-4',
}: RiveIconPlaceholderProps) {
  const { RiveComponent } = useRive(
    rivSrc
      ? {
          src: rivSrc,
          autoplay: true,
        }
      : { autoplay: false }
  );

  if (rivSrc) {
    return <RiveComponent className={className} aria-hidden="true" />;
  }

  if (kind === 'theme-toggle') {
    return isDark ? (
      <Moon className={className} strokeWidth={1.75} aria-hidden="true" />
    ) : (
      <Sun className={className} strokeWidth={1.75} aria-hidden="true" />
    );
  }

  if (kind === 'connection-pulse') {
    return (
      <span className={`relative inline-flex items-center justify-center ${className}`} aria-hidden="true">
        <span
          className="absolute inset-0 rounded-full animate-ping opacity-50"
          style={{ backgroundColor: 'var(--status-live)' }}
        />
        <Radio className="relative w-3.5 h-3.5" style={{ color: 'var(--status-live)' }} />
      </span>
    );
  }

  return <Terminal className={className} strokeWidth={1.75} aria-hidden="true" />;
}
