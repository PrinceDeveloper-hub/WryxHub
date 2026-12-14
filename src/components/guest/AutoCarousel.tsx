import { useEffect, useState } from 'react';
import type { GallerySlideItem } from '../../data/guestData';
import { getNextSlideIndex, wrapIndex } from '../../utils/galleryLogic';
import { SmartImage } from './SmartImage';

interface AutoCarouselProps {
  slides: GallerySlideItem[];
  activeIndex?: number;
  onSlideChange?: (index: number) => void;
  intervalMs?: number;
  aspectClass?: string;
  label?: string;
}

/**
 * Auto-advancing showcase carousel. It has no pause or manual slide controls:
 * the slides move on their own and stop only for reduced-motion visitors.
 */
export function AutoCarousel({
  slides,
  activeIndex,
  onSlideChange,
  intervalMs = 4200,
  aspectClass = 'aspect-square',
  label = 'Featured showcase carousel',
}: AutoCarouselProps) {
  const [internalIndex, setInternalIndex] = useState(0);

  const currentIndex = wrapIndex(
    activeIndex !== undefined ? activeIndex : internalIndex,
    slides.length
  );

  useEffect(() => {
    if (slides.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      const next = getNextSlideIndex(currentIndex, slides.length, 1);
      if (activeIndex === undefined) {
        setInternalIndex(next);
      }
      onSlideChange?.(next);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [slides.length, currentIndex, activeIndex, intervalMs, onSlideChange]);

  const currentSlide = slides[currentIndex];
  if (!currentSlide) return null;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      className="flex flex-col gap-gutter-sm"
    >
      <div className="relative rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset p-gutter-sm overflow-hidden">
        <div className={`relative w-full overflow-hidden rounded-lg ${aspectClass}`}>
          <div
            data-testid="carousel-track"
            data-slide-index={currentIndex}
            className="flex h-full transition-transform duration-500 ease-out"
            style={{ transform: `translate3d(-${currentIndex * 100}%, 0, 0)` }}
          >
            {slides.map((slide) => (
              <div key={slide.id} className="w-full h-full shrink-0 relative">
                <SmartImage
                  src={slide.src}
                  alt={slide.alt}
                  fallbackIcon={slide.icon}
                  fallbackLabel={slide.title}
                  className="w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/45 to-transparent"
                />
                <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 text-white">
                  <div className="flex flex-col min-w-0">
                    <span className="font-headline text-title-md text-white truncate">
                      {slide.title}
                    </span>
                    <span className="font-body text-body-sm text-white/85 truncate">
                      {slide.subtitle}
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-white/90 whitespace-nowrap shrink-0 tabular-nums">
                    {slide.metric}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
