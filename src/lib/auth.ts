import { useAuth as useClerkAuth, useUser, useSignIn, useSignUp } from "@clerk/react";
import { useSyncExternalStore } from "react";

export type UnifiedUser = {
  id: string;
  name: string;
  email: string;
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
  signOut: () => Promise<void>;
};

/** True when a Clerk publishable key is configured (see .env.local). */
export const clerkConfigured = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

/**
 * Comma-separated emails in VITE_CLERK_ADMIN_EMAILS are treated as admins even
 * when the Clerk account has no `publicMetadata.role === "admin"`.
 */
const adminEmails = String(import.meta.env.VITE_CLERK_ADMIN_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

const isAdminEmail = (email?: string | null) =>
  Boolean(email && adminEmails.includes(email.trim().toLowerCase()));

const DEMO_ADMIN_EMAIL = "admin@admin.com";
const DEMO_ADMIN_PASSWORD = "password";

/* -------------------------------------------------------------------------- */
/* Local (no-Clerk) session store                                             */
/* -------------------------------------------------------------------------- */

export type LocalSession = {
  email: string;
  name?: string;
  role: "admin" | "user";
};

const SESSION_KEY = "freebuff-session";

function readLocalSession(): LocalSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as LocalSession) : null;
  } catch {
    return null;
  }
}

// Cache the parsed session so useSyncExternalStore gets a stable snapshot
// (JSON.parse would return a fresh object on every read and loop forever).
let localSessionSnapshot: LocalSession | null = readLocalSession();
const localSessionListeners = new Set<() => void>();

function publishLocalSession() {
  localSessionSnapshot = readLocalSession();
  localSessionListeners.forEach((listener) => listener());
}

function subscribeLocalSession(listener: () => void) {
  localSessionListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_KEY) publishLocalSession();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    localSessionListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Writes the demo session used when Clerk is not configured. */
export function setLocalSession(session: LocalSession) {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  publishLocalSession();
}

export function clearLocalSession() {
  window.localStorage.removeItem(SESSION_KEY);
  publishLocalSession();
}

function useLocalUnifiedAuth(): UnifiedAuth {
  const session = useSyncExternalStore(
    subscribeLocalSession,
    () => localSessionSnapshot,
    () => null,
  );

  return {
    isLoaded: true,
    isSignedIn: session !== null,
    user: session
      ? {
          id: session.email,
          name:
            session.name?.trim() ||
            session.email.split("@")[0] ||
            "Member",
          email: session.email,
          image: undefined,
          role: session.role ?? "user",
        }
      : null,
    getToken: async () => null,
    signIn: async (email) => {
      const role: UnifiedUser["role"] =
        email.toLowerCase() === DEMO_ADMIN_EMAIL || isAdminEmail(email)
          ? "admin"
          : "user";
      setLocalSession({ email, role });
      return { email, role };
    },
    signOut: async () => {
      clearLocalSession();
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
          image: user.imageUrl,
          role: clerkRole(user),
        }
      : null,
    getToken,
    signIn: async (email, password) => {
      if (!signIn) return null;
      try {
        const attempt = await signIn.password({ identifier: email, password });
        // Clerk v6 returns { error, createdSessionId? } but types don't include createdSessionId
        const attemptAny = attempt as { error: unknown; createdSessionId?: string };
        if (attemptAny.error) return null;
        if (!attemptAny.createdSessionId) return null;
        await signIn.finalize();
        return {
          email,
          role: isAdminEmail(email) ? "admin" : "user",
        };
      } catch {
        return null;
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

export { DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD };

/**
 * Clerk-specific auth hook exposing headless `useSignIn` / `useSignUp`.
 * Only available when `clerkConfigured` is true.
 */
export function useClerkAuthHooks() {
  if (!clerkConfigured) {
    return { signIn: null, signUp: null };
  }
  return { signIn: useSignIn(), signUp: useSignUp() };
}
