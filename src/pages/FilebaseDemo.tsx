import FilebaseUpload from "@/components/FilebaseUpload";

export default function FilebaseDemo() {
  // In a real app, get this from auth context
  const userId = "user_123";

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