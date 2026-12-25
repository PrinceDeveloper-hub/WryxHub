import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Compass,
  LayoutDashboard,
  LogIn,
  LogOut,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../hooks/useTheme';
import { useLenisScroll, sceneStore, type MotionSpeedMode, type WorkstationConfigId } from '../../three';
import { ClayCursor, PerfOverlay, RouteTransitionWipe } from './ClayMotion';
import { CosmicEnvironment } from './CosmicEnvironment';
import { GUEST_NAV_ITEMS, Navbar } from './hero/Navbar';

export interface GuestOutletContext {
  sceneConfig: WorkstationConfigId;
  setSceneConfig: (config: WorkstationConfigId) => void;
  motionSpeed: MotionSpeedMode;
  setMotionSpeed: (speed: MotionSpeedMode) => void;
}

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
    sceneStore.setMotionSpeed(motionSpeed);
  }, [motionSpeed]);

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

  const isLaunchpad = pathname === '/';

  return (
    <MotionConfig reducedMotion="user">
      <div className="wryx-workshop wryx-grain relative min-h-screen w-full flex flex-col overflow-x-clip">
        <ClayCursor />
        <RouteTransitionWipe pathname={pathname} />
        <PerfOverlay />

        {/* Single persistent edge-to-edge cosmic universe & hero 3D communication core
            shared seamlessly across ALL guest routes (/ , /manifesto, /arsenal, /signal). */}
        <CosmicEnvironment
          showHeroCore={isLaunchpad}
          configId={sceneConfig}
          motionSpeed={motionSpeed}
        />

        {/* Compact centered floating capsule navbar */}
        <Navbar
          pathname={pathname}
          isSignedIn={Boolean(isSignedIn)}
          mobileMenuOpen={mobileMenuOpen}
          onToggleMobileMenu={() => setMobileMenuOpen((o) => !o)}
          onNavigate={handleNavigate}
          onSignOut={handleSignOut}
        />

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

        {/* Main content: full-bleed viewport background with centered inner content */}
        <div
          className={`relative z-10 flex-1 w-full ${
            isLaunchpad ? '' : 'max-w-[1184px] mx-auto px-[20px] sm:px-[32px]'
          }`}
        >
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

        {/* Raised footer aligned to the 1184px content grid */}
        <footer className="relative z-10 w-full max-w-[1184px] mx-auto px-[20px] sm:px-[32px] pb-8 mt-20 pointer-events-auto">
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
