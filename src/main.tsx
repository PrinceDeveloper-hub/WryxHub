import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexReactClient } from "convex/react";
import { ClerkProvider, useAuth as useClerkAuth } from "@clerk/react";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import App from "./App";
import Login from "./pages/Login";
import AdminLogin from "./pages/AdminLogin";
import NotFound from "./pages/NotFound";
import { GuestLayout } from "./components/guest/GuestLayout";
import { LaunchpadPage } from "./pages/guest/LaunchpadPage";
import { ManifestoPage } from "./pages/guest/ManifestoPage";
import { ArsenalPage } from "./pages/guest/ArsenalPage";
import { SignalPage } from "./pages/guest/SignalPage";
import { useAuth } from "./lib/auth";
import { LocalAuthProvider, useLocalAuth } from "@/components/LocalAuthProvider";
import { PostHogWrapper } from "@/lib/posthog";
import { initTheme } from "@/lib/theme";
import type { WorkspaceScreen } from "@/types";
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

function AppProviders({ children }: { children: React.ReactNode }) {
  // Always provide Convex if URL is available (even in localStorage mode)
  // This enables useQuery/useAction in components like FilebaseUpload
  const hasConvex = !!convexUrl;
  const hasClerk = !!clerkPublishableKey;

  if (hasConvex && hasClerk) {
    // Full production mode: Clerk + Convex
    return (
      <ClerkProvider publishableKey={clerkPublishableKey}>
        <ConvexProviderWithClerk client={new ConvexReactClient(convexUrl)} useAuth={useClerkAuth}>
          <PostHogWrapper>{children}</PostHogWrapper>
        </ConvexProviderWithClerk>
      </ClerkProvider>
    );
  }

  if (hasConvex) {
    // LocalStorage auth mode but with Convex for queries/actions
    // (e.g., for Filebase upload demo)
    return (
      <ConvexProviderWithClerk client={new ConvexReactClient(convexUrl)} useAuth={useLocalAuthForConvex}>
        <PostHogWrapper>
          <LocalAuthProvider>{children}</LocalAuthProvider>
        </PostHogWrapper>
      </ConvexProviderWithClerk>
    );
  }

  // No Convex at all - pure localStorage mode
  return (
    <PostHogWrapper>
      <LocalAuthProvider>{children}</LocalAuthProvider>
    </PostHogWrapper>
  );
}

// Admin URLs open the matching admin screen on first load.
const ADMIN_SCREENS: Record<string, WorkspaceScreen> = {
  "/admin": "admin-overview",
  "/admin/users": "admin-users",
  "/admin/moderation": "admin-moderation",
  "/admin/streams": "admin-streams",
};

function WorkspaceRoute({ admin = false }: { admin?: boolean }) {
  const { pathname } = useLocation();
  const initialScreen: WorkspaceScreen | undefined =
    ADMIN_SCREENS[pathname] ?? (admin ? "admin-overview" : "dashboard");
  return <App initialScreen={initialScreen} />;
}

/** Guests are sent to the login page; signed-in users reach the workspace. */
function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }
  if (!isSignedIn) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppProviders>
        <Routes>
          {/* Public guest site */}
          <Route element={<GuestLayout />}>
            <Route path="/" element={<LaunchpadPage />} />
            <Route path="/manifesto" element={<ManifestoPage />} />
            <Route path="/arsenal" element={<ArsenalPage />} />
            <Route path="/signal" element={<SignalPage />} />
          </Route>

          {/* Signed-in app */}
          <Route
            path="/app"
            element={
              <RequireAuth>
                <WorkspaceRoute />
              </RequireAuth>
            }
          />
          <Route path="/login" element={<Login />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route
            path="/admin/*"
            element={
              <RequireAuth>
                <WorkspaceRoute admin />
              </RequireAuth>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AppProviders>
    </BrowserRouter>
  </React.StrictMode>
);
