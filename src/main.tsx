import { ClerkProvider, useAuth as useClerkAuth } from "@clerk/react";
import React, { useEffect } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import App from "./App";
import Login from "./pages/Login";
import AdminLogin from "./pages/AdminLogin";
import SSOCallback from "./pages/SSOCallback";
import NotFound from "./pages/NotFound";
import { GuestLayout } from "./components/guest/GuestLayout";
import { LaunchpadPage } from "./pages/guest/LaunchpadPage";
import { ManifestoPage } from "./pages/guest/ManifestoPage";
import { ArsenalPage } from "./pages/guest/ArsenalPage";
import { SignalPage } from "./pages/guest/SignalPage";
import { LocalAuthProvider } from "@/components/LocalAuthProvider";
import { CallEngineProvider } from "@/components/calling/CallEngineProvider";
import { SupabaseBackendProviders } from "@/lib/backendSupabase";
import { PostHogWrapper } from "@/lib/posthog";
import { initTheme } from "@/lib/theme";
import { useTheme } from "@/hooks/useTheme";
import { darkClerkAppearance, lightClerkAppearance } from "@/lib/clerkAppearance";
import { useAuth } from "@/lib/auth";
import {
  registerSupabaseTokenProvider,
  supabase,
  supabaseConfigured,
} from "@/lib/supabase/client";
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

// Dev-only: a stale `__clerk_db_jwt` dev-browser token (left behind by an
// earlier Clerk instance or reset) makes clerk-js loop on 401
// `dev_browser_unauthenticated`. Drop the stale token and reload once so Clerk
// can mint a fresh one; guarded so a persistent failure cannot reload forever.
if (import.meta.env.DEV && typeof window !== "undefined") {
  const resetKey = "wryxhub:clerk-dev-browser-reset-at";
  const clearStaleDevBrowser = () => {
    const host = window.location.hostname;
    const expired = "Thu, 01 Jan 1970 00:00:00 GMT";
    const names = document.cookie
      .split(";")
      .map((part) => part.trim().split("=")[0])
      .filter((name) => name.startsWith("__clerk_db_jwt"));
    for (const name of names) {
      document.cookie = `${name}=; expires=${expired}; path=/`;
      document.cookie = `${name}=; expires=${expired}; path=/; domain=${host}`;
      document.cookie = `${name}=; expires=${expired}; path=/; domain=.${host}`;
    }
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith("__clerk_db_jwt")) window.localStorage.removeItem(key);
      }
    } catch {
      // localStorage unavailable: cookie cleanup above is enough.
    }
  };
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await nativeFetch(input, init);
    if (response.status === 401) {
      try {
        const body = await response.clone().text();
        if (body.includes("dev_browser_unauthenticated")) {
          clearStaleDevBrowser();
          const last = Number(sessionStorage.getItem(resetKey) ?? "0");
          if (Date.now() - last > 10_000) {
            sessionStorage.setItem(resetKey, String(Date.now()));
            window.location.reload();
          }
        }
      } catch {
        // Could not inspect the body; return the original response.
      }
    }
    return response;
  };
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

/**
 * Feeds Clerk's session JWT to Supabase (third-party auth). The callback is
 * registered before children render so the first data request is authorised.
 * Realtime auth is refreshed periodically while the session stays active.
 */
function SupabaseAuthBridge({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth() as any;

  registerSupabaseTokenProvider(async () => {
    if (!isSignedIn) return null;
    try {
      return await getToken();
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const client = supabase;
    if (!client || !isLoaded || !isSignedIn) return;
    let cancelled = false;
    const sync = async () => {
      try {
        const token = await getToken();
        if (!cancelled && token) await client.realtime.setAuth(token);
      } catch {
        // Realtime auth is best-effort; REST and Storage requests still refresh.
      }
    };
    void sync();
    const timer = window.setInterval(sync, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isLoaded, isSignedIn, getToken]);

  return <>{children}</>;
}

/** Mounts the Supabase-backed bridge only while a Clerk session is active. */
function SupabaseBackendGate({ children }: { children: React.ReactNode }) {
  const { isSignedIn } = useAuth();
  if (!isSignedIn) return <>{children}</>;
  return <SupabaseBackendProviders>{children}</SupabaseBackendProviders>;
}

function ThemedClerkProvider({ children }: { children: React.ReactNode }) {
  const { isDark } = useTheme();
  return (
    <ClerkProvider
      publishableKey={clerkPublishableKey}
      appearance={isDark ? darkClerkAppearance : lightClerkAppearance}
    >
      {children}
    </ClerkProvider>
  );
}

function AppProviders({ children }: { children: React.ReactNode }) {
  // Clerk is the source of truth whenever a publishable key exists. Supabase is
  // enabled when VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are set.
  if (clerkPublishableKey && supabaseConfigured && supabase) {
    return (
      <ThemedClerkProvider>
        <SupabaseAuthBridge>
          <SupabaseBackendGate>
            <PostHogWrapper>{children}</PostHogWrapper>
          </SupabaseBackendGate>
        </SupabaseAuthBridge>
      </ThemedClerkProvider>
    );
  }

  if (clerkPublishableKey) {
    return (
      <ThemedClerkProvider>
        <PostHogWrapper>{children}</PostHogWrapper>
      </ThemedClerkProvider>
    );
  }

  // No Clerk key: on-device accounts + localStorage only (no live backend).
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
          <Route path="/sign-in" element={<Navigate to="/login" replace />} />
          <Route path="/sign-up" element={<Navigate to="/signup" replace />} />
          <Route path="/sso-callback" element={<SSOCallback />} />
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
