import { createContext, useCallback, useContext, useMemo, useState } from "react";

/**
 * Local demo authentication.
 *
 * There is no identity provider wired up right now, so sign-in is validated
 * against the demo accounts below and the session is kept in localStorage.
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
  signIn: (email: string, password: string) => Promise<LocalSignInResult>;
  signUp: (name: string, email: string, password: string) => Promise<LocalSignInResult>;
  signOut: () => void;
};

const STORAGE_KEY = "freebuff-session";

/** Demo accounts. Keep in sync with the credentials shown on /login. */
export const DEMO_ACCOUNTS: Record<
  string,
  { password: string; name: string; role: LocalRole }
> = {
  "user@user.com": { password: "User@123", name: "Test User", role: "user" },
  "admin@admin.com": { password: "password", name: "Admin User", role: "admin" },
};

const AuthContext = createContext<AuthContextType | null>(null);

function readStoredUser(): LocalUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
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

function persistUser(user: LocalUser | null) {
  try {
    if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode); the in-memory session still works.
  }
}

function toId(email: string) {
  return DEMO_ACCOUNTS[email] ? `${DEMO_ACCOUNTS[email].role}_1` : email;
}

export const LocalAuthProvider = ({ children }: { children: React.ReactNode }) => {
  // Read synchronously so the first paint already knows whether a user is
  // signed in (an empty loading frame would blank the protected screens).
  const [user, setUser] = useState<LocalUser | null>(readStoredUser);

  const signIn = useCallback(
    async (email: string, password: string): Promise<LocalSignInResult> => {
      const normalized = email.trim().toLowerCase();
      const account = DEMO_ACCOUNTS[normalized];
      if (!account || account.password !== password) return null;

      const nextUser: LocalUser = {
        id: toId(normalized),
        name: account.name,
        email: normalized,
        role: account.role,
      };
      persistUser(nextUser);
      setUser(nextUser);
      return { email: nextUser.email, role: nextUser.role };
    },
    [],
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string): Promise<LocalSignInResult> => {
      const normalized = email.trim().toLowerCase();
      if (!normalized || password.length < 6) return null;
      const account = DEMO_ACCOUNTS[normalized];
      if (account) return null; // Demo accounts must use their fixed password.

      const nextUser: LocalUser = {
        id: normalized,
        name: name.trim() || normalized,
        email: normalized,
        role: "user",
      };
      persistUser(nextUser);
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
