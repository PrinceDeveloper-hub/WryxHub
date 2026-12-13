import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

// Uploads go to Convex cloud file storage:
// 1. ask Convex for a one-hour upload URL,
// 2. POST the file to it and get a storage id,
// 3. save the storage id with the file metadata.
export function useStorage() {
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const saveFile = useMutation(api.files.saveFile);
  const deleteFile = useMutation(api.files.deleteFile);

  return {
    async uploadFile(userId: Id<"users">, file: File) {
      const postUrl = await generateUploadUrl();

      const result = await fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!result.ok) {
        throw new Error(`Upload failed (${result.status}): ${await result.text()}`);
      }

      const { storageId } = (await result.json()) as { storageId: Id<"_storage"> };

      await saveFile({
        userId,
        storageId,
        fileName: file.name,
        contentType: file.type,
        size: file.size,
      });
    },

    async removeFile(fileId: Id<"files">) {
      await deleteFile({ id: fileId });
    },
  };
}

export function useUserFiles(userId?: Id<"users">) {
  return useQuery(api.files.listUserFiles, userId ? { userId } : "skip");
}
