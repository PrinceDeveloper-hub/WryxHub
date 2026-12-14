//! WryxOS - A WebAssembly-based OS simulation for WryxHub
//!
//! This crate compiles to WebAssembly and provides the core OS logic
//! including boot animation, Zsh-like terminal, and desktop environment.

#![no_std]
extern crate alloc;

use alloc::string::{String, ToString};
use alloc::vec::Vec;
use alloc::format;
use core::cell::RefCell;
use core::sync::atomic::{AtomicBool, Ordering};

#[cfg(feature = "wee_alloc")]
#[global_allocator]
static ALLOC: wee_alloc::WeeAlloc = wee_alloc::WeeAlloc::INIT;

#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

mod boot;
mod commands;
mod fs;
mod render;
mod state;
mod terminal;
mod time;

use boot::BootAnimation;
use commands::CommandDispatcher;
use fs::VirtualFileSystem;
use render::HtmlRenderer;
use state::{Screen, SystemState};
use terminal::Terminal;
use time::Clock;

/// Global system state
thread_local! {
    static SYSTEM: RefCell<SystemState> = RefCell::new(SystemState::new());
    static RUNTIME_INITIALIZED: AtomicBool = AtomicBool::new(false);
}

/// Initialize the panic hook for better error messages in the browser console
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen(start)]
pub fn init_panic_hook() {
    console_error_panic_hook::set_once();
}

/// Allocate memory in the WASM heap
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_alloc(len: usize) -> *mut u8 {
    let mut vec = Vec::with_capacity(len);
    let ptr = vec.as_mut_ptr();
    core::mem::forget(vec);
    ptr
}

/// Deallocate memory in the WASM heap
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        unsafe { drop(Vec::from_raw_parts(ptr, 0, len)); }
    }
}

/// Get pointer to output buffer
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_out_ptr() -> *const u8 {
    SYSTEM.with(|sys| {
        let sys = sys.borrow();
        sys.output_buffer.as_ptr()
    })
}

/// Initialize the runtime
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_init(theme_is_dark: i32, autostart: i32) {
    if RUNTIME_INITIALIZED.load(Ordering::SeqCst) {
        return;
    }
    RUNTIME_INITIALIZED.store(true, Ordering::SeqCst);

    SYSTEM.with(|sys| {
        let mut sys = sys.borrow_mut();
        sys.theme_dark = theme_is_dark != 0;
        sys.autostart = autostart != 0;
        sys.boot_animation = BootAnimation::new();
        sys.clock = Clock::new();
        sys.terminal = Terminal::new();
        sys.vfs = VirtualFileSystem::new();
        sys.dispatcher = CommandDispatcher::new();
        sys.renderer = HtmlRenderer::new();
    });

    // Initialize panic hook
    #[cfg(target_arch = "wasm32")]
    console_error_panic_hook::set_once();
}

/// Render current screen to HTML
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_render() -> i32 {
    SYSTEM.with(|sys| {
        let mut sys = sys.borrow_mut();
        let html = sys.renderer.render(&sys);
        sys.output_buffer = html.into_bytes();
        sys.output_buffer.len() as i32
    })
}

/// Check if dark theme
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_is_dark() -> i32 {
    SYSTEM.with(|sys| {
        if sys.borrow().theme_dark { 1 } else { 0 }
    })
}

/// Check if currently launching/booting
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_is_launching() -> i32 {
    SYSTEM.with(|sys| {
        if sys.borrow().screen == Screen::Boot && sys.borrow().boot_animation.is_running() { 1 } else { 0 }
    })
}

/// Get current screen ID
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_get_screen() -> i32 {
    SYSTEM.with(|sys| match sys.borrow().screen {
        Screen::Boot => 0,
        Screen::Hub => 1,
        Screen::Os => 2,
    })
}

/// Dispatch an action from the UI
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_dispatch_action(ptr: *const u8, len: i32) {
    if ptr.is_null() || len <= 0 {
        return;
    }
    let action = unsafe {
        core::str::from_utf8_unchecked(core::slice::from_raw_parts(ptr, len as usize))
    };
    SYSTEM.with(|sys| {
        let mut sys = sys.borrow_mut();
        sys.handle_action(action);
    });
}

/// Set input field value
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_set_input(field_ptr: *const u8, field_len: i32, val_ptr: *const u8, val_len: i32) -> i32 {
    if field_ptr.is_null() || field_len <= 0 {
        return 0;
    }
    let field = unsafe {
        core::str::from_utf8_unchecked(core::slice::from_raw_parts(field_ptr, field_len as usize))
    };
    let value = if val_ptr.is_null() || val_len <= 0 {
        String::new()
    } else {
        unsafe {
            core::str::from_utf8_unchecked(core::slice::from_raw_parts(val_ptr, val_len as usize)).to_string()
        }
    };

    SYSTEM.with(|sys| {
        let mut sys = sys.borrow_mut();
        sys.set_input(field, value) as i32
    })
}

/// Submit a form
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_submit_form(ptr: *const u8, len: i32) {
    if ptr.is_null() || len <= 0 {
        return;
    }
    let form_name = unsafe {
        core::str::from_utf8_unchecked(core::slice::from_raw_parts(ptr, len as usize))
    };
    SYSTEM.with(|sys| {
        let mut sys = sys.borrow_mut();
        sys.handle_form_submit(form_name);
    });
}

/// Navigate terminal history (1 = up, -1 = down)
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_terminal_history(direction: i32) -> i32 {
    SYSTEM.with(|sys| {
        let mut sys = sys.borrow_mut();
        let cmd = sys.terminal.history_navigate(direction);
        sys.output_buffer = cmd.into_bytes();
        sys.output_buffer.len() as i32
    })
}

/// Tick the boot animation
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_tick_boot() -> i32 {
    SYSTEM.with(|sys| {
        let mut sys = sys.borrow_mut();
        if sys.screen == Screen::Boot {
            let changed = sys.boot_animation.tick();
            if !sys.boot_animation.is_running() {
                sys.screen = Screen::Hub;
            }
            changed as i32
        } else {
            0
        }
    })
}

/// Set clock text
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn wryx_set_clock(ptr: *const u8, len: i32) {
    if ptr.is_null() || len <= 0 {
        return;
    }
    let clock_text = unsafe {
        core::str::from_utf8_unchecked(core::slice::from_raw_parts(ptr, len as usize))
    };
    SYSTEM.with(|sys| {
        let mut sys = sys.borrow_mut();
        sys.clock.set_display(clock_text);
    });
}

// Re-export for internal use
pub use boot::*;
pub use commands::*;
pub use fs::*;
pub use render::*;
pub use state::*;
pub use terminal::*;
pub use time::*;