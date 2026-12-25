import { useEffect, useRef } from "react";
import { Icon } from "../Icon";

export type OAuthProvider = "google" | "discord" | "github";

export const OAUTH_PROVIDER_STORAGE_KEY = "wryx-oauth-provider";

export function oauthProviderLabel(provider: OAuthProvider | null) {
  if (provider === "google") return "Google";
  if (provider === "discord") return "Discord";
  if (provider === "github") return "GitHub";
  return "your account";
}

/** Remembers which provider the visitor chose across the OAuth redirect. */
export function rememberOAuthProvider(provider: OAuthProvider) {
  try {
    sessionStorage.setItem(OAUTH_PROVIDER_STORAGE_KEY, provider);
  } catch {
    // Storage can be unavailable (private mode); the query param still works.
  }
}

export function readRememberedOAuthProvider(): OAuthProvider | null {
  try {
    const stored = sessionStorage.getItem(OAUTH_PROVIDER_STORAGE_KEY);
    return stored === "google" || stored === "discord" || stored === "github"
      ? (stored as OAuthProvider)
      : null;
  } catch {
    return null;
  }
}

export function clearRememberedOAuthProvider() {
  try {
    sessionStorage.removeItem(OAUTH_PROVIDER_STORAGE_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

interface OAuthLoadingOverlayProps {
  provider: OAuthProvider | null;
  phase?: "connect" | "callback";
  /**
   * Defaults to true. When false (OAuth callback phase), the overlay is only a
   * visual backdrop: it never captures input or covers Clerk's security check
   * (Turnstile) widget, which must stay visible and clickable so challenged
   * sign-ins/sign-ups can finish.
   */
  blocking?: boolean;
}

/**
 * Full-screen OAuth transition overlay. While mounted it locks scrolling,
 * pointer input, clicks and keyboard focus so nothing on the page can be
 * touched until the provider redirect, callback or error completes.
 */
export function OAuthLoadingOverlay({
  provider,
  phase = "connect",
  blocking = true,
}: OAuthLoadingOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const label = oauthProviderLabel(provider);
  const knownProvider = provider !== null;

  const title =
    phase === "callback"
      ? knownProvider
        ? `Signing in with ${label}`
        : "Signing you in"
      : knownProvider
        ? `Connecting to ${label}`
        : "Opening sign-in";

  const subtitle =
    phase === "callback"
      ? knownProvider
        ? `${label} verified your account. Complete any security check to continue.`
        : "Complete any security check to continue to WryxHub."
      : knownProvider
        ? `Opening ${label}'s secure sign-in window. Everything on this page is locked until you return.`
        : "Opening the secure sign-in window. Please wait.";

  const iconName =
    provider === "google"
      ? "account_circle"
      : provider === "discord"
        ? "headset_mic"
        : provider === "github"
          ? "code"
          : "verified_user";

  const iconColor =
    provider === "google"
      ? "text-dark-tertiary"
      : provider === "discord"
        ? "text-dark-primary"
        : "text-dark-secondary";

  useEffect(() => {
    // Non-blocking backdrop (callback phase): leave pointer, keyboard, scroll
    // and focus alone so Clerk's challenge widget stays usable.
    if (!blocking) return;

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    // Block every page interaction (pointer, wheel, touch, keys, focus) while
    // the OAuth request/redirect is in flight. Browser refresh shortcuts stay
    // available in case the provider window never returns.
    const swallow = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };

    const blockKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === "f5" || ((event.ctrlKey || event.metaKey) && key === "r")) return;
      event.preventDefault();
      event.stopPropagation();
    };

    const trapFocus = (event: FocusEvent) => {
      const overlay = overlayRef.current;
      if (!overlay) return;
      if (event.target instanceof Node && overlay.contains(event.target)) return;
      overlay.focus({ preventScroll: true });
    };

    window.addEventListener("wheel", swallow, { capture: true, passive: false });
    window.addEventListener("touchmove", swallow, { capture: true, passive: false });
    window.addEventListener("pointerdown", swallow, true);
    window.addEventListener("mousedown", swallow, true);
    window.addEventListener("mouseup", swallow, true);
    window.addEventListener("click", swallow, true);
    window.addEventListener("dblclick", swallow, true);
    window.addEventListener("contextmenu", swallow, true);
    window.addEventListener("keydown", blockKey, true);
    window.addEventListener("keyup", swallow, true);
    window.addEventListener("keypress", swallow, true);
    window.addEventListener("focusin", trapFocus, true);

    overlayRef.current?.focus({ preventScroll: true });

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      window.removeEventListener("wheel", swallow, true);
      window.removeEventListener("touchmove", swallow, true);
      window.removeEventListener("pointerdown", swallow, true);
      window.removeEventListener("mousedown", swallow, true);
      window.removeEventListener("mouseup", swallow, true);
      window.removeEventListener("click", swallow, true);
      window.removeEventListener("dblclick", swallow, true);
      window.removeEventListener("contextmenu", swallow, true);
      window.removeEventListener("keydown", blockKey, true);
      window.removeEventListener("keyup", swallow, true);
      window.removeEventListener("keypress", swallow, true);
      window.removeEventListener("focusin", trapFocus, true);
    };
  }, [blocking]);

  return (
    <div
      ref={overlayRef}
      tabIndex={blocking ? -1 : undefined}
      role={blocking ? "alertdialog" : "status"}
      aria-modal={blocking ? "true" : undefined}
      aria-busy="true"
      aria-live={blocking ? "assertive" : "polite"}
      aria-label={title}
      className={`fixed inset-0 flex items-center justify-center bg-dark-surface/95 backdrop-blur-xl px-gutter-lg outline-none select-none ${
        blocking ? "z-[400] cursor-wait" : "z-[300] pointer-events-none"
      }`}
    >
      <div className="relative w-full max-w-sm overflow-hidden rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col items-center gap-gutter-lg text-center">
        <div
          aria-hidden="true"
          className={`absolute -top-20 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full blur-3xl animate-pulse ${
            provider === "discord"
              ? "bg-dark-primary/30"
              : provider === "google"
                ? "bg-dark-tertiary/25"
                : provider === "github"
                  ? "bg-dark-on-surface/20"
                  : "bg-dark-secondary/25"
          }`}
        />

        <div className="relative flex h-28 w-28 items-center justify-center">
          <span
            aria-hidden="true"
            className="oauth-pulse-ring absolute inset-0 rounded-full border border-dark-primary/50"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-dark-primary/15"
          />
          <span
            aria-hidden="true"
            className="oauth-orbit absolute inset-0 rounded-full border-2 border-transparent border-t-dark-primary border-r-dark-secondary"
          />
          <span
            aria-hidden="true"
            className="oauth-orbit-reverse absolute inset-3 rounded-full border border-transparent border-b-dark-tertiary"
          />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-dark-surface-container-high clay-panel">
            <Icon name={iconName} size={34} className={iconColor} />
          </span>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md text-dark-on-surface inline-flex items-center justify-center gap-gutter-xs">
            {title}
            <span aria-hidden="true" className="inline-flex items-end gap-1 pb-0.5">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="h-1.5 w-1.5 rounded-full bg-dark-secondary animate-bounce"
                  style={{ animationDelay: `${dot * 140}ms` }}
                />
              ))}
            </span>
          </h2>
          <p className="font-body text-body-sm text-dark-on-surface-variant text-pretty">
            {subtitle}
          </p>
        </div>

        <div
          aria-hidden="true"
          className="relative h-1.5 w-48 overflow-hidden rounded-full bg-dark-surface-container-high"
        >
          <span className="oauth-sheen absolute inset-y-0 left-0 w-1/2 rounded-full" />
        </div>

        <div className="flex items-center gap-gutter-xs text-dark-on-surface-variant">
          <Icon name="lock" size={14} />
          <span className="font-label text-label-sm">
            {phase === "callback" ? "Completing secure sign-in" : "Page locked while connecting"}
          </span>
        </div>
      </div>
    </div>
  );
}
