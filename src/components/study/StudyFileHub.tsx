import { useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useAuth } from "@/lib/auth";
import { Icon } from "../Icon";
import { SafeImage } from "../SafeImage";
import {
  STUDY_CATEGORIES,
  STUDY_ZONE_SLUG,
  deleteStudyFileRef,
  fileExtension,
  fileIcon,
  formatBytes,
  formatWhen,
  generateStudyUploadUrlRef,
  hasConvexBackend,
  listStudyFilesRef,
  saveStudyFileRef,
  validateStudyFile,
  type StudyCategory,
  type StudyFileRow,
} from "@/lib/study";

type UploadState = { name: string; progress: number; index: number; total: number } | null;

const ACCEPT = ".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg";

/**
 * Study File Hub. Files go to Convex storage through a short-lived upload URL,
 * and the metadata row is saved by the server with size and MIME checks.
 */
export const StudyFileHub = ({
  onShowToast,
}: {
  onShowToast: (message: string) => void;
}) => {
  const { user } = useAuth();
  const files = useQuery(listStudyFilesRef, { zoneSlug: STUDY_ZONE_SLUG });
  const generateUploadUrl = useMutation(generateStudyUploadUrlRef);
  const saveFile = useMutation(saveStudyFileRef);
  const removeFile = useMutation(deleteStudyFileRef);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [category, setCategory] = useState<StudyCategory>("Lecture Notes");
  const [filter, setFilter] = useState<"All" | StudyCategory>("All");
  const [uploading, setUploading] = useState<UploadState>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<StudyFileRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const visible =
    files?.filter((file) => filter === "All" || file.category === filter) ?? [];

  const uploadOne = async (file: File) => {
    if (!user) throw new Error("Sign in to upload files.");
    const validation = validateStudyFile(file);
    if (validation) throw new Error(validation);

    const uploadUrl = await generateUploadUrl({ actorEmail: user.email });
    const xhr = new XMLHttpRequest();
    const result = await new Promise<{ storageId: string }>((resolve, reject) => {
      xhr.open("POST", uploadUrl);
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return;
        setUploading((current) =>
          current ? { ...current, progress: Math.round((event.loaded / event.total) * 100) } : current,
        );
      };
      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(`Upload failed (${xhr.status}).`));
          return;
        }
        try {
          resolve(JSON.parse(xhr.responseText) as { storageId: string });
        } catch {
          reject(new Error("The upload response could not be read."));
        }
      };
      xhr.onerror = () => reject(new Error("The upload could not reach the server."));
      xhr.send(file);
    });

    await saveFile({
      actorEmail: user.email,
      actorName: user.name,
      actorAvatar: user.image,
      storageId: result.storageId,
      fileName: file.name,
      contentType: file.type || "application/octet-stream",
      category,
    });
  };

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0 || uploading || !user) return;
    const chosen = Array.from(list);
    const failures: string[] = [];

    for (let index = 0; index < chosen.length; index += 1) {
      const file = chosen[index];
      setUploading({ name: file.name, progress: 0, index: index + 1, total: chosen.length });
      try {
        await uploadOne(file);
      } catch (error) {
        failures.push(error instanceof Error ? error.message : `Could not upload ${file.name}.`);
      }
    }

    setUploading(null);
    if (inputRef.current) inputRef.current.value = "";

    const uploaded = chosen.length - failures.length;
    if (uploaded > 0) {
      onShowToast(`${uploaded} file${uploaded === 1 ? "" : "s"} added to Study Files.`);
    }
    if (failures.length > 0) onShowToast(failures[0]);
  };

  const handleDelete = async (file: StudyFileRow) => {
    if (!user) return;
    if (!window.confirm(`Delete "${file.fileName}" from Study Files?`)) return;
    setDeletingId(file._id);
    try {
      await removeFile({ fileId: file._id, actorEmail: user.email, actorRole: user.role });
      onShowToast("File deleted.");
      if (preview?._id === file._id) setPreview(null);
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : "The file could not be deleted.");
    } finally {
      setDeletingId(null);
    }
  };

  if (!hasConvexBackend) {
    return (
      <ConfigNotice
        title="Study Files is not connected"
        body="Set VITE_CONVEX_URL in .env.local, then start the app again."
      />
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 flex flex-col gap-gutter-lg">
      <div className="rounded-2xl bg-dark-surface-container clay-card p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-title text-title-md text-dark-on-surface">Study File Hub</h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              Share lecture notes, assignments, papers and slides with the zone.
            </p>
          </div>
          <label className="flex items-center gap-gutter-sm font-label text-label-sm text-dark-on-surface-variant">
            Category
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as StudyCategory)}
              className="rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface focus:outline-none"
            >
              {STUDY_CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void handleFiles(event.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-gutter-xl text-center flex flex-col items-center gap-gutter-sm transition-colors ${
            dragging
              ? "border-dark-secondary bg-dark-surface-container-high"
              : "border-dark-outline-variant/60 bg-dark-surface-container-lowest"
          }`}
        >
          <Icon name="cloud_upload" size={30} className="text-dark-secondary" />
          <p className="font-title text-title-md text-dark-on-surface">
            Drop study files here
          </p>
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            PDF, DOC, DOCX, PPT, PPTX, TXT, PNG, JPG · up to {formatBytes(15 * 1024 * 1024)} each
          </p>
          <button
            type="button"
            disabled={Boolean(uploading)}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 disabled:opacity-60 transition-opacity"
          >
            <Icon name="upload_file" size={18} />
            <span className="font-label text-label-md">Browse files</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT}
            className="hidden"
            aria-label="Choose study files"
            onChange={(event) => void handleFiles(event.target.files)}
          />
        </div>

        {uploading && (
          <div className="rounded-xl bg-dark-surface-container-lowest clay-inset p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-sm font-label text-label-sm text-dark-on-surface">
              <span className="truncate">
                Uploading {uploading.name} ({uploading.index}/{uploading.total})
              </span>
              <span className="tabular-nums">{uploading.progress}%</span>
            </div>
            <div className="h-2 rounded-full bg-dark-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-dark-primary-container transition-[width] duration-150"
                style={{ width: `${uploading.progress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-gutter-xs flex-wrap">
        {(["All", ...STUDY_CATEGORIES] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setFilter(option)}
            className={`px-gutter-sm py-1 rounded-full font-label text-label-sm transition-colors ${
              filter === option
                ? "bg-dark-secondary-container text-dark-on-secondary-container clay-pill"
                : "bg-dark-surface-container text-dark-on-surface-variant hover:bg-dark-surface-container-high"
            }`}
          >
            {option}
          </button>
        ))}
      </div>

      {files === undefined ? (
        <p className="font-body text-body-sm text-dark-on-surface-variant">Loading files…</p>
      ) : visible.length === 0 ? (
        <div className="p-gutter-xl rounded-2xl bg-dark-surface-container clay-card text-center">
          <Icon name="folder_open" size={28} className="text-dark-secondary" />
          <p className="font-title text-title-md text-dark-on-surface mt-gutter-sm">
            {files.length === 0 ? "No study files yet" : "No files in this category"}
          </p>
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            Upload material above, or pick another category.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-md">
          {visible.map((file) => {
            const canDelete = user && (user.email === file.uploaderEmail || user.role === "admin");
            return (
              <article
                key={file._id}
                className="rounded-2xl bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-sm"
              >
                <div className="flex items-start gap-gutter-sm">
                  <span className="w-10 h-10 rounded-xl bg-dark-surface-container-high clay-pill flex items-center justify-center shrink-0 text-dark-secondary">
                    <Icon name={fileIcon(file.fileName)} size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-title text-title-sm text-dark-on-surface truncate" title={file.fileName}>
                      {file.fileName}
                    </h3>
                    <p className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                      {fileExtension(file.fileName).toUpperCase()} · {formatBytes(file.size)}
                    </p>
                    <p className="font-body text-body-sm text-dark-on-surface-variant">
                      {formatWhen(file.createdAt)} · {file.category}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-gutter-sm">
                  <SafeImage
                    src={file.uploaderAvatar || ""}
                    alt={file.uploaderName}
                    fallbackText={file.uploaderName.slice(0, 2).toUpperCase()}
                    className="w-7 h-7 rounded-full object-cover ring-2 ring-dark-primary/40"
                  />
                  <span className="font-label text-label-sm text-dark-on-surface-variant truncate">
                    {file.uploaderName}
                  </span>
                  <span className="ml-auto font-label text-label-xs text-dark-on-surface-variant">
                    {file.textStatus === "ready"
                      ? "AI ready"
                      : file.textStatus === "unsupported"
                        ? "Preview only"
                        : file.textStatus === "failed"
                          ? "Text unreadable"
                          : "Reading…"}
                  </span>
                </div>

                <div className="flex items-center gap-gutter-xs flex-wrap pt-gutter-xs border-t border-dark-outline-variant/50">
                  <button
                    type="button"
                    onClick={() => setPreview(file)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-lg text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-on-surface font-label text-label-sm"
                  >
                    <Icon name="visibility" size={15} />
                    Preview
                  </button>
                  {file.url && (
                    <a
                      href={file.url}
                      download={file.fileName}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-lg text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-on-surface font-label text-label-sm"
                    >
                      <Icon name="download" size={15} />
                      Download
                    </a>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      disabled={deletingId === file._id}
                      onClick={() => void handleDelete(file)}
                      className="ml-auto inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-lg text-dark-on-surface-variant hover:bg-dark-error/20 hover:text-dark-error font-label text-label-sm disabled:opacity-60"
                    >
                      <Icon name="delete" size={15} />
                      {deletingId === file._id ? "Deleting…" : "Delete"}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {preview && (
        <div
          role="dialog"
          aria-label={`Preview ${preview.fileName}`}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-gutter-lg"
          onClick={() => setPreview(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[85vh] rounded-2xl bg-dark-surface-container clay-panel p-gutter-lg flex flex-col gap-gutter-md overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <h3 className="font-title text-title-md text-dark-on-surface truncate">
                {preview.fileName}
              </h3>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Close preview"
                className="w-8 h-8 rounded-lg hover:bg-dark-surface-container-high flex items-center justify-center text-dark-on-surface-variant"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-auto rounded-xl bg-dark-surface-container-lowest clay-inset">
              {preview.url && preview.contentType.startsWith("image/") ? (
                <img src={preview.url} alt={preview.fileName} className="max-w-full mx-auto" />
              ) : preview.url && preview.contentType === "application/pdf" ? (
                <iframe src={preview.url} title={preview.fileName} className="w-full h-[60vh] bg-white" />
              ) : (
                <p className="p-gutter-xl font-body text-body-md text-dark-on-surface-variant text-center">
                  This file type cannot be shown in the browser. Use Download to open it.
                </p>
              )}
            </div>
            {preview.url && (
              <a
                href={preview.url}
                download={preview.fileName}
                className="self-start inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
              >
                <Icon name="download" size={18} />
                Download
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const ConfigNotice = ({ title, body }: { title: string; body: string }) => (
  <div className="rounded-2xl bg-dark-surface-container clay-card p-gutter-lg flex items-start gap-gutter-md">
    <span className="w-10 h-10 rounded-xl bg-dark-error/20 text-dark-error flex items-center justify-center shrink-0">
      <Icon name="settings" size={20} />
    </span>
    <div>
      <h3 className="font-title text-title-md text-dark-on-surface">{title}</h3>
      <p className="font-body text-body-sm text-dark-on-surface-variant">{body}</p>
    </div>
  </div>
);
