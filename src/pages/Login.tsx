import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AuthView, type AuthSubmitResult } from "@/views/AuthView";
import { clerkConfigured, useAuth, useClerkAuthHooks } from "@/lib/auth";
import { convexClient } from "@/lib/convexClient";
import { api } from "../../convex/_generated/api";
import { cleanUsername, usernameLower, validateUsername } from "@/utils/username";
import { MIN_PASSWORD_LENGTH, useLocalAuth } from "@/components/LocalAuthProvider";
import { IMAGES, INITIAL_ZONES } from "@/data/mockData";
import { Icon } from "@/components/Icon";
import type { WorkspaceScreen } from "@/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Clerk v6 resources are external at runtime; keep the flow code tolerant of
// minor shape changes between SDK releases.
type ClerkSignIn = any;
type ClerkSignUp = any;
type ClerkError = { longMessage?: string; message?: string } | null | undefined;

type VerificationType = 'email' | 'phone' | null;

function errorMessage(error: ClerkError): string | null {
  if (!error) return null;
  return error.longMessage || error.message || "Something went wrong. Please try again.";
}

async function checkUsername(username: string, email?: string, ownerKey?: string) {
  const validationError = validateUsername(username);
  if (validationError) {
    return { available: false, valid: false, message: validationError };
  }
  if (!convexClient) {
    return { available: true, valid: true, message: "Username available" };
  }
  try {
    const timeoutMs = 5000;
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Convex query timed out")), timeoutMs)
    );
    return await Promise.race([
      convexClient.query(api.users.checkUsernameAvailable, {
        username: usernameLower(username),
        email: email || undefined,
        ownerKey: ownerKey || undefined,
      }),
      timeoutPromise,
    ]);
  } catch {
    return null; // fallback to "available" — matches existing UI behavior
  }
}

/**
 * The sign-in / sign-up route. Clerk when a publishable key exists, otherwise
 * the on-device account store from LocalAuthProvider.
 */
export default function Login() {
  return clerkConfigured ? <ClerkLogin /> : <LocalLogin />;
}

function ClerkLogin() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signIn: clerkSignIn, signUp: clerkSignUp } = useClerkAuthHooks();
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

  // Verification state for sign-in
  const [signInVerificationType, setSignInVerificationType] = useState<VerificationType>(null);

  const nextParam = params.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/app";

  // Clerk v6 hooks return a signal wrapper; useClerkAuthHooks unwraps the
  // resources so `.password()`, `.verifications`, `.mfa` and `.finalize()` exist.
  // The signal hook stays subscribed, so the resource updates across OTP steps.
  const signIn = clerkSignIn as ClerkSignIn | null;
  const signUp = clerkSignUp as ClerkSignUp | null;

  // Catches rejected Clerk promises so the form shows an error instead of an
  // uncaught rejection and a stuck spinner.
  const guard = async (action: () => Promise<string | null>): Promise<string | null> => {
    try {
      return await action();
    } catch (error) {
      return error instanceof Error && error.message
        ? error.message
        : "Something went wrong. Please try again.";
    }
  };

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

  const finishSignIn = async (currentSignIn: ClerkSignIn): Promise<string | null> => {
    if (typeof currentSignIn.finalize !== "function") return "Cannot finalize sign-in.";
    const finalizeResult = await currentSignIn.finalize();
    return errorMessage(finalizeResult?.error);
  };

  const startSignInChallenge = async (currentSignIn: ClerkSignIn): Promise<string | null> => {
    const offered = (currentSignIn.supportedSecondFactors ?? []).map(
      (factor: { strategy?: string }) => factor.strategy
    );
    const mfa = currentSignIn.mfa;
    if (!mfa) return "Verification is not available for this sign-in.";

    let lastError: ClerkError = null;

    // Prefer one-time codes that this screen can verify. If one channel is not
    // usable (for example SMS has no provider), fall through to the next.
    if (offered.includes("email_code") && typeof mfa.sendEmailCode === "function") {
      const result = await mfa.sendEmailCode();
      if (!result?.error) {
        setSignInVerificationType("email");
        return "VERIFICATION_REQUIRED";
      }
      lastError = result.error;
    }

    if (offered.includes("phone_code") && typeof mfa.sendPhoneCode === "function") {
      const result = await mfa.sendPhoneCode();
      if (!result?.error) {
        setSignInVerificationType("phone");
        return "VERIFICATION_REQUIRED";
      }
      lastError = result.error;
    }

    const message = errorMessage(lastError);
    if (message) return message;
    if (offered.includes("totp") || offered.includes("backup_code")) {
      return "This account requires an authenticator or backup code. Use another sign-in method.";
    }
    if (offered.includes("passkey")) {
      return "This account requires a passkey. Use another sign-in method.";
    }
    return "This account requires a verification method that this form cannot complete.";
  };

  const continueSignIn = async (currentSignIn: ClerkSignIn): Promise<string | null> => {
    if (!currentSignIn) return "Clerk not configured.";
    if (currentSignIn.status === "complete") return finishSignIn(currentSignIn);
    if (
      currentSignIn.status === "needs_second_factor" ||
      currentSignIn.status === "needs_client_trust"
    ) {
      return startSignInChallenge(currentSignIn);
    }
    if (currentSignIn.status === "needs_new_password") {
      return "This account must set a new password first.";
    }
    if (currentSignIn.status === "needs_first_factor") {
      return currentSignIn.isTransferable
        ? "No account matches that email or username. Create an account first."
        : "This account cannot sign in with a password. Ask an admin to check the Clerk sign-in settings.";
    }
    if (currentSignIn.status === "needs_protect_check") {
      return "Complete the security check and try again.";
    }
    return "Sign-in could not be completed. Please try again.";
  };

  const finishSignUp = async (currentSignUp: ClerkSignUp): Promise<string | null> => {
    if (typeof currentSignUp.finalize !== "function") return "Cannot finalize sign-up.";
    const finalizeResult = await currentSignUp.finalize();
    return errorMessage(finalizeResult?.error);
  };

  const continueSignUp = async (currentSignUp: ClerkSignUp): Promise<string | null> => {
    if (!currentSignUp) return "Clerk not configured.";
    if (currentSignUp.status === "complete") return finishSignUp(currentSignUp);

    const verifications = currentSignUp.verifications;
    const missingFields = currentSignUp.missingFields ?? [];
    const unverifiedFields = currentSignUp.unverifiedFields ?? [];

    if (unverifiedFields.includes("email_address")) {
      if (!verifications?.sendEmailCode) return "Email verification not available.";
      const result = await verifications.sendEmailCode();
      const error = errorMessage(result?.error);
      if (error) return error;
      setVerificationType("email");
      return "VERIFICATION_REQUIRED";
    }

    if (unverifiedFields.includes("phone_number")) {
      if (!verifications?.sendPhoneCode) return "Phone verification not available.";
      const result = await verifications.sendPhoneCode();
      const error = errorMessage(result?.error);
      if (error) return error;
      setVerificationType("phone");
      return "VERIFICATION_REQUIRED";
    }

    if (missingFields.length > 0) {
      const missing = missingFields.join(", ");
      return `Add ${missing} to finish creating your account.`;
    }

    if (currentSignUp.status === "abandoned") {
      return "This sign-up expired. Try again with a fresh email address.";
    }

    return "Sign-up needs an extra step that this form cannot complete.";
  };

  const handleSignIn = async (email: string, password: string): Promise<string | null> => {
    if (!EMAIL.test(email)) return "Enter a valid email address.";
    if (password.length < 1) return "Enter your password.";
    if (!signIn) return "Clerk not configured.";

    return guard(async () => {
      const attempt = await signIn.password({ identifier: email, password });
      const error = errorMessage(attempt?.error);
      if (error) return error;
      return continueSignIn(signIn);
    });
  };

  const handleSignUp = async (payload: AuthSubmitResult): Promise<string | null> => {
    if (payload.fullName.length < 2) return "Full name must be at least 2 characters.";
    if (!EMAIL.test(payload.email)) return "Enter a valid email address.";
    if (payload.password.length < MIN_PASSWORD_LENGTH) {
      return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    const username = cleanUsername(payload.gamertag);
    const usernameError = validateUsername(username);
    if (usernameError) return usernameError;
    if (!signUp) return "Clerk not configured.";

    const availability = await checkUsername(username, payload.email);
    if (availability && !availability.available) {
      return availability.message || "Username already taken";
    }

    const [firstName, ...rest] = payload.fullName.trim().split(/\s+/);
    const lastName = rest.join(" ");

    return guard(async () => {
      const attempt = await signUp.password({
        emailAddress: payload.email,
        password: payload.password,
        username,
        firstName,
        ...(lastName ? { lastName } : {}),
      });
      const error = errorMessage(attempt?.error);
      if (error) return error;
      return continueSignUp(signUp);
    });
  };

  const switchMode = (screen: WorkspaceScreen) => {
    setMode(screen === "sign-up" ? "sign-up" : "sign-in");
    setVerificationType(null);
    setSignInVerificationType(null);
  };

  // Handle sign-up verification code submission
  const handleVerifyCode = async (code: string): Promise<string | null> => {
    if (!signUp || !verificationType) return "No active verification.";

    return guard(async () => {
      const verifications = signUp.verifications;
      if (!verifications) return "Verification not available for this sign-up.";

      const result =
        verificationType === "email"
          ? await verifications.verifyEmailCode({ code })
          : await verifications.verifyPhoneCode({ code });
      const error = errorMessage(result?.error);
      if (error) return error;

      const next = await continueSignUp(signUp);
      if (next === null) setVerificationType(null);
      return next;
    });
  };

  // Handle sign-up resend code
  const handleResendCode = async (): Promise<string | null> => {
    if (!signUp || !verificationType) return "No active verification.";

    return guard(async () => {
      const verifications = signUp.verifications;
      if (!verifications) return "Verification not available for this sign-up.";

      const result =
        verificationType === "email"
          ? await verifications.sendEmailCode()
          : await verifications.sendPhoneCode();
      return errorMessage(result?.error);
    });
  };

  // Handle sign-up cancel verification
  const handleCancelVerification = () => {
    setVerificationType(null);
    if (signUp && typeof signUp.reset === "function") void signUp.reset();
  };

  // Handle sign-in verification code submission
  const handleSignInVerifyCode = async (code: string): Promise<string | null> => {
    if (!signIn || !signInVerificationType) return "No active verification.";

    return guard(async () => {
      const mfa = signIn.mfa;
      if (!mfa) return "Verification not available for this sign-in.";

      const result =
        signInVerificationType === "email"
          ? await mfa.verifyEmailCode({ code })
          : await mfa.verifyPhoneCode({ code });
      const error = errorMessage(result?.error);
      if (error) return error;

      const next = await continueSignIn(signIn);
      if (next === null) setSignInVerificationType(null);
      return next;
    });
  };

  // Handle sign-in resend code
  const handleSignInResendCode = async (): Promise<string | null> => {
    if (!signIn || !signInVerificationType) return "No active verification.";

    return guard(async () => {
      const mfa = signIn.mfa;
      if (!mfa) return "Verification not available for this sign-in.";

      const result =
        signInVerificationType === "email"
          ? await mfa.sendEmailCode()
          : await mfa.sendPhoneCode();
      return errorMessage(result?.error);
    });
  };

  // Handle sign-in cancel verification
  const handleSignInCancelVerification = () => {
    setSignInVerificationType(null);
    if (signIn && typeof signIn.reset === "function") void signIn.reset();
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
        onCheckUsername={(username) => checkUsername(username)}
        // Verification props (sign-up)
        verificationType={verificationType}
        onVerifyCode={handleVerifyCode}
        onResendCode={handleResendCode}
        onCancelVerification={handleCancelVerification}
        // Verification props (sign-in)
        signInVerificationType={signInVerificationType}
        onSignInVerifyCode={handleSignInVerifyCode}
        onSignInResendCode={handleSignInResendCode}
        onSignInCancelVerification={handleSignInCancelVerification}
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
    const username = cleanUsername(payload.gamertag);
    const usernameError = validateUsername(username);
    if (usernameError) return usernameError;

    const availability = await checkUsername(username, payload.email, payload.email.trim().toLowerCase());
    if (availability && !availability.available) {
      return availability.message || "Username already taken";
    }

    if (convexClient) {
      try {
        // Timeout so an unreachable Convex backend doesn't hang the signup flow
        // (common on Vercel when VITE_CONVEX_URL is set but deployment isn't accessible).
        const timeoutMs = 5000;
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Convex mutation timed out")), timeoutMs)
        );
        await Promise.race([
          convexClient.mutation(api.users.registerUser, {
            name: payload.fullName,
            email: payload.email,
            username,
            ownerKey: payload.email.trim().toLowerCase(),
          }),
          timeoutPromise,
        ]);
      } catch (error) {
        // If Convex is unreachable, still create the local account so the user
        // can use the app in local-only mode. Log the error for debugging.
        console.warn("[wryxhub] Convex registerUser failed, continuing with local-only:", error);
        // Don't return an error — let local signup proceed
      }
    }

    const result = await signUp(
      payload.fullName,
      username,
      payload.email,
      payload.password,
      remember
    );
    if (!result) return "That email or username already has an account. Sign in instead.";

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
        onCheckUsername={(username) => checkUsername(username)}
      />

      <AuthToast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
