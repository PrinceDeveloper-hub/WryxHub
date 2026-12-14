import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AuthView, type AuthSubmitResult } from "@/views/AuthView";
import { useAuth, useClerkAuthHooks } from "@/lib/auth";
import { useClerk } from "@clerk/react";
import { convexClient } from "@/lib/convexClient";
import { api } from "../../convex/_generated/api";
import { IMAGES, INITIAL_ZONES } from "@/data/mockData";
import { Icon } from "@/components/Icon";
import type { WorkspaceScreen } from "@/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Clerk v6 signals - types not exported, use any
type ClerkSignIn = any;
type ClerkSignUp = any;

/**
 * WryxHub sign-in / sign-up page using the AuthView layout with Clerk auth.
 * The UI comes from views/AuthView.tsx (3D showcase + form). This page wires
 * the form submissions to Clerk's useSignIn / useSignUp headlessly.
 */
export default function Login() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signIn: clerkSignInSignal, signUp: clerkSignUpSignal } = useClerkAuthHooks();
  const clerk = useClerk();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<"sign-in" | "sign-up">(
    params.get("mode") === "signup" ? "sign-up" : "sign-in"
  );
  const [activeZoneId, setActiveZoneId] = useState("general");
  const [toast, setToast] = useState<string | null>(null);

  // Use Convex client directly (works on public routes without auth)
  const syncClerkUser = convexClient
    ? async (args: { clerkId: string; email: string; name: string; image?: string; role?: "admin" | "user" }) => {
        if (!convexClient) return;
        return await convexClient.mutation(api.users.syncClerkUser, args);
      }
    : async () => {};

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

    const attemptSessionId =
      (attempt as { createdSessionId?: string }).createdSessionId ||
      (signIn as { createdSessionId?: string }).createdSessionId;
    if (attemptSessionId) {
      try {
        await clerk.setActive({ session: attemptSessionId });
      } catch (e) {
        console.error("[Login] setActive failed:", e);
      }
    } else {
      const finalizeResult = await signIn.finalize();
      if (finalizeResult.createdSessionId) {
        try {
          await clerk.setActive({ session: finalizeResult.createdSessionId });
        } catch (e) {
          console.error("[Login] setActive failed:", e);
        }
      }
    }

    // Sync user to Convex
    try {
      const user = signIn?.user;
      if (user) {
        await syncClerkUser({
          clerkId: user.id,
          email,
          name: user.firstName && user.lastName
            ? `${user.firstName} ${user.lastName}`.trim()
            : user.username || email.split("@")[0],
          image: user.imageUrl,
          role: user.publicMetadata?.role === "admin" ? "admin" : "user",
        });
        console.log("[Login] User synced to Convex (sign-in)");
      }
    } catch (e) {
      console.error("[Login] Failed to sync user to Convex:", e);
    }

    navigate(safeNext, { replace: true });
    return null;
  };

  const handleSignUp = async (payload: AuthSubmitResult): Promise<string | null> => {
    if (payload.fullName.length < 2) return "Full name must be at least 2 characters.";
    if (!EMAIL.test(payload.email)) return "Enter a valid email address.";
    if (payload.password.length < 15) return "Password must be at least 15 characters.";
    if (!signUp) return "Clerk not configured.";

    const attempt = await signUp.password({
      emailAddress: payload.email,
      password: payload.password,
      username: payload.gamertag?.replace(/^@/, "") ?? payload.email.split("@")[0],
      firstName: payload.fullName.split(" ")[0],
      lastName: payload.fullName.split(" ").slice(1).join(" "),
    });

    if (attempt.error) return attempt.error.longMessage ?? attempt.error.message;

    // Complete verifications (email + phone)
    const verifyResult = await walkSignUpToCompletion(signUp);
    if (verifyResult) return verifyResult;

    const finalizeSessionId =
      (signUp as { createdSessionId?: string }).createdSessionId;
    if (finalizeSessionId) {
      await clerk.setActive({ session: finalizeSessionId });
    } else {
      const finalizeResult = await signUp.finalize();
      if (finalizeResult.createdSessionId) {
        await clerk.setActive({ session: finalizeResult.createdSessionId });
      }
    }

    // Sync user to Convex
    try {
      const user = signUp?.user;
      if (user) {
        await syncClerkUser({
          clerkId: user.id,
          email: payload.email,
          name: payload.fullName,
          image: user.imageUrl,
          role: "user",
        });
        console.log("[Login] User synced to Convex");
      }
    } catch (e) {
      console.error("[Login] Failed to sync user to Convex:", e);
    }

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

/**
 * Walks the Clerk sign-up through email + phone verification.
 * Returns error message if failed, null if ready for finalize.
 */
async function walkSignUpToCompletion(signUp: ClerkSignUp): Promise<string | null> {
  if (!signUp) return "Clerk not configured.";
  if (signUp.status === "complete") return null;

  // Email verification
  if (signUp.unverifiedFields.includes("email_address")) {
    const result = await signUp.verifications.sendEmailCode();
    if (result.error) return result.error.longMessage ?? result.error.message;
    return null; // UI should show email code input
  }

  // Phone verification
  if (signUp.unverifiedFields.includes("phone_number")) {
    const result = await signUp.verifications.sendPhoneCode();
    if (result.error) return result.error.longMessage ?? result.error.message;
    return null; // UI should show phone code input
  }

  if (signUp.missingFields.length > 0) {
    const missing = signUp.missingFields.join(", ");
    return `Add ${missing} to finish creating your account.`;
  }

  if (signUp.status === "abandoned") return "This sign-up expired. Start again with a fresh email address.";

  return "Sign-up needs an extra step that this demo cannot complete.";
}