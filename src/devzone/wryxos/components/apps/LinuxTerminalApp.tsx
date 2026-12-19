import React, { useEffect, useRef, useState } from 'react';
import { coreBanner, coreExec, coreReady, coreSetCwd, initWryxCore } from '../../lib/wryxosCore';
import { CodeFile, FsEntry, ProcessItem, TelemetrySnapshot } from '../../types/wryxos';
import {
  getStatus as getCompanionStatus,
  onStatusChange,
  listWslDistros,
  openLinuxSession,
  getUserPreferences,
  type LinuxSession,
  type WslDistro,
} from '../../system';
import { formatElapsed, formatShortCwd, stripAnsi } from '../../system/terminalText';
import { INITIAL_FS_ENTRIES } from '../../data/initialFs';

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
  /** Present when the tab is a real WSL shell session opened via WryxBridge. */
  linux?: {
    distro: string;
    sessionId: string;
    pty: boolean;
    status: 'open' | 'closed' | 'error';
    error?: string;
  };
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
  { id: 'z1', kind: 'output', text: 'KERNEXT 0.1.0 — new Wryxterm session (WryxFS workspace shell)' },
  { id: 'z2', kind: 'output', text: "Type 'help' for commands. For a real Linux shell use the Linux button when WryxBridge + WSL are available." },
];


// Virtual home inside the browser-only WryxFS workspace (never the real Ubuntu home).
const KERNEXT_VIRTUAL_HOME =
  Object.keys(INITIAL_FS_ENTRIES).find((path) => /^\/home\/[^/]+$/.test(path)) ?? '/';
const KERNEXT_VIRTUAL_PROJECT =
  `${KERNEXT_VIRTUAL_HOME}/projects/wryxhub/terminal` in INITIAL_FS_ENTRIES
    ? `${KERNEXT_VIRTUAL_HOME}/projects/wryxhub/terminal`
    : KERNEXT_VIRTUAL_HOME;

function resolvePath(cwd: string, target: string): string {
  if (!target || target === '~') return KERNEXT_VIRTUAL_HOME;
  if (target.startsWith('~/')) return `${KERNEXT_VIRTUAL_HOME}/${target.slice(2).replace(/\/+$/, '')}`;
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
  onCreateDirectory,
  onFocusMode,
  onMinimize,
  onMaximize,
  onClose,
}) => {
  const [tabs, setTabs] = useState<TerminalTab[]>(() => [
    {
      id: 'tab-kernext',
      label: `1: ${WRYXTERM_NAME} (browser) - ~`,
      shell: 'wryxterm',
      cwd: KERNEXT_VIRTUAL_HOME,
      lines: KERNEXT_INITIAL_LINES,
      history: [],
    },
    {
      id: 'tab-build',
      label: `2: ${WRYXTERM_NAME} (browser) - ~/projects/wryxhub/terminal`,
      shell: 'wryxterm',
      cwd: KERNEXT_VIRTUAL_PROJECT,
      lines: KERNEXT_BUILD_LINES,
      history: [],
    },
  ]);
  const [activeTabId, setActiveTabId] = useState('tab-kernext');
  const [inputValue, setInputValue] = useState('');
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [rustReady, setRustReady] = useState(false);
  const [wslDistros, setWslDistros] = useState<WslDistro[]>([]);
  const [companionConnected, setCompanionConnected] = useState(
    () => getCompanionStatus().connected,
  );
  const [companionPaired, setCompanionPaired] = useState(() => getCompanionStatus().paired);
  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const linuxSessionsRef = useRef<Map<string, LinuxSession>>(new Map());
  const lineCounterRef = useRef(0);
  const shellStartedAtRef = useRef(Date.now());

  // Terminal preferences
  const terminalPrefs = getUserPreferences().terminal;

  const nextLineId = (prefix: string) => {
    lineCounterRef.current += 1;
    return `${prefix}-${Date.now()}-${lineCounterRef.current}`;
  };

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

  useEffect(() => {
    let disposed = false;

    const refreshWsl = async (connected: boolean, isPaired: boolean) => {
      if (!connected || !isPaired) {
        setWslDistros([]);
        return;
      }
      const result = await listWslDistros();
      if (!disposed) setWslDistros(result.available ? result.distros : []);
    };

    const unsubscribe = onStatusChange((status) => {
      setCompanionConnected(status.connected);
      setCompanionPaired(status.paired);
      void refreshWsl(status.connected, status.paired);
    });

    return () => {
      disposed = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const sessions = linuxSessionsRef.current;
    return () => {
      for (const session of sessions.values()) {
        try {
          session.close();
        } catch {
          // Session may already be closed.
        }
      }
      sessions.clear();
    };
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
      label: `${nextNum}: ${WRYXTERM_NAME} (browser) - ~`,
      shell: 'wryxterm',
      cwd: KERNEXT_VIRTUAL_HOME,
      lines: [
        { id: `init-${newId}`, kind: 'success', text: `${WRYXTERM_LABEL} (KERNEXT browser shell) — not Ubuntu; open a Linux tab for a real WSL shell.` },
        { id: `init2-${newId}`, kind: 'output', text: `${WRYXTERM_NAME} session — Type "help" for commands.` },
      ],
      history: [],
    }]);
    setActiveTabId(newId);
    setInputValue('');
  };

  const handleCreateLinuxTab = async () => {
    if (!companionConnected || !companionPaired) return;
    let selected = wslDistros.find((distro) => distro.isDefault) ?? wslDistros[0];
    if (!selected) return;
    if (wslDistros.length > 1) {
      const choice = window.prompt(
        `WSL distribution (${wslDistros.map((distro) => distro.name).join(', ')})`,
        selected.name,
      );
      if (!choice) return;
      const matched = wslDistros.find((distro) => distro.name === choice.trim());
      if (!matched) {
        window.alert(`Unknown WSL distribution: ${choice}`);
        return;
      }
      selected = matched;
    }
    const distro = selected;
    const nextNum = tabs.length + 1;
    const tabId = `linux-${Date.now()}`;
    setTabs((prev) => [
      ...prev,
      {
        id: tabId,
        label: `${nextNum}: linux - ${distro.name}`,
        shell: 'bash',
        cwd: '~',
        lines: [
          {
            id: nextLineId('lin'),
            kind: 'output',
            text: `Connecting to WSL distribution '${distro.name}' via WryxBridge…`,
          },
        ],
        history: [],
      },
    ]);
    setActiveTabId(tabId);
    setInputValue('');

    const result = await openLinuxSession({
      distro: distro.name,
      shell: 'bash',
      cols: 100,
      rows: 30,
      onData: (data) => {
        const text = stripAnsi(data);
        if (!text) return;
        setTabs((prev) =>
          prev.map((tab) =>
            tab.id === tabId
              ? { ...tab, lines: [...tab.lines, { id: nextLineId('out'), kind: 'output', text }] }
              : tab,
          ),
        );
      },
      onExit: (exitCode, signal) => {
        linuxSessionsRef.current.delete(tabId);
        setTabs((prev) =>
          prev.map((tab) => {
            if (tab.id !== tabId) return tab;
            const exitText = `[linux session ended${exitCode !== null ? ` · exit code ${exitCode}` : ''}${signal ? ` · signal ${signal}` : ''}]`;
            return {
              ...tab,
              linux: tab.linux ? { ...tab.linux, status: 'closed' } : tab.linux,
              lines: [
                ...tab.lines,
                {
                  id: nextLineId('exit'),
                  kind: exitCode === 0 ? 'success' : 'error',
                  text: exitText,
                },
              ],
            };
          }),
        );
      },
    });

    if (!result.ok) {
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === tabId
            ? {
                ...tab,
                linux: {
                  distro: distro.name,
                  sessionId: '',
                  pty: false,
                  status: 'error',
                  error: result.error,
                },
                lines: [
                  ...tab.lines,
                  {
                    id: nextLineId('err'),
                    kind: 'error',
                    text: `Failed to open Linux session: ${result.error}`,
                  },
                ],
              }
            : tab,
        ),
      );
      return;
    }

    linuxSessionsRef.current.set(tabId, result.session);
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === tabId
          ? {
              ...tab,
              label: `${nextNum}: linux - ${result.session.distro}`,
              linux: {
                distro: result.session.distro,
                sessionId: result.session.sessionId,
                pty: result.session.pty,
                status: 'open',
              },
              lines: [
                ...tab.lines,
                {
                  id: nextLineId('conn'),
                  kind: 'success',
                  text: `Connected to ${result.session.distro} (${result.session.shell}) — ${
                    result.session.pty
                      ? 'real PTY via WSL'
                      : 'stdio pipes (node-pty not installed; no job control/TUI)'
                  }.`,
                },
              ],
            }
          : tab,
      ),
    );
  };

  const autoOpenedLinuxRef = useRef(false);
  useEffect(() => {
    if (autoOpenedLinuxRef.current) return;
    if (!companionConnected || !companionPaired || wslDistros.length === 0) return;
    autoOpenedLinuxRef.current = true;
    void handleCreateLinuxTab();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companionConnected, companionPaired, wslDistros]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = inputValue.trim();
    if (!raw) return;
    setInputValue('');
    setHistoryIndex(-1);

    // Real Linux session tab (WSL via WryxBridge): forward the line verbatim.
    if (activeTab.linux) {
      const session = linuxSessionsRef.current.get(activeTab.id);
      if (!session || activeTab.linux.status !== 'open') {
        appendLines(
          activeTab.id,
          [
            {
              id: nextLineId('err'),
              kind: 'error',
              text: activeTab.linux.error ?? 'Linux session is not open',
            },
          ],
          undefined,
          raw,
        );
        return;
      }
      session.write(`${raw}\n`);
      setTabs((prev) =>
        prev.map((tab) => (tab.id === activeTab.id ? { ...tab, history: [raw, ...tab.history] } : tab)),
      );
      return;
    }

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
    else if (cmd === 'whoami') results.push({ id: `r-${Date.now()}`, kind: 'output', text: 'wryx' });
    else if (cmd === 'date') results.push({ id: `r-${Date.now()}`, kind: 'output', text: new Date().toUTCString() });
    else if (cmd === 'uptime') results.push({ id: `r-${Date.now()}`, kind: 'output', text: `Wryxterm session up ${formatElapsed(Date.now() - shellStartedAtRef.current)} (browser shell — not a Linux host)` });
    else if (cmd === 'uname') results.push({ id: `r-${Date.now()}`, kind: 'output', text: 'WryxOS Wryxterm (browser shell) — not a Linux kernel. Use a Linux Integration tab for a real WSL shell.' });
    else if (cmd === 'neofetch') {
      const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : null;
      results.push(
        { id: `nf1-${Date.now()}`, kind: 'success', text: 'KERNEXT — The Next Core of Computing.' },
        { id: `nf2-${Date.now()}`, kind: 'output', text: 'OS: WryxOS Dev Zone (browser environment)' },
        { id: `nf3-${Date.now()}`, kind: 'output', text: `Shell: ${WRYXTERM_LABEL} (${rustReady ? 'KERNEXT WASM' : 'JS fallback'}) — not a Linux kernel` },
        { id: `nf4-${Date.now()}`, kind: 'output', text: `Host: ${typeof navigator !== 'undefined' ? navigator.platform : 'unknown'} · logical cores: ${cores ?? 'unknown'}` },
        { id: `nf5-${Date.now()}`, kind: 'output', text: 'Linux: use the Linux tab (WSL via WryxBridge) for a real distribution' },
      );
    }
    else if (cmd === 'df' || cmd === 'free') results.push({ id: `r-${Date.now()}`, kind: 'error', text: `${cmd}: not a Linux host. WryxOS storage status is in Settings → Storage; use a Linux Integration tab for WSL ${cmd}.` });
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
      results.push({ id: `sc-${Date.now()}`, kind: 'error', text: 'systemctl is unavailable in the Wryxterm JS fallback. Open a Linux Integration tab (WSL via WryxBridge) for a real Linux shell.' });
    } else if (cmd === 'echo') results.push({ id: `r-${Date.now()}`, kind: 'output', text: arg });
    else results.push({ id: `r-${Date.now()}`, kind: 'error', text: `${WRYXTERM_NAME}: '${cmd}': command not found (try: help)` });

    appendLines(activeTab.id, [promptLine, ...results], nextCwd, raw);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Forward Ctrl+C / Ctrl+D to the real WSL PTY so running programs can be interrupted.
    if (activeTab.linux && activeTab.linux.status === 'open' && e.ctrlKey && !e.altKey && !e.metaKey) {
      const key = e.key.toLowerCase();
      if (key === 'c' || key === 'd') {
        e.preventDefault();
        const session = linuxSessionsRef.current.get(activeTab.id);
        if (session) {
          session.write(key === 'c' ? '\x03' : '\x04');
          if (key === 'c' && !inputValue) {
            setTabs((prev) =>
              prev.map((tab) =>
                tab.id === activeTab.id
                  ? {
                      ...tab,
                      lines: [
                        ...tab.lines,
                        { id: nextLineId('sigint'), kind: 'output', text: '^C' },
                      ],
                    }
                  : tab,
              ),
            );
          }
        }
        return;
      }
    }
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

  // Terminal styles from preferences
  const terminalStyle: React.CSSProperties = {
    fontSize: `${terminalPrefs.fontSize}px`,
    fontFamily: terminalPrefs.fontFamily,
  };
  const inputStyle: React.CSSProperties = {
    ...terminalStyle,
    caretColor: terminalPrefs.cursorBlink ? undefined : 'transparent', // if blink disabled, hide caret (simplified)
  };

  const terminalBody = (
    <div className="flex-1 flex flex-col min-h-0 bg-dark-surface-container-lowest/95">
      <div
        ref={outputRef}
        onClick={() => inputRef.current?.focus()}
        style={terminalStyle}
        className="flex-1 p-gutter-md leading-relaxed overflow-auto flex flex-col gap-1 text-dark-on-surface cursor-text"
      >
        {activeTab.lines.map((line) => {
          if (line.kind === 'prompt') return (
            <div key={line.id} style={terminalStyle}>
              <span className="text-success">{WRYXTERM_NAME}</span> <span className="text-dark-secondary">{line.cwd}</span> $ {line.cmd}
            </div>
          );
          if (line.kind === 'success') return <div key={line.id} style={terminalStyle} className="text-success whitespace-pre-wrap">{line.text}</div>;
          if (line.kind === 'error') return <div key={line.id} style={terminalStyle} className="text-danger whitespace-pre-wrap">{line.text}</div>;
          return <div key={line.id} style={terminalStyle} className="text-dark-on-surface-variant whitespace-pre-wrap">{line.text}</div>;
        })}
      </div>
      <form onSubmit={handleSubmit} className="px-gutter-md py-gutter-sm border-t border-dark-outline-variant/40 bg-dark-surface-container-low/80 flex items-center gap-2 shrink-0">
        <span style={terminalStyle} className="text-success shrink-0">
          {activeTab.linux ? `linux@${activeTab.linux.distro}` : WRYXTERM_NAME} {activeTab.linux ? '$' : `${formatShortCwd(activeTab.cwd)} $`}
        </span>
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            activeTab.linux
              ? activeTab.linux.status === 'open'
                ? 'Type a command for the WSL shell and press Enter...'
                : 'Linux session is closed'
              : variant === 'focused'
                ? 'Try: help, version, doctor, neofetch, ls, clear...'
                : 'Type help, version, doctor, ls, or clear...'
          }
          style={inputStyle}
          className="flex-1 bg-transparent border-none outline-none p-0 text-dark-on-surface placeholder:text-dark-on-surface-variant"
        />
        <span style={terminalStyle} className="font-label text-dark-on-surface-variant shrink-0">
          {activeTab.linux
            ? activeTab.linux.status === 'open'
              ? `wsl/${activeTab.linux.pty ? 'pty' : 'pipe'}`
              : activeTab.linux.status
            : rustReady
              ? 'kernext/wasm'
              : 'js fallback'}
        </span>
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
                <span className="font-title text-title-sm text-dark-on-surface">{activeTab.linux ? 'Wryxterm — Linux (WSL)' : `${WRYXTERM_LABEL} — powered by KERNEXT (WryxOS)`}</span>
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
              <button type="button" onClick={handleCreateTab} className="px-gutter-sm py-gutter-xs text-dark-on-surface-variant hover:text-dark-on-surface" aria-label="New terminal tab" title="New Wryxterm tab"><span className="material-symbols-outlined text-body-sm" aria-hidden="true">add</span></button>
              <button
                type="button"
                onClick={() => void handleCreateLinuxTab()}
                disabled={!companionConnected || !companionPaired || wslDistros.length === 0}
                className="px-gutter-sm py-gutter-xs text-dark-on-surface-variant hover:text-dark-on-surface disabled:opacity-35 disabled:cursor-not-allowed"
                aria-label="New Linux (WSL) tab"
                title={
                  !companionConnected
                    ? 'WryxBridge companion not connected'
                    : !companionPaired
                      ? 'Pair with the companion in Settings → System'
                      : wslDistros.length === 0
                        ? 'No WSL distributions detected'
                        : `Open a Linux shell in ${wslDistros.find((d) => d.isDefault)?.name ?? wslDistros[0].name}`
                }
              >
                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">computer</span>
              </button>
              <div className="ml-auto flex items-center gap-gutter-md px-gutter-sm pb-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant flex items-center gap-1"><span className={`w-1.5 h-1.5 rounded-full ${activeTab.linux ? (activeTab.linux.status === 'open' ? 'bg-success' : 'bg-danger') : 'bg-dark-outline'}`}></span>{activeTab.linux ? activeTab.linux.distro : 'browser only'}</span>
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
            <span className="font-title text-title-sm text-dark-on-surface">
              {WRYXTERM_NAME} {activeTab.linux ? `· Linux (${activeTab.linux.distro})` : '· browser shell'}
            </span>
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
          <span className="font-mono text-mono-sm text-dark-on-surface-variant">
            {WRYXTERM_NAME} - {activeTab.linux ? `Linux (${activeTab.linux.distro})` : 'browser fallback (KERNEXT)'} - {formatShortCwd(activeTab.cwd)}
          </span>
          <div className="flex items-center gap-1">
            <button type="button" onClick={handleCreateTab} className="text-dark-on-surface-variant hover:text-dark-on-surface" aria-label="New tab"><span className="material-symbols-outlined text-body-xs" aria-hidden="true">add</span></button>
            <button
              type="button"
              onClick={() => void handleCreateLinuxTab()}
              disabled={!companionConnected || !companionPaired || wslDistros.length === 0}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-dark-on-surface-variant hover:text-dark-on-surface hover:bg-dark-surface-container-high disabled:opacity-35 disabled:cursor-not-allowed font-label text-label-sm"
              aria-label="New Linux (WSL) tab"
              title={
                !companionConnected
                  ? 'WryxBridge companion not connected'
                  : !companionPaired
                    ? 'Pair with the companion in Settings → System'
                    : wslDistros.length === 0
                      ? 'No WSL distributions detected'
                      : 'Open a real Ubuntu (WSL) shell'
              }
            >
              <span className="material-symbols-outlined text-body-xs" aria-hidden="true">computer</span>
              <span>Ubuntu (WSL)</span>
            </button>
          </div>
        </div>
      </header>
      {terminalBody}
    </article>
  );
};

