import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AUTOSCROLL_SHOWCASE_ITEMS,
  HERO_CAROUSEL_SLIDES,
  SMART_MODES,
  type SmartModeKey,
  WRYX_IMAGES,
} from '../../data/guestData';
import { Tilt3D } from '../../components/guest/Tilt3D';
import { SmartImage } from '../../components/guest/SmartImage';
import { AvatarBadge } from '../../components/guest/AvatarBadge';
import { AutoCarousel } from '../../components/guest/AutoCarousel';
import { AutoScrollReel } from '../../components/guest/AutoScrollReel';

const MODE_TO_SLIDE_INDEX: Record<SmartModeKey, number> = {
  squad: 0,
  dev: 1,
  study: 2,
};

export function LaunchpadPage() {
  const navigate = useNavigate();
  const [smartMode, setSmartMode] = useState<SmartModeKey>('squad');
  const [heroSlideIndex, setHeroSlideIndex] = useState<number>(0);
  const activeCfg = SMART_MODES[smartMode];

  const handleSelectSmartMode = (key: SmartModeKey) => {
    setSmartMode(key);
    setHeroSlideIndex(MODE_TO_SLIDE_INDEX[key]);
  };

  const handleHeroSlideChange = (idx: number) => {
    setHeroSlideIndex(idx);
    const matchedMode = HERO_CAROUSEL_SLIDES[idx]?.modeKey;
    if (matchedMode) {
      setSmartMode(matchedMode);
    }
  };

  return (
    <main className="flex flex-col gap-gutter-xl sm:gap-section">
      {/* Hero Section */}
      <section className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-lg sm:p-gutter-xl lg:p-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-gutter-xl items-center perspective-stage transition-colors duration-200">
        <div className="lg:col-span-7 flex flex-col gap-gutter-md lg:gap-gutter-lg">
          {/* Human Presence Strip */}
          <div className="inline-flex flex-wrap items-center gap-gutter-sm self-start px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container clay-pill">
            <div className="flex items-center -space-x-2">
              <AvatarBadge
                name="Member 1"
                size="sm"
                className="border border-light-surface-container-lowest dark:border-dark-surface-container-lowest"
              />
              <AvatarBadge
                name="Member 2"
                size="sm"
                className="border border-light-surface-container-lowest dark:border-dark-surface-container-lowest"
              />
              <AvatarBadge
                name="Member 3"
                size="sm"
                className="border border-light-surface-container-lowest dark:border-dark-surface-container-lowest"
              />
            </div>
            <span className="w-2 h-2 rounded-full bg-online" aria-hidden="true" />
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Member 1, Member 2 &amp; 18 builders live in #late-night-build
            </span>
          </div>

          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
            Where squads, builders, and friends actually hang out.
          </h1>

          <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose text-pretty">
            Drop into voice parties that feel like sitting at the same desk, share 60fps screens, or
            boot straight into WryxOS Linux to code together.
          </p>

          {/* Smart System: Adaptive Zone Preview Switcher */}
          <div className="rounded-2xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm text-light-primary dark:text-dark-secondary uppercase tracking-wider">
                Smart Zone Preview
              </span>
              <span className="font-mono text-mono-sm text-light-outline dark:text-dark-on-surface-variant tabular-nums">
                {activeCfg.tag}
              </span>
            </div>
            <div
              className="flex flex-nowrap items-center gap-gutter-xs sm:gap-gutter-sm overflow-x-auto py-1 px-0.5"
              role="group"
              aria-label="Smart Zone mode selector"
            >
              {(Object.keys(SMART_MODES) as SmartModeKey[]).map((key) => {
                const isSelected = smartMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectSmartMode(key)}
                    aria-pressed={isSelected}
                    className={`px-gutter-sm sm:px-gutter-md py-gutter-xs rounded-xl transition-[background-color,color,box-shadow] duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary ${
                      isSelected
                        ? 'bg-light-primary-container hover:bg-light-primary dark:bg-dark-primary-container dark:hover:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface clay-pill hover:bg-light-background dark:hover:bg-dark-surface-container-high'
                    }`}
                  >
                    <span className="font-label text-label-md">{SMART_MODES[key].label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-gutter-sm sm:gap-gutter-md">
            <button
              type="button"
              onClick={() => navigate('/login?mode=signup')}
              className="w-full lg:w-auto px-gutter-xl py-gutter-md rounded-xl bg-light-primary-container hover:bg-light-primary dark:bg-dark-primary-container dark:hover:bg-dark-primary-container dark:hover:opacity-95 text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary inline-flex items-center justify-center gap-gutter-sm active:translate-y-[2px] transition-[background-color,transform,opacity] duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                rocket_launch
              </span>
              <span className="font-label text-label-lg">Start Your Zone</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/arsenal')}
              className="w-full lg:w-auto px-gutter-xl py-gutter-md rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill inline-flex items-center justify-center gap-gutter-sm hover:bg-light-background dark:hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
            >
              <span
                className="material-symbols-outlined text-[20px] text-light-secondary dark:text-dark-secondary"
                aria-hidden="true"
              >
                layers
              </span>
              <span className="font-label text-label-lg">Explore Arsenal</span>
            </button>
          </div>
        </div>

        {/* 3D Animated Auto-Scrolling Carousel Showcase */}
        <Tilt3D className="lg:col-span-5 rounded-2xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md overflow-hidden">
          <AutoCarousel
            slides={HERO_CAROUSEL_SLIDES}
            activeIndex={heroSlideIndex}
            onSlideChange={handleHeroSlideChange}
            intervalMs={3500}
            aspectClass="aspect-[4/3] lg:aspect-[16/10]"
            label="WryxHub live zone preview carousel"
          />
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-gutter-sm">
            <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-pill px-gutter-md py-gutter-sm flex items-center gap-gutter-sm min-w-0">
              <span
                className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary shrink-0"
                aria-hidden="true"
              >
                terminal
              </span>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-md leading-snug text-light-on-surface dark:text-dark-on-surface tabular-nums truncate">
                  {activeCfg.c1Title}
                </span>
                <span className="font-body text-body-sm leading-snug text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {activeCfg.c1Sub}
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-pill px-gutter-md py-gutter-sm flex items-center gap-gutter-sm min-w-0">
              <span
                className="material-symbols-outlined text-[20px] text-light-secondary dark:text-dark-secondary shrink-0"
                aria-hidden="true"
              >
                cast
              </span>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-md leading-snug text-light-on-surface dark:text-dark-on-surface tabular-nums truncate">
                  {activeCfg.c2Title}
                </span>
                <span className="font-body text-body-sm leading-snug text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {activeCfg.c2Sub}
                </span>
              </div>
            </div>
          </div>
        </Tilt3D>
      </section>

      {/* Auto-Scrolling Live Spaces Visual Reel */}
      <AutoScrollReel
        title="Live Spaces in Motion"
        subtitle="A continuous look at every live space. Click a card to inspect it full-size."
        items={AUTOSCROLL_SHOWCASE_ITEMS}
        initialDirection="left"
        initialSpeed="normal"
      />

      {/* Core Zones Showcase */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-stretch">
        <article className="lg:col-span-7 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col justify-between gap-gutter-lg h-full">
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-[22px] text-light-secondary dark:text-dark-secondary"
                aria-hidden="true"
              >
                groups
              </span>
              <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                Drop-In Voice Parties &amp; Live Replays
              </h2>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">
              Spin up a room in one click, stream your screen at 60fps, and archive every clutch
              moment into your squad&apos;s searchable replay vault.
            </p>
          </div>
          <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset p-gutter-sm overflow-hidden">
            <SmartImage
              src={WRYX_IMAGES.parties3d}
              alt="3D tactile party room and voice lounge illustration"
              fallbackIcon="graphic_eq"
              fallbackLabel="Drop-In Spatial Party Lounge"
              className="w-full h-64 object-cover rounded-lg"
            />
          </div>
        </article>

        <div className="lg:col-span-5 flex flex-col gap-gutter-xl">
          <article className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-md flex-1">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-[22px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                tag
              </span>
              <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Structured Zones &amp; Channels
              </h3>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Keep General, Strategy, Dev, and Off-Topic neatly separated with instant channel
              switching and pinned meeting cards.
            </p>
            <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset p-gutter-xs overflow-hidden mt-auto">
              <SmartImage
                src={WRYX_IMAGES.hashtag3d}
                alt="3D sculpted channel hashtag badge"
                fallbackIcon="tag"
                fallbackLabel="Structured Channels"
                className="w-full h-32 object-cover rounded-lg"
              />
            </div>
          </article>

          <article
            onClick={() => navigate('/login')}
            className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-sm cursor-pointer hover:border-light-secondary/40 dark:hover:border-dark-secondary/40 transition-colors"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[22px] text-light-tertiary dark:text-dark-tertiary"
                  aria-hidden="true"
                >
                  security
                </span>
                <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  WryxOS Dev &amp; Sec-Lab
                </h3>
              </div>
              <span className="font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container text-light-secondary dark:text-dark-secondary">
                LINUX
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Switch into full-screen Linux OS mode with a polyglot compiler, live packet sniffer,
              and payload workbench.
            </p>
          </article>
        </div>
      </section>

      {/* Bottom Callout */}
      <section className="rounded-2xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-xl flex flex-wrap items-center justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Ready to spin up your zone?
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Create a free squad workspace in under 30 seconds or reach out for custom deployments.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <button
            type="button"
            onClick={() => navigate('/signal')}
            className="px-gutter-lg py-gutter-sm rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface clay-pill hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap shrink-0"
          >
            <span className="font-label text-label-lg">Send a Signal</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/login?mode=signup')}
            className="px-gutter-xl py-gutter-sm rounded-xl bg-navy-action text-on-navy-action clay-pill inline-flex items-center gap-gutter-xs hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            <span className="font-label text-label-lg">Create Account</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>
      </section>
    </main>
  );
}
