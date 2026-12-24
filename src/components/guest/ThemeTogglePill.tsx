import { motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

/**
 * Shared Dark / Light theme toggle used in both the guest navbar and the auth layout.
 * Uses the single app theme hook (`useTheme`), sunken clay track + distinct raised thumb,
 * Moon in dark mode and Sun in light mode (16px, stroke 1.75).
 */
export function ThemeTogglePill({
  layoutId = 'theme-thumb',
  className = '',
}: {
  layoutId?: string;
  className?: string;
}) {
  const { isDark, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Theme toggle"
      className={`clay-toggle-track inline-flex items-center p-1 rounded-full ${className}`}
    >
      {(['light', 'dark'] as const).map((t) => {
        const active = (t === 'dark') === isDark;
        const Icon = t === 'dark' ? Moon : Sun;
        return (
          <button
            key={t}
            type="button"
            data-toggle-btn="theme"
            data-active={active ? 'true' : 'false'}
            onClick={() => setTheme(t)}
            aria-pressed={active}
            className="relative px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors wryx-focus"
            style={{
              color: active ? 'var(--thumb-ink)' : 'var(--ink-2)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="clay-thumb-active absolute inset-0 rounded-full"
                aria-hidden="true"
              />
            )}
            <Icon className="relative z-10 w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="relative z-10 capitalize">{t}</span>
          </button>
        );
      })}
    </div>
  );
}
