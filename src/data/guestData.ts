export type SmartModeKey = 'squad' | 'dev' | 'study';
export type SquadSizeKey = 'small' | 'mid' | 'org';
export type BillingInterval = 'monthly' | 'annual';
export type SignalTopicKey = 'onboarding' | 'enterprise' | 'secops' | 'feedback';

export const WRYX_IMAGES = {
  voiceLounge3d: '/src/assets/images/wryx_voice_lounge_3d_1797223810900.jpg',
  linuxWorkbench3d: '/src/assets/images/wryx_linux_workbench_3d_1797223809040.jpg',
  screenReplay3d: '/src/assets/images/wryx_screen_replay_3d_1797223812192.jpg',
  squadZones3d: '/src/assets/images/wryx_squad_zones_3d_1797223811729.jpg',
  avatarDefault: 'Member 1',
  avatarSecondary: 'Member 2',
  avatarTertiary: 'Member 3',
  authHero3d: '/src/assets/images/wryx_squad_zones_3d_1797223811729.jpg',
  parties3d: '/src/assets/images/wryx_voice_lounge_3d_1797223810900.jpg',
  hashtag3d: '/src/assets/images/wryx_squad_zones_3d_1797223811729.jpg',
  screenSharePreview: '/src/assets/images/wryx_screen_replay_3d_1797223812192.jpg',
  streamFeaturedCyber: '/src/assets/images/wryx_linux_workbench_3d_1797223809040.jpg',
} as const;

export interface GallerySlideItem {
  id: string;
  src: string;
  alt: string;
  title: string;
  subtitle: string;
  metric: string;
  icon: string;
  modeKey?: SmartModeKey;
}

export const HERO_CAROUSEL_SLIDES: GallerySlideItem[] = [
  {
    id: 'slide-voice-lounge',
    src: WRYX_IMAGES.voiceLounge3d,
    alt: '3D claymorphism squad voice lounge with glowing cyan acoustic rings',
    title: 'Spatial Voice Lobby',
    subtitle: 'Drop-in squad audio with desk-side presence',
    metric: '14 ms · #squad-lobby',
    icon: 'headset_mic',
    modeKey: 'squad',
  },
  {
    id: 'slide-linux-workbench',
    src: WRYX_IMAGES.linuxWorkbench3d,
    alt: '3D tactile WryxOS Linux developer workbench with telemetry waveforms',
    title: 'WryxOS Linux Workbench',
    subtitle: '12 native compilers & live packet telemetry',
    metric: 'Root Shell · #wryxos-kernel',
    icon: 'terminal',
    modeKey: 'dev',
  },
  {
    id: 'slide-squad-zones',
    src: WRYX_IMAGES.squadZones3d,
    alt: '3D floating porcelain islands representing structured squad channels',
    title: 'Co-Work & Focus Zones',
    subtitle: 'Shared Pomodoro sprints & pinned session recaps',
    metric: '50/10 Sync · #focus-room',
    icon: 'timer',
    modeKey: 'study',
  },
  {
    id: 'slide-screen-replay',
    src: WRYX_IMAGES.screenReplay3d,
    alt: '3D 60fps screen sharing studio monitor and replay timeline',
    title: '60fps Replay Studio',
    subtitle: 'Zero-dropout live sharing with instant clips',
    metric: '1080p 60fps · Vault',
    icon: 'videocam',
    modeKey: 'squad',
  },
];

export const AUTOSCROLL_SHOWCASE_ITEMS: GallerySlideItem[] = [
  {
    id: 'reel-voice-lounge',
    src: WRYX_IMAGES.voiceLounge3d,
    alt: 'Tactile 3D spatial voice lounge with twin studio headsets',
    title: 'Spatial Voice Lounge',
    subtitle: 'Directional party audio under 14 ms across regions',
    metric: '14 ms · Live',
    icon: 'graphic_eq',
  },
  {
    id: 'reel-linux-workbench',
    src: WRYX_IMAGES.linuxWorkbench3d,
    alt: 'WryxOS Linux desktop workbench with mechanical keyboard and telemetry cubes',
    title: 'WryxOS Dev Workbench',
    subtitle: 'Full Linux sandbox with Rust, C++, Go & packet sniffer',
    metric: '12 Compilers',
    icon: 'terminal',
  },
  {
    id: 'reel-screen-replay',
    src: WRYX_IMAGES.screenReplay3d,
    alt: '60fps collaborative screen sharing and replay timeline console',
    title: '60fps Screen & Replay Vault',
    subtitle: 'Archive clutch moments and scrub frame-by-frame together',
    metric: '1080p 60fps',
    icon: 'videocam',
  },
  {
    id: 'reel-squad-zones',
    src: WRYX_IMAGES.squadZones3d,
    alt: 'Floating 3D porcelain islands representing interconnected squad zones',
    title: 'Structured Squad Zones',
    subtitle: 'Dedicated rooms for Strategy, Dev, Voice, and Off-Topic',
    metric: 'Instant Switch',
    icon: 'hub',
  },
];

export const SMART_MODES: Record<
  SmartModeKey,
  {
    label: string;
    tag: string;
    c1Title: string;
    c1Sub: string;
    c2Title: string;
    c2Sub: string;
  }
> = {
  squad: {
    label: 'Squad & Voice',
    tag: 'Suggested: #squad-lobby · 14 ms',
    c1Title: '14 ms Voice',
    c1Sub: 'Spatial Party',
    c2Title: '60fps Share',
    c2Sub: 'Zero Dropouts',
  },
  dev: {
    label: 'WryxOS Dev & Sec',
    tag: 'Suggested: #wryxos-kernel · Root Shell',
    c1Title: '12 Compilers',
    c1Sub: 'WryxOS Sandbox',
    c2Title: 'Packet Lab',
    c2Sub: 'Live Telemetry',
  },
  study: {
    label: 'Co-Work & Study',
    tag: 'Suggested: #focus-room · Pomodoro 50/10',
    c1Title: 'Lo-Fi Sync',
    c1Sub: 'Shared Timer',
    c2Title: 'Pinned Notes',
    c2Sub: 'Instant Recap',
  },
};

export const MANIFESTO_PRINCIPLES = [
  {
    title: 'Zero-Latency Presence',
    icon: 'bolt',
    accentClass: 'text-light-primary dark:text-dark-primary',
    body: 'Edge-routed voice relays and instant message delivery keep every callout crisp under 14 ms across regions.',
  },
  {
    title: 'Tactile Craft Over Clutter',
    icon: 'view_in_ar',
    accentClass: 'text-light-secondary dark:text-dark-secondary',
    body: 'Opaque 3D clay surfaces, clear typographic hierarchy, and dual dark/light polarity replace noisy translucent overlays.',
  },
  {
    title: 'Squad & Zone Ownership',
    icon: 'shield_lock',
    accentClass: 'text-light-tertiary dark:text-dark-tertiary',
    body: 'Granular role permissions, private audit logs, and dedicated moderation controls stay in the hands of zone admins.',
  },
  {
    title: 'Native WryxOS Dev Mode',
    icon: 'terminal',
    accentClass: 'text-light-primary dark:text-dark-primary',
    body: 'Boot straight into a Linux-styled hacking and coding desktop with 12 compilers and live telemetry without leaving your zone.',
  },
] as const;

export const TEAM_HUMANS = [
  {
    name: 'Systems Team',
    role: 'Systems & WryxOS Architect',
    roleClass: 'text-light-primary dark:text-dark-primary',
    avatar: WRYX_IMAGES.avatarDefault,
    quote: '"I wanted a Linux shell that feels as alive as a squad lobby."',
  },
  {
    name: 'Design Team',
    role: 'Lead Product Designer',
    roleClass: 'text-light-secondary dark:text-dark-secondary',
    avatar: WRYX_IMAGES.avatarSecondary,
    quote: '"Every button should feel like you want to press it twice."',
  },
  {
    name: 'Security Team',
    role: 'Security & Media Lead',
    roleClass: 'text-light-tertiary dark:text-dark-tertiary',
    avatar: WRYX_IMAGES.avatarTertiary,
    quote: '"Zero-trust relays with 60fps clarity—no compromises."',
  },
] as const;

export const SQUAD_SIZE_CONFIG: Record<
  SquadSizeKey,
  {
    label: string;
    tierId: 'scout' | 'squadron' | 'command';
    msg: string;
  }
> = {
  small: {
    label: '1–5 Friends',
    tierId: 'scout',
    msg: 'Recommended for 1–5 friends: Scout gives you 3 Zones and WryxOS sandbox free forever.',
  },
  mid: {
    label: '6–25 Crew',
    tierId: 'squadron',
    msg: 'Recommended for 6–25 crew: Squadron unlocks 1080p 60fps streams and all 12 WryxOS compilers.',
  },
  org: {
    label: '25+ Org',
    tierId: 'command',
    msg: 'Recommended for 25+ orgs: Command adds dedicated voice mesh, SAML SSO, and audit logs.',
  },
};

export const SIGNAL_ROUTES: Record<
  SignalTopicKey,
  {
    label: string;
    avatar: string;
    name: string;
    sla: string;
  }
> = {
  onboarding: {
    label: 'Squad & Zone Onboarding',
    avatar: WRYX_IMAGES.avatarSecondary,
    name: 'Support Team · Onboarding Team',
    sla: 'Online in Bengaluru · Replies in ~2 hrs',
  },
  enterprise: {
    label: 'Command Enterprise Deployment',
    avatar: WRYX_IMAGES.avatarDefault,
    name: 'Support Team · Systems Team',
    sla: 'Online in San Francisco · Replies in ~1 hr',
  },
  secops: {
    label: 'WryxOS Security & Bug Bounty',
    avatar: WRYX_IMAGES.avatarTertiary,
    name: 'Support Team · Security & Media Team',
    sla: 'Online in Berlin · PGP Priority ~30 min',
  },
  feedback: {
    label: 'General Feedback',
    avatar: WRYX_IMAGES.avatarSecondary,
    name: 'Support Team · Product Design Team',
    sla: 'Online in Bengaluru · Reads every note',
  },
};
