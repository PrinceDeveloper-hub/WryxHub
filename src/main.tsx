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
import { LocalAuthProvider, useLocalAuth } from "@/components/LocalAuthProvider";
import { ConvexBackendProviders } from "@/lib/backendConvex";
import { PostHogWrapper } from "@/lib/posthog";
import { initTheme } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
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
  // Clerk is the source of truth whenever a publishable key exists, with or
  // without Convex, because `useAuth()` is the Clerk adapter in that build.
  if (clerkPublishableKey && convexClient) {
    return (
      <ClerkProvider publishableKey={clerkPublishableKey}>
        <ConvexProviderWithClerk client={convexClient} useAuth={useClerkAuth}>
          <ConvexBackendProviders>
            <PostHogWrapper>{children}</PostHogWrapper>
          </ConvexBackendProviders>
        </ConvexProviderWithClerk>
      </ClerkProvider>
    );
  }

  if (clerkPublishableKey) {
    return (
      <ClerkProvider publishableKey={clerkPublishableKey}>
        <PostHogWrapper>{children}</PostHogWrapper>
      </ClerkProvider>
    );
  }

  if (convexClient) {
    // LocalStorage auth with Convex for queries/actions. LocalAuthProvider must
    // be the outer component: the Convex adapter hook reads its context.
    return (
      <LocalAuthProvider>
        <LocalConvexProvider client={convexClient}>
          <ConvexBackendProviders>
            <PostHogWrapper>{children}</PostHogWrapper>
          </ConvexBackendProviders>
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

function AuthLoading() {
  return (
    <div className="flex h-screen items-center justify-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );
}

/** Sends signed-out visitors to /login (and non-admins away from /admin). */
function RequireAuth({
  admin = false,
  children,
}: {
  admin?: boolean;
  children: React.ReactNode;
}) {
  const { isLoaded, isSignedIn, user } = useAuth();
  const { pathname, search } = useLocation();

  if (!isLoaded) return <AuthLoading />;

  if (!isSignedIn) {
    const next = encodeURIComponent(`${pathname}${search}`);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  // The Clerk user object trails the signed-in flag by a tick; wait for it so
  // admin routes don't bounce a real admin to /admin/login.
  if (admin && !user) return <AuthLoading />;

  if (admin && user?.role !== "admin") {
    return <Navigate to="/admin/login" replace />;
  }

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
          <Route
            path="/app"
            element={
              <RequireAuth>
                <WorkspaceRoute />
              </RequireAuth>
            }
          />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route
            path="/admin/*"
            element={
              <RequireAuth admin>
                <WorkspaceRoute admin />
              </RequireAuth>
            }
          />
          {/* Our own forms drive Clerk headlessly, so no extra step URLs. */}
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Login />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AppProviders>
    </BrowserRouter>
  </React.StrictMode>,
);
