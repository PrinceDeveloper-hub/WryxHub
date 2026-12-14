import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SIGNAL_ROUTES, type SignalTopicKey } from '../../data/guestData';
import { Tilt3D } from '../../components/guest/Tilt3D';
import { AvatarBadge } from '../../components/guest/AvatarBadge';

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
    if (fromUrl && fromUrl in SIGNAL_ROUTES) {
      setTopic(fromUrl);
    }
  }, [params]);

  const routeInfo = SIGNAL_ROUTES[topic];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMsg = message.trim();

    if (!trimmedName || !trimmedEmail || !trimmedMsg) {
      setErrorMsg('Please fill out your name, email address, and message.');
      setSubmitted(false);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      setSubmitted(false);
      return;
    }

    setErrorMsg('');
    setSubmitted(true);
    setMessage('');
  };

  const handleCopyRelay = async (emailAddr: string) => {
    try {
      await navigator.clipboard.writeText(emailAddr);
    } catch {
      // Clipboard can be blocked; still show the confirmation.
    }
    setCopiedRelay(emailAddr);
    setTimeout(() => setCopiedRelay(null), 2000);
  };

  return (
    <main className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start perspective-stage">
      {/* Left: Dispatch Form */}
      <section
        aria-labelledby="signal-heading"
        className="lg:col-span-7 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl lg:p-section flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-xs">
          <h1
            id="signal-heading"
            className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface"
          >
            Open a Signal
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            A real person from our crew reads every message—never an auto-bot. Pick a channel below
            to route straight to the right teammate.
          </p>
        </div>

        {/* Smart Human Routing Preview */}
        <Tilt3D className="rounded-2xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <AvatarBadge name={routeInfo.avatar} size="lg" className="clay-pill" />
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                {routeInfo.name}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {routeInfo.sla}
              </span>
            </div>
          </div>
          <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container inline-flex items-center gap-1 shrink-0">
            <span className="w-2 h-2 rounded-full bg-online" aria-hidden="true" />
            <span className="font-label text-label-sm">Human</span>
          </span>
        </Tilt3D>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="sig-name"
                className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Your Name
              </label>
              <input
                id="sig-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Trishit Roy"
                className="w-full px-gutter-md py-gutter-sm rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-secondary dark:focus:ring-dark-secondary"
              />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="sig-email"
                className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Email Address
              </label>
              <input
                id="sig-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@wryxhub.gg"
                className="w-full px-gutter-md py-gutter-sm rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-secondary dark:focus:ring-dark-secondary"
              />
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="sig-topic"
              className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              Signal Channel
            </label>
            <select
              id="sig-topic"
              value={topic}
              onChange={(e) => {
                const next = e.target.value as SignalTopicKey;
                setTopic(next);
                setParams(next === 'onboarding' ? {} : { topic: next }, { replace: true });
              }}
              className="w-full px-gutter-md py-gutter-sm rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-secondary dark:focus:ring-dark-secondary"
            >
              {(Object.keys(SIGNAL_ROUTES) as SignalTopicKey[]).map((key) => (
                <option key={key} value={key}>
                  {SIGNAL_ROUTES[key].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="sig-message"
              className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              Dispatch Message
            </label>
            <textarea
              id="sig-message"
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us about your squad size, relay region, or technical question..."
              className="w-full px-gutter-md py-gutter-sm rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-secondary dark:focus:ring-dark-secondary"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-xs">
            {errorMsg && (
              <span
                role="alert"
                className="font-body text-body-sm text-light-error dark:text-dark-error"
              >
                {errorMsg}
              </span>
            )}
            {submitted && !errorMsg && (
              <span
                role="status"
                className="font-body text-body-sm text-light-tertiary dark:text-dark-tertiary"
              >
                Signal transmitted to {routeInfo.name.replace('Routed to ', '')}. A teammate will
                reply shortly.
              </span>
            )}
            <button
              type="submit"
              className="ml-auto px-gutter-xl py-gutter-sm rounded-xl bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container clay-btn-primary inline-flex items-center gap-gutter-xs hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                send
              </span>
              <span className="font-label text-label-lg">Transmit Signal</span>
            </button>
          </div>
        </form>
      </section>

      {/* Right: Direct Relays & Quick Answers */}
      <aside className="lg:col-span-5 flex flex-col gap-gutter-lg">
        <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Direct Relays
          </h2>
          <div className="flex flex-col gap-gutter-sm">
            <button
              type="button"
              onClick={() => handleCopyRelay('hq@wryxhub.gg')}
              className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md flex items-center gap-gutter-md text-left hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors"
            >
              <span className="w-10 h-10 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-pill flex items-center justify-center text-light-primary dark:text-dark-primary shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  mail
                </span>
              </span>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  hq@wryxhub.gg
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {copiedRelay === 'hq@wryxhub.gg'
                    ? 'Copied to clipboard'
                    : 'General & partnership inquiries'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCopyRelay('secops@wryxhub.gg')}
              className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md flex items-center gap-gutter-md text-left hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors"
            >
              <span className="w-10 h-10 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-pill flex items-center justify-center text-light-secondary dark:text-dark-secondary shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  verified_user
                </span>
              </span>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  secops@wryxhub.gg
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {copiedRelay === 'secops@wryxhub.gg'
                    ? 'Copied to clipboard'
                    : 'PGP-encrypted security reports'}
                </span>
              </div>
            </button>

            <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md flex items-center gap-gutter-md">
              <span className="w-10 h-10 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest clay-pill flex items-center justify-center text-light-tertiary dark:text-dark-tertiary shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  public
                </span>
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Bengaluru · San Francisco · Berlin
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Distributed edge relay hubs
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Quick Answers
          </h2>
          <div className="flex flex-col gap-gutter-sm">
            <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Can we self-host WryxOS runners?
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Yes. Command tier supports private Linux runner nodes inside your VPC.
              </p>
            </div>
            <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Do free Scout zones expire?
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Never. Scout zones stay active with unlimited voice minutes.
              </p>
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}
