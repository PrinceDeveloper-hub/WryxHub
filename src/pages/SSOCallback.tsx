import { HandleSSOCallback } from "@clerk/react";
import { useEffect, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { clerkConfigured, useClerkAuthHooks } from "@/lib/auth";
import { Icon } from "@/components/Icon";
import {
  OAuthLoadingOverlay,
  clearRememberedOAuthProvider,
  oauthProviderLabel,
  readRememberedOAuthProvider,
  type OAuthProvider,
} from "@/components/auth/OAuthLoadingOverlay";

type ClerkLikeError = {
  code?: string;
  message?: string;
  longMessage?: string;
  errors?: Array<{ code?: string; message?: string; longMessage?: string }>;
} | null | undefined;

// These codes mean Clerk is still routing the visitor (existing-account
// transfer or an already-active session). They are not failures.
const ROUTING_ERROR_CODES = new Set(["external_account_exists", "identifier_already_signed_in"]);

function errorCode(error: ClerkLikeError): string | undefined {
  return error?.errors?.[0]?.code ?? error?.code;
}

function errorText(error: ClerkLikeError): string | null {
  if (!error) return null;
  const nested = error.errors?.[0];
  return nested?.longMessage || nested?.message || error.longMessage || error.message || null;
}

function safeDestination(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/app";
}

function resolveProvider(raw: string | null): OAuthProvider | null {
  if (raw === "google" || raw === "discord" || raw === "github") return raw;
  return readRememberedOAuthProvider();
}

function queryFailure(params: URLSearchParams): string | null {
  const status = params.get("__clerk_status") ?? params.get("status");
  const raw =
    params.get("error_description") ?? params.get("error") ?? params.get("__clerk_error_code");
  const failed = status === "failed" || status === "expired" || Boolean(raw);
  if (!failed) return null;
  if (raw) {
    const clean = raw.replace(/_/g, " ").trim();
    return `Sign-in could not be completed: ${clean}.`;
  }
  return "Sign-in could not be completed. Please try again.";
}

function verificationFailure(
  verification: { status?: string | null; error?: ClerkLikeError } | null | undefined,
): string | null {
  if (!verification?.error) return null;
  const code = errorCode(verification.error);
  if (code && ROUTING_ERROR_CODES.has(code)) return null;
  return errorText(verification.error) ?? "Sign-in was canceled or could not be completed.";
}

/**
 * Clerk OAuth return page (/sso-callback). Clerk finishes the Google/Discord
 * handshake, then HandleSSOCallback finalizes the session or forwards to
 * sign-in/sign-up when the account still needs info (e.g. a username).
 *
 * The overlay in this phase is a non-blocking backdrop. Clerk's security check
 * (Turnstile) widget must stay visible and clickable so challenged sign-ups
 * can finish.
 */
export default function SSOCallback() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { signIn, signUp } = useClerkAuthHooks();
  const next = safeDestination(params.get("next"));
  const provider = resolveProvider(params.get("provider"));
  const label = oauthProviderLabel(provider);
  const [queryError] = useState(() => queryFailure(new URLSearchParams(params)));
  const [stalled, setStalled] = useState(false);

  const resourceError =
    verificationFailure(signIn?.firstFactorVerification) ??
    verificationFailure(signUp?.verifications?.externalAccount);
  const failure = queryError ?? resourceError;

  // Clerk's callback normally finishes in a few seconds. Show a way out if it
  // does not, so a stalled handshake never traps the visitor.
  useEffect(() => {
    if (failure) return;
    const timer = window.setTimeout(() => setStalled(true), 12000);
    return () => window.clearTimeout(timer);
  }, [failure]);

  if (!clerkConfigured) return <Navigate to="/login" replace />;

  const finish = () => clearRememberedOAuthProvider();
  const leave = (to: string) => {
    finish();
    navigate(to, { replace: true });
  };

  return (
    <>
      <OAuthLoadingOverlay provider={provider} phase="callback" blocking={false} />
      <div className="pointer-events-none relative z-[450] flex min-h-screen w-full items-center justify-center [&_#clerk-captcha]:pointer-events-auto">
        <HandleSSOCallback
          navigateToApp={({ decorateUrl }) => {
            finish();
            const destination = decorateUrl(next);
            if (destination.startsWith("http")) {
              window.location.href = destination;
              return;
            }
            navigate(destination, { replace: true });
          }}
          navigateToSignIn={() => leave(`/login?next=${encodeURIComponent(next)}`)}
          navigateToSignUp={() => leave(`/signup?next=${encodeURIComponent(next)}`)}
        />
      </div>

      {(failure || stalled) && (
        <div className="fixed inset-0 z-[460] flex items-center justify-center bg-dark-surface/85 backdrop-blur-xl p-gutter-xl">
          <div
            role="alert"
            className="w-full max-w-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col items-center gap-gutter-md text-center"
          >
            <span className="w-12 h-12 rounded-2xl bg-dark-error-container text-dark-on-error-container flex items-center justify-center">
              <Icon name="error" size={24} />
            </span>
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md text-dark-on-surface">
                {provider ? `Could not finish ${label} sign-in` : "Could not finish sign-in"}
              </h1>
              <p className="font-body text-body-sm text-dark-on-surface-variant text-pretty">
                {failure ??
                  "This is taking longer than expected. Check your connection and try again."}
              </p>
            </div>
            <div className="flex flex-col gap-gutter-sm w-full">
              <button
                type="button"
                onClick={() => leave(`/login?next=${encodeURIComponent(next)}`)}
                className="w-full py-gutter-md rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity font-label text-label-lg"
              >
                Back to sign in
              </button>
              <button
                type="button"
                onClick={() => leave(`/signup?next=${encodeURIComponent(next)}`)}
                className="w-full py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high transition-colors font-label text-label-md"
              >
                Create an account
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
