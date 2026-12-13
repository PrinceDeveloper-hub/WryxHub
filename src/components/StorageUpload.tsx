import { useState } from "react";
<<<<<<< HEAD:src/components/StorageUpload.tsx
import { useStorage, useUserFiles } from "@/lib/storage";
import type { Id } from "../../convex/_generated/dataModel";
=======
import { useFilebase, useUserFiles } from "@/lib/filebase";
import { analytics } from "@/lib/posthog";
>>>>>>> 8eeef32642fb243a4d73dfb8b86b7ed5f2596293:src/components/FilebaseUpload.tsx
import { Upload, Download, Trash2, FileText, Image, Video, Music, Loader2 } from "lucide-react";

type StoredFile = {
  _id: Id<"files">;
  contentType: string;
  fileName: string;
  size: number;
  createdAt: number;
  url: string | null;
};

export default function StorageUpload({ userId }: { userId: Id<"users"> }) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const { uploadFile, removeFile } = useStorage();
  const files = useUserFiles(userId);

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setError("");

    try {
<<<<<<< HEAD:src/components/StorageUpload.tsx
      await uploadFile(userId, selectedFile);
=======
      await uploadFile(userId as any, selectedFile);
      analytics.fileUpload(selectedFile.type, selectedFile.size);
>>>>>>> 8eeef32642fb243a4d73dfb8b86b7ed5f2596293:src/components/FilebaseUpload.tsx
      setSelectedFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed. Check the Convex deployment.");
    } finally {
      setUploading(false);
    }
  };

<<<<<<< HEAD:src/components/StorageUpload.tsx
  const handleDelete = async (fileId: Id<"files">) => {
    setError("");
    try {
      await removeFile(fileId);
    } catch {
      setError("Could not delete the file.");
    }
=======
  const handleDelete = async (fileId: string, key: string) => {
    await removeFile(userId as any, fileId as any, key);
    analytics.track("file_deleted", { file_id: fileId });
  };

  const handleDownload = async (file: { fileName: string; contentType: string; key: string }) => {
    const url = await getDownloadUrl(file.key);
    window.open(url, "_blank", "noopener,noreferrer");
    analytics.fileDownload(file.contentType);
>>>>>>> 8eeef32642fb243a4d73dfb8b86b7ed5f2596293:src/components/FilebaseUpload.tsx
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
              "Upload to Convex storage"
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
          {files.map((file: StoredFile) => (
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
                  className="rounded p-2 transition-colors hover:bg-accent disabled:opacity-40"
                  aria-label={`Download ${file.fileName}`}
<<<<<<< HEAD:src/components/StorageUpload.tsx
                  disabled={!file.url}
                  onClick={() => {
                    if (file.url) window.open(file.url, "_blank", "noopener,noreferrer");
                  }}
=======
                  onClick={() => handleDownload(file)}
>>>>>>> 8eeef32642fb243a4d73dfb8b86b7ed5f2596293:src/components/FilebaseUpload.tsx
                >
                  <Download size={16} />
                </button>
                <button
                  className="p-2 hover:bg-destructive/10 text-destructive rounded transition-colors"
                  aria-label={`Delete ${file.fileName}`}
                  onClick={() => handleDelete(file._id)}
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
