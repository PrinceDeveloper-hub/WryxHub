//! WryxStudio WebAssembly facade.
//!
//! The browser talks to this crate through plain C ABI exports (no
//! wasm-bindgen). Buffers live in Rust; JS reads them from linear memory.

#![allow(clippy::missing_safety_doc)]

mod engine;
mod font;
mod png;

use engine::*;
use std::cell::RefCell;

thread_local! {
    static STUDIO: RefCell<Studio> = RefCell::new(Studio::new());
}

fn with_studio<R>(f: impl FnOnce(&mut Studio) -> R) -> R {
    STUDIO.with(|cell| f(&mut cell.borrow_mut()))
}

#[no_mangle]
pub extern "C" fn doc_width() -> u32 {
    DOC_W as u32
}

#[no_mangle]
pub extern "C" fn doc_height() -> u32 {
    DOC_H as u32
}

#[no_mangle]
pub extern "C" fn comp_ptr() -> *const u8 {
    with_studio(|s| {
        s.ensure_comp();
        s.comp.as_ptr()
    })
}

#[no_mangle]
pub extern "C" fn comp_len() -> u32 {
    with_studio(|s| (s.width * s.height * 4) as u32)
}

#[no_mangle]
pub extern "C" fn hist_ptr() -> *const u32 {
    with_studio(|s| s.hist.as_ptr())
}

#[no_mangle]
pub extern "C" fn hist_len() -> u32 {
    with_studio(|s| s.hist.len() as u32)
}

#[no_mangle]
pub extern "C" fn hist_refresh() {
    with_studio(|s| s.refresh_histogram());
}

#[no_mangle]
pub extern "C" fn layer_count() -> u32 {
    with_studio(|s| s.layers.len() as u32)
}

#[no_mangle]
pub extern "C" fn active_layer() -> u32 {
    with_studio(|s| s.active as u32)
}

#[no_mangle]
pub extern "C" fn set_active_layer(index: u32) {
    with_studio(|s| {
        if (index as usize) < s.layers.len() {
            s.active = index as usize;
        }
    });
}

#[no_mangle]
pub extern "C" fn layer_add() {
    with_studio(|s| s.add_layer());
}

#[no_mangle]
pub extern "C" fn layer_duplicate() {
    with_studio(|s| s.duplicate_layer());
}

#[no_mangle]
pub extern "C" fn layer_delete() {
    with_studio(|s| s.delete_layer());
}

#[no_mangle]
pub extern "C" fn layer_shift(direction: i32) {
    with_studio(|s| s.shift_layer(direction));
}

#[no_mangle]
pub extern "C" fn layer_merge_down() {
    with_studio(|s| s.merge_down());
}

#[no_mangle]
pub extern "C" fn layer_clear() {
    with_studio(|s| s.clear_active());
}

#[no_mangle]
pub extern "C" fn layer_visible(index: u32) -> u32 {
    with_studio(|s| {
        s.layers
            .get(index as usize)
            .map(|layer| layer.visible as u32)
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn layer_toggle_visible(index: u32) {
    with_studio(|s| s.toggle_visible(index as usize));
}

#[no_mangle]
pub extern "C" fn layer_opacity(index: u32) -> f32 {
    with_studio(|s| {
        s.layers
            .get(index as usize)
            .map(|layer| layer.opacity)
            .unwrap_or(0.0)
    })
}

#[no_mangle]
pub extern "C" fn layer_set_opacity(index: u32, value: f32) {
    with_studio(|s| s.set_opacity(index as usize, value));
}

#[no_mangle]
pub extern "C" fn layer_blend(index: u32) -> u32 {
    with_studio(|s| {
        s.layers
            .get(index as usize)
            .map(|layer| layer.blend)
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn layer_set_blend(index: u32, mode: u32) {
    with_studio(|s| s.set_blend(index as usize, mode));
}

#[no_mangle]
pub extern "C" fn layer_name_to_scratch(index: u32) -> *const u8 {
    with_studio(|s| {
        let name = s
            .layers
            .get(index as usize)
            .map(|layer| layer.name.clone())
            .unwrap_or_default();
        s.scratch_write(name.as_bytes());
        s.scratch.as_ptr()
    })
}

#[no_mangle]
pub extern "C" fn scratch_ptr() -> *mut u8 {
    with_studio(|s| s.scratch.as_mut_ptr())
}

#[no_mangle]
pub extern "C" fn scratch_len() -> u32 {
    with_studio(|s| s.scratch_len as u32)
}

#[no_mangle]
pub extern "C" fn rename_from_scratch(len: u32) -> u32 {
    with_studio(|s| {
        let name = s.scratch_string(len as usize);
        s.rename_active(name);
        1
    })
}

#[no_mangle]
pub extern "C" fn set_text_from_scratch(len: u32) -> u32 {
    with_studio(|s| {
        let text = s.scratch_string(len as usize);
        s.set_text(text);
        1
    })
}

#[no_mangle]
pub extern "C" fn adjust_get(which: u32) -> f32 {
    with_studio(|s| s.active_layer().map(|layer| layer.adj.get(which)).unwrap_or(0.0))
}

#[no_mangle]
pub extern "C" fn adjust_set(which: u32, value: f32) {
    with_studio(|s| s.adjust_set(which, value));
}

#[no_mangle]
pub extern "C" fn adjust_reset() {
    with_studio(|s| s.adjust_reset());
}

#[no_mangle]
pub extern "C" fn adjust_bake() {
    with_studio(|s| s.adjust_bake());
}

#[no_mangle]
pub extern "C" fn can_undo() -> u32 {
    with_studio(|s| s.can_undo() as u32)
}

#[no_mangle]
pub extern "C" fn can_redo() -> u32 {
    with_studio(|s| s.can_redo() as u32)
}

#[no_mangle]
pub extern "C" fn undo() {
    with_studio(|s| s.undo());
}

#[no_mangle]
pub extern "C" fn redo() {
    with_studio(|s| s.redo());
}

#[no_mangle]
pub extern "C" fn set_tool(tool: u32) {
    with_studio(|s| s.tool = tool.min(TOOL_TEXT));
}

#[no_mangle]
pub extern "C" fn tool() -> u32 {
    with_studio(|s| s.tool)
}

#[no_mangle]
pub extern "C" fn set_color(r: u32, g: u32, b: u32, a: u32) {
    with_studio(|s| {
        s.color = [
            r.min(255) as u8,
            g.min(255) as u8,
            b.min(255) as u8,
            a.min(255) as u8,
        ];
    });
}

#[no_mangle]
pub extern "C" fn color_rgb() -> u32 {
    with_studio(|s| {
        ((s.color[0] as u32) << 16) | ((s.color[1] as u32) << 8) | s.color[2] as u32
    })
}

#[no_mangle]
pub extern "C" fn set_size(size: f32) {
    with_studio(|s| s.size = size.clamp(1.0, 400.0));
}

#[no_mangle]
pub extern "C" fn size() -> f32 {
    with_studio(|s| s.size)
}

#[no_mangle]
pub extern "C" fn set_font_size(value: f32) {
    with_studio(|s| s.font_size = value.clamp(6.0, 400.0));
}

#[no_mangle]
pub extern "C" fn font_size() -> f32 {
    with_studio(|s| s.font_size)
}

#[no_mangle]
pub extern "C" fn pointer_down(x: f32, y: f32) {
    with_studio(|s| s.pointer_down(x, y));
}

#[no_mangle]
pub extern "C" fn pointer_move(x: f32, y: f32) {
    with_studio(|s| s.pointer_move(x, y));
}

#[no_mangle]
pub extern "C" fn pointer_up(x: f32, y: f32) {
    with_studio(|s| s.pointer_up(x, y));
}

#[no_mangle]
pub extern "C" fn export_png() -> u32 {
    with_studio(|s| s.export_png())
}

#[no_mangle]
pub extern "C" fn png_ptr() -> *const u8 {
    with_studio(|s| s.png_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn import_ptr() -> *mut u8 {
    with_studio(|s| s.import_buf.as_mut_ptr())
}

#[no_mangle]
pub extern "C" fn import_commit() {
    with_studio(|s| s.import_commit());
}

#[no_mangle]
pub extern "C" fn new_doc() {
    with_studio(|s| s.new_document());
}
