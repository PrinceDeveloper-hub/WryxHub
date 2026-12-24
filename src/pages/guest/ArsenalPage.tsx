import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import {
  AUTOSCROLL_SHOWCASE_ITEMS,
  type BillingInterval,
  SQUAD_SIZE_CONFIG,
  type SquadSizeKey,
} from '../../data/guestData';
import { AutoScrollReel } from '../../components/guest/AutoScrollReel';
import { TiltClayCard, useScrollBatchReveal } from '../../components/guest/ClayMotion';

const FAQ = [
  { q: 'Can we start free and upgrade later?', a: 'Yes. Move from Scout to Squadron whenever your team outgrows 3 zones.' },
  { q: 'Are annual plans discounted?', a: 'Annual billing reduces Squadron to $7/member/mo and Command to $19/member/mo.' },
  { q: 'Do you support self-hosted runners?', a: 'Yes, on the Command tier inside your own VPC.' },
];

export function ArsenalPage() {
  const navigate = useNavigate();
  const [squadSize, setSquadSize] = useState<SquadSizeKey>('mid');
  const [billing, setBilling] = useState<BillingInterval>('monthly');
  const pageRef = useRef<HTMLElement | null>(null);
  useScrollBatchReveal('[data-reveal]', pageRef);

  const activeConfig = SQUAD_SIZE_CONFIG[squadSize];
  const squadronPrice = billing === 'monthly' ? '$9' : '$7';
  const commandPrice = billing === 'monthly' ? '$24' : '$19';

  return (
    <main ref={pageRef} className="flex flex-col gap-16 py-12">
      <section className="max-w-2xl flex flex-col gap-4">
        <h1 className="text-[36px] sm:text-[52px] font-semibold leading-[1.06] tracking-tight" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
          Tools that stay in one workspace.
        </h1>
        <p className="text-[17px] leading-relaxed" style={{ color: 'var(--ink-2)' }}>
          Screen shares, drop-in voice, and WryxOS developer shells without bouncing across apps.
        </p>
      </section>

      {/* Pricing & Smart Tier Matcher */}
      <section className="clay-surface-raised wryx-dot-pattern p-6 sm:p-10 flex flex-col gap-7">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-[26px] font-semibold" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
              Smart Tier Matcher
            </h2>
            <p className="text-[14px]" style={{ color: 'var(--ink-2)' }}>{activeConfig.msg}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="clay-surface-sunken inline-flex p-1 rounded-full" role="group" aria-label="Squad size">
              {(Object.keys(SQUAD_SIZE_CONFIG) as SquadSizeKey[]).map((key) => {
                const active = squadSize === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSquadSize(key)}
                    aria-pressed={active}
                    className={`${active ? 'clay-surface-graphite' : ''} px-3 py-1.5 rounded-full text-[12px] font-medium wryx-focus`}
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
            <div className="clay-surface-sunken inline-flex p-1 rounded-full" role="group" aria-label="Billing interval">
              {(['monthly', 'annual'] as BillingInterval[]).map((iv) => {
                const active = billing === iv;
                return (
                  <button
                    key={iv}
                    type="button"
                    onClick={() => setBilling(iv)}
                    aria-pressed={active}
                    className={`${active ? 'clay-surface-lime' : ''} px-3 py-1.5 rounded-full text-[12px] font-medium wryx-focus`}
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
            { id: 'scout', name: 'Scout', price: '$0', unit: '/ month', badge: 'Free', features: ['Up to 3 active Zones', '720p screen share', 'WryxOS sandbox'], cta: 'Start Free', to: '/login?mode=signup&plan=Scout' },
            { id: 'squadron', name: 'Squadron', price: squadronPrice, unit: '/ member / mo', badge: 'Recommended', features: ['Unlimited Zones', '1080p 60fps + Replay Vault', '12 WryxOS compilers'], cta: 'Upgrade to Squadron', to: '/login?mode=signup&plan=Squadron' },
            { id: 'command', name: 'Command', price: commandPrice, unit: '/ member / mo', badge: 'Enterprise', features: ['Dedicated voice mesh', 'Audit logs & SAML SSO', 'Custom runner images'], cta: 'Deploy Command', to: '/signal?topic=enterprise' },
          ].map((tier) => {
            const isSquadron = tier.id === 'squadron';
            const highlighted = activeConfig.tierId === tier.id;
            return (
              <div key={tier.id} data-reveal className="h-full">
                <TiltClayCard
                  variant={isSquadron ? 'lime' : 'raised'}
                  tiltMax={6}
                  className="p-7 h-full flex flex-col justify-between gap-6"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[22px] font-semibold" style={{ color: isSquadron ? 'var(--on-accent)' : 'var(--ink)', fontFamily: 'var(--font-display)' }}>{tier.name}</h3>
                      <span
                        className="text-[11px] uppercase px-2.5 py-1 rounded-full"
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
                    <div className="flex items-baseline gap-1">
                      <span className="text-[44px] font-semibold tabular-nums" style={{ color: isSquadron ? 'var(--on-accent)' : 'var(--ink)', fontFamily: 'var(--font-display)' }}>{tier.price}</span>
                      <span className="text-[13px]" style={{ color: isSquadron ? 'rgba(14,18,4,0.72)' : 'var(--ink-3)' }}>{tier.unit}</span>
                    </div>
                    <ul className="flex flex-col gap-2.5">
                      {tier.features.map((f) => (
                        <li key={f} className="flex items-center gap-2 text-[14px]" style={{ color: isSquadron ? 'var(--on-accent)' : 'var(--ink-2)' }}>
                          <Check className="w-4 h-4 shrink-0" style={{ color: isSquadron ? 'var(--on-accent)' : 'var(--accent-text)' }} />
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

        <div className="relative z-10 pt-5 grid grid-cols-1 md:grid-cols-3 gap-5" style={{ borderTop: '1px solid var(--line)' }}>
          {FAQ.map((f) => (
            <div key={f.q} className="clay-surface-sunken p-4 flex flex-col gap-1.5">
              <span className="text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>{f.q}</span>
              <p className="text-[13px]" style={{ color: 'var(--ink-2)' }}>{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <AutoScrollReel
        title="Inside the Arsenal"
        subtitle="Sample modules across Scout, Squadron, and Command tiers."
        items={AUTOSCROLL_SHOWCASE_ITEMS}
        initialDirection="right"
        initialSpeed="slow"
      />
    </main>
  );
}
