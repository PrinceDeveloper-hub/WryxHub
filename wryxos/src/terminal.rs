//! Terminal emulator with Zsh-like interface

use alloc::string::{String, ToString};
use alloc::vec::Vec;
use alloc::format;

pub struct Terminal {
    buffer: Vec<String>,
    input_buffer: String,
    history: Vec<String>,
    history_index: usize,
    prompt: String,
    cwd: String,
}

impl Terminal {
    pub fn new() -> Self {
        Self {
            buffer: Vec::new(),
            input_buffer: String::new(),
            history: Vec::new(),
            history_index: 0,
            prompt: "wryx@wryxos:~$ ".to_string(),
            cwd: "/home/wryx".to_string(),
        }
    }

    pub fn execute(&mut self, command: &str) {
        let cmd = command.trim();
        if cmd.is_empty() {
            return;
        }

        // Add to history
        self.history.push(cmd.to_string());
        self.history_index = self.history.len();

        // Add command to buffer
        self.buffer.push(format!("{} {}", self.prompt, cmd));

        // Parse and execute
        let output = self.parse_and_execute(cmd);
        if !output.is_empty() {
            for line in output.lines() {
                self.buffer.push(line.to_string());
            }
        }

        // Limit buffer size
        if self.buffer.len() > 1000 {
            let excess = self.buffer.len() - 1000;
            self.buffer.drain(0..excess);
        }
    }

    fn parse_and_execute(&mut self, cmd: &str) -> String {
        let parts: Vec<&str> = cmd.split_whitespace().collect();
        if parts.is_empty() {
            return String::new();
        }

        match parts[0] {
            "help" => self.cmd_help(),
            "clear" => { self.buffer.clear(); String::new() }
            "echo" => parts[1..].join(" "),
            "pwd" => self.cwd.clone(),
            "cd" => self.cmd_cd(&parts[1..]),
            "ls" => self.cmd_ls(&parts[1..]),
            "cat" => self.cmd_cat(&parts[1..]),
            "touch" => self.cmd_touch(&parts[1..]),
            "mkdir" => self.cmd_mkdir(&parts[1..]),
            "rm" => self.cmd_rm(&parts[1..]),
            "cp" => self.cmd_cp(&parts[1..]),
            "mv" => self.cmd_mv(&parts[1..]),
            "grep" => self.cmd_grep(&parts[1..]),
            "find" => self.cmd_find(&parts[1..]),
            "ps" => self.cmd_ps(),
            "kill" => self.cmd_kill(&parts[1..]),
            "top" => self.cmd_top(),
            "df" => self.cmd_df(),
            "free" => self.cmd_free(),
            "date" => self.cmd_date(),
            "whoami" => "wryx".to_string(),
            "uname" => "WryxOS 0.1.0-wasm".to_string(),
            "neofetch" => self.cmd_neofetch(),
            "rustc" => self.cmd_rustc(&parts[1..]),
            "cargo" => self.cmd_cargo(&parts[1..]),
            "git" => self.cmd_git(&parts[1..]),
            "ssh" => self.cmd_ssh(&parts[1..]),
            "curl" => self.cmd_curl(&parts[1..]),
            "wget" => self.cmd_wget(&parts[1..]),
            "python3" | "python" => self.cmd_python(&parts[1..]),
            "node" => self.cmd_node(&parts[1..]),
            "npm" => self.cmd_npm(&parts[1..]),
            "bun" => self.cmd_bun(&parts[1..]),
            "deno" => self.cmd_deno(&parts[1..]),
            "go" => self.cmd_go(&parts[1..]),
            "zig" => self.cmd_zig(&parts[1..]),
            "clang" => self.cmd_clang(&parts[1..]),
            "gcc" => self.cmd_gcc(&parts[1..]),
            "make" => self.cmd_make(&parts[1..]),
            "vim" | "vi" | "nvim" => self.cmd_vim(&parts[1..]),
            "nano" => self.cmd_nano(&parts[1..]),
            "emacs" => self.cmd_emacs(&parts[1..]),
            "man" => self.cmd_man(&parts[1..]),
            "info" => self.cmd_info(&parts[1..]),
            "which" => self.cmd_which(&parts[1..]),
            "whereis" => self.cmd_whereis(&parts[1..]),
            "file" => self.cmd_file(&parts[1..]),
            "stat" => self.cmd_stat(&parts[1..]),
            "chmod" => self.cmd_chmod(&parts[1..]),
            "chown" => self.cmd_chown(&parts[1..]),
            "ln" => self.cmd_ln(&parts[1..]),
            "tar" => self.cmd_tar(&parts[1..]),
            "gzip" => self.cmd_gzip(&parts[1..]),
            "gunzip" => self.cmd_gunzip(&parts[1..]),
            "unzip" => self.cmd_unzip(&parts[1..]),
            "ssh-keygen" => self.cmd_ssh_keygen(&parts[1..]),
            "openssl" => self.cmd_openssl(&parts[1..]),
            "base64" => self.cmd_base64(&parts[1..]),
            "md5sum" => self.cmd_md5sum(&parts[1..]),
            "sha256sum" => self.cmd_sha256sum(&parts[1..]),
            "history" => self.cmd_history(),
            "alias" => self.cmd_alias(&parts[1..]),
            "export" => self.cmd_export(&parts[1..]),
            "env" => self.cmd_env(),
            "set" => self.cmd_set(&parts[1..]),
            "unset" => self.cmd_unset(&parts[1..]),
            "source" => self.cmd_source(&parts[1..]),
            "." => self.cmd_source(&parts[1..]),
            "exit" => "exit: use 'reboot' or 'shutdown' to exit WryxOS".to_string(),
            "reboot" => { "reboot: use the reboot action button".to_string() }
            "shutdown" => { "shutdown: use the shutdown action button".to_string() }
            _ => format!("zsh: command not found: {}", parts[0]),
        }
    }

    fn cmd_help(&self) -> String {
        r#"WryxOS Shell - Available commands:
  System:     help, clear, reboot, shutdown, exit, date, whoami, uname, neofetch
  Filesystem: ls, cd, pwd, cat, touch, mkdir, rm, cp, mv, grep, find, stat, file
  Permissions: chmod, chown, chgrp
  Archives:   tar, gzip, gunzip, unzip, zip
  Network:    ssh, curl, wget, ssh-keygen, openssl
  Development: rustc, cargo, git, python3, node, npm, bun, deno, go, zig, clang, gcc, make
  Editors:    vim, vi, nvim, nano, emacs
  Process:    ps, kill, top, df, free
  Crypto:     base64, md5sum, sha256sum, openssl
  Shell:      history, alias, export, env, set, unset, source, which, whereis
  "#
        .to_string()
    }

    fn cmd_neofetch(&self) -> String {
        r#"
       ___       __   __  _______  __       
      /   |     /  | /  |/       \/  |      
      $$ |     $$ | $$ |$$$$$$$  |$$ |      
      $$ |     $$ | $$ |$$ |  $$ |$$ |      
      $$ |     $$ | $$ |$$ |  $$ |$$ |      
      $$ |___  $$ | $$ |$$ |__$$ |$$ |___   
      $$    |  $$ | $$ |$$    $$/ $$    |   
      $$$$$/   $$/  $$/ $$$$$$/  $$$$$$/    
                                          
WryxOS 0.1.0-wasm
Kernel: WebAssembly 1.0
Shell: zsh-like
Terminal: wasm-terminal
CPU: wasm32
Memory: 64MB
Disk: Virtual FS
"#.to_string()
    }

    fn cmd_cd(&mut self, args: &[&str]) -> String {
        if args.is_empty() {
            self.cwd = "/home/wryx".to_string();
            return String::new();
        }
        let path = args[0];
        // Simplified path resolution
        if path == "~" || path == "/home/wryx" {
            self.cwd = "/home/wryx".to_string();
        } else if path.starts_with('/') {
            self.cwd = path.to_string();
        } else if path == ".." {
            if self.cwd != "/" {
                self.cwd = self.cwd.rsplit_once('/').map(|(p, _)| p).unwrap_or("/").to_string();
                if self.cwd.is_empty() { self.cwd = "/".to_string(); }
            }
        } else {
            self.cwd = format!("{}/{}", self.cwd.trim_end_matches('/'), path);
        }
        String::new()
    }

    fn cmd_ls(&self, _args: &[&str]) -> String {
        "Desktop    Documents  Downloads  Music  Pictures  Videos  projects  .config  .zshrc  .gitconfig".to_string()
    }

    fn cmd_cat(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "cat: missing file operand".to_string();
        }
        format!("cat: {}: No such file or directory (virtual fs)", args[0])
    }

    fn cmd_touch(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "touch: missing file operand".to_string();
        }
        format!("Created empty file: {}", args.join(", "))
    }

    fn cmd_mkdir(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "mkdir: missing operand".to_string();
        }
        format!("Created directory: {}", args.join(", "))
    }

    fn cmd_rm(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "rm: missing operand".to_string();
        }
        format!("Removed: {}", args.join(", "))
    }

    fn cmd_cp(&self, args: &[&str]) -> String {
        if args.len() < 2 {
            return "cp: missing operand".to_string();
        }
        format!("Copied {} -> {}", args[0], args[1])
    }

    fn cmd_mv(&self, args: &[&str]) -> String {
        if args.len() < 2 {
            return "mv: missing operand".to_string();
        }
        format!("Moved {} -> {}", args[0], args[1])
    }

    fn cmd_grep(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "grep: missing pattern".to_string();
        }
        format!("grep: {}: (not implemented in demo)", args[0])
    }

    fn cmd_find(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "find: missing path".to_string();
        }
        format!("find: {}: (not implemented in demo)", args[0])
    }

    fn cmd_ps(&self) -> String {
        "  PID TTY          TIME CMD\n    1 ?        00:00:00 init\n    2 ?        00:00:00 kthreadd\n  123 ?        00:00:00 wasm-runtime\n  456 pts/0    00:00:00 zsh\n  789 pts/0    00:00:00 ps".to_string()
    }

    fn cmd_kill(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "kill: missing PID".to_string();
        }
        format!("Killed process {}", args[0])
    }

    fn cmd_top(&self) -> String {
        "top - 12:34:56 up 1 day,  2:34,  1 user,  load average: 0.15, 0.10, 0.05\nTasks:  42 total,   1 running,  41 sleeping\n%Cpu(s):  2.3 us,  1.2 sy,  0.0 ni, 96.5 id\nMiB Mem :  8192 total,   6144 free,   1024 used,  1024 buff/cache".to_string()
    }

    fn cmd_df(&self) -> String {
        "Filesystem     1K-blocks    Used Available Use% Mounted on\n/dev/wasm0       1048576  524288    524288  50% /\ntmpfs              524288       0    524288   0% /tmp".to_string()
    }

    fn cmd_free(&self) -> String {
        "              total        used        free      shared  buff/cache   available\nMem:          8192Mi       1024Mi       6144Mi         0Mi       1024Mi       7168Mi\nSwap:            0Mi          0Mi          0Mi".to_string()
    }

    fn cmd_date(&self) -> String {
        #[cfg(target_arch = "wasm32")]
        {
            use web_time::SystemTime;
            let now = SystemTime::now();
            let duration = now.duration_since(web_time::SystemTime::UNIX_EPOCH).unwrap_or_default();
            let secs = duration.as_secs();
            let days = secs / 86400;
            let hours = (secs % 86400) / 3600;
            let mins = (secs % 3600) / 60;
            let secs = secs % 60;
            format!("Day {} {:02}:{:02}:{:02} UTC", days, hours, mins, secs)
        }
        #[cfg(not(target_arch = "wasm32"))]
        "2026-12-14 19:27:34 UTC".to_string()
    }

    fn cmd_rustc(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "rustc: missing input file".to_string();
        }
        format!("Compiling {}...\n   Compiling {} v0.1.0\n   Finished release in 2.34s", args[0], args[0])
    }

    fn cmd_cargo(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "cargo: missing subcommand".to_string();
        }
        match args[0] {
            "build" => "   Compiling wryxos v0.1.0\n   Finished dev in 1.23s".to_string(),
            "run" => "   Running `wryxos`\nHello, WryxOS!".to_string(),
            "test" => "running 3 tests\ntest add ... ok\ntest sub ... ok\ntest mul ... ok\n\ntest result: ok. 3 passed; 0 failed".to_string(),
            "check" => "   Checking wryxos v0.1.0\n   Finished in 0.45s".to_string(),
            "fmt" => "Formatted 12 files".to_string(),
            "clippy" => "   Checking wryxos v0.1.0\n   Finished in 1.12s".to_string(),
            _ => format!("cargo {}: (simulated)", args.join(" ")),
        }
    }

    fn cmd_git(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "usage: git <command>".to_string();
        }
        match args[0] {
            "status" => "On branch main\nYour branch is up to date with 'origin/main'.\nnothing to commit, working tree clean".to_string(),
            "log" => "commit abc1234 (HEAD -> main)\nAuthor: Wryx <wryx@wryxos.dev>\nDate:   Mon Dec 14 19:27:34 2026 +0000\n\n    Initial commit".to_string(),
            "diff" => "No changes".to_string(),
            "add" => "Added files to staging".to_string(),
            "commit" => "[main abc1234] Commit message\n 1 file changed, 10 insertions(+)".to_string(),
            "push" => "Enumerating objects: 5, done.\nCounting objects: 100% (5/5), done.\nWriting objects: 100% (3/3), done.".to_string(),
            "pull" => "Already up to date.".to_string(),
            "branch" => "* main\n  dev\n  feature/wasm".to_string(),
            _ => format!("git {}: (simulated)", args.join(" ")),
        }
    }

    fn cmd_ssh(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "usage: ssh [user@]host".to_string();
        }
        format!("Connecting to {}...\nWelcome to {}!", args[0], args[0])
    }

    fn cmd_curl(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "curl: try 'curl --help'".to_string();
        }
        format!("HTTP/1.1 200 OK\nContent-Type: application/json\n\n{{\"status\": \"ok\", \"url\": \"{}\"}}", args[0])
    }

    fn cmd_wget(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "wget: missing URL".to_string();
        }
        format!("Downloading {}...\nSaved to '{}'", args[0], args[0].split('/').last().unwrap_or("index.html"))
    }

    fn cmd_python(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "Python 3.11.0 (wasm build)\n>>> ".to_string();
        }
        format!("Python: executing {}", args.join(" "))
    }

    fn cmd_node(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "Node.js v20.10.0 (wasm)\n> ".to_string();
        }
        format!("Node: executing {}", args.join(" "))
    }

    fn cmd_npm(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "npm v10.2.0".to_string();
        }
        format!("npm {}: (simulated)", args.join(" "))
    }

    fn cmd_bun(&self, args: &[&str]) -> String {
        format!("bun {}: (simulated)", args.join(" "))
    }

    fn cmd_deno(&self, args: &[&str]) -> String {
        format!("deno {}: (simulated)", args.join(" "))
    }

    fn cmd_go(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "Go version go1.21.0 (wasm)".to_string();
        }
        format!("go {}: (simulated)", args.join(" "))
    }

    fn cmd_zig(&self, args: &[&str]) -> String {
        format!("zig {}: (simulated)", args.join(" "))
    }

    fn cmd_clang(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "clang: missing input file".to_string();
        }
        format!("clang: compiling {}", args[0])
    }

    fn cmd_gcc(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "gcc: missing input file".to_string();
        }
        format!("gcc: compiling {}", args[0])
    }

    fn cmd_make(&self, args: &[&str]) -> String {
        "make: building targets...\n[100%] Built target wryxos".to_string()
    }

    fn cmd_vim(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "VIM - Vi IMproved\n~".to_string();
        }
        format!("vim: editing {}", args[0])
    }

    fn cmd_nano(&self, args: &[&str]) -> String {
        format!("nano {}: (simulated)", args.join(" "))
    }

    fn cmd_emacs(&self, args: &[&str]) -> String {
        format!("emacs {}: (simulated)", args.join(" "))
    }

    fn cmd_man(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "What manual page do you want?".to_string();
        }
        format!("MANUAL PAGE: {}\n\nNot available in demo.", args[0])
    }

    fn cmd_info(&self, args: &[&str]) -> String {
        format!("info: {}: (simulated)", args.join(" "))
    }

    fn cmd_which(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "which: missing command".to_string();
        }
        format!("/usr/bin/{}", args[0])
    }

    fn cmd_whereis(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "whereis: missing command".to_string();
        }
        format!("{}: /usr/bin/{} /usr/share/man/man1/{}.1.gz", args[0], args[0], args[0])
    }

    fn cmd_file(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "file: missing file".to_string();
        }
        format!("{}: ASCII text", args[0])
    }

    fn cmd_stat(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "stat: missing file".to_string();
        }
        format!("  File: {}\n  Size: 1024\tBlocks: 8\tIO Block: 4096\n  Access: (0644/-rw-r--r--)", args[0])
    }

    fn cmd_chmod(&self, args: &[&str]) -> String {
        if args.len() < 2 {
            return "chmod: missing operand".to_string();
        }
        format!("Changed permissions of {} to {}", args[1], args[0])
    }

    fn cmd_chown(&self, args: &[&str]) -> String {
        if args.len() < 2 {
            return "chown: missing operand".to_string();
        }
        format!("Changed owner of {} to {}", args[1], args[0])
    }

    fn cmd_ln(&self, args: &[&str]) -> String {
        if args.len() < 2 {
            return "ln: missing operand".to_string();
        }
        format!("Created link {} -> {}", args[1], args[0])
    }

    fn cmd_tar(&self, args: &[&str]) -> String {
        format!("tar {}: (simulated)", args.join(" "))
    }

    fn cmd_gzip(&self, args: &[&str]) -> String {
        format!("gzip {}: (simulated)", args.join(" "))
    }

    fn cmd_gunzip(&self, args: &[&str]) -> String {
        format!("gunzip {}: (simulated)", args.join(" "))
    }

    fn cmd_unzip(&self, args: &[&str]) -> String {
        format!("unzip {}: (simulated)", args.join(" "))
    }

    fn cmd_ssh_keygen(&self, args: &[&str]) -> String {
        "Generating public/private ed25519 key pair.\nYour identification has been saved in /home/wryx/.ssh/id_ed25519".to_string()
    }

    fn cmd_openssl(&self, args: &[&str]) -> String {
        format!("openssl {}: (simulated)", args.join(" "))
    }

    fn cmd_base64(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "base64: missing input".to_string();
        }
        // Simple base64 encoding simulation
        format!("base64: {}", args[0])
    }

    fn cmd_md5sum(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "md5sum: missing file".to_string();
        }
        format!("d41d8cd98f00b204e9800998ecf8427e  {}", args[0])
    }

    fn cmd_sha256sum(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "sha256sum: missing file".to_string();
        }
        format!("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  {}", args[0])
    }

    fn cmd_history(&self) -> String {
        let mut out = String::new();
        for (i, cmd) in self.history.iter().enumerate() {
            out.push_str(&format!("{:4}  {}\n", i + 1, cmd));
        }
        out
    }

    fn cmd_alias(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "alias ll='ls -la'\nalias la='ls -A'\nalias l='ls -CF'".to_string();
        }
        format!("alias {}: (simulated)", args.join(" "))
    }

    fn cmd_export(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "export PATH=/usr/local/bin:/usr/bin:/bin".to_string();
        }
        format!("export {}: (simulated)", args.join(" "))
    }

    fn cmd_env(&self) -> String {
        "PATH=/usr/local/bin:/usr/bin:/bin\nHOME=/home/wryx\nUSER=wryx\nSHELL=/bin/zsh\nTERM=xterm-256color".to_string()
    }

    fn cmd_set(&self, args: &[&str]) -> String {
        "Set shell options".to_string()
    }

    fn cmd_unset(&self, args: &[&str]) -> String {
        "Unset variable".to_string()
    }

    fn cmd_source(&self, args: &[&str]) -> String {
        if args.is_empty() {
            return "source: missing file".to_string();
        }
        format!("source: reading {}", args[0])
    }

    pub fn set_input(&mut self, input: String) {
        self.input_buffer = input;
    }

    pub fn take_input(&mut self) -> String {
        core::mem::take(&mut self.input_buffer)
    }

    pub fn history_navigate(&mut self, direction: i32) -> String {
        if self.history.is_empty() {
            return String::new();
        }
        if direction > 0 {
            if self.history_index > 0 {
                self.history_index -= 1;
            }
        } else {
            if self.history_index < self.history.len() {
                self.history_index += 1;
            }
        }
        if self.history_index < self.history.len() {
            self.history[self.history_index].clone()
        } else {
            String::new()
        }
    }

    pub fn get_buffer(&self) -> &[String] {
        &self.buffer
    }

    pub fn get_prompt(&self) -> &str {
        &self.prompt
    }

    pub fn get_cwd(&self) -> &str {
        &self.cwd
    }
}