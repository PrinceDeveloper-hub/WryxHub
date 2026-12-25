import { useEffect, useRef, useState } from 'react';
import { animate } from 'animejs';
import { Terminal } from 'lucide-react';

/**
 * Hand-drawn SVG underline animated via Anime.js v5 (`strokeDashoffset`).
 */
export function HandDrawnUnderline({ className = '' }: { className?: string }) {
  const pathRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    const path = pathRef.current;
    if (!path) return;
    const len = path.getTotalLength();
    path.style.strokeDasharray = String(len);
    path.style.strokeDashoffset = String(len);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      path.style.strokeDashoffset = '0';
      return;
    }

    const anim = animate(path, {
      strokeDashoffset: [len, 0],
      duration: 580,
      delay: 320,
      ease: 'outCubic',
    });
    return () => {
      anim.pause();
    };
  }, []);

  return (
    <svg
      viewBox="0 0 260 14"
      fill="none"
      aria-hidden="true"
      className={`w-full h-3 overflow-visible ${className}`}
    >
      <path
        ref={pathRef}
        d="M2 10.5C68 3.5 162 2.2 258 8.8"
        stroke="var(--accent-fill)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Small voice waveform animated via Anime.js for the Spatial Voice card.
 */
export function VoiceWaveformBars({ active = true }: { active?: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !active) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const bars = Array.from(el.querySelectorAll<HTMLElement>('[data-bar]'));
    const anims = bars.map((bar, idx) =>
      animate(bar, {
        scaleY: [0.3, 1.0, 0.35],
        duration: 480 + (idx % 4) * 110,
        delay: idx * 55,
        loop: true,
        ease: 'inOutSine',
      })
    );
    return () => {
      anims.forEach((a) => a.pause());
    };
  }, [active]);

  return (
    <div ref={containerRef} aria-hidden="true" className="inline-flex items-end gap-[3px] h-5">
      {[0.6, 0.9, 0.5, 1.0, 0.7, 0.85, 0.45].map((h, idx) => (
        <span
          key={idx}
          data-bar
          className="w-[3px] rounded-[1px] origin-bottom"
          style={{
            height: `${Math.round(h * 18)}px`,
            backgroundColor: idx % 2 === 0 ? 'var(--accent-fill)' : 'var(--ink-3)',
          }}
        />
      ))}
    </div>
  );
}

const DEMO_LINES = [
  { cmd: 'pnpm typecheck', out: 'tsc -b  (sample output · demo)' },
  { cmd: 'pnpm test', out: 'tsx --test src/utils/*.test.ts  (demo)' },
];

/**
 * Realistic WryxOS terminal snippet typing out two real repo commands.
 */
export function TerminalSnippet() {
  const [typed, setTyped] = useState(0);
  const totalChars = DEMO_LINES.reduce((acc, l) => acc + l.cmd.length + 14, 0);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setTyped(totalChars);
      return;
    }
    const timer = window.setInterval(() => {
      setTyped((prev) => {
        if (prev >= totalChars) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, 34);
    return () => window.clearInterval(timer);
  }, [totalChars]);

  const l0Len = DEMO_LINES[0].cmd.length;
  const l0Text = DEMO_LINES[0].cmd.slice(0, Math.min(typed, l0Len));
  const showOut0 = typed >= l0Len + 4;
  const l1Start = l0Len + 14;
  const l1Text =
    typed > l1Start ? DEMO_LINES[1].cmd.slice(0, Math.min(typed - l1Start, DEMO_LINES[1].cmd.length)) : '';
  const showOut1 = typed >= l1Start + DEMO_LINES[1].cmd.length + 4;

  return (
    <div
      className="p-4 sm:p-5 text-[13px] leading-relaxed"
      style={{
        borderRadius: '15px',
        backgroundImage: 'linear-gradient(155deg, #10110F 0%, #151714 55%, #1A1C18 100%)',
        boxShadow: 'inset 0 4px 12px rgba(0, 0, 0, 0.7), inset 0 -1px 2px rgba(255, 255, 255, 0.06)',
        color: '#EDEAE2',
        fontFamily: 'var(--font-mono)',
      }}
    >
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
        <span className="text-[11px] uppercase tracking-wider text-[#9F9D94] inline-flex items-center gap-1.5">
          <Terminal className="w-3.5 h-3.5 text-[#B7F34A]" strokeWidth={1.75} aria-hidden="true" />
          wryxos — tty1 · 6.12 LTS
        </span>
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: '#B7F34A' }} aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <div>
          <span style={{ color: '#B7F34A' }}>$ </span>
          <span>{l0Text}</span>
        </div>
        {showOut0 && <div className="text-[#96948B] pl-3">{DEMO_LINES[0].out}</div>}
        {typed > l1Start && (
          <div>
            <span style={{ color: '#B7F34A' }}>$ </span>
            <span>{l1Text}</span>
          </div>
        )}
        {showOut1 && <div className="text-[#96948B] pl-3">{DEMO_LINES[1].out}</div>}
      </div>
    </div>
  );
}
