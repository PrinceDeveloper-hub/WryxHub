import { useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  ArrowRight,
  Building2,
  ChevronDown,
  CircleHelp,
  Hash,
  Headphones,
  Layers,
  LayoutDashboard,
  Monitor,
  ShieldCheck,
  Sliders,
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
import {
  useScrollBatchReveal,
  SectionIconChip,
} from '../../components/guest/ClayMotion';
import {
  BorderBeam,
  DockNav,
  ScrambleBadge,
  ShimmerButton,
  SlidingNumber,
  SpotlightCard,
} from '../../components/guest/PrecisionWidgets';
import {
  AudioVuMeterWidget,
  RustCompilerWidget,
  ShortcutDeckWidget,
  WebRtcLatencyWidget,
} from '../../components/guest/DevMicroWidgets';
import { HeroSection } from '../../components/guest/hero/HeroSection';
import { AutoScrollControl } from '../../components/guest/AutoScrollControl';
import {
  getWorkstationConfig,
  WORKSTATION_CONFIGS,
  type MotionSpeedMode,
  type WorkstationConfigId,
} from '../../three';

type ChannelFilter = 'all' | '#general' | '#dev' | '#wryxos-kernel';

interface LiveChannelItem {
  id: string;
  tag: Exclude<ChannelFilter, 'all'>;
  name: string;
  detail: string;
  rtt: string;
  builders: number;
  codec: string;
  preset: WorkstationConfigId;
}

const LIVE_CHANNELS: readonly LiveChannelItem[] = [
  {
    id: 'ch-1',
    tag: '#dev',
    name: '#late-night-build',
    detail: 'WebRTC SFU mesh · 1080p 60fps screen share active',
    rtt: '11.4ms',
    builders: 6,
    codec: 'Opus 48k',
    preset: 'display',
  },
  {
    id: 'ch-2',
    tag: '#wryxos-kernel',
    name: '#wryxos-kernel',
    detail: 'Rust wasm32-wasi build runner · tty1 shared',
    rtt: '14.2ms',
    builders: 4,
    codec: 'SSH/WS',
    preset: 'workbench',
  },
  {
    id: 'ch-3',
    tag: '#general',
    name: '#design-crit',
    detail: 'Figma & shader review · spatial voice lounge',
    rtt: '9.8ms',
    builders: 5,
    codec: 'PCM 24b',
    preset: 'audio',
  },
  {
    id: 'ch-4',
    tag: '#dev',
    name: '#quiet-focus',
    detail: '50/10 Pomodoro sync · low-gain ambient bus',
    rtt: '12.1ms',
    builders: 9,
    codec: 'Opus 48k',
    preset: 'studio',
  },
];

const PRINCIPLES = [
  {
    tag: '01 · PRESENCE',
    icon: <Zap className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
    title: "Voice that doesn't lag behind you.",
    body: 'Direct peer-to-peer WebRTC audio keeps conversations crisp at 11.4ms without robotic delay or drop-outs.',
  },
  {
    tag: '02 · CRAFT',
    icon: <Layers className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
    title: 'One tactile place instead of six tabs.',
    body: 'Rooms, channels, clips, and Linux shells live inside anodized glass surfaces engineered for long sessions.',
  },
  {
    tag: '03 · OWNERSHIP',
    icon: <ShieldCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
    title: 'You decide who runs the room.',
    body: 'Deterministic zone roles, end-to-end DTLS-SRTP media, and zero third-party telemetry bloat.',
  },
  {
    tag: '04 · WRYXOS',
    icon: <SquareTerminal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
    title: 'A real shell beside your chat.',
    body: 'Boot WryxOS in-browser whenever you need to compile Rust, inspect packets, or share terminal output.',
  },
];

const PRICING_FAQ = [
  {
    q: 'Does the free Scout tier expire?',
    a: 'No. Scout stays free with up to 3 active zones, P2P voice rooms, and the WryxOS sandbox.',
  },
  {
    q: 'Can we self-host WryxOS runners?',
    a: 'Yes. Command includes support for running private Linux nodes inside your own VPC or bare-metal cluster.',
  },
  {
    q: 'How low is the WebRTC voice latency?',
    a: 'Direct peer mesh routing averages 11–16ms within region with 48kHz Opus stereo and hardware-accelerated echo cancellation.',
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

const MOTION_MODES: readonly MotionSpeedMode[] = ['calm', 'normal', 'brisk'];

export function LaunchpadPage() {
  const navigate = useNavigate();
  const outletCtx = useOutletContext<GuestOutletContext | undefined>();
  const [localConfig, setLocalConfig] = useState<WorkstationConfigId>('studio');
  const [localSpeed, setLocalSpeed] = useState<MotionSpeedMode>('normal');

  const activeConfig = outletCtx?.sceneConfig ?? localConfig;
  const setConfig = outletCtx?.setSceneConfig ?? setLocalConfig;
  const motionSpeed = outletCtx?.motionSpeed ?? localSpeed;
  const setMotionSpeed = outletCtx?.setMotionSpeed ?? setLocalSpeed;

  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [squadSize, setSquadSize] = useState<SquadSizeKey>('mid');
  const [billing, setBilling] = useState<BillingInterval>('monthly');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [quickNote, setQuickNote] = useState('cargo test -p wryxos-kernel --release');

  const pageRef = useRef<HTMLElement | null>(null);
  const [channelsListRef] = useAutoAnimate<HTMLDivElement>();
  const [faqListRef] = useAutoAnimate<HTMLDivElement>();

  useScrollBatchReveal('[data-reveal]', pageRef);

  const activeCfgSpec = getWorkstationConfig(activeConfig);
  const filteredChannels =
    channelFilter === 'all'
      ? LIVE_CHANNELS
      : LIVE_CHANNELS.filter((c) => c.tag === channelFilter);

  const activeSizeCfg = SQUAD_SIZE_CONFIG[squadSize];
  const squadronPrice = billing === 'monthly' ? 9 : 7;
  const commandPrice = billing === 'monthly' ? 24 : 19;

  return (
    <main ref={pageRef} className="relative flex flex-col pb-16">
      {/* ====================================================================
       * 1. HERO (Full-bleed technical grid + 1184px 48/52 two-column composition)
       * ================================================================== */}
      <HeroSection
        configId={activeConfig}
        motionSpeed={motionSpeed}
        onStartZone={() => navigate('/login?mode=signup')}
        onExploreArsenal={() => navigate('/arsenal')}
      />

      <div className="w-full max-w-[1184px] mx-auto px-[20px] sm:px-[32px] pt-[56px] sm:pt-[72px] flex flex-col gap-20 sm:gap-28">
      {/* ====================================================================
       * 2. SMART ZONE PREVIEW & MOTION INTENSITY (20% - 40% scroll)
       * ================================================================== */}
      <section id="smart-zone-preview" data-reveal className="flex flex-col gap-6 pointer-events-auto">
        <div className="clay-surface-raised p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] type-telemetry" style={{ color: 'var(--accent-text)' }}>
                SMART ZONE PREVIEW
              </span>
              <h2 className="type-display text-[26px] sm:text-[32px]" style={{ color: 'var(--ink)' }}>
                Interactive 3D Studio Rig
              </h2>
            </div>

            {/* Working Motion Intensity Control (Calm / Normal / Brisk) */}
            <div className="flex items-center gap-3">
              <span className="text-[11px] type-telemetry inline-flex items-center gap-1.5" style={{ color: 'var(--ink-3)' }}>
                <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Motion</span>
              </span>
              <div
                className="clay-toggle-track inline-flex items-center p-1"
                role="group"
                aria-label="Motion intensity"
              >
                {MOTION_MODES.map((mode) => {
                  const active = motionSpeed === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setMotionSpeed(mode)}
                      aria-pressed={active}
                      className="relative px-3 py-1 rounded-full text-[11px] font-medium capitalize transition-colors wryx-focus"
                      style={{
                        color: active ? 'var(--thumb-ink)' : 'var(--ink-2)',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {active && (
                        <motion.span
                          layoutId="motion-speed-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                          className="clay-thumb-active absolute inset-0"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{mode}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Magic UI DockNav for 3D Camera Angles */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <DockNav
              items={WORKSTATION_CONFIGS.map((cfg) => {
                const Icon = MODE_ICONS[cfg.id];
                return {
                  id: cfg.id,
                  label: cfg.label,
                  icon: <Icon className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />,
                  active: activeConfig === cfg.id,
                  onClick: () => setConfig(cfg.id),
                };
              })}
            />
            <ScrambleBadge text={activeCfgSpec.metric} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center pt-2" style={{ borderTop: '1px solid var(--line)' }}>
            <div className="md:col-span-7 flex flex-col gap-1">
              <span className="text-[11px] type-telemetry" style={{ color: 'var(--ink-3)' }}>
                {activeCfgSpec.eyebrow}
              </span>
              <p className="type-body text-[15px]" style={{ color: 'var(--ink-2)' }}>
                {activeCfgSpec.caption}
              </p>
            </div>
            <div className="md:col-span-5 grid grid-cols-3 gap-2">
              <div className="ind-well p-3 flex flex-col">
                <span className="text-[10px] type-telemetry" style={{ color: 'var(--ink-3)' }}>RTT</span>
                <SlidingNumber value="11.4" suffix="ms" className="text-[16px] font-semibold" />
              </div>
              <div className="ind-well p-3 flex flex-col">
                <span className="text-[10px] type-telemetry" style={{ color: 'var(--ink-3)' }}>STREAM</span>
                <SlidingNumber value={60} suffix="fps" className="text-[16px] font-semibold" />
              </div>
              <div className="ind-well p-3 flex flex-col">
                <span className="text-[10px] type-telemetry" style={{ color: 'var(--ink-3)' }}>NODES</span>
                <SlidingNumber value={24} className="text-[16px] font-semibold" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
       * 3. LIVE NOW CHANNELS (40% - 60% scroll — AutoAnimate + SpotlightCard)
       * ================================================================== */}
      <section id="live-channels" data-reveal className="flex flex-col gap-6 pointer-events-auto">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] type-telemetry" style={{ color: 'var(--accent-text)' }}>
              LIVE NOW
            </span>
            <h2 className="type-display text-[28px] sm:text-[36px]" style={{ color: 'var(--ink)' }}>
              Active Squad Channels
            </h2>
          </div>

          <div className="clay-toggle-track inline-flex flex-wrap items-center gap-1 p-1" role="group" aria-label="Filter live channels">
            {(['all', '#general', '#dev', '#wryxos-kernel'] as const).map((tag) => {
              const active = channelFilter === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setChannelFilter(tag)}
                  aria-pressed={active}
                  className="relative px-3 py-1.5 rounded-full text-[11px] font-medium transition-colors wryx-focus"
                  style={{
                    color: active ? 'var(--thumb-ink)' : 'var(--ink-2)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId="channel-filter-pill"
                      transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                      className="clay-thumb-active absolute inset-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{tag === 'all' ? 'All Rooms' : tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div ref={channelsListRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredChannels.map((ch) => (
            <SpotlightCard key={ch.id} motionSpeed={motionSpeed} className="p-5 flex flex-col justify-between gap-4">
              <button
                type="button"
                onClick={() => setConfig(ch.preset)}
                className="text-left flex flex-col justify-between gap-4 h-full w-full wryx-focus rounded-lg"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] type-telemetry inline-flex items-center gap-1" style={{ color: 'var(--accent-text)' }}>
                      <Hash className="w-3 h-3" aria-hidden="true" />
                      <span>{ch.tag.replace('#', '')}</span>
                    </span>
                    <span className="text-[11px] type-telemetry" style={{ color: 'var(--accent-cobalt)' }}>
                      {ch.rtt}
                    </span>
                  </div>
                  <h3 className="type-display text-[18px]" style={{ color: 'var(--ink)' }}>
                    {ch.name}
                  </h3>
                  <p className="type-body text-[13px]" style={{ color: 'var(--ink-2)' }}>
                    {ch.detail}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 text-[11px] type-telemetry w-full" style={{ borderTop: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                  <span>{ch.builders} active</span>
                  <span>{ch.codec}</span>
                </div>
              </button>
            </SpotlightCard>
          ))}
        </div>
      </section>

      {/* ====================================================================
       * 4. LIVE SPACES CAROUSEL
       * ================================================================== */}
      <section id="live-spaces" data-reveal className="flex flex-col gap-4 pointer-events-auto">
        <AutoScrollReel
          title="Live Spaces in Motion"
          subtitle="Active squad rooms, spatial audio lounges, and WryxOS workbenches."
          items={AUTOSCROLL_SHOWCASE_ITEMS}
          motionSpeed={motionSpeed}
          onMotionSpeedChange={setMotionSpeed}
        />
      </section>

      {/* ====================================================================
       * 5. VOICE & QUICK NOTE SPLIT (Spatial Audio + Tactile Controls)
       * ================================================================== */}
      <section id="voice" data-reveal className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pointer-events-auto">
        <SpotlightCard motionSpeed={motionSpeed} className="lg:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <SectionIconChip>
                <Headphones className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </SectionIconChip>
              <div>
                <span className="text-[11px] type-telemetry block" style={{ color: 'var(--accent-text)' }}>
                  VOICE ROOMS
                </span>
                <h2 className="type-display text-[22px]" style={{ color: 'var(--ink)' }}>
                  Voice rooms &amp; Gain Control
                </h2>
              </div>
            </div>
            <ScrambleBadge text="48KHZ · OPUS" />
          </div>

          <AudioVuMeterWidget motionSpeed={motionSpeed} />
          <WebRtcLatencyWidget compact />
        </SpotlightCard>

        <SpotlightCard motionSpeed={motionSpeed} className="lg:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] type-telemetry block" style={{ color: 'var(--accent-text)' }}>
                QUICK NOTE
              </span>
              <h2 className="type-display text-[22px]" style={{ color: 'var(--ink)' }}>
                Quick Note &amp; Snippets
              </h2>
            </div>
            <span className="text-[11px] type-telemetry" style={{ color: 'var(--ink-3)' }}>
              LOCAL SYNC
            </span>
          </div>

          <label className="flex flex-col gap-2">
            <span className="text-[11px] type-telemetry" style={{ color: 'var(--ink-3)' }}>
              Pinned room command
            </span>
            <textarea
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              rows={3}
              className="auth-input w-full p-3.5 text-[13px] resize-none"
              style={{ fontFamily: 'var(--font-mono)' }}
            />
          </label>

          <ShortcutDeckWidget />
        </SpotlightCard>
      </section>

      {/* ====================================================================
       * 6. WRYXOS LINUX SHELL (60% - 80% scroll — BorderBeam + Compiler)
       * ================================================================== */}
      <section id="wryxos" data-reveal className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pointer-events-auto">
        <div className="lg:col-span-5 flex flex-col gap-4">
          <span className="text-[11px] type-telemetry" style={{ color: 'var(--accent-text)' }}>
            WRYXOS SHELL
          </span>
          <h2 className="type-display text-[30px] sm:text-[38px] leading-[1.08]" style={{ color: 'var(--ink)' }}>
            A Linux shell right inside your zone.
          </h2>
          <p className="type-body text-[15px]" style={{ color: 'var(--ink-2)' }}>
            Spin up an isolated WryxOS shell with Rust, C++, Go, and network telemetry tools.
            Share tty1 live with your squad without leaving the browser.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigate('/login?mode=signup')}
              className="clay-surface-graphite px-5 py-2.5 text-[13px] font-medium inline-flex items-center gap-2 wryx-focus"
            >
              <SquareTerminal className="w-4 h-4" aria-hidden="true" />
              <span>Boot WryxOS Sandbox</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7">
          <RustCompilerWidget />
        </div>
      </section>

      {/* ====================================================================
       * 7. PRINCIPLES GRID (80% - 100% scroll)
       * ================================================================== */}
      <section id="principles" data-reveal className="flex flex-col gap-6 pointer-events-auto">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] type-telemetry" style={{ color: 'var(--accent-text)' }}>
            PRINCIPLES
          </span>
          <h2 className="type-display text-[28px] sm:text-[36px]" style={{ color: 'var(--ink)' }}>
            Why we built it this way.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PRINCIPLES.map((item) => (
            <SpotlightCard key={item.tag} motionSpeed={motionSpeed} className="p-6 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] type-telemetry" style={{ color: 'var(--accent-text)' }}>
                  {item.tag}
                </span>
                <SectionIconChip>{item.icon}</SectionIconChip>
              </div>
              <h3 className="type-display text-[19px] leading-snug" style={{ color: 'var(--ink)' }}>
                {item.title}
              </h3>
              <p className="type-body text-[14px]" style={{ color: 'var(--ink-2)' }}>
                {item.body}
              </p>
            </SpotlightCard>
          ))}
        </div>
      </section>

      {/* ====================================================================
       * 8. SMART TIER MATCHER & PRICING
       * ================================================================== */}
      <section id="pricing" data-reveal className="clay-surface-raised p-6 sm:p-10 flex flex-col gap-8 pointer-events-auto">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] type-telemetry" style={{ color: 'var(--accent-text)' }}>
              07 · TRANSPARENT TIERS
            </span>
            <h2 className="type-display text-[26px] sm:text-[32px]" style={{ color: 'var(--ink)' }}>
              Smart Tier Matcher
            </h2>
            <p className="type-body text-[14px]" style={{ color: 'var(--ink-2)' }}>
              {activeSizeCfg.msg}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="clay-toggle-track inline-flex p-1" role="group" aria-label="Squad size">
              {(Object.keys(SQUAD_SIZE_CONFIG) as SquadSizeKey[]).map((key) => {
                const active = squadSize === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSquadSize(key)}
                    aria-pressed={active}
                    className="relative px-3 py-1.5 rounded-full text-[12px] font-medium wryx-focus"
                    style={{
                      color: active ? 'var(--thumb-ink)' : 'var(--ink-2)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="tier-size-pill"
                        transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                        className="clay-thumb-active absolute inset-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{SQUAD_SIZE_CONFIG[key].label}</span>
                  </button>
                );
              })}
            </div>

            <div className="clay-toggle-track inline-flex p-1" role="group" aria-label="Billing interval">
              {(['monthly', 'annual'] as BillingInterval[]).map((iv) => {
                const active = billing === iv;
                return (
                  <button
                    key={iv}
                    type="button"
                    onClick={() => setBilling(iv)}
                    aria-pressed={active}
                    className="relative px-3 py-1.5 rounded-full text-[12px] font-medium capitalize wryx-focus"
                    style={{
                      color: active ? 'var(--thumb-ink)' : 'var(--ink-2)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="tier-billing-pill"
                        transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                        className="clay-thumb-active absolute inset-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{iv}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              key: 'scout' as const,
              name: 'Scout',
              price: 0,
              unit: 'forever',
              desc: 'Up to 3 active zones, P2P voice, and WryxOS browser sandbox.',
              highlighted: activeSizeCfg.tierId === 'scout',
            },
            {
              key: 'squadron' as const,
              name: 'Squadron',
              price: squadronPrice,
              unit: '/ member / mo',
              desc: 'Unlimited zones, 1080p 60fps screen shares, and persistent replays.',
              highlighted: activeSizeCfg.tierId === 'squadron',
            },
            {
              key: 'command' as const,
              name: 'Command',
              price: commandPrice,
              unit: '/ member / mo',
              desc: 'Self-hosted Linux runners, custom TURN relays, and audit logs.',
              highlighted: activeSizeCfg.tierId === 'command',
            },
          ].map((tier) => {
            const Icon = TIER_ICONS[tier.key];
            return (
              <div
                key={tier.key}
                className="relative ind-well p-6 flex flex-col justify-between gap-5 overflow-hidden"
                style={{
                  borderColor: tier.highlighted ? 'var(--accent-fill)' : 'var(--line)',
                }}
              >
                {tier.highlighted && <BorderBeam durationSec={9} />}
                <div className="relative z-10 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>
                      <Icon className="w-4 h-4" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                      <span>{tier.name}</span>
                    </span>
                    {tier.highlighted && <ScrambleBadge text="RECOMMENDED" />}
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="type-display text-[34px]" style={{ color: 'var(--ink)' }}>
                      $<SlidingNumber value={tier.price} />
                    </span>
                    <span className="text-[12px] type-telemetry" style={{ color: 'var(--ink-3)' }}>
                      {tier.unit}
                    </span>
                  </div>
                  <p className="type-body text-[14px]" style={{ color: 'var(--ink-2)' }}>
                    {tier.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/login?mode=signup')}
                  className={`${tier.highlighted ? 'clay-surface-lime' : 'clay-surface-raised'} relative z-10 w-full py-2.5 rounded-full text-[13px] font-semibold wryx-focus`}
                  style={{ borderRadius: 'var(--r-chip)' }}
                >
                  Select {tier.name}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* ====================================================================
       * 9. FAQ (AutoAnimate Accordion)
       * ================================================================== */}
      <section id="faq" data-reveal className="flex flex-col gap-5 pointer-events-auto">
        <div className="flex items-center gap-2.5">
          <CircleHelp className="w-5 h-5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
          <h2 className="type-display text-[26px] sm:text-[32px]" style={{ color: 'var(--ink)' }}>
            FAQ
          </h2>
        </div>

        <div ref={faqListRef} className="flex flex-col gap-3">
          {PRICING_FAQ.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="clay-surface-raised overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left wryx-focus"
                >
                  <span className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--ink-3)' }}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 pt-1 text-[14px] type-body" style={{ color: 'var(--ink-2)' }}>
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ====================================================================
       * 10. BOTTOM CTA
       * ================================================================== */}
      <section id="cta" data-reveal className="clay-surface-raised p-8 sm:p-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 pointer-events-auto">
        <div className="flex flex-col gap-2 max-w-xl">
          <span className="text-[11px] type-telemetry" style={{ color: 'var(--accent-text)' }}>
            READY FOR LAUNCH
          </span>
          <h2 className="type-display text-[28px] sm:text-[38px] leading-tight" style={{ color: 'var(--ink)' }}>
            Ready to spin up your zone?
          </h2>
        </div>
        <ShimmerButton onClick={() => navigate('/login?mode=signup')} cursorLabel="Join">
          <span>Start Your Zone</span>
          <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
        </ShimmerButton>
      </section>
      </div>

      <AutoScrollControl />
    </main>
  );
}
