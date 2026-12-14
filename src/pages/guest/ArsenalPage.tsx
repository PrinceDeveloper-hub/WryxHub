import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AUTOSCROLL_SHOWCASE_ITEMS,
  type BillingInterval,
  HERO_CAROUSEL_SLIDES,
  SQUAD_SIZE_CONFIG,
  type SquadSizeKey,
} from '../../data/guestData';
import { Tilt3D } from '../../components/guest/Tilt3D';
import { AutoCarousel } from '../../components/guest/AutoCarousel';
import { AutoScrollReel } from '../../components/guest/AutoScrollReel';

export function ArsenalPage() {
  const navigate = useNavigate();
  const [squadSize, setSquadSize] = useState<SquadSizeKey>('mid');
  const [billing, setBilling] = useState<BillingInterval>('monthly');

  const activeConfig = SQUAD_SIZE_CONFIG[squadSize];
  const squadronPrice = billing === 'monthly' ? '$9' : '$7';
  const commandPrice = billing === 'monthly' ? '$24' : '$19';

  return (
    <main className="flex flex-col gap-section">
      {/* Intro & Live Workspace Preview */}
      <section className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl lg:p-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center perspective-stage transition-colors duration-200">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
            Every tool your crew needs, sculpted into one hub.
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">
            From 60fps screen shares and voice hangouts to full-screen Linux developer sandboxes,
            pick the tier that fits your squad.
          </p>
          <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container clay-pill inline-flex items-center gap-gutter-xs">
              <span
                className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                videocam
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                60fps Screen Share
              </span>
            </span>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container clay-pill inline-flex items-center gap-gutter-xs">
              <span
                className="material-symbols-outlined text-[16px] text-light-secondary dark:text-dark-secondary"
                aria-hidden="true"
              >
                terminal
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                WryxOS Linux Shell
              </span>
            </span>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container clay-pill inline-flex items-center gap-gutter-xs">
              <span
                className="material-symbols-outlined text-[16px] text-light-tertiary dark:text-dark-tertiary"
                aria-hidden="true"
              >
                admin_panel_settings
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Zone RBAC &amp; Audit
              </span>
            </span>
          </div>
        </div>

        <Tilt3D className="lg:col-span-6 rounded-2xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md">
          <AutoCarousel
            slides={HERO_CAROUSEL_SLIDES}
            intervalMs={4500}
            aspectClass="aspect-video"
            label="Arsenal workspace preview carousel"
          />
        </Tilt3D>
      </section>

      {/* Auto-Scrolling Arsenal Visual Reel */}
      <AutoScrollReel
        title="Inside the WryxHub Arsenal"
        subtitle="Explore every visual module included across Scout, Squadron, and Command tiers."
        items={AUTOSCROLL_SHOWCASE_ITEMS}
        initialDirection="right"
        initialSpeed="slow"
      />

      {/* Access Tiers (Pricing) */}
      <section className="flex flex-col gap-gutter-lg perspective-stage">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Smart Tier Matcher
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {activeConfig.msg}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div
              className="inline-flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-inset"
              role="group"
              aria-label="Squad size"
            >
              {(Object.keys(SQUAD_SIZE_CONFIG) as SquadSizeKey[]).map((key) => {
                const active = squadSize === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSquadSize(key)}
                    aria-pressed={active}
                    className={`px-gutter-md py-gutter-xs rounded-lg font-label text-label-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {SQUAD_SIZE_CONFIG[key].label}
                  </button>
                );
              })}
            </div>
            <div
              className="inline-flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-inset"
              role="group"
              aria-label="Billing interval"
            >
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                aria-pressed={billing === 'monthly'}
                className={`px-gutter-md py-gutter-xs rounded-lg font-label text-label-md transition-colors whitespace-nowrap shrink-0 ${
                  billing === 'monthly'
                    ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBilling('annual')}
                aria-pressed={billing === 'annual'}
                className={`px-gutter-md py-gutter-xs rounded-lg font-label text-label-md transition-colors whitespace-nowrap shrink-0 ${
                  billing === 'annual'
                    ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                Annual (-20%)
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
          {/* Scout */}
          <Tilt3D
            as="article"
            className={`rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-card p-gutter-xl flex flex-col justify-between gap-gutter-lg h-full ${
              activeConfig.tierId === 'scout'
                ? 'ring-2 ring-light-primary dark:ring-dark-primary'
                : ''
            }`}
          >
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Scout
                </h3>
                <span className="font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap shrink-0">
                  FREE FOREVER
                </span>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <span className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  $0
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  / month
                </span>
              </div>
              <ul className="flex flex-col gap-gutter-sm">
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[18px] text-online shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Up to 3 active Zones
                  </span>
                </li>
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[18px] text-online shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    720p Party screen sharing
                  </span>
                </li>
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[18px] text-online shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    WryxOS Dev sandbox access
                  </span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login?mode=signup&plan=Scout')}
              className="w-full py-gutter-sm px-gutter-lg rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill text-center hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap"
            >
              <span className="font-label text-label-lg">Start Free</span>
            </button>
          </Tilt3D>

          {/* Squadron */}
          <Tilt3D
            as="article"
            className={`rounded-2xl bg-light-surface-container dark:bg-dark-surface-container clay-panel p-gutter-xl flex flex-col justify-between gap-gutter-lg h-full ${
              activeConfig.tierId === 'squadron'
                ? 'ring-2 ring-light-primary dark:ring-dark-primary'
                : ''
            }`}
          >
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Squadron
                </h3>
                <span className="font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container whitespace-nowrap shrink-0">
                  RECOMMENDED
                </span>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <span className="font-display text-display-lg text-light-primary dark:text-dark-primary tabular-nums">
                  {squadronPrice}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  / member / mo
                </span>
              </div>
              <ul className="flex flex-col gap-gutter-sm">
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[18px] text-online shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Unlimited Zones &amp; Channels
                  </span>
                </li>
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[18px] text-online shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    1080p 60fps streams + Replay Vault
                  </span>
                </li>
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[18px] text-online shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Full 12-language WryxOS compilers
                  </span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login?mode=signup&plan=Squadron')}
              className="w-full py-gutter-sm px-gutter-lg rounded-xl bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary text-center hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <span className="font-label text-label-lg">Upgrade to Squadron</span>
            </button>
          </Tilt3D>

          {/* Command */}
          <Tilt3D
            as="article"
            className={`rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-card p-gutter-xl flex flex-col justify-between gap-gutter-lg h-full ${
              activeConfig.tierId === 'command'
                ? 'ring-2 ring-light-primary dark:ring-dark-primary'
                : ''
            }`}
          >
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Command
                </h3>
                <span className="font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container whitespace-nowrap shrink-0">
                  ENTERPRISE
                </span>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <span className="font-display text-display-lg text-light-secondary dark:text-dark-secondary tabular-nums">
                  {commandPrice}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  / member / mo
                </span>
              </div>
              <ul className="flex flex-col gap-gutter-sm">
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[18px] text-online shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Dedicated low-latency voice mesh
                  </span>
                </li>
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[18px] text-online shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Immutable Audit Logs &amp; SAML SSO
                  </span>
                </li>
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[18px] text-online shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Custom WryxOS container images
                  </span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => navigate('/signal?topic=enterprise')}
              className="w-full py-gutter-sm px-gutter-lg rounded-xl bg-navy-action text-on-navy-action clay-pill text-center hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <span className="font-label text-label-lg">Deploy Command</span>
            </button>
          </Tilt3D>
        </div>
      </section>
    </main>
  );
}
