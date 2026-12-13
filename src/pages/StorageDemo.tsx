import StorageUpload from "@/components/StorageUpload";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useEffect, useState } from "react";

// The uploader talks to Convex. Without a deployment the hooks throw because no
// ConvexReactClient is mounted, so the page must not mount them.
const CONVEX_URL = import.meta.env.VITE_CONVEX_URL;

export default function StorageDemo() {
  const [userId, setUserId] = useState<Id<"users"> | null>(null);
  const [loading, setLoading] = useState(true);
  const createDemoUser = useMutation(api.files.createDemoUser);

  // Create or get demo user
  useEffect(() => {
    async function initUser() {
      try {
        const id = await createDemoUser({ email: "demo@storage.demo", name: "Demo User" });
        setUserId(id);
      } catch (e) {
        console.error("Failed to create demo user:", e);
      } finally {
        setLoading(false);
      }
    }
    if (CONVEX_URL) initUser();
  }, [CONVEX_URL, createDemoUser]);

  if (!CONVEX_URL) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 p-6">
        <h1 className="text-2xl font-bold">Convex Storage</h1>
        <p className="text-muted-foreground">
          Storage is not configured in this environment. Uploads need a Convex
          deployment.
        </p>
        <p className="text-sm text-muted-foreground">
          Set <code>VITE_CONVEX_URL</code> in <code>.env.local</code> to test uploads.
        </p>
      </div>
    );
  }

  if (loading || !userId) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 p-6">
        <div className="flex h-20 items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
        <p className="text-center text-muted-foreground">Initializing demo user...</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <h1 className="text-2xl font-bold">Convex Cloud Storage</h1>
      <p className="text-muted-foreground">
        Upload files to Convex file storage. Files are kept in the cloud deployment,
        not on this machine.
      </p>
      <StorageUpload userId={userId} />
    </div>
  );
}
