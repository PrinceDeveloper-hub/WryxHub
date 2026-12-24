import { Moon, Sun, Terminal } from 'lucide-react';

interface RiveIconPlaceholderProps {
  kind: 'theme-toggle' | 'wryxos-status';
  isDark?: boolean;
  className?: string;
}

/**
 * Placeholder wrapper for future Rive vector state machines.
 *
 * TODO (assets needed — no .riv files currently exist in /public/rive):
 *  - /public/rive/theme-toggle.riv   (inputs: `isDark` boolean)
 *  - /public/rive/wryxos-status.riv  (inputs: `online` boolean)
 * Install `@rive-app/react-canvas` once those files are supplied.
 */
export function RiveIconPlaceholder({
  kind,
  isDark = true,
  className = 'w-4 h-4',
}: RiveIconPlaceholderProps) {
  if (kind === 'theme-toggle') {
    return isDark ? (
      <Moon className={className} aria-hidden="true" />
    ) : (
      <Sun className={className} aria-hidden="true" />
    );
  }
  return <Terminal className={className} aria-hidden="true" />;
}
