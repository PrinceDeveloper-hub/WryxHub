import { useEffect, useRef, useState } from 'react';
import { ContextMenuItem, FileItem, FileSystemMap, IconColorConfig } from '../../types/os';
import { filterAndSortFiles, resolveIconColor } from '../../utils/osLogic';

interface WryxOSFilesAppProps {
  filesMap: FileSystemMap;
  currentPath: string;
  selectedFile: FileItem | null;
  statusMsg: string;
  iconColors: IconColorConfig;
  onNavigate: (path: string) => void;
  onSelectFile: (file: FileItem | null) => void;
  onCreateFolder: (dirPath: string) => string;
  onRenameItem: (dirPath: string, oldName: string, newName: string) => void;
  onDeleteItem: (dirPath: string, name: string) => void;
  onShowContextMenu: (x: number, y: number, items: ContextMenuItem[]) => void;
}

export function WryxOSFilesApp({
  filesMap,
  currentPath,
  selectedFile,
  statusMsg,
  iconColors,
  onNavigate,
  onSelectFile,
  onCreateFolder,
  onRenameItem,
  onDeleteItem,
  onShowContextMenu,
}: WryxOSFilesAppProps) {
  const customFilesIconColor = resolveIconColor(iconColors, 'files');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortMode, setSortMode] = useState<'name' | 'type'>('name');
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingName, setRenamingName] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (renamingName && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingName]);

  const rawItems = filesMap[currentPath] || [];
  const items = filterAndSortFiles(rawItems, searchQuery, sortMode);
  const pathParts = currentPath.split('/').filter(Boolean);

  const locations = [
    { path: '/home/alex', label: 'Home', icon: 'home' },
    { path: '/home/alex/Documents', label: 'Documents', icon: 'description' },
    { path: '/home/alex/Projects', label: 'Projects', icon: 'code' },
    { path: '/home/alex/wryxoc', label: 'wryxoc', icon: 'folder_special' },
    { path: '/home/alex/CyberVault', label: 'CyberVault', icon: 'encrypted' },
    { path: '/home/alex/Downloads', label: 'Downloads', icon: 'download' },
  ];

  const getIcon = (f: FileItem) => {
    const ico =
      f.type === 'folder'
        ? 'folder'
        : f.type === 'code'
          ? 'code'
          : f.type === 'log'
            ? 'terminal'
            : f.type === 'archive'
              ? 'folder_zip'
              : 'description';
    const icoColor =
      f.type === 'folder'
        ? 'text-light-primary dark:text-dark-primary'
        : 'text-light-secondary dark:text-dark-secondary';
    return { ico, icoColor };
  };

  const startRename = (name: string) => {
    setRenamingName(name);
    setRenameDraft(name);
  };

  const commitRename = (oldName: string) => {
    const trimmed = renameDraft.trim();
    setRenamingName(null);
    if (trimmed && trimmed !== oldName) {
      onRenameItem(currentPath, oldName, trimmed);
    }
  };

  const handleGoUp = () => {
    if (pathParts.length <= 2) return;
    const parent = '/' + pathParts.slice(0, -1).join('/');
    onNavigate(filesMap[parent] ? parent : '/home/alex');
  };

  const handleOpenFolder = (folderName: string) => {
    const next = `${currentPath}/${folderName}`;
    if (filesMap[next]) {
      onNavigate(next);
    }
  };

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-44 hidden sm:flex flex-col gap-gutter-xs p-gutter-md bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 border-r border-light-outline-variant/50 dark:border-dark-outline-variant/50 shrink-0">
        <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tracking-wider mb-1">
          Locations
        </div>
        {locations.map((loc) => (
          <button
            key={loc.path}
            type="button"
            onClick={() => {
              setRenamingName(null);
              onNavigate(loc.path);
            }}
            className={`flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-DEFAULT text-left font-label text-label-lg transition-colors ${
              currentPath === loc.path
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                : 'hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{loc.icon}</span>
            <span className="truncate">{loc.label}</span>
          </button>
        ))}

        <div className="mt-auto pt-gutter-md border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 space-y-gutter-md">
          <div>
            <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
              NVMe System
            </div>
            <div className="w-full h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div className="h-full w-3/5 bg-light-primary dark:bg-dark-primary" />
            </div>
            <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 tabular-nums">
              312 / 512 GB
            </div>
          </div>

          <div>
            <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
              Enclave Vault
            </div>
            <div className="w-full h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div className="h-full w-1/3 bg-cyber-neon" />
            </div>
            <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 tabular-nums">
              42 / 128 GB
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Toolbar */}
        <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
          <div className="flex items-center gap-gutter-xs font-mono text-mono-sm min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('/home/alex')}
              className="px-1.5 py-0.5 rounded-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
              title="Home"
            >
              ~
            </button>
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {currentPath}
            </span>
            {pathParts.length > 2 && (
              <button
                type="button"
                onClick={handleGoUp}
                className="ml-1 px-1.5 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high hover:opacity-80 font-label text-label-sm"
              >
                Up
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => {
                const createdName = onCreateFolder(currentPath);
                startRename(createdName);
              }}
              className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-DEFAULT bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">create_new_folder</span>
              <span>New Folder</span>
            </button>

            <button
              type="button"
              disabled={!selectedFile}
              onClick={() => selectedFile && startRename(selectedFile.name)}
              className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-DEFAULT bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface disabled:opacity-40 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">
                drive_file_rename_outline
              </span>
              <span>Rename</span>
            </button>

            <select
              aria-label="Sort files"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as 'name' | 'type')}
              className="px-gutter-sm py-1 rounded-DEFAULT bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-label-sm"
            >
              <option value="name" className="bg-light-surface dark:bg-dark-surface-container">
                Sort: Name
              </option>
              <option value="type" className="bg-light-surface dark:bg-dark-surface-container">
                Sort: Type
              </option>
            </select>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter files..."
              className="w-32 sm:w-36 px-gutter-sm py-1 rounded-DEFAULT bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />

            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
              className="p-1.5 rounded-DEFAULT hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface"
              title="Toggle Grid/List"
              aria-label="Toggle Grid or List view"
            >
              <span className="material-symbols-outlined text-[18px]">
                {viewMode === 'grid' ? 'view_list' : 'grid_view'}
              </span>
            </button>
          </div>
        </div>

        {/* File Grid / List + Inspector */}
        <div className="flex-1 flex overflow-hidden">
          <div
            className={`flex-1 p-gutter-md overflow-y-auto wryxos-scroll ${
              viewMode === 'grid'
                ? 'grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-gutter-sm content-start'
                : 'space-y-1'
            }`}
          >
            {items.length === 0 ? (
              <div className="col-span-full text-center py-8 text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No matching files in this directory.
              </div>
            ) : (
              items.map((f) => {
                const { ico, icoColor } = getIcon(f);
                const isSel = selectedFile?.name === f.name;
                const isRenaming = renamingName === f.name;

                if (viewMode === 'grid') {
                  return (
                    <button
                      key={f.name}
                      type="button"
                      onClick={() => {
                        if (!isRenaming) onSelectFile(f);
                      }}
                      onDoubleClick={() => {
                        if (f.type === 'folder') handleOpenFolder(f.name);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onSelectFile(f);
                        const menuItems: ContextMenuItem[] = [
                          { label: 'Rename', action: () => startRename(f.name) },
                        ];
                        if (f.type === 'folder') {
                          menuItems.push({
                            label: 'Open Folder',
                            action: () => handleOpenFolder(f.name),
                          });
                        }
                        menuItems.push({
                          label: 'Delete',
                          action: () => onDeleteItem(currentPath, f.name),
                        });
                        onShowContextMenu(e.clientX, e.clientY, menuItems);
                      }}
                      className={`flex flex-col items-center gap-1.5 p-gutter-md rounded-lg border text-center transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-light-primary/10 border-light-primary dark:bg-dark-primary/15 dark:border-dark-primary'
                          : 'border-transparent hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                      }`}
                    >
                      <span
                        style={
                          customFilesIconColor && f.type === 'folder'
                            ? { color: customFilesIconColor }
                            : undefined
                        }
                        className={`material-symbols-outlined text-[34px] ${
                          customFilesIconColor && f.type === 'folder' ? '' : icoColor
                        }`}
                      >
                        {ico}
                      </span>
                      {isRenaming ? (
                        <form
                          onSubmit={(ev) => {
                            ev.preventDefault();
                            commitRename(f.name);
                          }}
                          className="w-full"
                        >
                          <input
                            ref={renameInputRef}
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            onBlur={() => commitRename(f.name)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setRenamingName(null);
                            }}
                            className="w-full px-1.5 py-0.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-primary dark:border-dark-primary font-body text-body-md text-center"
                          />
                        </form>
                      ) : (
                        <span
                          title={f.name}
                          className="w-full font-body text-body-md truncate text-center text-light-on-surface dark:text-dark-on-surface"
                        >
                          {f.name}
                        </span>
                      )}
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {f.size}
                      </span>
                    </button>
                  );
                }

                return (
                  <button
                    key={f.name}
                    type="button"
                    onClick={() => {
                      if (!isRenaming) onSelectFile(f);
                    }}
                    onDoubleClick={() => {
                      if (f.type === 'folder') handleOpenFolder(f.name);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onSelectFile(f);
                      const menuItems: ContextMenuItem[] = [
                        { label: 'Rename', action: () => startRename(f.name) },
                      ];
                      if (f.type === 'folder') {
                        menuItems.push({
                          label: 'Open Folder',
                          action: () => handleOpenFolder(f.name),
                        });
                      }
                      menuItems.push({
                        label: 'Delete',
                        action: () => onDeleteItem(currentPath, f.name),
                      });
                      onShowContextMenu(e.clientX, e.clientY, menuItems);
                    }}
                    className={`w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-DEFAULT cursor-pointer ${
                      isSel
                        ? 'bg-light-primary/10 dark:bg-dark-primary/15'
                        : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                    }`}
                  >
                    <span className="flex items-center gap-gutter-sm min-w-0">
                      <span
                        style={
                          customFilesIconColor && f.type === 'folder'
                            ? { color: customFilesIconColor }
                            : undefined
                        }
                        className={`material-symbols-outlined text-[18px] ${
                          customFilesIconColor && f.type === 'folder' ? '' : icoColor
                        }`}
                      >
                        {ico}
                      </span>
                      {isRenaming ? (
                        <form
                          onSubmit={(ev) => {
                            ev.preventDefault();
                            commitRename(f.name);
                          }}
                          className="inline-flex"
                        >
                          <input
                            ref={renameInputRef}
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            onBlur={() => commitRename(f.name)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setRenamingName(null);
                            }}
                            className="px-2 py-0.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-primary dark:border-dark-primary font-body text-body-md"
                          />
                        </form>
                      ) : (
                        <span className="font-body text-body-md truncate text-light-on-surface dark:text-dark-on-surface">
                          {f.name}
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0 ml-2">
                      {f.size} • {f.modified}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Inspector Pane */}
          {selectedFile && (
            <aside className="w-56 hidden md:flex flex-col p-gutter-md border-l border-light-outline-variant/50 dark:border-dark-outline-variant/50 bg-light-surface-container-low/50 dark:bg-dark-surface-container/45 overflow-y-auto wryxos-scroll shrink-0">
              <div className="flex items-center justify-between gap-gutter-xs mb-1">
                <div className="font-headline text-title-md break-all">{selectedFile.name}</div>
                <span className="px-1.5 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-mono-sm uppercase shrink-0">
                  {selectedFile.type}
                </span>
              </div>
              <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-md tabular-nums">
                {selectedFile.size} • {selectedFile.modified}
              </div>
              <pre className="p-gutter-sm rounded-DEFAULT bg-light-surface-container dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm whitespace-pre-wrap break-words mb-gutter-md">
                {selectedFile.preview || 'Folder directory'}
              </pre>
              <div className="mt-auto flex flex-col gap-gutter-xs">
                {selectedFile.type === 'folder' && (
                  <button
                    type="button"
                    onClick={() => handleOpenFolder(selectedFile.name)}
                    className="w-full py-1.5 rounded-DEFAULT bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm"
                  >
                    Open Folder
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startRename(selectedFile.name)}
                  className="w-full py-1.5 rounded-DEFAULT bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:opacity-85 font-label text-label-sm"
                >
                  Rename Item
                </button>
              </div>
            </aside>
          )}
        </div>

        {/* Bottom Status Bar */}
        <div className="px-gutter-md py-1.5 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 bg-light-surface-container-low/60 dark:bg-dark-surface-container/55 flex items-center justify-between font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
          <span className="tabular-nums">
            {items.length} items in {currentPath}
          </span>
          <span className="text-light-primary dark:text-cyber-neon truncate ml-2">
            {statusMsg || 'Double-click folder to open • Right-click to rename'}
          </span>
        </div>
      </div>
    </div>
  );
}
