//! Virtual filesystem for the KERNEXT shell running inside WryxOS.
//!
//! WASM has no real filesystem, so the shell operates on an in-memory tree
//! that mirrors the pasted `terminal/` project inside the VM.

#[derive(Clone)]
pub struct FsEntry {
    pub name: String,
    pub kind: String, // "dir" | "file"
    pub size: String,
    pub modified: String,
    pub permissions: String,
}

impl FsEntry {
    pub fn dir(name: &str) -> Self {
        Self {
            name: name.into(),
            kind: "dir".into(),
            size: "4096".into(),
            modified: "Dec 16 09:12".into(),
            permissions: "drwxr-xr-x".into(),
        }
    }

    pub fn file(name: &str, size: &str, content: Option<&str>) -> Self {
        Self {
            name: name.into(),
            kind: "file".into(),
            size: content.map_or(size.into(), |c| c.len().to_string()),
            modified: "Dec 16 09:12".into(),
            permissions: "-rw-r--r--".into(),
        }
    }
}

#[derive(Clone)]
pub struct KernelFs {
    pub cwd: String,
    pub entries: Vec<(String, Vec<FsEntry>)>,
    pub files: Vec<(String, String)>,
    /// Editor file ids attached to virtual paths. UI metadata only; the VFS
    /// remains authoritative for names, kinds, metadata and contents.
    pub linked: Vec<(String, String)>,
    pub history: Vec<String>,
    pub vars: Vec<(String, String)>,
    pub exported: Vec<String>,
    pub jobs: Vec<(i32, String, String)>, // id, status, command
}

impl KernelFs {
    pub fn new() -> Self {
        let mut entries: Vec<(String, Vec<FsEntry>)> = Vec::new();
        let mut files: Vec<(String, String)> = Vec::new();
        let mut add = |path: &str, list: Vec<FsEntry>| entries.push((path.to_string(), list));
        let dir = FsEntry::dir;
        let file = |name: &str, size: &str| FsEntry::file(name, size, None);
        let text = |name: &str, content: &str| FsEntry::file(name, "0", Some(content));

        let hub = "/home/wryx/projects/wryxhub";
        let term = format!("{hub}/terminal");

        add("/home/wryx", vec![
            dir("Desktop"),
            dir("Documents"),
            dir("downloads"),
            dir("projects"),
            text(".bashrc", "# ~/.bashrc\nexport PS1=\"kernext \\w $ \""),
            text("notes.txt", "KERNEXT dev notes — build, execute, innovate."),
        ]);
        add("/home/wryx/Desktop", vec![file("WryxCode.desktop", "412")]);
        add("/home/wryx/Documents", vec![
            text("architecture-notes.md", "# Architecture\n\nshell-core -> shell-builtins -> shell-runtime."),
        ]);
        add("/home/wryx/downloads", vec![file("ubuntu-24.04-cloud.tar.zst", "4194304")]);
        add("/home/wryx/projects", vec![dir("wryxhub"), dir("sandbox")]);
        add(hub, vec![
            dir("convex"),
            dir("src"),
            dir("public"),
            dir("terminal"),
            text("package.json", "{\n  \"name\": \"wryxhub\",\n  \"private\": true\n}"),
            text("README.md", "# WryxHub\n\nOne Space. Every Conversation."),
        ]);
        add(&format!("{hub}/src"), vec![
            dir("components"),
            dir("views"),
            dir("devzone"),
            text("App.tsx", "export default function App() { return null; }"),
            text("main.tsx", "import App from './App';"),
        ]);
        add(&format!("{hub}/convex"), vec![
            text("schema.ts", "export default defineSchema({});"),
            text("chat.ts", "export const list = query({ handler: () => [] });"),
            text("http.ts", "httpRouter.route({ path: '/' });"),
        ]);
        add(&term, vec![
            dir("apps"),
            dir("crates"),
            dir("docs"),
            dir("scripts"),
            dir("core"),
            text("Cargo.toml", "[workspace]\nmembers = [\"apps/shell-cli\", \"crates/*\"]"),
            text("AGENTS.md", "KERNEXT — The Next Core of Computing.\nOPEN · POWERFUL · INDEPENDENT"),
            text("README.md", "# KERNEXT\n\nBuild. Execute. Innovate."),
        ]);
        add(&format!("{term}/crates"), vec![
            dir("shell-core"),
            dir("shell-builtins"),
            dir("shell-runtime"),
            dir("shell-config"),
            dir("shell-api"),
            dir("shell-line-editor"),
        ]);
        add(&format!("{term}/crates/shell-core"), vec![
            dir("src"),
            text("Cargo.toml", "[package]\nname = \"shell-core\""),
        ]);
        add(&format!("{term}/crates/shell-core/src"), vec![
            text("lib.rs", "pub const SHELL_NAME: &str = \"kernext\";\npub const PRODUCT_NAME: &str = \"KERNEXT\";"),
        ]);
        add(&format!("{term}/apps"), vec![
            dir("shell-cli"),
            dir("shell-server"),
            dir("web"),
            dir("desktop"),
        ]);
        add(&format!("{term}/core"), vec![dir("src"), text("Cargo.toml", "[package]\nname = \"kernext-core\"")]);
        add(&format!("{term}/core/src"), vec![
            text("lib.rs", "// KERNEXT core compiled to WASM for the WryxOS terminal."),
        ]);

        // File contents are also addressable by absolute path.
        files.push(("/home/wryx/projects/wryxhub/README.md".into(), "# WryxHub\n\nOne Space. Every Conversation.".into()));
        files.push(("/home/wryx/.bashrc".into(), "# ~/.bashrc\nexport PS1=\"kernext \\w $ \"".into()));
        files.push((format!("{term}/Cargo.toml"), "[workspace]\nmembers = [\"apps/shell-cli\", \"crates/*\"]".into()));

        Self {
            cwd: hub.to_string(),
            entries,
            files,
            linked: Vec::new(),
            history: Vec::new(),
            vars: vec![
                ("HOME".into(), "/home/wryx".into()),
                ("USER".into(), "kernext".into()),
                ("SHELL".into(), "/usr/bin/kernext".into()),
                ("TERM".into(), "wryxterm-256color".into()),
            ],
            exported: vec!["HOME".into(), "USER".into(), "SHELL".into(), "TERM".into()],
            jobs: Vec::new(),
        }
    }

    pub fn get_dir(&self, path: &str) -> Option<&Vec<FsEntry>> {
        self.entries.iter().find(|(p, _)| p == path).map(|(_, e)| e)
    }

    pub fn get_dir_mut(&mut self, path: &str) -> Option<&mut Vec<FsEntry>> {
        self.entries.iter_mut().find(|(p, _)| p == path).map(|(_, e)| e)
    }

    pub fn has_dir(&self, path: &str) -> bool {
        self.get_dir(path).is_some()
    }

    pub fn has_entry(&self, path: &str) -> bool {
        let (parent, name) = split_path(path);
        self.get_dir(&parent)
            .is_some_and(|entries| entries.iter().any(|e| e.name == name))
    }

    pub fn entry(&self, path: &str) -> Option<&FsEntry> {
        let (parent, name) = split_path(path);
        self.get_dir(&parent).and_then(|entries| entries.iter().find(|e| e.name == name))
    }

    pub fn entry_mut(&mut self, path: &str) -> Option<&mut FsEntry> {
        let (parent, name) = split_path(path);
        self.get_dir_mut(&parent).and_then(|entries| entries.iter_mut().find(|e| e.name == name))
    }

    pub fn file_content(&self, path: &str) -> Option<String> {
        if let Some((_, content)) = self.files.iter().find(|(p, _)| p == path) {
            return Some(content.clone());
        }
        let entry = self.entry(path)?;
        if entry.kind != "file" {
            return None;
        }
        // Content may be stored inline in the entry when created by `text`.
        self.inline_content(path)
    }

    fn inline_content(&self, path: &str) -> Option<String> {
        // `text()` entries are registered in `files` under their absolute path
        // when they are seeded; fall back to a short placeholder.
        let (_, name) = split_path(path);
        match name.as_str() {
            "package.json" => Some("{\n  \"name\": \"wryxhub\",\n  \"private\": true\n}".into()),
            "README.md" => Some("# WryxHub\n\nOne Space. Every Conversation.".into()),
            ".bashrc" => Some("# ~/.bashrc\nexport PS1=\"kernext \\w $ \"".into()),
            "notes.txt" => Some("KERNEXT dev notes — build, execute, innovate.".into()),
            "Cargo.toml" => Some("[workspace]\nmembers = [\"apps/shell-cli\", \"crates/*\"]".into()),
            "AGENTS.md" => Some("KERNEXT — The Next Core of Computing.".into()),
            "lib.rs" => Some("pub const SHELL_NAME: &str = \"kernext\";".into()),
            "App.tsx" => Some("export default function App() { return null; }".into()),
            "main.tsx" => Some("import App from './App';".into()),
            "schema.ts" => Some("export default defineSchema({});".into()),
            "chat.ts" => Some("export const list = query({ handler: () => [] });".into()),
            "http.ts" => Some("httpRouter.route({ path: '/' });".into()),
            "architecture-notes.md" => Some("# Architecture\n\nshell-core -> shell-builtins -> shell-runtime.".into()),
            _ => None,
        }
    }

    pub fn add_file_content(&mut self, path: &str, content: String) {
        if let Some((_, existing)) = self.files.iter_mut().find(|(p, _)| p == path) {
            *existing = content;
        } else {
            self.files.push((path.to_string(), content));
        }
    }

    pub fn linked_id(&self, path: &str) -> Option<String> {
        self.linked.iter().find(|(p, _)| p == path).map(|(_, id)| id.clone())
    }

    pub fn set_linked_id(&mut self, path: &str, id: Option<&str>) {
        self.linked.retain(|(p, _)| p != path);
        if let Some(id) = id {
            self.linked.push((path.to_string(), id.to_string()));
        }
    }

    pub fn remove_path_links(&mut self, path: &str) {
        self.linked.retain(|(p, _)| p != path && !p.starts_with(&format!("{path}/")));
    }
}

pub fn split_path(path: &str) -> (String, String) {
    let trimmed = path.trim_end_matches('/');
    match trimmed.rfind('/') {
        Some(i) if i == 0 => ("/".to_string(), trimmed[1..].to_string()),
        Some(i) => (trimmed[..i].to_string(), trimmed[i + 1..].to_string()),
        None => (".".to_string(), trimmed.to_string()),
    }
}

pub fn resolve_path(cwd: &str, target: &str) -> String {
    if target.is_empty() || target == "~" {
        return "/home/wryx".to_string();
    }
    if target.starts_with("~/") {
        let rest = target[2..].trim_end_matches('/');
        if rest.is_empty() {
            return "/home/wryx".to_string();
        }
        return format!("/home/wryx/{rest}");
    }
    let mut parts: Vec<String> = if target.starts_with('/') {
        Vec::new()
    } else {
        cwd.split('/')
            .filter(|p| !p.is_empty())
            .map(|p| p.to_string())
            .collect()
    };
    for part in target.split('/') {
        if part.is_empty() || part == "." {
            continue;
        }
        if part == ".." {
            parts.pop();
        } else {
            parts.push(part.to_string());
        }
    }
    if parts.is_empty() {
        "/".to_string()
    } else {
        format!("/{}", parts.join("/"))
    }
}

pub fn format_cwd(cwd: &str) -> String {
    if cwd == "/home/wryx" {
        return "~".to_string();
    }
    if let Some(rest) = cwd.strip_prefix("/home/wryx/") {
        return format!("~/{rest}");
    }
    cwd.to_string()
}
