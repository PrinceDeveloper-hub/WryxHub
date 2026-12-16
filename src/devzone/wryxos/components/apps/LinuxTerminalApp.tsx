import React, { useEffect, useRef, useState } from 'react';
import { coreBanner, coreExec, coreReady, coreSetCwd, initWryxCore } from '../../lib/wryxosCore';
import { CodeFile, FsEntry, ProcessItem, TelemetrySnapshot } from '../../types/wryxos';

interface TerminalLine {
  id: string;
  kind: 'prompt' | 'output' | 'success' | 'error';
  cwd?: string;
  cmd?: string;
  text: string;
}

// The terminal is branded Wryxterm; KERNEXT remains the shell engine.
const WRYXTERM_NAME = 'wryxterm';
const WRYXTERM_LABEL = 'Wryxterm';

interface TerminalTab {
  id: string;
  label: string;
  shell: 'wryxterm' | 'bash' | 'zsh';
  cwd: string;
  lines: TerminalLine[];
  history: string[];
}

interface LinuxTerminalAppProps {
  variant: 'compact' | 'focused' | 'fullscreen';
  fsEntries: Record<string, FsEntry[]>;
  codeFiles: CodeFile[];
  processes: ProcessItem[];
  telemetry: TelemetrySnapshot;
  onCreateDirectory: (parentPath: string, name: string) => void;
  onFocusMode?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  onClose?: () => void;
}

// KERNEXT is the shell that starts when the WryxOS terminal opens. The rich
// banner is replaced with the one compiled into kernext_core.wasm once ready.
const KERNEXT_INITIAL_LINES: TerminalLine[] = [
  { id: 'k1', kind: 'success', text: '  ██╗  ██╗███████╗███╗   ██╗██╗  ██╗██╗   ██╗███████╗████████╗' },
  { id: 'k2', kind: 'success', text: '  ██║ ██╔╝██╔════╝████╗  ██║╚██╗██╔╝██║   ██║██╔════╝╚══██╔══╝' },
  { id: 'k3', kind: 'success', text: '  █████╔╝ █████╗  ██╔██╗ ██║ ╚███╔╝ ██║   ██║███████╗   ██║' },
  { id: 'k4', kind: 'success', text: '  ██╔═██╗ ██╔══╝  ██║╚██╗██║ ██╔██╗ ██║   ██║╚════██║   ██║' },
  { id: 'k5', kind: 'success', text: '  ██║  ██╗███████╗██║ ╚████║██╔╝ ██╗╚██████╔╝███████║   ██║' },
  { id: 'k6', kind: 'success', text: '  ╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝╚═╝  ╚═╝ ╚═════╝ ╚══════╝   ╚═╝' },
  { id: 'k7', kind: 'output', text: '  KERNEXT — The Next Core of Computing.' },
  { id: 'k8', kind: 'output', text: '  OPEN · POWERFUL · INDEPENDENT' },
  { id: 'k9', kind: 'success', text: `  ${WRYXTERM_LABEL} 0.1.0 — powered by KERNEXT. Type 'help' for commands.` },
];

const KERNEXT_BUILD_LINES: TerminalLine[] = [
  { id: 'z1', kind: 'output', text: 'KERNEXT 0.1.0 — WryxOS build session (shell-core + shell-builtins)' },
  { id: 'z2', kind: 'prompt', cwd: '~/projects/wryxhub/terminal', cmd: 'kernext doctor', text: '' },
  { id: 'z3', kind: 'success', text: 'All systems nominal. Build. Execute. Innovate.' },
];

const FULLSCREEN_LINES: TerminalLine[] = [
  { id: 'f1', kind: 'prompt', cwd: '~', cmd: 'systemctl status x11vnc novnc-proxy', text: '' },
  { id: 'f2', kind: 'success', text: '* x11vnc.service - WryxOS Remote Framebuffer Daemon (active, running)' },
  { id: 'f3', kind: 'success', text: '* novnc-proxy.service - Authenticated WebSocket Tunnel (active, running)' },
  { id: 'f4', kind: 'prompt', cwd: '~', cmd: 'free -h', text: '' },
  { id: 'f5', kind: 'output', text: 'Mem: 8.0Gi total - 3.8Gi used - 4.2Gi available' },
  { id: 'f6', kind: 'prompt', cwd: '~', cmd: 'df -h /home/wryx', text: '' },
  { id: 'f7', kind: 'output', text: '/dev/vda1  64G  18.4G  45.6G  29% /home/wryx' },
];

function formatShortCwd(fullPath: string): string {
  if (fullPath === '/home/wryx') return '~';
  if (fullPath.startsWith('/home/wryx/')) return '~/' + fullPath.slice('/home/wryx/'.length);
  return fullPath;
}

function resolvePath(cwd: string, target: string): string {
  if (!target || target === '~') return '/home/wryx';
  if (target.startsWith('~/')) return '/home/wryx/' + target.slice(2).replace(/\/+$/, '');
  const base = target.startsWith('/') ? [] : cwd.split('/').filter(Boolean);
  for (const part of target.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') base.pop();
    else base.push(part);
  }
  return '/' + base.join('/');
}

export const LinuxTerminalApp: React.FC<LinuxTerminalAppProps> = ({
  variant,
  fsEntries,
  codeFiles,
  processes,
  telemetry,
  onCreateDirectory,
  onFocusMode,
  onMinimize,
  onMaximize,
  onClose,
}) => {
  const [tabs, setTabs] = useState<TerminalTab[]>(() => [
    {
      id: 'tab-kernext',
      label: `1: ${WRYXTERM_NAME} - ~`,
      shell: 'wryxterm',
      cwd: '/home/wryx',
      lines: variant === 'fullscreen' ? FULLSCREEN_LINES : KERNEXT_INITIAL_LINES,
      history: [],
    },
    {
      id: 'tab-build',
      label: `2: ${WRYXTERM_NAME} - ~/projects/wryxhub/terminal`,
      shell: 'wryxterm',
      cwd: '/home/wryx/projects/wryxhub/terminal',
      lines: KERNEXT_BUILD_LINES,
      history: ['kernext doctor'],
    },
  ]);
  const [activeTabId, setActiveTabId] = useState('tab-kernext');
  const [inputValue, setInputValue] = useState('');
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [rustReady, setRustReady] = useState(false);
  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let mounted = true;
    initWryxCore().then((ex) => {
      if (!mounted) return;
      setRustReady(Boolean(ex));
      // Replace the static welcome with the banner compiled into KERNEXT's
      // shell-core, so opening Wryxterm genuinely starts a KERNEXT shell.
      const banner = coreBanner();
      if (banner?.length) {
        const lines: TerminalLine[] = banner.map((l, i) => ({
          id: `kb-${i}`,
          kind: l.kind,
          text: l.text,
        }));
        setTabs((prev) =>
          prev.map((tab) =>
            tab.id === 'tab-kernext' && tab.history.length === 0 ? { ...tab, lines } : tab,
          ),
        );
      }
    });
    return () => { mounted = false; };
  }, []);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  useEffect(() => {
    if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight;
  }, [activeTab?.lines.length, activeTabId]);

  const appendLines = (tabId: string, newLines: TerminalLine[], nextCwd?: string, cmdText?: string) => {
    setTabs((prev) => prev.map((tab) => {
      if (tab.id !== tabId) return tab;
      return {
        ...tab,
        cwd: nextCwd ?? tab.cwd,
        label: nextCwd ? `${tab.label.split(' - ')[0]} - ${formatShortCwd(nextCwd)}` : tab.label,
        lines: [...tab.lines, ...newLines],
        history: cmdText ? [cmdText, ...tab.history] : tab.history,
      };
    }));
  };

  const handleCreateTab = () => {
    const nextNum = tabs.length + 1;
    const newId = `tab-${Date.now()}`;
    setTabs((prev) => [...prev, {
      id: newId,
      label: `${nextNum}: ${WRYXTERM_NAME} - ~`,
      shell: 'wryxterm',
      cwd: '/home/wryx',
      lines: [
        { id: `init-${newId}`, kind: 'success', text: `${WRYXTERM_LABEL} — powered by KERNEXT.` },
        { id: `init2-${newId}`, kind: 'output', text: `${WRYXTERM_NAME} session pts/${nextNum} — Type "help" for commands.` },
      ],
      history: [],
    }]);
    setActiveTabId(newId);
    setInputValue('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = inputValue.trim();
    if (!raw) return;
    setInputValue('');
    setHistoryIndex(-1);
    if (raw === 'clear') {
      setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, lines: [] } : t)));
      return;
    }
    const shortCwd = formatShortCwd(activeTab.cwd);
    const promptLine: TerminalLine = { id: `p-${Date.now()}-${Math.random()}`, kind: 'prompt', cwd: shortCwd, cmd: raw, text: '' };

    // Rust/WASM core path (same design, logic in Rust). Falls back to JS if core isn't loaded.
    if (coreReady()) {
      try {
        coreSetCwd(activeTab.cwd);
        const res = coreExec(raw);
        if (res.clear) {
          setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, lines: [], cwd: res.cwd || t.cwd, history: [raw, ...t.history], label: `${t.label.split(' - ')[0]} - ${formatShortCwd(res.cwd || t.cwd)}` } : t)));
          return;
        }
        const outLines: TerminalLine[] = res.lines.map((l, i) => ({ id: `r-${Date.now()}-${i}`, kind: l.kind, text: l.text }));
        // keep React-side FS in sync for UI components (File Manager) when mkdir runs
        const partsForSync = raw.split(/\s+/);
        if (partsForSync[0] === 'mkdir' && partsForSync[1] && !res.lines.some((l) => l.kind === 'error')) {
          onCreateDirectory(activeTab.cwd, partsForSync.slice(1).join(' '));
        }
        appendLines(activeTab.id, [promptLine, ...outLines], res.cwd || activeTab.cwd, raw);
        return;
      } catch {
        // fall through to JS fallback
      }
    }

    const parts = raw.split(/\s+/);
    const cmd = parts[0];
    const arg = parts.slice(1).join(' ');
    const results: TerminalLine[] = [];
    let nextCwd: string | undefined;

    if (cmd === 'help') results.push(
      { id: `r-${Date.now()}`, kind: 'success', text: `${WRYXTERM_LABEL} — available commands (KERNEXT engine)` },
      { id: `r1-${Date.now()}`, kind: 'output', text: '  help | version | banner | doctor | clear | history' },
      { id: `r2-${Date.now()}`, kind: 'output', text: '  ls [path] | cd <dir> | pwd | cat <file> | mkdir <name>' },
      { id: `r3-${Date.now()}`, kind: 'output', text: '  echo <text> | whoami | uname -a | neofetch | ps' },
    );
    else if (cmd === 'version' || cmd === '--version') results.push(
      { id: `v1-${Date.now()}`, kind: 'success', text: 'KERNEXT 0.1.0' },
      { id: `v2-${Date.now()}`, kind: 'output', text: 'The Next Core of Computing.' },
    );
    else if (cmd === 'banner') KERNEXT_INITIAL_LINES.forEach((line, idx) => results.push({ ...line, id: `bn-${Date.now()}-${idx}` }));
    else if (cmd === 'doctor') results.push(
      { id: `d1-${Date.now()}`, kind: 'success', text: 'KERNEXT doctor — subsystem checklist' },
      { id: `d2-${Date.now()}`, kind: 'output', text: '  [ ok ] lexer / parser (shell-core)' },
      { id: `d3-${Date.now()}`, kind: 'output', text: '  [ ok ] built-in command registry' },
      { id: `d4-${Date.now()}`, kind: 'success', text: 'All systems nominal. Build. Execute. Innovate.' },
    );
    else if (cmd === 'history') activeTab.history.forEach((h, idx) => results.push({ id: `h-${Date.now()}-${idx}`, kind: 'output', text: `  ${String(idx + 1).padStart(3)}  ${h}` }));
    else if (cmd === 'pwd') results.push({ id: `r-${Date.now()}`, kind: 'output', text: activeTab.cwd });
    else if (cmd === 'whoami') results.push({ id: `r-${Date.now()}`, kind: 'output', text: 'kernext' });
    else if (cmd === 'date') results.push({ id: `r-${Date.now()}`, kind: 'output', text: new Date().toUTCString() });
    else if (cmd === 'uptime') results.push({ id: `r-${Date.now()}`, kind: 'output', text: '07:18:22 up 4:18, 1 user, load average: 0.42, 0.38, 0.31' });
    else if (cmd === 'uname') results.push({ id: `r-${Date.now()}`, kind: 'output', text: 'Linux wryxos-vm 6.8.0-45-generic #45-Ubuntu SMP x86_64 GNU/Linux' });
    else if (cmd === 'neofetch') results.push(
      { id: `nf1-${Date.now()}`, kind: 'success', text: 'KERNEXT — The Next Core of Computing.' },
      { id: `nf2-${Date.now()}`, kind: 'output', text: 'OS: WryxOS Cloud VM (Ubuntu 24.04 LTS) x86_64' },
      { id: `nf3-${Date.now()}`, kind: 'output', text: 'Kernel: 6.8.0-45-generic - KVM Namespace' },
      { id: `nf4-${Date.now()}`, kind: 'output', text: `CPU: 4 vCPU (${telemetry.cpuTotal.toFixed(1)}% load) - Mem: ${telemetry.ramUsedGb.toFixed(1)} / ${telemetry.ramTotalGb.toFixed(1)} GB` },
      { id: `nf5-${Date.now()}`, kind: 'output', text: 'Display: noVNC RFB 3.8 - TightPNG - 14ms' }
    );
    else if (cmd === 'df') results.push({ id: `r-${Date.now()}`, kind: 'output', text: `Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        64G ${telemetry.diskUsedGb.toFixed(1)}G ${(telemetry.diskTotalGb - telemetry.diskUsedGb).toFixed(1)}G  29% /home/wryx` });
    else if (cmd === 'free') { const avail = (telemetry.ramTotalGb - telemetry.ramUsedGb).toFixed(1); results.push({ id: `r-${Date.now()}`, kind: 'output', text: `Mem: ${telemetry.ramTotalGb.toFixed(1)}Gi total - ${telemetry.ramUsedGb.toFixed(1)}Gi used - ${avail}Gi available` }); }
    else if (cmd === 'ls') {
      const targetPath = arg && !arg.startsWith('-') ? resolvePath(activeTab.cwd, arg) : activeTab.cwd;
      const entries = fsEntries[targetPath];
      if (!entries) results.push({ id: `r-${Date.now()}`, kind: 'error', text: `ls: cannot access '${arg}': No such file or directory` });
      else if (arg.includes('-l') || arg.includes('-la')) entries.forEach((entry, idx) => { results.push({ id: `ls-${Date.now()}-${idx}`, kind: 'output', text: `${entry.permissions}  wryx wryx  ${entry.size.padStart(6, ' ')} ${entry.modified} ${entry.name}${entry.type === 'dir' ? '/' : ''}` }); });
      else results.push({ id: `r-${Date.now()}`, kind: 'output', text: entries.map((e) => (e.type === 'dir' ? e.name + '/' : e.name)).join('  ') });
    } else if (cmd === 'cd') {
      const resolved = resolvePath(activeTab.cwd, arg || '~');
      if (fsEntries[resolved]) nextCwd = resolved;
      else results.push({ id: `r-${Date.now()}`, kind: 'error', text: `${WRYXTERM_NAME}: cd: ${arg}: No such file or directory` });
    } else if (cmd === 'mkdir') {
      if (!arg) results.push({ id: `r-${Date.now()}`, kind: 'error', text: 'mkdir: missing operand' });
      else { onCreateDirectory(activeTab.cwd, arg); results.push({ id: `r-${Date.now()}`, kind: 'success', text: `Created directory '${arg}' in ${formatShortCwd(activeTab.cwd)}` }); }
    } else if (cmd === 'cat') {
      const match = codeFiles.find((f) => f.name === arg || f.path === arg || `${activeTab.cwd}/${arg}`.endsWith(f.path));
      if (match) match.content.split('\n').forEach((ln, idx) => { results.push({ id: `cat-${Date.now()}-${idx}`, kind: 'output', text: ln }); });
      else results.push({ id: `r-${Date.now()}`, kind: 'error', text: `cat: ${arg || '<file>'}: File not found in workspace` });
    } else if (cmd === 'ps') {
      results.push({ id: `ps-hdr-${Date.now()}`, kind: 'output', text: 'PID    USER   %CPU   MEM     COMMAND' });
      processes.forEach((p, idx) => { results.push({ id: `ps-${Date.now()}-${idx}`, kind: 'output', text: `${String(p.pid).padEnd(6)} ${p.user.padEnd(6)} ${p.cpu.toFixed(1).padStart(4)}%  ${String(p.memoryMb).padStart(4)}MB  ${p.command}` }); });
    } else if (cmd === 'systemctl') {
      results.push({ id: `sc1-${Date.now()}`, kind: 'success', text: '* x11vnc.service - WryxOS Remote Framebuffer Daemon (active, running)' });
      results.push({ id: `sc2-${Date.now()}`, kind: 'success', text: '* novnc-proxy.service - Authenticated WebSocket Tunnel (active, running)' });
    } else if (cmd === 'echo') results.push({ id: `r-${Date.now()}`, kind: 'output', text: arg });
    else results.push({ id: `r-${Date.now()}`, kind: 'error', text: `${WRYXTERM_NAME}: '${cmd}': command not found (try: help)` });

    appendLines(activeTab.id, [promptLine, ...results], nextCwd, raw);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (activeTab.history.length === 0) return;
      const nextIdx = Math.min(activeTab.history.length - 1, historyIndex + 1);
      setHistoryIndex(nextIdx);
      setInputValue(activeTab.history[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex <= 0) { setHistoryIndex(-1); setInputValue(''); }
      else { const nextIdx = historyIndex - 1; setHistoryIndex(nextIdx); setInputValue(activeTab.history[nextIdx]); }
    }
  };

  const terminalBody = (
    <div className="flex-1 flex flex-col min-h-0 bg-dark-surface-container-lowest/95">
      <div ref={outputRef} onClick={() => inputRef.current?.focus()} className="flex-1 p-gutter-md font-mono text-mono-sm leading-relaxed overflow-auto flex flex-col gap-1 text-dark-on-surface cursor-text">
        {activeTab.lines.map((line) => {
          if (line.kind === 'prompt') return (<div key={line.id}><span className="text-success">{WRYXTERM_NAME}</span> <span className="text-dark-secondary">{line.cwd}</span> $ {line.cmd}</div>);
          if (line.kind === 'success') return <div key={line.id} className="text-success whitespace-pre-wrap">{line.text}</div>;
          if (line.kind === 'error') return <div key={line.id} className="text-danger whitespace-pre-wrap">{line.text}</div>;
          return <div key={line.id} className="text-dark-on-surface-variant whitespace-pre-wrap">{line.text}</div>;
        })}
      </div>
      <form onSubmit={handleSubmit} className="px-gutter-md py-gutter-sm border-t border-dark-outline-variant/40 bg-dark-surface-container-low/80 flex items-center gap-2 shrink-0">
        <span className="font-mono text-mono-sm text-success shrink-0">{WRYXTERM_NAME} {formatShortCwd(activeTab.cwd)} $</span>
        <input ref={inputRef} type="text" value={inputValue} onChange={(e) => setInputValue(e.target.value)} onKeyDown={handleKeyDown} placeholder={variant === 'focused' ? 'Try: help, version, doctor, neofetch, ls, clear...' : 'Type help, version, doctor, ls, or clear...'} className="flex-1 bg-transparent border-none outline-none p-0 font-mono text-mono-sm text-dark-on-surface placeholder:text-dark-on-surface-variant" />
        <span className="font-label text-label-sm text-dark-on-surface-variant shrink-0">{rustReady ? 'kernext/wasm' : 'js fallback'}</span>
      </form>
    </div>
  );

  if (variant === 'focused') {
    return (
      <div className="relative z-20 flex-1 p-gutter-lg flex items-center justify-center min-h-0">
        <article className="w-full max-w-4xl h-[580px] rounded-lg bg-dark-surface-container-lowest/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl flex flex-col overflow-hidden">
          <header className="bg-dark-surface-container-high/90 border-b border-dark-outline-variant/40 flex flex-col shrink-0">
            <div className="flex items-center justify-between px-gutter-md py-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-body-md text-success" aria-hidden="true">terminal</span>
                <span className="font-title text-title-sm text-dark-on-surface">{WRYXTERM_LABEL} — powered by KERNEXT (WryxOS VM)</span>
              </div>
              <div className="flex items-center gap-gutter-sm pr-1">
                <button type="button" onClick={onFocusMode} className="text-dark-on-surface-variant hover:text-dark-on-surface mr-1" aria-label="Exit focused mode" title="Exit focused mode"><span className="material-symbols-outlined text-body-sm" aria-hidden="true">close_fullscreen</span></button>
                <div className="flex items-center" style={{ gap: '8px' }}>
                  <button type="button" onClick={onMaximize} aria-label="Maximize" title="Maximize" className="group rounded-full flex items-center justify-center hover:brightness-95" style={{ width: 12, height: 12, backgroundColor: '#28c840' }}><svg className="opacity-0 group-hover:opacity-100 transition-opacity" width="6" height="6" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2h6v6H2z" fill="none" stroke="#0b4d12" strokeWidth="1.2" /></svg></button>
                  <button type="button" onClick={onMinimize} aria-label="Minimize" title="Minimize" className="group rounded-full flex items-center justify-center hover:brightness-95" style={{ width: 12, height: 12, backgroundColor: '#febc2e' }}><svg className="opacity-0 group-hover:opacity-100 transition-opacity" width="6" height="2" viewBox="0 0 10 2" aria-hidden="true"><path d="M1 1h8" fill="none" stroke="#6a4a00" strokeWidth="1.4" strokeLinecap="round" /></svg></button>
                  <button type="button" onClick={onClose} aria-label="Close terminal" title="Close" className="group rounded-full flex items-center justify-center hover:brightness-95" style={{ width: 12, height: 12, backgroundColor: '#ff5f57' }}><svg className="opacity-0 group-hover:opacity-100 transition-opacity" width="6" height="6" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2 2 8" fill="none" stroke="#6a0d0b" strokeWidth="1.4" strokeLinecap="round" /></svg></button>
                </div>
              </div>
            </div>
            <div className="flex items-center bg-dark-surface-container-lowest/60 px-gutter-sm pt-1">
              {tabs.map((tab) => (
                <button key={tab.id} type="button" onClick={() => setActiveTabId(tab.id)} className={`px-gutter-md py-gutter-xs text-label-md rounded-t flex items-center gap-gutter-xs border-t border-x ${activeTabId === tab.id ? 'bg-dark-surface-container-lowest/95 text-dark-on-surface border-dark-outline-variant/40 -mb-px' : 'bg-transparent text-dark-on-surface-variant border-transparent hover:bg-dark-surface-container-low/60'}`}>
                  <span className="material-symbols-outlined text-body-xs" aria-hidden="true">terminal</span>
                  {tab.label}
                </button>
              ))}
              <button type="button" onClick={handleCreateTab} className="px-gutter-sm py-gutter-xs text-dark-on-surface-variant hover:text-dark-on-surface" aria-label="New terminal tab"><span className="material-symbols-outlined text-body-sm" aria-hidden="true">add</span></button>
              <div className="ml-auto flex items-center gap-gutter-md px-gutter-sm pb-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-success"></span>pts/0</span>
                <span className="font-label text-label-sm text-dark-on-surface-variant">UTF-8</span>
              </div>
            </div>
          </header>
          {terminalBody}
        </article>
      </div>
    );
  }

  if (variant === 'fullscreen') {
    return (
      <div className="w-full max-w-4xl h-72 rounded-lg bg-dark-surface-container-lowest/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl flex flex-col overflow-hidden">
        <header className="flex items-center justify-between px-gutter-md py-gutter-sm bg-dark-surface-container-high/90 border-b border-dark-outline-variant/40 shrink-0">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-body-sm text-success" aria-hidden="true">terminal</span>
            <span className="font-title text-title-sm text-dark-on-surface">{WRYXTERM_NAME} ~</span>
          </div>
        </header>
        {terminalBody}
      </div>
    );
  }

  return (
    <article className="w-full h-full flex flex-col overflow-hidden">
      <header className="bg-dark-surface-container-high/90 border-b border-dark-outline-variant/40 shrink-0">
        <div className="flex items-center justify-between px-gutter-md py-gutter-xs">
          <span className="font-mono text-mono-sm text-dark-on-surface-variant">{WRYXTERM_NAME} - {formatShortCwd(activeTab.cwd)}</span>
          <div className="flex items-center gap-1">
            <button type="button" onClick={handleCreateTab} className="text-dark-on-surface-variant hover:text-dark-on-surface" aria-label="New tab"><span className="material-symbols-outlined text-body-xs" aria-hidden="true">add</span></button>
          </div>
        </div>
      </header>
      {terminalBody}
    </article>
  );
};

