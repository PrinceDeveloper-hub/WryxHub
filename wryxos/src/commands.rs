//! Command dispatcher

use alloc::string::{String, ToString};
use alloc::vec::Vec;
use alloc::format;
use super::fs::VirtualFileSystem;
use super::terminal::Terminal;

pub struct CommandDispatcher {
    // Could add command registry here
}

impl CommandDispatcher {
    pub fn new() -> Self {
        Self {}
    }

    pub fn dispatch(&self, cmd: &str, terminal: &mut Terminal, vfs: &mut VirtualFileSystem) -> String {
        terminal.execute(cmd)
    }
}