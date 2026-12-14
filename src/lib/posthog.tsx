import { useEffect } from "react";
import { useAuth } from "./auth";

const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;
const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST || "https://us.i.posthog.com";

type PostHogClient = {
  capture: (event: string, properties?: Record<string, unknown>) => void;
  identify: (id: string, properties?: Record<string, unknown>) => void;
  reset: () => void;
};

let client: PostHogClient | null = null;
let loading: Promise<PostHogClient | null> | null = null;

/**
 * Loads posthog-js only when a key is configured, and only once. The previous
 * stub replaced `window.posthog` with console-only methods, so the real
 * library never initialized and no event left the browser.
 */
function loadClient(): Promise<PostHogClient | null> {
  if (!POSTHOG_KEY) return Promise.resolve(null);
  if (client) return Promise.resolve(client);
  if (loading) return loading;

  loading = import("posthog-js")
    .then((module) => {
      const posthog = module.default;
      posthog.init(POSTHOG_KEY, {
        api_host: POSTHOG_HOST,
        autocapture: true,
        capture_pageview: true,
        capture_pageleave: true,
      });
      client = posthog as unknown as PostHogClient;
      return client;
    })
    .catch(() => {
      // Analytics must never break the app (blocked scripts, offline, ad blockers).
      return null;
    })
    .finally(() => {
      loading = null;
    });

  return loading;
}

export function PostHogWrapper({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, user } = useAuth();

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;

    void loadClient().then((posthog) => {
      if (!posthog || cancelled) return;
      if (isSignedIn && user) {
        posthog.identify(user.id, {
          email: user.email,
          name: user.name,
          role: user.role,
        });
      } else {
        posthog.reset();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, user]);

  return <>{children}</>;
}

// Helper functions for tracking events. Each call is a no-op when analytics
// is not configured, so feature code never needs to guard it.
export const analytics = {
  track: (event: string, properties?: Record<string, unknown>) => {
    void loadClient().then((posthog) => posthog?.capture(event, properties));
  },

  pageview: (page: string, properties?: Record<string, unknown>) => {
    analytics.track("$pageview", { $current_url: page, ...properties });
  },

  signUp: (method: "email" | "google" | "github") => {
    analytics.track("user_signed_up", { method });
  },

  signIn: (method: "email" | "google" | "github") => {
    analytics.track("user_signed_in", { method });
  },

  signOut: () => {
    analytics.track("user_signed_out");
  },

  adminAction: (action: string, target: string, metadata?: Record<string, unknown>) => {
    analytics.track("admin_action", { action, target, ...metadata });
  },

  fileUpload: (fileType: string, size: number) => {
    analytics.track("file_uploaded", { file_type: fileType, size_bytes: size });
  },

  fileDownload: (fileType: string) => {
    analytics.track("file_downloaded", { file_type: fileType });
  },

  roomCreated: (roomType: string) => {
    analytics.track("room_created", { room_type: roomType });
  },

  meetingStarted: (meetingType: string) => {
    analytics.track("meeting_started", { meeting_type: meetingType });
  },

  featureUsed: (feature: string, metadata?: Record<string, unknown>) => {
    analytics.track("feature_used", { feature, ...metadata });
  },
};
