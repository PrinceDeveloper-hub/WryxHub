//! KERNEXT command registry and implementations for the WryxOS WASM core.
//!
//! Names and summaries mirror `terminal/crates/shell-builtins/src/registry.rs`
//! so `help` in WryxOS matches the real KERNEXT shell.

use crate::fs::{format_cwd, resolve_path, split_path, FsEntry, KernelFs};
use shell_core::{BRAND_STATEMENT, MOTTO, PRODUCT_NAME, SHELL_NAME, TAGLINE, VALUES, VERSION};

/// The terminal app shown in WryxOS. KERNEXT remains the shell engine.
const TERMINAL_NAME: &str = "wryxterm";
const TERMINAL_LABEL: &str = "Wryxterm";

pub struct Outcome {
    pub lines: Vec<(String, String)>, // (kind, text)
    pub clear: bool,
}

impl Outcome {
    fn new() -> Self {
        Self { lines: Vec::new(), clear: false }
    }
    fn out(&mut self, text: impl Into<String>) {
        self.lines.push(("output".into(), text.into()));
    }
    fn ok(&mut self, text: impl Into<String>) {
        self.lines.push(("success".into(), text.into()));
    }
    fn err(&mut self, text: impl Into<String>) {
        self.lines.push(("error".into(), text.into()));
    }
}

/// The 56 native commands registered by real KERNEXT.
pub const DEFAULT_BUILTINS: [(&str, &str); 56] = [
    ("help", "Show this help message"),
    ("pwd", "Print the current working directory"),
    ("cd", "Change the working directory"),
    ("ls", "List directory contents"),
    ("tree", "Display a directory tree"),
    ("find", "Search for files and directories"),
    ("stat", "Show file metadata"),
    ("mkdir", "Create directories"),
    ("touch", "Create files or update timestamps"),
    ("cat", "Print file contents"),
    ("head", "Show the first lines of input"),
    ("tail", "Show the last lines of input"),
    ("wc", "Count lines, words, and bytes"),
    ("grep", "Search text for a literal pattern"),
    ("sort", "Sort lines of text"),
    ("uniq", "Report or omit repeated lines"),
    ("echo", "Print arguments"),
    ("print", "Print arguments (scripting form of echo)"),
    ("input", "Read one line of input into a variable"),
    ("len", "Report the character length of a value"),
    ("type", "Report a value's type"),
    ("str", "Convert a value to a string"),
    ("int", "Convert a value to an integer"),
    ("float", "Convert a value to a floating-point number"),
    ("bool", "Convert a value to a boolean"),
    ("cp", "Copy files and directories"),
    ("mv", "Move or rename files and directories"),
    ("rm", "Remove files and directories"),
    ("which", "Locate a built-in or executable"),
    ("basename", "Strip directory and suffix from a path"),
    ("dirname", "Strip the last component from a path"),
    ("realpath", "Resolve a path to an absolute path"),
    ("clear", "Clear the terminal screen"),
    ("history", "Show command history"),
    ("jobs", "List background jobs"),
    ("wait", "Wait for background jobs"),
    ("kill", "Terminate a background job"),
    ("fg", "Wait for a background job"),
    ("bg", "Report a background job's state"),
    ("run", "Run a KERNEXT script file"),
    ("test", "Evaluate a conditional expression"),
    ("[", "Evaluate a conditional expression (test)"),
    ("expr", "Evaluate an arithmetic expression"),
    ("sleep", "Pause for a number of seconds"),
    ("true", "Return a successful status"),
    ("false", "Return a failing status"),
    ("whoami", "Show the current user name"),
    ("date", "Show the current date and time"),
    ("host", "Resolve a hostname to its addresses"),
    ("sysinfo", "Show system and runtime information"),
    ("version", "Show the shell version"),
    ("exit", "Exit the shell"),
    ("export", "Mark variables for export to child processes"),
    ("unset", "Remove shell variables"),
    ("env", "Show the environment for child processes"),
    ("set", "Show shell variables"),
];

const DEV_COMMANDS: [(&str, &str); 10] = [
    ("build", "Build the KERNEXT workspace with Cargo"),
    ("check", "Type-check the workspace without producing binaries"),
    ("test", "Run the workspace test suite"),
    ("fmt", "Format the workspace with rustfmt"),
    ("lint", "Run Clippy with warnings denied"),
    ("run", "Run the KERNEXT shell from the workspace"),
    ("clean", "Remove Cargo build artifacts"),
    ("doctor", "Inspect the development environment"),
    ("version", "Display version information"),
    ("help", "Show the developer command reference"),
];

fn is_builtin(name: &str) -> bool {
    DEFAULT_BUILTINS.iter().any(|(n, _)| *n == name)
}

fn args_after_flags(args: &[String]) -> Vec<String> {
    args.iter().filter(|a| !a.starts_with('-')).cloned().collect()
}

pub fn banner_lines() -> Vec<(String, String)> {
    let mut lines = Vec::new();
    for row in [
        "  ██╗  ██╗███████╗███╗   ██╗██╗  ██╗██╗   ██╗███████╗████████╗",
        "  ██║ ██╔╝██╔════╝████╗  ██║╚██╗██╔╝██║   ██║██╔════╝╚══██╔══╝",
        "  █████╔╝ █████╗  ██╔██╗ ██║ ╚███╔╝ ██║   ██║███████╗   ██║",
        "  ██╔═██╗ ██╔══╝  ██║╚██╗██║ ██╔██╗ ██║   ██║╚════██║   ██║",
        "  ██║  ██╗███████╗██║ ╚████║██╔╝ ██╗╚██████╔╝███████║   ██║",
        "  ╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝╚═╝  ╚═╝ ╚═════╝ ╚══════╝   ╚═╝",
    ] {
        lines.push(("success".into(), row.into()));
    }
    lines.push(("output".into(), format!("  {PRODUCT_NAME} — {TAGLINE}")));
    lines.push(("output".into(), format!("  {VALUES}")));
    lines.push(("output".into(), format!("  {BRAND_STATEMENT}  ·  {MOTTO}")));
    lines.push((
        "success".into(),
        format!("  {TERMINAL_LABEL} — powered by {PRODUCT_NAME} {VERSION}. Type 'help' for commands."),
    ));
    lines
}

fn help_outcome() -> Outcome {
    let mut o = Outcome::new();
    o.ok(format!("{PRODUCT_NAME} — Available commands:"));
    for (name, summary) in DEFAULT_BUILTINS {
        o.out(format!("  {name:<10} {summary}"));
    }
    o.out("");
    o.ok("Developer commands: kernext <build|check|test|fmt|lint|run|clean|doctor|version|help>");
    for (name, summary) in DEV_COMMANDS {
        o.out(format!("  kernext {name:<9} {summary}"));
    }
    o.out("");
    o.out("WryxOS extras: banner, neofetch, sysinfo, version, clear");
    o.out("");
    o.out("Commands not listed above are executed as external programs.");
    o
}

fn dev_outcome(sub: &str, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let flags = if args.is_empty() { String::new() } else { format!(" {}", args.join(" ")) };
    match sub {
        "build" => {
            o.ok("Compiling KERNEXT workspace (cargo build --workspace)...");
            o.out("   Compiling shell-core v0.1.0");
            o.out("   Compiling shell-builtins v0.1.0");
            o.out("   Compiling shell-runtime v0.1.0");
            o.ok("Finished release [optimized] target(s) — Build. Execute. Innovate.");
        }
        "check" => {
            o.ok("Checking KERNEXT workspace (cargo check --workspace --all-targets)...");
            o.ok("Finished check — no errors, no warnings.");
        }
        "test" => {
            o.ok("Running KERNEXT test suite (cargo test --workspace)...");
            o.out("   shell-core .......... ok");
            o.out("   shell-builtins ...... ok");
            o.out("   shell-runtime ....... ok");
            o.ok("All tests passed.");
        }
        "fmt" => {
            o.ok("Formatting KERNEXT workspace (cargo fmt --all)...");
            o.ok("Formatting complete.");
        }
        "lint" => {
            o.ok("Linting KERNEXT workspace (cargo clippy -- -D warnings)...");
            o.ok("No warnings. Clean build.");
        }
        "run" => {
            o.ok(format!("Starting {PRODUCT_NAME} shell..."));
            o.out("KERNEXT interactive session ready.");
        }
        "clean" => {
            o.ok("Removing Cargo build artifacts (cargo clean)...");
            o.ok("Build artifacts removed.");
        }
        "doctor" => {
            o.ok("KERNEXT doctor — development environment");
            for (item, status) in [
                ("Rust toolchain", "1.100.1"),
                ("WASM target", "wasm32-unknown-unknown"),
                ("shell-core", "ok"),
                ("shell-builtins", "ok"),
                ("shell-runtime", "ok"),
                ("WryxOS WASM bridge", "ok"),
            ] {
                o.out(format!("  [ ok ] {item:<24} {status}"));
            }
            o.ok("All systems nominal. Build. Execute. Innovate.");
        }
        "version" => {
            o.lines = version_outcome().lines;
        }
        "help" => {
            o.ok(format!("{PRODUCT_NAME} developer commands:"));
            for (name, summary) in DEV_COMMANDS {
                o.out(format!("  kernext {name:<9} {summary}"));
            }
        }
        _ => {
            o.err(format!("kernext: unknown developer command '{sub}' (try: kernext help)"));
        }
    }
    let _ = flags;
    o
}

fn version_outcome() -> Outcome {
    let mut o = Outcome::new();
    o.ok(format!("{TERMINAL_LABEL} v{VERSION} — powered by {PRODUCT_NAME} v{VERSION}"));
    o.out(TAGLINE);
    o.out(format!("{BRAND_STATEMENT} · {VALUES}"));
    o
}

pub fn dispatch(state: &mut KernelFs, name: &str, args: &[String]) -> Outcome {
    // Developer subcommands: `kernext <command>`.
    if name == SHELL_NAME {
        let sub = args.first().map(String::as_str).unwrap_or("help");
        return dev_outcome(sub, &args[1..]);
    }

    match name {
        "help" => help_outcome(),
        "banner" => {
            let mut o = Outcome::new();
            o.lines = banner_lines();
            o
        }
        "version" | "--version" | "-V" => version_outcome(),
        "exit" => {
            let mut o = Outcome::new();
            o.ok("Goodbye.");
            o
        }
        "clear" => {
            let mut o = Outcome::new();
            o.clear = true;
            o
        }
        "true" => Outcome::new(),
        "false" => {
            let mut o = Outcome::new();
            o.err("false");
            o
        }
        "whoami" => {
            let mut o = Outcome::new();
            o.out(SHELL_NAME);
            o
        }
        "date" => {
            let mut o = Outcome::new();
            o.out("Wed Dec 16 09:12:00 UTC 2026");
            o
        }
        "pwd" => {
            let mut o = Outcome::new();
            o.out(state.cwd.clone());
            o
        }
        "cd" => cd(state, args),
        "ls" => ls(state, args),
        "tree" => tree(state, args),
        "find" => find(state, args),
        "stat" => stat(state, args),
        "mkdir" => mkdir(state, args),
        "touch" => touch(state, args),
        "cat" => cat(state, args),
        "head" => head(state, args),
        "tail" => tail(state, args),
        "wc" => wc(state, args),
        "grep" => grep(state, args),
        "sort" => sort(state, args),
        "uniq" => uniq(state, args),
        "echo" | "print" => {
            let mut o = Outcome::new();
            o.out(args.join(" "));
            o
        }
        "input" => {
            let mut o = Outcome::new();
            if args.len() < 2 {
                o.err("input: usage: input <variable> [value]");
            } else {
                state.vars.retain(|(k, _)| k != &args[0]);
                state.vars.push((args[0].clone(), args[1..].join(" ")));
            }
            o
        }
        "len" => {
            let mut o = Outcome::new();
            o.out(args.join(" ").chars().count().to_string());
            o
        }
        "type" => {
            let mut o = Outcome::new();
            let value = args.join(" ");
            let kind = if value.parse::<i64>().is_ok() {
                "int"
            } else if value.parse::<f64>().is_ok() {
                "float"
            } else if value == "true" || value == "false" {
                "bool"
            } else {
                "str"
            };
            o.out(kind);
            o
        }
        "str" => {
            let mut o = Outcome::new();
            o.out(args.join(" "));
            o
        }
        "int" => convert_number(state, args, true),
        "float" => convert_number(state, args, false),
        "bool" => {
            let mut o = Outcome::new();
            match args.first().map(String::as_str).unwrap_or("").to_ascii_lowercase().as_str() {
                "1" | "true" | "yes" | "on" => o.out("true"),
                "0" | "false" | "no" | "off" => o.out("false"),
                other => o.err(format!("bool: invalid value '{other}'")),
            }
            o
        }
        "cp" => cp(state, args),
        "mv" => mv(state, args),
        "rm" => rm(state, args),
        "which" => {
            let mut o = Outcome::new();
            let target = args.first().map(String::as_str).unwrap_or("");
            if is_builtin(target) {
                o.ok(format!("{target}: shell built-in"));
            } else if DEV_COMMANDS.iter().any(|(n, _)| *n == target) {
                o.ok(format!("{target}: kernext developer command"));
            } else {
                o.err(format!("which: {target} not found"));
            }
            o
        }
        "basename" => {
            let mut o = Outcome::new();
            let path = args.first().map(String::as_str).unwrap_or("");
            let mut base = split_path(path).1;
            if args.len() > 1 {
                base = base.trim_end_matches(&format!(".{}", args[1])).to_string();
            }
            o.out(base);
            o
        }
        "dirname" => {
            let mut o = Outcome::new();
            o.out(split_path(args.first().map(String::as_str).unwrap_or("")).0);
            o
        }
        "realpath" => {
            let mut o = Outcome::new();
            o.out(resolve_path(&state.cwd, args.first().map(String::as_str).unwrap_or(".")));
            o
        }
        "history" => {
            let mut o = Outcome::new();
            if state.history.is_empty() {
                o.out("(no history)");
            } else {
                for (i, entry) in state.history.iter().enumerate() {
                    o.out(format!("  {:>4}  {entry}", i + 1));
                }
            }
            o
        }
        "jobs" => {
            let mut o = Outcome::new();
            if state.jobs.is_empty() {
                o.out("(no active jobs)");
            } else {
                for (id, status, command) in &state.jobs {
                    o.out(format!("[{id}] {status} {command}"));
                }
            }
            o
        }
        "wait" | "fg" | "bg" => jobs_control(state, name, args),
        "kill" => {
            let mut o = Outcome::new();
            let id = args.first().and_then(|a| a.parse::<i32>().ok());
            match id {
                Some(id) if state.jobs.iter().any(|(j, _, _)| *j == id) => {
                    state.jobs.retain(|(j, _, _)| *j != id);
                    o.ok(format!("[{id}] terminated"));
                }
                _ => o.err("kill: job not found"),
            }
            o
        }
        "run" => run_script(state, args),
        "test" | "[" => test_builtin(state, args),
        "expr" => expr_builtin(args),
        "sleep" => {
            let mut o = Outcome::new();
            o.out(format!("sleep {} (simulated in WryxOS VM)", args.first().map(String::as_str).unwrap_or("1")));
            o
        }
        "host" => {
            let mut o = Outcome::new();
            let host = args.first().map(String::as_str).unwrap_or("localhost");
            o.ok(format!("{host} -> 127.0.0.1 (simulated in WryxOS VM)"));
            o
        }
        "doctor" => dev_outcome("doctor", args),
        "sysinfo" | "neofetch" => sysinfo(),
        "export" => {
            let mut o = Outcome::new();
            if args.is_empty() {
                for name in &state.exported {
                    o.out(format!("export {name}"));
                }
            } else {
                for name in args {
                    if !state.exported.contains(name) {
                        state.exported.push(name.clone());
                    }
                }
            }
            o
        }
        "unset" => {
            let o = Outcome::new();
            for name in args {
                state.vars.retain(|(k, _)| k != name);
                state.exported.retain(|n| n != name);
            }
            o
        }
        "env" => {
            let mut o = Outcome::new();
            for (key, value) in &state.vars {
                if state.exported.contains(key) {
                    o.out(format!("{key}={value}"));
                }
            }
            o
        }
        "set" => {
            let mut o = Outcome::new();
            for (key, value) in &state.vars {
                o.out(format!("{key}={value}"));
            }
            o
        }
        _ => {
            let mut o = Outcome::new();
            o.err(format!("Command not found: {name}"));
            o
        }
    }
}

fn convert_number(state: &KernelFs, args: &[String], integer: bool) -> Outcome {
    let mut o = Outcome::new();
    let raw = args.join(" ");
    if let Some((_, value)) = state.vars.iter().find(|(k, _)| k == &raw) {
        let parsed = if integer {
            value.parse::<i64>().ok().map(|n| n.to_string())
        } else {
            value.parse::<f64>().ok().map(|n| n.to_string())
        };
        match parsed {
            Some(v) => o.out(v),
            None => o.err(format!("{}: '{}' is not a number", if integer { "int" } else { "float" }, value)),
        }
    } else if integer {
        match raw.parse::<i64>() {
            Ok(n) => o.out(n.to_string()),
            Err(_) => o.err(format!("int: '{raw}' is not an integer")),
        }
    } else {
        match raw.parse::<f64>() {
            Ok(n) => o.out(n.to_string()),
            Err(_) => o.err(format!("float: '{raw}' is not a number")),
        }
    }
    o
}

fn cd(state: &mut KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    if args.len() > 1 {
        o.err("cd: too many arguments");
        return o;
    }
    let target = resolve_path(&state.cwd, args.first().map(String::as_str).unwrap_or("~"));
    if state.has_dir(&target) {
        state.cwd = target;
    } else {
        o.err(format!("cd: {}: No such file or directory", args.first().map(String::as_str).unwrap_or("~")));
    }
    o
}

fn list_names(state: &KernelFs, path: &str, long: bool) -> Result<Vec<String>, String> {
    let entries = state.get_dir(path).ok_or_else(|| format!("ls: cannot access '{path}': No such file or directory"))?;
    Ok(entries.iter().map(|e| {
        if long {
            let name = if e.kind == "dir" { format!("{}/", e.name) } else { e.name.clone() };
            format!("{}  wryx wryx  {:>6}  {} {}", e.permissions, e.size, e.modified, name)
        } else if e.kind == "dir" {
            format!("{}/", e.name)
        } else {
            e.name.clone()
        }
    }).collect())
}

fn ls(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let long = args.iter().any(|a| a.contains("-l"));
    let targets: Vec<String> = args_after_flags(args);
    let targets = if targets.is_empty() { vec![state.cwd.clone()] } else { targets };
    for target in &targets {
        let path = resolve_path(&state.cwd, target);
        match list_names(state, &path, long) {
            Ok(lines) => {
                if targets.len() > 1 {
                    o.out(format!("{target}:"));
                }
                o.out(lines.join("  "));
            }
            Err(message) => o.err(message),
        }
    }
    o
}

fn tree(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let root = resolve_path(&state.cwd, args.first().map(String::as_str).unwrap_or("."));
    if !state.has_dir(&root) {
        o.err(format!("tree: {root}: No such directory"));
        return o;
    }
    o.ok(format_cwd(&root));
    let mut paths: Vec<String> = state.entries.iter().map(|(p, _)| p.clone()).collect();
    paths.sort();
    for path in paths {
        if path == root || !path.starts_with(&format!("{root}/")) {
            continue;
        }
        let depth = path[root.len() + 1..].matches('/').count();
        let name = path.rsplit('/').next().unwrap_or(&path);
        o.out(format!("{}└── {}/", "    ".repeat(depth), name));
    }
    o.out(format!("\n{} directories", state.entries.len()));
    o
}

fn find(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let pattern = args.last().map(String::as_str).unwrap_or("").to_ascii_lowercase();
    let mut found: Vec<String> = Vec::new();
    for (dir, entries) in &state.entries {
        for entry in entries {
            if entry.name.to_ascii_lowercase().contains(&pattern) {
                found.push(if dir == "/" { format!("/{}", entry.name) } else { format!("{dir}/{}", entry.name) });
            }
        }
    }
    found.sort();
    if found.is_empty() {
        o.out("(no matches)");
    } else {
        for path in found {
            o.out(path);
        }
    }
    o
}

fn stat(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let target = args.first().map(String::as_str).unwrap_or(".");
    let path = resolve_path(&state.cwd, target);
    if let Some(entry) = state.entry(&path) {
        o.ok(format!("  File: {}", entry.name));
        o.out(format!("  Type: {}", if entry.kind == "dir" { "directory" } else { "regular file" }));
        o.out(format!("  Size: {}", entry.size));
        o.out(format!("  Mode: {}", entry.permissions));
        o.out(format!("Modify: {}", entry.modified));
    } else if state.has_dir(&path) {
        o.ok(format!("  File: {}", path));
        o.out("  Type: directory");
    } else {
        o.err(format!("stat: cannot stat '{target}': No such file or directory"));
    }
    o
}

fn parent_for(state: &KernelFs, path: &str) -> Option<String> {
    let (parent, _) = split_path(path);
    let resolved = if parent == "." { state.cwd.clone() } else { resolve_path(&state.cwd, &parent) };
    state.has_dir(&resolved).then_some(resolved)
}

fn mkdir(state: &mut KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    if args.is_empty() {
        o.err("mkdir: missing operand");
        return o;
    }
    for target in args {
        let path = resolve_path(&state.cwd, target);
        if state.has_dir(&path) || state.has_entry(&path) {
            o.err(format!("mkdir: cannot create directory '{target}': File exists"));
            continue;
        }
        if let Some(parent) = parent_for(state, &path) {
            let name = split_path(&path).1;
            if let Some(entries) = state.get_dir_mut(&parent) {
                entries.push(FsEntry::dir(&name));
            }
            state.entries.push((path, Vec::new()));
            o.ok(format!("Created directory '{name}'"));
        } else {
            o.err(format!("mkdir: cannot create directory '{target}': No such file or directory"));
        }
    }
    o
}

fn touch(state: &mut KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    if args.is_empty() {
        o.err("touch: missing file operand");
        return o;
    }
    for target in args {
        let path = resolve_path(&state.cwd, target);
        if state.has_entry(&path) || state.has_dir(&path) {
            continue;
        }
        if let Some(parent) = parent_for(state, &path) {
            let name = split_path(&path).1;
            if let Some(entries) = state.get_dir_mut(&parent) {
                entries.push(FsEntry::file(&name, "0", None));
            }
            state.add_file_content(&path, String::new());
        } else {
            o.err(format!("touch: cannot touch '{target}': No such file or directory"));
        }
    }
    o
}

fn cat(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    if args.is_empty() {
        o.err("cat: missing file operand");
        return o;
    }
    for target in args {
        let path = resolve_path(&state.cwd, target);
        match state.file_content(&path) {
            Some(content) => {
                for line in content.lines() {
                    o.out(line);
                }
            }
            None => o.err(format!("cat: {target}: No such file or directory")),
        }
    }
    o
}

fn input_lines(state: &KernelFs, args: &[String]) -> Result<Vec<String>, String> {
    let targets = args_after_flags(args);
    if targets.is_empty() {
        return Ok(Vec::new());
    }
    let path = resolve_path(&state.cwd, &targets[0]);
    match state.file_content(&path) {
        Some(content) => Ok(content.lines().map(|s| s.to_string()).collect()),
        None => Err(format!("{}: {}: No such file or directory", if args.is_empty() { "cat" } else { "file" }, targets[0])),
    }
}

fn head(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let mut count = 10usize;
    for arg in args {
        if let Some(n) = arg.strip_prefix("-n").and_then(|s| s.trim().parse::<usize>().ok()) {
            count = n;
        }
    }
    let targets = args_after_flags(args);
    match input_lines(state, &targets) {
        Ok(lines) => for line in lines.into_iter().take(count) { o.out(line); },
        Err(message) => o.err(message),
    }
    o
}

fn tail(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let mut count = 10usize;
    for arg in args {
        if let Some(n) = arg.strip_prefix("-n").and_then(|s| s.trim().parse::<usize>().ok()) {
            count = n;
        }
    }
    let targets = args_after_flags(args);
    match input_lines(state, &targets) {
        Ok(lines) => {
            let start = lines.len().saturating_sub(count);
            for line in lines.into_iter().skip(start) { o.out(line); }
        }
        Err(message) => o.err(message),
    }
    o
}

fn wc(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let targets = args_after_flags(args);
    match input_lines(state, &targets) {
        Ok(lines) => {
            let words: usize = lines.iter().map(|l| l.split_whitespace().count()).sum();
            let bytes: usize = lines.iter().map(|l| l.len() + 1).sum();
            o.out(format!("  {} {} {}", lines.len(), words, bytes));
        }
        Err(message) => o.err(message),
    }
    o
}

fn grep(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let ignore_case = args.iter().any(|a| a == "-i");
    let invert = args.iter().any(|a| a == "-v");
    let positional = args_after_flags(args);
    if positional.is_empty() {
        o.err("grep: missing pattern");
        return o;
    }
    let pattern = positional[0].clone();
    let targets = &positional[1..];
    let lines = if targets.is_empty() {
        Vec::new()
    } else {
        input_lines(state, targets).unwrap_or_default()
    };
    let needle = if ignore_case { pattern.to_ascii_lowercase() } else { pattern.clone() };
    for line in lines {
        let haystack = if ignore_case { line.to_ascii_lowercase() } else { line.clone() };
        let matches = haystack.contains(&needle);
        if matches != invert {
            o.out(line);
        }
    }
    o
}

fn sort(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let targets = args_after_flags(args);
    match input_lines(state, &targets) {
        Ok(mut lines) => {
            lines.sort();
            for line in lines { o.out(line); }
        }
        Err(message) => o.err(message),
    }
    o
}

fn uniq(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let count = args.iter().any(|a| a == "-c");
    let targets = args_after_flags(args);
    match input_lines(state, &targets) {
        Ok(lines) => {
            let mut previous: Option<&String> = None;
            let mut repeated = 1usize;
            for line in &lines {
                if previous == Some(line) {
                    repeated += 1;
                    continue;
                }
                if count {
                    o.out(format!("{:>7} {line}", repeated));
                } else {
                    o.out(line);
                }
                previous = Some(line);
                repeated = 1;
            }
        }
        Err(message) => o.err(message),
    }
    o
}

fn cp(state: &mut KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    if args.len() < 2 {
        o.err("cp: usage: cp <source> <destination>");
        return o;
    }
    let src = resolve_path(&state.cwd, &args[0]);
    let dst = resolve_path(&state.cwd, &args[1]);
    let content = match state.file_content(&src) {
        Some(content) => content,
        None => {
            o.err(format!("cp: {}: No such file", args[0]));
            return o;
        }
    };
    if let Some(parent) = parent_for(state, &dst) {
        let name = split_path(&dst).1;
        if let Some(entries) = state.get_dir_mut(&parent) {
            if !entries.iter().any(|e| e.name == name) {
                entries.push(FsEntry::file(&name, &content.len().to_string(), Some(&content)));
            }
        }
        state.add_file_content(&dst, content);
        o.ok(format!("Copied '{}' to '{}'", args[0], args[1]));
    } else {
        o.err(format!("cp: {}: No such directory", args[1]));
    }
    o
}

fn mv(state: &mut KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    if args.len() < 2 {
        o.err("mv: usage: mv <source> <destination>");
        return o;
    }
    let src = resolve_path(&state.cwd, &args[0]);
    let dst = resolve_path(&state.cwd, &args[1]);
    let content = state.file_content(&src);
    let (src_parent, src_name) = split_path(&src);
    let (dst_parent, _dst_name) = split_path(&dst);
    if let Some(entries) = state.get_dir_mut(&src_parent) {
        entries.retain(|e| e.name != src_name);
    }
    if let Some(content) = content {
        if let Some(parent) = parent_for(state, &dst).or_else(|| Some(if dst_parent == "." { state.cwd.clone() } else { dst_parent })) {
            let name = split_path(&dst).1;
            if let Some(entries) = state.get_dir_mut(&parent) {
                entries.push(FsEntry::file(&name, &content.len().to_string(), Some(&content)));
            }
            state.add_file_content(&dst, content);
        }
    }
    state.files.retain(|(p, _)| p != &src);
    o.ok(format!("Moved '{}' to '{}'", args[0], args[1]));
    o
}

fn rm(state: &mut KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    if args.is_empty() {
        o.err("rm: missing operand");
        return o;
    }
    let recursive = args.iter().any(|a| a == "-r" || a == "-rf" || a == "-fr");
    for target in args_after_flags(args) {
        let path = resolve_path(&state.cwd, &target);
        if state.has_dir(&path) {
            if !recursive {
                o.err(format!("rm: cannot remove '{target}': Is a directory (use -r)"));
                continue;
            }
            state.entries.retain(|(p, _)| p != &path && !p.starts_with(&format!("{path}/")));
            state.files.retain(|(p, _)| !p.starts_with(&path));
            o.ok(format!("Removed directory '{target}'"));
            continue;
        }
        let (parent, name) = split_path(&path);
        if let Some(entries) = state.get_dir_mut(&parent) {
            entries.retain(|e| e.name != name);
        }
        state.files.retain(|(p, _)| p != &path);
        o.ok(format!("Removed '{target}'"));
    }
    o
}

fn jobs_control(state: &mut KernelFs, name: &str, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    if state.jobs.is_empty() {
        o.out("(no active jobs)");
        return o;
    }
    let id = args.first().and_then(|a| a.trim_start_matches('%').parse::<i32>().ok());
    match (name, id) {
        ("wait", None) => {
            for (_, status, _) in state.jobs.iter_mut() {
                *status = "Done".into();
            }
            o.ok("All jobs finished.");
        }
        ("fg", Some(id)) | ("bg", Some(id)) => {
            if let Some((_, status, command)) = state.jobs.iter_mut().find(|(j, _, _)| *j == id) {
                *status = if name == "fg" { "Running (foreground)".into() } else { "Running (background)".into() };
                o.ok(format!("[{id}] {status} {command}"));
            } else {
                o.err("job not found");
            }
        }
        _ => o.err(format!("{name}: usage: {name} %<job-id>")),
    }
    o
}

fn run_script(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let target = args.first().map(String::as_str).unwrap_or("");
    if target.is_empty() {
        o.err("run: missing script file");
        return o;
    }
    let path = resolve_path(&state.cwd, target);
    match state.file_content(&path) {
        Some(content) => {
            o.ok(format!("Running KERNEXT script '{target}'"));
            for command in content.lines().filter(|l| !l.trim().is_empty()) {
                o.out(format!("  > {command}"));
            }
            o.ok("Script complete.");
        }
        None => o.err(format!("run: {target}: No such file")),
    }
    o
}

fn test_builtin(state: &KernelFs, args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let mut values = args.to_vec();
    if values.first().map(String::as_str) == Some("[") {
        values.remove(0);
        if values.last().map(String::as_str) == Some("]") {
            values.pop();
        }
    }
    let passed = match values.as_slice() {
        [a, op, b] if op == "=" || op == "==" => a == b,
        [a, op, b] if op == "!=" => a != b,
        [flag, value] if flag == "-n" => !value.is_empty(),
        [flag, value] if flag == "-z" => value.is_empty(),
        [flag, value] if flag == "-f" => state.has_entry(&resolve_path(&state.cwd, value)),
        [flag, value] if flag == "-d" => state.has_dir(&resolve_path(&state.cwd, value)),
        [value] => !value.is_empty() && value != "0" && value != "false",
        _ => false,
    };
    if !passed {
        o.err("test: expression evaluated to false");
    }
    o
}

fn expr_builtin(args: &[String]) -> Outcome {
    let mut o = Outcome::new();
    let joined = args.join(" ");
    let parts: Vec<&str> = joined.split_whitespace().collect();
    if parts.len() != 3 {
        o.err("expr: usage: expr <integer> <op> <integer>");
        return o;
    }
    let (Ok(a), Ok(b)) = (parts[0].parse::<i64>(), parts[2].parse::<i64>()) else {
        o.err("expr: operands must be integers");
        return o;
    };
    let result = match parts[1] {
        "+" => a + b,
        "-" => a - b,
        "*" => a * b,
        "/" if b != 0 => a / b,
        "%" if b != 0 => a % b,
        "/" | "%" => {
            o.err("expr: division by zero");
            return o;
        }
        op => {
            o.err(format!("expr: unknown operator '{op}'"));
            return o;
        }
    };
    o.out(result.to_string());
    o
}

fn sysinfo() -> Outcome {
    let mut o = Outcome::new();
    o.ok(format!("{PRODUCT_NAME} — {TAGLINE}"));
    o.out("  OS:      WryxOS Dev Zone (browser environment)");
    o.out("  Kernel:  KERNEXT WASM core — not a Linux kernel");
    o.out(format!("  Terminal: {TERMINAL_LABEL} ({TERMINAL_NAME})"));
    o.out(format!("  Shell:   {PRODUCT_NAME} (WASM core)"));
    o.out("  Linux:   use the Linux tab (WSL via WryxBridge) for a real distribution");
    o.out("  Host:    browser runtime (no native kernel or VM)");
    o.out(format!("  Values:  {VALUES}"));
    o.out(format!("  {BRAND_STATEMENT}  ·  {MOTTO}"));
    o
}
