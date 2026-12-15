/**
 * Loader and helpers for the WryxStudio Rust/WASM core (wryxstudio/ crate).
 * The module exposes a plain C ABI; buffers stay in Rust linear memory.
 */

export interface StudioExports {
  memory: WebAssembly.Memory;
  doc_width(): number;
  doc_height(): number;
  comp_ptr(): number;
  comp_len(): number;
  hist_ptr(): number;
  hist_len(): number;
  hist_refresh(): void;
  layer_count(): number;
  active_layer(): number;
  set_active_layer(index: number): void;
  layer_add(): void;
  layer_duplicate(): void;
  layer_delete(): void;
  layer_shift(direction: number): void;
  layer_merge_down(): void;
  layer_clear(): void;
  layer_visible(index: number): number;
  layer_toggle_visible(index: number): void;
  layer_opacity(index: number): number;
  layer_set_opacity(index: number, value: number): void;
  layer_blend(index: number): number;
  layer_set_blend(index: number, mode: number): void;
  layer_name_to_scratch(index: number): number;
  scratch_ptr(): number;
  scratch_len(): number;
  rename_from_scratch(len: number): number;
  set_text_from_scratch(len: number): number;
  adjust_get(which: number): number;
  adjust_set(which: number, value: number): void;
  adjust_reset(): void;
  adjust_bake(): void;
  can_undo(): number;
  can_redo(): number;
  undo(): void;
  redo(): void;
  set_tool(tool: number): void;
  tool(): number;
  set_color(r: number, g: number, b: number, a: number): void;
  color_rgb(): number;
  set_size(size: number): void;
  size(): number;
  set_font_size(value: number): void;
  font_size(): number;
  pointer_down(x: number, y: number): void;
  pointer_move(x: number, y: number): void;
  pointer_up(x: number, y: number): void;
  export_png(): number;
  png_ptr(): number;
  import_ptr(): number;
  import_commit(): void;
  new_doc(): void;
}

export type StudioTool =
  | 'move'
  | 'brush'
  | 'eraser'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'fill'
  | 'eyedropper'
  | 'text';

export const TOOL_IDS: Record<StudioTool, number> = {
  move: 0,
  brush: 1,
  eraser: 2,
  rect: 3,
  ellipse: 4,
  line: 5,
  fill: 6,
  eyedropper: 7,
  text: 8,
};

export const TOOL_META: { id: StudioTool; icon: string; label: string; key: string }[] = [
  { id: 'move', icon: 'open_with', label: 'Move layer', key: 'V' },
  { id: 'brush', icon: 'brush', label: 'Brush', key: 'B' },
  { id: 'eraser', icon: 'cleaning_services', label: 'Eraser', key: 'E' },
  { id: 'rect', icon: 'crop_square', label: 'Rectangle', key: 'R' },
  { id: 'ellipse', icon: 'circle', label: 'Ellipse', key: 'O' },
  { id: 'line', icon: 'horizontal_rule', label: 'Line', key: 'L' },
  { id: 'fill', icon: 'format_color_fill', label: 'Fill', key: 'G' },
  { id: 'eyedropper', icon: 'colorize', label: 'Eyedropper', key: 'I' },
  { id: 'text', icon: 'title', label: 'Text', key: 'T' },
];

export const KEY_TO_TOOL: Record<string, StudioTool> = {
  v: 'move',
  b: 'brush',
  e: 'eraser',
  r: 'rect',
  o: 'ellipse',
  l: 'line',
  g: 'fill',
  i: 'eyedropper',
  t: 'text',
};

export const BLEND_MODES: { value: number; label: string }[] = [
  { value: 0, label: 'Normal' },
  { value: 1, label: 'Multiply' },
  { value: 2, label: 'Screen' },
  { value: 3, label: 'Overlay' },
  { value: 4, label: 'Darken' },
  { value: 5, label: 'Lighten' },
  { value: 6, label: 'Color dodge' },
  { value: 7, label: 'Color burn' },
  { value: 8, label: 'Hard light' },
  { value: 9, label: 'Soft light' },
  { value: 10, label: 'Difference' },
  { value: 11, label: 'Exclusion' },
];

export interface AdjustSlider {
  index: number;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  neutral: number;
}

export const ADJUST_SLIDERS: AdjustSlider[] = [
  { index: 0, label: 'Brightness', min: 0.2, max: 2, step: 0.01, unit: '×', neutral: 1 },
  { index: 1, label: 'Contrast', min: 0.2, max: 2, step: 0.01, unit: '×', neutral: 1 },
  { index: 2, label: 'Saturation', min: 0, max: 2, step: 0.01, unit: '×', neutral: 1 },
  { index: 3, label: 'Hue shift', min: -180, max: 180, step: 1, unit: '°', neutral: 0 },
  { index: 4, label: 'Blur', min: 0, max: 12, step: 0.1, unit: 'px', neutral: 0 },
  { index: 5, label: 'Grayscale', min: 0, max: 1, step: 0.01, unit: '', neutral: 0 },
  { index: 6, label: 'Sepia', min: 0, max: 1, step: 0.01, unit: '', neutral: 0 },
  { index: 7, label: 'Invert', min: 0, max: 1, step: 0.01, unit: '', neutral: 0 },
];

export const ADJUST_NEUTRAL = ADJUST_SLIDERS.map((slider) => slider.neutral);

export interface LayerMeta {
  name: string;
  visible: boolean;
  opacity: number;
  blend: number;
}

let modulePromise: Promise<StudioExports> | null = null;

export function loadStudioWasm(): Promise<StudioExports> {
  if (!modulePromise) {
    const url = `${import.meta.env.BASE_URL}wryxstudio.wasm`;
    modulePromise = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`WryxStudio core not found (${response.status} ${url})`);
        }
        return response.arrayBuffer();
      })
      .then((bytes) => WebAssembly.instantiate(bytes, {}))
      .then((result) => result.instance.exports as unknown as StudioExports);
  }
  return modulePromise;
}

/** Write bytes into Rust scratch memory, then run `fnName(len)`. */
export function passToScratch(
  ex: StudioExports,
  text: string,
  fnName: 'rename_from_scratch' | 'set_text_from_scratch'
): number {
  const bytes = new TextEncoder().encode(text);
  const ptr = ex.scratch_ptr();
  const view = new Uint8Array(ex.memory.buffer, ptr, bytes.length);
  view.set(bytes.subarray(0, Math.min(bytes.length, 4096)));
  return ex[fnName](Math.min(bytes.length, 4096));
}

export function readLayerName(ex: StudioExports, index: number): string {
  ex.layer_name_to_scratch(index);
  const len = ex.scratch_len();
  const ptr = ex.scratch_ptr();
  const bytes = new Uint8Array(ex.memory.buffer, ptr, len);
  return new TextDecoder().decode(bytes);
}

export function readHistogram(ex: StudioExports): number[] {
  ex.hist_refresh();
  const len = ex.hist_len();
  const ptr = ex.hist_ptr();
  const counts = new Uint32Array(ex.memory.buffer, ptr, len);
  let max = 1;
  for (const count of counts) if (count > max) max = count;
  return Array.from(counts, (count) => count / max);
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value)) return { r: 0, g: 0, b: 0 };
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export function rgbToHex(rgb: number): string {
  return `#${(rgb & 0xffffff).toString(16).padStart(6, '0')}`;
}
