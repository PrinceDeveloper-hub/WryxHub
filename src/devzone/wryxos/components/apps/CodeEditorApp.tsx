import React, { useState } from 'react';
import { CodeFile } from '../../types/wryxos';
import { fs } from '../../system';

interface CodeEditorAppProps {
  variant: 'windowed' | 'focused';
  files: CodeFile[];
  activeFileId: string;
  onSelectFile: (fileId: string) => void;
  onChangeContent: (fileId: string, content: string) => void;
  onSaveFile: (fileId: string) => void;
  onFocusMode?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  onClose?: () => void;
}

function highlightLine(line: string): React.ReactNode {
  const tokens = line.split(/(\b(?:export|async|function|const|await|return|import|from|if|throw|new|default|type|interface)\b|"[^"]*"|'[^']*'|\/\/.*)/g);
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (/^(export|async|function|const|await|return|import|from|if|throw|new|default|type|interface)$/.test(tok)) {
      return (
        <span key={i} className="text-dark-primary">
          {tok}
        </span>
      );
    }
    if (/^(".*"|'.*')$/.test(tok)) {
      return (
        <span key={i} className="text-success">
          {tok}
        </span>
      );
    }
    if (tok.startsWith('//')) {
      return (
        <span key={i} className="text-dark-on-surface-variant italic">
          {tok}
        </span>
      );
    }
    if (/^(connectVncSession|issueVncSession|WryxOSDesktop|action|defineSchema|defineTable)$/.test(tok)) {
      return (
        <span key={i} className="text-dark-secondary">
          {tok}
        </span>
      );
    }
    if (/^(string|number|boolean)$/.test(tok)) {
      return (
        <span key={i} className="text-dark-tertiary">
          {tok}
        </span>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

export const CodeEditorApp: React.FC<CodeEditorAppProps> = ({
  variant,
  files,
  activeFileId,
  onSelectFile,
  onChangeContent,
  onSaveFile,
  onFocusMode,
  onMinimize,
  onMaximize,
  onClose,
}) => {
  const [activityTab, setActivityTab] = useState<'explorer' | 'search' | 'git' | 'ext'>('explorer');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [cursorPos, setCursorPos] = useState({ ln: 4, col: 28 });
  const [termLogs, setTermLogs] = useState<string[]>([
    '✓ TypeScript compiled cleanly (0 errors) · Convex dev synced',
  ]);
  const [drawerCmd, setDrawerCmd] = useState('');
  const [saving, setSaving] = useState<Set<string>>(new Set());

  const activeFile = files.find((f) => f.id === activeFileId) || files[0];
  const lines = activeFile.content.split('\n');

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChangeContent(activeFile.id, e.target.value);
    const pos = e.target.selectionStart || 0;
    const before = e.target.value.slice(0, pos).split('\n');
    setCursorPos({ ln: before.length, col: before[before.length - 1].length + 1 });
  };

  const handleSave = async (fileId: string) => {
    const file = files.find((f) => f.id === fileId);
    if (!file) return;

    setSaving((prev) => new Set(prev).add(fileId));
    try {
      await fs.writeFile(file.path, file.content, file.id);
      onSaveFile(fileId);
      setTermLogs((prev) => [...prev, `✓ Saved ${file.path}`]);
    } catch (error) {
      setTermLogs((prev) => [...prev, `✗ Save failed: ${error}`]);
    } finally {
      setSaving((prev) => {
        const next = new Set(prev);
        next.delete(fileId);
        return next;
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleSave(activeFile.id);
    }
  };

  const handleDrawerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = drawerCmd.trim();
    if (!cmd) return;
    if (cmd === 'clear') {
      setTermLogs([]);
      setDrawerCmd('');
      return;
    }
    // The editor drawer is not a shell: report that honestly instead of
    // pretending a build or git command ran.
    const output =
      cmd === 'help'
        ? 'WryxCode drawer: only "clear" and "help" are handled here. Use Wryxterm for WryxFS shell commands or a Linux Integration tab for WSL.'
        : `Not executed: "${cmd}". This drawer does not run shell commands; open Wryxterm (KERNEXT) or a WSL Linux tab instead.`;
    setTermLogs((prev) => [...prev, `$ ${cmd}`, output]);
    setDrawerCmd('');
  };

  const searchMatches = searchQuery.trim()
    ? files.filter(
        (f) =>
          f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          f.content.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  if (variant === 'windowed') {
    return (
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex-1 flex min-h-0">
          {/* Mini File Tree */}
          <div className="w-36 shrink-0 bg-dark-surface-container-lowest/70 border-r border-dark-outline-variant/40 p-gutter-sm flex flex-col gap-1 overflow-auto">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                Explorer
              </span>
              {onFocusMode && (
                <button
                  type="button"
                  onClick={onFocusMode}
                  className="font-label text-label-sm text-dark-primary hover:underline"
                >
                  IDE
                </button>
              )}
            </div>
            {files.slice(0, 4).map((file) => {
              const selected = file.id === activeFile.id;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => onSelectFile(file.id)}
                  className={`flex items-center gap-1.5 px-1.5 py-1 rounded font-mono text-mono-sm text-left transition-colors ${
                    selected
                      ? 'bg-dark-primary-container/30 text-dark-primary'
                      : 'text-dark-on-surface-variant hover:bg-dark-surface-container-high'
                  }`}
                >
                  <span className="material-symbols-outlined text-body-sm shrink-0" aria-hidden="true">
                    {file.id === 'package-json' ? 'settings' : 'description'}
                  </span>
                  <span className="truncate">{file.name}</span>
                  {file.dirty && <span className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Code Content */}
          <div className="flex-1 flex flex-col min-w-0 bg-dark-surface-container-lowest/40">
            <div className="px-gutter-sm py-1 border-b border-dark-outline-variant/30 flex items-center justify-between text-dark-on-surface-variant font-mono text-mono-sm">
              <span className="truncate">{activeFile.path}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditing((v) => !v)}
                  className="text-dark-secondary hover:underline"
                >
                  {isEditing ? 'View' : 'Edit'}
                </button>
                {activeFile.dirty && (
                  <button
                    type="button"
                    onClick={() => handleSave(activeFile.id)}
                    disabled={saving.has(activeFile.id)}
                    className="text-success hover:underline disabled:opacity-50"
                  >
                    {saving.has(activeFile.id) ? 'Saving...' : 'Save'}
                  </button>
                )}
              </div>
            </div>

            {isEditing ? (
              <textarea
                value={activeFile.content}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                spellCheck={false}
                className="flex-1 w-full p-gutter-md bg-transparent font-mono text-mono-sm leading-relaxed text-dark-on-surface resize-none border-none outline-none"
              />
            ) : (
              <div
                onDoubleClick={() => setIsEditing(true)}
                title="Double-click to edit"
                className="flex-1 p-gutter-md font-mono text-mono-sm leading-relaxed overflow-auto text-dark-on-surface cursor-text"
              >
                {lines.map((ln, idx) => (
                  <div key={idx} className="whitespace-pre">
                    <span className="text-dark-on-surface-variant select-none mr-3 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {highlightLine(ln)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <footer className="px-gutter-md py-1 bg-dark-surface-container-high/80 border-t border-dark-outline-variant/40 flex items-center justify-between font-mono text-mono-sm text-dark-on-surface-variant shrink-0">
          <span>
            main{activeFile.dirty ? '*' : ''} · TypeScript
          </span>
          <span className="tabular-nums">
            Ln {cursorPos.ln}, Col {cursorPos.col} · UTF-8
          </span>
        </footer>
      </div>
    );
  }

  // Focused Monaco Editor Layout matching WryxOS___Code_Editor.html
  return (
    <div className="relative z-20 flex-1 p-gutter-md flex items-center justify-center min-h-0">
      <article className="w-full max-w-5xl h-[610px] rounded-lg bg-dark-surface-container-lowest/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl flex flex-col overflow-hidden">
        {/* Window Titlebar */}
        <header className="px-gutter-md py-gutter-sm bg-dark-surface-container-high/90 border-b border-dark-outline-variant/40 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-body-md text-dark-secondary" aria-hidden="true">
              code
            </span>
            <span className="font-title text-title-sm text-dark-on-surface">
              WryxCode (Monaco) — wryxhub
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onMinimize}
              aria-label="Minimize Code Editor"
              className="w-3 h-3 rounded-full bg-warning hover:opacity-80"
            />
            <button
              type="button"
              onClick={onMaximize}
              aria-label="Exit Focused Code Editor"
              className="w-3 h-3 rounded-full bg-success hover:opacity-80"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Code Editor"
              className="w-3 h-3 rounded-full bg-danger hover:opacity-80"
            />
          </div>
        </header>

        {/* Editor Main Split */}
        <div className="flex-1 flex min-h-0">
          {/* Activity Bar */}
          <div className="w-12 shrink-0 bg-dark-surface-container-lowest border-r border-dark-outline-variant/40 py-gutter-sm flex flex-col items-center gap-gutter-md text-dark-on-surface-variant">
            {(
              [
                { id: 'explorer', icon: 'folder_copy', label: 'Explorer' },
                { id: 'search', icon: 'search', label: 'Search' },
                { id: 'git', icon: 'commit', label: 'Source Control' },
                { id: 'ext', icon: 'extension', label: 'Extensions' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                title={btn.label}
                onClick={() => setActivityTab(btn.id)}
                className={`p-1.5 rounded transition-colors ${
                  activityTab === btn.id ? 'text-dark-primary bg-dark-primary-container/20' : 'hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  {btn.icon}
                </span>
              </button>
            ))}
          </div>

          {/* Left Drawer */}
          <div className="w-52 shrink-0 bg-dark-surface-container-low/80 border-r border-dark-outline-variant/40 p-gutter-sm flex flex-col gap-1 overflow-auto">
            {activityTab === 'explorer' && (
              <>
                <span className="px-1.5 py-1 font-label text-label-sm text-dark-on-surface-variant uppercase tracking-wider">
                  Explorer · wryxhub
                </span>
                <div className="px-1.5 py-1 font-mono text-mono-sm text-dark-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-body-sm text-dark-primary" aria-hidden="true">
                    folder_open
                  </span>
                  <span>convex/</span>
                </div>
                {files
                  .filter((f) => f.folder === 'convex')
                  .map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => onSelectFile(file.id)}
                      className={`w-full text-left pl-6 pr-2 py-1 rounded font-mono text-mono-sm flex items-center justify-between gap-1.5 transition-colors ${
                        activeFile.id === file.id
                          ? 'bg-dark-primary-container/30 text-dark-primary'
                          : 'hover:bg-dark-surface-container-high text-dark-on-surface-variant'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                          description
                        </span>
                        <span className="truncate">{file.name}</span>
                      </span>
                      {file.dirty && <span className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" />}
                    </button>
                  ))}

                <div className="px-1.5 py-1 font-mono text-mono-sm text-dark-on-surface flex items-center gap-1.5 mt-1">
                  <span className="material-symbols-outlined text-body-sm text-dark-secondary" aria-hidden="true">
                    folder_open
                  </span>
                  <span>src/dev-zone/</span>
                </div>
                {files
                  .filter((f) => f.folder === 'src/dev-zone')
                  .map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => onSelectFile(file.id)}
                      className={`w-full text-left pl-6 pr-2 py-1 rounded font-mono text-mono-sm flex items-center justify-between gap-1.5 transition-colors ${
                        activeFile.id === file.id
                          ? 'bg-dark-primary-container/30 text-dark-primary'
                          : 'hover:bg-dark-surface-container-high text-dark-on-surface-variant'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                          code
                        </span>
                        <span className="truncate">{file.name}</span>
                      </span>
                      {file.dirty && <span className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" />}
                    </button>
                  ))}

                {files
                  .filter((f) => f.folder === '')
                  .map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => onSelectFile(file.id)}
                      className={`w-full text-left pl-2 pr-2 py-1 rounded font-mono text-mono-sm flex items-center gap-1.5 mt-1 transition-colors ${
                        activeFile.id === file.id
                          ? 'bg-dark-primary-container/30 text-dark-primary'
                          : 'hover:bg-dark-surface-container-high text-dark-on-surface-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                        data_object
                      </span>
                      <span className="truncate">{file.name}</span>
                    </button>
                  ))}
              </>
            )}

            {activityTab === 'search' && (
              <div className="flex flex-col gap-2">
                <span className="px-1 font-label text-label-sm text-dark-on-surface-variant uppercase">
                  Search Files
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search symbol or file..."
                  className="w-full px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none"
                />
                {searchMatches.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectFile(f.id)}
                    className="text-left px-2 py-1 rounded hover:bg-dark-surface-container-high font-mono text-mono-sm text-dark-primary truncate"
                  >
                    {f.path}
                  </button>
                ))}
              </div>
            )}

            {activityTab === 'git' && (
              <div className="flex flex-col gap-2 px-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                  Source Control
                </span>
                <span className="font-mono text-mono-sm text-dark-on-surface">Branch: main</span>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  {files.filter((f) => f.dirty).length} pending change(s)
                </span>
              </div>
            )}

            {activityTab === 'ext' && (
              <div className="flex flex-col gap-2 px-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                  Extensions
                </span>
                <div className="p-2 rounded bg-dark-surface-container border border-dark-outline-variant/40">
                  <span className="font-mono text-mono-sm text-dark-on-surface block">TypeScript LSP</span>
                  <span className="font-mono text-mono-sm text-success">Active</span>
                </div>
                <div className="p-2 rounded bg-dark-surface-container border border-dark-outline-variant/40">
                  <span className="font-mono text-mono-sm text-dark-on-surface block">Convex Tools</span>
                  <span className="font-mono text-mono-sm text-success">Active</span>
                </div>
              </div>
            )}
          </div>

          {/* Monaco Editor Area + Integrated Terminal */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Editor Tabs */}
            <div className="bg-dark-surface-container-low border-b border-dark-outline-variant/40 flex items-center justify-between pr-gutter-sm overflow-x-auto">
              <div className="flex items-center">
                {files.slice(0, 4).map((file) => {
                  const isActive = file.id === activeFile.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => onSelectFile(file.id)}
                      className={`px-gutter-md py-gutter-xs border-r border-dark-outline-variant/40 font-mono text-mono-sm flex items-center gap-2 whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-dark-surface-container-lowest border-t-2 border-t-dark-primary text-dark-on-surface'
                          : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                      }`}
                    >
                      <span className="text-dark-secondary">TS</span>
                      <span>{file.path}</span>
                      {file.dirty && <span className="w-1.5 h-1.5 rounded-full bg-warning" />}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setIsEditing((v) => !v)}
                className="px-2 py-0.5 rounded bg-dark-surface-container-high text-dark-on-surface font-mono text-mono-sm hover:bg-dark-surface-bright shrink-0"
              >
                {isEditing ? 'Syntax View' : 'Edit File'}
              </button>
            </div>

            {/* Monaco Code Canvas */}
            {isEditing ? (
              <textarea
                value={activeFile.content}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                spellCheck={false}
                className="flex-1 w-full p-gutter-md font-mono text-mono-sm leading-relaxed bg-dark-surface-container-lowest text-dark-on-surface resize-none border-none outline-none"
              />
            ) : (
              <div
                onDoubleClick={() => setIsEditing(true)}
                className="flex-1 p-gutter-md font-mono text-mono-sm leading-relaxed overflow-auto bg-dark-surface-container-lowest text-dark-on-surface cursor-text"
              >
                {lines.map((ln, idx) => (
                  <div key={idx} className="whitespace-pre">
                    <span className="text-dark-on-surface-variant select-none mr-4 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {highlightLine(ln)}
                  </div>
                ))}
              </div>
            )}

            {/* Integrated Wryxterm Drawer */}
            <div className="h-32 border-t border-dark-outline-variant/50 bg-dark-surface-container-low/90 p-gutter-sm flex flex-col gap-1 font-mono text-mono-sm shrink-0">
              <div className="flex items-center justify-between text-dark-on-surface-variant border-b border-dark-outline-variant/30 pb-1">
                <span className="font-label text-label-sm uppercase">
                  Integrated Terminal · wryxterm
                </span>
                <span>~/projects/wryxhub</span>
              </div>
              <div className="flex-1 overflow-auto flex flex-col gap-0.5">
                {termLogs.map((log, i) => (
                  <div
                    key={i}
                    className={log.startsWith('✓') ? 'text-success' : 'text-dark-on-surface-variant'}
                  >
                    {log}
                  </div>
                ))}
              </div>
              <form onSubmit={handleDrawerSubmit} className="flex items-center gap-2">
                <span className="text-success shrink-0">wryx@wryxos-vm:~/projects/wryxhub$</span>
                <input
                  type="text"
                  value={drawerCmd}
                  onChange={(e) => setDrawerCmd(e.target.value)}
                  placeholder="clear (or help)..."
                  className="flex-1 bg-transparent border-none outline-none p-0 font-mono text-mono-sm text-dark-on-surface placeholder:text-dark-on-surface-variant"
                />
              </form>
            </div>
          </div>
        </div>

        {/* Status Bar */}
        <footer className="px-gutter-md py-1 bg-dark-primary-container text-dark-on-primary-container flex items-center justify-between font-mono text-mono-sm shrink-0">
          <span>main{activeFile.dirty ? '*' : ''} · WryxFS workspace</span>
          <span className="tabular-nums">
            Ln {cursorPos.ln}, Col {cursorPos.col} · Spaces: 2 · UTF-8 · TypeScript
          </span>
        </footer>
      </article>
    </div>
  );
};
