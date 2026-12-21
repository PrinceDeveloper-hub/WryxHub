import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  fs,
  getUserPreferences,
  useFsWatcher,
  FsEntry,
  getStatus as getCompanionStatus,
  onStatusChange,
  discoverLinuxEnvironment,
  listLinuxDirectory,
  statLinuxPath,
  readLinuxFile,
  uploadLinuxFile,
  formatTransferProgress,
  createLinuxDirectory,
  deleteLinuxPath,
  renameLinuxPath,
  moveLinuxPath,
  copyLinuxPath,
  LinuxEnvironment,
  LinuxFsEntry,
} from '../../system';

function linuxEntryToFsEntry(entry: LinuxFsEntry): FsEntry {
  return {
    name: entry.name,
    path: entry.path,
    type: entry.kind === 'directory' ? 'dir' : 'file',
    size: String(entry.size),
    modified: new Date(entry.mtime || Date.now()).toISOString(),
    permissions: entry.kind === 'directory' ? 'drwxr-xr-x' : '-rw-r--r--',
  };
}

interface FileManagerAppProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenCodeFile: (fileId: string) => void;
  /** WryxOpen: open a WryxFS path whose extension is associated with an app. */
  onOpenPath?: (path: string) => void;
}

type ViewMode = 'grid' | 'list';
type SortField = 'name' | 'size' | 'modified' | 'type';
type SortDirection = 'asc' | 'desc';

interface ContextMenuState {
  x: number;
  y: number;
  targetPath: string;
  targetType: 'dir' | 'file';
  targetName: string;
}

export const FileManagerApp: React.FC<FileManagerAppProps> = ({
  currentPath,
  onNavigate,
  onOpenCodeFile,
  onOpenPath,
}) => {
  const filePrefs = getUserPreferences().fileManager;
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [creating, setCreating] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(filePrefs.defaultView);
  const [sortField, setSortField] = useState<SortField>(filePrefs.defaultSort);
  const [sortDirection, setSortDirection] = useState<SortDirection>(filePrefs.defaultSortDirection);
  const [searchQuery, setSearchQuery] = useState('');
  const [showHidden, setShowHidden] = useState(filePrefs.showHiddenFiles);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [operationStatus, setOperationStatus] = useState<{ type: 'copy' | 'move'; paths: string[] } | null>(null);
  const [renaming, setRenaming] = useState<{ path: string; name: string } | null>(null);
  const [preview, setPreview] = useState<{ path: string; content: string; metadata: FsEntry } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastClickRef = useRef<{ path: string; time: number } | null>(null);

  // Filesystem source: WryxFS is the browser's virtual workspace; Linux is the
  // real Ubuntu filesystem reached through the WryxBridge companion.
  const [source, setSource] = useState<'wryxfs' | 'linux'>('wryxfs');
  const [linuxEnv, setLinuxEnv] = useState<LinuxEnvironment | null>(null);
  const [linuxPath, setLinuxPath] = useState('/');
  const [linuxEntries, setLinuxEntries] = useState<FsEntry[]>([]);
  const [linuxRefreshKey, setLinuxRefreshKey] = useState(0);
  const [notice, setNotice] = useState<{ kind: 'error' | 'success' | 'info'; text: string } | null>(null);
  const userChoseSourceRef = useRef(false);
  const linuxPathInitializedRef = useRef(false);

  // Watch the current directory for changes (WryxFS) or poll the real WSL path.
  const wryxEntries = useFsWatcher(currentPath, source === 'wryxfs');
  const entries = source === 'linux' ? linuxEntries : wryxEntries;
  const displayPath = source === 'linux' ? linuxPath : currentPath;

  useEffect(() => {
    let cancelled = false;
    const refreshEnvironment = async () => {
      const status = getCompanionStatus();
      const env = await discoverLinuxEnvironment(true);
      if (cancelled) return;
      setLinuxEnv(env);
      if (!status.connected || !status.paired) return;
      if (env.status === 'connected' && env.distro) {
        if (!userChoseSourceRef.current) setSource('linux');
        if (!linuxPathInitializedRef.current) {
          linuxPathInitializedRef.current = true;
          setLinuxPath(env.home || '/');
        }
      }
    };
    void refreshEnvironment();
    const unsubscribe = onStatusChange(() => {
      void refreshEnvironment();
    });
    const timer = setInterval(() => {
      void refreshEnvironment();
    }, 15000);
    return () => {
      cancelled = true;
      unsubscribe();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (source !== 'linux') return;
    if (linuxEnv?.status !== 'connected' || !linuxEnv.distro) {
      setLinuxEntries([]);
      return;
    }
    const distro = linuxEnv.distro;
    let mounted = true;
    const load = async () => {
      const res = await listLinuxDirectory(distro, linuxPath);
      if (!mounted) return;
      if (res.ok && res.entries) {
        setLinuxEntries(res.entries.map(linuxEntryToFsEntry));
        // Clear a previous directory-listing error once the directory loads.
        setNotice((prev) =>
          prev && prev.kind === 'error' && prev.text.startsWith(`Ubuntu (${distro}): `) ? null : prev,
        );
      } else {
        setLinuxEntries([]);
        setNotice({ kind: 'error', text: `Ubuntu (${distro}): ${res.error ?? 'Unable to list directory'}` });
      }
    };
    void load();
    const timer = setInterval(() => {
      void load();
    }, 2000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [source, linuxEnv?.status, linuxEnv?.distro, linuxPath, linuxRefreshKey]);

  const requireLinuxDistro = useCallback((): string | null => {
    if (source !== 'linux') return null;
    if (linuxEnv?.status === 'connected' && linuxEnv.distro) return linuxEnv.distro;
    setNotice({
      kind: 'error',
      text: linuxEnv?.error ?? 'Ubuntu (WSL) is not connected through WryxBridge',
    });
    return null;
  }, [source, linuxEnv]);

  const navigateTo = useCallback(
    (path: string) => {
      setSelectedPaths(new Set());
      if (source === 'linux') setLinuxPath(path);
      else onNavigate(path);
    },
    [source, onNavigate],
  );

  const parts = displayPath.split('/').filter(Boolean);

  // Filter and sort entries
  const filteredEntries = useMemo(() => {
    let result = entries.filter((entry) => {
      if (!showHidden && entry.name.startsWith('.')) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return entry.name.toLowerCase().includes(q);
      }
      return true;
    });

    result = [...result].sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'size':
          comparison = parseInt(a.size, 10) - parseInt(b.size, 10);
          break;
        case 'modified':
          comparison = new Date(a.modified).getTime() - new Date(b.modified).getTime();
          break;
        case 'type':
          comparison = (a.type === 'dir' ? 0 : 1) - (b.type === 'dir' ? 0 : 1);
          break;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [entries, showHidden, searchQuery, sortField, sortDirection]);

  const handleGoUp = useCallback(() => {
    if (source === 'linux') {
      if (linuxPath === '/') return;
      const parentParts = linuxPath.split('/').filter(Boolean);
      parentParts.pop();
      setLinuxPath(parentParts.length ? '/' + parentParts.join('/') : '/');
      setSelectedPaths(new Set());
      return;
    }
    if (parts.length <= 1) return;
    const parent = '/' + parts.slice(0, -1).join('/');
    onNavigate(parent);
    setSelectedPaths(new Set());
  }, [source, linuxPath, parts, onNavigate]);

  const handleCreateSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed || creating) return;
    const newPath = displayPath === '/' ? `/${trimmed}` : `${displayPath}/${trimmed}`;

    setCreating(true);
    try {
      if (source === 'linux') {
        const distro = requireLinuxDistro();
        if (!distro) return;
        const res = await createLinuxDirectory(distro, newPath);
        if (!res.ok) {
          setNotice({ kind: 'error', text: `New folder failed: ${res.error ?? 'Unknown error'}` });
          return;
        }
        setNotice({ kind: 'success', text: `Created directory ${newPath} in Ubuntu (${distro})` });
        setLinuxRefreshKey((k) => k + 1);
      } else {
        await fs.createDirectory(newPath);
      }
      setNewFolderName('');
      setShowNewFolderInput(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setNotice({ kind: 'error', text: `New folder failed: ${message}` });
      console.error('Failed to create folder:', error);
    } finally {
      setCreating(false);
    }
  }, [newFolderName, creating, displayPath, source, requireLinuxDistro]);

  // Selection handling
  const toggleSelect = useCallback((path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedPaths(new Set(filteredEntries.map((e) => e.path)));
  }, [filteredEntries]);

  const clearSelection = useCallback(() => {
    setSelectedPaths(new Set());
  }, []);

  const isSelected = useCallback((path: string) => selectedPaths.has(path), [selectedPaths]);

  // Context menu
  const handleContextMenu = useCallback((e: React.MouseEvent, entry: FsEntry) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      targetPath: entry.path,
      targetType: entry.type,
      targetName: entry.name,
    });
  }, []);

  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  // Double-click detection for rename
  const handleClick = useCallback((entry: FsEntry) => {
    const now = Date.now();
    const last = lastClickRef.current;
    if (last && last.path === entry.path && now - last.time < 300) {
      // Double-click - start rename
      setRenaming({ path: entry.path, name: entry.name });
    }
    lastClickRef.current = { path: entry.path, time: now };
  }, []);

  // File operations
  const handleDelete = useCallback(async (paths: string[]) => {
    if (!paths.length) return;
    if (!confirm(`Delete ${paths.length} item(s)? This cannot be undone.`)) return;

    if (source === 'linux') {
      const distro = requireLinuxDistro();
      if (!distro) return;
      const failures: string[] = [];
      for (const path of paths) {
        const res = await deleteLinuxPath(distro, path);
        if (!res.ok) failures.push(`${path}: ${res.error ?? 'failed'}`);
      }
      if (failures.length > 0) {
        setNotice({ kind: 'error', text: `Delete failed in Ubuntu (${distro}) — ${failures.join('; ')}` });
      } else {
        setNotice({ kind: 'success', text: `Deleted ${paths.length} item(s) from Ubuntu (${distro})` });
        setLinuxRefreshKey((k) => k + 1);
      }
    } else {
      for (const path of paths) {
        try {
          const meta = await fs.getMetadata(path);
          await fs.deleteFile(path, meta.type === 'dir');
        } catch (error) {
          console.error(`Failed to delete ${path}:`, error);
          setNotice({ kind: 'error', text: `Delete failed in WryxFS: ${error instanceof Error ? error.message : String(error)}` });
        }
      }
    }
    setSelectedPaths(new Set());
    closeContextMenu();
  }, [closeContextMenu, source, requireLinuxDistro]);

  const handleRename = useCallback(async (oldPath: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldPath.split('/').pop()) return;

    const parent = oldPath.substring(0, oldPath.lastIndexOf('/')) || '/';
    const newPath = `${parent === '/' ? '' : parent}/${trimmed}`;

    if (source === 'linux') {
      const distro = requireLinuxDistro();
      if (!distro) return;
      const res = await renameLinuxPath(distro, oldPath, newPath);
      if (!res.ok) {
        setNotice({ kind: 'error', text: `Rename failed in Ubuntu (${distro}): ${res.error ?? 'Unknown error'}` });
        return;
      }
      setRenaming(null);
      setLinuxRefreshKey((k) => k + 1);
      setNotice({ kind: 'success', text: `Renamed to ${newPath} in Ubuntu (${distro})` });
      return;
    }

    try {
      await fs.rename(oldPath, newPath);
      setRenaming(null);
    } catch (error) {
      console.error('Failed to rename:', error);
      setNotice({ kind: 'error', text: `Rename failed in WryxFS: ${error instanceof Error ? error.message : String(error)}` });
    }
  }, [source, requireLinuxDistro]);

  const handleCopy = useCallback((paths: string[]) => {
    if (!paths.length) return;
    setOperationStatus({ type: 'copy', paths });
  }, []);

  const handlePaste = useCallback(async () => {
    if (!operationStatus) return;
    const { type, paths: pastePaths } = operationStatus;

    if (source === 'linux') {
      const distro = requireLinuxDistro();
      if (!distro) return;
      const failures: string[] = [];
      for (const srcPath of pastePaths) {
        const fileName = srcPath.split('/').pop()!;
        const destPath = displayPath === '/' ? `/${fileName}` : `${displayPath}/${fileName}`;
        const res = type === 'copy'
          ? await copyLinuxPath(distro, srcPath, destPath)
          : await moveLinuxPath(distro, srcPath, destPath);
        if (!res.ok) failures.push(`${srcPath}: ${res.error ?? 'failed'}`);
      }
      if (failures.length > 0) {
        setNotice({ kind: 'error', text: `${type === 'copy' ? 'Copy' : 'Move'} failed in Ubuntu (${distro}) — ${failures.join('; ')}` });
      } else {
        setNotice({ kind: 'success', text: `${type === 'copy' ? 'Copied' : 'Moved'} ${pastePaths.length} item(s) in Ubuntu (${distro})` });
        setLinuxRefreshKey((k) => k + 1);
      }
    } else {
      for (const srcPath of pastePaths) {
        try {
          const fileName = srcPath.split('/').pop()!;
          const destPath = `${currentPath}/${fileName}`;

          if (type === 'copy') {
            await fs.copy(srcPath, destPath);
          } else if (type === 'move') {
            await fs.move(srcPath, destPath);
          }
        } catch (error) {
          console.error(`Failed to ${type} ${srcPath}:`, error);
          setNotice({ kind: 'error', text: `${type === 'copy' ? 'Copy' : 'Move'} failed in WryxFS: ${error instanceof Error ? error.message : String(error)}` });
        }
      }
    }
    setOperationStatus(null);
    setSelectedPaths(new Set());
  }, [operationStatus, currentPath, displayPath, source, requireLinuxDistro]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = operationStatus?.type === 'move' ? 'move' : 'copy';
  }, [operationStatus]);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    try {
      const data = e.dataTransfer.getData('application/x-wryxfs-paths');
      if (!data) return;
      await handlePaste();
    } catch {
      // Ignore invalid drops
    }
  }, [handlePaste]);

  // Preview
  const handlePreview = useCallback(async (entry: FsEntry) => {
    if (entry.type === 'dir') return;
    if (source === 'linux') {
      const distro = requireLinuxDistro();
      if (!distro) return;
      const stat = await statLinuxPath(distro, entry.path);
      if (stat.ok && stat.stat && stat.stat.size > 2 * 1024 * 1024) {
        setNotice({
          kind: 'info',
          text: `Ubuntu (${distro}): ${entry.name} is larger than 2 MB; preview is limited to text files below that size`,
        });
        return;
      }
      const res = await readLinuxFile(distro, entry.path, {
        onProgress: (progress) => {
          if (progress.phase === 'transferring' || progress.phase === 'starting' || progress.phase === 'verifying') {
            setNotice({ kind: 'info', text: formatTransferProgress(progress) });
          }
        },
      });
      if (!res.ok || res.content === undefined) {
        setNotice({ kind: 'error', text: `Open failed in Ubuntu (${distro}): ${res.error ?? 'Unable to read file'}` });
        return;
      }
      if (res.content.includes('\u0000')) {
        setNotice({ kind: 'error', text: `Open failed in Ubuntu (${distro}): binary files are not supported by the text preview` });
        return;
      }
      setNotice(null);
      setPreview({ path: entry.path, content: res.content, metadata: entry });
      return;
    }
    try {
      const file = await fs.readFile(entry.path);
      setPreview({ path: entry.path, content: file.content, metadata: entry });
    } catch (error) {
      console.error('Failed to preview:', error);
      setNotice({ kind: 'error', text: `Open failed in WryxFS: ${error instanceof Error ? error.message : String(error)}` });
    }
  }, [source, requireLinuxDistro]);

  const closePreview = useCallback(() => setPreview(null), []);

  // Upload files
  const handleUpload = useCallback(async (files: FileList) => {
    if (source === 'linux') {
      const distro = requireLinuxDistro();
      if (!distro) return;
      const failures: string[] = [];
      for (const file of Array.from(files)) {
        const destPath = displayPath === '/' ? `/${file.name}` : `${displayPath}/${file.name}`;
        try {
          // Stream through the staged resumable transfer (SHA-256 verified,
          // existing destinations are refused instead of overwritten).
          const res = await uploadLinuxFile(distro, destPath, file, {
            onProgress: (progress) => {
              setNotice({ kind: 'info', text: formatTransferProgress(progress) });
            },
          });
          if (!res.ok) failures.push(`${file.name}: ${res.error ?? 'failed'}`);
        } catch (error) {
          failures.push(`${file.name}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      if (failures.length > 0) {
        setNotice({ kind: 'error', text: `Upload failed in Ubuntu (${distro}) — ${failures.join('; ')}` });
      } else {
        setNotice({ kind: 'success', text: `Uploaded ${files.length} file(s) to ${displayPath} in Ubuntu (${distro})` });
        setLinuxRefreshKey((k) => k + 1);
      }
      return;
    }

    for (const file of Array.from(files)) {
      const destPath = `${currentPath}/${file.name}`;
      try {
        const content = await file.text();
        await fs.writeFile(destPath, content);
      } catch (error) {
        console.error(`Failed to upload ${file.name}:`, error);
        setNotice({ kind: 'error', text: `Upload failed in WryxFS: ${error instanceof Error ? error.message : String(error)}` });
      }
    }
  }, [currentPath, displayPath, source, requireLinuxDistro]);

  // Format size
  const formatSize = useCallback((sizeStr: string) => {
    const bytes = parseInt(sizeStr, 10);
    if (isNaN(bytes)) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  }, []);

  const openEntry = useCallback((entry: FsEntry) => {
    if (entry.type === 'dir') {
      navigateTo(entry.path);
      return;
    }
    if (source === 'linux') {
      void handlePreview(entry);
      return;
    }
    if (entry.linkedFileId) onOpenCodeFile(entry.linkedFileId);
    else if (onOpenPath) onOpenPath(entry.path);
  }, [navigateTo, source, handlePreview, onOpenCodeFile, onOpenPath]);

  const displayName = useCallback((name: string) => {
    if (filePrefs.showFileExtensions) return name;
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(0, dot) : name;
  }, [filePrefs.showFileExtensions]);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'a' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        selectAll();
      } else if (e.key === 'Escape') {
        clearSelection();
        closeContextMenu();
        setRenaming(null);
        closePreview();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedPaths.size > 0) handleDelete(Array.from(selectedPaths));
      } else if (e.key === 'c' && (e.metaKey || e.ctrlKey)) {
        if (selectedPaths.size > 0) handleCopy(Array.from(selectedPaths));
      } else if (e.key === 'v' && (e.metaKey || e.ctrlKey)) {
        handlePaste();
      } else if (e.key === 'F2' && selectedPaths.size === 1) {
        const path = Array.from(selectedPaths)[0];
        const entry = entries.find((e) => e.path === path);
        if (entry) setRenaming({ path: entry.path, name: entry.name });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [entries, selectedPaths, operationStatus, selectAll, clearSelection, closeContextMenu, handleDelete, handleCopy, handlePaste]);

  // Close context menu on outside click/scroll
  useEffect(() => {
    const handleClick = () => closeContextMenu();
    const handleScroll = () => closeContextMenu();
    document.addEventListener('click', handleClick);
    document.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('click', handleClick);
      document.removeEventListener('scroll', handleScroll, true);
    };
  }, [closeContextMenu]);

  const linuxStatusLabel = !linuxEnv
    ? 'Checking WryxBridge…'
    : linuxEnv.status === 'connected'
      ? `Connected · Ubuntu ${linuxEnv.distro} · ${linuxEnv.user ?? ''}@${linuxEnv.home ?? ''}${linuxEnv.osName ? ` · ${linuxEnv.osName}` : ''}`
      : linuxEnv.status === 'disconnected'
        ? `Disconnected — ${linuxEnv.error ?? 'WryxBridge companion not reachable'}`
        : linuxEnv.status === 'unpaired'
          ? `Not paired — ${linuxEnv.error ?? 'Pair with WryxBridge in Settings → System'}`
          : linuxEnv.status === 'permission_denied'
            ? `Permission denied — ${linuxEnv.error ?? 'Access denied'}`
            : `Operation failed — ${linuxEnv.error ?? 'Unknown error'}`;
  const linuxConnected = linuxEnv?.status === 'connected';
  const linuxStatusTone = linuxConnected
    ? 'text-success'
    : linuxEnv?.status === 'permission_denied' || linuxEnv?.status === 'failed'
      ? 'text-danger'
      : 'text-dark-on-surface-variant';

  return (
    <div className="flex-1 flex flex-col min-h-0" onDragOver={handleDragOver} onDrop={handleDrop}>
      {/* Source & real connection status */}
      <div className="px-gutter-md py-gutter-xs bg-dark-surface-container-high border-b border-dark-outline-variant/40 flex flex-wrap items-center gap-gutter-sm shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              userChoseSourceRef.current = true;
              setSource('linux');
              setSelectedPaths(new Set());
              setNotice(null);
              if (linuxConnected && linuxEnv?.home && !linuxPathInitializedRef.current) {
                linuxPathInitializedRef.current = true;
                setLinuxPath(linuxEnv.home);
              }
            }}
            className={`px-2 py-1 rounded font-label text-label-sm transition-colors ${
              source === 'linux'
                ? 'bg-dark-primary-container text-dark-on-primary-container'
                : 'bg-dark-surface-container-lowest text-dark-on-surface-variant hover:bg-dark-surface-bright'
            }`}
            title="Real Ubuntu filesystem via WryxBridge (WSL)"
          >
            Ubuntu (WSL)
          </button>
          <button
            type="button"
            onClick={() => {
              userChoseSourceRef.current = true;
              setSource('wryxfs');
              setSelectedPaths(new Set());
              setNotice(null);
            }}
            className={`px-2 py-1 rounded font-label text-label-sm transition-colors ${
              source === 'wryxfs'
                ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                : 'bg-dark-surface-container-lowest text-dark-on-surface-variant hover:bg-dark-surface-bright'
            }`}
            title="Browser virtual workspace (WryxFS) — not the Ubuntu filesystem"
          >
            WryxFS (browser only)
          </button>
        </div>
        <span className={`font-mono text-mono-xs truncate ${linuxStatusTone}`} title={linuxStatusLabel}>
          {linuxStatusLabel}
        </span>
        {source === 'wryxfs' && (
          <span className="font-mono text-mono-xs text-dark-on-surface-variant">
            — viewing virtual WryxFS, not Ubuntu
          </span>
        )}
      </div>

      {notice && (
        <div
          className={`px-gutter-md py-gutter-xs border-b flex items-center justify-between gap-gutter-sm shrink-0 ${
            notice.kind === 'error'
              ? 'bg-danger/10 border-danger/40 text-danger'
              : notice.kind === 'success'
                ? 'bg-success/10 border-success/40 text-success'
                : 'bg-dark-surface-container border-dark-outline-variant/40 text-dark-on-surface-variant'
          }`}
        >
          <span className="font-mono text-mono-sm truncate">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-label text-label-sm hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Path & Actions Bar */}
      <div className="px-gutter-md py-gutter-xs bg-dark-surface-container border-b border-dark-outline-variant/40 flex items-center justify-between gap-gutter-sm shrink-0">
        <div className="flex items-center gap-gutter-xs min-w-0">
          <button
            type="button"
            onClick={handleGoUp}
            disabled={source === 'linux' ? displayPath === '/' : displayPath === '/home/wryx'}
            aria-label="Go up one directory"
            className="p-1 rounded hover:bg-dark-surface-container-high disabled:opacity-40 text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_upward
            </span>
          </button>
          <span className="font-mono text-mono-sm text-dark-on-surface-variant truncate">
            {displayPath}
          </span>
        </div>

        <div className="flex items-center gap-gutter-xs">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            className="px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none w-48"
            aria-label="Search files"
          />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1 rounded ${viewMode === 'grid' ? 'bg-dark-primary-container text-dark-on-primary-container' : 'hover:bg-dark-surface-container-high'} text-dark-on-surface`}
              aria-label="Grid view"
              title="Grid view"
            >
              <span className="material-symbols-outlined text-body-sm">grid_view</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1 rounded ${viewMode === 'list' ? 'bg-dark-primary-container text-dark-on-primary-container' : 'hover:bg-dark-surface-container-high'} text-dark-on-surface`}
              aria-label="List view"
              title="List view"
            >
              <span className="material-symbols-outlined text-body-sm">view_list</span>
            </button>
          </div>

          <select
            value={`${sortField}:${sortDirection}`}
            onChange={(e) => {
              const [field, dir] = e.target.value.split(':');
              setSortField(field as SortField);
              setSortDirection(dir as SortDirection);
            }}
            className="px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none"
            aria-label="Sort by"
          >
            <option value="name:asc">Name ↑</option>
            <option value="name:desc">Name ↓</option>
            <option value="size:asc">Size ↑</option>
            <option value="size:desc">Size ↓</option>
            <option value="modified:asc">Modified ↑</option>
            <option value="modified:desc">Modified ↓</option>
            <option value="type:asc">Type ↑</option>
            <option value="type:desc">Type ↓</option>
          </select>

          <label className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface font-label text-label-sm cursor-pointer">
            <input
              type="checkbox"
              checked={showHidden}
              onChange={(e) => setShowHidden(e.target.checked)}
              className="sr-only peer"
            />
            <span className="material-symbols-outlined text-body-sm peer-checked:text-dark-primary">visibility</span>
            <span>Hidden</span>
          </label>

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

          <label className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface font-label text-label-sm cursor-pointer">
            <span className="material-symbols-outlined text-body-sm">upload</span>
            <span>Upload</span>
            <input
              type="file"
              ref={fileInputRef}
              multiple
              onChange={(e) => e.target.files && handleUpload(e.target.files)}
              className="sr-only"
            />
          </label>
        </div>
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

      {/* Selection bar */}
      {selectedPaths.size > 0 && (
        <div className="px-gutter-md py-gutter-xs bg-dark-primary-container/20 border-b border-dark-primary/40 flex items-center justify-between gap-gutter-sm shrink-0">
          <span className="font-mono text-mono-sm text-dark-primary">
            {selectedPaths.size} item(s) selected
          </span>
          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => handleCopy(Array.from(selectedPaths))}
              className="px-2 py-1 rounded bg-dark-surface-container-high text-dark-on-surface font-label text-label-sm hover:bg-dark-surface-bright"
            >
              <span className="material-symbols-outlined text-body-xs">content_copy</span> Copy
            </button>
            <button
              type="button"
              onClick={() => setOperationStatus({ type: 'move', paths: Array.from(selectedPaths) })}
              className="px-2 py-1 rounded bg-dark-surface-container-high text-dark-on-surface font-label text-label-sm hover:bg-dark-surface-bright"
            >
              <span className="material-symbols-outlined text-body-xs">content_cut</span> Cut
            </button>
            {operationStatus && (
              <button
                type="button"
                onClick={handlePaste}
                className="px-2 py-1 rounded bg-dark-primary-container text-dark-on-primary-container font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-body-xs">content_paste</span> Paste
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDelete(Array.from(selectedPaths))}
              className="px-2 py-1 rounded bg-danger/10 border border-danger/30 text-danger font-label text-label-sm hover:bg-danger/20"
            >
              <span className="material-symbols-outlined text-body-xs">delete</span> Delete
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="px-2 py-1 rounded bg-dark-surface-container-high text-dark-on-surface font-label text-label-sm hover:bg-dark-surface-bright"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Operation status */}
      {operationStatus && (
        <div className="px-gutter-md py-gutter-xs bg-dark-secondary-container/20 border-b border-dark-secondary/40 flex items-center gap-gutter-sm shrink-0">
          <span className="font-mono text-mono-sm text-dark-secondary">
            {operationStatus.type === 'copy' ? 'Copy' : 'Move'} {operationStatus.paths.length} item(s) — click Paste to complete
          </span>
          <button
            type="button"
            onClick={() => setOperationStatus(null)}
            className="px-2 py-1 rounded bg-dark-surface-container-high text-dark-on-surface font-label text-label-sm"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Grid/List of entries */}
      <div
        className={`flex-1 p-gutter-md overflow-auto ${
          viewMode === 'grid'
            ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-gutter-sm content-start'
            : 'flex flex-col'
        }`}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {filteredEntries.length === 0 ? (
          <div className={`${viewMode === 'grid' ? 'col-span-full' : 'flex-1'} flex items-center justify-center`} style={{ minHeight: '200px' }}>
            <div className="text-center font-body text-body-sm text-dark-on-surface-variant">
              {searchQuery ? `No matches for "${searchQuery}"` : 'Empty directory'}
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          filteredEntries.map((entry) => (
            <FileGridItem
              key={entry.path}
              entry={entry}
              selected={isSelected(entry.path)}
              onClick={() => handleClick(entry)}
              onSelect={toggleSelect}
              onContextMenu={handleContextMenu}
              onDoubleClick={() => openEntry(entry)}
              onOpen={() => openEntry(entry)}
              singleClickOpen={filePrefs.singleClickOpen}
              displayName={displayName(entry.name)}
              formatSize={formatSize}
            />
          ))
        ) : (
          <>
            <FileListHeader
              sortField={sortField}
              sortDirection={sortDirection}
              onSort={setSortField}
            />
            {filteredEntries.map((entry) => (
              <FileListItem
                key={entry.path}
                entry={entry}
                selected={isSelected(entry.path)}
                onClick={() => handleClick(entry)}
                onSelect={toggleSelect}
                onContextMenu={handleContextMenu}
                onDoubleClick={() => openEntry(entry)}
                onOpen={() => openEntry(entry)}
                singleClickOpen={filePrefs.singleClickOpen}
                displayName={displayName(entry.name)}
                formatSize={formatSize}
              />
            ))}
          </>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          entry={{
            name: contextMenu.targetName,
            path: contextMenu.targetPath,
            type: contextMenu.targetType,
          }}
          operationStatus={operationStatus}
          onClose={closeContextMenu}
          onOpen={() => {
            if (contextMenu.targetType === 'dir') {
              navigateTo(contextMenu.targetPath);
            } else if (source === 'linux') {
              void handlePreview({
                name: contextMenu.targetName,
                path: contextMenu.targetPath,
                type: contextMenu.targetType,
                size: '0',
                modified: '',
                permissions: '',
              } as FsEntry);
            } else if (onOpenPath) {
              onOpenPath(contextMenu.targetPath);
            }
          }}
          onRename={() => setRenaming({ path: contextMenu.targetPath, name: contextMenu.targetName })}
          onCopy={() => handleCopy(selectedPaths.size > 1 ? Array.from(selectedPaths) : [contextMenu.targetPath])}
          onCut={() => setOperationStatus({ type: 'move', paths: selectedPaths.size > 1 ? Array.from(selectedPaths) : [contextMenu.targetPath] })}
          onPaste={handlePaste}
          onDelete={() => handleDelete(selectedPaths.size > 1 ? Array.from(selectedPaths) : [contextMenu.targetPath])}
          onProperties={filePrefs.previewEnabled ? () => handlePreview({ name: contextMenu.targetName, path: contextMenu.targetPath, type: contextMenu.targetType, size: '0', modified: '', permissions: '' } as FsEntry) : undefined}
        />
      )}

      {/* Rename Inline */}
      {renaming && (
        <RenameOverlay
          path={renaming.path}
          initialName={renaming.name}
          onConfirm={handleRename}
          onCancel={() => setRenaming(null)}
        />
      )}

      {/* Preview Modal */}
      {preview && (
        <PreviewModal
          entry={preview.metadata}
          content={preview.content}
          onClose={closePreview}
        />
      )}
    </div>
  );
};

// --- Sub-components ---

function FileGridItem({
  entry,
  selected,
  onClick,
  onSelect,
  onContextMenu,
  onDoubleClick,
  onOpen,
  singleClickOpen,
  displayName,
  formatSize,
}: {
  entry: FsEntry;
  selected: boolean;
  onClick: () => void;
  onSelect: (path: string) => void;
  onContextMenu: (e: React.MouseEvent, entry: FsEntry) => void;
  onDoubleClick: () => void;
  onOpen: () => void;
  singleClickOpen: boolean;
  displayName: string;
  formatSize: (size: string) => string;
}) {
  const handleClick = (e: React.MouseEvent) => {
    if (singleClickOpen && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      onOpen();
      return;
    }
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      onSelect(entry.path);
    } else {
      onClick();
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => onContextMenu(e, entry)}
      draggable={true}
      className={`p-gutter-sm rounded bg-dark-surface-container hover:bg-dark-surface-container-high border border-dark-outline-variant/40 flex flex-col items-center gap-1 text-center transition-colors ${
        selected ? 'ring-2 ring-dark-primary ring-offset-2 ring-offset-dark-surface-container' : ''
      }`}
    >
      <span
        className={`material-symbols-outlined text-headline-md shrink-0 ${
          entry.type === 'dir' ? 'text-dark-primary' : 'text-dark-secondary'
        }`}
        aria-hidden="true"
      >
        {entry.type === 'dir' ? 'folder' : 'description'}
      </span>
      <span className="font-body text-body-sm text-dark-on-surface truncate max-w-[120px]">
        {displayName}
      </span>
      <span className="font-mono text-mono-xs text-dark-on-surface-variant">
        {formatSize(entry.size)}
      </span>
    </button>
  );
}

function FileListHeader({
  sortField,
  sortDirection,
  onSort,
}: {
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
}) {
  const HeaderCell = ({ children, field }: { children: React.ReactNode; field?: SortField }) => (
    <div className="px-gutter-sm py-gutter-xs font-label text-label-sm text-dark-on-surface-variant truncate select-none cursor-pointer hover:text-dark-on-surface"
      onClick={() => field && onSort(field)}
    >
      <div className="flex items-center gap-1">
        {children}
        {field === sortField && (
          <span className="material-symbols-outlined text-body-xs">
            {sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward'}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-[1fr_80px_140px_140px] gap-gutter-xs px-gutter-sm py-gutter-xs bg-dark-surface-container border-b border-dark-outline-variant/40 sticky top-0 z-10">
      <HeaderCell field="name">Name</HeaderCell>
      <HeaderCell field="size">Size</HeaderCell>
      <HeaderCell field="modified">Modified</HeaderCell>
      <HeaderCell field="type">Type</HeaderCell>
    </div>
  );
}

function FileListItem({
  entry,
  selected,
  onClick,
  onSelect,
  onContextMenu,
  onDoubleClick,
  onOpen,
  singleClickOpen,
  displayName,
  formatSize,
}: {
  entry: FsEntry;
  selected: boolean;
  onClick: () => void;
  onSelect: (path: string) => void;
  onContextMenu: (e: React.MouseEvent, entry: FsEntry) => void;
  onDoubleClick: () => void;
  onOpen: () => void;
  singleClickOpen: boolean;
  displayName: string;
  formatSize: (size: string) => string;
}) {
  const handleClick = (e: React.MouseEvent) => {
    if (singleClickOpen && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      onOpen();
      return;
    }
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      onSelect(entry.path);
    } else {
      onClick();
    }
  };

  return (
    <div
      onClick={handleClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => onContextMenu(e, entry)}
      draggable={true}
      className={`grid grid-cols-[1fr_80px_140px_140px] gap-gutter-xs px-gutter-sm py-gutter-xs rounded hover:bg-dark-surface-container-high border border-transparent transition-colors ${
        selected ? 'bg-dark-primary-container/20 ring-1 ring-dark-primary' : ''
      }`}
    >
      <div className="flex items-center gap-gutter-sm truncate min-w-0">
        <span
          className={`material-symbols-outlined text-body-md shrink-0 ${
            entry.type === 'dir' ? 'text-dark-primary' : 'text-dark-secondary'
          }`}
          aria-hidden="true"
        >
          {entry.type === 'dir' ? 'folder' : 'description'}
        </span>
        <span className="font-body text-body-sm text-dark-on-surface truncate">
          {displayName}
        </span>
      </div>
      <div className="font-mono text-mono-xs text-dark-on-surface-variant text-right">
        {formatSize(entry.size)}
      </div>
      <div className="font-mono text-mono-xs text-dark-on-surface-variant">
        {new Date(entry.modified).toLocaleString()}
      </div>
      <div className="font-mono text-mono-xs text-dark-on-surface-variant">
        {entry.type === 'dir' ? 'Folder' : 'File'}
      </div>
    </div>
  );
}

function ContextMenu({
  x,
  y,
  entry,
  operationStatus,
  onClose,
  onOpen,
  onRename,
  onCopy,
  onCut,
  onPaste,
  onDelete,
  onProperties,
}: {
  x: number;
  y: number;
  entry: { name: string; path: string; type: 'dir' | 'file' };
  operationStatus?: { type: 'copy' | 'move'; paths: string[] } | null;
  onClose: () => void;
  onOpen: () => void;
  onRename: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onProperties?: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed z-50 bg-dark-surface-container border border-dark-outline-variant/40 rounded shadow-xl min-w-[200px] py-1"
      style={{ left: x, top: y }}
      onClick={onClose}
    >
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onOpen(); onClose(); }}
        className="w-full px-gutter-md py-1.5 text-left flex items-center gap-2 text-dark-on-surface hover:bg-dark-surface-container-high"
      >
        <span className="material-symbols-outlined text-body-sm">{entry.type === 'dir' ? 'folder_open' : 'open_in_new'}</span>
        <span>Open</span>
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onRename(); onClose(); }}
        className="w-full px-gutter-md py-1.5 text-left flex items-center gap-2 text-dark-on-surface hover:bg-dark-surface-container-high"
      >
        <span className="material-symbols-outlined text-body-sm">edit</span>
        <span>Rename</span>
        <span className="ml-auto font-mono text-mono-xs text-dark-on-surface-variant">F2</span>
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onCopy(); onClose(); }}
        className="w-full px-gutter-md py-1.5 text-left flex items-center gap-2 text-dark-on-surface hover:bg-dark-surface-container-high"
      >
        <span className="material-symbols-outlined text-body-sm">content_copy</span>
        <span>Copy</span>
        <span className="ml-auto font-mono text-mono-xs text-dark-on-surface-variant">Ctrl+C</span>
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onCut(); onClose(); }}
        className="w-full px-gutter-md py-1.5 text-left flex items-center gap-2 text-dark-on-surface hover:bg-dark-surface-container-high"
      >
        <span className="material-symbols-outlined text-body-sm">content_cut</span>
        <span>Cut</span>
        <span className="ml-auto font-mono text-mono-xs text-dark-on-surface-variant">Ctrl+X</span>
      </button>
      {operationStatus && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onPaste(); onClose(); }}
          className="w-full px-gutter-md py-1.5 text-left flex items-center gap-2 text-dark-on-surface hover:bg-dark-surface-container-high"
        >
          <span className="material-symbols-outlined text-body-sm">content_paste</span>
          <span>Paste</span>
          <span className="ml-auto font-mono text-mono-xs text-dark-on-surface-variant">Ctrl+V</span>
        </button>
      )}
      <hr className="my-1 border-dark-outline-variant/40" />
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onDelete(); onClose(); }}
        className="w-full px-gutter-md py-1.5 text-left flex items-center gap-2 text-danger hover:bg-danger/10"
      >
        <span className="material-symbols-outlined text-body-sm">delete</span>
        <span>Delete</span>
        <span className="ml-auto font-mono text-mono-xs text-danger">Del</span>
      </button>
      {onProperties && (
        <>
          <hr className="my-1 border-dark-outline-variant/40" />
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onProperties(); onClose(); }}
            className="w-full px-gutter-md py-1.5 text-left flex items-center gap-2 text-dark-on-surface hover:bg-dark-surface-container-high"
          >
            <span className="material-symbols-outlined text-body-sm">info</span>
            <span>Properties</span>
          </button>
        </>
      )}
    </div>
  );
}

function RenameOverlay({
  path,
  initialName,
  onConfirm,
  onCancel,
}: {
  path: string;
  initialName: string;
  onConfirm: (oldPath: string, newName: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      onConfirm(path, name);
    } else if (e.key === 'Escape') {
      onCancel();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center" onClick={onCancel}>
      <div className="bg-dark-surface-container border border-dark-outline-variant/40 rounded p-gutter-md w-96" onClick={(e) => e.stopPropagation()}>
        <div className="font-title text-title-sm text-dark-on-surface mb-gutter-sm">Rename</div>
        <input
          ref={inputRef}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none mb-gutter-sm"
          autoFocus
        />
        <div className="flex justify-end gap-gutter-xs">
          <button type="button" onClick={onCancel} className="px-2.5 py-1 rounded bg-dark-surface-container-high text-dark-on-surface font-label text-label-sm hover:bg-dark-surface-bright">
            Cancel
          </button>
          <button type="button" onClick={() => onConfirm(path, name)} className="px-2.5 py-1 rounded bg-dark-primary-container text-dark-on-primary-container font-label text-label-sm">
            Rename
          </button>
        </div>
      </div>
    </div>
  );
}

function PreviewModal({
  entry,
  content,
  onClose,
}: {
  entry: FsEntry;
  content: string;
  onClose: () => void;
}) {
  const isText = content.length < 100000; // Limit preview size
  const lines = content.split('\n');

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center" onClick={onClose}>
      <div className="bg-dark-surface-container border border-dark-outline-variant/40 rounded w-full max-w-3xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-gutter-md py-gutter-sm border-b border-dark-outline-variant/40">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-body-md">{entry.type === 'dir' ? 'folder' : 'description'}</span>
            <span className="font-title text-title-sm text-dark-on-surface truncate">{entry.name}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface">
            <span className="material-symbols-outlined text-body-md">close</span>
          </button>
        </div>
        <div className="flex-1 overflow-auto p-gutter-md font-mono text-mono-sm">
          {isText ? (
            <pre className="whitespace-pre-wrap break-words text-dark-on-surface">
              {lines.slice(0, 500).join('\n')}
              {lines.length > 500 && <span className="text-dark-on-surface-variant">\n... ({lines.length - 500} more lines)</span>}
            </pre>
          ) : (
            <div className="text-center text-dark-on-surface-variant py-8">
              Binary file or too large to preview ({content.length} bytes)
            </div>
          )}
        </div>
        <div className="px-gutter-md py-gutter-sm border-t border-dark-outline-variant/40 bg-dark-surface-container-low rounded-b flex items-center justify-between text-xs text-dark-on-surface-variant">
          <span>Size: {entry.size} bytes</span>
          <span>Modified: {new Date(entry.modified).toLocaleString()}</span>
          <span>Permissions: {entry.permissions}</span>
        </div>
      </div>
    </div>
  );
}