import { useState } from "react";
export default function StorageUpload() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const fileIcons: Record<string, string> = {
    image: "🖼️",
    video: "🎥",
    audio: "🎵",
    pdf: "📄",
    default: "📎",
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
  };

  const proceedUpload = () => {
    if (!selectedFile) return;
    setUploading(true);
    setError("");

    try {
      setSelectedFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const getIcon = (contentType: string) => {
    if (contentType.startsWith("image/")) return fileIcons.image;
    if (contentType.startsWith("video/")) return fileIcons.video;
    if (contentType.startsWith("audio/")) return fileIcons.audio;
    if (contentType.includes("pdf")) return fileIcons.pdf;
    return fileIcons.default;
  };

  return (
    <div className="space-y-4">
      <div className="border-2 border-dashed rounded-lg p-6 text-center">
        <input
          type="file"
          id="file-upload"
          className="hidden"
          onChange={(e) => handleUpload(e)}
        />
        <label htmlFor="file-upload" className="cursor-pointer">
          {selectedFile ? (
            <div className="flex items-center justify-center gap-4">
              <span className="text-4xl">{getIcon(selectedFile.type)}</span>
              <div className="text-left">
                <p className="font-medium">{selectedFile.name}</p>
                <p className="text-sm text-muted-foreground">
                  {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
            </div>
          ) : (
            <>
              <span className="text-4xl text-muted-foreground">📎</span>
              <p className="mt-2">Click to upload or drag and drop</p>
              <p className="text-sm text-muted-foreground">
                Images, videos, PDFs, and more
              </p>
            </>
          )}
        </label>
        {selectedFile && (
          <button
            className="mt-4 inline-flex items-center gap-2 rounded bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            onClick={() => proceedUpload()}
            disabled={uploading}
          >
            {uploading ? (
              <>
                <span className="animate-spin text-xs">⟳</span>
                Uploading…
              </>
            ) : (
              "Upload"
            )}
          </button>
        )}

        {error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}