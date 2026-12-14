import { useEffect, useState } from 'react';
import type { GallerySlideItem } from '../../data/guestData';
import {
  calculateMarqueeDuration,
  getNextSlideIndex,
  type MarqueeSpeed,
} from '../../utils/galleryLogic';
import { SmartImage } from './SmartImage';

interface AutoScrollReelProps {
  title: string;
  subtitle: string;
  items: GallerySlideItem[];
  initialDirection?: 'left' | 'right';
  initialSpeed?: MarqueeSpeed;
}

/** Continuously auto-scrolling gallery reel. Click a card to inspect it larger. */
export function AutoScrollReel({
  title,
  subtitle,
  items,
  initialDirection = 'left',
  initialSpeed = 'normal',
}: AutoScrollReelProps) {
  const [speed, setSpeed] = useState<MarqueeSpeed>(initialSpeed);
  const [direction, setDirection] = useState<'left' | 'right'>(initialDirection);
  const [activeLightboxIndex, setActiveLightboxIndex] = useState<number | null>(null);

  const durationSec = calculateMarqueeDuration(items.length, speed);

  useEffect(() => {
    if (activeLightboxIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setActiveLightboxIndex((prev) =>
          prev === null ? null : getNextSlideIndex(prev, items.length, 1)
        );
      } else if (e.key === 'ArrowLeft') {
        setActiveLightboxIndex((prev) =>
          prev === null ? null : getNextSlideIndex(prev, items.length, -1)
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeLightboxIndex, items.length]);

  const activeItem = activeLightboxIndex !== null ? items[activeLightboxIndex] : null;

  return (
    <section
      aria-label={title}
      data-testid="autoscroll-reel"
      className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-lg overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {title}
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div
            className="inline-flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-inset"
            role="group"
            aria-label="Auto-scroll speed"
          >
            {(['slow', 'normal', 'fast'] as MarqueeSpeed[]).map((spd) => {
              const selected = speed === spd;
              const label = spd === 'slow' ? 'Calm' : spd === 'normal' ? 'Normal' : 'Brisk';
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpeed(spd)}
                  aria-pressed={selected}
                  className={`px-gutter-sm py-gutter-xs rounded-lg font-label text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setDirection((d) => (d === 'left' ? 'right' : 'left'))}
            aria-label={`Reverse scroll direction (currently ${direction})`}
            className="px-gutter-md py-gutter-xs rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill inline-flex items-center gap-gutter-xs hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {direction === 'left' ? 'west' : 'east'}
            </span>
            <span className="font-label text-label-md">Flip</span>
          </button>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl wryx-marquee-viewport py-gutter-xs">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 md:w-16 bg-gradient-to-r from-light-surface-container-low dark:from-dark-surface-container-low to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 md:w-16 bg-gradient-to-l from-light-surface-container-low dark:from-dark-surface-container-low to-transparent"
        />

        <div
          data-testid="autoscroll-track"
          data-direction={direction}
          className={`wryx-marquee-track gap-gutter-lg ${
            direction === 'left' ? 'wryx-marquee-left' : 'wryx-marquee-right'
          }`}
          style={{ animationDuration: `${durationSec}s` }}
        >
          {[0, 1].map((dupIndex) => (
            <div
              key={dupIndex}
              aria-hidden={dupIndex === 1}
              className="flex items-stretch gap-gutter-lg shrink-0 pr-gutter-lg"
            >
              {items.map((item, idx) => (
                <button
                  key={`${dupIndex}-${item.id}`}
                  type="button"
                  tabIndex={dupIndex === 1 ? -1 : 0}
                  onClick={() => setActiveLightboxIndex(idx)}
                  aria-label={`Inspect ${item.title}`}
                  className="group w-[280px] sm:w-[320px] shrink-0 text-left rounded-2xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-sm hover:-translate-y-1 transition-transform duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                >
                  <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset p-gutter-xs overflow-hidden">
                    <SmartImage
                      src={item.src}
                      alt={item.alt}
                      fallbackIcon={item.icon}
                      fallbackLabel={item.title}
                      className="w-full aspect-video object-cover rounded-lg group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="flex flex-col gap-1 px-gutter-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {item.title}
                      </span>
                      <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary whitespace-nowrap shrink-0 tabular-nums">
                        {item.metric}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {activeItem && activeLightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          onClick={() => setActiveLightboxIndex(null)}
          className="fixed inset-0 z-50 bg-light-on-background/60 dark:bg-dark-surface-container-lowest/80 backdrop-blur-sm flex items-center justify-center p-gutter-lg"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <span className="w-9 h-9 rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-pill flex items-center justify-center text-light-primary dark:text-dark-primary shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {activeItem.icon}
                  </span>
                </span>
                <div className="flex flex-col min-w-0">
                  <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                    {activeItem.title}
                  </h3>
                  <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary">
                    {activeItem.metric}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveLightboxIndex(null)}
                aria-label="Close image preview"
                className="w-10 h-10 rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill inline-flex items-center justify-center hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset p-gutter-sm overflow-hidden">
              <SmartImage
                src={activeItem.src}
                alt={activeItem.alt}
                fallbackIcon={activeItem.icon}
                fallbackLabel={activeItem.title}
                className="w-full aspect-video object-cover rounded-lg"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {activeItem.subtitle}
              </p>
              <div className="flex items-center gap-gutter-sm shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setActiveLightboxIndex((prev) =>
                      prev === null ? 0 : getNextSlideIndex(prev, items.length, -1)
                    )
                  }
                  aria-label="Previous gallery item"
                  className="px-gutter-md py-gutter-xs rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill inline-flex items-center gap-gutter-xs hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    chevron_left
                  </span>
                  <span className="font-label text-label-md">Prev</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveLightboxIndex((prev) =>
                      prev === null ? 0 : getNextSlideIndex(prev, items.length, 1)
                    )
                  }
                  aria-label="Next gallery item"
                  className="px-gutter-md py-gutter-xs rounded-xl bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary inline-flex items-center gap-gutter-xs hover:opacity-95 transition-opacity"
                >
                  <span className="font-label text-label-md">Next</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
