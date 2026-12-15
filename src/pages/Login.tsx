import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AuthView, type AuthSubmitResult } from "@/views/AuthView";
import { clerkConfigured, useAuth, useClerkAuthHooks } from "@/lib/auth";
import { MIN_PASSWORD_LENGTH, useLocalAuth } from "@/components/LocalAuthProvider";
import { IMAGES, INITIAL_ZONES } from "@/data/mockData";
import { Icon } from "@/components/Icon";
import type { WorkspaceScreen } from "@/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Clerk v6 signals - types not exported, use any
type ClerkSignIn = any;
type ClerkSignUp = any;

type VerificationType = 'email' | 'phone' | null;

/**
 * The sign-in / sign-up route. Clerk when a publishable key exists, otherwise
 * the on-device account store from LocalAuthProvider.
 */
export default function Login() {
  return clerkConfigured ? <ClerkLogin /> : <LocalLogin />;
}

function ClerkLogin() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signIn: clerkSignInSignal, signUp: clerkSignUpSignal } = useClerkAuthHooks();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const [mode, setMode] = useState<"sign-in" | "sign-up">(
    pathname.startsWith("/signup") || params.get("mode") === "signup" ? "sign-up" : "sign-in"
  );
  const [activeZoneId, setActiveZoneId] = useState("general");
  const [toast, setToast] = useState<string | null>(null);

  // Verification state for sign-up
  const [verificationType, setVerificationType] = useState<VerificationType>(null);
  const [signUpForVerification, setSignUpForVerification] = useState<ClerkSignUp | null>(null);

  const nextParam = params.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/app";

  // Clerk v6 exposes the active sign-in/sign-up resource on the hook result.
  const signIn = (clerkSignInSignal as { signIn?: ClerkSignIn } | null)?.signIn;
  const signUp = (clerkSignUpSignal as { signUp?: ClerkSignUp } | null)?.signUp;

  // Signed-in visitors go straight to the workspace dashboard.
  useEffect(() => {
    if (isLoaded && isSignedIn) navigate(safeNext, { replace: true });
  }, [isLoaded, isSignedIn, navigate, safeNext]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!isLoaded || isSignedIn) return null;

  const handleSignIn = async (email: string, password: string): Promise<string | null> => {
    if (!EMAIL.test(email)) return "Enter a valid email address.";
    if (password.length < 1) return "Enter your password.";
    if (!signIn) return "Clerk not configured.";

    const attempt = await signIn.password({ identifier: email, password });
    if (attempt.error) return attempt.error.longMessage ?? attempt.error.message;

    // Walk through any MFA/Device Trust steps
    const result = await walkSignInToCompletion(signIn);
    if (result) return result;

    // In Clerk v6, finalize() automatically activates the session
    const finalizeResult = await signIn.finalize();
    if (finalizeResult.error) return finalizeResult.error.longMessage ?? finalizeResult.error.message;

    navigate(safeNext, { replace: true });
    return null;
  };

  const handleSignUp = async (payload: AuthSubmitResult): Promise<string | null> => {
    if (payload.fullName.length < 2) return "Full name must be at least 2 characters.";
    if (!EMAIL.test(payload.email)) return "Enter a valid email address.";
    if (payload.password.length < MIN_PASSWORD_LENGTH) {
      return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (!signUp) return "Clerk not configured.";

    const attempt = await signUp.password({
      emailAddress: payload.email,
      password: payload.password,
      username: payload.gamertag?.replace(/^@/, "") ?? payload.email.split("@")[0],
      firstName: payload.fullName.split(" ")[0],
      lastName: payload.fullName.split(" ").slice(1).join(" "),
    });

    if (attempt.error) return attempt.error.longMessage ?? attempt.error.message;

    // Check for missing required fields
    if (signUp.missingFields.length > 0) {
      const missing = signUp.missingFields.join(", ");
      return `Add ${missing} to finish creating your account.`;
    }

    // Determine what verification is needed
    if (signUp.unverifiedFields.includes("email_address")) {
      const result = await signUp.verifications.sendEmailCode();
      if (result.error) return result.error.longMessage ?? result.error.message;
      setVerificationType('email');
      setSignUpForVerification(signUp);
      return "VERIFICATION_REQUIRED";
    }

    if (signUp.unverifiedFields.includes("phone_number")) {
      const result = await signUp.verifications.sendPhoneCode();
      if (result.error) return result.error.longMessage ?? result.error.message;
      setVerificationType('phone');
      setSignUpForVerification(signUp);
      return "VERIFICATION_REQUIRED";
    }

    // If no verification needed, finalize directly
    const finalizeResult = await signUp.finalize({ navigate: safeNext });
    if (finalizeResult.error) return finalizeResult.error.longMessage ?? finalizeResult.error.message;
    await new Promise((resolve) => setTimeout(resolve, 500));
    navigate(safeNext, { replace: true });
    return null;
  };

  const switchMode = (screen: WorkspaceScreen) => {
    setMode(screen === "sign-up" ? "sign-up" : "sign-in");
  };

  // Handle verification code submission
  const handleVerifyCode = async (code: string): Promise<string | null> => {
    if (!signUpForVerification || !verificationType) return "No active verification.";

    let result;
    if (verificationType === 'email') {
      result = await signUpForVerification.verifications.verifyEmailCode({ code });
    } else {
      result = await signUpForVerification.verifications.verifyPhoneCode({ code });
    }

    if (result.error) return result.error.longMessage ?? result.error.message;

    // Check if more verifications are needed
    if (signUpForVerification.unverifiedFields.includes("email_address")) {
      const sendResult = await signUpForVerification.verifications.sendEmailCode();
      if (sendResult.error) return sendResult.error.longMessage ?? sendResult.error.message;
      setVerificationType('email');
      return "VERIFICATION_REQUIRED";
    }

    if (signUpForVerification.unverifiedFields.includes("phone_number")) {
      const sendResult = await signUpForVerification.verifications.sendPhoneCode();
      if (sendResult.error) return sendResult.error.longMessage ?? sendResult.error.message;
      setVerificationType('phone');
      return "VERIFICATION_REQUIRED";
    }

    // Check for missing fields
    if (signUpForVerification.missingFields.length > 0) {
      const missing = signUpForVerification.missingFields.join(", ");
      return `Add ${missing} to finish creating your account.`;
    }

    // Finalize signup
    const finalizeResult = await signUpForVerification.finalize({ navigate: safeNext });
    if (finalizeResult.error) return finalizeResult.error.longMessage ?? finalizeResult.error.message;

    // Clear verification state
    setVerificationType(null);
    setSignUpForVerification(null);

    await new Promise((resolve) => setTimeout(resolve, 500));
    navigate(safeNext, { replace: true });
    return null;
  };

  // Handle resend code
  const handleResendCode = async (): Promise<string | null> => {
    if (!signUpForVerification || !verificationType) return "No active verification.";

    let result;
    if (verificationType === 'email') {
      result = await signUpForVerification.verifications.sendEmailCode();
    } else {
      result = await signUpForVerification.verifications.sendPhoneCode();
    }

    if (result.error) return result.error.longMessage ?? result.error.message;
    return null;
  };

  // Handle cancel verification
  const handleCancelVerification = () => {
    setVerificationType(null);
    setSignUpForVerification(null);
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
        // Verification props
        verificationType={verificationType}
        onVerifyCode={handleVerifyCode}
        onResendCode={handleResendCode}
        onCancelVerification={handleCancelVerification}
      />

      <AuthToast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}

function AuthToast({
  toast,
  onDismiss,
}: {
  toast: string | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-2xl bg-dark-surface-container clay-panel border border-dark-secondary/40 text-dark-on-surface"
    >
      <Icon name="check_circle" size={18} className="text-online shrink-0" />
      <span className="font-label text-label-md">{toast}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 text-dark-on-surface-variant hover:text-dark-on-surface"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

/**
 * Local (no Clerk key) sign-in / sign-up. Accounts are created on this device
 * by LocalAuthProvider; there are no shared demo credentials.
 */
function LocalLogin() {
  const { isLoaded, isSignedIn, signIn, signUp } = useLocalAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const [mode, setMode] = useState<"sign-in" | "sign-up">(
    pathname.startsWith("/signup") || params.get("mode") === "signup" ? "sign-up" : "sign-in"
  );
  const [activeZoneId, setActiveZoneId] = useState("general");
  const [toast, setToast] = useState<string | null>(null);

  const nextParam = params.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/app";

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
    remember: boolean
  ): Promise<string | null> => {
    if (!EMAIL.test(email)) return "Enter a valid email address.";
    if (!password) return "Enter your password.";

    const result = await signIn(email, password, remember);
    if (!result) return "No account matches that email and password. Create one first.";

    navigate(safeNext, { replace: true });
    return null;
  };

  const handleSignUp = async (
    payload: AuthSubmitResult,
    remember: boolean
  ): Promise<string | null> => {
    if (payload.fullName.length < 2) return "Full name must be at least 2 characters.";
    if (!EMAIL.test(payload.email)) return "Enter a valid email address.";
    if (payload.password.length < MIN_PASSWORD_LENGTH) {
      return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    }

    const result = await signUp(payload.fullName, payload.email, payload.password, remember);
    if (!result) return "That email already has an account. Sign in instead.";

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

      <AuthToast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}

/**
 * Walks the Clerk sign-in through MFA / Device Trust until complete or user input needed.
 * Returns error message if failed, null if ready for finalize.
 */
async function walkSignInToCompletion(signIn: ClerkSignIn): Promise<string | null> {
  if (!signIn) return "Clerk not configured.";
  if (signIn.status === "complete") return null;

  if (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") {
    const offered = signIn.supportedSecondFactors.map((f: { strategy: string }) => f.strategy);
    const strategies = ["email_code", "phone_code", "totp", "backup_code"];
    for (const strategy of strategies) {
      if (!offered.includes(strategy)) continue;
      let result: { error: { longMessage?: string; message: string } | null } | null = null;
      if (strategy === "email_code") result = await signIn.mfa.sendEmailCode();
      else if (strategy === "phone_code") result = await signIn.mfa.sendPhoneCode();
      else result = { error: null };

      if (!result?.error) {
        if (strategy === "email_code") {
          return "Check your email and enter the Clerk verification code to continue.";
        }
        if (strategy === "phone_code") {
          return "Check your phone and enter the Clerk verification code to continue.";
        }
        return "Complete the Clerk second-factor verification to continue.";
      }
    }
    return "This account requires a second factor that this demo cannot complete.";
  }

  if (signIn.status === "needs_new_password") return "This account must set a new password first.";
  if (signIn.status === "needs_first_factor") return "No account matches that email or username.";

  return "Sign-in could not be completed.";
}