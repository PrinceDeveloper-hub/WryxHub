import { useAuth as useClerkAuth, useUser } from "@clerk/react";
import { useConvexAuth } from "convex/react";

export function useAuth() {
  const { isLoaded: clerkLoaded, isSignedIn, getToken } = useClerkAuth();
  const { user } = useUser();
  const { isAuthenticated: convexAuthed } = useConvexAuth();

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
        }
      : null,
    getToken,
  };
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