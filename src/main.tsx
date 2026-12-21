import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";
import { ClerkProvider, useAuth as useClerkAuth } from "@clerk/react";
import React, { useCallback, useMemo } from "react";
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
import { CallEngineProvider } from "@/components/calling/CallEngineProvider";
import { ConvexBackendProviders } from "@/lib/backendConvex";
import { PostHogWrapper } from "@/lib/posthog";
import { initTheme } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { convexClient } from "@/lib/convexClient";
import { INITIAL_ZONES } from "@/data/mockData";
import { isAdminPath, resolveRoute } from "@/routes/paths";
import "./index.css";

// Apply the saved (or system) theme before the first render, so React state and
// the document always agree and no light frame flashes at dark-mode visitors.
initTheme();

// In development, a service worker installed from an earlier session can keep
// serving stale assets and break Vite's lazy-loaded modules. Remove any
// registrations and WryxOS caches while running the dev server.
if (import.meta.env.DEV && typeof navigator !== "undefined") {
  if ("serviceWorker" in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
      .catch(() => {});
  }
  if (typeof caches !== "undefined") {
    void caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith("wryxos-cache-")).map((key) => caches.delete(key)),
        ),
      )
      .catch(() => {});
  }
}

// When a dynamically imported module fails to load (dev server restarted or a
// new deploy replaced hashed chunks), reload once instead of leaving the route
// stuck on the error boundary.
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  const key = "wryxhub:preload-reload-at";
  try {
    const last = Number(sessionStorage.getItem(key) ?? "0");
    if (Date.now() - last > 10_000) {
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  } catch {
    // sessionStorage unavailable: let the error boundary handle it.
  }
});

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

// Adapter so Convex can read the localStorage auth. It must be used *inside*
// LocalAuthProvider (see LocalConvexProvider below).
// Cache a failed "convex" template token fetch so a missing JWT template in
// Clerk does not spam the network with repeated 422s / reconnect attempts.
let convexTemplateFailed = false;

function useClerkConvexAuth() {
  const auth = useClerkAuth() as any;
  const { isLoaded, isSignedIn, getToken, sessionId, sessionClaims } = auth;
  const audIsConvex = sessionClaims?.aud === "convex";

  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => {
      if (!isSignedIn) return null;
      if (convexTemplateFailed && !audIsConvex) return null;
      try {
        if (audIsConvex) {
          return await getToken({ skipCache: forceRefreshToken });
        }
        return await getToken({ template: "convex", skipCache: forceRefreshToken });
      } catch {
        if (!audIsConvex) {
          if (!convexTemplateFailed) {
            convexTemplateFailed = true;
            console.warn(
              "Clerk convex JWT template failed. Create a JWT template named convex in Clerk Dashboard, or Convex will run without a signed-in identity."
            );
          }
          return null;
        }
        return null;
      }
    },
    [getToken, isSignedIn, sessionId, audIsConvex]
  );

  return useMemo(
    () => ({
      isLoading: !isLoaded,
      isAuthenticated: Boolean(isSignedIn),
      fetchAccessToken,
    }),
    [isLoaded, isSignedIn, fetchAccessToken]
  );
}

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
        <ConvexProviderWithAuth client={convexClient} useAuth={useClerkConvexAuth}>
          <ConvexBackendProviders>
            <PostHogWrapper>{children}</PostHogWrapper>
          </ConvexBackendProviders>
        </ConvexProviderWithAuth>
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
    <LocalAuthProvider>
      <PostHogWrapper>{children}</PostHogWrapper>
    </LocalAuthProvider>
  );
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
  // the workspace never boots under the anonymous account bucket.
  if (!user) return <AuthLoading />;

  if (admin && user.role !== "admin") {
    return <Navigate to="/admin/login" replace />;
  }

  return <>{children}</>;
}

/**
 * One workspace instance serves every page and zone route, so the shell and its
 * state never remount when the URL changes. The path decides the screen:
 * /overview, /inbox, /discover, /crew, /streams, /music, /dev-zone, /settings,
 * /zones/<slug> (and /zones/study/<sub-tab>), /streams/<replayId>, /call and
 * the /admin pages.
 */
function WorkspaceRoute() {
  const { pathname } = useLocation();
  const admin = isAdminPath(pathname);
  const isWorkspacePath =
    admin ||
    Boolean(resolveRoute(pathname, INITIAL_ZONES)) ||
    pathname.startsWith("/zones/");

  if (!isWorkspacePath) return <NotFound />;

  return (
    <RequireAuth admin={admin}>
      <App />
    </RequireAuth>
  );
}

/** /app/zones/<slug> -> /zones/<slug>, /app -> /overview */
function LegacyAppRedirect() {
  const { pathname } = useLocation();
  const match = /^\/app\/zones\/([^/]+)$/.exec(pathname);
  return <Navigate to={match ? `/zones/${match[1]}` : "/overview"} replace />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppProviders>
        <CallEngineProvider>
        <Routes>
          {/* Public guest site */}
          <Route element={<GuestLayout />}>
            <Route path="/" element={<LaunchpadPage />} />
            <Route path="/manifesto" element={<ManifestoPage />} />
            <Route path="/arsenal" element={<ArsenalPage />} />
            <Route path="/signal" element={<SignalPage />} />
          </Route>

          {/* Auth pages */}
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Login />} />
          <Route path="/admin/login" element={<AdminLogin />} />

          {/* Old single-screen URLs */}
          <Route path="/app" element={<LegacyAppRedirect />} />
          <Route path="/app/*" element={<LegacyAppRedirect />} />

          {/* Every workspace page and zone route, and the 404 page */}
          <Route path="*" element={<WorkspaceRoute />} />
        </Routes>
        </CallEngineProvider>
      </AppProviders>
    </BrowserRouter>
  </React.StrictMode>
);
