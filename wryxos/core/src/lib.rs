use std::cell::RefCell;

#[derive(Clone)]
pub struct FsEntry {
    pub name: String,
    pub kind: String, // "dir" | "file"
    pub size: String,
    pub modified: String,
    pub permissions: String,
}

#[derive(Clone)]
pub struct OsState {
    pub cwd: String,
    pub entries: Vec<(String, Vec<FsEntry>)>, // (dir_path, entries)
    pub history: Vec<String>,
}

impl OsState {
    pub fn new() -> Self {
        let mut entries: Vec<(String, Vec<FsEntry>)> = Vec::new();
        let mut add = |path: &str, list: Vec<FsEntry>| {
            entries.push((path.to_string(), list));
        };
        let dir = |name: &str, modified: &str| FsEntry { name: name.into(), kind: "dir".into(), size: "4096".into(), modified: modified.into(), permissions: "drwxr-xr-x".into() };
        let file = |name: &str, size: &str, modified: &str, perm: &str| FsEntry { name: name.into(), kind: "file".into(), size: size.into(), modified: modified.into(), permissions: perm.into() };

        add("/home/wryx", vec![dir("projects","Dec 14 07:08"), dir("downloads","Dec 10 09:20"), dir(".config","Dec 12 18:11"), file(".bashrc","220","Nov 28 11:00","-rw-r--r--"), file("notes.txt","1842","Dec 13 21:14","-rw-r--r--")]);
        add("/home/wryx/projects", vec![dir("wryxhub","Dec 14 07:12"), dir("sandbox","Dec 08 15:40")]);
        add("/home/wryx/projects/wryxhub", vec![dir("convex","Dec 14 07:04"), dir("src","Dec 14 07:08"), dir("public","Dec 11 10:02"), file("package.json","1842","Dec 14 06:58","-rw-r--r--"), file("tsconfig.json","938","Dec 10 12:00","-rw-r--r--"), file("README.md","3421","Dec 09 09:10","-rw-r--r--"), file(".env.local","214","Dec 14 07:00","-rw-------")]);
        add("/home/wryx/projects/wryxhub/src", vec![dir("components","Dec 14 07:08"), dir("views","Dec 13 16:22"), dir("lib","Dec 13 16:22"), file("App.tsx","48210","Dec 14 07:08","-rw-r--r--"), file("main.tsx","912","Dec 12 13:44","-rw-r--r--"), file("index.css","6380","Dec 12 13:44","-rw-r--r--")]);
        add("/home/wryx/projects/wryxhub/convex", vec![file("schema.ts","6210","Dec 14 06:50","-rw-r--r--"), file("chat.ts","4102","Dec 14 07:01","-rw-r--r--"), file("watchParty.ts","2880","Dec 14 07:04","-rw-r--r--"), file("http.ts","3540","Dec 13 19:32","-rw-r--r--")]);

        Self { cwd: "/home/wryx/projects/wryxhub".to_string(), entries, history: Vec::new() }
    }

    fn get_dir(&self, path: &str) -> Option<&Vec<FsEntry>> {
        self.entries.iter().find(|(p, _)| p == path).map(|(_, e)| e)
    }
    fn get_dir_mut(&mut self, path: &str) -> Option<&mut Vec<FsEntry>> {
        self.entries.iter_mut().find(|(p, _)| p == path).map(|(_, e)| e)
    }
    fn has_dir(&self, path: &str) -> bool { self.get_dir(path).is_some() }
}

thread_local! {
    static STATE: RefCell<OsState> = RefCell::new(OsState::new());
}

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
fn jstr(s: &str) -> String { format!("\"{}\"", json_escape(s)) }

fn resolve_path(cwd: &str, target: &str) -> String {
    if target.is_empty() || target == "~" { return "/home/wryx".to_string(); }
    if target.starts_with("~/") {
        let rest = target[2..].trim_end_matches('/');
        if rest.is_empty() { return "/home/wryx".to_string(); }
        return format!("/home/wryx/{}", rest);
    }
    let mut parts: Vec<String> = if target.starts_with('/') { Vec::new() } else { cwd.split('/').filter(|p| !p.is_empty()).map(|p| p.to_string()).collect() };
    for part in target.split('/') {
        if part.is_empty() || part == "." { continue; }
        if part == ".." { parts.pop(); } else { parts.push(part.to_string()); }
    }
    if parts.is_empty() { "/".to_string() } else { format!("/{}", parts.join("/")) }
}

fn format_cwd(cwd: &str) -> String {
    if cwd == "/home/wryx" { return "~".to_string(); }
    if let Some(rest) = cwd.strip_prefix("/home/wryx/") { return format!("~/{}", rest); }
    cwd.to_string()
}

fn lines_json(lines: Vec<(String, String)>) -> String {
    let mut out = String::from("[");
    for (i, (kind, text)) in lines.iter().enumerate() {
        if i > 0 { out.push(','); }
        out.push_str("{\"kind\":");
        out.push_str(&jstr(kind));
        out.push_str(",\"text\":");
        out.push_str(&jstr(text));
        out.push('}');
    }
    out.push(']');
    out
}

fn ok_result(cwd: &str, lines: Vec<(String,String)>, clear: bool) -> String {
    format!("{{\"ok\":true,\"cwd\":{},\"clear\":{},\"lines\":{}}}", jstr(cwd), if clear {"true"} else {"false"}, lines_json(lines))
}
fn err_result(cwd: &str, msg: &str) -> String {
    ok_result(cwd, vec![("error".to_string(), msg.to_string())], false)
}

fn exec_in_state(state: &mut OsState, raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() { return ok_result(&state.cwd, vec![], false); }
    state.history.insert(0, trimmed.to_string());
    if state.history.len() > 200 { state.history.truncate(200); }

    if trimmed == "clear" { return ok_result(&state.cwd, vec![], true); }

    let parts: Vec<&str> = trimmed.split_whitespace().collect();
    let cmd = parts.get(0).copied().unwrap_or("");
    let arg = if parts.len() > 1 { parts[1..].join(" ") } else { String::new() };
    let arg_str = arg.as_str();

    match cmd {
        "help" => ok_result(&state.cwd, vec![("output".into(), "Commands: ls, ls -la, cd <dir>, pwd, cat <file>, mkdir <name>, whoami, uname -a, neofetch, df -h, free -h, ps, systemctl status, date, uptime, echo, clear".into())], false),
        "pwd" => ok_result(&state.cwd, vec![("output".into(), state.cwd.clone())], false),
        "whoami" => ok_result(&state.cwd, vec![("output".into(), "wryx".into())], false),
        "date" => ok_result(&state.cwd, vec![("output".into(), "Mon Dec 16 00:00:00 UTC 2026".into())], false),
        "uptime" => ok_result(&state.cwd, vec![("output".into(), "07:18:22 up 4:18, 1 user, load average: 0.42, 0.38, 0.31".into())], false),
        "uname" => ok_result(&state.cwd, vec![("output".into(), "Linux wryxos-vm 6.8.0-45-generic #45-Ubuntu SMP x86_64 GNU/Linux".into())], false),
        "neofetch" => ok_result(&state.cwd, vec![
            ("success".into(), "wryx@wryxos-vm".into()),
            ("output".into(), "OS: Ubuntu 24.04.1 LTS (WryxOS Cloud VM) x86_64".into()),
            ("output".into(), "Kernel: 6.8.0-45-generic - KVM Namespace".into()),
            ("output".into(), "CPU: 4 vCPU - Mem: 3.8 / 8.0 GB".into()),
            ("output".into(), "Display: noVNC RFB 3.8 - TightPNG - 14ms".into()),
        ], false),
        "df" => ok_result(&state.cwd, vec![("output".into(), "Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        64G 18.4G 45.6G  29% /home/wryx".into())], false),
        "free" => ok_result(&state.cwd, vec![("output".into(), "Mem: 8.0Gi total - 3.8Gi used - 4.2Gi available".into())], false),
        "ls" => {
            let target = if arg_str.is_empty() || arg_str.starts_with('-') { state.cwd.clone() } else { resolve_path(&state.cwd, arg_str) };
            let entries_opt = state.get_dir(&target).cloned();
            match entries_opt {
                None => err_result(&state.cwd, &format!("ls: cannot access '{}': No such file or directory", arg_str)),
                Some(entries) => {
                    if arg_str.contains("-l") {
                        let mut lines = Vec::new();
                        for e in entries.iter() {
                            let name = if e.kind == "dir" { format!("{}/", e.name) } else { e.name.clone() };
                            lines.push(("output".into(), format!("{}  wryx wryx  {:>6} {} {}", e.permissions, e.size, e.modified, name)));
                        }
                        ok_result(&state.cwd, lines, false)
                    } else {
                        let names: Vec<String> = entries.iter().map(|e| if e.kind == "dir" { format!("{}/", e.name) } else { e.name.clone() }).collect();
                        ok_result(&state.cwd, vec![("output".into(), names.join("  "))], false)
                    }
                }
            }
        }
        "cd" => {
            let target = if arg_str.is_empty() { "/home/wryx".to_string() } else { resolve_path(&state.cwd, arg_str) };
            if state.has_dir(&target) {
                state.cwd = target.clone();
                ok_result(&state.cwd, vec![], false)
            } else {
                err_result(&state.cwd, &format!("bash: cd: {}: No such file or directory", arg_str))
            }
        }
        "mkdir" => {
            if arg_str.is_empty() { return err_result(&state.cwd, "mkdir: missing operand"); }
            let target = resolve_path(&state.cwd, arg_str);
            if state.has_dir(&target) { return err_result(&state.cwd, &format!("mkdir: cannot create directory '{}': File exists", arg_str)); }
            let parent = {
                let mut parts: Vec<&str> = target.split('/').filter(|p| !p.is_empty()).collect();
                parts.pop();
                if parts.is_empty() { "/".to_string() } else { format!("/{}", parts.join("/")) }
            };
            let name = target.rsplit('/').next().unwrap_or(arg_str).to_string();
            if let Some(parent_entries) = state.get_dir_mut(&parent) {
                parent_entries.push(FsEntry { name: name.clone(), kind: "dir".into(), size: "4096".into(), modified: "Dec 16 00:00".into(), permissions: "drwxr-xr-x".into() });
                state.entries.push((target.clone(), vec![]));
                ok_result(&state.cwd, vec![("success".into(), format!("Created directory '{}' in {}", name, format_cwd(&state.cwd)))], false)
            } else {
                err_result(&state.cwd, &format!("mkdir: cannot create directory '{}': No such file or directory", arg_str))
            }
        }
        "cat" => {
            let name = if arg_str.is_empty() { "" } else { arg_str };
            if name.is_empty() { return err_result(&state.cwd, "cat: missing file operand"); }
            let content = match name {
                "package.json" | "/home/wryx/projects/wryxhub/package.json" => Some("{\n  \"name\": \"wryxhub\",\n  \"version\": \"0.0.0\",\n  \"private\": true\n}"),
                "README.md" | "/home/wryx/projects/wryxhub/README.md" => Some("# WryxHub\n\nOne Space. Every Conversation."),
                ".bashrc" | "/home/wryx/.bashrc" => Some("# ~/.bashrc\nexport PS1=\"\\u@wryxos-vm:\\w$ \""),
                "notes.txt" | "/home/wryx/notes.txt" => Some("WryxOS demo notes."),
                _ => None,
            };
            match content {
                Some(text) => {
                    let lines: Vec<(String,String)> = text.lines().map(|l| ("output".into(), l.to_string())).collect();
                    ok_result(&state.cwd, lines, false)
                }
                None => err_result(&state.cwd, &format!("cat: {}: No such file or directory", name))
            }
        }
        "echo" => ok_result(&state.cwd, vec![("output".into(), arg_str.to_string())], false),
        "ps" => ok_result(&state.cwd, vec![
            ("output".into(), "PID    USER   %CPU   MEM     COMMAND".into()),
            ("output".into(), "1188   wryx   11.8%  264MB   /usr/bin/x11vnc -display :0".into()),
            ("output".into(), "1042   wryx    4.2%  172MB   node wryx-agent.js".into()),
            ("output".into(), "1409   wryx    0.3%    5MB   -bash".into()),
        ], false),
        "systemctl" => ok_result(&state.cwd, vec![
            ("success".into(), "* x11vnc.service - WryxOS Remote Framebuffer Daemon (active, running)".into()),
            ("success".into(), "* novnc-proxy.service - Authenticated WebSocket Tunnel (active, running)".into()),
        ], false),
        _ => err_result(&state.cwd, &format!("{}: command not found", cmd)),
    }
}

fn history_navigate(direction: i32, index: i32) -> (String, i32) {
    STATE.with(|s| {
        let st = s.borrow();
        let len = st.history.len() as i32;
        if len == 0 { return (String::new(), -1); }
        let next = if direction > 0 { (index + 1).min(len - 1) } else { index - 1 };
        if next < 0 { return (String::new(), -1); }
        (st.history[next as usize].clone(), next)
    })
}

// ---- C ABI exports (for wasm32) ----
struct OutBuf(RefCell<Vec<u8>>);
thread_local! { static OUT: OutBuf = OutBuf(RefCell::new(Vec::new())); }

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
    if !ptr.is_null() && len > 0 { unsafe { drop(Vec::from_raw_parts(ptr, 0, len)); } }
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
    STATE.with(|s| { *s.borrow_mut() = OsState::new(); });
}

#[no_mangle]
pub extern "C" fn wryx_get_cwd() -> i32 {
    let cwd = STATE.with(|s| s.borrow().cwd.clone());
    set_out(cwd)
}

#[no_mangle]
pub extern "C" fn wryx_set_cwd(ptr: *const u8, len: i32) -> i32 {
    if ptr.is_null() || len <= 0 { return 0; }
    let cwd = unsafe { std::str::from_utf8_unchecked(std::slice::from_raw_parts(ptr, len as usize)) };
    STATE.with(|s| { s.borrow_mut().cwd = cwd.to_string(); });
    1
}

#[no_mangle]
pub extern "C" fn wryx_exec(ptr: *const u8, len: i32) -> i32 {
    if ptr.is_null() || len <= 0 { return set_out(err_result("/home/wryx", "empty command")); }
    let cmd = unsafe { std::str::from_utf8_unchecked(std::slice::from_raw_parts(ptr, len as usize)) };
    let result = STATE.with(|s| {
        let mut st = s.borrow_mut();
        exec_in_state(&mut st, cmd)
    });
    set_out(result)
}

#[no_mangle]
pub extern "C" fn wryx_history(_ptr: *const u8, _len: i32, direction: i32, index: i32) -> i32 {
    let (value, next_index) = history_navigate(direction, index);
    set_out(format!("{{\"value\":{},\"index\":{}}}", jstr(&value), next_index))
}
