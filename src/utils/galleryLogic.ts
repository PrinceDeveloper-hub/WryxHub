export type ThemeMode = 'light' | 'dark';
export type MarqueeSpeed = 'slow' | 'normal' | 'fast';

/** Wraps any integer index cleanly into [0, length - 1]. Returns 0 when length <= 0. */
export function wrapIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return ((index % length) + length) % length;
}

/** Computes the next carousel slide index given a step (+1 or -1). */
export function getNextSlideIndex(
  current: number,
  length: number,
  step = 1
): number {
  return wrapIndex(current + step, length);
}

/** Resolves the initial theme from a saved value. Defaults to light. */
export function resolveInitialTheme(saved: string | null): ThemeMode {
  return saved === 'light' || saved === 'dark' ? saved : 'light';
}

/** Calculates the marquee loop duration in seconds (4 items → 45s / 25s / 12s). */
export function calculateMarqueeDuration(
  itemCount: number,
  speed: MarqueeSpeed = 'normal'
): number {
  const safeCount = Math.max(1, itemCount);
  const secondsPerItem: Record<MarqueeSpeed, number> = {
    slow: 11.25,
    normal: 6.25,
    fast: 3,
  };
  return Math.round(safeCount * secondsPerItem[speed]);
}
