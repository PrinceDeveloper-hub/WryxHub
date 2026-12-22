import { useEffect, useRef, useState } from 'react';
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
 * Auto-advancing showcase carousel with smooth crossfade transitions,
 * clickable pagination dots, and mouse-only hover pause so mobile taps
 * never leave playback stuck.
 */
export function AutoCarousel({
  slides,
  activeIndex,
  onSlideChange,
  intervalMs = 3500,
  aspectClass = 'aspect-[4/3] lg:aspect-[16/10]',
  label = 'Featured showcase carousel',
}: AutoCarouselProps) {
  const [internalIndex, setInternalIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  const currentIndex = wrapIndex(
    activeIndex !== undefined ? activeIndex : internalIndex,
    slides.length
  );
  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;

  const onSlideChangeRef = useRef(onSlideChange);
  onSlideChangeRef.current = onSlideChange;

  const goToSlide = (next: number) => {
    const wrapped = wrapIndex(next, slides.length);
    if (activeIndex === undefined) {
      setInternalIndex(wrapped);
    }
    onSlideChangeRef.current?.(wrapped);
  };

  useEffect(() => {
    if (slides.length <= 1 || isHovered) return;
    const timer = window.setInterval(() => {
      const next = getNextSlideIndex(currentIndexRef.current, slides.length, 1);
      if (activeIndex === undefined) {
        setInternalIndex(next);
      }
      onSlideChangeRef.current?.(next);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [slides.length, activeIndex, intervalMs, isHovered]);

  const currentSlide = slides[currentIndex];
  if (!currentSlide) return null;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setIsHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setIsHovered(false);
      }}
      className="flex flex-col gap-gutter-sm"
    >
      <div className="relative rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset p-gutter-xs sm:p-gutter-sm overflow-hidden">
        <div className={`relative w-full overflow-hidden rounded-lg ${aspectClass}`}>
          {slides.map((slide, idx) => {
            const isActive = idx === currentIndex;
            return (
              <div
                key={slide.id}
                aria-hidden={!isActive}
                data-testid={isActive ? 'carousel-active-slide' : undefined}
                data-slide-index={idx}
                className={`absolute inset-0 transition-[opacity,transform] duration-500 ease-out ${
                  isActive
                    ? 'opacity-100 scale-100 z-10'
                    : 'opacity-0 scale-[1.03] z-0 pointer-events-none'
                }`}
              >
                <SmartImage
                  src={slide.src}
                  alt={slide.alt}
                  fallbackIcon={slide.icon}
                  fallbackLabel={slide.title}
                  className="w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
                />
                <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2 text-white">
                  <div className="flex flex-col min-w-0">
                    <span className="font-headline text-title-md leading-snug text-white">
                      {slide.title}
                    </span>
                    <span className="font-body text-body-sm leading-snug text-white/85">
                      {slide.subtitle}
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-white/95 whitespace-nowrap shrink-0 tabular-nums">
                    {slide.metric}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {slides.length > 1 && (
        <div
          className="flex items-center justify-center gap-1"
          role="tablist"
          aria-label="Choose preview slide"
        >
          {slides.map((slide, idx) => {
            const isActive = idx === currentIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Show ${slide.title} (${idx + 1} of ${slides.length})`}
                onClick={() => goToSlide(idx)}
                className="group p-2 inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
              >
                <span
                  aria-hidden="true"
                  className={`block h-2 rounded-full transition-[width,background-color] duration-300 ${
                    isActive
                      ? 'w-6 bg-light-primary dark:bg-dark-secondary'
                      : 'w-2 bg-light-outline/40 dark:bg-dark-outline/45 group-hover:bg-light-primary/60 dark:group-hover:bg-dark-secondary/70'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
