import { useAuth } from "./auth";
import { useEffect } from "react";

const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;
const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST || "https://us.i.posthog.com";

// Initialize PostHog manually
if (typeof window !== "undefined" && POSTHOG_KEY && !(window as any).posthog) {
  const script = document.createElement("script");
  script.src = `${POSTHOG_HOST}/static/array.js`;
  script.async = true;
  document.head.appendChild(script);
  
  (window as any).posthog = (window as any).posthog || [];
  (window as any).posthog.init = function(apiKey: string, options: any) {
    this.apiKey = apiKey;
    this.options = options;
    this.capture = (event: string, props: any) => console.log("[PostHog]", event, props);
    this.identify = (id: string, props: any) => console.log("[PostHog] identify", id, props);
    this.reset = () => console.log("[PostHog] reset");
  };
  (window as any).posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    autocapture: true,
    capture_pageview: true,
    capture_pageleave: true,
  });
}

export function PostHogWrapper({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, user } = useAuth();

  useEffect(() => {
    if (!isLoaded) return;
    
    if (isSignedIn && user && (window as any).posthog) {
      (window as any).posthog.identify(user.id, {
        email: user.email,
        name: user.name,
        role: user.role,
        created_at: new Date().toISOString(),
      });
    } else if (!isSignedIn && (window as any).posthog) {
      (window as any).posthog.reset();
    }
  }, [isLoaded, isSignedIn, user]);

  return <>{children}</>;
}

// Helper functions for tracking events
export const analytics = {
  track: (event: string, properties?: Record<string, any>) => {
    console.log("[Analytics] Tracking event:", event, properties);
    if (typeof window !== "undefined" && (window as any).posthog) {
      const ph = (window as any).posthog;
      console.log("[Analytics] PostHog available:", typeof ph.capture);
      ph.capture(event, properties);
    } else {
      console.warn("[Analytics] PostHog not available yet");
    }
  },
  
  // Page views
  pageview: (page: string, properties?: Record<string, any>) => {
    if (typeof window !== "undefined" && (window as any).posthog) {
      (window as any).posthog.capture("$pageview", { $current_url: page, ...properties });
    }
  },

  // Auth events
  signUp: (method: "email" | "google" | "github") => {
    analytics.track("user_signed_up", { method });
  },
  
  signIn: (method: "email" | "google" | "github") => {
    analytics.track("user_signed_in", { method });
  },

  signOut: () => {
    analytics.track("user_signed_out");
  },

  // Admin events
  adminAction: (action: string, target: string, metadata?: Record<string, any>) => {
    analytics.track("admin_action", { action, target, ...metadata });
  },

  // File events
  fileUpload: (fileType: string, size: number) => {
    analytics.track("file_uploaded", { file_type: fileType, size_bytes: size });
  },

  fileDownload: (fileType: string) => {
    analytics.track("file_downloaded", { file_type: fileType });
  },

  // Room/Meeting events
  roomCreated: (roomType: string) => {
    analytics.track("room_created", { room_type: roomType });
  },

  meetingStarted: (meetingType: string) => {
    analytics.track("meeting_started", { meeting_type: meetingType });
  },

  // Feature usage
  featureUsed: (feature: string, metadata?: Record<string, any>) => {
    analytics.track("feature_used", { feature, ...metadata });
  },
};