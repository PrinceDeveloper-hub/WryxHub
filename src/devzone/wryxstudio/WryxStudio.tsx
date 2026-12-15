import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import {
  ADJUST_NEUTRAL,
  ADJUST_SLIDERS,
  BLEND_MODES,
  KEY_TO_TOOL,
  TOOL_IDS,
  TOOL_META,
  hexToRgb,
  loadStudioWasm,
  passToScratch,
  readHistogram,
  readLayerName,
  rgbToHex,
  type LayerMeta,
  type StudioExports,
  type StudioTool,
} from './wasm';

/**
 * WryxStudio — the Design zone studio.
 *
 * The complete editor engine (layers, tools, filters, blend modes, text,
 * history and PNG export) runs in Rust, compiled to WebAssembly from the
 * `wryxstudio/` crate. This component is the thin UI shell that forwards
 * input and paints the Rust composite buffer onto the canvas.
 */

const SWATCHES = [
  '#ffffff',
  '#0e1225',
  '#7c3aed',
  '#4cd7f6',
  '#4edea3',
  '#ffb3ad',
  '#f59e0b',
  '#ec4899',
];

type Status = 'loading' | 'ready' | 'error';

export function WryxStudio() {
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [docW, setDocW] = useState(800);
  const [docH, setDocH] = useState(600);
  const [layers, setLayers] = useState<LayerMeta[]>([]);
  const [active, setActive] = useState(0);
  const [adjust, setAdjust] = useState<number[]>(ADJUST_NEUTRAL);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [histogram, setHistogram] = useState<number[]>(() => new Array(64).fill(0));
  const [tool, setTool] = useState<StudioTool>('brush');
  const [color, setColor] = useState('#7c3aed');
  const [size, setSize] = useState(24);
  const [fontSize, setFontSize] = useState(48);
  const [textValue, setTextValue] = useState('WryxStudio');
  const [zoom, setZoom] = useState(1);
  const [hint, setHint] = useState('Starting WryxStudio core…');

  const exRef = useRef<StudioExports | null>(null);
  const mainRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);
  const imageRef = useRef<ImageData | null>(null);
  const draggingRef = useRef(false);
  const flashTimer = useRef<number>(0);

  const flash = useCallback((message: string) => {
    setHint(message);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setHint('Ready.'), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  /** Copy the Rust composite buffer onto the visible canvas. */
  const paint = useCallback(() => {
    const ex = exRef.current;
    const canvas = mainRef.current;
    const image = imageRef.current;
    if (!ex || !canvas || !image) return;
    const ptr = ex.comp_ptr();
    const len = ex.comp_len();
    const bytes = new Uint8Array(ex.memory.buffer, ptr, len);
    image.data.set(bytes.subarray(0, image.data.length));
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.putImageData(image, 0, 0);
  }, []);

  /** Re-read Rust metadata and repaint; optionally refresh the histogram. */
  const syncAll = useCallback(
    (withHistogram = true) => {
      const ex = exRef.current;
      if (!ex) return;
      const count = ex.layer_count();
      const metas: LayerMeta[] = [];
      for (let i = 0; i < count; i += 1) {
        metas.push({
          name: readLayerName(ex, i),
          visible: ex.layer_visible(i) === 1,
          opacity: ex.layer_opacity(i),
          blend: ex.layer_blend(i),
        });
      }
      setLayers(metas);
      setActive(ex.active_layer());
      setAdjust(ADJUST_SLIDERS.map((slider) => ex.adjust_get(slider.index)));
      setCanUndo(ex.can_undo() === 1);
      setCanRedo(ex.can_redo() === 1);
      paint();
      if (withHistogram) setHistogram(readHistogram(ex));
    },
    [paint]
  );

  // Load the Rust/WASM core once.
  useEffect(() => {
    let cancelled = false;
    loadStudioWasm()
      .then((ex) => {
        if (cancelled) return;
        exRef.current = ex;
        const w = ex.doc_width();
        const h = ex.doc_height();
        setDocW(w);
        setDocH(h);
        imageRef.current = new ImageData(w, h);
        const canvas = mainRef.current;
        if (canvas) {
          canvas.width = w;
          canvas.height = h;
        }
        const rgb = hexToRgb('#7c3aed');
        ex.set_color(rgb.r, rgb.g, rgb.b, 255);
        ex.set_size(24);
        ex.set_font_size(48);
        passToScratch(ex, 'WryxStudio', 'set_text_from_scratch');
        ex.set_tool(TOOL_IDS.brush);
        setStatus('ready');
        setHint('Ready. Pick a tool and draw on the canvas.');
        syncAll();
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [syncAll]);

  const fitZoom = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const scale = Math.min(
      (viewport.clientWidth - 48) / docW,
      (viewport.clientHeight - 48) / docH
    );
    setZoom(Math.max(0.15, Math.min(3, Number(scale.toFixed(2)))));
  }, [docW, docH]);

  useEffect(() => {
    if (status === 'ready') fitZoom();
  }, [status, fitZoom]);

  const selectTool = (next: StudioTool) => {
    setTool(next);
    exRef.current?.set_tool(TOOL_IDS[next]);
    flash(`Tool: ${TOOL_META.find((item) => item.id === next)?.label ?? next}`);
  };

  const chooseColor = (hex: string) => {
    setColor(hex);
    const rgb = hexToRgb(hex);
    exRef.current?.set_color(rgb.r, rgb.g, rgb.b, 255);
  };

  const changeSize = (value: number) => {
    setSize(value);
    exRef.current?.set_size(value);
  };

  const changeFontSize = (value: number) => {
    setFontSize(value);
    exRef.current?.set_font_size(value);
  };

  const changeText = (value: string) => {
    setTextValue(value);
    const ex = exRef.current;
    if (ex) passToScratch(ex, value, 'set_text_from_scratch');
  };

  const toDoc = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * docW,
      y: ((event.clientY - rect.top) / rect.height) * docH,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const ex = exRef.current;
    if (!ex || event.button !== 0) return;
    const { x, y } = toDoc(event);
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    ex.pointer_down(x, y);

    if (tool === 'eyedropper') {
      const picked = rgbToHex(ex.color_rgb());
      setColor(picked);
      flash(`Picked ${picked}`);
      paint();
      return;
    }
    if (tool === 'fill') {
      syncAll();
      flash('Filled region on active layer');
      return;
    }
    if (tool === 'text') {
      syncAll();
      flash('Placed text on active layer');
      return;
    }
    paint();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const ex = exRef.current;
    if (!ex || !draggingRef.current) return;
    const { x, y } = toDoc(event);
    ex.pointer_move(x, y);
    paint();
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const ex = exRef.current;
    if (!ex) return;
    const { x, y } = toDoc(event);
    if (draggingRef.current) {
      ex.pointer_up(x, y);
      draggingRef.current = false;
    }
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already be gone.
    }
    syncAll();
  };

  const pickLayer = (index: number) => {
    const ex = exRef.current;
    if (!ex) return;
    ex.set_active_layer(index);
    syncAll(false);
  };

  const renameLayer = (name: string) => {
    const ex = exRef.current;
    if (!ex) return;
    passToScratch(ex, name, 'rename_from_scratch');
    syncAll(false);
  };

  const setLayerOpacity = (index: number, value: number) => {
    const ex = exRef.current;
    if (!ex) return;
    ex.layer_set_opacity(index, value);
    syncAll(false);
  };

  const setLayerBlend = (index: number, mode: number) => {
    const ex = exRef.current;
    if (!ex) return;
    ex.layer_set_blend(index, mode);
    syncAll(false);
  };

  const runAction = (action: (ex: StudioExports) => void, message?: string) => {
    const ex = exRef.current;
    if (!ex) return;
    action(ex);
    syncAll();
    if (message) flash(message);
  };

  const exportPng = () => {
    const ex = exRef.current;
    if (!ex) return;
    const len = ex.export_png();
    const ptr = ex.png_ptr();
    const bytes = new Uint8Array(ex.memory.buffer, ptr, len).slice();
    const blob = new Blob([bytes], { type: 'image/png' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wryxstudio-${Date.now()}.png`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    syncAll();
    flash('Exported PNG from the Rust encoder');
  };

  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const ex = exRef.current;
    if (!ex) return;
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const surface = document.createElement('canvas');
        surface.width = docW;
        surface.height = docH;
        const ctx = surface.getContext('2d');
        if (!ctx) return;
        const scale = Math.min(docW / image.width, docH / image.height, 1);
        const w = image.width * scale;
        const h = image.height * scale;
        ctx.drawImage(image, (docW - w) / 2, (docH - h) / 2, w, h);
        const pixels = ctx.getImageData(0, 0, docW, docH).data;
        const ptr = ex.import_ptr();
        const view = new Uint8Array(ex.memory.buffer, ptr, pixels.length);
        view.set(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength));
        ex.import_commit();
        syncAll();
        flash(`Imported ${file.name}`);
      };
      image.onerror = () => flash('Could not read that image');
      image.src = String(reader.result);
    };
    reader.onerror = () => flash('Could not read that file');
    reader.readAsDataURL(file);
  };

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const ex = exRef.current;
      if (!ex) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          runAction((engine) => engine.redo(), 'Redo');
        } else {
          runAction((engine) => engine.undo(), 'Undo');
        }
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        runAction((engine) => engine.redo(), 'Redo');
        return;
      }
      if (mod && key === 's') {
        event.preventDefault();
        exportPng();
        return;
      }
      if (mod) return;
      const mapped = KEY_TO_TOOL[key];
      if (mapped) {
        event.preventDefault();
        selectTool(mapped);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const activeLayer = layers[active] ?? null;
  const topFirst = useMemo(
    () => layers.map((layer, index) => ({ layer, index })).reverse(),
    [layers]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-dark-surface-container-lowest text-dark-on-surface">
      {/* Top bar */}
      <header className="flex items-center gap-gutter-sm px-gutter-md py-1.5 bg-dark-surface-container border-b border-dark-outline-variant/40 flex-wrap">
        <div className="flex items-center gap-gutter-xs pr-gutter-sm">
          <span className="w-7 h-7 rounded-lg bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center">
            <Icon name="palette" size={16} filled />
          </span>
          <div className="flex flex-col leading-tight">
            <span className="font-headline text-title-md">WryxStudio</span>
            <span className="font-mono text-mono-sm text-dark-on-surface-variant">
              Rust · WASM core · {docW}×{docH}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => runAction((engine) => engine.undo(), 'Undo')}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high disabled:opacity-35"
          >
            <Icon name="undo" size={18} />
          </button>
          <button
            type="button"
            onClick={() => runAction((engine) => engine.redo(), 'Redo')}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high disabled:opacity-35"
          >
            <Icon name="redo" size={18} />
          </button>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-gutter-xs flex-wrap">
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="h-8 px-gutter-sm rounded-lg bg-dark-surface-container-high text-dark-on-surface font-label text-label-sm flex items-center gap-1 hover:bg-dark-surface-container-highest"
          >
            <Icon name="upload_file" size={16} />
            Import
          </button>
          <input
            ref={importRef}
            type="file"
            accept="image/*"
            onChange={handleImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={exportPng}
            className="h-8 px-gutter-sm rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm flex items-center gap-1"
          >
            <Icon name="download" size={16} />
            Export PNG
          </button>
          <button
            type="button"
            onClick={() => runAction((engine) => engine.new_doc(), 'New empty document')}
            title="New blank document"
            className="h-8 px-gutter-sm rounded-lg bg-dark-surface-container-high text-dark-on-surface-variant font-label text-label-sm flex items-center gap-1 hover:bg-dark-surface-container-highest"
          >
            <Icon name="note_add" size={16} />
            New
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 min-h-0 flex">
        {/* Tool rail */}
        <nav
          aria-label="Tools"
          className="w-[54px] shrink-0 flex flex-col items-center gap-1 py-gutter-sm bg-dark-surface-container border-r border-dark-outline-variant/40 overflow-y-auto"
        >
          {TOOL_META.map((item) => {
            const selected = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTool(item.id)}
                title={`${item.label} (${item.key})`}
                aria-label={`${item.label} (${item.key})`}
                aria-pressed={selected}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                  selected
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'text-dark-on-surface-variant hover:bg-dark-surface-container-high'
                }`}
              >
                <Icon name={item.icon} size={19} filled={selected} />
              </button>
            );
          })}
        </nav>

        {/* Canvas workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Tool options bar */}
          <div className="flex items-center gap-gutter-md px-gutter-md py-1.5 bg-dark-surface-container flex-wrap min-h-[46px]">
            {tool === 'text' ? (
              <>
                <input
                  type="text"
                  value={textValue}
                  onChange={(event) => changeText(event.target.value)}
                  placeholder="Type text, then click the canvas"
                  className="h-8 min-w-[200px] flex-1 max-w-[320px] px-gutter-sm rounded-lg bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-body text-body-sm text-dark-on-surface outline-none focus:border-dark-primary"
                />
                <label className="flex items-center gap-gutter-sm font-label text-label-sm text-dark-on-surface-variant">
                  Size {fontSize}px
                  <input
                    type="range"
                    min={8}
                    max={200}
                    step={1}
                    value={fontSize}
                    onChange={(event) => changeFontSize(Number(event.target.value))}
                    className="w-28 accent-dark-primary"
                  />
                </label>
              </>
            ) : tool === 'eyedropper' || tool === 'fill' ? (
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                {tool === 'eyedropper'
                  ? 'Click the canvas to pick a colour from the composite image.'
                  : 'Click a region to fill it on the active layer.'}
              </span>
            ) : (
              <>
                {tool !== 'move' && (
                  <label className="flex items-center gap-gutter-sm font-label text-label-sm text-dark-on-surface-variant">
                    Size {size}px
                    <input
                      type="range"
                      min={1}
                      max={160}
                      step={1}
                      value={size}
                      onChange={(event) => changeSize(Number(event.target.value))}
                      className="w-28 accent-dark-primary"
                    />
                  </label>
                )}
                {tool === 'move' && (
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    Drag to move the pixels of the active layer.
                  </span>
                )}
                <div className="flex items-center gap-1">
                  {SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => chooseColor(swatch)}
                      title={`Use ${swatch}`}
                      aria-label={`Use ${swatch}`}
                      style={{ backgroundColor: swatch }}
                      className={`w-5 h-5 rounded-full border ${
                        color.toLowerCase() === swatch
                          ? 'border-dark-primary ring-2 ring-dark-primary'
                          : 'border-dark-outline-variant/60'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={color}
                    onChange={(event) => chooseColor(event.target.value)}
                    aria-label="Custom colour"
                    title="Custom colour"
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0 p-0"
                  />
                </div>
              </>
            )}

            <div className="flex-1" />

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setZoom((value) => Math.max(0.15, Number((value - 0.15).toFixed(2))))
                }
                title="Zoom out"
                className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high"
              >
                <Icon name="zoom_out" size={17} />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset zoom"
                className="font-mono text-mono-sm text-dark-on-surface-variant min-w-[48px] text-center"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoom((value) => Math.min(4, Number((value + 0.15).toFixed(2))))
                }
                title="Zoom in"
                className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high"
              >
                <Icon name="zoom_in" size={17} />
              </button>
              <button
                type="button"
                onClick={fitZoom}
                title="Fit to view"
                className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high"
              >
                <Icon name="fit_screen" size={17} />
              </button>
            </div>
          </div>

          {/* Viewport */}
          <div
            ref={viewportRef}
            className="relative flex-1 min-h-0 overflow-auto flex items-center justify-center p-gutter-xl"
            style={{
              backgroundColor: '#090d1f',
              backgroundImage:
                'radial-gradient(circle, rgba(149,141,161,0.18) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          >
            <canvas
              ref={mainRef}
              width={docW}
              height={docH}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                width: docW * zoom,
                height: docH * zoom,
                touchAction: 'none',
                cursor:
                  tool === 'eyedropper'
                    ? 'crosshair'
                    : tool === 'move'
                    ? 'move'
                    : 'crosshair',
              }}
              className="rounded-md shadow-2xl ring-1 ring-dark-outline-variant/40 shrink-0"
            />

            {status !== 'ready' && (
              <div className="absolute inset-0 flex items-center justify-center bg-dark-surface-container-lowest/85">
                <div className="flex flex-col items-center gap-gutter-sm max-w-sm text-center p-gutter-lg rounded-2xl bg-dark-surface-container-high clay-panel">
                  {status === 'loading' ? (
                    <>
                      <span className="animate-spin rounded-full h-7 w-7 border-b-2 border-dark-primary" />
                      <span className="font-label text-label-md text-dark-on-surface-variant">
                        Loading WryxStudio Rust core…
                      </span>
                    </>
                  ) : (
                    <>
                      <Icon name="error" size={24} className="text-dark-error" />
                      <span className="font-headline text-title-md text-dark-on-surface">
                        WryxStudio core did not load
                      </span>
                      <span className="font-body text-body-sm text-dark-on-surface-variant">
                        {error}
                      </span>
                      <span className="font-body text-body-sm text-dark-on-surface-variant">
                        Run <span className="font-mono">pnpm build:studio</span> to build
                        public/wryxstudio.wasm, then reload.
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Status bar */}
          <div className="flex items-center justify-between gap-gutter-md px-gutter-md py-1 bg-dark-surface-container border-t border-dark-outline-variant/40">
            <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
              {hint}
            </span>
            <span className="font-mono text-mono-sm text-dark-on-surface-variant shrink-0">
              {tool.toUpperCase()} · {layers.length} layer{layers.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {/* Right inspector */}
        <aside className="w-[286px] shrink-0 flex flex-col bg-dark-surface-container border-l border-dark-outline-variant/40 overflow-y-auto">
          {/* Layers */}
          <section className="p-gutter-md border-b border-dark-outline-variant/40">
            <div className="flex items-center justify-between mb-gutter-sm">
              <h3 className="font-label text-label-md text-dark-on-surface flex items-center gap-1">
                <Icon name="layers" size={16} />
                Layers
              </h3>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => runAction((engine) => engine.layer_add(), 'Added layer')}
                  title="Add layer"
                  aria-label="Add layer"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high"
                >
                  <Icon name="add" size={17} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction((engine) => engine.layer_duplicate(), 'Duplicated layer')
                  }
                  title="Duplicate layer"
                  aria-label="Duplicate layer"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high"
                >
                  <Icon name="content_copy" size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => runAction((engine) => engine.layer_shift(1), 'Moved layer up')}
                  title="Move layer up"
                  aria-label="Move layer up"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high"
                >
                  <Icon name="arrow_upward" size={15} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction((engine) => engine.layer_shift(-1), 'Moved layer down')
                  }
                  title="Move layer down"
                  aria-label="Move layer down"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high"
                >
                  <Icon name="arrow_downward" size={15} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction((engine) => engine.layer_merge_down(), 'Merged layer down')
                  }
                  title="Merge down"
                  aria-label="Merge down"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high"
                >
                  <Icon name="vertical_align_bottom" size={15} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction((engine) => engine.layer_delete(), 'Deleted layer')
                  }
                  title="Delete layer"
                  aria-label="Delete layer"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-dark-error hover:bg-dark-surface-container-high"
                >
                  <Icon name="delete" size={15} />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1 max-h-[210px] overflow-y-auto pr-0.5">
              {topFirst.map(({ layer, index }) => {
                const selected = index === active;
                return (
                  <div
                    key={index}
                    className={`flex items-center gap-1.5 px-1.5 py-1 rounded-lg border ${
                      selected
                        ? 'bg-dark-surface-container-high border-dark-primary/60'
                        : 'bg-dark-surface-container-low border-transparent hover:bg-dark-surface-container-high/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        runAction((engine) => engine.layer_toggle_visible(index))
                      }
                      title={layer.visible ? 'Hide layer' : 'Show layer'}
                      aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
                      className="w-6 h-6 rounded flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface shrink-0"
                    >
                      <Icon name={layer.visible ? 'visibility' : 'visibility_off'} size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => pickLayer(index)}
                      className="flex-1 min-w-0 text-left font-body text-body-sm truncate"
                    >
                      {layer.name}
                    </button>
                    <span className="font-mono text-mono-sm text-dark-outline shrink-0">
                      {Math.round(layer.opacity * 100)}
                    </span>
                  </div>
                );
              })}
            </div>

            {activeLayer && (
              <div className="flex flex-col gap-gutter-sm mt-gutter-sm">
                <input
                  type="text"
                  value={activeLayer.name}
                  onChange={(event) => renameLayer(event.target.value)}
                  aria-label="Layer name"
                  className="h-7 px-2 rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-body text-body-sm outline-none focus:border-dark-primary"
                />
                <label className="flex items-center gap-gutter-sm font-label text-label-sm text-dark-on-surface-variant">
                  Opacity
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={activeLayer.opacity}
                    onChange={(event) => setLayerOpacity(active, Number(event.target.value))}
                    className="flex-1 accent-dark-primary"
                  />
                  <span className="font-mono text-mono-sm w-8 text-right">
                    {Math.round(activeLayer.opacity * 100)}%
                  </span>
                </label>
                <label className="flex items-center gap-gutter-sm font-label text-label-sm text-dark-on-surface-variant">
                  Blend
                  <select
                    value={activeLayer.blend}
                    onChange={(event) => setLayerBlend(active, Number(event.target.value))}
                    className="flex-1 h-7 rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-body text-body-sm px-1 outline-none focus:border-dark-primary"
                  >
                    {BLEND_MODES.map((mode) => (
                      <option key={mode.value} value={mode.value}>
                        {mode.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      runAction((engine) => engine.layer_clear(), 'Cleared layer')
                    }
                    className="flex-1 h-7 rounded-md bg-dark-surface-container-high font-label text-label-sm text-dark-on-surface-variant hover:bg-dark-surface-container-highest flex items-center justify-center gap-1"
                  >
                    <Icon name="backspace" size={14} />
                    Clear
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Adjustments */}
          <section className="p-gutter-md border-b border-dark-outline-variant/40">
            <div className="flex items-center justify-between mb-gutter-sm">
              <h3 className="font-label text-label-md text-dark-on-surface flex items-center gap-1">
                <Icon name="tune" size={16} />
                Adjustments
              </h3>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => runAction((engine) => engine.adjust_reset(), 'Reset adjustments')}
                  title="Reset adjustments"
                  aria-label="Reset adjustments"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high"
                >
                  <Icon name="restart_alt" size={16} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction((engine) => engine.adjust_bake(), 'Baked adjustments into layer')
                  }
                  title="Bake adjustments into layer pixels"
                  aria-label="Bake adjustments into layer pixels"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-dark-secondary hover:bg-dark-surface-container-high"
                >
                  <Icon name="check" size={16} />
                </button>
              </div>
            </div>
            <p className="font-body text-body-sm text-dark-on-surface-variant mb-gutter-sm">
              Live, non-destructive filters on the active layer (Rust pixel pipeline).
            </p>
            <div className="flex flex-col gap-gutter-sm">
              {ADJUST_SLIDERS.map((slider) => (
                <label
                  key={slider.index}
                  className="flex flex-col gap-0.5 font-label text-label-sm text-dark-on-surface-variant"
                >
                  <span className="flex items-center justify-between">
                    <span>{slider.label}</span>
                    <span className="font-mono text-mono-sm text-dark-on-surface">
                      {Number((adjust[slider.index] ?? slider.neutral).toFixed(2))}
                      {slider.unit}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    step={slider.step}
                    value={adjust[slider.index] ?? slider.neutral}
                    disabled={!activeLayer}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      const ex = exRef.current;
                      if (!ex) return;
                      ex.adjust_set(slider.index, value);
                      setAdjust((prev) =>
                        prev.map((item, idx) => (idx === slider.index ? value : item))
                      );
                      paint();
                    }}
                    className="w-full accent-dark-primary"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Histogram */}
          <section className="p-gutter-md">
            <h3 className="font-label text-label-md text-dark-on-surface flex items-center gap-1 mb-gutter-sm">
              <Icon name="bar_chart" size={16} />
              Histogram
            </h3>
            <div
              className="h-20 rounded-lg bg-dark-surface-container-lowest border border-dark-outline-variant/40 flex items-end gap-px px-1.5 py-1.5"
              aria-label="Luminance histogram of the composite image"
            >
              {histogram.map((value, index) => (
                <div
                  key={index}
                  className="flex-1 bg-dark-secondary/80 rounded-t-[1px]"
                  style={{ height: `${Math.max(2, value * 100)}%` }}
                />
              ))}
            </div>
            <p className="mt-2 font-body text-body-sm text-dark-on-surface-variant">
              {layers.filter((layer) => layer.visible).length} visible of {layers.length}{' '}
              layers · {activeLayer ? `editing ${activeLayer.name}` : 'no layer'}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
