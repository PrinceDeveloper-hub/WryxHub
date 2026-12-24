import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { History, ScrollText } from 'lucide-react';
import { AUTOSCROLL_SHOWCASE_ITEMS, TEAM_HUMANS } from '../../data/guestData';
import { AutoScrollReel } from '../../components/guest/AutoScrollReel';
import {
  MagneticButton,
  SectionIconChip,
  TiltClayCard,
  useScrollBatchReveal,
} from '../../components/guest/ClayMotion';

const CHANGELOG_ITEMS = [
  { date: '2026-12-24', note: 'Restored tactile 3D claymorphism across guest pages, upgraded the persistent 6-layer Three.js background, and removed Google Fonts.' },
  { date: '2026-12-22', note: 'Added streams & replays library routes and restored sidebar navigation entry.' },
  { date: '2026-12-20', note: 'Hardened WebRTC payload decoding and cleaned Jamendo track guards.' },
];

export function ManifestoPage() {
  const navigate = useNavigate();
  const [changelogRef] = useAutoAnimate<HTMLUListElement>();
  const pageRef = useRef<HTMLElement | null>(null);

  useScrollBatchReveal('[data-reveal]', pageRef);

  return (
    <main ref={pageRef} className="flex flex-col gap-16 py-12">
      <section className="max-w-2xl flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <SectionIconChip>
            <ScrollText className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </SectionIconChip>
          <span
            className="clay-surface-sunken px-3.5 py-1.5 rounded-full text-[12px] uppercase tracking-wider"
            style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}
          >
            Bengaluru &amp; SF · Built by humans
          </span>
        </div>
        <h1 className="text-[36px] sm:text-[52px] font-semibold leading-[1.06] tracking-tight" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
          Built by friends tired of alt-tabbing between six apps.
        </h1>
        <p className="text-[17px] leading-relaxed" style={{ color: 'var(--ink-2)' }}>
          We started WryxHub during a late-night build when voice lagged, screen sharing froze, and
          our terminal lived in another window. Software should stay plain, quick, and out of your
          way.
        </p>
      </section>

      {/* Changelog with History icon chip */}
      <TiltClayCard tiltMax={2} className="p-7 sm:p-8 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <SectionIconChip>
              <History className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </SectionIconChip>
            <h2 className="text-[24px] font-semibold" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
              Changelog
            </h2>
          </div>
          <span
            className="clay-surface-sunken px-3 py-1 rounded-full text-[12px]"
            style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}
          >
            Last updated: 2026-12-24
          </span>
        </div>
        <ul ref={changelogRef} className="flex flex-col gap-3">
          {CHANGELOG_ITEMS.map((entry) => (
            <li
              key={entry.date}
              className="clay-surface-sunken p-4 flex flex-col sm:flex-row sm:items-baseline gap-2.5"
              style={{ borderRadius: '18px' }}
            >
              <span className="text-[12px] shrink-0 font-medium" style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}>
                {entry.date}
              </span>
              <span className="text-[14px]" style={{ color: 'var(--ink-2)' }}>{entry.note}</span>
            </li>
          ))}
        </ul>
      </TiltClayCard>

      <AutoScrollReel
        title="Inside the workspace"
        subtitle="Sample views of the workshop surfaces. Click a card to inspect."
        items={AUTOSCROLL_SHOWCASE_ITEMS}
        initialDirection="left"
        initialSpeed="slow"
      />

      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[26px] font-semibold" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
            The team behind WryxHub
          </h2>
          <MagneticButton
            variant="lime"
            cursorLabel="Send"
            onClick={() => navigate('/signal')}
            className="h-10 px-5 text-[13px] font-semibold"
          >
            Say hi
          </MagneticButton>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {TEAM_HUMANS.map((human, idx) => (
            <div key={human.name} data-reveal className="h-full">
              <TiltClayCard tiltMax={6} className="p-6 h-full">
                <div className="flex items-start gap-3.5">
                  <span
                    className="w-11 h-11 rounded-full flex items-center justify-center text-[13px] font-bold shrink-0"
                    style={{
                      backgroundImage:
                        idx === 0
                          ? 'var(--clay-bg-lime)'
                          : idx === 1
                          ? 'var(--clay-bg-graphite)'
                          : 'linear-gradient(155deg, #4f8800, #3E6F00)',
                      color: idx === 0 ? '#0E1204' : '#FBFAF7',
                      boxShadow: 'inset 0 2px 2px rgba(255,255,255,0.4), 0 6px 14px -4px rgba(0,0,0,0.4)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {human.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-[16px] font-semibold" style={{ color: 'var(--ink)' }}>{human.name}</h3>
                    <span className="text-[12px]" style={{ color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}>{human.role}</span>
                    <p className="text-[13px] leading-relaxed" style={{ color: 'var(--ink-2)' }}>{human.quote}</p>
                  </div>
                </div>
              </TiltClayCard>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
