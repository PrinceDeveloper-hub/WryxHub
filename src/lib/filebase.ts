import { useMutation, useQuery, useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

export function useFilebase() {
  const uploadUrl = useAction(api.filebase.generateUploadUrl);
  const downloadUrl = useAction(api.filebase.generateDownloadUrl);
  const deleteFile = useAction(api.filebase.deleteFile);
  const storeMetadata = useMutation(api.filebaseMutations.storeFileMetadata);
  const deleteMetadata = useMutation(api.filebaseMutations.deleteFileMetadata);

  return {
    async uploadFile(userId: Id<"users">, file: File) {
      const key = `${userId}/${Date.now()}-${file.name}`;
      const url = await uploadUrl({ key, contentType: file.type });
      
      await fetch(url, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });

      await storeMetadata({
        userId,
        key,
        fileName: file.name,
        contentType: file.type,
        size: file.size,
      });

      return key;
    },

    async getDownloadUrl(key: string) {
      return await downloadUrl({ key });
    },

    async removeFile(_userId: Id<"users">, fileId: Id<"filebaseFiles">, key: string) {
      await deleteFile({ key });
      await deleteMetadata({ id: fileId });
    },
  };
}

export function useUserFiles(userId?: Id<"users">) {
  return useQuery(
    api.filebaseMutations.getUserFiles,
    userId ? { userId } : "skip"
  );
}