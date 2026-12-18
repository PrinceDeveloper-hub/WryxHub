//! Bundled WryxPKG catalog with real, self-contained WryxOS React apps.
//!
//! The bundles below are plain ES modules stored in WryxFS on install. They
//! receive the host React runtime and permission-enforced WryxFS storage from
//! `runReactApp`, so installing and launching them exercises the real WryxOS
//! application runtime instead of a mock window.

export interface CatalogFile {
  path: string;
  content: string;
}

export interface CatalogManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  longDescription?: string;
  publisher?: string;
  icon: string;
  category?: string;
  entryPoint: string;
  type: 'react' | 'html' | 'wasm' | 'worker';
  permissions: string[];
  license?: string;
  homepage?: string;
  screenshots?: string[];
}

export interface BuiltinCatalogSource {
  name: string;
  version: string;
  description: string;
  publisher: string;
  icon: string;
  category: string;
  longDescription: string;
  homepage?: string;
  license?: string;
  screenshots: string[];
  dependencies: string[];
  files: CatalogFile[];
}

function svgScreenshot(title: string, subtitle: string, accent: string, lines: string[]): string {
  const safeTitle = title.replace(/[<>&]/g, '');
  const safeSubtitle = subtitle.replace(/[<>&]/g, '');
  const body = lines
    .map((line, index) => `<text x="38" y="${150 + index * 30}" fill="#c7c9dc" font-family="monospace" font-size="15">${line.replace(/[<>&]/g, '')}</text>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#10101c"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs>
<rect width="640" height="360" fill="url(#bg)"/>
<rect x="20" y="20" width="600" height="320" rx="18" fill="rgba(12,12,24,0.78)" stroke="rgba(255,255,255,0.14)"/>
<circle cx="48" cy="48" r="6" fill="#ff5f57"/><circle cx="68" cy="48" r="6" fill="#febc2e"/><circle cx="88" cy="48" r="6" fill="#28c840"/>
<text x="38" y="98" fill="#f2f3ff" font-family="sans-serif" font-size="26" font-weight="700">${safeTitle}</text>
<text x="38" y="122" fill="#a99cff" font-family="sans-serif" font-size="14">${safeSubtitle}</text>
${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const NOTES_APP = String.raw`export default function mount(host) {
  var React = host.React;
  var fs = host.fs;
  var h = React.createElement;
  var useState = React.useState;
  var useEffect = React.useEffect;
  var NOTE_PATH = '/home/wryx/notes.txt';

  function NotesApp() {
    var textState = useState('');
    var text = textState[0];
    var setText = textState[1];
    var statusState = useState('Loading note from WryxFS...');
    var status = statusState[0];
    var setStatus = statusState[1];
    var savedState = useState('');
    var saved = savedState[0];
    var setSaved = savedState[1];

    useEffect(function () {
      var alive = true;
      if (!fs) {
        setStatus('WryxFS bridge unavailable');
        return undefined;
      }
      fs.read(NOTE_PATH).then(function (existing) {
        if (!alive) return;
        if (typeof existing === 'string') {
          setText(existing);
          setSaved(existing);
          setStatus('Loaded from ' + NOTE_PATH);
        } else {
          setStatus('New note - not saved yet');
        }
      }).catch(function () {
        if (alive) setStatus('Could not read ' + NOTE_PATH);
      });
      return function () { alive = false; };
    }, []);

    function save() {
      if (!fs) {
        setStatus('WryxFS bridge unavailable');
        return;
      }
      fs.write(NOTE_PATH, text).then(function (ok) {
        if (ok) {
          setSaved(text);
          setStatus('Saved to ' + NOTE_PATH);
        } else {
          setStatus('Save failed - check the fs.write permission');
        }
      });
    }

    return h('div', { style: { padding: '22px', color: '#eef0ff', fontFamily: 'Inter, system-ui, sans-serif', display: 'flex', flexDirection: 'column', gap: '12px', height: '100%', boxSizing: 'border-box', background: 'linear-gradient(160deg,#111120,#1d1734)' } },
      h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' } },
        h('div', null,
          h('div', { style: { fontSize: '20px', fontWeight: 700 } }, 'Wryx Notes'),
          h('div', { style: { fontSize: '12px', color: '#a8a4c8' } }, NOTE_PATH)
        ),
        h('button', { type: 'button', onClick: save, style: { padding: '8px 16px', borderRadius: '10px', border: '1px solid rgba(154,130,255,0.5)', background: 'rgba(113,84,255,0.32)', color: '#efeaff', cursor: 'pointer', fontWeight: 600 } }, 'Save note')
      ),
      h('textarea', {
        value: text,
        onChange: function (event) { setText(event.target.value); },
        placeholder: 'Write a note stored in WryxFS...',
        spellCheck: false,
        style: { flex: 1, resize: 'none', padding: '14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(8,8,18,0.66)', color: '#f0f1ff', fontFamily: 'monospace', fontSize: '14px', lineHeight: 1.6, outline: 'none' }
      }),
      h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#9e9bb8' } },
        h('span', null, status),
        h('span', null, text === saved ? 'In sync' : 'Modified')
      )
    );
  }

  return h(NotesApp);
}
`;

const CALC_APP = String.raw`export default function mount(host) {
  var React = host.React;
  var h = React.createElement;
  var useState = React.useState;

  function formatNumber(value) {
    if (!Number.isFinite(value)) return 'Error';
    var rounded = Math.round(value * 1e10) / 1e10;
    return String(rounded);
  }

  function compute(a, b, op) {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '*') return a * b;
    if (op === '/') return b === 0 ? NaN : a / b;
    return b;
  }

  function Calculator() {
    var displayState = useState('0');
    var display = displayState[0];
    var setDisplay = displayState[1];
    var accState = useState(null);
    var acc = accState[0];
    var setAcc = accState[1];
    var opState = useState(null);
    var op = opState[0];
    var setOp = opState[1];
    var waitState = useState(false);
    var waiting = waitState[0];
    var setWaiting = waitState[1];

    function digit(value) {
      if (waiting) {
        setDisplay(value);
        setWaiting(false);
      } else {
        setDisplay(display === '0' ? value : display + value);
      }
    }

    function dot() {
      if (waiting) {
        setDisplay('0.');
        setWaiting(false);
      } else if (display.indexOf('.') === -1) {
        setDisplay(display + '.');
      }
    }

    function clear() {
      setDisplay('0');
      setAcc(null);
      setOp(null);
      setWaiting(false);
    }

    function backspace() {
      if (waiting) return;
      setDisplay(display.length > 1 ? display.slice(0, -1) : '0');
    }

    function chooseOp(nextOp) {
      var current = Number(display);
      if (acc !== null && op !== null && !waiting) {
        var result = compute(acc, current, op);
        var text = formatNumber(result);
        setAcc(result);
        setDisplay(text);
      } else {
        setAcc(current);
      }
      setOp(nextOp);
      setWaiting(true);
    }

    function equals() {
      if (acc === null || op === null) return;
      var result = compute(acc, Number(display), op);
      setDisplay(formatNumber(result));
      setAcc(null);
      setOp(null);
      setWaiting(true);
    }

    function toggleSign() {
      if (display === '0') return;
      setDisplay(display.charAt(0) === '-' ? display.slice(1) : '-' + display);
    }

    var keys = [
      ['C', clear, 'rgba(255,95,87,0.16)', '#ffc5c2'],
      ['+/-', toggleSign, 'rgba(255,255,255,0.07)', '#e9e9ff'],
      ['<-', backspace, 'rgba(255,255,255,0.07)', '#e9e9ff'],
      ['/', function () { chooseOp('/'); }, 'rgba(124,92,255,0.28)', '#e5dcff'],
      ['7', function () { digit('7'); }], ['8', function () { digit('8'); }], ['9', function () { digit('9'); }],
      ['*', function () { chooseOp('*'); }, 'rgba(124,92,255,0.28)', '#e5dcff'],
      ['4', function () { digit('4'); }], ['5', function () { digit('5'); }], ['6', function () { digit('6'); }],
      ['-', function () { chooseOp('-'); }, 'rgba(124,92,255,0.28)', '#e5dcff'],
      ['1', function () { digit('1'); }], ['2', function () { digit('2'); }], ['3', function () { digit('3'); }],
      ['+', function () { chooseOp('+'); }, 'rgba(124,92,255,0.28)', '#e5dcff'],
      ['0', function () { digit('0'); }], ['.', dot], ['=', equals, 'rgba(62,128,255,0.35)', '#e4efff']
    ];

    return h('div', { style: { padding: '20px', color: '#eef0ff', fontFamily: 'Inter, system-ui, sans-serif', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '14px', background: 'linear-gradient(160deg,#101020,#1b1a36)' } },
      h('div', { style: { borderRadius: '14px', padding: '16px 18px', background: 'rgba(7,7,16,0.72)', border: '1px solid rgba(255,255,255,0.1)', textAlign: 'right' } },
        h('div', { style: { fontSize: '12px', color: '#9d98c4', minHeight: '16px' } }, acc !== null && op ? formatNumber(acc) + ' ' + op : ' '),
        h('div', { style: { fontSize: '34px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' } }, display)
      ),
      h('div', { style: { flex: 1, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' } },
        keys.map(function (key, index) {
          return h('button', {
            key: index,
            type: 'button',
            onClick: key[1],
            style: {
              borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.09)',
              background: key[2] || 'rgba(255,255,255,0.055)',
              color: key[3] || '#f1f2ff',
              fontSize: '19px',
              fontWeight: 600,
              cursor: 'pointer'
            }
          }, key[0]);
        })
      )
    );
  }

  return h(Calculator);
}
`;

const TASKS_APP = String.raw`export default function mount(host) {
  var React = host.React;
  var fs = host.fs;
  var h = React.createElement;
  var useState = React.useState;
  var useEffect = React.useEffect;
  var TASK_PATH = '/home/wryx/tasks.json';

  function parseTasks(raw) {
    if (typeof raw !== 'string') return [];
    try {
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (item) {
        return item && typeof item.id === 'string' && typeof item.title === 'string';
      }).map(function (item) {
        return { id: item.id, title: item.title, done: Boolean(item.done) };
      });
    } catch (error) {
      return [];
    }
  }

  function TaskBoard() {
    var tasksState = useState([]);
    var tasks = tasksState[0];
    var setTasks = tasksState[1];
    var inputState = useState('');
    var input = inputState[0];
    var setInput = inputState[1];
    var statusState = useState('Loading tasks...');
    var status = statusState[0];
    var setStatus = statusState[1];

    useEffect(function () {
      var alive = true;
      if (!fs) {
        setStatus('WryxFS bridge unavailable');
        return undefined;
      }
      fs.read(TASK_PATH).then(function (raw) {
        if (!alive) return;
        setTasks(parseTasks(raw));
        setStatus('Loaded ' + TASK_PATH);
      }).catch(function () {
        if (alive) setStatus('Could not read tasks');
      });
      return function () { alive = false; };
    }, []);

    function persist(next) {
      setTasks(next);
      if (!fs) {
        setStatus('WryxFS bridge unavailable');
        return;
      }
      fs.write(TASK_PATH, JSON.stringify(next)).then(function (ok) {
        setStatus(ok ? 'Saved ' + next.length + ' task(s) to WryxFS' : 'Save failed - check fs.write permission');
      });
    }

    function addTask() {
      var title = input.trim();
      if (!title) return;
      var next = tasks.concat([{ id: String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7), title: title, done: false }]);
      setInput('');
      persist(next);
    }

    function toggle(id) {
      persist(tasks.map(function (task) { return task.id === id ? { id: task.id, title: task.title, done: !task.done } : task; }));
    }

    function remove(id) {
      persist(tasks.filter(function (task) { return task.id !== id; }));
    }

    return h('div', { style: { padding: '22px', color: '#eef0ff', fontFamily: 'Inter, system-ui, sans-serif', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '14px', background: 'linear-gradient(160deg,#101020,#1d1938)' } },
      h('div', null,
        h('div', { style: { fontSize: '20px', fontWeight: 700 } }, 'Wryx Tasks'),
        h('div', { style: { fontSize: '12px', color: '#a8a4c8' } }, status)
      ),
      h('div', { style: { display: 'flex', gap: '8px' } },
        h('input', {
          value: input,
          onChange: function (event) { setInput(event.target.value); },
          onKeyDown: function (event) { if (event.key === 'Enter') addTask(); },
          placeholder: 'Add a task...',
          style: { flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(8,8,18,0.66)', color: '#f0f1ff', outline: 'none' }
        }),
        h('button', { type: 'button', onClick: addTask, style: { padding: '10px 16px', borderRadius: '10px', border: '1px solid rgba(154,130,255,0.5)', background: 'rgba(113,84,255,0.32)', color: '#efeaff', cursor: 'pointer', fontWeight: 600 } }, 'Add')
      ),
      h('div', { style: { flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' } },
        tasks.length === 0
          ? h('div', { style: { color: '#8f8bb0', fontSize: '13px', padding: '12px 0' } }, 'No tasks yet.')
          : tasks.map(function (task) {
              return h('div', { key: task.id, style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '10px', background: 'rgba(255,255,255,0.055)', border: '1px solid rgba(255,255,255,0.08)' } },
                h('input', { type: 'checkbox', checked: task.done, onChange: function () { toggle(task.id); } }),
                h('span', { style: { flex: 1, textDecoration: task.done ? 'line-through' : 'none', color: task.done ? '#8f8bb0' : '#f0f1ff' } }, task.title),
                h('button', { type: 'button', onClick: function () { remove(task.id); }, style: { border: 'none', background: 'transparent', color: '#ff9a93', cursor: 'pointer' } }, 'Remove')
              );
            })
      )
    );
  }

  return h(TaskBoard);
}
`;

function buildPackage(
  manifest: CatalogManifest,
  bundleSource: string,
  category: string,
): BuiltinCatalogSource {
  return {
    name: manifest.id,
    version: manifest.version,
    description: manifest.description,
    publisher: manifest.publisher ?? 'WryxOS Project',
    icon: manifest.icon,
    category,
    longDescription: manifest.longDescription ?? manifest.description,
    homepage: manifest.homepage,
    license: manifest.license,
    screenshots: manifest.screenshots ?? [],
    dependencies: [],
    files: [
      { path: 'manifest.json', content: JSON.stringify(manifest, null, 2) },
      { path: manifest.entryPoint, content: bundleSource },
    ],
  };
}

/** Built-in WryxOS packages. Everything listed here installs real files and launches through the runtime. */
export function getBuiltinCatalogSources(): BuiltinCatalogSource[] {
  const notesManifest: CatalogManifest = {
    id: 'wryx-notes',
    name: 'Wryx Notes',
    version: '1.0.0',
    description: 'Local notes stored in WryxFS',
    longDescription:
      'A focused note editor that reads and writes /home/wryx/notes.txt through the permission-enforced WryxFS runtime. Notes persist with your WryxOS workspace.',
    publisher: 'WryxOS Project',
    icon: 'note_alt',
    category: 'Productivity',
    entryPoint: 'index.js',
    type: 'react',
    permissions: ['fs.read', 'fs.write'],
    license: 'Apache-2.0',
    screenshots: [
      svgScreenshot('Wryx Notes', 'Local WryxFS notes · fs.read + fs.write', '#3d2c7a', [
        'GET /home/wryx/notes.txt',
        'POST /home/wryx/notes.txt',
        'Permissions: fs.read, fs.write',
      ]),
    ],
  };

  const calcManifest: CatalogManifest = {
    id: 'wryx-calc',
    name: 'Wryx Calculator',
    version: '1.0.0',
    description: 'Offline calculator with a keyboard-friendly grid',
    longDescription:
      'A lightweight reactive calculator packaged as a self-contained React ES module. It requests no WryxFS permissions and runs entirely inside your browser tab.',
    publisher: 'WryxOS Project',
    icon: 'calculate',
    category: 'Utilities',
    entryPoint: 'index.js',
    type: 'react',
    permissions: [],
    license: 'Apache-2.0',
    screenshots: [
      svgScreenshot('Wryx Calculator', 'Offline · zero filesystem permissions', '#1f3d7a', [
        'Operators: + - × ÷',
        'Runtime: WryxOS React host',
        'Permissions: none',
      ]),
    ],
  };

  const tasksManifest: CatalogManifest = {
    id: 'wryx-tasks',
    name: 'Wryx Tasks',
    version: '1.0.0',
    description: 'Task board persisted as JSON in WryxFS',
    longDescription:
      'Track tasks in a local board stored at /home/wryx/tasks.json. Each change is written through WryxFS and remains available across WryxOS sessions.',
    publisher: 'WryxOS Project',
    icon: 'checklist',
    category: 'Productivity',
    entryPoint: 'index.js',
    type: 'react',
    permissions: ['fs.read', 'fs.write'],
    license: 'Apache-2.0',
    screenshots: [
      svgScreenshot('Wryx Tasks', 'JSON task board · /home/wryx/tasks.json', '#1e4d52', [
        'Persist: fs.write(tasks.json)',
        'Reload: fs.read(tasks.json)',
        'Permissions: fs.read, fs.write',
      ]),
    ],
  };

  return [
    buildPackage(notesManifest, NOTES_APP, 'Productivity'),
    buildPackage(calcManifest, CALC_APP, 'Utilities'),
    buildPackage(tasksManifest, TASKS_APP, 'Productivity'),
  ];
}
