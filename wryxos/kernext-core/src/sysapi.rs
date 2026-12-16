//! Versioned filesystem system API for WryxOS.
//!
//! These functions are additive: the original `wryx_exec`/`wryx_history` C ABI
//! is unchanged. The TypeScript system API treats the Rust `KernelFs` as the
//! authoritative logical filesystem and uses this module to read, restore and
//! mutate it.

use crate::fs::{resolve_path, split_path, FsEntry, KernelFs};
use crate::json::{parse as parse_json, Json};

pub const FS_API_VERSION: i32 = 1;

fn jstr(value: &str) -> String {
    format!("\"{}\"", crate::json_escape(value))
}

fn arr_json(values: &[String]) -> String {
    let mut out = String::from("[");
    for (idx, value) in values.iter().enumerate() {
        if idx > 0 {
            out.push(',');
        }
        out.push_str(value);
    }
    out.push(']');
    out
}

fn entry_json(state: &KernelFs, path: &str, entry: &FsEntry) -> String {
    let linked = state.linked_id(path).unwrap_or_default();
    format!(
        "{{\"name\":{},\"type\":{},\"path\":{},\"size\":{},\"modified\":{},\"permissions\":{},\"linkedFileId\":{}}}",
        jstr(&entry.name),
        jstr(&entry.kind),
        jstr(path),
        jstr(&entry.size),
        jstr(&entry.modified),
        jstr(&entry.permissions),
        jstr(&linked),
    )
}

pub fn result(fields: &[(&str, String)]) -> String {
    let mut out = String::from("{\"ok\":true");
    for (key, value) in fields {
        out.push(',');
        out.push_str(&jstr(key));
        out.push(':');
        out.push_str(value);
    }
    out.push('}');
    out
}

pub fn error(message: &str) -> String {
    format!("{{\"ok\":false,\"error\":{}}}", jstr(message))
}

pub fn snapshot_json(state: &KernelFs) -> String {
    let mut entries = Vec::new();
    for (dir, items) in &state.entries {
        let dir_json = dir.clone();
        let items_json: Vec<String> = items
            .iter()
            .map(|entry| {
                let path = if dir == "/" {
                    format!("/{}", entry.name)
                } else {
                    format!("{dir}/{}", entry.name)
                };
                entry_json(state, &path, entry)
            })
            .collect();
        entries.push(format!(
            "{{\"path\":{},\"items\":{}}}",
            jstr(&dir_json),
            arr_json(&items_json)
        ));
    }

    let files: Vec<String> = state
        .files
        .iter()
        .map(|(path, content)| {
            format!(
                "{{\"path\":{},\"content\":{}}}",
                jstr(path),
                jstr(content)
            )
        })
        .collect();

    let links: Vec<String> = state
        .linked
        .iter()
        .map(|(path, id)| format!("{{\"path\":{},\"id\":{}}}", jstr(path), jstr(id)))
        .collect();

    let history: Vec<String> = state.history.iter().map(|line| jstr(line)).collect();

    format!(
        "{{\"version\":{},\"cwd\":{},\"entries\":{},\"files\":{},\"links\":{},\"history\":{}}}",
        FS_API_VERSION,
        jstr(&state.cwd),
        arr_json(&entries),
        arr_json(&files),
        arr_json(&links),
        arr_json(&history),
    )
}

pub fn restore_from_json(input: &str) -> Result<KernelFs, String> {
    let value = parse_json(input)?;
    let version = value
        .get("version")
        .and_then(Json::as_f64)
        .ok_or("snapshot is missing version")? as i32;
    if version != FS_API_VERSION {
        return Err(format!("unsupported filesystem snapshot version {version}"));
    }

    let mut next = KernelFs::new();
    next.entries.clear();
    next.files.clear();
    next.linked.clear();
    next.history.clear();

    if let Some(cwd) = value.string("cwd") {
        next.cwd = cwd;
    }

    if let Some(entries) = value.get("entries").and_then(Json::as_array) {
        for dir in entries {
            let path = dir.string("path").ok_or("snapshot directory is missing path")?;
            let mut items = Vec::new();
            if let Some(list) = dir.get("items").and_then(Json::as_array) {
                for item in list {
                    items.push(FsEntry {
                        name: item.string("name").ok_or("snapshot entry is missing name")?,
                        kind: item.string("kind").unwrap_or_else(|| "file".into()),
                        size: item.string("size").unwrap_or_else(|| "0".into()),
                        modified: item.string("modified").unwrap_or_default(),
                        permissions: item.string("permissions").unwrap_or_default(),
                    });
                }
            }
            next.entries.push((path, items));
        }
    }

    if let Some(files) = value.get("files").and_then(Json::as_array) {
        for file in files {
            let path = file.string("path").ok_or("snapshot file is missing path")?;
            let content = file.string("content").unwrap_or_default();
            next.add_file_content(&path, content);
        }
    }

    if let Some(links) = value.get("links").and_then(Json::as_array) {
        for link in links {
            if let (Some(path), Some(id)) = (link.string("path"), link.string("id")) {
                next.set_linked_id(&path, Some(&id));
            }
        }
    }

    if let Some(history) = value.get("history").and_then(Json::as_array) {
        for line in history {
            if let Some(line) = line.as_str() {
                next.history.push(line.to_string());
            }
        }
    }

    Ok(next)
}

fn parent_dir(state: &KernelFs, path: &str) -> Option<String> {
    let (parent, _) = split_path(path);
    if parent == "." {
        Some(state.cwd.clone())
    } else {
        let resolved = resolve_path(&state.cwd, &parent);
        state.has_dir(&resolved).then_some(resolved)
    }
}

fn upsert_entry(state: &mut KernelFs, path: &str, entry: FsEntry) -> Result<(), String> {
    let parent = parent_dir(state, path).ok_or_else(|| format!("parent directory not found: {path}"))?;
    let (_, name) = split_path(path);
    if let Some(items) = state.get_dir_mut(&parent) {
        if let Some(existing) = items.iter_mut().find(|item| item.name == name) {
            *existing = entry;
        } else {
            items.push(entry);
        }
        Ok(())
    } else {
        Err(format!("parent directory not found: {parent}"))
    }
}

fn remove_entry(state: &mut KernelFs, path: &str) {
    let (parent, name) = split_path(path);
    if let Some(items) = state.get_dir_mut(&parent) {
        items.retain(|item| item.name != name);
    }
}

fn list_json(state: &KernelFs, path: &str) -> String {
    match state.get_dir(path) {
        Some(items) => {
            let entries: Vec<String> = items
                .iter()
                .map(|entry| {
                    let child = if path == "/" {
                        format!("/{}", entry.name)
                    } else {
                        format!("{path}/{}", entry.name)
                    };
                    entry_json(state, &child, entry)
                })
                .collect();
            result(&[("entries", arr_json(&entries))])
        }
        None => error(&format!("readDirectory: no such directory: {path}")),
    }
}

fn metadata_json(state: &KernelFs, path: &str) -> String {
    if let Some(entry) = state.entry(path) {
        result(&[("metadata", entry_json(state, path, entry))])
    } else if state.has_dir(path) {
        let name = split_path(path).1;
        let entry = FsEntry::dir(&name);
        result(&[("metadata", entry_json(state, path, &entry))])
    } else {
        error(&format!("getMetadata: no such path: {path}"))
    }
}

fn tree_paths(state: &KernelFs, root: &str) -> Vec<String> {
    let mut paths: Vec<String> = state
        .entries
        .iter()
        .filter(|(path, _)| path == root || path.starts_with(&format!("{root}/")))
        .map(|(path, _)| path.clone())
        .collect();
    paths.extend(
        state
            .files
            .iter()
            .filter(|(path, _)| path.starts_with(&format!("{root}/")))
            .map(|(path, _)| path.clone()),
    );
    paths.sort();
    paths.dedup();
    paths
}

fn create_directory(state: &mut KernelFs, path: &str) -> Result<(), String> {
    if path.is_empty() || path == "/" {
        return Err("createDirectory: invalid path".into());
    }
    if state.has_dir(path) || state.has_entry(path) {
        return Err(format!("createDirectory: path already exists: {path}"));
    }
    let name = split_path(path).1;
    upsert_entry(state, path, FsEntry::dir(&name))?;
    if !state.has_dir(path) {
        state.entries.push((path.to_string(), Vec::new()));
    }
    Ok(())
}

fn create_file(state: &mut KernelFs, path: &str, content: &str, linked: Option<&str>) -> Result<(), String> {
    if path.is_empty() {
        return Err("createFile: invalid path".into());
    }
    if state.has_dir(path) || state.has_entry(path) {
        return Err(format!("createFile: path already exists: {path}"));
    }
    let name = split_path(path).1;
    upsert_entry(
        state,
        path,
        FsEntry::file(&name, &content.len().to_string(), Some(content)),
    )?;
    state.add_file_content(path, content.to_string());
    if let Some(id) = linked {
        state.set_linked_id(path, Some(id));
    }
    Ok(())
}

fn write_file(state: &mut KernelFs, path: &str, content: &str, linked: Option<&str>) -> Result<(), String> {
    if path.is_empty() {
        return Err("writeFile: invalid path".into());
    }
    if state.has_dir(path) {
        return Err(format!("writeFile: path is a directory: {path}"));
    }
    let name = split_path(path).1;
    upsert_entry(
        state,
        path,
        FsEntry::file(&name, &content.len().to_string(), Some(content)),
    )?;
    state.add_file_content(path, content.to_string());
    if let Some(id) = linked {
        state.set_linked_id(path, Some(id));
    }
    Ok(())
}

fn delete_path(state: &mut KernelFs, path: &str, recursive: bool) -> Result<(), String> {
    if state.has_dir(path) {
        if !recursive {
            return Err(format!("delete: directory is not empty: {path}"));
        }
        state
            .entries
            .retain(|(p, _)| p != path && !p.starts_with(&format!("{path}/")));
        state
            .files
            .retain(|(p, _)| p != path && !p.starts_with(&format!("{path}/")));
        state.remove_path_links(path);
        remove_entry(state, path);
        return Ok(());
    }
    if !state.has_entry(path) {
        return Err(format!("delete: no such path: {path}"));
    }
    remove_entry(state, path);
    state.files.retain(|(p, _)| p != path);
    state.set_linked_id(path, None);
    Ok(())
}

fn copy_or_move(state: &mut KernelFs, source: &str, destination: &str, copy: bool) -> Result<(), String> {
    if source == destination || destination.starts_with(&format!("{source}/")) {
        return Err("copy/move: destination is inside source".into());
    }
    if state.has_dir(source) {
        let mut dirs: Vec<(String, Vec<FsEntry>)> = state
            .entries
            .iter()
            .filter(|(path, _)| path == source || path.starts_with(&format!("{source}/")))
            .cloned()
            .collect();
        if dirs.is_empty() {
            return Err(format!("copy/move: no such directory: {source}"));
        }
        dirs.sort_by(|a, b| a.0.len().cmp(&b.0.len()));
        let mut files: Vec<(String, String)> = state
            .files
            .iter()
            .filter(|(path, _)| path.starts_with(&format!("{source}/")))
            .cloned()
            .collect();

        if !copy {
            state
                .entries
                .retain(|(path, _)| path != source && !path.starts_with(&format!("{source}/")));
            state
                .files
                .retain(|(path, _)| !path.starts_with(&format!("{source}/")));
            state.remove_path_links(source);
            remove_entry(state, source);
        }

        upsert_entry(state, destination, FsEntry::dir(&split_path(destination).1))?;
        for (old, items) in dirs {
            let suffix = old.strip_prefix(source).unwrap_or("");
            let new_path = format!("{destination}{suffix}");
            if !state.has_dir(&new_path) {
                state.entries.push((new_path, items));
            }
        }
        for (old, content) in files.drain(..) {
            let suffix = old.strip_prefix(source).unwrap_or("");
            state.add_file_content(&format!("{destination}{suffix}"), content);
        }
        return Ok(());
    }

    let content = state
        .file_content(source)
        .ok_or_else(|| format!("copy/move: no such file: {source}"))?;
    let name = split_path(destination).1;
    upsert_entry(
        state,
        destination,
        FsEntry::file(&name, &content.len().to_string(), Some(&content)),
    )?;
    state.add_file_content(destination, content);
    if !copy {
        remove_entry(state, source);
        state.files.retain(|(path, _)| path != source);
        state.set_linked_id(source, None);
    }
    Ok(())
}

pub fn apply_op(state: &mut KernelFs, input: &str) -> String {
    let request = match parse_json(input) {
        Ok(value) => value,
        Err(message) => return error(&format!("invalid filesystem request: {message}")),
    };
    let op = request.string("op").unwrap_or_default();
    let raw_path = request.string("path").unwrap_or_default();
    let path = resolve_path(&state.cwd, &raw_path);
    let raw_source = request.string("source").unwrap_or_default();
    let source = resolve_path(&state.cwd, &raw_source);
    let raw_destination = request.string("destination").unwrap_or_default();
    let destination = resolve_path(&state.cwd, &raw_destination);
    let link = request.string("linkedFileId");
    let recursive = request.bool_or("recursive", false);

    match op.as_str() {
        "exists" => {
            let exists = state.has_dir(&path) || state.has_entry(&path);
            result(&[("exists", exists.to_string())])
        }
        "listDirectory" => list_json(state, &path),
        "readFile" => match state.file_content(&path) {
            Some(content) => result(&[
                ("content", jstr(&content)),
                ("metadata", entry_json(state, &path, state.entry(&path).unwrap())),
            ]),
            None => error(&format!("readFile: no such file: {path}")),
        },
        "getMetadata" => metadata_json(state, &path),
        "getFileTree" => result(&[("paths", arr_json(&tree_paths(state, &path).iter().map(|p| jstr(p)).collect::<Vec<_>>()))]),
        "search" => {
            let query = request.string("query").unwrap_or_default().to_ascii_lowercase();
            let mut matches: Vec<String> = Vec::new();
            for (dir, items) in &state.entries {
                for entry in items {
                    let child = if dir == "/" {
                        format!("/{}", entry.name)
                    } else {
                        format!("{dir}/{}", entry.name)
                    };
                    let content = state.file_content(&child).unwrap_or_default().to_ascii_lowercase();
                    if child.to_ascii_lowercase().contains(&query)
                        || entry.name.to_ascii_lowercase().contains(&query)
                        || content.contains(&query)
                    {
                        matches.push(jstr(&child));
                    }
                }
            }
            matches.sort();
            result(&[("paths", arr_json(&matches))])
        }
        "getStorageUsage" => {
            let files = state.files.len();
            let bytes: usize = state.files.iter().map(|(_, content)| content.len()).sum();
            result(&[
                ("directories", state.entries.len().to_string()),
                ("files", files.to_string()),
                ("bytes", bytes.to_string()),
            ])
        }
        "setCwd" => {
            if !state.has_dir(&path) {
                return error(&format!("setCwd: no such directory: {path}"));
            }
            state.cwd = path.clone();
            crate::push_fs_event("setCwd", &path);
            result(&[("cwd", jstr(&path))])
        }
        "createDirectory" => match create_directory(state, &path) {
            Ok(()) => {
                crate::push_fs_event("createDirectory", &path);
                result(&[("path", jstr(&path))])
            }
            Err(message) => error(&message),
        },
        "createFile" => {
            let content = request.string("content").unwrap_or_default();
            match create_file(state, &path, &content, link.as_deref()) {
                Ok(()) => {
                    crate::push_fs_event("createFile", &path);
                    result(&[("path", jstr(&path))])
                }
                Err(message) => error(&message),
            }
        }
        "writeFile" => {
            let content = request.string("content").unwrap_or_default();
            match write_file(state, &path, &content, link.as_deref()) {
                Ok(()) => {
                    crate::push_fs_event("writeFile", &path);
                    result(&[("path", jstr(&path))])
                }
                Err(message) => error(&message),
            }
        }
        "delete" => match delete_path(state, &path, recursive) {
            Ok(()) => {
                crate::push_fs_event("delete", &path);
                result(&[("path", jstr(&path))])
            }
            Err(message) => error(&message),
        },
        "rename" | "move" | "copy" => {
            let copy = op == "copy";
            match copy_or_move(state, &source, &destination, copy) {
                Ok(()) => {
                    crate::push_fs_event(&op, &destination);
                    result(&[
                        ("source", jstr(&source)),
                        ("destination", jstr(&destination)),
                    ])
                }
                Err(message) => error(&message),
            }
        }
        "importFile" => {
            let content = request.string("content").unwrap_or_default();
            match write_file(state, &path, &content, link.as_deref()) {
                Ok(()) => {
                    crate::push_fs_event("importFile", &path);
                    result(&[("path", jstr(&path))])
                }
                Err(message) => error(&message),
            }
        }
        "exportFile" => match state.file_content(&path) {
            Some(content) => result(&[("path", jstr(&path)), ("content", jstr(&content))]),
            None => error(&format!("exportFile: no such file: {path}")),
        },
        other => error(&format!("unknown filesystem operation: {other}")),
    }
}

pub fn events_json(events: &[(i32, String, String)]) -> String {
    let values: Vec<String> = events
        .iter()
        .map(|(seq, kind, path)| {
            format!(
                "{{\"seq\":{},\"type\":{},\"path\":{}}}",
                seq,
                jstr(kind),
                jstr(path)
            )
        })
        .collect();
    arr_json(&values)
}
