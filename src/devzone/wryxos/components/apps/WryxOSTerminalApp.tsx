import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TerminalTab } from '../../types/os';
import { TerminalEngine } from '../../terminal/engine';
import { colorToCss } from '../../terminal/palette';
import type { Cell } from '../../terminal/types';

interface WryxOSTerminalAppProps {
  tabs: TerminalTab[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onAddTab: () => void;
  onRunCommand: (tabId: string, command: string) => void;
}

const ROWS = 22;
const COLS = 96;

const BANNER = [
  '\x1b[36mWRYX Terminal\x1b[0m  ·  ANSI engine from the Wryx shell',
  'Type \x1b[32mhelp\x1b[0m for commands.',
  '',
].join('\r\n');

/** Runs one command and returns the ANSI text to write back. */
function runLocalCommand(command: string): string {
  const [name, ...rest] = command.trim().split(/\s+/);
  const arg = rest.join(' ');
  switch (name) {
    case 'help':
      return [
        'Available commands:',
        '  \x1b[36mhelp\x1b[0m      this list',
        '  \x1b[36mneofetch\x1b[0m  system summary',
        '  \x1b[36mls\x1b[0m        list files',
        '  \x1b[36mpwd\x1b[0m       working directory',
        '  \x1b[36mwhoami\x1b[0m    current user',
        '  \x1b[36mdate\x1b[0m      current time',
        '  \x1b[36mecho\x1b[0m      print text',
        '  \x1b[36mscan\x1b[0m      quick system scan',
        '  \x1b[36mclear\x1b[0m     clear the screen',
      ].join('\r\n');
    case 'neofetch':
      return [
        '\x1b[36m      /\\      \x1b[0m  \x1b[1muser@wryxos\x1b[0m',
        '\x1b[36m     /  \\     \x1b[0m  OS: WryxOS 2.0',
        '\x1b[36m    / /\\ \\    \x1b[0m  Shell: wryx 0.1.0',
        '\x1b[36m   / ____ \\   \x1b[0m  Terminal: ANSI engine',
        '\x1b[36m  /_/    \\_\\  \x1b[0m  Theme: cyber dark',
        '\x1b[36m             \x1b[0m  Uptime: since boot',
      ].join('\r\n');
    case 'ls':
      return '\x1b[34mProjects\x1b[0m  \x1b[34mDocuments\x1b[0m  \x1b[34mDownloads\x1b[0m  README.md  notes.txt';
    case 'pwd':
      return '/home/alex';
    case 'whoami':
      return 'alex';
    case 'date':
      return new Date().toString();
    case 'echo':
      return arg;
    case 'scan':
      return [
        '\x1b[32m[ok]\x1b[0m kernel modules loaded',
        '\x1b[32m[ok]\x1b[0m network interface up',
        '\x1b[32m[ok]\x1b[0m file system clean',
        '\x1b[33m[..]\x1b[0m 2 updates available',
      ].join('\r\n');
    case 'clear':
      return '\x1b[2J\x1b[H';
    case '':
      return '';
    default:
      return `\x1b[31mwryx: command not found: ${name}\x1b[0m`;
  }
}

export function WryxOSTerminalApp({
  tabs,
  activeTabId,
  onSelectTab,
  onAddTab,
}: WryxOSTerminalAppProps) {
  const activeTab = tabs.find((tab) => tab.id === activeTabId) || tabs[0];
  const [inputVal, setInputVal] = useState('');
  const [, setVersion] = useState(0);
  const engines = useRef(new Map<string, TerminalEngine>());
  const inputRef = useRef<HTMLInputElement | null>(null);

  const engine = useMemo(() => {
    const existing = engines.current.get(activeTab.id);
    if (existing) return existing;
    const created = new TerminalEngine(ROWS, COLS);
    created.write(BANNER);
    engines.current.set(activeTab.id, created);
    return created;
  }, [activeTab.id]);

  useEffect(() => engine.subscribe(() => setVersion((value) => value + 1)), [engine]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [activeTab.id]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const command = inputVal.trim();
    if (!command) return;
    engine.write(`\r\n\x1b[32m$\x1b[0m ${command}\r\n`);
    const output = runLocalCommand(command);
    if (output) engine.write(`${output}\r\n`);
    setInputVal('');
    inputRef.current?.focus();
  };

  const renderRow = (row: Cell[], rowIndex: number) => {
    const groups: { text: string; cell: Cell }[] = [];
    for (const cell of row) {
      const last = groups[groups.length - 1];
      if (last && last.cell.fg === cell.fg && last.cell.bg === cell.bg && last.cell.bold === cell.bold) {
        last.text += cell.ch;
      } else {
        groups.push({ text: cell.ch, cell });
      }
    }
    return (
      <div key={rowIndex} className="whitespace-pre">
        {groups.map((group, index) => (
          <span
            key={index}
            style={{
              color: colorToCss(group.cell.fg, 'foreground'),
              backgroundColor: colorToCss(group.cell.bg, 'background'),
              fontWeight: group.cell.bold ? 700 : undefined,
              fontStyle: group.cell.italic ? 'italic' : undefined,
              textDecoration: group.cell.underline ? 'underline' : undefined,
            }}
          >
            {group.text}
          </span>
        ))}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col bg-dark-surface-container-lowest text-dark-on-surface font-mono overflow-hidden">
      <div className="flex items-center justify-between px-gutter-md py-1.5 bg-dark-surface-container border-b border-dark-outline-variant/60 shrink-0">
        <div className="flex items-center gap-gutter-xs overflow-x-auto wryxos-scroll">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`px-gutter-sm py-1 rounded-sm text-mono-sm whitespace-nowrap ${
                tab.id === activeTab.id
                  ? 'bg-dark-surface-container-high text-cyber-neon'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              {tab.title}
            </button>
          ))}
          <button
            type="button"
            onClick={onAddTab}
            className="px-2 py-1 rounded-sm text-mono-sm text-dark-on-surface-variant hover:text-dark-on-surface"
            title="New Tab"
            aria-label="New Terminal Tab"
          >
            +
          </button>
        </div>

        <div className="flex items-center gap-gutter-xs shrink-0">
          <button
            type="button"
            onClick={() => {
              engine.write('\r\n\x1b[32m$\x1b[0m neofetch\r\n');
              engine.write(`${runLocalCommand('neofetch')}\r\n`);
            }}
            className="px-2 py-0.5 rounded-sm bg-dark-surface-container-high text-mono-sm text-cyan-glow hover:opacity-85"
          >
            neofetch
          </button>
          <button
            type="button"
            onClick={() => {
              engine.write('\r\n\x1b[32m$\x1b[0m scan\r\n');
              engine.write(`${runLocalCommand('scan')}\r\n`);
            }}
            className="px-2 py-0.5 rounded-sm bg-dark-surface-container-high text-mono-sm text-cyber-neon hover:opacity-85"
          >
            scan
          </button>
          <button
            type="button"
            onClick={() => engine.write('\x1b[2J\x1b[H')}
            className="px-2 py-0.5 rounded-sm bg-dark-surface-container-high text-mono-sm text-dark-on-surface-variant hover:opacity-85"
          >
            clear
          </button>
        </div>
      </div>

      <div
        onClick={() => inputRef.current?.focus()}
        className="flex-1 p-gutter-md overflow-y-auto wryxos-scroll text-mono-md cursor-text"
      >
        {engine.buffer.grid.map(renderRow)}
      </div>

      <form
        onSubmit={handleSubmit}
        className="px-gutter-md py-gutter-sm bg-dark-surface-container-low border-t border-dark-outline-variant/50 flex items-center gap-gutter-sm shrink-0"
      >
        <span className="text-cyber-neon text-mono-md shrink-0">$</span>
        <input
          ref={inputRef}
          type="text"
          aria-label="WryxOS Terminal Command Input"
          value={inputVal}
          onChange={(event) => setInputVal(event.target.value)}
          autoComplete="off"
          placeholder="Type a command (help, neofetch, scan, ls)..."
          className="w-full bg-transparent border-none focus:ring-0 focus:outline-none p-0 text-mono-md text-dark-on-surface placeholder:text-dark-outline"
        />
      </form>
    </div>
  );
}
