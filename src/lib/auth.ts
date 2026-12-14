import { useLocalAuth } from "@/components/LocalAuthProvider";
import type { LocalRole, LocalSignInResult, LocalUser } from "@/components/LocalAuthProvider";

export type UnifiedUser = LocalUser;
export type UnifiedSignInResult = LocalSignInResult;

/**
 * Single auth hook for the app.
 *
 * Authentication is local-only for now (`LocalAuthProvider` + localStorage),
 * so this is a thin adapter rather than a Clerk/Convex switch. Keeping one
 * entry point means screens never need to know how the session is stored.
 */
export function useAuth() {
  const { isLoaded, isSignedIn, user, signIn, signUp, signOut } = useLocalAuth();

  return {
    isLoaded,
    isSignedIn,
    isAuthenticated: isSignedIn,
    user,
    role: (user?.role ?? null) as LocalRole | null,
    getToken: async () => null,
    signIn,
    signUp,
    signOut,
  };
}

export function useRequireAuth() {
  const auth = useAuth();
  return { ...auth, isLoading: !auth.isLoaded };
}
