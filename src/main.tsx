import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";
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

// One client for the whole app. Creating it inside the JSX would build a new
// client on every render and open extra websockets.
const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null;

// Adapter so Convex can read the localStorage auth. It must be used *inside*
// LocalAuthProvider (see LocalConvexProvider below).
function useLocalConvexAuth() {
  const { isLoaded } = useLocalAuth();
  return {
    isLoading: !isLoaded,
    // Local sign-in gives no Convex token, so Convex stays unauthenticated.
    isAuthenticated: false,
    fetchAccessToken: async () => null,
  };
}

function LocalConvexProvider({
  client,
  children,
}: {
  client: ConvexReactClient;
  children: React.ReactNode;
}) {
  return (
    <ConvexProviderWithAuth client={client} useAuth={useLocalConvexAuth}>
      {children}
    </ConvexProviderWithAuth>
  );
}

function AppProviders({ children }: { children: React.ReactNode }) {
  if (convexClient && clerkPublishableKey) {
    // Full production mode: Clerk + Convex
    return (
      <ClerkProvider publishableKey={clerkPublishableKey}>
        <ConvexProviderWithClerk client={convexClient} useAuth={useClerkAuth}>
          <PostHogWrapper>{children}</PostHogWrapper>
        </ConvexProviderWithClerk>
      </ClerkProvider>
    );
  }

  if (convexClient) {
    // LocalStorage auth with Convex for queries/actions. LocalAuthProvider must
    // be the outer component: the Convex adapter hook reads its context.
    return (
      <LocalAuthProvider>
        <LocalConvexProvider client={convexClient}>
          <PostHogWrapper>{children}</PostHogWrapper>
        </LocalConvexProvider>
      </LocalAuthProvider>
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
