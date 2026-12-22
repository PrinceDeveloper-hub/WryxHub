import { useAuth as useClerkAuth, useUser, useSignIn, useSignUp } from "@clerk/react";
import { useLocalAuth } from "../components/LocalAuthProvider";
import { isAdminEmail } from "./adminEmails";
import { cleanUsername, validateUsername } from "../utils/username";

export type UnifiedUser = {
  id: string;
  name: string;
  email: string;
  username?: string;
  image?: string;
  role: "admin" | "user";
};

export type UnifiedSignInResult = {
  email: string;
  role: "admin" | "user";
} | null;

export type UnifiedAuth = {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: UnifiedUser | null;
  getToken: () => Promise<string | null>;
  signIn: (email: string, password: string) => Promise<UnifiedSignInResult>;
  /** Sets the signed-in account's unique gamertag (Clerk username or local store). */
  setUsername: (username: string) => Promise<{ error?: string } | null>;
  signOut: () => Promise<void>;
};

/** True when a Clerk publishable key is configured (see .env.local). */
export const clerkConfigured = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

/* -------------------------------------------------------------------------- */
/* Local (no-Clerk) auth adapter                                              */
/* -------------------------------------------------------------------------- */

function useLocalUnifiedAuth(): UnifiedAuth {
  const local = useLocalAuth();

  return {
    isLoaded: local.isLoaded,
    isSignedIn: local.isSignedIn,
    user: local.user
      ? {
          id: local.user.id,
          name: local.user.name,
          email: local.user.email,
          username: local.user.username,
          image: local.user.image,
          role: local.user.role === "admin" ? "admin" : "user",
        }
      : null,
    getToken: async () => null,
    signIn: async (email, password) => {
      const result = await local.signIn(email, password);
      return result ? { email: result.email, role: result.role } : null;
    },
    setUsername: async (username) => {
      const result = await local.setUsername(username);
      return result ? null : { error: "Could not claim that username. Try another one." };
    },
    signOut: async () => {
      local.signOut();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Clerk-backed auth                                                          */
/* -------------------------------------------------------------------------- */

function clerkRole(user: {
  publicMetadata?: unknown;
  primaryEmailAddress?: { emailAddress?: string } | null;
}): UnifiedUser["role"] {
  const metadata = user.publicMetadata as { role?: unknown } | undefined;
  if (metadata?.role === "admin") return "admin";
  if (isAdminEmail(user.primaryEmailAddress?.emailAddress)) return "admin";
  return "user";
}

function useClerkUnifiedAuth(): UnifiedAuth {
  const { isLoaded, isSignedIn, getToken, signOut } = useClerkAuth();
  const { user } = useUser();
  const { signIn } = useSignIn();

  return {
    isLoaded,
    isSignedIn: Boolean(isSignedIn),
    user: user
      ? {
          id: user.id,
          name:
            [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
            user.username ||
            user.primaryEmailAddress?.emailAddress?.split("@")[0] ||
            "Member",
          email: user.primaryEmailAddress?.emailAddress ?? "",
          username: user.username ?? undefined,
          image: user.imageUrl,
          role: clerkRole(user),
        }
      : null,
    getToken,
    signIn: async (email, password) => {
      if (!signIn) return null;
      try {
        const attempt = await signIn.password({ identifier: email, password });
        if (attempt.error) return null;
        if (signIn.status !== "complete") return null;
        const finalized = await signIn.finalize();
        if (finalized.error) return null;
        return {
          email,
          role: isAdminEmail(email) ? "admin" : "user",
        };
      } catch {
        return null;
      }
    },
    setUsername: async (username) => {
      if (!user) return { error: "You must be signed in to choose a username." };
      const clean = cleanUsername(username);
      const validationError = validateUsername(clean);
      if (validationError) return { error: validationError };
      try {
        await user.update({ username: clean.toLowerCase() });
        return null;
      } catch (error) {
        const apiError = error as {
          code?: string;
          errors?: Array<{ code?: string; longMessage?: string; message?: string }>;
          longMessage?: string;
          message?: string;
        };
        const nested = apiError.errors?.[0];
        const code = nested?.code || apiError.code;
        if (
          code === "form_identifier_exists" ||
          code === "form_identifier_taken" ||
          code === "form_username_taken"
        ) {
          return { error: "That username is already taken. Try another one." };
        }
        if (code === "form_username_invalid_length" || code === "form_username_invalid_character") {
          return { error: "Use 3-20 letters, numbers, _ or . only." };
        }
        return {
          error:
            nested?.longMessage ||
            nested?.message ||
            apiError.longMessage ||
            apiError.message ||
            "Could not set that username. Try another one.",
        };
      }
    },
    signOut,
  };
}

/**
 * Unified auth hook.
 *
 * Which implementation runs is decided once per build from the env, so hook
 * order never changes: Clerk when a publishable key exists, localStorage for
 * the offline demo otherwise.
 */
export const useAuth: () => UnifiedAuth = clerkConfigured
  ? useClerkUnifiedAuth
  : useLocalUnifiedAuth;

export function useRequireAuth() {
  const auth = useAuth();
  return { ...auth, isLoading: !auth.isLoaded };
}

/**
 * Clerk-specific auth hook exposing headless `useSignIn` / `useSignUp`.
 * Only available when `clerkConfigured` is true.
 */
export function useClerkAuthHooks() {
  if (!clerkConfigured) {
    return { signIn: null, signUp: null };
  }
  // Clerk v6 hooks return a signal wrapper (`{ signIn, errors, fetchStatus }`).
  // Callers need the resource itself so they can call `.password()`, `.finalize()`, etc.
  const signInSignal = useSignIn();
  const signUpSignal = useSignUp();
  return { signIn: signInSignal.signIn, signUp: signUpSignal.signUp };
}
