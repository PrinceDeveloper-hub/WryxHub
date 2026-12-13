import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexReactClient } from "convex/react";
import { ClerkProvider, useAuth as useClerkAuth } from "@clerk/react";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { LocalAuthProvider, useLocalAuth } from "@/components/LocalAuthProvider";
import { initTheme } from "@/lib/theme";
import "./index.css";

// Apply the saved (or system) theme before the first render, so React state and
// the document always agree and no light frame flashes at dark-mode visitors.
initTheme();

const convexUrl = import.meta.env.VITE_CONVEX_URL;
const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

// Adapter to make localStorage auth compatible with ConvexProviderWithClerk
function useLocalAuthForConvex() {
  const localAuth = useLocalAuth();
  return {
    ...localAuth,
    getToken: async () => null, // No auth token for local mode
    orgId: null,
    orgRole: null,
    sessionId: null,
    sessionClaims: null,
  };
}

function ConvexApp() {
  // Always provide Convex if URL is available (even in localStorage mode)
  // This enables useQuery/useMutation in components like StorageUpload
  const hasConvex = !!convexUrl;
  const hasClerk = !!clerkPublishableKey;

  if (hasConvex && hasClerk) {
    // Full production mode: Clerk + Convex
    return (
      <ClerkProvider publishableKey={clerkPublishableKey}>
        <ConvexProviderWithClerk client={new ConvexReactClient(convexUrl)} useAuth={useClerkAuth}>
          <App />
        </ConvexProviderWithClerk>
      </ClerkProvider>
    );
  }

  if (hasConvex) {
    // LocalStorage auth mode but with Convex for queries/actions
    // (e.g., for the Convex storage upload demo)
    return (
      <ConvexProviderWithClerk client={new ConvexReactClient(convexUrl)} useAuth={useLocalAuthForConvex}>
        <LocalAuthProvider>
          <App />
        </LocalAuthProvider>
      </ConvexProviderWithClerk>
    );
  }

  // No Convex at all - pure localStorage mode
  return (
    <LocalAuthProvider>
      <App />
    </LocalAuthProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ConvexApp />
    </BrowserRouter>
  </React.StrictMode>
);