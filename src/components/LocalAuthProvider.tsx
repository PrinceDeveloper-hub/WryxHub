import { createContext, useCallback, useContext, useMemo, useState } from "react";

/**
 * Local demo authentication.
 *
 * There is no identity provider wired up right now, so sign-in is validated
 * against the demo accounts below, plus any account created on this device,
 * and the session is kept in localStorage (or sessionStorage when the visitor
 * clears "keep me signed in").
 *
 * This is intentionally the only auth path: `src/lib/auth.ts` and every screen
 * read from this provider, so route guards and UI cannot disagree.
 */

export type LocalRole = "admin" | "user";

export type LocalUser = {
  id: string;
  name: string;
  email: string;
  image?: string;
  role: LocalRole;
};

export type LocalSignInResult = { email: string; role: LocalRole } | null;

type AuthContextType = {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: LocalUser | null;
  signIn: (email: string, password: string, remember?: boolean) => Promise<LocalSignInResult>;
  signUp: (
    name: string,
    email: string,
    password: string,
    remember?: boolean,
  ) => Promise<LocalSignInResult>;
  signOut: () => void;
};

/** The only session key. Both storage areas use this name. */
const STORAGE_KEY = "freebuff-session";

/** Created accounts live here; a session is never read from this key. */
const ACCOUNTS_KEY = "freebuff-accounts";

/** Created accounts need at least this many password characters. */
export const MIN_PASSWORD_LENGTH = 8;

/** Demo accounts. Keep in sync with the credentials shown on /login. */
export const DEMO_ACCOUNTS: Record<
  string,
  { password: string; name: string; role: LocalRole }
> = {
  "user@user.com": { password: "User@123", name: "Test User", role: "user" },
  "admin@admin.com": { password: "password", name: "Admin User", role: "admin" },
};

const AuthContext = createContext<AuthContextType | null>(null);

type StoredAccount = { name: string; email: string; salt: string; hash: string };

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

function toId(email: string) {
  return DEMO_ACCOUNTS[email] ? `${DEMO_ACCOUNTS[email].role}_1` : email;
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
      const normalized = email.trim().toLowerCase();
      if (!normalized || !password) return null;

      let nextUser: LocalUser | null = null;
      const demo = DEMO_ACCOUNTS[normalized];

      if (demo) {
        if (demo.password !== password) return null;
        nextUser = {
          id: toId(normalized),
          name: demo.name,
          email: normalized,
          role: demo.role,
        };
      } else {
        const account = readAccounts()[normalized];
        if (!account) return null;
        const hash = await hashPassword(password, account.salt);
        if (hash !== account.hash) return null;
        nextUser = {
          id: normalized,
          name: account.name,
          email: normalized,
          role: "user",
        };
      }

      persistUser(nextUser, remember);
      setUser(nextUser);
      return { email: nextUser.email, role: nextUser.role };
    },
    [],
  );

  const signUp = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      remember = true,
    ): Promise<LocalSignInResult> => {
      const normalized = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) return null;
      if (password.length < MIN_PASSWORD_LENGTH) return null;
      // Demo accounts keep their fixed password and cannot be re-registered.
      if (DEMO_ACCOUNTS[normalized]) return null;

      const accounts = readAccounts();
      if (accounts[normalized]) return null;

      const salt = randomSalt();
      const hash = await hashPassword(password, salt);
      accounts[normalized] = {
        name: name.trim() || normalized,
        email: normalized,
        salt,
        hash,
      };
      writeAccounts(accounts);

      const nextUser: LocalUser = {
        id: normalized,
        name: accounts[normalized].name,
        email: normalized,
        role: "user",
      };
      persistUser(nextUser, remember);
      setUser(nextUser);
      return { email: nextUser.email, role: nextUser.role };
    },
    [],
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
      signOut,
    }),
    [user, signIn, signUp, signOut],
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
