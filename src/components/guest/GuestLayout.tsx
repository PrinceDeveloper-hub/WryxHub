import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../hooks/useTheme';
import { silk } from '../../lib/motion';

const GUEST_NAV_ITEMS: { path: string; label: string }[] = [
  { path: '/', label: 'Launchpad' },
  { path: '/manifesto', label: 'Manifesto' },
  { path: '/arsenal', label: 'Arsenal' },
  { path: '/signal', label: 'Signal' },
];

/**
 * Public (guest) shell: header, theme switch, footer and <Outlet />.
 * Signed-in visitors get "Open Workspace"; guests get Sign In / Join.
 */
export function GuestLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { theme, isDark, setTheme } = useTheme();
  const { isSignedIn, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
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
    <div className="wryx-canvas min-h-screen w-full flex flex-col">
      <div className="wryx-guest w-full max-w-7xl mx-auto px-gutter-md sm:px-page-margin py-gutter-sm sm:py-gutter-lg flex-1 flex flex-col gap-gutter-lg sm:gap-section">
        <header className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel px-gutter-md lg:px-gutter-lg py-gutter-sm lg:py-gutter-md flex items-center justify-between gap-gutter-sm lg:gap-gutter-md transition-colors duration-200">
          <button
            type="button"
            onClick={() => handleNavigate('/')}
            className="flex items-center gap-gutter-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary rounded-xl shrink-0"
          >
            <span className="w-9 h-9 lg:w-10 lg:h-10 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center clay-btn-primary shrink-0">
              <span
                className="material-symbols-outlined material-symbols-filled text-[20px] lg:text-[22px]"
                aria-hidden="true"
              >
                hub
              </span>
            </span>
            <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tracking-tight whitespace-nowrap shrink-0">
              WryxHub
            </span>
          </button>

          {/* Desktop navigation */}
          <nav aria-label="Guest navigation" className="hidden lg:flex items-center gap-gutter-sm">
            {GUEST_NAV_ITEMS.map((item) => {
              const isActive = pathname === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavigate(item.path)}
                  className={`px-gutter-sm py-gutter-sm rounded-xl transition-colors duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary ${
                    isActive
                      ? 'bg-light-primary-container hover:bg-light-primary dark:bg-dark-primary-container dark:hover:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-background hover:text-light-on-surface dark:hover:bg-dark-surface-container dark:hover:text-dark-on-surface clay-pill'
                  }`}
                >
                  <span className="font-label text-label-lg">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Desktop theme & auth controls */}
          <div className="hidden lg:flex items-center gap-gutter-xs min-w-0 shrink-0">
            <div
              role="group"
              aria-label="Color theme"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-inset shrink-0"
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                aria-label="Switch to Light Mode"
                className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition-[background-color,color,box-shadow] duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary ${
                  !isDark
                    ? 'bg-light-surface-container-lowest text-light-primary clay-pill'
                    : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  light_mode
                </span>
                <span className="font-label text-label-md">Light</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={isDark}
                aria-label="Switch to Dark Mode"
                className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition-[background-color,color,box-shadow] duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary ${
                  isDark
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  dark_mode
                </span>
                <span className="font-label text-label-md">Dark</span>
              </button>
            </div>

            {isSignedIn ? (
              <>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-gutter-md py-gutter-sm rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill hover:bg-light-background dark:hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                >
                  <span className="font-label text-label-lg">Sign Out</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('/app')}
                  className="px-gutter-lg py-gutter-sm rounded-xl bg-light-primary-container hover:bg-light-primary dark:bg-dark-primary-container dark:hover:bg-dark-primary-container dark:hover:opacity-95 text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary inline-flex items-center gap-gutter-xs transition-[background-color,opacity] duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                >
                  <span className="font-label text-label-lg">Open Workspace</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNavigate('/login')}
                  className={`px-gutter-md py-gutter-sm rounded-xl transition-colors duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary ${
                    pathname === '/login'
                      ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container clay-pill'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                  }`}
                >
                  <span className="font-label text-label-lg">Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('/login?mode=signup')}
                  className="px-gutter-lg py-gutter-sm rounded-xl bg-light-primary-container hover:bg-light-primary dark:bg-dark-primary-container dark:hover:bg-dark-primary-container dark:hover:opacity-95 text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary inline-flex items-center gap-gutter-xs transition-[background-color,opacity] duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                >
                  <span className="font-label text-label-lg">Join WryxHub</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Mobile compact controls: primary CTA + hamburger menu trigger */}
          <div className="flex lg:hidden items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate(isSignedIn ? '/app' : '/login?mode=signup')}
              className="px-gutter-md py-gutter-sm rounded-xl bg-light-primary-container hover:bg-light-primary dark:bg-dark-primary-container dark:hover:bg-dark-primary-container dark:hover:opacity-95 text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary inline-flex items-center gap-gutter-xs transition-[background-color,opacity] duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
            >
              <span className="font-label text-label-md">
                {isSignedIn ? 'Open Workspace' : 'Join WryxHub'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-expanded={mobileMenuOpen}
              aria-controls="guest-mobile-menu"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="w-10 h-10 rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill inline-flex items-center justify-center shrink-0 hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {mobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </header>

        {/* Mobile slide-over menu drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <div
              id="guest-mobile-menu"
              className="fixed inset-0 z-50 lg:hidden flex justify-end"
              role="dialog"
              aria-modal="true"
              aria-label="Guest menu"
            >
              <motion.div
                {...silk.backdrop}
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              />
              <motion.aside
                {...silk.drawerRight}
                className="relative z-10 h-full w-[min(300px,86vw)] p-gutter-sm flex flex-col"
              >
                <div className="flex-1 min-h-0 overflow-y-auto rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-lg flex flex-col gap-gutter-lg">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Menu
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-label="Close menu"
                      className="w-9 h-9 rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>

                  <nav aria-label="Mobile guest navigation" className="flex flex-col gap-gutter-xs">
                    {GUEST_NAV_ITEMS.map((item) => {
                      const isActive = pathname === item.path;
                      return (
                        <button
                          key={item.path}
                          type="button"
                          aria-current={isActive ? 'page' : undefined}
                          onClick={() => handleNavigate(item.path)}
                          className={`w-full px-gutter-md py-gutter-sm rounded-xl text-left transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary ${
                            isActive
                              ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary'
                              : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface clay-pill'
                          }`}
                        >
                          <span className="font-label text-label-lg">{item.label}</span>
                        </button>
                      );
                    })}
                  </nav>

                  <div className="pt-gutter-md border-t border-light-outline-variant/50 dark:border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Theme
                    </span>
                    <div
                      role="group"
                      aria-label="Color theme"
                      className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-inset"
                    >
                      <button
                        type="button"
                        onClick={() => setTheme('light')}
                        aria-pressed={theme === 'light'}
                        aria-label="Switch to Light Mode"
                        className={`px-2.5 py-2 rounded-lg inline-flex items-center justify-center gap-1 transition-[background-color,color,box-shadow] duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary ${
                          !isDark
                            ? 'bg-light-surface-container-lowest text-light-primary clay-pill'
                            : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          light_mode
                        </span>
                        <span className="font-label text-label-md">Light</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTheme('dark')}
                        aria-pressed={isDark}
                        aria-label="Switch to Dark Mode"
                        className={`px-2.5 py-2 rounded-lg inline-flex items-center justify-center gap-1 transition-[background-color,color,box-shadow] duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary ${
                          isDark
                            ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                            : 'text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          dark_mode
                        </span>
                        <span className="font-label text-label-md">Dark</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-auto pt-gutter-md border-t border-light-outline-variant/50 dark:border-dark-outline-variant/40 flex flex-col gap-gutter-xs">
                    {isSignedIn ? (
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="w-full px-gutter-md py-gutter-sm rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                      >
                        <span className="font-label text-label-lg">Sign Out</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleNavigate('/login')}
                        className="w-full px-gutter-md py-gutter-sm rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                      >
                        <span className="font-label text-label-lg">Sign In</span>
                      </button>
                    )}
                  </div>
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        <div className="flex-1 flex flex-col">
          <Outlet />
        </div>

        <footer className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl grid grid-cols-1 md:grid-cols-12 gap-gutter-xl transition-colors duration-200">
          <div className="md:col-span-6 flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-8 h-8 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center">
                <span
                  className="material-symbols-outlined material-symbols-filled text-[18px]"
                  aria-hidden="true"
                >
                  hub
                </span>
              </span>
              <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                WryxHub
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">
              Tactile 3D communication, live parties, and WryxOS developer workspaces built for
              high-velocity squads.
            </p>
          </div>

          <div className="md:col-span-3 flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Explore
            </span>
            <ul className="flex flex-col gap-gutter-xs">
              {GUEST_NAV_ITEMS.map((item) => (
                <li key={item.path}>
                  <button
                    type="button"
                    onClick={() => navigate(item.path)}
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Access
            </span>
            <ul className="flex flex-col gap-gutter-xs">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                >
                  Sign In
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/login?mode=signup')}
                  className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                >
                  Join WryxHub
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate(isSignedIn ? '/app' : '/login')}
                  className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                >
                  Workspace
                </button>
              </li>
            </ul>
          </div>
        </footer>
      </div>
    </div>
    </MotionConfig>
  );
}
