//! WryxStudio engine: layers, tools, non-destructive adjustments, blend
//! modes, history and PNG export. Pure safe Rust, no external crates.

use crate::font;
use crate::png;

pub const DOC_W: usize = 800;
pub const DOC_H: usize = 600;
pub const HISTORY_LIMIT: usize = 18;
pub const SCRATCH_CAP: usize = 4096;

pub const TOOL_MOVE: u32 = 0;
pub const TOOL_BRUSH: u32 = 1;
pub const TOOL_ERASER: u32 = 2;
pub const TOOL_RECT: u32 = 3;
pub const TOOL_ELLIPSE: u32 = 4;
pub const TOOL_LINE: u32 = 5;
pub const TOOL_FILL: u32 = 6;
pub const TOOL_EYEDROP: u32 = 7;
pub const TOOL_TEXT: u32 = 8;

#[derive(Clone, Copy)]
pub struct Adjustments {
    pub brightness: f32,
    pub contrast: f32,
    pub saturation: f32,
    pub hue: f32,
    pub blur: f32,
    pub grayscale: f32,
    pub sepia: f32,
    pub invert: f32,
}

impl Default for Adjustments {
    fn default() -> Self {
        Self {
            brightness: 1.0,
            contrast: 1.0,
            saturation: 1.0,
            hue: 0.0,
            blur: 0.0,
            grayscale: 0.0,
            sepia: 0.0,
            invert: 0.0,
        }
    }
}

impl Adjustments {
    pub fn is_neutral(&self) -> bool {
        self.brightness == 1.0
            && self.contrast == 1.0
            && self.saturation == 1.0
            && self.hue == 0.0
            && self.blur == 0.0
            && self.grayscale == 0.0
            && self.sepia == 0.0
            && self.invert == 0.0
    }

    pub fn get(&self, which: u32) -> f32 {
        match which {
            0 => self.brightness,
            1 => self.contrast,
            2 => self.saturation,
            3 => self.hue,
            4 => self.blur,
            5 => self.grayscale,
            6 => self.sepia,
            _ => self.invert,
        }
    }

    pub fn set(&mut self, which: u32, value: f32) {
        match which {
            0 => self.brightness = value,
            1 => self.contrast = value,
            2 => self.saturation = value,
            3 => self.hue = value,
            4 => self.blur = value,
            5 => self.grayscale = value,
            6 => self.sepia = value,
            _ => self.invert = value,
        }
    }
}

#[derive(Clone)]
pub struct Layer {
    pub name: String,
    pub pixels: Vec<u8>,
    pub visible: bool,
    pub opacity: f32,
    pub blend: u32,
    pub adj: Adjustments,
}

impl Layer {
    fn new(name: String, pixels: Vec<u8>) -> Self {
        Self {
            name,
            pixels,
            visible: true,
            opacity: 1.0,
            blend: 0,
            adj: Adjustments::default(),
        }
    }
}

#[derive(Clone)]
struct Snapshot {
    active: usize,
    layers: Vec<Layer>,
}

struct Drag {
    tool: u32,
    start_x: f32,
    start_y: f32,
    last_x: f32,
    last_y: f32,
    base: Option<Vec<u8>>,
    changed: bool,
}

pub struct Studio {
    pub width: usize,
    pub height: usize,
    pub layers: Vec<Layer>,
    pub active: usize,
    pub comp: Vec<u8>,
    pub hist: Vec<u32>,
    dirty: bool,
    undo_stack: Vec<Snapshot>,
    redo_stack: Vec<Snapshot>,
    pub tool: u32,
    pub color: [u8; 4],
    pub size: f32,
    pub font_size: f32,
    pub text: String,
    pub scratch: Vec<u8>,
    pub scratch_len: usize,
    pub import_buf: Vec<u8>,
    pub png_buf: Vec<u8>,
    drag: Option<Drag>,
    seq: u32,
}

fn white_canvas() -> Vec<u8> {
    let mut pixels = vec![255u8; DOC_W * DOC_H * 4];
    // Alpha is already 255 from vec![255].
    pixels[3] = 255;
    pixels
}

fn transparent_canvas() -> Vec<u8> {
    vec![0u8; DOC_W * DOC_H * 4]
}

impl Studio {
    pub fn new() -> Self {
        let mut scratch = Vec::with_capacity(SCRATCH_CAP);
        scratch.resize(SCRATCH_CAP, 0);
        Self {
            width: DOC_W,
            height: DOC_H,
            layers: vec![Layer::new("Background".to_string(), white_canvas())],
            active: 0,
            comp: vec![0u8; DOC_W * DOC_H * 4],
            hist: vec![0u32; 64],
            dirty: true,
            undo_stack: Vec::new(),
            redo_stack: Vec::new(),
            tool: TOOL_BRUSH,
            color: [124, 58, 237, 255],
            size: 24.0,
            font_size: 48.0,
            text: "WryxStudio".to_string(),
            scratch,
            scratch_len: 0,
            import_buf: vec![0u8; DOC_W * DOC_H * 4],
            png_buf: Vec::new(),
            drag: None,
            seq: 1,
        }
    }

    fn push_history(&mut self) {
        self.undo_stack.push(Snapshot {
            active: self.active,
            layers: self.layers.clone(),
        });
        if self.undo_stack.len() > HISTORY_LIMIT {
            self.undo_stack.remove(0);
        }
        self.redo_stack.clear();
    }

    fn restore(&mut self, snapshot: Snapshot) {
        self.active = snapshot.active.min(snapshot.layers.len().saturating_sub(1));
        self.layers = snapshot.layers;
        self.dirty = true;
    }

    pub fn can_undo(&self) -> bool {
        !self.undo_stack.is_empty()
    }

    pub fn can_redo(&self) -> bool {
        !self.redo_stack.is_empty()
    }

    pub fn undo(&mut self) {
        let Some(snapshot) = self.undo_stack.pop() else {
            return;
        };
        let current = Snapshot {
            active: self.active,
            layers: self.layers.clone(),
        };
        self.redo_stack.push(current);
        self.restore(snapshot);
    }

    pub fn redo(&mut self) {
        let Some(snapshot) = self.redo_stack.pop() else {
            return;
        };
        let current = Snapshot {
            active: self.active,
            layers: self.layers.clone(),
        };
        self.undo_stack.push(current);
        self.restore(snapshot);
    }

    fn mark_dirty(&mut self) {
        self.dirty = true;
    }

    pub fn active_layer(&self) -> Option<&Layer> {
        self.layers.get(self.active)
    }

    fn active_layer_mut(&mut self) -> Option<&mut Layer> {
        let index = self.active;
        self.layers.get_mut(index)
    }

    pub fn ensure_comp(&mut self) {
        if self.dirty {
            self.comp = composite(self);
            self.dirty = false;
        }
    }

    pub fn refresh_histogram(&mut self) {
        self.ensure_comp();
        let mut counts = [0u32; 64];
        let px = &self.comp;
        let mut i = 0;
        while i + 3 < px.len() {
            let luma = (0.2126 * px[i] as f32 + 0.7152 * px[i + 1] as f32 + 0.0722 * px[i + 2] as f32) / 255.0;
            let bin = (luma * 64.0).floor().clamp(0.0, 63.0) as usize;
            counts[bin] += 1;
            i += 4;
        }
        self.hist = counts.to_vec();
    }

    pub fn export_png(&mut self) -> u32 {
        self.ensure_comp();
        self.png_buf = png::encode_png(self.width as u32, self.height as u32, &self.comp);
        self.png_buf.len() as u32
    }

    pub fn new_document(&mut self) {
        self.layers = vec![Layer::new("Background".to_string(), white_canvas())];
        self.active = 0;
        self.undo_stack.clear();
        self.redo_stack.clear();
        self.drag = None;
        self.dirty = true;
    }

    pub fn add_layer(&mut self) {
        self.push_history();
        self.seq += 1;
        let layer = Layer::new(format!("Layer {}", self.layers.len() + 1), transparent_canvas());
        let insert = (self.active + 1).min(self.layers.len());
        self.layers.insert(insert, layer);
        self.active = insert;
        self.mark_dirty();
    }

    pub fn duplicate_layer(&mut self) {
        let Some(source) = self.active_layer().cloned() else {
            return;
        };
        self.push_history();
        let mut copy = source;
        copy.name = format!("{} copy", copy.name);
        let insert = (self.active + 1).min(self.layers.len());
        self.layers.insert(insert, copy);
        self.active = insert;
        self.mark_dirty();
    }

    pub fn delete_layer(&mut self) {
        if self.layers.len() <= 1 {
            return;
        }
        self.push_history();
        self.layers.remove(self.active);
        if self.active >= self.layers.len() {
            self.active = self.layers.len() - 1;
        }
        self.mark_dirty();
    }

    pub fn shift_layer(&mut self, direction: i32) {
        let target = self.active as i32 + direction;
        if target < 0 || target >= self.layers.len() as i32 {
            return;
        }
        self.push_history();
        let target = target as usize;
        self.layers.swap(self.active, target);
        self.active = target;
        self.mark_dirty();
    }

    pub fn merge_down(&mut self) {
        if self.active == 0 {
            return;
        }
        self.push_history();
        let top = self.layers[self.active].clone();
        let adjusted = adjust_layer(&top);
        let below = &mut self.layers[self.active - 1];
        blend_over(&mut below.pixels, &adjusted, top.opacity.clamp(0.0, 1.0), top.blend);
        self.layers.remove(self.active);
        self.active -= 1;
        self.mark_dirty();
    }

    pub fn clear_active(&mut self) {
        if self.active_layer().is_none() {
            return;
        }
        self.push_history();
        if let Some(layer) = self.active_layer_mut() {
            layer.pixels.fill(0);
        }
        self.mark_dirty();
    }

    pub fn toggle_visible(&mut self, index: usize) {
        if let Some(layer) = self.layers.get_mut(index) {
            layer.visible = !layer.visible;
            self.mark_dirty();
        }
    }

    pub fn set_opacity(&mut self, index: usize, value: f32) {
        if let Some(layer) = self.layers.get_mut(index) {
            layer.opacity = value.clamp(0.0, 1.0);
            self.mark_dirty();
        }
    }

    pub fn set_blend(&mut self, index: usize, mode: u32) {
        if let Some(layer) = self.layers.get_mut(index) {
            layer.blend = mode.min(11);
            self.mark_dirty();
        }
    }

    pub fn adjust_set(&mut self, which: u32, value: f32) {
        if let Some(layer) = self.active_layer_mut() {
            layer.adj.set(which, value);
            self.mark_dirty();
        }
    }

    pub fn adjust_reset(&mut self) {
        if let Some(layer) = self.active_layer_mut() {
            layer.adj = Adjustments::default();
            self.mark_dirty();
        }
    }

    pub fn adjust_bake(&mut self) {
        let Some(layer) = self.active_layer().cloned() else {
            return;
        };
        if layer.adj.is_neutral() {
            return;
        }
        self.push_history();
        let baked = adjust_layer(&layer);
        if let Some(target) = self.active_layer_mut() {
            target.pixels = baked;
            target.adj = Adjustments::default();
        }
        self.mark_dirty();
    }

    pub fn rename_active(&mut self, name: String) {
        if let Some(layer) = self.active_layer_mut() {
            if !name.is_empty() {
                layer.name = name;
            }
        }
    }

    pub fn set_text(&mut self, text: String) {
        self.text = text;
    }

    pub fn import_commit(&mut self) {
        self.push_history();
        let pixels = self.import_buf.clone();
        let layer = Layer::new("Imported".to_string(), pixels);
        let insert = (self.active + 1).min(self.layers.len());
        self.layers.insert(insert, layer);
        self.active = insert;
        self.mark_dirty();
    }

    // ---- pointer tools ----

    pub fn pointer_down(&mut self, x: f32, y: f32) {
        match self.tool {
            TOOL_EYEDROP => {
                self.ensure_comp();
                let px = x.floor() as i32;
                let py = y.floor() as i32;
                if px >= 0 && py >= 0 && (px as usize) < self.width && (py as usize) < self.height {
                    let idx = ((py as usize) * self.width + px as usize) * 4;
                    self.color = [
                        self.comp[idx],
                        self.comp[idx + 1],
                        self.comp[idx + 2],
                        255,
                    ];
                }
            }
            TOOL_FILL => {
                let color = self.color;
                self.push_history();
                let width = self.width;
                let height = self.height;
                if let Some(layer) = self.active_layer_mut() {
                    flood_fill(&mut layer.pixels, width, height, x, y, color, 36.0);
                }
                self.mark_dirty();
            }
            TOOL_TEXT => {
                let color = self.color;
                let text = self.text.clone();
                let font_size = self.font_size;
                if text.trim().is_empty() {
                    return;
                }
                self.push_history();
                let width = self.width;
                let height = self.height;
                if let Some(layer) = self.active_layer_mut() {
                    draw_text(&mut layer.pixels, width, height, &text, x, y, font_size, color);
                }
                self.mark_dirty();
            }
            TOOL_BRUSH | TOOL_ERASER => {
                self.push_history();
                let color = self.color;
                let size = self.size;
                let erase = self.tool == TOOL_ERASER;
                let width = self.width;
                let height = self.height;
                if let Some(layer) = self.active_layer_mut() {
                    draw_dab(&mut layer.pixels, width, height, x, y, (size / 2.0).max(0.5), color, erase);
                }
                self.drag = Some(Drag {
                    tool: self.tool,
                    start_x: x,
                    start_y: y,
                    last_x: x,
                    last_y: y,
                    base: None,
                    changed: true,
                });
                self.mark_dirty();
            }
            TOOL_MOVE => {
                let Some(base) = self.active_layer().map(|layer| layer.pixels.clone()) else {
                    return;
                };
                self.push_history();
                self.drag = Some(Drag {
                    tool: TOOL_MOVE,
                    start_x: x,
                    start_y: y,
                    last_x: x,
                    last_y: y,
                    base: Some(base),
                    changed: false,
                });
            }
            _ => {
                // Shapes
                if self.active_layer().is_none() {
                    return;
                }
                self.push_history();
                self.drag = Some(Drag {
                    tool: self.tool,
                    start_x: x,
                    start_y: y,
                    last_x: x,
                    last_y: y,
                    base: None,
                    changed: false,
                });
            }
        }
    }

    pub fn pointer_move(&mut self, x: f32, y: f32) {
        let Some(drag) = self.drag.as_ref() else {
            return;
        };
        let drag_tool = drag.tool;
        let start_x = drag.start_x;
        let start_y = drag.start_y;
        let last_x = drag.last_x;
        let last_y = drag.last_y;

        match drag_tool {
            TOOL_BRUSH | TOOL_ERASER => {
                let color = self.color;
                let size = self.size;
                let erase = drag_tool == TOOL_ERASER;
                let width = self.width;
                let height = self.height;
                if let Some(layer) = self.active_layer_mut() {
                    draw_segment(&mut layer.pixels, width, height, last_x, last_y, x, y, size, color, erase);
                }
                if let Some(drag) = self.drag.as_mut() {
                    drag.last_x = x;
                    drag.last_y = y;
                    drag.changed = true;
                }
                self.mark_dirty();
            }
            TOOL_MOVE => {
                let dx = (x - start_x).round() as i32;
                let dy = (y - start_y).round() as i32;
                let base = self.drag.as_ref().and_then(|drag| drag.base.as_ref());
                if let Some(base) = base {
                    let base = base.clone();
                    let width = self.width;
                    let height = self.height;
                    if let Some(layer) = self.active_layer_mut() {
                        shift_pixels(&base, &mut layer.pixels, width, height, dx, dy);
                    }
                }
                if let Some(drag) = self.drag.as_mut() {
                    drag.last_x = x;
                    drag.last_y = y;
                    drag.changed = drag.changed || dx != 0 || dy != 0;
                }
                self.mark_dirty();
            }
            _ => {
                if let Some(drag) = self.drag.as_mut() {
                    drag.last_x = x;
                    drag.last_y = y;
                    drag.changed = (x - start_x).abs() > 0.5 || (y - start_y).abs() > 0.5;
                }
                self.mark_dirty();
            }
        }
    }

    pub fn pointer_up(&mut self, x: f32, y: f32) {
        if self.drag.is_none() {
            return;
        }
        self.pointer_move(x, y);
        let Some(drag) = self.drag.take() else {
            return;
        };
        if matches!(drag.tool, TOOL_RECT | TOOL_ELLIPSE | TOOL_LINE) && drag.changed {
            let color = self.color;
            let size = self.size;
            let width = self.width;
            let height = self.height;
            let tool = drag.tool;
            if let Some(layer) = self.active_layer_mut() {
                draw_shape(&mut layer.pixels, width, height, tool, drag.start_x, drag.start_y, x, y, size, color);
            }
        }
        if !drag.changed {
            // Drop the empty history entry opened on pointer down.
            self.undo_stack.pop();
        }
        self.mark_dirty();
    }

    pub fn scratch_write(&mut self, bytes: &[u8]) {
        let len = bytes.len().min(self.scratch.len());
        self.scratch[..len].copy_from_slice(&bytes[..len]);
        self.scratch_len = len;
    }

    pub fn scratch_string(&self, len: usize) -> String {
        let len = len.min(self.scratch.len());
        String::from_utf8_lossy(&self.scratch[..len]).to_string()
    }
}

// ---- pixel math ----

fn clamp01(value: f32) -> f32 {
    if value < 0.0 {
        0.0
    } else if value > 1.0 {
        1.0
    } else {
        value
    }
}

fn blend_channel(mode: u32, s: f32, d: f32) -> f32 {
    match mode {
        1 => s * d,
        2 => s + d - s * d,
        3 => {
            if d < 0.5 {
                2.0 * s * d
            } else {
                1.0 - 2.0 * (1.0 - s) * (1.0 - d)
            }
        }
        4 => s.min(d),
        5 => s.max(d),
        6 => {
            if d <= 0.0 {
                0.0
            } else {
                (d / (1.0 - s)).min(1.0)
            }
        }
        7 => {
            if d >= 1.0 {
                1.0
            } else {
                1.0 - ((1.0 - d) / s.max(0.0001)).min(1.0)
            }
        }
        8 => {
            if s < 0.5 {
                2.0 * s * d
            } else {
                1.0 - 2.0 * (1.0 - s) * (1.0 - d)
            }
        }
        9 => {
            // soft-light
            if s <= 0.5 {
                d - (1.0 - 2.0 * s) * d * (1.0 - d)
            } else {
                let dd = if d <= 0.25 {
                    ((16.0 * d - 12.0) * d + 4.0) * d
                } else {
                    d.sqrt()
                };
                d + (2.0 * s - 1.0) * (dd - d)
            }
        }
        10 => (s - d).abs(),
        11 => s + d - 2.0 * s * d,
        _ => s,
    }
}

fn adjust_layer(layer: &Layer) -> Vec<u8> {
    let adj = &layer.adj;
    if adj.is_neutral() {
        return layer.pixels.clone();
    }
    let mut out = layer.pixels.clone();
    let n = out.len() / 4;

    // 1. colour matrix steps: brightness, contrast, saturation, hue
    let do_matrix = adj.brightness != 1.0
        || adj.contrast != 1.0
        || adj.saturation != 1.0
        || adj.hue != 0.0;
    if do_matrix {
        let hue_rad = adj.hue.to_radians();
        let hc = hue_rad.cos();
        let hs = hue_rad.sin();
        let hue_mat = [
            [0.213 + hc * 0.787 - hs * 0.213, 0.715 - hc * 0.715 - hs * 0.715, 0.072 - hc * 0.072 + hs * 0.928],
            [0.213 - hc * 0.213 + hs * 0.143, 0.715 + hc * 0.285 + hs * 0.140, 0.072 - hc * 0.072 - hs * 0.283],
            [0.213 - hc * 0.213 - hs * 0.787, 0.715 - hc * 0.715 + hs * 0.715, 0.072 + hc * 0.928 + hs * 0.072],
        ];
        let s = adj.saturation;
        let sat_mat = [
            [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
            [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
            [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s],
        ];
        for i in 0..n {
            let p = i * 4;
            let mut r = out[p] as f32 / 255.0;
            let mut g = out[p + 1] as f32 / 255.0;
            let mut b = out[p + 2] as f32 / 255.0;

            r = (r * adj.brightness - 0.5) * adj.contrast + 0.5;
            g = (g * adj.brightness - 0.5) * adj.contrast + 0.5;
            b = (b * adj.brightness - 0.5) * adj.contrast + 0.5;

            let sr = sat_mat[0][0] * r + sat_mat[0][1] * g + sat_mat[0][2] * b;
            let sg = sat_mat[1][0] * r + sat_mat[1][1] * g + sat_mat[1][2] * b;
            let sb = sat_mat[2][0] * r + sat_mat[2][1] * g + sat_mat[2][2] * b;

            let hr = hue_mat[0][0] * sr + hue_mat[0][1] * sg + hue_mat[0][2] * sb;
            let hg = hue_mat[1][0] * sr + hue_mat[1][1] * sg + hue_mat[1][2] * sb;
            let hb = hue_mat[2][0] * sr + hue_mat[2][1] * sg + hue_mat[2][2] * sb;

            out[p] = (clamp01(hr) * 255.0).round() as u8;
            out[p + 1] = (clamp01(hg) * 255.0).round() as u8;
            out[p + 2] = (clamp01(hb) * 255.0).round() as u8;
        }
    }

    // 2. blur (box blur, radius in pixels)
    if adj.blur > 0.0 {
        let radius = adj.blur.round().clamp(1.0, 12.0) as i32;
        box_blur(&mut out, DOC_W, radius);
    }

    // 3. grayscale, sepia, invert
    let do_steps = adj.grayscale > 0.0 || adj.sepia > 0.0 || adj.invert > 0.0;
    if do_steps {
        for i in 0..n {
            let p = i * 4;
            let mut r = out[p] as f32 / 255.0;
            let mut g = out[p + 1] as f32 / 255.0;
            let mut b = out[p + 2] as f32 / 255.0;

            if adj.grayscale > 0.0 {
                let l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                r += (l - r) * adj.grayscale;
                g += (l - g) * adj.grayscale;
                b += (l - b) * adj.grayscale;
            }
            if adj.sepia > 0.0 {
                let t = adj.sepia;
                let sr = r * 0.393 + g * 0.769 + b * 0.189;
                let sg = r * 0.349 + g * 0.686 + b * 0.168;
                let sb = r * 0.272 + g * 0.534 + b * 0.131;
                r += (sr - r) * t;
                g += (sg - g) * t;
                b += (sb - b) * t;
            }
            if adj.invert > 0.0 {
                let t = adj.invert;
                r += (1.0 - 2.0 * r) * t;
                g += (1.0 - 2.0 * g) * t;
                b += (1.0 - 2.0 * b) * t;
            }

            out[p] = (clamp01(r) * 255.0).round() as u8;
            out[p + 1] = (clamp01(g) * 255.0).round() as u8;
            out[p + 2] = (clamp01(b) * 255.0).round() as u8;
        }
    }

    out
}

fn box_blur(pixels: &mut [u8], width: usize, radius: i32) {
    let height = pixels.len() / 4 / width;
    if radius <= 0 || height == 0 {
        return;
    }
    let r = radius as usize;
    let mut temp = vec![0u8; pixels.len()];

    // Horizontal pass.
    for y in 0..height {
        let row = y * width * 4;
        for ch in 0..4 {
            let mut sum = 0i32;
            let mut count = 0i32;
            for x in 0..=r.min(width - 1) {
                sum += pixels[row + x * 4 + ch] as i32;
                count += 1;
            }
            for x in 0..width {
                temp[row + x * 4 + ch] = (sum / count) as u8;
                if x + r + 1 < width {
                    sum += pixels[row + (x + r + 1) * 4 + ch] as i32;
                    count += 1;
                }
                if x >= r {
                    sum -= pixels[row + (x - r) * 4 + ch] as i32;
                    count -= 1;
                }
            }
        }
    }

    // Vertical pass.
    for x in 0..width {
        for ch in 0..4 {
            let mut sum = 0i32;
            let mut count = 0i32;
            for y in 0..=r.min(height - 1) {
                sum += temp[(y * width + x) * 4 + ch] as i32;
                count += 1;
            }
            for y in 0..height {
                pixels[(y * width + x) * 4 + ch] = (sum / count) as u8;
                if y + r + 1 < height {
                    sum += temp[((y + r + 1) * width + x) * 4 + ch] as i32;
                    count += 1;
                }
                if y >= r {
                    sum -= temp[((y - r) * width + x) * 4 + ch] as i32;
                    count -= 1;
                }
            }
        }
    }
}

fn blend_over(dst: &mut [u8], src: &[u8], opacity: f32, mode: u32) {
    let n = (dst.len() / 4).min(src.len() / 4);
    for i in 0..n {
        let p = i * 4;
        let sa = src[p + 3] as f32 / 255.0 * opacity;
        if sa <= 0.0 {
            continue;
        }
        let da = dst[p + 3] as f32 / 255.0;
        let out_a = sa + da * (1.0 - sa);
        if out_a <= 0.0 {
            continue;
        }
        for ch in 0..3 {
            let s = src[p + ch] as f32 / 255.0;
            let d = dst[p + ch] as f32 / 255.0;
            let b = blend_channel(mode, s, d);
            let out = (sa * b + (1.0 - sa) * da * d) / out_a;
            dst[p + ch] = (clamp01(out) * 255.0).round() as u8;
        }
        dst[p + 3] = (clamp01(out_a) * 255.0).round() as u8;
    }
}

pub fn composite(studio: &Studio) -> Vec<u8> {
    let width = studio.width;
    let height = studio.height;
    let mut comp = vec![0u8; width * height * 4];
    for layer in &studio.layers {
        if !layer.visible || layer.opacity <= 0.0 {
            continue;
        }
        let adjusted = adjust_layer(layer);
        blend_over(&mut comp, &adjusted, layer.opacity, layer.blend);
    }

    // Shape preview over the composite while dragging.
    if let Some(drag) = &studio.drag {
        if matches!(drag.tool, TOOL_RECT | TOOL_ELLIPSE | TOOL_LINE) && drag.changed {
            draw_shape(
                &mut comp,
                width,
                height,
                drag.tool,
                drag.start_x,
                drag.start_y,
                drag.last_x,
                drag.last_y,
                studio.size,
                studio.color,
            );
        }
    }
    comp
}

// ---- drawing primitives ----

fn blend_pixel(buf: &mut [u8], offset: usize, color: [u8; 4], cover: f32, erase: bool) {
    let p = offset * 4;
    if p + 3 >= buf.len() {
        return;
    }
    let sa = (color[3] as f32 / 255.0) * clamp01(cover);
    if sa <= 0.0 {
        return;
    }
    if erase {
        let da = buf[p + 3] as f32 / 255.0;
        buf[p + 3] = (da * (1.0 - sa) * 255.0).round() as u8;
        return;
    }
    let da = buf[p + 3] as f32 / 255.0;
    let out_a = sa + da * (1.0 - sa);
    if out_a <= 0.0 {
        return;
    }
    for ch in 0..3 {
        let s = color[ch] as f32 / 255.0;
        let d = buf[p + ch] as f32 / 255.0;
        let out = (s * sa + d * da * (1.0 - sa)) / out_a;
        buf[p + ch] = (clamp01(out) * 255.0).round() as u8;
    }
    buf[p + 3] = (clamp01(out_a) * 255.0).round() as u8;
}

fn draw_dab(
    buf: &mut [u8],
    width: usize,
    height: usize,
    cx: f32,
    cy: f32,
    radius: f32,
    color: [u8; 4],
    erase: bool,
) {
    let r = radius.max(0.5);
    let x0 = ((cx - r - 1.0).floor() as i32).max(0);
    let y0 = ((cy - r - 1.0).floor() as i32).max(0);
    let x1 = ((cx + r + 1.0).ceil() as i32).min(width as i32 - 1);
    let y1 = ((cy + r + 1.0).ceil() as i32).min(height as i32 - 1);
    for y in y0..=y1 {
        for x in x0..=x1 {
            let dx = (x as f32 + 0.5) - cx;
            let dy = (y as f32 + 0.5) - cy;
            let dist = (dx * dx + dy * dy).sqrt();
            let cover = (r + 0.5 - dist).clamp(0.0, 1.0);
            if cover > 0.0 {
                blend_pixel(buf, y as usize * width + x as usize, color, cover, erase);
            }
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn draw_segment(
    buf: &mut [u8],
    width: usize,
    height: usize,
    x0: f32,
    y0: f32,
    x1: f32,
    y1: f32,
    size: f32,
    color: [u8; 4],
    erase: bool,
) {
    let radius = (size / 2.0).max(0.5);
    let dx = x1 - x0;
    let dy = y1 - y0;
    let dist = (dx * dx + dy * dy).sqrt();
    let step = (radius * 0.35).max(0.5);
    let steps = ((dist / step).ceil() as usize).max(1);
    for i in 0..=steps {
        let t = i as f32 / steps as f32;
        draw_dab(buf, width, height, x0 + dx * t, y0 + dy * t, radius, color, erase);
    }
}

#[allow(clippy::too_many_arguments)]
fn draw_shape(
    buf: &mut [u8],
    width: usize,
    height: usize,
    tool: u32,
    x0: f32,
    y0: f32,
    x1: f32,
    y1: f32,
    size: f32,
    color: [u8; 4],
) {
    match tool {
        TOOL_LINE => draw_segment(buf, width, height, x0, y0, x1, y1, size, color, false),
        TOOL_RECT => {
            draw_segment(buf, width, height, x0, y0, x1, y0, size, color, false);
            draw_segment(buf, width, height, x1, y0, x1, y1, size, color, false);
            draw_segment(buf, width, height, x1, y1, x0, y1, size, color, false);
            draw_segment(buf, width, height, x0, y1, x0, y0, size, color, false);
        }
        TOOL_ELLIPSE => {
            let cx = (x0 + x1) / 2.0;
            let cy = (y0 + y1) / 2.0;
            let rx = (x1 - x0).abs() / 2.0;
            let ry = (y1 - y0).abs() / 2.0;
            let steps = (((rx + ry) * 2.0).max(16.0) as usize).min(360);
            let mut prev = (cx + rx, cy);
            for i in 1..=steps {
                let angle = (i as f32 / steps as f32) * std::f32::consts::TAU;
                let point = (cx + rx * angle.cos(), cy + ry * angle.sin());
                draw_segment(
                    buf, width, height, prev.0, prev.1, point.0, point.1, size, color, false,
                );
                prev = point;
            }
        }
        _ => {}
    }
}

fn draw_text(
    buf: &mut [u8],
    width: usize,
    height: usize,
    text: &str,
    x: f32,
    y: f32,
    font_size: f32,
    color: [u8; 4],
) {
    let scale = (font_size / 8.0).round().max(1.0) as i32;
    let cell = scale as f32;
    let glyph_h = 7.0 * cell;
    let start_x = x.round() as i32;
    let start_y = (y - glyph_h / 2.0).round() as i32;
    let mut cursor = start_x;
    for ch in text.chars() {
        if ch == '\n' {
            continue;
        }
        let Some(rows) = font::glyph(ch) else {
            cursor += 6 * scale;
            continue;
        };
        for row in 0..7 {
            let bits = rows[row as usize];
            for col in 0..5 {
                if bits & (1 << (4 - col)) == 0 {
                    continue;
                }
                let px0 = cursor + col as i32 * scale;
                let py0 = start_y + row as i32 * scale;
                for oy in 0..scale {
                    for ox in 0..scale {
                        let px = px0 + ox;
                        let py = py0 + oy;
                        if px >= 0 && py >= 0 && (px as usize) < width && (py as usize) < height {
                            blend_pixel(
                                buf,
                                py as usize * width + px as usize,
                                color,
                                1.0,
                                false,
                            );
                        }
                    }
                }
            }
        }
        cursor += 6 * scale;
    }
}

fn flood_fill(
    buf: &mut [u8],
    width: usize,
    height: usize,
    x: f32,
    y: f32,
    fill: [u8; 4],
    tolerance: f32,
) {
    let sx = x.floor() as i32;
    let sy = y.floor() as i32;
    if sx < 0 || sy < 0 || sx as usize >= width || sy as usize >= height {
        return;
    }
    let start_index = sy as usize * width + sx as usize;
    let start_p = start_index * 4;
    let target = [buf[start_p], buf[start_p + 1], buf[start_p + 2], buf[start_p + 3]];
    if target == fill {
        return;
    }
    let matches = |index: usize, buf: &[u8]| -> bool {
        let p = index * 4;
        (buf[p] as f32 - target[0] as f32).abs() <= tolerance
            && (buf[p + 1] as f32 - target[1] as f32).abs() <= tolerance
            && (buf[p + 2] as f32 - target[2] as f32).abs() <= tolerance
            && (buf[p + 3] as f32 - target[3] as f32).abs() <= tolerance
    };
    let mut visited = vec![0u8; width * height];
    let mut stack: Vec<usize> = vec![start_index];
    while let Some(index) = stack.pop() {
        if visited[index] != 0 {
            continue;
        }
        visited[index] = 1;
        if !matches(index, buf) {
            continue;
        }
        let p = index * 4;
        buf[p] = fill[0];
        buf[p + 1] = fill[1];
        buf[p + 2] = fill[2];
        buf[p + 3] = fill[3];

        let cx = index % width;
        let cy = (index - cx) / width;
        if cx > 0 {
            stack.push(index - 1);
        }
        if cx + 1 < width {
            stack.push(index + 1);
        }
        if cy > 0 {
            stack.push(index - width);
        }
        if cy + 1 < height {
            stack.push(index + width);
        }
    }
}

fn shift_pixels(
    base: &[u8],
    dst: &mut [u8],
    width: usize,
    height: usize,
    dx: i32,
    dy: i32,
) {
    dst.fill(0);
    for y in 0..height {
        let ty = y as i32 + dy;
        if ty < 0 || ty >= height as i32 {
            continue;
        }
        for x in 0..width {
            let tx = x as i32 + dx;
            if tx < 0 || tx >= width as i32 {
                continue;
            }
            let src_p = (y * width + x) * 4;
            let dst_p = (ty as usize * width + tx as usize) * 4;
            dst[dst_p..dst_p + 4].copy_from_slice(&base[src_p..src_p + 4]);
        }
    }
}
