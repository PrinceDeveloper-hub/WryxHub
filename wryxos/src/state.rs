//! System state management

use alloc::string::{String, ToString};
use alloc::vec::Vec;
use alloc::format;
use super::{Screen, BootAnimation, Clock, Terminal, VirtualFileSystem, CommandDispatcher, HtmlRenderer};

pub struct SystemState {
    pub screen: Screen,
    pub theme_dark: bool,
    pub autostart: bool,
    pub boot_animation: BootAnimation,
    pub clock: Clock,
    pub terminal: Terminal,
    pub vfs: VirtualFileSystem,
    pub dispatcher: CommandDispatcher,
    pub renderer: HtmlRenderer,
    pub output_buffer: Vec<u8>,
}

impl SystemState {
    pub fn new() -> Self {
        Self {
            screen: Screen::Boot,
            theme_dark: true,
            autostart: false,
            boot_animation: BootAnimation::new(),
            clock: Clock::new(),
            terminal: Terminal::new(),
            vfs: VirtualFileSystem::new(),
            dispatcher: CommandDispatcher::new(),
            renderer: HtmlRenderer::new(),
            output_buffer: Vec::new(),
        }
    }

    pub fn handle_action(&mut self, action: &str) {
        match action {
            "launch_os" => {
                if self.screen == Screen::Boot {
                    self.screen = Screen::Hub;
                }
            }
            "enter_os" => {
                if self.screen == Screen::Hub {
                    self.screen = Screen::Os;
                }
            }
            "back_to_hub" => {
                if self.screen == Screen::Os {
                    self.screen = Screen::Hub;
                }
            }
            "reboot" => {
                self.screen = Screen::Boot;
                self.boot_animation = BootAnimation::new();
            }
            "shutdown" => {
                // In a real OS this would shutdown, for now just go to boot
                self.screen = Screen::Boot;
                self.boot_animation = BootAnimation::new();
            }
            "toggle_theme" => {
                self.theme_dark = !self.theme_dark;
            }
            _ if action.starts_with("run_compiler:") => {
                let compiler = action.strip_prefix("run_compiler:").unwrap_or("");
                self.terminal.execute(&format!("compile {}", compiler));
            }
            _ if action.starts_with("os_run_compiler:") => {
                let compiler = action.strip_prefix("os_run_compiler:").unwrap_or("");
                self.terminal.execute(&format!("compile {}", compiler));
            }
            "zsh_neofetch" => {
                self.terminal.execute("neofetch");
            }
            "run_current_file" => {
                self.terminal.execute("run");
            }
            _ => {
                // Unknown action, could log or ignore
            }
        }
    }

    pub fn handle_form_submit(&mut self, form_name: &str) {
        match form_name {
            "zsh_submit" => {
                let input = self.terminal.take_input();
                if !input.is_empty() {
                    self.terminal.execute(&input);
                }
            }
            "login_form" => {
                // Handle login
            }
            "register_form" => {
                // Handle registration
            }
            _ => {}
        }
    }

    pub fn set_input(&mut self, field: &str, value: String) -> bool {
        match field {
            "zsh_input" => {
                self.terminal.set_input(value);
                true
            }
            "login_username" | "login_password" | "register_username" | "register_password" | "register_email" => {
                // Handled by forms
                true
            }
            _ => false,
        }
    }
}