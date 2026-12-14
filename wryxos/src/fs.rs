//! Virtual file system

use alloc::string::{String, ToString};
use alloc::vec::Vec;
use alloc::collections::BTreeMap;
use alloc::format;

#[derive(Debug, Clone)]
pub struct VfsNode {
    pub name: String,
    pub is_dir: bool,
    pub content: String,
    pub children: BTreeMap<String, VfsNode>,
    pub permissions: u16,
    pub owner: String,
    pub modified: u64,
}

impl VfsNode {
    pub fn new_dir(name: &str) -> Self {
        Self {
            name: name.to_string(),
            is_dir: true,
            content: String::new(),
            children: BTreeMap::new(),
            permissions: 0o755,
            owner: "wryx".to_string(),
            modified: 0,
        }
    }

    pub fn new_file(name: &str, content: &str) -> Self {
        Self {
            name: name.to_string(),
            is_dir: false,
            content: content.to_string(),
            children: BTreeMap::new(),
            permissions: 0o644,
            owner: "wryx".to_string(),
            modified: 0,
        }
    }
}

pub struct VirtualFileSystem {
    root: VfsNode,
    cwd: String,
}

impl VirtualFileSystem {
    pub fn new() -> Self {
        let mut root = VfsNode::new_dir("/");
        
        // Create standard directories
        root.children.insert("home".to_string(), VfsNode::new_dir("home"));
        root.children.insert("etc".to_string(), VfsNode::new_dir("etc"));
        root.children.insert("usr".to_string(), VfsNode::new_dir("usr"));
        root.children.insert("tmp".to_string(), VfsNode::new_dir("tmp"));
        root.children.insert("var".to_string(), VfsNode::new_dir("var"));
        root.children.insert("opt".to_string(), VfsNode::new_dir("opt"));
        root.children.insert("bin".to_string(), VfsNode::new_dir("bin"));
        root.children.insert("sbin".to_string(), VfsNode::new_dir("sbin"));
        root.children.insert("lib".to_string(), VfsNode::new_dir("lib"));
        root.children.insert("dev".to_string(), VfsNode::new_dir("dev"));
        root.children.insert("proc".to_string(), VfsNode::new_dir("proc"));
        root.children.insert("sys".to_string(), VfsNode::new_dir("sys"));
        root.children.insert("root".to_string(), VfsNode::new_dir("root"));
        root.children.insert("mnt".to_string(), VfsNode::new_dir("mnt"));
        root.children.insert("media".to_string(), VfsNode::new_dir("media"));
        root.children.insert("srv".to_string(), VfsNode::new_dir("srv"));

        // Create home/wryx
        if let Some(home) = root.children.get_mut("home") {
            let mut wryx = VfsNode::new_dir("wryx");
            wryx.children.insert("Desktop".to_string(), VfsNode::new_dir("Desktop"));
            wryx.children.insert("Documents".to_string(), VfsNode::new_dir("Documents"));
            wryx.children.insert("Downloads".to_string(), VfsNode::new_dir("Downloads"));
            wryx.children.insert("Music".to_string(), VfsNode::new_dir("Music"));
            wryx.children.insert("Pictures".to_string(), VfsNode::new_dir("Pictures"));
            wryx.children.insert("Videos".to_string(), VfsNode::new_dir("Videos"));
            wryx.children.insert("projects".to_string(), VfsNode::new_dir("projects"));
            wryx.children.insert(".config".to_string(), VfsNode::new_dir(".config"));
            wryx.children.insert(".zshrc".to_string(), VfsNode::new_file(".zshrc", "# WryxOS zsh config\n"));
            wryx.children.insert(".gitconfig".to_string(), VfsNode::new_file(".gitconfig", "[user]\n    name = Wryx\n    email = wryx@wryxos.dev\n"));
            home.children.insert("wryx".to_string(), wryx);
        }

        // Add some files in /etc
        if let Some(etc) = root.children.get_mut("etc") {
            etc.children.insert("passwd".to_string(), VfsNode::new_file("passwd", "root:x:0:0:root:/root:/bin/bash\nwryx:x:1000:1000:wryx:/home/wryx:/bin/zsh\n"));
            etc.children.insert("hosts".to_string(), VfsNode::new_file("hosts", "127.0.0.1\tlocalhost\n::1\tlocalhost\n"));
            etc.children.insert("hostname".to_string(), VfsNode::new_file("hostname", "wryxos\n"));
        }

        Self {
            root,
            cwd: "/home/wryx".to_string(),
        }
    }

    pub fn resolve_path(&self, path: &str) -> Option<&VfsNode> {
        let path = if path.starts_with('/') {
            path.to_string()
        } else {
            format!("{}/{}", self.cwd.trim_end_matches('/'), path)
        };
        
        let parts: Vec<&str> = path.split('/').filter(|p| !p.is_empty()).collect();
        let mut current = &self.root;
        
        for part in parts {
            if let Some(child) = current.children.get(part) {
                current = child;
            } else {
                return None;
            }
        }
        Some(current)
    }

    pub fn resolve_path_mut(&mut self, path: &str) -> Option<&mut VfsNode> {
        let path = if path.starts_with('/') {
            path.to_string()
        } else {
            format!("{}/{}", self.cwd.trim_end_matches('/'), path)
        };
        
        let parts: Vec<&str> = path.split('/').filter(|p| !p.is_empty()).collect();
        let mut current = &mut self.root;
        
        for part in parts {
            if let Some(child) = current.children.get_mut(part) {
                current = child;
            } else {
                return None;
            }
        }
        Some(current)
    }

    pub fn list_dir(&self, path: &str) -> Vec<String> {
        if let Some(node) = self.resolve_path(path) {
            if node.is_dir {
                return node.children.keys().cloned().collect();
            }
        }
        Vec::new()
    }

    pub fn read_file(&self, path: &str) -> Option<String> {
        self.resolve_path(path).and_then(|n| if !n.is_dir { Some(n.content.clone()) } else { None })
    }

    pub fn write_file(&mut self, path: &str, content: &str) -> bool {
        if let Some(parent_path) = path.rsplit_once('/').map(|(p, _)| p) {
            if let Some(parent) = self.resolve_path_mut(parent_path) {
                if parent.is_dir {
                    let name = path.rsplit_once('/').map(|(_, n)| n).unwrap_or(path);
                    parent.children.insert(name.to_string(), VfsNode::new_file(name, content));
                    return true;
                }
            }
        }
        false
    }

    pub fn create_dir(&mut self, path: &str) -> bool {
        if let Some(parent_path) = path.rsplit_once('/').map(|(p, _)| p) {
            if let Some(parent) = self.resolve_path_mut(parent_path) {
                if parent.is_dir {
                    let name = path.rsplit_once('/').map(|(_, n)| n).unwrap_or(path);
                    parent.children.insert(name.to_string(), VfsNode::new_dir(name));
                    return true;
                }
            }
        }
        false
    }

    pub fn remove(&mut self, path: &str) -> bool {
        if let Some((parent_path, name)) = path.rsplit_once('/') {
            if let Some(parent) = self.resolve_path_mut(parent_path) {
                if parent.is_dir {
                    return parent.children.remove(name).is_some();
                }
            }
        }
        false
    }

    pub fn get_cwd(&self) -> &str {
        &self.cwd
    }

    pub fn set_cwd(&mut self, path: &str) -> bool {
        if self.resolve_path(path).map(|n| n.is_dir).unwrap_or(false) {
            self.cwd = if path == "/" { "/".to_string() } else { path.trim_end_matches('/').to_string() };
            true
        } else {
            false
        }
    }
}