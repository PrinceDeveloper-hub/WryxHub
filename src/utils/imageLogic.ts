import { IMAGES } from '../data/mockData';

export type ImagePresetCategory = 'avatar' | 'banner' | 'all';

export interface ImagePreset {
  id: string;
  label: string;
  category: 'avatar' | 'banner';
  src: string;
}

export const IMAGE_PRESETS: ImagePreset[] = [
  {
    id: 'avatar-trishit',
    label: 'Cyber Host',
    category: 'avatar',
    src: IMAGES.avatarDefault,
  },
  {
    id: 'avatar-riya',
    label: 'Neon Tactician',
    category: 'avatar',
    src: IMAGES.avatarSecondary,
  },
  {
    id: 'avatar-aarav',
    label: 'Apex Fragger',
    category: 'avatar',
    src: IMAGES.avatarTertiary,
  },
  {
    id: 'avatar-meera',
    label: 'Holo Analyst',
    category: 'avatar',
    src: IMAGES.avatarQuaternary,
  },
  {
    id: 'banner-hashtag',
    label: '3D Hashtag',
    category: 'banner',
    src: IMAGES.hashtag3d,
  },
  {
    id: 'banner-parties',
    label: 'Squad Party 3D',
    category: 'banner',
    src: IMAGES.parties3d,
  },
  {
    id: 'banner-cyber',
    label: 'Cyber-Arena Live',
    category: 'banner',
    src: IMAGES.streamFeaturedCyber,
  },
  {
    id: 'banner-fps',
    label: 'Neon District FPS',
    category: 'banner',
    src: IMAGES.replayFpsClutch,
  },
  {
    id: 'banner-rpg',
    label: 'Crystal Citadel',
    category: 'banner',
    src: IMAGES.replayRpgRaid,
  },
  {
    id: 'banner-racing',
    label: 'Zero-G Circuit',
    category: 'banner',
    src: IMAGES.replayRacingDrift,
  },
  {
    id: 'banner-strategy',
    label: 'Tactical Grid Cup',
    category: 'banner',
    src: IMAGES.replayStrategyMatch,
  },
  {
    id: 'banner-screenshare',
    label: '3D Level Editor',
    category: 'banner',
    src: IMAGES.screenSharePreview,
  },
  {
    id: 'banner-auth',
    label: 'Command Center 3D',
    category: 'banner',
    src: IMAGES.authHero3d,
  },
  {
    id: 'music-lofi',
    label: 'Midnight Vinyl Lo-Fi',
    category: 'banner',
    src: IMAGES.musicCoverLofi,
  },
  {
    id: 'music-synthwave',
    label: 'Neon Synth Deck',
    category: 'banner',
    src: IMAGES.musicCoverSynthwave,
  },
  {
    id: 'music-raid',
    label: 'Crystal Bass Core',
    category: 'banner',
    src: IMAGES.musicCoverRaid,
  },
  {
    id: 'music-ambient',
    label: 'Orbital Soundwaves',
    category: 'banner',
    src: IMAGES.musicCoverAmbient,
  },
];

export function normalizeImageUrl(input: string): string {
  return input.trim();
}

export function isValidImageSource(input: string): boolean {
  const value = normalizeImageUrl(input);
  if (!value) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(value)) {
    return true;
  }
  if (/^data:image\/svg\+xml[,;]/i.test(value)) {
    return true;
  }
  if (value.startsWith('/') && !value.startsWith('//')) {
    return value.length > 1;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveCustomImage(customValue: string | undefined, fallback: string): string {
  if (customValue && isValidImageSource(customValue)) {
    return normalizeImageUrl(customValue);
  }
  return fallback;
}

export function getPresetsForCategory(category: ImagePresetCategory): ImagePreset[] {
  if (category === 'all') return IMAGE_PRESETS;
  return IMAGE_PRESETS.filter((preset) => preset.category === category);
}
