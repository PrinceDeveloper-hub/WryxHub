import { useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  Activity,
  ArrowRight,
  Building2,
  Camera,
  Cast,
  Check,
  CircleHelp,
  Hash,
  Headphones,
  Layers,
  LayoutDashboard,
  Monitor,
  Rocket,
  Scissors,
  Shapes,
  ShieldCheck,
  SquareTerminal,
  Tent,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  AUTOSCROLL_SHOWCASE_ITEMS,
  type BillingInterval,
  SQUAD_SIZE_CONFIG,
  type SquadSizeKey,
} from '../../data/guestData';
import type { GuestOutletContext } from '../../components/guest/GuestLayout';
import { AutoScrollReel } from '../../components/guest/AutoScrollReel';
import { HandDrawnUnderline, TerminalSnippet, VoiceWaveformBars } from '../../components/guest/WorkshopMarks';
import {
  KineticHeadline,
  MagneticButton,
  SectionIconChip,
  StackedPrinciples,
  TiltClayCard,
  ZoneMarqueeBand,
  useScrollBatchReveal,
} from '../../components/guest/ClayMotion';
import {
  getWorkstationConfig,
  WORKSTATION_CONFIGS,
  type WorkstationConfigId,
} from '../../three';

const LIVE_NOW_SAMPLE = [
  { id: 'z1', name: 'late-night-build', note: 'Sample voice room' },
  { id: 'z2', name: 'wryxos-kernel', note: 'Sample shell session' },
  { id: 'z3', name: 'design-crit', note: 'Sample screen share' },
  { id: 'z4', name: 'quiet-focus', note: 'Sample study timer' },
];

const PLAIN_PRINCIPLES = [
  {
    tag: 'Presence',
    icon: <Zap className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />,
    title: "Voice that doesn't lag behind you.",
    body: 'Direct peer audio routing keeps conversations crisp without robotic delay or drop-outs.',
  },
  {
    tag: 'Craft',
    icon: <Shapes className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />,
    title: 'One calm place instead of six tabs.',
    body: 'Rooms, channels, clips, and code live together with soft clay surfaces that stay readable.',
  },
  {
    tag: 'Ownership',
    icon: <ShieldCheck className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />,
    title: 'You decide who runs the room.',
    body: 'Simple zone roles and clear moderation tools keep squads in charge of their own spaces.',
  },
  {
    tag: 'WryxOS',
    icon: <SquareTerminal className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />,
    title: 'A real shell beside your chat.',
    body: 'Open WryxOS whenever you need to test code, check packets, or share terminal output.',
  },
];

const PRICING_FAQ = [
  {
    q: 'Does the free Scout tier expire?',
    a: 'No. Scout stays free with up to 3 active zones and the WryxOS sandbox.',
  },
  {
    q: 'Can we self-host WryxOS runners?',
    a: 'Yes. Command includes support for running private Linux nodes inside your own network.',
  },
  {
    q: 'Are the numbers in the preview real?',
    a: 'Sample zones and preview readouts on this page are clearly labeled "demo" until you sign in.',
  },
];

const MODE_ICONS: Record<WorkstationConfigId, typeof Monitor> = {
  studio: Monitor,
  display: LayoutDashboard,
  audio: Headphones,
  workbench: Wrench,
};

const TIER_ICONS = {
  scout: Tent,
  squadron: Users,
  command: Building2,
} as const;

export function LaunchpadPage() {
  const navigate = useNavigate();
  const outletCtx = useOutletContext<GuestOutletContext | undefined>();
  const [localConfig, setLocalConfig] = useState<WorkstationConfigId>('studio');
  const activeConfig = outletCtx?.sceneConfig ?? localConfig;
  const setConfig = outletCtx?.setSceneConfig ?? setLocalConfig;

  const [squadSize, setSquadSize] = useState<SquadSizeKey>('mid');
  const [billing, setBilling] = useState<BillingInterval>('monthly');
  const [liveListRef] = useAutoAnimate<HTMLDivElement>();
  const heroRef = useRef<HTMLElement | null>(null);
  const pageRef = useRef<HTMLElement | null>(null);

  useScrollBatchReveal('[data-reveal]', pageRef);

  const activeSpec = getWorkstationConfig(activeConfig);
  const tierMatch = SQUAD_SIZE_CONFIG[squadSize];
  const squadronPrice = billing === 'monthly' ? '$9' : '$7';
  const commandPrice = billing === 'monthly' ? '$24' : '$19';

  const focusAndScroll = (cfg: WorkstationConfigId) => {
    setConfig(cfg);
    heroRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main ref={pageRef} className="flex flex-col gap-20 pb-8">
      {/* HERO — Left 45% column (max-width 560px), 3D clay scene owns the right half */}
      <section
        id="hero"
        ref={heroRef}
        className="min-h-[calc(100vh-88px)] flex flex-col justify-between pt-8 lg:pt-12 pb-6 gap-8"
      >
        <div className="flex-1 flex items-center">
          <div className="w-full max-w-[560px] lg:w-[45%] flex flex-col">
            {/* Hero badge ("Sample room · demo") with Users 14px */}
            <div
              className="clay-surface-sunken h-9 px-3.5 self-start rounded-full inline-flex items-center gap-2 mb-6"
              style={{ borderRadius: 'var(--r-chip)' }}
            >
              <Users
                className="w-3.5 h-3.5 shrink-0"
                strokeWidth={1.75}
                style={{ color: 'var(--accent-text)' }}
                aria-hidden="true"
              />
              <span
                className="text-[12px] whitespace-nowrap"
                style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-mono)' }}
              >
                Sample room · demo
              </span>
            </div>

            <KineticHeadline
              lines={['Where squads,', 'builders, and friends', 'actually hang out.']}
              accentLineIndex={2}
              accentSuffix={<HandDrawnUnderline className="absolute -bottom-2 left-0" />}
              className="font-semibold tracking-[-0.025em] leading-[1.04] mb-6"
              style={{
                fontSize: 'clamp(40px, 5vw, 72px)',
                color: 'var(--ink)',
                fontFamily: 'var(--font-display)',
              }}
            />

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
              className="mb-8 max-w-[48ch]"
              style={{
                fontSize: 'clamp(17px, 1.35vw, 20px)',
                lineHeight: 1.6,
                color: 'var(--ink-2)',
              }}
            >
              Drop into voice rooms that feel like sitting at the same desk, share your screen
              without fussing, or open WryxOS to code together.
            </motion.p>

            {/* Magnetic clay CTAs */}
            <div className="flex flex-wrap items-center gap-3.5">
              <MagneticButton
                variant="lime"
                cursorLabel="Join"
                onClick={() => navigate('/login?mode=signup')}
                className="group h-12 px-7 inline-flex items-center gap-2 text-[15px] font-semibold whitespace-nowrap"
              >
                <span>Start Your Zone</span>
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </MagneticButton>
              <MagneticButton
                variant="graphite"
                cursorLabel="Open"
                onClick={() => navigate('/arsenal')}
                className="h-12 px-7 inline-flex items-center gap-2 text-[15px] font-medium whitespace-nowrap"
              >
                <Layers className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Explore Arsenal</span>
              </MagneticButton>
            </div>
          </div>
        </div>

        {/* Smart Zone Preview header + sunken clay bottom mode bar */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <SectionIconChip>
              <Camera className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </SectionIconChip>
            <span
              className="text-[13px] font-semibold uppercase tracking-[0.04em]"
              style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-mono)' }}
            >
              Smart Zone Preview
            </span>
          </div>

          <div
            className="clay-surface-sunken w-full min-h-[60px] px-3 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            style={{ borderRadius: 'var(--r-tile)' }}
          >
            <div
              role="tablist"
              aria-label="Smart Zone Preview modes"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
            >
              {WORKSTATION_CONFIGS.map((cfg) => {
                const active = cfg.id === activeConfig;
                const ModeIcon = MODE_ICONS[cfg.id];
                return (
                  <button
                    key={cfg.id}
                    type="button"
                    role="tab"
                    data-tab-btn
                    data-active={active ? 'true' : 'false'}
                    data-cursor="View"
                    aria-selected={active}
                    onClick={() => setConfig(cfg.id)}
                    className="relative px-4 py-2 rounded-full text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 wryx-focus"
                    style={{ color: active ? 'var(--on-accent)' : 'var(--ink-2)' }}
                  >
                    {active && (
                      <motion.span
                        layoutId="smart-zone-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="clay-surface-lime absolute inset-0 rounded-full"
                        aria-hidden="true"
                      />
                    )}
                    <ModeIcon className="relative z-10 w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="relative z-10">{cfg.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 px-2 min-w-0">
              <p className="text-[14px] leading-[1.5] max-w-[420px]" style={{ color: 'var(--ink-2)' }}>
                {activeSpec.caption}
              </p>
              <span
                className="text-[11px] tracking-[0.04em] uppercase whitespace-nowrap shrink-0"
                style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}
              >
                {activeSpec.metric}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Scroll-velocity clay pill marquee band (demo zones) */}
      <ZoneMarqueeBand />

      {/* "Live now" strip (clearly labeled demo data) with Auto Animate + TiltClayCard */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Activity
            className="w-4 h-4 shrink-0"
            strokeWidth={1.75}
            style={{ color: 'var(--accent-text)' }}
            aria-hidden="true"
          />
          <span
            className="text-[12px] uppercase tracking-[0.04em]"
            style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}
          >
            Live now — sample channels (demo)
          </span>
        </div>
        <div ref={liveListRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {LIVE_NOW_SAMPLE.map((room) => (
            <div key={room.id} data-reveal>
              <TiltClayCard
                tiltMax={7}
                cursorLabel="Join"
                onClick={() => navigate('/login')}
                className="p-5 cursor-pointer h-full"
                style={{ borderRadius: 'var(--r-tile)' }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2 min-w-0">
                    <Hash
                      className="w-4 h-4 shrink-0 mt-0.5"
                      strokeWidth={1.75}
                      style={{ color: 'var(--accent-text)' }}
                      aria-hidden="true"
                    />
                    <div className="flex flex-col min-w-0">
                      <span
                        className="text-[15px] font-semibold truncate"
                        style={{ color: 'var(--ink)', fontFamily: 'var(--font-mono)' }}
                      >
                        {room.name}
                      </span>
                      <span className="text-[12px] mt-0.5" style={{ color: 'var(--ink-3)' }}>
                        {room.note}
                      </span>
                    </div>
                  </div>
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{
                      backgroundImage: 'var(--clay-bg-lime)',
                      boxShadow: '0 0 10px rgba(183,243,74,0.55)',
                    }}
                    aria-hidden="true"
                  />
                </div>
              </TiltClayCard>
            </div>
          ))}
        </div>
      </section>

      {/* Live Spaces Carousel — ONLY place with Calm / Normal / Brisk motion control */}
      <div id="live-spaces">
        <AutoScrollReel
          title="Live Spaces in Motion"
          subtitle="Sample views of the workspace. Click any card to inspect it full-size."
          items={AUTOSCROLL_SHOWCASE_ITEMS}
          initialDirection="left"
          initialSpeed="normal"
          motionSpeed={outletCtx?.motionSpeed}
          onMotionSpeedChange={outletCtx?.setMotionSpeed}
        />
      </div>

      {/* Core Product Cards: Voice + Lime Quick Note (-1.5deg) + WryxOS sunken terminal */}
      <section id="voice" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <TiltClayCard
          tiltMax={5}
          cursorLabel="Zoom"
          onClick={() => focusAndScroll('audio')}
          className="lg:col-span-7 p-7 sm:p-8 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <SectionIconChip>
                  <Headphones className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
                </SectionIconChip>
                <span className="text-[12px] uppercase tracking-wider" style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}>
                  Voice
                </span>
              </div>
              <h2 className="text-[26px] font-semibold tracking-tight" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
                Voice rooms you just drop into.
              </h2>
              <p className="text-[15px] max-w-prose" style={{ color: 'var(--ink-2)' }}>
                No scheduling links or waiting lobbies. Hop into a channel, talk while you work, and
                keep audio running beside your screen share.
              </p>
            </div>
            <VoiceWaveformBars />
          </div>
          <span className="mt-6 text-[13px] font-medium inline-flex items-center gap-1.5" style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}>
            Move camera to headset <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </TiltClayCard>

        {/* Tactile lime clay sticky-note rotated -1.5deg */}
        <TiltClayCard
          variant="lime"
          tiltMax={7}
          className="lg:col-span-5 p-7 sm:p-8 lg:rotate-[-1.5deg]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] uppercase tracking-wider font-semibold inline-flex items-center gap-1.5" style={{ fontFamily: 'var(--font-mono)' }}>
              <Cast className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              Quick note
            </span>
            <Scissors className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="text-[20px] font-semibold leading-snug my-5" style={{ fontFamily: 'var(--font-display)' }}>
            Share your screen, clip the good part, and drop it straight into your zone&apos;s replay
            folder.
          </p>
          <button
            type="button"
            data-cursor="View"
            onClick={() => focusAndScroll('display')}
            className="self-start text-[13px] font-semibold underline underline-offset-4 wryx-focus rounded-[4px]"
          >
            Jump to Command Display
          </button>
        </TiltClayCard>

        {/* WryxOS Dev Environment + sunken clay terminal block */}
        <div id="wryxos" className="lg:col-span-12">
          <TiltClayCard tiltMax={3} className="p-7 sm:p-9">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
              <div className="lg:col-span-5 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <SectionIconChip>
                    <SquareTerminal className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
                  </SectionIconChip>
                  <span className="text-[12px] uppercase tracking-wider" style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}>
                    WryxOS
                  </span>
                </div>
                <h2 className="text-[26px] font-semibold tracking-tight" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
                  A Linux shell right inside your zone.
                </h2>
                <p className="text-[15px]" style={{ color: 'var(--ink-2)' }}>
                  Switch into Dev Mode to run checks, read logs, or tinker without jumping to another
                  app window.
                </p>
                <button
                  type="button"
                  data-cursor="View"
                  onClick={() => focusAndScroll('workbench')}
                  className="self-start mt-1 text-[13px] font-medium inline-flex items-center gap-1.5 wryx-focus rounded-[4px]"
                  style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}
                >
                  View Workbench angle <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
              <div className="lg:col-span-7 clay-surface-sunken p-2.5" style={{ borderRadius: '22px' }}>
                <TerminalSnippet />
              </div>
            </div>
          </TiltClayCard>
        </div>
      </section>

      {/* Stacked sticky deck for Four Core Principles */}
      <section className="flex flex-col gap-6">
        <div className="flex items-center gap-3.5">
          <SectionIconChip>
            <Hash className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </SectionIconChip>
          <div className="flex flex-col gap-0.5">
            <span className="text-[12px] uppercase tracking-wider" style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}>
              Structured Zones &amp; Principles
            </span>
            <h2 className="text-[30px] sm:text-[36px] font-semibold tracking-tight" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
              Why we built it this way
            </h2>
          </div>
        </div>
        <StackedPrinciples items={PLAIN_PRINCIPLES} />
      </section>

      {/* Pricing with raised clay cards, tier icons above name & FAQ header icon */}
      <section id="pricing" className="clay-surface-raised wryx-dot-pattern p-6 sm:p-10 flex flex-col gap-7">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-[30px] font-semibold tracking-tight" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
              Pricing
            </h2>
            <p className="text-[14px]" style={{ color: 'var(--ink-2)' }}>
              {tierMatch.msg}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Squad size"
              className="clay-surface-sunken inline-flex p-1 rounded-full"
            >
              {(Object.keys(SQUAD_SIZE_CONFIG) as SquadSizeKey[]).map((key) => {
                const active = squadSize === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSquadSize(key)}
                    aria-pressed={active}
                    className={`${active ? 'clay-surface-graphite' : ''} px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap wryx-focus`}
                    style={{
                      borderRadius: 'var(--r-chip)',
                      color: active ? '#EDEAE2' : 'var(--ink-2)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {SQUAD_SIZE_CONFIG[key].label}
                  </button>
                );
              })}
            </div>
            <div
              role="group"
              aria-label="Billing interval"
              className="clay-surface-sunken inline-flex p-1 rounded-full"
            >
              {(['monthly', 'annual'] as BillingInterval[]).map((iv) => {
                const active = billing === iv;
                return (
                  <button
                    key={iv}
                    type="button"
                    onClick={() => setBilling(iv)}
                    aria-pressed={active}
                    className={`${active ? 'clay-surface-lime' : ''} px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap wryx-focus`}
                    style={{
                      borderRadius: 'var(--r-chip)',
                      color: active ? 'var(--on-accent)' : 'var(--ink-2)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {iv === 'monthly' ? 'Monthly' : 'Annual (-20%)'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {[
            {
              id: 'scout' as const,
              name: 'Scout',
              price: '$0',
              unit: '/ month',
              badge: 'Free forever',
              features: ['Up to 3 active Zones', '720p screen sharing', 'WryxOS sandbox access'],
              cta: 'Start Free',
              to: '/login?mode=signup&plan=Scout',
            },
            {
              id: 'squadron' as const,
              name: 'Squadron',
              price: squadronPrice,
              unit: '/ member / mo',
              badge: 'Recommended',
              features: ['Unlimited Zones & Channels', '1080p 60fps + Replay Vault', 'All 12 WryxOS compilers'],
              cta: 'Choose Squadron',
              to: '/login?mode=signup&plan=Squadron',
            },
            {
              id: 'command' as const,
              name: 'Command',
              price: commandPrice,
              unit: '/ member / mo',
              badge: 'Enterprise',
              features: ['Dedicated voice mesh', 'Audit logs & SAML SSO', 'Custom runner images'],
              cta: 'Talk to us',
              to: '/signal?topic=enterprise',
            },
          ].map((tier) => {
            const isSquadron = tier.id === 'squadron';
            const highlighted = tierMatch.tierId === tier.id;
            const TierIcon = TIER_ICONS[tier.id];
            return (
              <div key={tier.id} data-reveal className="h-full">
                <TiltClayCard
                  variant={isSquadron ? 'lime' : 'raised'}
                  tiltMax={6}
                  className="p-7 h-full flex flex-col justify-between gap-6"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-2">
                        <TierIcon
                          className="w-5 h-5"
                          strokeWidth={1.75}
                          style={{ color: isSquadron ? 'var(--on-accent)' : 'var(--accent-text)' }}
                          aria-hidden="true"
                        />
                        <h3
                          className="text-[22px] font-semibold"
                          style={{
                            color: isSquadron ? 'var(--on-accent)' : 'var(--ink)',
                            fontFamily: 'var(--font-display)',
                          }}
                        >
                          {tier.name}
                        </h3>
                      </div>
                      <span
                        className="text-[11px] uppercase tracking-wider px-2.5 py-1 rounded-full"
                        style={{
                          backgroundColor: isSquadron
                            ? 'rgba(14,18,4,0.14)'
                            : highlighted
                            ? 'var(--accent-fill)'
                            : 'var(--surface-2)',
                          color: isSquadron || highlighted ? 'var(--on-accent)' : 'var(--ink-2)',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {tier.badge}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className="text-[44px] font-semibold tracking-tight tabular-nums"
                        style={{
                          color: isSquadron ? 'var(--on-accent)' : 'var(--ink)',
                          fontFamily: 'var(--font-display)',
                        }}
                      >
                        {tier.price}
                      </span>
                      <span
                        className="text-[13px]"
                        style={{ color: isSquadron ? 'rgba(14,18,4,0.72)' : 'var(--ink-3)' }}
                      >
                        {tier.unit}
                      </span>
                    </div>
                    <ul className="flex flex-col gap-2.5">
                      {tier.features.map((f) => (
                        <li
                          key={f}
                          className="flex items-center gap-2 text-[14px]"
                          style={{ color: isSquadron ? 'var(--on-accent)' : 'var(--ink-2)' }}
                        >
                          <Check
                            className="w-4 h-4 shrink-0"
                            strokeWidth={1.75}
                            style={{ color: isSquadron ? 'var(--on-accent)' : 'var(--accent-text)' }}
                            aria-hidden="true"
                          />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    data-cursor="Join"
                    onClick={() => navigate(tier.to)}
                    className={`${isSquadron ? 'clay-surface-graphite' : 'clay-surface-lime'} w-full h-11 rounded-full text-[14px] font-semibold wryx-focus`}
                    style={{ borderRadius: 'var(--r-chip)' }}
                  >
                    {tier.cta}
                  </button>
                </TiltClayCard>
              </div>
            );
          })}
        </div>

        {/* FAQ header with CircleHelp icon chip */}
        <div
          className="relative z-10 pt-6 flex flex-col gap-4"
          style={{ borderTop: '1px solid var(--line)' }}
        >
          <div className="flex items-center gap-3">
            <SectionIconChip>
              <CircleHelp className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </SectionIconChip>
            <h3 className="text-[18px] font-semibold" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
              FAQ
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PRICING_FAQ.map((item) => (
              <div key={item.q} className="clay-surface-sunken p-4 flex flex-col gap-1.5">
                <span className="text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>{item.q}</span>
                <p className="text-[13px] leading-relaxed" style={{ color: 'var(--ink-2)' }}>{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final Callout with Rocket icon chip */}
      <TiltClayCard tiltMax={2} className="p-7 sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <SectionIconChip>
              <Rocket className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </SectionIconChip>
            <div className="flex flex-col gap-1">
              <h2 className="text-[26px] font-semibold" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
                Ready to spin up your zone?
              </h2>
              <p className="text-[14px]" style={{ color: 'var(--ink-2)' }}>
                Spin up a free zone or send us a note if you need custom runners.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <MagneticButton
              variant="raised"
              cursorLabel="Open"
              onClick={() => navigate('/signal')}
              className="h-11 px-6 text-[14px] font-medium"
              style={{ color: 'var(--ink)' }}
            >
              Send a Signal
            </MagneticButton>
            <MagneticButton
              variant="lime"
              cursorLabel="Join"
              onClick={() => navigate('/login?mode=signup')}
              className="h-11 px-6 text-[14px] font-semibold inline-flex items-center gap-1.5"
            >
              <span>Create Account</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </MagneticButton>
          </div>
        </div>
      </TiltClayCard>
    </main>
  );
}
