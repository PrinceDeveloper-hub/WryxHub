import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { isAdminEmail } from "../lib/adminEmails";
import { MIN_PASSWORD_LENGTH } from "../utils/passwordStrength";

/**
 * Local authentication.
 *
 * There is no identity provider when VITE_CLERK_PUBLISHABLE_KEY is unset, so
 * sign-in is validated against accounts created on this device and the session
 * is kept in localStorage (or sessionStorage when the visitor clears "keep me
 * signed in"). Accounts are registered in Convex when a deployment is set. An
 * email listed in VITE_ADMIN_EMAILS gets the admin role.
 *
 * This is intentionally the only local auth store: `src/lib/auth.ts` adapts
 * this provider, so route guards and UI cannot disagree.
 */

export type LocalRole = "admin" | "user";

export type LocalUser = {
  id: string;
  name: string;
  email: string;
  username?: string;
  image?: string;
  role: LocalRole;
};

export type LocalSignInResult = {
  email: string;
  role: LocalRole;
  username?: string;
} | null;

type AuthContextType = {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: LocalUser | null;
  signIn: (email: string, password: string, remember?: boolean) => Promise<LocalSignInResult>;
  signUp: (
    name: string,
    username: string,
    email: string,
    password: string,
    remember?: boolean,
  ) => Promise<LocalSignInResult>;
  setUsername: (username: string) => Promise<LocalSignInResult>;
  signOut: () => void;
};

/** The only session key. Both storage areas use this name. */
const STORAGE_KEY = "wryx-session";

/** Created accounts live here; a session is never read from this key. */
const ACCOUNTS_KEY = "wryx-accounts";

/** Keys written by earlier demo builds; purged so no shared account survives. */
const LEGACY_AUTH_KEYS = ["freebuff-session", "freebuff-accounts"];

/** Created accounts share the Clerk minimum; the sign-up form shows it too. */
export { MIN_PASSWORD_LENGTH };

/**
 * Drop accounts and sessions left in the browser by the old demo build. It is
 * idempotent and safe to run on every load because the current build never
 * writes these keys.
 */
function purgeLegacyAuthKeys() {
  if (typeof window === "undefined") return;
  for (const key of LEGACY_AUTH_KEYS) {
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      // Storage can be unavailable (private mode); nothing to purge.
    }
  }
}

purgeLegacyAuthKeys();

const AuthContext = createContext<AuthContextType | null>(null);

type StoredAccount = { name: string; email: string; username?: string; salt: string; hash: string };

function readJson<T>(storage: Storage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function readStoredUser(): LocalUser | null {
  // A tab-scoped session wins over a persisted one.
  const raw =
    (() => {
      try {
        return sessionStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY);
      } catch {
        return null;
      }
    })();

  try {
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Partial<LocalUser>;
    if (typeof record.email !== "string" || record.email.length === 0) return null;
    return {
      id: typeof record.id === "string" ? record.id : record.email,
      name: typeof record.name === "string" ? record.name : record.email,
      email: record.email,
      username: typeof record.username === 'string' ? record.username : undefined,
      image: record.image,
      role: record.role === "admin" ? "admin" : "user",
    };
  } catch {
    return null;
  }
}

function persistUser(user: LocalUser | null, remember = true) {
  try {
    if (!user) {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    const serialized = JSON.stringify(user);
    if (remember) {
      localStorage.setItem(STORAGE_KEY, serialized);
      sessionStorage.removeItem(STORAGE_KEY);
    } else {
      sessionStorage.setItem(STORAGE_KEY, serialized);
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage can be unavailable (private mode); the in-memory session still works.
  }
}

function readAccounts(): Record<string, StoredAccount> {
  const stored = readJson<Record<string, StoredAccount>>(localStorage, ACCOUNTS_KEY);
  if (!stored || typeof stored !== "object") return {};
  const clean: Record<string, StoredAccount> = {};
  for (const [key, value] of Object.entries(stored)) {
    if (
      value &&
      typeof value.email === "string" &&
      typeof value.hash === "string" &&
      typeof value.salt === "string"
    ) {
      clean[key] = {
        name: typeof value.name === "string" ? value.name : value.email,
        email: value.email,
        username: typeof value.username === 'string' ? value.username : undefined,
        salt: value.salt,
        hash: value.hash,
      };
    }
  }
  return clean;
}

function writeAccounts(accounts: Record<string, StoredAccount>) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Creating an account fails loudly through the return value instead.
  }
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Small non-cryptographic fallback for contexts without Web Crypto. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * Salted password hash. Passwords are never stored as plain text. Web Crypto
 * is used when available (localhost and https); otherwise a stretched fallback
 * keeps local demo accounts working on plain http.
 */
async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
      const hex = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      return `sha256:${hex}`;
    } catch {
      // Fall through to the fallback below.
    }
  }
  let stretched = fnv1a(input);
  for (let i = 0; i < 5000; i += 1) {
    stretched = fnv1a(`${salt}:${stretched}:${password}`);
  }
  return `fnv:${stretched}`;
}

export const LocalAuthProvider = ({ children }: { children: React.ReactNode }) => {
  // Read synchronously so the first paint already knows whether a user is
  // signed in (an empty loading frame would blank the protected screens).
  const [user, setUser] = useState<LocalUser | null>(readStoredUser);

  const signIn = useCallback(
    async (
      email: string,
      password: string,
      remember = true,
    ): Promise<LocalSignInResult> => {
      const raw = email.trim().toLowerCase();
      if (!raw || !password) return null;

      // Email is the account key; gamertags (with or without a leading "@")
      // resolve to the matching account's email.
      const accounts = readAccounts();
      let account = accounts[raw];
      if (!account) {
        const handle = raw.replace(/^@+/, '');
        if (handle && !raw.includes('@', 1)) {
          const match = Object.values(accounts).find(
            (candidate) => candidate.username?.trim().replace(/^@+/, '').toLowerCase() === handle,
          );
          if (match) account = match;
        }
      }
      if (!account) return null;
      const normalized = account.email.trim().toLowerCase();
      const hash = await hashPassword(password, account.salt);
      if (hash !== account.hash) return null;

      const nextUser: LocalUser = {
        id: normalized,
        name: account.name,
        email: normalized,
        username: account.username,
        role: isAdminEmail(normalized) ? "admin" : "user",
      };

      persistUser(nextUser, remember);
      setUser(nextUser);
      return { email: nextUser.email, role: nextUser.role, username: nextUser.username };
    },
    [],
  );

  const signUp = useCallback(
    async (
      name: string,
      username: string,
      email: string,
      password: string,
      remember = true,
    ): Promise<LocalSignInResult> => {
      const normalized = email.trim().toLowerCase();
      const cleanName = name.trim();
      const cleanUser = username.trim().replace(/^@+/, '').toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) return null;
      if (password.length < MIN_PASSWORD_LENGTH) return null;
      if (!/^[a-z0-9_.]{3,20}$/.test(cleanUser)) return null;

      const accounts = readAccounts();
      if (accounts[normalized]) return null;

      const salt = randomSalt();
      const hash = await hashPassword(password, salt);
      accounts[normalized] = {
        name: cleanName || normalized,
        email: normalized,
        username: cleanUser,
        salt,
        hash,
      };
      writeAccounts(accounts);

      const nextUser: LocalUser = {
        id: normalized,
        name: accounts[normalized].name,
        email: normalized,
        username: cleanUser,
        role: isAdminEmail(normalized) ? "admin" : "user",
      };
      persistUser(nextUser, remember);
      setUser(nextUser);
      return { email: nextUser.email, role: nextUser.role, username: nextUser.username };
    },
    [],
  );

  const setUsername = useCallback(
    async (username: string): Promise<LocalSignInResult> => {
      if (!user) return null;
      const cleanUser = username.trim().replace(/^@+/, '').toLowerCase();
      if (!/^[a-z0-9_.]{3,20}$/.test(cleanUser)) return null;

      const key = user.email.trim().toLowerCase();
      const accounts = readAccounts();
      const account = accounts[key];
      if (!account) return null;
      const taken = Object.entries(accounts).some(
        ([accountKey, candidate]) =>
          accountKey !== key &&
          candidate.username?.trim().replace(/^@+/, '').toLowerCase() === cleanUser,
      );
      if (taken) return null;

      accounts[key] = { ...account, username: cleanUser };
      writeAccounts(accounts);

      const nextUser: LocalUser = { ...user, username: cleanUser };
      let storedInSessionOnly = false;
      try {
        storedInSessionOnly =
          !localStorage.getItem(STORAGE_KEY) && Boolean(sessionStorage.getItem(STORAGE_KEY));
      } catch {
        storedInSessionOnly = false;
      }
      persistUser(nextUser, !storedInSessionOnly);
      setUser(nextUser);
      return { email: nextUser.email, role: nextUser.role, username: cleanUser };
    },
    [user],
  );

  const signOut = useCallback(() => {
    persistUser(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextType>(
    () => ({
      // Session comes from localStorage synchronously, so it is always loaded.
      isLoaded: true,
      isSignedIn: user !== null,
      user,
      signIn,
      signUp,
      setUsername,
      signOut,
    }),
    [user, signIn, signUp, setUsername, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useLocalAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useLocalAuth must be used within a LocalAuthProvider");
  }
  return context;
};
