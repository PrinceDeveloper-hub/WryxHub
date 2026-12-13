import { useAuth as useClerkAuth, useUser, useSignIn } from "@clerk/react";
import { useConvexAuth } from "convex/react";
import { useSession as useLocalSession, signIn as localSignIn, signOut as localSignOut } from "./session";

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

/**
 * Unified auth hook that works in both modes:
 * - Clerk/Convex mode (when VITE_CLERK_PUBLISHABLE_KEY is set)
 * - LocalStorage mode (when Clerk is not configured)
 */
export function useAuth() {
  const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  
  if (clerkPublishableKey) {
    // Clerk/Convex mode
    const { isLoaded: clerkLoaded, isSignedIn, getToken } = useClerkAuth();
    const { user } = useUser();
    const { isAuthenticated: convexAuthed } = useConvexAuth();
    const { signIn: clerkSignIn } = useSignIn();

    return {
      isLoaded: clerkLoaded,
      isSignedIn,
      isAuthenticated: convexAuthed,
      user: user
        ? {
            id: user.id,
            name: `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.username || "User",
            email: user.primaryEmailAddress?.emailAddress || "",
            image: user.imageUrl,
            role: "user" as const,
          }
        : null,
      getToken,
      signIn: async (email: string, password: string): Promise<UnifiedSignInResult> => {
        try {
          await clerkSignIn.create({ identifier: email, password });
          return { email, role: "user" as const };
        } catch {
          return null;
        }
      },
      signOut: async () => {
        // Clerk sign out would be handled by Clerk's UI
      },
    };
  } else {
    // LocalStorage mode
    const session = useLocalSession();
    return {
      isLoaded: true,
      isSignedIn: session !== null,
      isAuthenticated: session !== null,
      user: session
        ? {
            id: session.email,
            name: session.name,
            email: session.email,
            image: undefined,
            role: session.role,
          }
        : null,
      getToken: async () => null,
      signIn: async (email: string, password: string): Promise<UnifiedSignInResult> => {
        const result = localSignIn(email, password);
        return result ? { email: result.email, role: result.role } : null;
      },
      signOut: localSignOut,
    };
  }
}

export function useRequireAuth() {
  const auth = useAuth();
  
  if (!auth.isLoaded) {
    return { ...auth, isLoading: true };
  }
  
  if (!auth.isSignedIn) {
    return { ...auth, isLoading: false };
  }
  
  return { ...auth, isLoading: false };
}