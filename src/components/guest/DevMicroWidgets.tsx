import { useEffect, useRef, useState } from 'react';
import { animate } from 'animejs';
import { Activity, Mic, MicOff, Terminal } from 'lucide-react';
import type { MotionSpeedMode } from '../../three';
import { BorderBeam, SlidingNumber, TactileDial } from './PrecisionWidgets';

/**
 * Live-simulated WebRTC latency waveform widget (`11.4ms • Tokyo <-> SF`).
 * Uses Anime.js for SVG path & signal pulse animations.
 */
export function WebRtcLatencyWidget({ compact = false }: { compact?: boolean }) {
  const [rtt, setRtt] = useState('11.4');
  const [jitter, setJitter] = useState('0.8');
  const wavePathRef = useRef<SVGPathElement | null>(null);
  const pulseRef = useRef<SVGCircleElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const nextRtt = (10.8 + Math.random() * 1.4).toFixed(1);
      const nextJit = (0.5 + Math.random() * 0.6).toFixed(1);
      setRtt(nextRtt);
      setJitter(nextJit);
    }, 2200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const anims: ReturnType<typeof animate>[] = [];
    if (wavePathRef.current) {
      const len = wavePathRef.current.getTotalLength();
      wavePathRef.current.style.strokeDasharray = String(len);
      anims.push(
        animate(wavePathRef.current, {
          strokeDashoffset: [len, 0],
          duration: 1800,
          loop: true,
          ease: 'inOutSine',
        })
      );
    }
    if (pulseRef.current) {
      anims.push(
        animate(pulseRef.current, {
          scale: [1, 1.9],
          opacity: [0.9, 0],
          duration: 1400,
          loop: true,
          ease: 'outQuad',
        })
      );
    }
    return () => anims.forEach((a) => a.pause());
  }, []);

  return (
    <div className="ind-well p-3.5 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className="shrink-0">
            <circle ref={pulseRef} cx="6" cy="6" r="3" fill="var(--status-live)" style={{ transformOrigin: '6px 6px' }} />
            <circle cx="6" cy="6" r="3" fill="var(--status-live)" />
          </svg>
          <span className="text-[11px] font-medium truncate type-telemetry" style={{ color: 'var(--ink-2)' }}>
            Tokyo ↔ SF · Opus 48kHz
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 text-[12px] font-semibold" style={{ color: 'var(--accent-text)' }}>
          <Activity className="w-3.5 h-3.5" aria-hidden="true" />
          <SlidingNumber value={rtt} suffix="ms" />
        </div>
      </div>

      <svg viewBox="0 0 240 42" className="w-full h-10 overflow-visible" aria-hidden="true">
        <line x1="0" y1="21" x2="240" y2="21" stroke="var(--line)" strokeDasharray="3 3" />
        <path
          ref={wavePathRef}
          d="M0 21 Q 20 8, 40 21 T 80 21 T 120 12 T 160 28 T 200 18 T 240 21"
          fill="none"
          stroke="var(--accent-cobalt)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>

      {!compact && (
        <div className="flex items-center justify-between text-[10px] type-telemetry" style={{ color: 'var(--ink-3)' }}>
          <span>Jitter {jitter}ms</span>
          <span>Loss 0.00%</span>
          <span>DTLS-SRTP</span>
        </div>
      )}
    </div>
  );
}

/**
 * Interactive Audio VU Meter + Tactile Rotary Dial + Push-to-Talk Keycap.
 * Uses Anime.js for VU equalizer bars and React Spring for the gain dial.
 */
export function AudioVuMeterWidget({ motionSpeed = 'normal' }: { motionSpeed?: MotionSpeedMode }) {
  const [gain, setGain] = useState(70);
  const [pttActive, setPttActive] = useState(true);
  const barsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = barsRef.current;
    if (!el || !pttActive) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const bars = Array.from(el.querySelectorAll<HTMLElement>('[data-vu-bar]'));
    const anims = bars.map((bar, idx) =>
      animate(bar, {
        scaleY: [0.2, (gain / 100) * (0.65 + (idx % 3) * 0.14), 0.25],
        duration: 420 + (idx % 5) * 90,
        delay: idx * 45,
        loop: true,
        ease: 'inOutSine',
      })
    );
    return () => anims.forEach((a) => a.pause());
  }, [gain, pttActive]);

  return (
    <div className="ind-well p-4 flex items-center justify-between gap-4">
      <div className="flex flex-col gap-2.5 flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className="text-[11px] type-telemetry" style={{ color: 'var(--ink-2)' }}>
            Voice Bus · 24-bit
          </span>
          <button
            type="button"
            onClick={() => setPttActive((p) => !p)}
            className="px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 text-[11px] font-medium transition-transform active:translate-y-[1px] wryx-focus"
            style={{
              backgroundColor: pttActive ? 'var(--accent-orange-soft)' : 'var(--surface)',
              border: '1px solid var(--line-strong)',
              color: pttActive ? 'var(--accent-text)' : 'var(--ink-3)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            {pttActive ? <Mic className="w-3 h-3" aria-hidden="true" /> : <MicOff className="w-3 h-3" aria-hidden="true" />}
            <span>⌥Space {pttActive ? 'TX' : 'MUTE'}</span>
          </button>
        </div>

        <div ref={barsRef} className="flex items-end gap-1 h-8" aria-hidden="true">
          {Array.from({ length: 18 }).map((_, i) => {
            const isPeak = i > 13;
            return (
              <span
                key={i}
                data-vu-bar
                className="flex-1 h-full rounded-[2px] origin-bottom transition-opacity"
                style={{
                  opacity: pttActive ? 1 : 0.25,
                  backgroundColor: isPeak ? 'var(--accent-fill)' : 'var(--accent-cobalt)',
                  transform: `scaleY(${pttActive ? 0.45 : 0.15})`,
                }}
              />
            );
          })}
        </div>
      </div>

      <TactileDial value={gain} onChange={setGain} label="GAIN" motionSpeed={motionSpeed} />
    </div>
  );
}

type TerminalTabKey = 'cargo' | 'net' | 'uname';

const TERMINAL_TABS: Record<TerminalTabKey, { label: string; lines: string[] }> = {
  cargo: {
    label: 'tty1 · cargo',
    lines: [
      '$ cargo build --release --target wasm32-wasi',
      '   Compiling wryxos-kernel v0.9.4 (/workspace/kernel)',
      '   Compiling wryx-webrtc-mux v0.4.2',
      '    Finished `release` profile [optimized] in 1.42s',
      '✓ binary: 412 KB · 0 warnings · ready on tty1',
    ],
  },
  net: {
    label: 'net · sniffer',
    lines: [
      '$ wryx-net --probe sf-tokyo --codec opus',
      '  [00:01] DTLS-SRTP handshake verified (11.4ms RTT)',
      '  [00:02] SFU mesh route: direct P2P preferred',
      '  [00:03] Jitter: 0.7ms · Packet loss: 0.00%',
      '✓ stream locked at 48kHz stereo · 128 kbps',
    ],
  },
  uname: {
    label: 'sys · uname',
    lines: [
      '$ uname -a && wryxos-ctl status',
      '  Linux wryxos-node 6.12.4-wryx #1 SMP PREEMPT_DYNAMIC',
      '  Runtime: wasm32-wasi + WebRTC SFU bridge',
      '  Active sandboxes: 4 isolated namespaces',
      '✓ all subsystems nominal · uptime 14d 06h',
    ],
  },
};

/**
 * Live simulated bash/Rust compiler telemetry card with interactive tabs & Magic UI BorderBeam.
 */
export function RustCompilerWidget() {
  const [tab, setTab] = useState<TerminalTabKey>('cargo');
  const [step, setStep] = useState(4);
  const lines = TERMINAL_TABS[tab].lines;

  useEffect(() => {
    setStep(1);
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % lines.length);
    }, 1500);
    return () => window.clearInterval(id);
  }, [tab, lines.length]);

  return (
    <div className="clay-surface-raised relative p-5 flex flex-col gap-3 overflow-hidden">
      <BorderBeam durationSec={8} />
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5" style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Terminal tabs">
          <Terminal className="w-4 h-4 mr-1" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
          {(Object.keys(TERMINAL_TABS) as TerminalTabKey[]).map((key) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(key)}
                className="px-2.5 py-1 rounded text-[11px] type-telemetry transition-colors wryx-focus"
                style={{
                  backgroundColor: active ? 'var(--accent-fill)' : 'var(--surface-2)',
                  color: active ? 'var(--on-accent)' : 'var(--ink-2)',
                  border: '1px solid var(--line)',
                }}
              >
                {TERMINAL_TABS[key].label}
              </button>
            );
          })}
        </div>
        <span className="text-[10px] type-telemetry px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--surface-2)', color: 'var(--ink-3)' }}>
          ⌃` Shell
        </span>
      </div>

      <div
        className="ind-well p-3.5 text-[12px] leading-relaxed overflow-x-auto"
        style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink-2)' }}
      >
        {lines.map((line, i) => {
          const active = i <= step;
          const isSuccess = line.startsWith('✓');
          const isCmd = line.startsWith('$');
          return (
            <div
              key={line}
              className="transition-opacity duration-300 whitespace-pre"
              style={{
                opacity: active ? 1 : 0.32,
                color: isSuccess ? 'var(--accent-text)' : isCmd ? 'var(--ink)' : 'var(--ink-2)',
              }}
            >
              {line}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Tactile mechanical keycap shortcut deck (`⌘K`, `⌥ Space`, `⌃\``) with Anime.js entrance pulse.
 */
export function ShortcutDeckWidget() {
  const deckRef = useRef<HTMLDivElement | null>(null);
  const keys = [
    { combo: '⌘ K', label: 'Command Palette' },
    { combo: '⌥ Space', label: 'Push-to-Talk' },
    { combo: '⌃ `', label: 'WryxOS Shell' },
  ];

  useEffect(() => {
    const el = deckRef.current;
    if (!el) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const items = Array.from(el.querySelectorAll<HTMLElement>('[data-keycap]'));
    const anims = items.map((item, i) =>
      animate(item, {
        translateY: [6, 0],
        opacity: [0.4, 1],
        duration: 520,
        delay: i * 90,
        ease: 'outBack',
      })
    );
    return () => {
      anims.forEach((a) => a.pause());
    };
  }, []);

  return (
    <div ref={deckRef} className="flex flex-wrap items-center gap-2 pointer-events-auto">
      {keys.map((k) => (
        <span
          key={k.combo}
          data-keycap
          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-[11px] transition-transform active:translate-y-[1px]"
          style={{
            backgroundColor: 'var(--surface-2)',
            border: '1px solid var(--line)',
            boxShadow: 'inset 0 -1px 0 var(--line-strong)',
            color: 'var(--ink-2)',
            fontFamily: 'var(--font-mono)',
          }}
        >
          <kbd className="font-semibold" style={{ color: 'var(--ink)' }}>{k.combo}</kbd>
          <span style={{ color: 'var(--ink-3)' }}>{k.label}</span>
        </span>
      ))}
    </div>
  );
}
