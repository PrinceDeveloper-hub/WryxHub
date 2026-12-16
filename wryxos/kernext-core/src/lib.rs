//! KERNEXT shell core for WryxOS.
//!
//! The WASM build of the shell that powers the WryxOS terminal. It reuses the
//! official branding constants from the pasted KERNEXT project
//! (`terminal/crates/shell-core`) and exposes the same C ABI as `wryxos_core`,
//! so the existing WryxOS terminal bridge can load it unchanged.

pub mod commands;
pub mod fs;

use std::cell::RefCell;

use commands::{banner_lines, dispatch};
use fs::KernelFs;
use shell_core::SHELL_NAME;

fn json_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c < ' ' => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out
}

fn jstr(s: &str) -> String {
    format!("\"{}\"", json_escape(s))
}

fn lines_json(lines: &[(String, String)]) -> String {
    let mut out = String::from("[");
    for (i, (kind, text)) in lines.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str("{\"kind\":");
        out.push_str(&jstr(kind));
        out.push_str(",\"text\":");
        out.push_str(&jstr(text));
        out.push('}');
    }
    out.push(']');
    out
}

fn ok_result(cwd: &str, lines: Vec<(String, String)>, clear: bool) -> String {
    format!(
        "{{\"ok\":true,\"cwd\":{},\"clear\":{},\"lines\":{}}}",
        jstr(cwd),
        if clear { "true" } else { "false" },
        lines_json(&lines)
    )
}

fn err_result(cwd: &str, msg: &str) -> String {
    ok_result(cwd, vec![("error".into(), msg.into())], false)
}

// ---------------------------------------------------------------------------
// C ABI exports (compatible with the WryxOS terminal bridge)
// ---------------------------------------------------------------------------

struct OutBuf(RefCell<Vec<u8>>);
thread_local! {
    static STATE: RefCell<KernelFs> = RefCell::new(KernelFs::new());
    static OUT: OutBuf = OutBuf(RefCell::new(Vec::new()));
}

fn set_out(s: String) -> i32 {
    OUT.with(|o| {
        let mut b = o.0.borrow_mut();
        *b = s.into_bytes();
        b.len() as i32
    })
}

#[no_mangle]
pub extern "C" fn wryx_alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[no_mangle]
pub extern "C" fn wryx_dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        unsafe { drop(Vec::from_raw_parts(ptr, 0, len)); }
    }
}

#[no_mangle]
pub extern "C" fn wryx_out_ptr() -> *const u8 {
    OUT.with(|o| o.0.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn wryx_out_len() -> i32 {
    OUT.with(|o| o.0.borrow().len() as i32)
}

#[no_mangle]
pub extern "C" fn wryx_init() {
    STATE.with(|s| *s.borrow_mut() = KernelFs::new());
}

#[no_mangle]
pub extern "C" fn wryx_get_cwd() -> i32 {
    let cwd = STATE.with(|s| s.borrow().cwd.clone());
    set_out(cwd)
}

#[no_mangle]
pub extern "C" fn wryx_set_cwd(ptr: *const u8, len: i32) -> i32 {
    if ptr.is_null() || len <= 0 {
        return 0;
    }
    let cwd = unsafe {
        std::str::from_utf8_unchecked(std::slice::from_raw_parts(ptr, len as usize))
    };
    STATE.with(|s| s.borrow_mut().cwd = cwd.to_string());
    1
}

#[no_mangle]
pub extern "C" fn wryx_exec(ptr: *const u8, len: i32) -> i32 {
    if ptr.is_null() || len <= 0 {
        return set_out(err_result("/home/wryx", "empty command"));
    }
    let raw = unsafe {
        std::str::from_utf8_unchecked(std::slice::from_raw_parts(ptr, len as usize))
    };
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        let cwd = STATE.with(|s| s.borrow().cwd.clone());
        return set_out(ok_result(&cwd, vec![], false));
    }

    STATE.with(|s| {
        let mut state = s.borrow_mut();
        state.history.insert(0, trimmed.to_string());
        if state.history.len() > 200 {
            state.history.truncate(200);
        }
        let parts: Vec<String> = trimmed.split_whitespace().map(|s| s.to_string()).collect();
        let name = parts.first().cloned().unwrap_or_default();
        let args = if parts.len() > 1 { parts[1..].to_vec() } else { Vec::new() };
        let outcome = dispatch(&mut state, &name, &args);
        set_out(ok_result(&state.cwd, outcome.lines, outcome.clear))
    })
}

#[no_mangle]
pub extern "C" fn wryx_history(_ptr: *const u8, _len: i32, direction: i32, index: i32) -> i32 {
    let (value, next_index) = STATE.with(|s| {
        let st = s.borrow();
        let len = st.history.len() as i32;
        if len == 0 {
            return (String::new(), -1);
        }
        let next = if direction > 0 {
            (index + 1).min(len - 1)
        } else {
            index - 1
        };
        if next < 0 {
            (String::new(), -1)
        } else {
            (st.history[next as usize].clone(), next)
        }
    });
    set_out(format!("{{\"value\":{},\"index\":{}}}", jstr(&value), next_index))
}

/// Returns the canonical shell name from the pasted shell-core crate.
#[no_mangle]
pub extern "C" fn wryx_shell_name() -> i32 {
    set_out(SHELL_NAME.to_string())
}

/// Returns the KERNEXT startup banner as JSON `TermLine[]`.
#[no_mangle]
pub extern "C" fn wryx_banner() -> i32 {
    set_out(lines_json(&banner_lines()))
}
