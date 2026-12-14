//! HTML renderer for each screen

use alloc::string::{String, ToString};
use alloc::vec::Vec;
use alloc::format;
use super::{SystemState, Screen};

pub struct HtmlRenderer {
    // Could cache templates
}

impl HtmlRenderer {
    pub fn new() -> Self {
        Self {}
    }

    pub fn render(&self, sys: &SystemState) -> String {
        match sys.screen {
            Screen::Boot => self.render_boot(sys),
            Screen::Hub => self.render_hub(sys),
            Screen::Os => self.render_os(sys),
        }
    }

    fn render_boot(&self, sys: &SystemState) -> String {
        let progress = sys.boot_animation.progress();
        let status = sys.boot_animation.status_text();
        let theme = if sys.theme_dark { "dark" } else { "light" };

        format!(r#"
<!DOCTYPE html>
<html class="{theme}">
<head>
  <meta charset="utf-8">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{ font-family: 'JetBrains Mono', 'Fira Code', monospace; background: #0d0d0d; color: #e0e0e0; height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; }}
    .boot-container {{ text-align: center; }}
    .logo {{ font-size: 3rem; font-weight: 700; margin-bottom: 2rem; background: linear-gradient(135deg, #6366f1, #ec4899, #f59e0b); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }}
    .progress-bar {{ width: 400px; height: 4px; background: #1e1e1e; border-radius: 2px; overflow: hidden; margin: 2rem auto; }}
    .progress-fill {{ height: 100%; background: linear-gradient(90deg, #6366f1, #ec4899); width: {progress}%; transition: width 0.3s ease; }}
    .status {{ margin-top: 1.5rem; font-size: 0.9rem; color: #888; }}
    .spinner {{ width: 40px; height: 40px; border: 3px solid #1e1e1e; border-top-color: #6366f1; border-radius: 50%; animation: spin 1s linear infinite; margin: 2rem auto; }}
    @keyframes spin {{ to {{ transform: rotate(360deg); }} }}
    .version {{ margin-top: 3rem; font-size: 0.7rem; color: #444; }}
  </style>
</head>
<body>
  <div class="boot-container">
    <div class="logo">WryxOS</div>
    <div class="spinner"></div>
    <div class="progress-bar"><div class="progress-fill"></div></div>
    <div class="status">{status}</div>
    <div class="version">WryxOS 0.1.0-wasm | WebAssembly Runtime</div>
  </div>
</body>
</html>
"#)
    }

    fn render_hub(&self, sys: &SystemState) -> String {
        let theme = if sys.theme_dark { "dark" } else { "light" };
        let time = sys.clock.get_display();

        format!(r#"
<!DOCTYPE html>
<html class="{theme}">
<head>
  <meta charset="utf-8">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{ font-family: 'JetBrains Mono', 'Fira Code', monospace; background: #0d0d0d; color: #e0e0e0; height: 100vh; display: flex; flex-direction: column; }}
    .hub-header {{ display: flex; justify-content: space-between; align-items: center; padding: 1rem 2rem; border-bottom: 1px solid #1e1e1e; background: #111; }}
    .hub-logo {{ font-size: 1.5rem; font-weight: 700; background: linear-gradient(135deg, #6366f1, #ec4899); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }}
    .hub-clock {{ font-family: monospace; color: #888; font-size: 0.9rem; }}
    .hub-grid {{ flex: 1; display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1.5rem; padding: 2rem; overflow-y: auto; }}
    .hub-card {{ background: #161616; border: 1px solid #1e1e1e; border-radius: 12px; padding: 1.5rem; transition: transform 0.2s, box-shadow 0.2s; cursor: pointer; }}
    .hub-card:hover {{ transform: translateY(-4px); box-shadow: 0 8px 32px rgba(99, 102, 241, 0.2); border-color: #6366f1; }}
    .card-icon {{ font-size: 2.5rem; margin-bottom: 1rem; }}
    .card-title {{ font-size: 1.1rem; font-weight: 600; margin-bottom: 0.5rem; }}
    .card-desc {{ color: #888; font-size: 0.85rem; line-height: 1.5; }}
    .hub-footer {{ padding: 1rem 2rem; border-top: 1px solid #1e1e1e; background: #111; display: flex; justify-content: space-between; align-items: center; }}
    .btn {{ background: linear-gradient(135deg, #6366f1, #ec4899); border: none; color: white; padding: 0.75rem 1.5rem; border-radius: 8px; font-family: inherit; font-weight: 600; cursor: pointer; transition: opacity 0.2s; }}
    .btn:hover {{ opacity: 0.9; }}
    .btn-secondary {{ background: #1e1e1e; color: #e0e0e0; border: 1px solid #333; }}
    .theme-toggle {{ background: #1e1e1e; border: 1px solid #333; color: #e0e0e0; padding: 0.5rem 1rem; border-radius: 8px; cursor: pointer; }}
  </style>
</head>
<body>
  <header class="hub-header">
    <div class="hub-logo">WryxOS Hub</div>
    <div class="hub-clock" id="clock">{time}</div>
  </header>
  <main class="hub-grid">
    <div class="hub-card" data-action="enter_os">
      <div class="card-icon">🖥️</div>
      <div class="card-title">Desktop Environment</div>
      <div class="card-desc">Enter the full WryxOS desktop with window manager, file explorer, and terminal</div>
    </div>
    <div class="hub-card" data-action="open_terminal">
      <div class="card-icon">⌨️</div>
      <div class="card-title">Terminal</div>
      <div class="card-desc">Zsh-like shell with full command suite, compilers, and development tools</div>
    </div>
    <div class="hub-card" data-action="open_editor">
      <div class="card-icon">📝</div>
      <div class="card-title">Code Editor</div>
      <div class="card-desc">Built-in IDE with syntax highlighting, LSP support, and debugging</div>
    </div>
    <div class="hub-card" data-action="open_compiler">
      <div class="card-icon">🦀</div>
      <div class="card-title">Rust Playground</div>
      <div class="card-desc">Compile and run Rust code directly in the browser with WASM</div>
    </div>
    <div class="hub-card" data-action="open_network">
      <div class="card-icon">🌐</div>
      <div class="card-title">Network Tools</div>
      <div class="card-desc">SSH, curl, wget, and network diagnostics</div>
    </div>
    <div class="hub-card" data-action="open_settings">
      <div class="card-icon">⚙️</div>
      <div class="card-title">Settings</div>
      <div class="card-desc">Configure theme, keyboard shortcuts, and system preferences</div>
    </div>
  </main>
  <footer class="hub-footer">
    <div style="display: flex; gap: 0.5rem;">
      <button class="theme-toggle" data-action="toggle_theme">🌙</button>
      <button class="btn btn-secondary" data-action="reboot">Reboot</button>
    </div>
    <button class="btn" data-action="enter_os">Enter Desktop →</button>
  </footer>
</body>
</html>
"#)
    }

    fn render_os(&self, sys: &SystemState) -> String {
        let theme = if sys.theme_dark { "dark" } else { "light" };
        let time = sys.clock.get_display();
        let terminal_html = sys.terminal.get_buffer().join("\n");
        let prompt = sys.terminal.get_prompt();
        let cwd = sys.terminal.get_cwd();

        format!(r#"
<!DOCTYPE html>
<html class="{theme}">
<head>
  <meta charset="utf-8">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{ font-family: 'JetBrains Mono', 'Fira Code', monospace; background: #0d0d0d; color: #e0e0e0; height: 100vh; display: flex; flex-direction: column; }}
    .os-bar {{ display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 1rem; background: #111; border-bottom: 1px solid #1e1e1e; }}
    .os-logo {{ font-weight: 700; font-size: 1rem; background: linear-gradient(135deg, #6366f1, #ec4899); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }}
    .os-clock {{ font-family: monospace; color: #888; font-size: 0.8rem; }}
    .os-main {{ flex: 1; display: flex; overflow: hidden; }}
    .sidebar {{ width: 280px; background: #111; border-right: 1px solid #1e1e1e; display: flex; flex-direction: column; }}
    .sidebar-section {{ padding: 1rem; border-bottom: 1px solid #1e1e1e; }}
    .sidebar-title {{ font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.1em; color: #666; margin-bottom: 0.5rem; }}
    .sidebar-item {{ padding: 0.5rem 0.75rem; border-radius: 6px; cursor: pointer; color: #aaa; transition: background 0.15s; }}
    .sidebar-item:hover {{ background: #1e1e1e; color: #fff; }}
    .terminal-area {{ flex: 1; display: flex; flex-direction: column; background: #0a0a0a; }}
    .terminal-header {{ padding: 0.5rem 1rem; background: #111; border-bottom: 1px solid #1e1e1e; display: flex; gap: 0.5rem; }}
    .tab {{ padding: 0.25rem 0.75rem; border-radius: 4px 4px 0 0; background: #1e1e1e; color: #888; font-size: 0.8rem; }}
    .tab.active {{ background: #0a0a0a; color: #fff; }}
    .terminal-body {{ flex: 1; overflow-y: auto; padding: 1rem; font-size: 0.85rem; line-height: 1.6; white-space: pre-wrap; word-wrap: break-word; }}
    .terminal-line {{ margin-bottom: 0.25rem; }}
    .prompt {{ color: #6366f1; }}
    .terminal-input-line {{ display: flex; align-items: center; padding: 0.5rem 1rem; background: #111; border-top: 1px solid #1e1e1e; }}
    .terminal-prompt {{ color: #6366f1; margin-right: 0.5rem; }}
    .terminal-input {{ flex: 1; background: transparent; border: none; color: #e0e0e0; font-family: inherit; font-size: 0.85rem; outline: none; }}
    .status-bar {{ padding: 0.25rem 1rem; background: #111; border-top: 1px solid #1e1e1e; display: flex; justify-content: space-between; font-size: 0.7rem; color: #666; }}
  </style>
</head>
<body>
  <div class="os-bar">
    <div class="os-logo">WryxOS</div>
    <div class="os-clock" id="clock">{time}</div>
  </div>
  <div class="os-main">
    <aside class="sidebar">
      <div class="sidebar-section">
        <div class="sidebar-title">Places</div>
        <div class="sidebar-item" data-action="nav_home">🏠 Home</div>
        <div class="sidebar-item" data-action="nav_desktop">🖥️ Desktop</div>
        <div class="sidebar-item" data-action="nav_documents">📁 Documents</div>
        <div class="sidebar-item" data-action="nav_downloads">⬇️ Downloads</div>
        <div class="sidebar-item" data-action="nav_projects">💻 Projects</div>
      </div>
      <div class="sidebar-section">
        <div class="sidebar-title">Devices</div>
        <div class="sidebar-item">💾 Virtual Disk (64 MB)</div>
        <div class="sidebar-item">🌐 Network</div>
      </div>
      <div class="sidebar-section">
        <div class="sidebar-title">Actions</div>
        <div class="sidebar-item" data-action="new_terminal">⌨️ New Terminal</div>
        <div class="sidebar-item" data-action="new_file">📄 New File</div>
        <div class="sidebar-item" data-action="new_folder">📁 New Folder</div>
      </div>
    </aside>
    <section class="terminal-area">
      <div class="terminal-header">
        <span class="tab active">📟 Terminal</span>
        <span class="tab">📁 Files</span>
        <span class="tab">🔧 Settings</span>
      </div>
      <div class="terminal-body" data-terminal-scroll="true">
{terminal_html}
      </div>
      <div class="terminal-input-line">
        <span class="terminal-prompt">{prompt}</span>
        <input type="text" class="terminal-input" data-input="zsh_input" data-zsh-input="true" placeholder="Type a command..." autocomplete="off" spellcheck="false">
      </div>
    </section>
  </div>
  <footer class="status-bar">
    <span>{cwd}</span>
    <span>WryxOS 0.1.0 | Zsh-like Shell</span>
  </footer>
</body>
</html>
"#)
    }
}