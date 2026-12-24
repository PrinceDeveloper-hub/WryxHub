import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Globe, Mail, Send, ShieldCheck } from 'lucide-react';
import { SIGNAL_ROUTES, type SignalTopicKey } from '../../data/guestData';
import { MagneticButton, TiltClayCard } from '../../components/guest/ClayMotion';

export function SignalPage() {
  const [params, setParams] = useSearchParams();
  const initialTopic = (params.get('topic') as SignalTopicKey) || 'onboarding';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState<SignalTopicKey>(
    initialTopic in SIGNAL_ROUTES ? initialTopic : 'onboarding'
  );
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedRelay, setCopiedRelay] = useState<string | null>(null);

  useEffect(() => {
    const fromUrl = params.get('topic') as SignalTopicKey | null;
    if (fromUrl && fromUrl in SIGNAL_ROUTES) setTopic(fromUrl);
  }, [params]);

  const routeInfo = SIGNAL_ROUTES[topic];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const tn = name.trim();
    const te = email.trim();
    const tm = message.trim();
    if (!tn || !te || !tm) {
      setErrorMsg('Please fill out your name, email address, and message.');
      setSubmitted(false);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(te)) {
      setErrorMsg('Please enter a valid email address.');
      setSubmitted(false);
      return;
    }
    setErrorMsg('');
    setSubmitted(true);
    setMessage('');
  };

  const handleCopy = async (addr: string) => {
    try { await navigator.clipboard.writeText(addr); } catch { /* ignore */ }
    setCopiedRelay(addr);
    setTimeout(() => setCopiedRelay(null), 2000);
  };

  return (
    <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start py-12">
      <section aria-labelledby="signal-heading" className="lg:col-span-7">
        <TiltClayCard tiltMax={2} className="p-7 sm:p-9 flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h1 id="signal-heading" className="text-[32px] sm:text-[42px] font-semibold tracking-tight" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
              Open a Signal
            </h1>
            <p className="text-[15px]" style={{ color: 'var(--ink-2)' }}>
              A real person on our team reads every note. Pick a topic below to route it cleanly.
            </p>
          </div>

          <div className="clay-surface-sunken p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="clay-surface-lime w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0" style={{ fontFamily: 'var(--font-mono)' }}>
                WR
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-[14px] font-semibold truncate" style={{ color: 'var(--ink)' }}>{routeInfo.name}</span>
                <span className="text-[12px] truncate" style={{ color: 'var(--ink-3)' }}>{routeInfo.sla}</span>
              </div>
            </div>
            <span className="clay-surface-lime text-[11px] uppercase px-2.5 py-1 rounded-full shrink-0 font-semibold" style={{ fontFamily: 'var(--font-mono)' }}>
              Human
            </span>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sig-name" className="text-[13px] font-medium" style={{ color: 'var(--ink)' }}>Your Name</label>
                <input
                  id="sig-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Name"
                  className="clay-surface-sunken w-full h-11 px-4 text-[14px] wryx-focus"
                  style={{ color: 'var(--ink)' }}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sig-email" className="text-[13px] font-medium" style={{ color: 'var(--ink)' }}>Email Address</label>
                <input
                  id="sig-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@wryxhub.gg"
                  className="clay-surface-sunken w-full h-11 px-4 text-[14px] wryx-focus"
                  style={{ color: 'var(--ink)' }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sig-topic" className="text-[13px] font-medium" style={{ color: 'var(--ink)' }}>Signal Channel</label>
              <select
                id="sig-topic"
                value={topic}
                onChange={(e) => {
                  const next = e.target.value as SignalTopicKey;
                  setTopic(next);
                  setParams(next === 'onboarding' ? {} : { topic: next }, { replace: true });
                }}
                className="clay-surface-sunken w-full h-11 px-4 text-[14px] wryx-focus"
                style={{ color: 'var(--ink)' }}
              >
                {(Object.keys(SIGNAL_ROUTES) as SignalTopicKey[]).map((key) => (
                  <option key={key} value={key} style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)' }}>
                    {SIGNAL_ROUTES[key].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sig-message" className="text-[13px] font-medium" style={{ color: 'var(--ink)' }}>Message</label>
              <textarea
                id="sig-message"
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your squad or technical question..."
                className="clay-surface-sunken w-full p-4 text-[14px] wryx-focus"
                style={{ color: 'var(--ink)' }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {errorMsg && <span role="alert" className="text-[13px] text-red-600 dark:text-red-400">{errorMsg}</span>}
              {submitted && !errorMsg && (
                <span role="status" className="text-[13px]" style={{ color: 'var(--accent-text)' }}>
                  Message queued for {routeInfo.name.replace('Routed to ', '')} (demo form).
                </span>
              )}
              <MagneticButton
                type="submit"
                variant="lime"
                cursorLabel="Send"
                className="ml-auto h-11 px-6 text-[14px] font-semibold inline-flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>Send Signal</span>
              </MagneticButton>
            </div>
          </form>
        </TiltClayCard>
      </section>

      <aside className="lg:col-span-5 flex flex-col gap-5">
        <TiltClayCard tiltMax={4} className="p-7 flex flex-col gap-3.5">
          <h2 className="text-[20px] font-semibold" style={{ color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>Direct Relays</h2>
          <button
            type="button"
            data-cursor="Copy"
            onClick={() => handleCopy('hq@wryxhub.gg')}
            className="clay-surface-sunken p-4 flex items-center gap-3 text-left wryx-focus"
          >
            <Mail className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
            <div className="flex flex-col">
              <span className="text-[14px] font-medium" style={{ color: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>hq@wryxhub.gg</span>
              <span className="text-[12px]" style={{ color: 'var(--ink-3)' }}>{copiedRelay === 'hq@wryxhub.gg' ? 'Copied' : 'General inquiries'}</span>
            </div>
          </button>
          <button
            type="button"
            data-cursor="Copy"
            onClick={() => handleCopy('secops@wryxhub.gg')}
            className="clay-surface-sunken p-4 flex items-center gap-3 text-left wryx-focus"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
            <div className="flex flex-col">
              <span className="text-[14px] font-medium" style={{ color: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>secops@wryxhub.gg</span>
              <span className="text-[12px]" style={{ color: 'var(--ink-3)' }}>{copiedRelay === 'secops@wryxhub.gg' ? 'Copied' : 'Security reports'}</span>
            </div>
          </button>
          <div className="clay-surface-sunken p-4 flex items-center gap-3">
            <Globe className="w-4 h-4 shrink-0" style={{ color: 'var(--ink-2)' }} />
            <div className="flex flex-col">
              <span className="text-[14px] font-medium" style={{ color: 'var(--ink)' }}>Bengaluru · San Francisco · Berlin</span>
              <span className="text-[12px]" style={{ color: 'var(--ink-3)' }}>Edge relay locations</span>
            </div>
          </div>
        </TiltClayCard>
      </aside>
    </main>
  );
}
