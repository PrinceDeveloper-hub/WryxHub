import { ConvexReactClient } from "convex/react";

const convexUrl = import.meta.env.VITE_CONVEX_URL;

if (convexUrl) {
  try {
    new URL(convexUrl);
  } catch {
    console.error(
      `[wryxhub] Invalid VITE_CONVEX_URL: "${convexUrl}" — ignoring, running in local-only mode`
    );
  }
}

export const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null;

if (!convexClient) {
  console.info(
    `[wryxhub] No VITE_CONVEX_URL set — running in local-only mode (no live backend)`
  );
}