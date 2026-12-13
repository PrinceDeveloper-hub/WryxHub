"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { LocalUser } from "../lib/localAuth";
import { signIn, signOut, useSession } from "../lib/session";
import type { Session } from "../lib/session";

/**
 * Bridges the local demo session (`src/lib/session.ts`) into the auth context
 * the app screens consume. `session.ts` stays the single source of truth so the
 * route guards and the UI can never disagree about who is signed in.
 */
interface LocalAuthContextType {
  user: LocalUser | null;
  isLoaded: boolean;
  isSignedIn: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
}

const LocalAuthContext = createContext<LocalAuthContextType | undefined>(undefined);

const USER_IDS: Record<string, string> = {
  "admin@admin.com": "admin_1",
  "user@user.com": "user_1",
};

function toLocalUser(session: Session | null): LocalUser | null {
  if (!session) return null;
  return {
    id: USER_IDS[session.email] ?? session.email,
    name: session.name,
    email: session.email,
  };
}

export function LocalAuthProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const user = useMemo(() => toLocalUser(session), [session]);

  const login = async (email: string, password: string): Promise<boolean> => {
    return signIn(email, password) !== null;
  };

  const logout = () => {
    signOut();
  };

  return (
    <LocalAuthContext.Provider
      value={{ user, isLoaded: true, isSignedIn: session !== null, login, logout }}
    >
      {children}
    </LocalAuthContext.Provider>
  );
}

export function useLocalAuth() {
  const context = useContext(LocalAuthContext);
  if (!context) {
    throw new Error("useLocalAuth must be used within a LocalAuthProvider");
  }
  return context;
}
