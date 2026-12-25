import { useEffect, useRef, useState } from 'react';
import { animated, useSpring } from '@react-spring/web';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Headphones,
  LayoutGrid,
  MonitorPlay,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import type { GallerySlideItem } from '../../data/guestData';
import type { MotionSpeedMode } from '../../three';
import {
  calculateMarqueeDuration,
  getNextSlideIndex,
  type MarqueeSpeed,
} from '../../utils/galleryLogic';
import { SectionIconChip } from './ClayMotion';
import { SmartImage } from './SmartImage';

interface AutoScrollReelProps {
  title: string;
  subtitle: string;
  items: GallerySlideItem[];
  initialDirection?: 'left' | 'right';
  initialSpeed?: MarqueeSpeed;
  /** Optional wiring so the Live Spaces motion control also drives the 3D scene speed & GSAP timeScale. */
  motionSpeed?: MotionSpeedMode;
  onMotionSpeedChange?: (speed: MotionSpeedMode) => void;
}

const REEL_TO_SCENE: Record<MarqueeSpeed, MotionSpeedMode> = {
  slow: 'calm',
  normal: 'normal',
  fast: 'brisk',
};

const SCENE_TO_REEL: Record<MotionSpeedMode, MarqueeSpeed> = {
  calm: 'slow',
  normal: 'normal',
  brisk: 'fast',
};

function getReelCardIcon(id: string) {
  if (id.includes('voice')) return Headphones;
  if (id.includes('linux') || id.includes('workbench')) return Terminal;
  if (id.includes('screen') || id.includes('replay')) return MonitorPlay;
  return Users;
}

/** Individual raised clay Live Space card using React Spring for drag/tilt physics only. */
function ReelCard({
  item,
  tabIndex,
  onClick,
}: {
  item: GallerySlideItem;
  tabIndex: number;
  onClick: () => void;
}) {
  const [springs, api] = useSpring(() => ({
    rotateX: 0,
    rotateY: 0,
    y: 0,
    config: { tension: 260, friction: 24 },
  }));

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    api.start({ rotateY: nx * 6, rotateX: -ny * 5, y: -4 });
  };

  const reset = () => api.start({ rotateX: 0, rotateY: 0, y: 0 });

  return (
    <animated.button
      type="button"
      data-cursor="Open"
      tabIndex={tabIndex}
      onClick={onClick}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      aria-label={`Inspect ${item.title}`}
      style={{
        transform: springs.y.to(
          (y) =>
            `perspective(900px) translateY(${y}px) rotateX(${springs.rotateX.get()}deg) rotateY(${springs.rotateY.get()}deg)`
        ),
        borderRadius: 'var(--r-tile)',
      }}
      className="clay-surface-raised clay-surface-raised-hover w-[280px] sm:w-[340px] lg:w-[380px] shrink-0 text-left p-3.5 flex flex-col gap-3 wryx-focus"
    >
      <div
        className="clay-surface-sunken overflow-hidden p-1"
        style={{ borderRadius: '16px' }}
      >
        <SmartImage
          src={item.src}
          alt={item.alt}
          fallbackIcon={item.icon}
          fallbackLabel={item.title}
          className="w-full aspect-video object-cover rounded-[12px] pointer-events-none"
        />
      </div>
      <div className="flex flex-col gap-1 px-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[15px] font-semibold leading-snug inline-flex items-center gap-1.5 min-w-0"
            style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}
          >
            {(() => {
              const CardIcon = getReelCardIcon(item.id);
              return (
                <CardIcon
                  className="w-4 h-4 shrink-0"
                  strokeWidth={1.75}
                  style={{ color: 'var(--accent-text)' }}
                  aria-hidden="true"
                />
              );
            })()}
            <span className="truncate">{item.title}</span>
          </span>
          <span
            className="clay-surface-sunken px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider shrink-0"
            style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}
          >
            {item.metric}
          </span>
        </div>
        <p className="text-[13px] leading-snug" style={{ color: 'var(--ink-2)' }}>
          {item.subtitle}
        </p>
      </div>
    </animated.button>
  );
}

/**
 * Raised clay Live Spaces marquee preserving Calm/Normal/Brisk, Flip, drag, and lightbox.
 */
export function AutoScrollReel({
  title,
  subtitle,
  items,
  initialDirection = 'left',
  initialSpeed = 'normal',
  motionSpeed,
  onMotionSpeedChange,
}: AutoScrollReelProps) {
  const [localSpeed, setLocalSpeed] = useState<MarqueeSpeed>(initialSpeed);
  const speed = motionSpeed ? SCENE_TO_REEL[motionSpeed] : localSpeed;
  const setSpeed = (next: MarqueeSpeed) => {
    setLocalSpeed(next);
    onMotionSpeedChange?.(REEL_TO_SCENE[next]);
  };
  const [direction, setDirection] = useState<'left' | 'right'>(initialDirection);
  const [activeLightboxIndex, setActiveLightboxIndex] = useState<number | null>(null);

  const trackRef = useRef<HTMLDivElement>(null);
  const firstSetRef = useRef<HTMLDivElement>(null);
  const posRef = useRef(0);
  const hoverPausedRef = useRef(false);
  const speedRef = useRef(speed);
  const directionRef = useRef(direction);
  const lightboxOpenRef = useRef(false);
  const dragRef = useRef({ active: false, pointerId: null as number | null, startX: 0, startPos: 0, moved: false });

  const durationSec = calculateMarqueeDuration(items.length, speed);

  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => { directionRef.current = direction; }, [direction]);
  useEffect(() => { lightboxOpenRef.current = activeLightboxIndex !== null; }, [activeLightboxIndex]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || items.length === 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let rafId = 0;
    let lastTime = performance.now();

    const wrap = (val: number, w: number) => {
      let next = val;
      while (next <= -w) next += w;
      while (next > 0) next -= w;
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
          posRef.current = wrap(posRef.current + delta, setWidth);
          track.style.transform = `translate3d(${posRef.current.toFixed(2)}px, 0, 0)`;
        } else if (dragRef.current.active) {
          posRef.current = wrap(posRef.current, setWidth);
          track.style.transform = `translate3d(${posRef.current.toFixed(2)}px, 0, 0)`;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [items.length]);

  useEffect(() => {
    if (activeLightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveLightboxIndex(null);
      else if (e.key === 'ArrowRight')
        setActiveLightboxIndex((p) => (p === null ? null : getNextSlideIndex(p, items.length, 1)));
      else if (e.key === 'ArrowLeft')
        setActiveLightboxIndex((p) => (p === null ? null : getNextSlideIndex(p, items.length, -1)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeLightboxIndex, items.length]);

  const activeItem = activeLightboxIndex !== null ? items[activeLightboxIndex] : null;

  return (
    <section
      aria-label={title}
      data-testid="autoscroll-reel"
      className="clay-surface-raised p-6 sm:p-8 flex flex-col gap-5 overflow-hidden"
    >
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <SectionIconChip>
            <LayoutGrid className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </SectionIconChip>
          <div className="flex flex-col gap-0.5">
            <h2
              className="text-[22px] sm:text-[26px] font-semibold tracking-tight"
              style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}
            >
              {title}
            </h2>
            <p className="text-[14px]" style={{ color: 'var(--ink-2)' }}>
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="clay-surface-sunken inline-flex items-center gap-1 p-1 rounded-full"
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
                  className={`${selected ? 'clay-surface-lime' : ''} px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors whitespace-nowrap wryx-focus`}
                  style={{
                    borderRadius: 'var(--r-chip)',
                    color: selected ? 'var(--on-accent)' : 'var(--ink-2)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-cursor="Flip"
            onClick={() => setDirection((d) => (d === 'left' ? 'right' : 'left'))}
            aria-label={`Reverse scroll direction (currently ${direction})`}
            className="clay-surface-raised clay-surface-raised-hover px-4 py-2 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap wryx-focus"
            style={{
              borderRadius: 'var(--r-chip)',
              color: 'var(--ink)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            <ArrowLeftRight className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Flip</span>
          </button>
        </div>
      </div>

      <div
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') hoverPausedRef.current = true; }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') hoverPausedRef.current = false; dragRef.current.active = false; }}
        onPointerDown={(e) => {
          dragRef.current = { active: true, pointerId: e.pointerId, startX: e.clientX, startPos: posRef.current, moved: false };
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d.active || (d.pointerId !== null && d.pointerId !== e.pointerId)) return;
          const dx = e.clientX - d.startX;
          if (Math.abs(dx) > 6) d.moved = true;
          posRef.current = d.startPos + dx;
        }}
        onPointerUp={() => {
          const was = dragRef.current.moved;
          dragRef.current.active = false;
          dragRef.current.pointerId = null;
          if (was) window.setTimeout(() => { dragRef.current.moved = false; }, 0);
        }}
        className="relative z-10 overflow-hidden py-4 touch-pan-y select-none cursor-grab active:cursor-grabbing"
      >
        <div
          ref={trackRef}
          data-testid="autoscroll-track"
          data-direction={direction}
          data-duration-sec={durationSec}
          className="flex w-max items-stretch will-change-transform"
        >
          {[0, 1, 2].map((dup) => (
            <div
              key={dup}
              ref={dup === 0 ? firstSetRef : undefined}
              aria-hidden={dup > 0}
              className="flex items-stretch gap-5 pr-5 shrink-0"
            >
              {items.map((item, idx) => (
                <ReelCard
                  key={`${dup}-${item.id}`}
                  item={item}
                  tabIndex={dup > 0 ? -1 : 0}
                  onClick={() => {
                    if (!dragRef.current.moved) setActiveLightboxIndex(idx);
                  }}
                />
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
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <div
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            className="clay-surface-raised w-full max-w-3xl max-h-[90dvh] overflow-y-auto p-6 flex flex-col gap-4"
          >
            <div className="relative z-10 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-[20px] font-semibold" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
                  {activeItem.title}
                </h3>
                <span className="text-[12px]" style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}>
                  {activeItem.metric}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveLightboxIndex(null)}
                aria-label="Close preview"
                className="clay-surface-sunken w-10 h-10 rounded-full inline-flex items-center justify-center wryx-focus"
                style={{ color: 'var(--ink)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="clay-surface-sunken p-1.5 relative z-10" style={{ borderRadius: '20px' }}>
              <SmartImage
                src={activeItem.src}
                alt={activeItem.alt}
                fallbackIcon={activeItem.icon}
                fallbackLabel={activeItem.title}
                className="w-full aspect-video object-cover rounded-[14px]"
              />
            </div>
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[14px]" style={{ color: 'var(--ink-2)' }}>{activeItem.subtitle}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveLightboxIndex((p) => (p === null ? 0 : getNextSlideIndex(p, items.length, -1)))}
                  className="clay-surface-raised clay-surface-raised-hover px-4 py-2 rounded-full inline-flex items-center gap-1 text-[13px] wryx-focus"
                  style={{ borderRadius: 'var(--r-chip)', color: 'var(--ink)' }}
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLightboxIndex((p) => (p === null ? 0 : getNextSlideIndex(p, items.length, 1)))}
                  className="clay-surface-lime px-4 py-2 rounded-full inline-flex items-center gap-1 text-[13px] font-semibold wryx-focus"
                  style={{ borderRadius: 'var(--r-chip)' }}
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
