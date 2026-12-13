import { ConvexReactClient } from "convex/react";

// The client throws when the URL is empty. Keep the module importable without a
// deployment so a stray import cannot crash the dev build.
const url = import.meta.env.VITE_CONVEX_URL;

const convex = url ? new ConvexReactClient(url) : null;

export { convex };
