import { useState } from "react";
import { useFilebase, useUserFiles } from "@/lib/filebase";
import { Upload, Download, Trash2, FileText, Image, Video, Music, Loader2 } from "lucide-react";

export default function FilebaseUpload({ userId }: { userId: string }) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const { uploadFile, removeFile, getDownloadUrl } = useFilebase();
  const files = useUserFiles(userId as any);

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setError("");

    try {
      await uploadFile(userId as any, selectedFile);
      setSelectedFile(null);
    } catch (err: any) {
      setError(err.message || "Upload failed. Check the storage keys on the Convex deployment.");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (fileId: string, key: string) => {
    await removeFile(userId as any, fileId as any, key);
  };

  const getFileIcon = (contentType: string) => {
    if (contentType.startsWith("image/")) return <Image size={20} />;
    if (contentType.startsWith("video/")) return <Video size={20} />;
    if (contentType.startsWith("audio/")) return <Music size={20} />;
    return <FileText size={20} />;
  };

  return (
    <div className="space-y-4">
      <div className="border-2 border-dashed rounded-lg p-6 text-center">
        <input
          type="file"
          id="file-upload"
          className="hidden"
          onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
        />
        <label
          htmlFor="file-upload"
          className="cursor-pointer"
        >
          {selectedFile ? (
            <div className="flex items-center justify-center gap-4">
              {getFileIcon(selectedFile.type)}
              <div className="text-left">
                <p className="font-medium">{selectedFile.name}</p>
                <p className="text-sm text-muted-foreground">
                  {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
            </div>
          ) : (
            <>
              <Upload size={32} className="mx-auto text-muted-foreground" />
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
            onClick={handleUpload}
            disabled={uploading}
          >
            {uploading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Uploading…
              </>
            ) : (
              "Upload to Filebase"
            )}
          </button>
        )}

        {error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>

      {files && files.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-medium">Your Files</h3>
          {files.map((file: { _id: string; contentType: string; fileName: string; size: number; createdAt: number; key: string }) => (
            <div
              key={file._id}
              className="flex items-center justify-between p-3 border rounded-lg"
            >
              <div className="flex items-center gap-3">
                {getFileIcon(file.contentType)}
                <div>
                  <p className="font-medium">{file.fileName}</p>
                  <p className="text-sm text-muted-foreground">
                    {(file.size / 1024).toFixed(1)} KB ·{" "}
                    {new Date(file.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="rounded p-2 transition-colors hover:bg-accent"
                  aria-label={`Download ${file.fileName}`}
                  onClick={async () => {
                    setError("");
                    try {
                      // Ask Convex for a signed link. The old handler called a
                      // /api/filebase/download route that does not exist.
                      const url = await getDownloadUrl(file.key);
                      window.open(url, "_blank", "noopener,noreferrer");
                    } catch {
                      setError("Could not create a download link.");
                    }
                  }}
                >
                  <Download size={16} />
                </button>
                <button
                  className="p-2 hover:bg-destructive/10 text-destructive rounded transition-colors"
                  onClick={() => handleDelete(file._id, file.key)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}