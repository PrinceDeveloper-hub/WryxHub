import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AuthView, type AuthSubmitResult } from "@/views/AuthView";
import { useAuth } from "@/lib/auth";
import { MIN_PASSWORD_LENGTH } from "@/components/LocalAuthProvider";
import { IMAGES, INITIAL_ZONES } from "@/data/mockData";
import { Icon } from "@/components/Icon";
import type { WorkspaceScreen } from "@/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * The original WryxHub sign-in / sign-up page (the "Welcome back" layout).
 * It reuses `views/AuthView.tsx`, the same component the workspace shows, so
 * there is only one auth design. Credentials go to the real local auth
 * provider; no session is created without them.
 */
export default function Login() {
  const { isLoaded, isSignedIn, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<"sign-in" | "sign-up">(
    params.get("mode") === "signup" ? "sign-up" : "sign-in"
  );
  const [activeZoneId, setActiveZoneId] = useState("general");
  const [toast, setToast] = useState<string | null>(null);

  const nextParam = params.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : "/app/zones/general";

  // Signed-in visitors go straight to the workspace dashboard.
  useEffect(() => {
    if (isLoaded && isSignedIn) navigate(safeNext, { replace: true });
  }, [isLoaded, isSignedIn, navigate, safeNext]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!isLoaded || isSignedIn) return null;

  const handleSignIn = async (
    email: string,
    password: string,
    remember: boolean,
  ): Promise<string | null> => {
    if (!EMAIL.test(email)) return "Enter a valid email address.";
    if (password.length < 1) return "Enter your password.";

    const result = await signIn(email, password, remember);
    if (!result) return "Email or password is not correct.";
    navigate(safeNext, { replace: true });
    return null;
  };

  const handleSignUp = async (
    payload: AuthSubmitResult,
    remember: boolean,
  ): Promise<string | null> => {
    if (payload.fullName.length < 2) return "Full name must be at least 2 characters.";
    if (!EMAIL.test(payload.email)) return "Enter a valid email address.";
    if (payload.password.length < MIN_PASSWORD_LENGTH) {
      return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    }

    const created = await signUp(payload.fullName, payload.email, payload.password, remember);
    if (!created) return "That email is already registered. Sign in instead.";
    navigate(safeNext, { replace: true });
    return null;
  };

  const switchMode = (screen: WorkspaceScreen) => {
    setMode(screen === "sign-up" ? "sign-up" : "sign-in");
  };

  return (
    <>
      <AuthView
        mode={mode}
        zones={INITIAL_ZONES}
        activeZoneId={activeZoneId}
        onSelectZone={setActiveZoneId}
        authHeroImage={IMAGES.authHero3d}
        partyImage={IMAGES.parties3d}
        onSwitchMode={switchMode}
        onCompleteAuth={() => {}}
        onShowToast={setToast}
        onSubmitSignIn={handleSignIn}
        onSubmitSignUp={handleSignUp}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-2xl bg-dark-surface-container clay-panel border border-dark-secondary/40 text-dark-on-surface"
        >
          <Icon name="check_circle" size={18} className="text-online shrink-0" />
          <span className="font-label text-label-md">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-1 text-dark-on-surface-variant hover:text-dark-on-surface"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
    </>
  );
}
