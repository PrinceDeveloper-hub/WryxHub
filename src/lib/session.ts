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

export const ADMIN_EMAIL = "admin@admin.com";
const ADMIN_PASSWORD = "password";

const STORAGE_KEY = "wryxhub.session";

export type Session = {
  email: string;
  name: string;
  role: "admin";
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
    candidate.role === "admin" &&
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
  const matchesEmail = email.trim().toLowerCase() === ADMIN_EMAIL;
  if (!matchesEmail || password !== ADMIN_PASSWORD) return null;

  const session: Session = {
    email: ADMIN_EMAIL,
    name: "Maya Okafor",
    role: "admin",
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
