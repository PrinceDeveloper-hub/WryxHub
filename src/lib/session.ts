import { useSyncExternalStore } from "react";

/**
 * Temporary local session.
 *
 * There is no auth backend in this environment yet, so this is a deliberately
 * explicit development sign-in: the credentials below are the only ones that
 * succeed, and the resulting session lives in localStorage for this browser.
 * Nothing here is a substitute for the server-side session described in
 * docs/ROADMAP.md.
 */

// Demo credentials:
// - admin@admin.com / password (admin role)
// - user@user.com / User@123 (user role)

const DEMO_CREDENTIALS = {
  "admin@admin.com": { password: "password", name: "Admin User", role: "admin" as const },
  "user@user.com": { password: "User@123", name: "Test User", role: "user" as const },
};

const STORAGE_KEY = "wryxhub.session";

export type Session = {
  email: string;
  name: string;
  role: "admin" | "user";
  issuedAt: number;
};

let current: Session | null = null;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function isSession(value: unknown): value is Session {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Session>;
  return (
    typeof candidate.email === "string" &&
    typeof candidate.name === "string" &&
    (candidate.role === "admin" || candidate.role === "user") &&
    typeof candidate.issuedAt === "number"
  );
}

function readStored(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function persist(session: Session | null) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage can be unavailable in private mode */
  }
}

function getSnapshot(): Session | null {
  if (!loaded) {
    current = readStored();
    loaded = true;
  }
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    current = readStored();
    loaded = true;
    emit();
  });
}

/** Returns the new session, or null when the credentials do not match. */
export function signIn(email: string, password: string): Session | null {
  const normalizedEmail = email.trim().toLowerCase();
  const credentials = DEMO_CREDENTIALS[normalizedEmail as keyof typeof DEMO_CREDENTIALS];
  
  if (!credentials || credentials.password !== password) return null;

  const session: Session = {
    email: normalizedEmail,
    name: credentials.name,
    role: credentials.role,
    issuedAt: Date.now(),
  };

  current = session;
  loaded = true;
  persist(session);
  emit();
  return session;
}

/** Creates a new user account and returns a session. */
export function signUp(email: string, password: string, name: string): Session | null {
  const normalizedEmail = email.trim().toLowerCase();
  
  // Simple validation
  if (normalizedEmail.length < 5) return null;
  if (password.length < 6) return null;
  if (name.trim().length < 2) return null;
  
  // Create session for the new user
  const session: Session = {
    email: normalizedEmail,
    name: name.trim(),
    role: "user" as const,
    issuedAt: Date.now(),
  };

  current = session;
  loaded = true;
  persist(session);
  emit();
  return session;
}


export function signOut() {
  current = null;
  loaded = true;
  persist(null);
  emit();
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/** Plain read for route guards that run outside a hook listener. */
export function getSession(): Session | null {
  return getSnapshot();
}