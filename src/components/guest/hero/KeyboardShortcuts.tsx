import { useEffect, useRef } from 'react';
import { animate } from 'animejs';

const SHORTCUTS = [
  { combo: '⌘ K', label: 'Command Palette' },
  { combo: '⌥ Space', label: 'Push-to-Talk' },
  { combo: '^', label: 'WryxOS Shell' },
] as const;

/**
 * Three compact technical monospace shortcut pills underneath hero CTAs.
 * Uses Anime.js solely for the fine-grained entrance reveal.
 */
export function KeyboardShortcuts() {
  const deckRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = deckRef.current;
    if (!el) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const items = Array.from(el.querySelectorAll<HTMLElement>('[data-shortcut-pill]'));
    const anims = items.map((item, i) =>
      animate(item, {
        translateY: [6, 0],
        duration: 420,
        delay: 140 + i * 60,
        ease: 'outCubic',
      })
    );
    return () => {
      anims.forEach((a) => a.pause());
      items.forEach((item) => {
        item.style.transform = '';
      });
    };
  }, []);

  return (
    <div ref={deckRef} className="flex flex-wrap items-center gap-[8px]">
      {SHORTCUTS.map((s) => (
        <span
          key={s.combo}
          data-shortcut-pill
          className="inline-flex items-center gap-[7px] h-[28px] px-[10px] rounded-[7px] text-[10.5px] select-none"
          style={{
            backgroundColor: 'var(--surface-2)',
            border: '1px solid var(--line)',
            color: 'var(--ink-2)',
            fontFamily: 'var(--font-mono)',
          }}
        >
          <kbd
            className="font-semibold tracking-[0.02em] leading-none"
            style={{ color: 'var(--ink)' }}
          >
            {s.combo}
          </kbd>
          <span style={{ color: 'var(--ink-2)' }}>{s.label}</span>
        </span>
      ))}
    </div>
  );
}
