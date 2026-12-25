import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AuthView, type AuthSubmitResult } from "@/views/AuthView";
import { clerkConfigured, useAuth, useClerkAuthHooks } from "@/lib/auth";
import { invokeApi } from "@/lib/supabase/api";
import { supabaseConfigured } from "@/lib/supabase/client";
import {
  cleanUsername,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  usernameLower,
  validateUsername,
} from "@/utils/username";
import { MIN_PASSWORD_LENGTH, useLocalAuth } from "@/components/LocalAuthProvider";
import { IMAGES, INITIAL_ZONES } from "@/data/mockData";
import { Icon } from "@/components/Icon";
import { AuthBackdrop } from "@/components/auth/AuthBackdrop";
import { ThemeTogglePill } from "@/components/guest/ThemeTogglePill";
import {
  clearRememberedOAuthProvider,
  rememberOAuthProvider,
  type OAuthProvider,
} from "@/components/auth/OAuthLoadingOverlay";
import type { WorkspaceScreen } from "@/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Clerk v6 resources are external at runtime; keep the flow code tolerant of
// minor shape changes between SDK releases.
type ClerkSignIn = any;
type ClerkSignUp = any;
type ClerkError = {
  code?: string;
  longMessage?: string;
  message?: string;
  errors?: Array<{ code?: string; longMessage?: string; message?: string }>;
} | null | undefined;

type VerificationType = 'email' | 'phone' | null;

function errorMessage(error: ClerkError): string | null {
  if (!error) return null;
  // ClerkAPIResponseError keeps the per-field errors in `.errors[]`; the
  // top-level `.message` usually mirrors the first long message, but older
  // SDK paths only populate the nested entries.
  const nested = error.errors?.[0];
  const code = nested?.code || error.code;
  const status =
    (error as { status?: number }).status ?? (nested as { status?: number } | undefined)?.status;
  if (
    status === 429 ||
    code === "too_many_requests" ||
    code === "form_rate_limit_exceeded" ||
    code === "rate_limit_exceeded"
  ) {
    return "Too many attempts. Wait a minute and try again.";
  }
  switch (code) {
    case "form_identifier_not_found":
      return "No account matches that email or username. Create an account first.";
    case "form_password_incorrect":
      return "Incorrect password. Try again or use Forgot password.";
    case "form_password_length_is_too_short":
      return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    case "form_identifier_exists":
    case "form_username_taken":
      return "That username is already taken. Try another one.";
    case "form_username_invalid_length":
    case "form_username_invalid_character":
      return "Use 3-20 letters, numbers, _ or . only.";
    default:
      break;
  }
  return (
    nested?.longMessage ||
    nested?.message ||
    error.longMessage ||
    error.message ||
    "Something went wrong. Please try again."
  );
}

async function checkUsername(username: string, email?: string, ownerKey?: string) {
  const validationError = validateUsername(username);
  if (validationError) {
    return { available: false, valid: false, message: validationError };
  }
  if (!supabaseConfigured) {
    return { available: true, valid: true, message: "Username available" };
  }
  try {
    return await invokeApi<
      { available: boolean; valid: boolean; message: string }
    >(
      "users.checkUsernameAvailable",
      {
        username: usernameLower(username),
        email: email || undefined,
        ownerKey: ownerKey || undefined,
      },
      { timeoutMs: 5000 },
    );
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
  // The URL is the source of truth for the mode: /signup (or ?mode=signup)
  // shows sign-up, every other auth URL defaults to sign-in.
  const mode: "sign-in" | "sign-up" =
    pathname.startsWith("/signup") || params.get("mode") === "signup" ? "sign-up" : "sign-in";
  const [activeZoneId, setActiveZoneId] = useState("general");
  const [toast, setToast] = useState<string | null>(null);

  // Verification state for sign-up
  const [verificationType, setVerificationType] = useState<VerificationType>(null);

  // Verification state for sign-in
  const [signInVerificationType, setSignInVerificationType] = useState<VerificationType>(null);

  // OAuth sign-up completion (Google/Discord accounts that still need a gamertag)
  const [oauthHandle, setOauthHandle] = useState("");
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [oauthBusy, setOauthBusy] = useState(false);

  // Password reset flow (email code -> new password)
  const [resetStep, setResetStep] = useState<"code" | "password" | null>(null);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetShowPassword, setResetShowPassword] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const nextParam = params.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/app";

  // Clerk v6 hooks return a signal wrapper; useClerkAuthHooks unwraps the
  // resources so `.password()`, `.verifications`, `.mfa` and `.finalize()` exist.
  // The signal hook stays subscribed, so the resource updates across OTP steps.
  const signIn = clerkSignIn as ClerkSignIn | null;
  const signUp = clerkSignUp as ClerkSignUp | null;

  // A new Google/Discord user can land here after the OAuth callback when
  // Clerk still needs a username for the account.
  const oauthMissingFields: string[] = signUp?.id ? (signUp.missingFields ?? []) : [];
  // Only a completed provider handshake (status "verified") counts. A sign-up
  // attempt left behind by a cancelled redirect is still "unverified" and must
  // not show the gamertag form on the sign-in page.
  const pendingOAuthSignUp = Boolean(
    signUp?.id &&
      signUp.status === "missing_requirements" &&
      oauthMissingFields.includes("username") &&
      signUp.verifications?.externalAccount?.status === "verified"
  );

  const oauthValidationError = validateUsername(oauthHandle);
  const [oauthAvailability, setOauthAvailability] = useState<{
    available: boolean;
    valid?: boolean;
    message: string;
  } | null>(null);
  const [oauthChecking, setOauthChecking] = useState(false);

  // Live uniqueness check while the new OAuth account chooses a gamertag.
  useEffect(() => {
    if (!pendingOAuthSignUp) return;
    if (!oauthHandle.trim() || oauthValidationError) {
      setOauthAvailability(null);
      setOauthChecking(false);
      return;
    }
    setOauthChecking(true);
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const result = await checkUsername(usernameLower(oauthHandle));
      if (cancelled) return;
      setOauthChecking(false);
      setOauthAvailability(
        result ?? { available: true, valid: true, message: "Username available" }
      );
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [oauthHandle, oauthValidationError, pendingOAuthSignUp]);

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

  // HandleSSOCallback sends OAuth sign-ins that still need a second factor or
  // a password reset back to this page. Resume them once so the verification
  // UI or finalize step can finish.
  const resumedSignInRef = useRef("");
  useEffect(() => {
    if (!isLoaded || isSignedIn || !signIn) return;
    const status = signIn.status;
    if (
      status !== "complete" &&
      status !== "needs_second_factor" &&
      status !== "needs_client_trust"
    ) {
      return;
    }
    if (status !== "complete" && signInVerificationType) return;
    const key = `${signIn.id}:${status}`;
    if (resumedSignInRef.current === key) return;
    resumedSignInRef.current = key;
    void guard(() => continueSignIn(signIn)).then((message) => {
      if (message && message !== "VERIFICATION_REQUIRED") setToast(message);
    });
  }, [isLoaded, isSignedIn, signIn, signInVerificationType]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function finishSignIn(currentSignIn: ClerkSignIn): Promise<string | null> {
    if (typeof currentSignIn.finalize !== "function") return "Cannot finalize sign-in.";
    const finalizeResult = await currentSignIn.finalize();
    return errorMessage(finalizeResult?.error);
  }

  async function startSignInChallenge(currentSignIn: ClerkSignIn): Promise<string | null> {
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
  }

  async function continueSignIn(currentSignIn: ClerkSignIn): Promise<string | null> {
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
  }

  async function finishSignUp(currentSignUp: ClerkSignUp): Promise<string | null> {
    if (typeof currentSignUp.finalize !== "function") return "Cannot finalize sign-up.";
    const finalizeResult = await currentSignUp.finalize();
    return errorMessage(finalizeResult?.error);
  }

  async function continueSignUp(currentSignUp: ClerkSignUp): Promise<string | null> {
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
  }

  const handleSignIn = async (identifierInput: string, password: string): Promise<string | null> => {
    const trimmed = identifierInput.trim();
    if (!trimmed) return "Enter your email or gamertag.";
    let identifier = trimmed;
    // A leading "@" is always a gamertag ("@trishit"); an email contains "@"
    // somewhere in the middle.
    const looksLikeEmail = trimmed.includes("@") && !trimmed.startsWith("@");
    if (looksLikeEmail) {
      if (!EMAIL.test(trimmed)) return "Enter a valid email address.";
      identifier = trimmed.toLowerCase();
    } else {
      // Clerk accepts the username as a sign-in identifier too; normalise the
      // same way usernames are stored (strip leading @, lowercase).
      const usernameError = validateUsername(trimmed);
      if (usernameError) return usernameError;
      identifier = usernameLower(trimmed);
    }
    if (password.length < 1) return "Enter your password.";
    if (!signIn) return "Clerk not configured.";

    return guard(async () => {
      const attempt = await signIn.password({ identifier, password });
      const error = errorMessage(attempt?.error);
      if (error) return error;
      return continueSignIn(signIn);
    });
  };

  const handleOAuth = async (provider: OAuthProvider): Promise<string | null> => {
    const resource = mode === 'sign-up' ? signUp : signIn;
    if (!resource || typeof resource.sso !== 'function') return "Clerk not configured.";
    const strategy =
      provider === 'google'
        ? 'oauth_google'
        : provider === 'discord'
          ? 'oauth_discord'
          : 'oauth_github';
    rememberOAuthProvider(provider);
    const redirectCallbackUrl = `/sso-callback?next=${encodeURIComponent(safeNext)}&provider=${provider}`;
    const message = await guard(async () => {
      const result = await resource.sso({
        strategy,
        redirectUrl: safeNext,
        redirectCallbackUrl,
      });
      return errorMessage(result?.error);
    });
    if (message) clearRememberedOAuthProvider();
    return message;
  };

  const completeOAuthSignUp = async (event: FormEvent) => {
    event.preventDefault();
    if (oauthBusy || !signUp) return;
    const username = usernameLower(oauthHandle);
    const usernameError = validateUsername(username);
    if (usernameError) {
      setOauthError(usernameError);
      return;
    }
    if (oauthAvailability && !oauthAvailability.available) {
      setOauthError(oauthAvailability.message || "Username is not available.");
      return;
    }
    setOauthBusy(true);
    setOauthError(null);
    try {
      const availability = await checkUsername(username);
      if (availability && !availability.available) {
        setOauthError(availability.message || "Username already taken");
        return;
      }
      const updateResult = await signUp.update({ username });
      const updateError = errorMessage(updateResult?.error);
      if (updateError) {
        setOauthError(updateError);
        return;
      }
      const next = await continueSignUp(signUp);
      if (next) setOauthError(next);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Could not finish creating your account. Please try again.";
      setOauthError(message);
    } finally {
      setOauthBusy(false);
    }
  };

  const beginPasswordReset = async (identifierInput: string): Promise<string | null> => {
    if (!signIn) return "Clerk not configured.";
    const trimmed = identifierInput.trim();
    const looksLikeEmail = trimmed.includes("@") && !trimmed.startsWith("@");
    if (!looksLikeEmail || !EMAIL.test(trimmed)) {
      return "Enter your account email in the first field, then choose Forgot password.";
    }
    const email = trimmed.toLowerCase();
    return guard(async () => {
      const created = await signIn.create({ identifier: email });
      const createError = errorMessage(created?.error);
      if (createError) return createError;
      const sent = await signIn.resetPasswordEmailCode?.sendCode();
      const sendError = errorMessage(sent?.error);
      if (sendError) return sendError;
      setResetEmail(email);
      setResetCode("");
      setResetNewPassword("");
      setResetError(null);
      setResetNotice(null);
      setResetStep("code");
      return null;
    });
  };

  const handleResetVerify = async (event: FormEvent) => {
    event.preventDefault();
    if (resetBusy || !signIn) return;
    const code = resetCode.replace(/\s+/g, "");
    if (code.length !== 6) {
      setResetError("Enter the 6-digit code from your email.");
      return;
    }
    setResetBusy(true);
    setResetError(null);
    setResetNotice(null);
    try {
      const result = await signIn.resetPasswordEmailCode.verifyCode({ code });
      const message = errorMessage(result?.error);
      if (message) {
        setResetError(message);
        return;
      }
      setResetStep("password");
    } catch (error) {
      setResetError(error instanceof Error && error.message ? error.message : "Could not verify that code.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleResetResend = async () => {
    if (resetBusy || !signIn) return;
    setResetBusy(true);
    setResetError(null);
    setResetNotice(null);
    try {
      const result = await signIn.resetPasswordEmailCode.sendCode();
      const message = errorMessage(result?.error);
      if (message) setResetError(message);
      else setResetNotice(`A new code was sent to ${resetEmail}.`);
    } catch (error) {
      setResetError(error instanceof Error && error.message ? error.message : "Could not resend the code.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleResetSubmitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (resetBusy || !signIn) return;
    if (resetNewPassword.length < MIN_PASSWORD_LENGTH) {
      setResetError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setResetBusy(true);
    setResetError(null);
    try {
      const result = await signIn.resetPasswordEmailCode.submitPassword({
        password: resetNewPassword,
      });
      const message = errorMessage(result?.error);
      if (message) {
        setResetError(message);
        return;
      }
      const next = await continueSignIn(signIn);
      if (next) setResetError(next);
      else setResetStep(null);
    } catch (error) {
      setResetError(error instanceof Error && error.message ? error.message : "Could not update your password.");
    } finally {
      setResetBusy(false);
    }
  };

  const cancelPasswordReset = () => {
    if (signIn && typeof signIn.reset === "function") void signIn.reset();
    setResetStep(null);
    setResetError(null);
    setResetNotice(null);
    setResetCode("");
    setResetNewPassword("");
  };

  const cancelOAuthSignUp = async () => {
    if (signUp && typeof signUp.reset === "function") await signUp.reset();
    setOauthHandle("");
    setOauthError(null);
    setOauthAvailability(null);
    setOauthChecking(false);
    navigate(`/login?next=${encodeURIComponent(safeNext)}`, { replace: true });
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
    const target = screen === "sign-up" ? "/signup" : "/login";
    const query = new URLSearchParams();
    const next = params.get("next");
    if (next) query.set("next", next);
    const plan = params.get("plan");
    if (plan) query.set("plan", plan);
    const search = query.toString();
    setVerificationType(null);
    setSignInVerificationType(null);
    // Drop ?mode=signup when switching to sign-in so a refresh or share lands
    // on the sign-in form, not back on sign-up.
    navigate(`${target}${search ? `?${search}` : ""}`, { replace: true });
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

  if (!isLoaded || isSignedIn) return null;

  if (resetStep) {
    return (
      <div className="wryx-workshop auth-theme-scope relative min-h-screen w-full flex flex-col p-gutter-md sm:p-gutter-xl">
        <AuthBackdrop />
        <div className="relative z-20 flex justify-end mb-4">
          <ThemeTogglePill layoutId="auth-reset-theme-thumb" />
        </div>
        <div className="relative z-10 flex-1 flex items-center justify-center">
        <form
          onSubmit={resetStep === "code" ? handleResetVerify : handleResetSubmitPassword}
          className="w-full max-w-[420px] rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex items-center gap-gutter-sm">
            <span className="w-10 h-10 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
              <Icon name="lock_reset" size={20} />
            </span>
            <div className="flex flex-col min-w-0">
              <h1 className="font-display text-title-lg text-dark-on-surface">
                {resetStep === "code" ? "Reset your password" : "Choose a new password"}
              </h1>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                {resetStep === "code"
                  ? `Enter the 6-digit code sent to ${resetEmail}.`
                  : "Use at least 8 characters."}
              </p>
            </div>
          </div>

          {resetStep === "code" ? (
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="reset-code" className="font-label text-label-md text-dark-on-surface">
                Reset code
              </label>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={resetCode}
                onChange={(event) => {
                  setResetCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 6));
                  setResetError(null);
                }}
                maxLength={6}
                placeholder="123456"
                autoFocus
                className="w-full px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-mono text-mono-md tracking-[0.4em] text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
              />
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="reset-password" className="font-label text-label-md text-dark-on-surface">
                New password
              </label>
              <div className="relative">
                <input
                  id="reset-password"
                  type={resetShowPassword ? "text" : "password"}
                  value={resetNewPassword}
                  onChange={(event) => {
                    setResetNewPassword(event.target.value);
                    setResetError(null);
                  }}
                  placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                  autoComplete="new-password"
                  autoFocus
                  className="w-full pl-gutter-md pr-10 py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                />
                <button
                  type="button"
                  onClick={() => setResetShowPassword((prev) => !prev)}
                  aria-label={resetShowPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-on-surface-variant hover:text-dark-secondary"
                >
                  <Icon name={resetShowPassword ? "visibility_off" : "visibility"} size={18} />
                </button>
              </div>
            </div>
          )}

          {resetNotice && (
            <p role="status" className="font-body text-body-sm text-online">
              {resetNotice}
            </p>
          )}
          {resetError && (
            <p role="alert" className="font-body text-body-sm text-dark-error">
              {resetError}
            </p>
          )}

          <div id="clerk-captcha" />

          <button
            type="submit"
            disabled={resetBusy}
            className="w-full py-gutter-md rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity flex items-center justify-center gap-gutter-sm disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="font-label text-label-lg">
              {resetBusy
                ? "Please wait..."
                : resetStep === "code"
                  ? "Verify code"
                  : "Update password & sign in"}
            </span>
            <Icon name="arrow_forward" size={18} />
          </button>

          <div className="flex items-center justify-between gap-gutter-sm">
            {resetStep === "code" ? (
              <button
                type="button"
                onClick={() => void handleResetResend()}
                disabled={resetBusy}
                className="font-label text-label-md text-dark-secondary hover:underline disabled:opacity-60"
              >
                Resend code
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={cancelPasswordReset}
              className="font-label text-label-md text-dark-on-surface-variant hover:text-dark-on-surface hover:underline"
            >
              Back to sign in
            </button>
          </div>
        </form>
        </div>
      </div>
    );
  }

  if (pendingOAuthSignUp) {
    return (
      <div className="wryx-workshop auth-theme-scope relative min-h-screen w-full flex flex-col p-gutter-md sm:p-gutter-xl">
        <AuthBackdrop />
        <div className="relative z-20 flex justify-end mb-4">
          <ThemeTogglePill layoutId="auth-oauth-theme-thumb" />
        </div>
        <div className="relative z-10 flex-1 flex items-center justify-center">
        <form
          onSubmit={completeOAuthSignUp}
          className="w-full max-w-[420px] rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex items-center gap-gutter-sm">
            <span className="w-10 h-10 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
              <Icon name="alternate_email" size={20} />
            </span>
            <div className="flex flex-col min-w-0">
              <h1 className="font-display text-title-lg text-dark-on-surface">
                Choose your unique gamertag
              </h1>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                Friends will find you by your @gamertag.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="oauth-handle" className="font-label text-label-md text-dark-on-surface">
              Gamertag
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-mono-md text-dark-primary">
                @
              </span>
              <input
                id="oauth-handle"
                type="text"
                value={oauthHandle}
                onChange={(event) => {
                  setOauthHandle(event.target.value.replace(/^@+/, ''));
                  setOauthError(null);
                  setOauthAvailability(null);
                }}
                maxLength={USERNAME_MAX_LENGTH + 1}
                placeholder="your_name"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoFocus
                aria-describedby="oauth-handle-help oauth-handle-feedback"
                className="w-full pl-8 pr-10 py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-mono text-mono-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
              />
              {oauthAvailability?.available && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  <Icon name="check_circle" size={18} filled className="text-online" />
                </span>
              )}
            </div>
            <p id="oauth-handle-help" className="font-body text-body-sm text-dark-on-surface-variant">
              {USERNAME_MIN_LENGTH}-{USERNAME_MAX_LENGTH} characters. Letters, numbers, _ and . only.
            </p>
            <div id="oauth-handle-feedback" aria-live="polite">
              {oauthHandle.trim() && oauthValidationError && (
                <p className="font-body text-body-sm text-dark-error">{oauthValidationError}</p>
              )}
              {oauthHandle.trim() && !oauthValidationError && oauthChecking && (
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Checking username...
                </p>
              )}
              {oauthHandle.trim() && !oauthValidationError && !oauthChecking && oauthAvailability?.available && (
                <p className="font-body text-body-sm text-online inline-flex items-center gap-1">
                  <Icon name="check_circle" size={16} filled className="text-online shrink-0" />
                  @{usernameLower(oauthHandle)} is available
                </p>
              )}
              {oauthHandle.trim() && !oauthValidationError && !oauthChecking && oauthAvailability && !oauthAvailability.available && (
                <p className="font-body text-body-sm text-dark-error">
                  {oauthAvailability.message || "Username is not available."}
                </p>
              )}
            </div>
          </div>

          {oauthError && (
            <p role="alert" className="font-body text-body-sm text-dark-error">
              {oauthError}
            </p>
          )}

          <div id="clerk-captcha" />

          <button
            type="submit"
            disabled={
              oauthBusy ||
              Boolean(oauthValidationError) ||
              oauthChecking ||
              oauthAvailability?.available !== true
            }
            className="w-full py-gutter-md rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity flex items-center justify-center gap-gutter-sm disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="font-label text-label-lg">
              {oauthBusy ? 'Setting up...' : 'Claim gamertag & continue'}
            </span>
            <Icon name="arrow_forward" size={18} />
          </button>

          <button
            type="button"
            onClick={() => void cancelOAuthSignUp()}
            className="font-label text-label-md text-dark-secondary hover:underline"
          >
            Use another account
          </button>
        </form>
        </div>
      </div>
    );
  }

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
        onSubmitSignIn={handleSignIn}
        onOAuthSignIn={handleOAuth}
        onForgotPassword={beginPasswordReset}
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
  const mode: "sign-in" | "sign-up" =
    pathname.startsWith("/signup") || params.get("mode") === "signup" ? "sign-up" : "sign-in";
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
    identifierInput: string,
    password: string,
    remember: boolean
  ): Promise<string | null> => {
    const trimmed = identifierInput.trim();
    if (!trimmed) return "Enter your email or gamertag.";
    const looksLikeEmail = trimmed.includes("@") && !trimmed.startsWith("@");
    if (looksLikeEmail) {
      if (!EMAIL.test(trimmed)) return "Enter a valid email address.";
    } else {
      const usernameError = validateUsername(trimmed);
      if (usernameError) return usernameError;
    }
    if (!password) return "Enter your password.";

    const result = await signIn(trimmed, password, remember);
    if (!result) return "No account matches that email or gamertag and password. Create one first.";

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

    // Live accounts are created by Clerk and synced into Supabase by ensureUser.
    // Local (no-Clerk) accounts stay in localStorage.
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
    const target = screen === "sign-up" ? "/signup" : "/login";
    const query = new URLSearchParams();
    const next = params.get("next");
    if (next) query.set("next", next);
    const plan = params.get("plan");
    if (plan) query.set("plan", plan);
    const search = query.toString();
    navigate(`${target}${search ? `?${search}` : ""}`, { replace: true });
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
        onSubmitSignIn={handleSignIn}
        onSubmitSignUp={handleSignUp}
        onCheckUsername={(username) => checkUsername(username)}
      />

      <AuthToast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
