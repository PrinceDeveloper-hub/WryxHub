import React, { useState } from 'react';
import { fs, useFsWatcher } from '../../system';

interface FileManagerAppProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenCodeFile: (fileId: string) => void;
  /** WryxOpen: open a WryxFS path whose extension is associated with an app. */
  onOpenPath?: (path: string) => void;
}

export const FileManagerApp: React.FC<FileManagerAppProps> = ({
  currentPath,
  onNavigate,
  onOpenCodeFile,
  onOpenPath,
}) => {
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [creating, setCreating] = useState(false);

  // Watch the current directory for changes
  const entries = useFsWatcher(currentPath, true);

  const parts = currentPath.split('/').filter(Boolean);

  const handleGoUp = () => {
    if (parts.length <= 1) return;
    const parent = '/' + parts.slice(0, -1).join('/');
    onNavigate(parent);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed || creating) return;

    setCreating(true);
    try {
      const newPath = `${currentPath}/${trimmed}`;
      await fs.createDirectory(newPath);
      setNewFolderName('');
      setShowNewFolderInput(false);
    } catch (error) {
      console.error('Failed to create folder:', error);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Path & Actions Bar */}
      <div className="px-gutter-md py-gutter-xs bg-dark-surface-container border-b border-dark-outline-variant/40 flex items-center justify-between gap-gutter-sm shrink-0">
        <div className="flex items-center gap-gutter-xs min-w-0">
          <button
            type="button"
            onClick={handleGoUp}
            disabled={currentPath === '/home/wryx'}
            aria-label="Go up one directory"
            className="p-1 rounded hover:bg-dark-surface-container-high disabled:opacity-40 text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_upward
            </span>
          </button>
          <span className="font-mono text-mono-sm text-dark-on-surface-variant truncate">
            {currentPath}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowNewFolderInput((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-dark-surface-container-high hover:bg-dark-surface-bright text-dark-on-surface font-label text-label-sm shrink-0"
        >
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            create_new_folder
          </span>
          <span>New Folder</span>
        </button>
      </div>

      {showNewFolderInput && (
        <form
          onSubmit={handleCreateSubmit}
          className="px-gutter-md py-gutter-xs bg-dark-surface-container-low border-b border-dark-outline-variant/40 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Folder name..."
            disabled={creating}
            className="flex-1 px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none"
          />
          <button
            type="submit"
            disabled={creating}
            className="px-2.5 py-1 rounded bg-dark-primary-container text-dark-on-primary-container font-label text-label-sm"
          >
            {creating ? 'Creating...' : 'Create'}
          </button>
        </form>
      )}

      {/* Grid of entries */}
      <div className="flex-1 p-gutter-md grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm content-start overflow-auto">
        {entries.length === 0 ? (
          <div className="col-span-full py-8 text-center font-body text-body-sm text-dark-on-surface-variant">
            Empty directory
          </div>
        ) : (
          entries.map((entry: { name: string; type: 'dir' | 'file'; path: string; linkedFileId?: string }) => (
            <button
              key={entry.path}
              type="button"
              onClick={() => {
                if (entry.type === 'dir') {
                  onNavigate(entry.path);
                } else if (entry.linkedFileId) {
                  onOpenCodeFile(entry.linkedFileId);
                } else if (onOpenPath) {
                  onOpenPath(entry.path);
                }
              }}
              className="p-gutter-sm rounded bg-dark-surface-container hover:bg-dark-surface-container-high border border-dark-outline-variant/40 flex items-center gap-2 text-left transition-colors"
            >
              <span
                className={`material-symbols-outlined text-headline-md shrink-0 ${
                  entry.type === 'dir' ? 'text-dark-primary' : 'text-dark-secondary'
                }`}
                aria-hidden="true"
              >
                {entry.type === 'dir' ? 'folder' : 'description'}
              </span>
              <span className="font-body text-body-sm text-dark-on-surface truncate">
                {entry.name}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
};