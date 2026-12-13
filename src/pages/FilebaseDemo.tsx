import FilebaseUpload from "@/components/FilebaseUpload";

// The uploader talks to Convex. Without a deployment the hooks throw because no
// ConvexReactClient is mounted, so the page must not mount them.
const CONVEX_URL = import.meta.env.VITE_CONVEX_URL;

export default function FilebaseDemo() {
  // In a real app, get this from auth context
  const userId = "user_123";

  if (!CONVEX_URL) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 p-6">
        <h1 className="text-2xl font-bold">Filebase Storage</h1>
        <p className="text-muted-foreground">
          Storage is not configured in this environment. Uploads need a Convex
          deployment and the Filebase keys on that deployment.
        </p>
        <p className="text-sm text-muted-foreground">
          Set <code>VITE_CONVEX_URL</code>, <code>FILEBASE_ACCESS_KEY</code>,
          <code> FILEBASE_SECRET_KEY</code> and <code>FILEBASE_BUCKET</code> to test
          uploads.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <h1 className="text-2xl font-bold">Filebase Storage Demo</h1>
      <p className="text-muted-foreground">
        Upload files to Filebase S3-compatible storage via Convex actions.
      </p>
      <FilebaseUpload userId={userId} />
    </div>
  );
}