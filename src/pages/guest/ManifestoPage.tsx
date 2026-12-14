import { useNavigate } from 'react-router-dom';
import {
  AUTOSCROLL_SHOWCASE_ITEMS,
  MANIFESTO_PRINCIPLES,
  TEAM_HUMANS,
  WRYX_IMAGES,
} from '../../data/guestData';
import { Tilt3D } from '../../components/guest/Tilt3D';
import { SmartImage } from '../../components/guest/SmartImage';
import { AvatarBadge } from '../../components/guest/AvatarBadge';
import { AutoScrollReel } from '../../components/guest/AutoScrollReel';

export function ManifestoPage() {
  const navigate = useNavigate();

  return (
    <main className="flex flex-col gap-section">
      {/* Origin Story */}
      <section className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl lg:p-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center perspective-stage transition-colors duration-200">
        <div className="lg:col-span-7 flex flex-col gap-gutter-md">
          <div className="inline-flex items-center gap-gutter-sm self-start px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container clay-pill">
            <span className="w-2 h-2 rounded-full bg-online" aria-hidden="true" />
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Bengaluru &amp; SF · Built by humans, no corporate bloat
            </span>
          </div>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
            Built by friends who got tired of alt-tabbing between six apps.
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose text-pretty">
            We started WryxHub during a 2 AM hackathon when our voice call lagged, our screen share
            froze, and our terminal lived in another window.
          </p>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose text-pretty">
            Software should feel warm, tactile, and smart enough to get out of your way—whether you
            are debugging a kernel module or laughing with your squad.
          </p>
        </div>

        <Tilt3D className="lg:col-span-5 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset p-gutter-sm overflow-hidden">
          <SmartImage
            src={WRYX_IMAGES.streamFeaturedCyber}
            alt="Cyberpunk command room stream preview"
            fallbackIcon="terminal"
            fallbackLabel="WryxHub Origin Command Room"
            className="w-full h-72 object-cover rounded-xl"
          />
        </Tilt3D>
      </section>

      {/* Four Principles */}
      <section className="flex flex-col gap-gutter-lg perspective-stage">
        <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Four Core Principles
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
          {MANIFESTO_PRINCIPLES.map((principle) => (
            <Tilt3D
              key={principle.title}
              as="article"
              className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-card p-gutter-xl flex flex-col gap-gutter-sm h-full"
            >
              <div className="flex items-center gap-gutter-sm">
                <span
                  className={`w-10 h-10 rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-pill flex items-center justify-center shrink-0 ${principle.accentClass}`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {principle.icon}
                  </span>
                </span>
                <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {principle.title}
                </h3>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {principle.body}
              </p>
            </Tilt3D>
          ))}
        </div>
      </section>

      {/* Tactile Craft Auto-Scrolling Gallery */}
      <AutoScrollReel
        title="Crafted for Both Light & Dark Worlds"
        subtitle="A continuous look at our 3D clay surfaces, spatial lounges, and Linux workbenches. Click a card to inspect it full-size."
        items={AUTOSCROLL_SHOWCASE_ITEMS}
        initialDirection="left"
        initialSpeed="slow"
      />

      {/* Crew Behind WryxHub */}
      <section className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-lg perspective-stage">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            The Humans Behind WryxHub
          </h2>
          <button
            type="button"
            onClick={() => navigate('/signal')}
            className="px-gutter-md py-gutter-sm rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-pill text-light-primary dark:text-dark-primary hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap shrink-0"
          >
            <span className="font-label text-label-md">Say Hi to the Crew</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
          {TEAM_HUMANS.map((human) => (
            <Tilt3D
              key={human.name}
              as="article"
              className="rounded-2xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-lg flex items-center gap-gutter-md h-full"
            >
              <AvatarBadge name={human.name} size="xl" className="clay-pill" />
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {human.name}
                </h3>
                <span className={`font-label text-label-sm ${human.roleClass}`}>{human.role}</span>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-balance">
                  {human.quote}
                </p>
              </div>
            </Tilt3D>
          ))}
        </div>
      </section>
    </main>
  );
}
