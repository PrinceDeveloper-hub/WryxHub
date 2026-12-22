import { useEffect, useRef, useState } from 'react';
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

/**
 * Continuously auto-scrolling horizontal marquee powered by a GPU-accelerated
 * translate3d requestAnimationFrame loop across 3 duplicated track copies.
 * Pauses only while actively hovered (mouse) or dragged/touched, and resumes
 * smoothly on release.
 */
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

  const trackRef = useRef<HTMLDivElement>(null);
  const firstSetRef = useRef<HTMLDivElement>(null);
  const posRef = useRef(0);
  const hoverPausedRef = useRef(false);
  const speedRef = useRef(speed);
  const directionRef = useRef(direction);
  const lightboxOpenRef = useRef(false);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startPos: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startPos: 0,
    moved: false,
  });

  const durationSec = calculateMarqueeDuration(items.length, speed);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    directionRef.current = direction;
  }, [direction]);

  useEffect(() => {
    lightboxOpenRef.current = activeLightboxIndex !== null;
  }, [activeLightboxIndex]);

  // Continuous GPU-accelerated translate3d loop (zero integer scrollLeft rounding).
  useEffect(() => {
    const track = trackRef.current;
    if (!track || items.length === 0) return;

    let rafId = 0;
    let lastTime = performance.now();

    const applyTransform = (x: number) => {
      track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
    };

    const wrapPos = (value: number, setWidth: number) => {
      let next = value;
      while (next <= -setWidth) next += setWidth;
      while (next > 0) next -= setWidth;
      return next;
    };

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const setWidth = firstSetRef.current?.offsetWidth ?? 0;
      if (setWidth > 0) {
        if (!hoverPausedRef.current && !dragRef.current.active && !lightboxOpenRef.current) {
          const dur = calculateMarqueeDuration(items.length, speedRef.current);
          const pxPerSec = setWidth / Math.max(dur, 1);
          const delta = directionRef.current === 'left' ? -pxPerSec * dt : pxPerSec * dt;
          posRef.current = wrapPos(posRef.current + delta, setWidth);
          applyTransform(posRef.current);
        } else if (dragRef.current.active) {
          posRef.current = wrapPos(posRef.current, setWidth);
          applyTransform(posRef.current);
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [items.length]);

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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startPos: posRef.current,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || (drag.pointerId !== null && drag.pointerId !== e.pointerId)) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 6) drag.moved = true;
    posRef.current = drag.startPos + dx;
  };

  const endDrag = () => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    if (wasMoved) {
      window.setTimeout(() => {
        dragRef.current.moved = false;
      }, 0);
    }
  };

  const activeItem = activeLightboxIndex !== null ? items[activeLightboxIndex] : null;

  return (
    <section
      aria-label={title}
      data-testid="autoscroll-reel"
      className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md sm:gap-gutter-lg overflow-hidden"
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
                  className={`px-gutter-sm py-gutter-xs rounded-lg font-label text-label-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary ${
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
            className="px-gutter-md py-gutter-xs rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill inline-flex items-center gap-gutter-xs hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {direction === 'left' ? 'west' : 'east'}
            </span>
            <span className="font-label text-label-md">Flip</span>
          </button>
        </div>
      </div>

      <div
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') hoverPausedRef.current = true;
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') hoverPausedRef.current = false;
          endDrag();
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="relative overflow-hidden rounded-2xl py-gutter-sm touch-pan-y select-none cursor-grab active:cursor-grabbing"
      >
        {/* Subtle left/right edge fade masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 sm:w-12 md:w-16 bg-gradient-to-r from-light-surface-container-low dark:from-dark-surface-container-low to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 sm:w-12 md:w-16 bg-gradient-to-l from-light-surface-container-low dark:from-dark-surface-container-low to-transparent"
        />

        <div
          ref={trackRef}
          data-testid="autoscroll-track"
          data-direction={direction}
          data-duration-sec={durationSec}
          className="flex w-max items-stretch will-change-transform"
        >
          {[0, 1, 2].map((dupIndex) => (
            <div
              key={dupIndex}
              ref={dupIndex === 0 ? firstSetRef : undefined}
              aria-hidden={dupIndex > 0}
              className="flex items-stretch gap-gutter-md sm:gap-gutter-lg pr-gutter-md sm:pr-gutter-lg shrink-0"
            >
              {items.map((item, idx) => (
                <button
                  key={`${dupIndex}-${item.id}`}
                  type="button"
                  tabIndex={dupIndex > 0 ? -1 : 0}
                  onClick={() => {
                    if (dragRef.current.moved) return;
                    setActiveLightboxIndex(idx);
                  }}
                  aria-label={`Inspect ${item.title}`}
                  className="group w-[280px] sm:w-[340px] lg:w-[400px] shrink-0 text-left rounded-2xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-sm hover:-translate-y-1 transition-transform duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
                >
                  <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset p-gutter-xs overflow-hidden">
                    <SmartImage
                      src={item.src}
                      alt={item.alt}
                      fallbackIcon={item.icon}
                      fallbackLabel={item.title}
                      className="w-full aspect-video object-cover rounded-lg pointer-events-none group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="flex flex-col gap-1 px-gutter-xs min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="font-headline text-title-md leading-snug text-light-on-surface dark:text-dark-on-surface">
                        {item.title}
                      </span>
                      <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary whitespace-nowrap shrink-0 tabular-nums">
                        {item.metric}
                      </span>
                    </div>
                    <p className="font-body text-body-sm leading-snug text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
          className="fixed inset-0 z-50 bg-light-on-background/60 dark:bg-dark-surface-container-lowest/80 backdrop-blur-sm flex items-center justify-center p-gutter-md sm:p-gutter-lg"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <span className="w-9 h-9 rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-pill flex items-center justify-center text-light-primary dark:text-dark-primary shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {activeItem.icon}
                  </span>
                </span>
                <div className="flex flex-col min-w-0">
                  <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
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
                className="w-10 h-10 rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill inline-flex items-center justify-center hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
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
                  className="px-gutter-md py-gutter-xs rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface clay-pill inline-flex items-center gap-gutter-xs hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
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
                  className="px-gutter-md py-gutter-xs rounded-xl bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary inline-flex items-center gap-gutter-xs hover:opacity-95 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary dark:focus-visible:ring-dark-secondary"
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
