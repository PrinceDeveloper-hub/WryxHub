import type { CSSProperties } from 'react';

/**
 * Per-conversation chat themes for the Inbox. Kept out of the view so the
 * storage key format and the contrast rule live in one place.
 */

export type ChatThemeBgType = 'solid' | 'gradient' | 'image';
export type ChatThemePattern = 'none' | 'dots' | 'grid' | 'diagonal';

export interface ChatTheme {
  /** Accent of my own (sent) bubbles. */
  bubbleColor: string;
  bgType: ChatThemeBgType;
  bgColor1: string;
  bgColor2: string;
  bgImage: string;
  /** Dim overlay over the backdrop, 0-100. */
  overlayOpacity: number;
  /** Backdrop blur in px, 0-20. */
  blur: number;
  pattern: ChatThemePattern;
  /** Pattern strength, 0-100. */
  patternOpacity: number;
}

export const DEFAULT_CHAT_THEME: ChatTheme = {
  bubbleColor: '#4F46E5',
  bgType: 'solid',
  // Transparent keeps the default nested canvas look; a color makes the backdrop solid.
  bgColor1: 'transparent',
  bgColor2: '#0F172A',
  bgImage: '',
  overlayOpacity: 0,
  blur: 0,
  pattern: 'none',
  patternOpacity: 18,
};

export interface ChatThemePreset {
  id: string;
  name: string;
  theme: ChatTheme;
}

const preset = (
  id: string,
  name: string,
  bubbleColor: string,
  bgColor1: string,
  bgColor2: string,
  pattern: ChatThemePattern = 'none'
): ChatThemePreset => ({
  id,
  name,
  theme: {
    ...DEFAULT_CHAT_THEME,
    bubbleColor,
    bgType: 'gradient',
    bgColor1,
    bgColor2,
    pattern,
    patternOpacity: 16,
  },
});

export const CHAT_THEME_PRESETS: ChatThemePreset[] = [
  {
    id: 'default-indigo',
    name: 'Wryx Indigo',
    theme: { ...DEFAULT_CHAT_THEME },
  },
  preset('midnight-ocean', 'Midnight Ocean', '#1f6feb', '#080f1c', '#102a3d', 'dots'),
  preset('emerald-cyber', 'Emerald Cyber', '#10b981', '#04140f', '#062b22', 'grid'),
  preset('crimson-dusk', 'Crimson Dusk', '#e11d48', '#190610', '#2a0d18', 'diagonal'),
  preset('obsidian-minimal', 'Obsidian Minimal', '#3f3f46', '#0b0b0e', '#0b0b0e', 'none'),
  preset('slate-light', 'Crisp Slate', '#e2e8f0', '#f8fafc', '#f1f5f9', 'dots'),
];

const STORAGE_PREFIX = 'wryxhub.chatTheme.';

/** Returns black or white, whichever stays readable on the given hex color. */
export function readableTextColor(hex: string): string {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((char) => char + char)
          .join('')
      : value;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  // Perceived brightness (ITU-R BT.601): dark bubbles get light text.
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  return brightness > 150 ? '#111214' : '#ffffff';
}

const PATTERN_LAYERS: Record<ChatThemePattern, string> = {
  none: '',
  dots: 'radial-gradient(rgba(255,255,255,0.55) 1px, transparent 1px)',
  grid:
    'linear-gradient(rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.35) 1px, transparent 1px)',
  diagonal:
    'repeating-linear-gradient(45deg, rgba(255,255,255,0.35) 0 1px, transparent 1px 14px)',
};

/** Pattern tile size, so dots stay small and grid lines stay even. */
export function patternSize(pattern: ChatThemePattern): string {
  return pattern === 'dots' ? '16px 16px' : pattern === 'grid' ? '24px 24px' : 'auto';
}

/** Backdrop layers below the dim overlay: solid tint, gradient or image. */
export function chatBackdropStyle(theme: ChatTheme): CSSProperties {
  if (theme.bgType === 'image' && theme.bgImage) {
    return {
      backgroundColor: theme.bgColor1,
      backgroundImage: `url(${JSON.stringify(theme.bgImage)})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  if (theme.bgType === 'gradient') {
    return {
      backgroundColor: theme.bgColor1,
      backgroundImage: `linear-gradient(160deg, ${theme.bgColor1}, ${theme.bgColor2})`,
    };
  }
  return { backgroundColor: theme.bgColor1 };
}

export function patternStyle(theme: ChatTheme): CSSProperties {
  const layer = PATTERN_LAYERS[theme.pattern] ?? '';
  return {
    backgroundImage: layer || undefined,
    backgroundSize: patternSize(theme.pattern),
    opacity: Math.min(100, Math.max(0, theme.patternOpacity)) / 100,
  };
}

/** Merges stored values with the defaults, so older saved themes stay valid. */
function normalize(raw: unknown): ChatTheme {
  if (!raw || typeof raw !== 'object') return DEFAULT_CHAT_THEME;
  const value = raw as Partial<ChatTheme>;
  return {
    bubbleColor: value.bubbleColor ?? DEFAULT_CHAT_THEME.bubbleColor,
    bgType:
      value.bgType === 'gradient' || value.bgType === 'image' || value.bgType === 'solid'
        ? value.bgType
        : DEFAULT_CHAT_THEME.bgType,
    bgColor1: value.bgColor1 ?? DEFAULT_CHAT_THEME.bgColor1,
    bgColor2: value.bgColor2 ?? DEFAULT_CHAT_THEME.bgColor2,
    bgImage: value.bgImage ?? '',
    overlayOpacity:
      typeof value.overlayOpacity === 'number'
        ? value.overlayOpacity
        : DEFAULT_CHAT_THEME.overlayOpacity,
    blur: typeof value.blur === 'number' ? value.blur : DEFAULT_CHAT_THEME.blur,
    pattern:
      value.pattern === 'dots' || value.pattern === 'grid' || value.pattern === 'diagonal'
        ? value.pattern
        : 'none',
    patternOpacity:
      typeof value.patternOpacity === 'number'
        ? value.patternOpacity
        : DEFAULT_CHAT_THEME.patternOpacity,
  };
}

export function loadChatTheme(conversationId: string): ChatTheme {
  if (!conversationId) return DEFAULT_CHAT_THEME;
  try {
    const stored = window.localStorage.getItem(STORAGE_PREFIX + conversationId);
    if (!stored) return DEFAULT_CHAT_THEME;
    return normalize(JSON.parse(stored));
  } catch {
    return DEFAULT_CHAT_THEME;
  }
}

export function saveChatTheme(conversationId: string, theme: ChatTheme): void {
  if (!conversationId) return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + conversationId, JSON.stringify(theme));
  } catch (error) {
    // A large uploaded image can exceed the quota; the live theme still applies.
    console.warn('[wryxhub chat theme] could not save', error);
  }
}

/** Curated swatches for the sent-bubble color picker. */
export const BUBBLE_SWATCHES = [
  '#ecfccb',
  '#a3e635',
  '#10b981',
  '#0284c7',
  '#1f6feb',
  '#f97316',
  '#eab308',
  '#e11d48',
  '#3f3f46',
];
