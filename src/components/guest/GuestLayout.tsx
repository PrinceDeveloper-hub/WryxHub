import React, { Suspense, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Compass,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Package,
  Radio,
  Rocket,
  ScrollText,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../hooks/useTheme';
import { useLenisScroll, type MotionSpeedMode, type WorkstationConfigId } from '../../three';
import { ClayCursor, PerfOverlay, RouteTransitionWipe } from './ClayMotion';
import { ThemeTogglePill } from './ThemeTogglePill';

const LazyWryxSceneCanvas = React.lazy(() =>
  import('../../three/components/WryxSceneCanvas').then((m) => ({ default: m.WryxSceneCanvas }))
);

export interface GuestOutletContext {
  sceneConfig: WorkstationConfigId;
  setSceneConfig: (config: WorkstationConfigId) => void;
  motionSpeed: MotionSpeedMode;
  setMotionSpeed: (speed: MotionSpeedMode) => void;
}

const GUEST_NAV_ITEMS = [
  { path: '/', label: 'Launchpad', Icon: Rocket },
  { path: '/manifesto', label: 'Manifesto', Icon: ScrollText },
  { path: '/arsenal', label: 'Arsenal', Icon: Package },
  { path: '/signal', label: 'Signal', Icon: Radio },
] as const;

const ROUTE_TO_CONFIG: Record<string, WorkstationConfigId> = {
  '/': 'studio',
  '/manifesto': 'workbench',
  '/arsenal': 'display',
  '/signal': 'audio',
};

/**
 * Tactile 3D claymorphism public shell:
 * - Single raised clay pill nav container (no nested sunken nav pill).
 * - Right side contains ONLY Theme toggle, Sign In/Out, and Open Workspace.
 * - Motion speed control lives ONLY inside the Live Spaces section header.
 */
export function GuestLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isDark, setTheme } = useTheme();
  const { isSignedIn, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sceneConfig, setSceneConfig] = useState<WorkstationConfigId>(
    () => ROUTE_TO_CONFIG[pathname] ?? 'studio'
  );
  const [motionSpeed, setMotionSpeed] = useState<MotionSpeedMode>('normal');

  useLenisScroll();

  useEffect(() => {
    setMobileMenuOpen(false);
    const mapped = ROUTE_TO_CONFIG[pathname];
    if (mapped) setSceneConfig(mapped);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    await signOut();
    navigate('/login');
  };

  const handleNavigate = (to: string) => {
    setMobileMenuOpen(false);
    navigate(to);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="wryx-workshop wryx-grain relative min-h-screen w-full flex flex-col">
        <ClayCursor />
        <RouteTransitionWipe pathname={pathname} />
        <PerfOverlay />

        {/* Persistent 6-layer Three.js scene — lazy-loaded */}
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="fixed inset-0 z-0 pointer-events-none"
              style={{ backgroundColor: 'var(--bg)' }}
            />
          }
        >
          <LazyWryxSceneCanvas
            configId={sceneConfig}
            motionSpeed={motionSpeed}
            onConfigChange={setSceneConfig}
          />
        </Suspense>

        {/* Left-50% readability scrim (--bg 80% -> transparent) */}
        <div
          aria-hidden="true"
          className="clay-scrim-left pointer-events-none fixed inset-y-0 left-0 w-1/2 z-[1]"
        />

        {/* Single raised clay pill navigation bar */}
        <header className="sticky top-0 z-40 w-full px-3 sm:px-6 lg:px-10 pt-3">
          <div
            className="clay-surface-raised w-full max-w-[1440px] mx-auto h-16 px-4 sm:px-5 flex items-center justify-between gap-4"
            style={{ borderRadius: 'var(--r-chip)' }}
          >
            <button
              type="button"
              data-cursor="Home"
              onClick={() => handleNavigate('/')}
              className="flex items-center gap-2.5 shrink-0 wryx-focus rounded-full"
            >
              <span
                className="clay-surface-lime w-8 h-8 rounded-full flex items-center justify-center shrink-0 font-bold text-[13px]"
                style={{ fontFamily: 'var(--font-mono)' }}
                aria-hidden="true"
              >
                W
              </span>
              <span
                className="text-[17px] font-semibold tracking-tight whitespace-nowrap"
                style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}
              >
                WryxHub
              </span>
            </button>

            <nav aria-label="Guest navigation" className="hidden lg:flex items-center gap-1.5">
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
                    onClick={() => handleNavigate(path)}
                    className="relative px-4 py-1.5 rounded-full text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap wryx-focus"
                    style={{ color: active ? 'var(--on-accent)' : 'var(--ink-2)' }}
                  >
                    {active && (
                      <motion.span
                        layoutId="nav-active-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="clay-surface-lime absolute inset-0 rounded-full -z-0"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className="relative z-10 w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right side: ONLY Theme toggle, Sign In / Sign Out, and Open Workspace */}
            <div className="hidden lg:flex items-center gap-2.5 shrink-0">
              <ThemeTogglePill layoutId="nav-theme-thumb" />

              {isSignedIn ? (
                <>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="clay-surface-raised clay-surface-raised-hover h-9 px-3.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 wryx-focus"
                    style={{ borderRadius: 'var(--r-chip)', color: 'var(--ink)' }}
                  >
                    <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                  <button
                    type="button"
                    data-cursor="Open"
                    onClick={() => handleNavigate('/app')}
                    className="clay-surface-lime h-9 px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 wryx-focus"
                    style={{ borderRadius: 'var(--r-chip)' }}
                  >
                    <span>Open Workspace</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    data-cursor="Open"
                    onClick={() => handleNavigate('/login')}
                    className="clay-surface-raised clay-surface-raised-hover h-9 px-3.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 wryx-focus"
                    style={{ borderRadius: 'var(--r-chip)', color: 'var(--ink)' }}
                  >
                    <LogIn className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Sign In</span>
                  </button>
                  <button
                    type="button"
                    data-cursor="Open"
                    onClick={() => handleNavigate('/login?mode=signup')}
                    className="clay-surface-lime h-9 px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 wryx-focus"
                    style={{ borderRadius: 'var(--r-chip)' }}
                  >
                    <span>Open Workspace</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            <div className="flex lg:hidden items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleNavigate(isSignedIn ? '/app' : '/login?mode=signup')}
                className="clay-surface-lime h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1 wryx-focus"
                style={{ borderRadius: 'var(--r-chip)' }}
              >
                <span>{isSignedIn ? 'Workspace' : 'Join'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((o) => !o)}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
                className="clay-surface-raised w-9 h-9 rounded-full inline-flex items-center justify-center wryx-focus"
                style={{ borderRadius: 'var(--r-chip)', color: 'var(--ink)' }}
              >
                {mobileMenuOpen ? <X className="w-4 h-4" strokeWidth={1.75} /> : <Menu className="w-4 h-4" strokeWidth={1.75} />}
              </button>
            </div>
          </div>
        </header>

        {/* Mobile slide-over drawer (no motion toggle in nav/drawer) */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex justify-end" role="dialog" aria-modal="true" aria-label="Menu">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 bg-black/55"
              />
              <motion.aside
                data-lenis-prevent
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ duration: 0.28 }}
                className="clay-surface-raised relative z-10 h-full w-[min(300px,86vw)] p-5 flex flex-col gap-6 overflow-y-auto"
                style={{ borderRadius: '28px 0 0 28px' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[16px] font-semibold" style={{ color: 'var(--ink)' }}>Menu</span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close menu"
                    className="clay-surface-sunken w-9 h-9 rounded-full inline-flex items-center justify-center wryx-focus"
                    style={{ color: 'var(--ink)' }}
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>

                <nav className="flex flex-col gap-2">
                  {GUEST_NAV_ITEMS.map(({ path, label, Icon }) => {
                    const active = pathname === path;
                    return (
                      <button
                        key={path}
                        type="button"
                        onClick={() => handleNavigate(path)}
                        className={`${active ? 'clay-surface-lime' : 'clay-surface-sunken'} w-full px-4 py-2.5 rounded-full text-left text-[15px] font-medium inline-flex items-center gap-2 wryx-focus`}
                        style={{ borderRadius: 'var(--r-chip)', color: active ? 'var(--on-accent)' : 'var(--ink-2)' }}
                      >
                        <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </nav>

                <div className="flex flex-col gap-2 pt-4" style={{ borderTop: '1px solid var(--line)' }}>
                  <span className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}>
                    Theme
                  </span>
                  <div className="clay-toggle-track grid grid-cols-2 gap-1 p-1 rounded-full">
                    {(['light', 'dark'] as const).map((t) => {
                      const active = (t === 'dark') === isDark;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTheme(t)}
                          className={`${active ? 'clay-thumb-active' : ''} py-2 rounded-full text-[13px] font-semibold capitalize wryx-focus`}
                          style={{ color: active ? 'var(--thumb-ink)' : 'var(--ink-2)' }}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-auto pt-4 flex flex-col gap-2" style={{ borderTop: '1px solid var(--line)' }}>
                  {isSignedIn ? (
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="clay-surface-raised w-full py-2.5 rounded-full text-[14px] font-medium inline-flex items-center justify-center gap-2 wryx-focus"
                      style={{ borderRadius: 'var(--r-chip)', color: 'var(--ink)' }}
                    >
                      <LogOut className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleNavigate('/login')}
                      className="clay-surface-raised w-full py-2.5 rounded-full text-[14px] font-medium inline-flex items-center justify-center gap-2 wryx-focus"
                      style={{ borderRadius: 'var(--r-chip)', color: 'var(--ink)' }}
                    >
                      <LogIn className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>Sign In</span>
                    </button>
                  )}
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Main content floating cleanly over the always-alive 6-layer Three.js scene */}
        <div className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <Outlet
            context={
              {
                sceneConfig,
                setSceneConfig,
                motionSpeed,
                setMotionSpeed,
              } satisfies GuestOutletContext
            }
          />
        </div>

        {/* Raised clay footer */}
        <footer className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-8 mt-20">
          <div className="clay-surface-raised p-8 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-6 flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5">
                <span
                  className="clay-surface-lime w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold"
                  style={{ fontFamily: 'var(--font-mono)' }}
                  aria-hidden="true"
                >
                  W
                </span>
                <span className="text-[16px] font-semibold" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
                  WryxHub
                </span>
              </div>
              <p className="text-[14px] max-w-md" style={{ color: 'var(--ink-2)' }}>
                Voice rooms, screen sharing, and WryxOS developer shells in one tactile workspace.
              </p>
              <p className="text-[12px] pt-1" style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}>
                Built by the WryxHub team. {/* Confirm final attribution wording with owner */}
              </p>
            </div>

            <div className="md:col-span-3 flex flex-col gap-2">
              <span
                className="text-[12px] uppercase tracking-wider inline-flex items-center gap-1.5"
                style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}
              >
                <Compass className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                Explore
              </span>
              <ul className="flex flex-col gap-1.5">
                {GUEST_NAV_ITEMS.map(({ path, label, Icon }) => (
                  <li key={path}>
                    <button
                      type="button"
                      onClick={() => navigate(path)}
                      className="text-[14px] hover:underline inline-flex items-center gap-1.5 wryx-focus rounded-[4px]"
                      style={{ color: 'var(--ink-2)' }}
                    >
                      <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-3 flex flex-col gap-2">
              <span
                className="text-[12px] uppercase tracking-wider"
                style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}
              >
                Access
              </span>
              <ul className="flex flex-col gap-1.5">
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="text-[14px] hover:underline inline-flex items-center gap-1.5 wryx-focus rounded-[4px]"
                    style={{ color: 'var(--ink-2)' }}
                  >
                    <LogIn className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Sign In</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/login?mode=signup')}
                    className="text-[14px] hover:underline inline-flex items-center gap-1.5 wryx-focus rounded-[4px]"
                    style={{ color: 'var(--ink-2)' }}
                  >
                    <UserPlus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Join WryxHub</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate(isSignedIn ? '/app' : '/login')}
                    className="text-[14px] hover:underline inline-flex items-center gap-1.5 wryx-focus rounded-[4px]"
                    style={{ color: 'var(--ink-2)' }}
                  >
                    <LayoutDashboard className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Workspace</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
