import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  LogIn,
  LogOut,
  Menu,
  Package,
  Radio,
  Rocket,
  ScrollText,
  X,
} from 'lucide-react';
import { RiveIconPlaceholder } from '../RiveIcon';
import { ThemeTogglePill } from '../ThemeTogglePill';

export const GUEST_NAV_ITEMS = [
  { path: '/', label: 'Launchpad', Icon: Rocket },
  { path: '/manifesto', label: 'Manifesto', Icon: ScrollText },
  { path: '/arsenal', label: 'Arsenal', Icon: Package },
  { path: '/signal', label: 'Signal', Icon: Radio },
] as const;

export interface NavbarProps {
  pathname: string;
  isSignedIn: boolean;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  onNavigate: (to: string) => void;
  onSignOut: () => void;
}

/**
 * Compact floating capsule navbar matching the target design:
 * - Centered container (~1216px max width at 1440px viewport)
 * - 52px tall capsule, dark translucent glass, thin charcoal border, soft blur
 * - Left: lime-green WryxHub logo + brand name + latency indicator
 * - Center: Launchpad (active lime pill), Manifesto, Arsenal, Signal
 * - Right: Light / Dark toggle, Sign In / Sign Out, Open Workspace (lime pill)
 */
export function Navbar({
  pathname,
  isSignedIn,
  mobileMenuOpen,
  onToggleMobileMenu,
  onNavigate,
  onSignOut,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 w-full px-[16px] sm:px-[28px] pt-[16px] pointer-events-none">
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-auto w-full max-w-[1216px] mx-auto h-[52px] pl-[12px] pr-[10px] rounded-full flex items-center justify-between gap-[16px]"
        style={{
          backgroundColor: 'var(--surface)',
          backdropFilter: 'blur(20px) saturate(150%)',
          WebkitBackdropFilter: 'blur(20px) saturate(150%)',
          border: '1px solid var(--line)',
          boxShadow: '0 10px 30px -12px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        }}
      >
        {/* Left: Lime logo + Brand name + Latency indicator */}
        <button
          type="button"
          data-cursor="Home"
          onClick={() => onNavigate('/')}
          className="flex items-center gap-[9px] shrink-0 wryx-focus rounded-full pr-[4px]"
        >
          <span
            className="w-[26px] h-[26px] rounded-[8px] flex items-center justify-center shrink-0 font-bold text-[12px]"
            style={{
              backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)',
              fontFamily: 'var(--font-mono)',
              boxShadow: '0 0 14px -4px rgba(181, 244, 92, 0.45)',
            }}
            aria-hidden="true"
          >
            W
          </span>
          <span
            className="text-[14.5px] font-semibold tracking-[-0.02em] whitespace-nowrap"
            style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}
          >
            WryxHub
          </span>
          <span
            className="hidden sm:inline-flex items-center gap-[5px] h-[22px] px-[8px] rounded-full text-[10px] font-medium type-telemetry"
            style={{
              backgroundColor: 'var(--surface-2)',
              border: '1px solid var(--line)',
              color: 'var(--ink-2)',
            }}
          >
            <RiveIconPlaceholder kind="connection-pulse" className="w-[11px] h-[11px]" />
            <span>11.4ms</span>
          </span>
        </button>

        {/* Center: Primary guest navigation */}
        <nav
          aria-label="Guest navigation"
          className="hidden lg:flex items-center gap-[4px]"
        >
          {GUEST_NAV_ITEMS.map(({ path, label, Icon }) => {
            const active = pathname === path;
            return (
              <button
                key={path}
                type="button"
                data-nav-link
                data-active={active ? 'true' : 'false'}
                data-cursor="Open"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(path)}
                className="relative h-[32px] px-[13px] rounded-full text-[12.5px] font-medium inline-flex items-center gap-[6px] transition-colors whitespace-nowrap wryx-focus"
                style={{ color: active ? 'var(--on-accent)' : 'var(--ink-2)' }}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-pill"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-full z-0"
                    style={{
                      backgroundColor: 'var(--accent-fill)',
                      boxShadow: '0 0 16px -4px rgba(181, 244, 92, 0.48)',
                    }}
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className="relative z-10 w-[13px] h-[13px] shrink-0"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Theme toggle + Sign In/Out + Open Workspace */}
        <div className="hidden lg:flex items-center gap-[8px] shrink-0">
          <ThemeTogglePill layoutId="nav-theme-thumb" compact />

          {isSignedIn ? (
            <>
              <button
                type="button"
                onClick={onSignOut}
                className="h-[32px] px-[12px] rounded-full text-[12px] font-medium inline-flex items-center gap-[5px] transition-colors hover:border-[var(--line-strong)] whitespace-nowrap wryx-focus"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  border: '1px solid var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <LogOut className="w-[13px] h-[13px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Sign Out</span>
              </button>
              <button
                type="button"
                data-cursor="Open"
                onClick={() => onNavigate('/app')}
                className="h-[32px] px-[14px] rounded-full text-[12px] font-semibold inline-flex items-center gap-[5px] transition-all hover:brightness-105 whitespace-nowrap wryx-focus"
                style={{
                  backgroundColor: 'var(--accent-fill)',
                  color: 'var(--on-accent)',
                  boxShadow: '0 0 16px -5px rgba(181, 244, 92, 0.45)',
                }}
              >
                <span>Open Workspace</span>
                <ArrowUpRight className="w-[13px] h-[13px] shrink-0" strokeWidth={2} aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                data-cursor="Open"
                onClick={() => onNavigate('/login')}
                className="h-[32px] px-[12px] rounded-full text-[12px] font-medium inline-flex items-center gap-[5px] transition-colors hover:border-[var(--line-strong)] whitespace-nowrap wryx-focus"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  border: '1px solid var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <LogIn className="w-[13px] h-[13px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                data-cursor="Open"
                onClick={() => onNavigate('/login?mode=signup')}
                className="h-[32px] px-[14px] rounded-full text-[12px] font-semibold inline-flex items-center gap-[5px] transition-all hover:brightness-105 whitespace-nowrap wryx-focus"
                style={{
                  backgroundColor: 'var(--accent-fill)',
                  color: 'var(--on-accent)',
                  boxShadow: '0 0 16px -5px rgba(181, 244, 92, 0.45)',
                }}
              >
                <span>Open Workspace</span>
                <ArrowUpRight className="w-[13px] h-[13px] shrink-0" strokeWidth={2} aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        {/* Mobile / tablet right actions */}
        <div className="flex lg:hidden items-center gap-[8px] shrink-0">
          <button
            type="button"
            onClick={() => onNavigate(isSignedIn ? '/app' : '/login?mode=signup')}
            className="h-[32px] px-[12px] rounded-full text-[12px] font-semibold inline-flex items-center gap-[4px] wryx-focus"
            style={{
              backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)',
            }}
          >
            <span>{isSignedIn ? 'Workspace' : 'Join'}</span>
            <ArrowUpRight className="w-[13px] h-[13px]" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="w-[32px] h-[32px] rounded-full inline-flex items-center justify-center wryx-focus"
            style={{
              backgroundColor: 'var(--surface-2)',
              border: '1px solid var(--line)',
              color: 'var(--ink)',
            }}
          >
            {mobileMenuOpen ? (
              <X className="w-[15px] h-[15px]" strokeWidth={1.75} />
            ) : (
              <Menu className="w-[15px] h-[15px]" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </motion.div>
    </header>
  );
}
