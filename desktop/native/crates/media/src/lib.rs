//! Local thumbnail identity and cache limits.
//! Remote cover art stays in `src/lib/thumb-cache.ts` (IndexedDB).
//! JPEG bytes on Windows still come from the shell thumbnail API in `thumb.cjs`.
//! This crate owns the key, the extension gate, and the eviction rule so both sides match.

use std::path::Path;

use mythical_protocol::lexical_absolute;
use sha1::{Digest, Sha1};

const VIDEO: &[&str] = &[
    "mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "ts", "m2ts", "rmvb", "rm", "mpg",
    "mpeg", "3gp", "ogv", "m2v", "vob",
];

pub const THUMB_MAX_COUNT: usize = 800;
pub const THUMB_MAX_BYTES: u64 = 180 * 1024 * 1024;

#[derive(Clone, Debug)]
pub struct CacheEntry {
    pub name: String,
    pub mtime_ms: u128,
    pub size: u64,
}

pub fn is_video_ext(ext: &str) -> bool {
    VIDEO.iter().any(|item| item.eq_ignore_ascii_case(ext))
}

/// `sha1(path|size|modifiedTime)` from `thumb.cjs` `destFor`.
pub fn thumb_key(path: &str, size: u64, modified_time: &str) -> String {
    let mut hasher = Sha1::new();
    hasher.update(format!("{path}|{size}|{modified_time}").as_bytes());
    format!("{:x}", hasher.finalize())
}

/// Same containment test as `thumb.cjs` `inside`, after `..` is folded away.
pub fn inside(root: &Path, file: &Path) -> bool {
    let Ok(base) = lexical_absolute(root) else {
        return false;
    };
    let Ok(next) = lexical_absolute(file) else {
        return false;
    };
    next == base || next.starts_with(&base)
}

/// Names that `pruneCache` would delete. Newest mtime stays.
/// An entry that pushes the byte total over the cap is deleted too.
pub fn prune_names(entries: &[CacheEntry]) -> Vec<String> {
    prune_names_limited(entries, THUMB_MAX_COUNT, THUMB_MAX_BYTES)
}

pub fn prune_names_limited(entries: &[CacheEntry], max_count: usize, max_bytes: u64) -> Vec<String> {
    let mut rows = entries.to_vec();
    rows.sort_by(|a, b| b.mtime_ms.cmp(&a.mtime_ms).then_with(|| a.name.cmp(&b.name)));
    let mut used = 0u64;
    let mut drop = Vec::new();
    for (index, entry) in rows.iter().enumerate() {
        used = used.saturating_add(entry.size);
        if index >= max_count || used > max_bytes {
            drop.push(entry.name.clone());
        }
    }
    drop
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_is_stable_sha1() {
        let key = thumb_key(r"D:\films\a.mkv", 12, "2026-01-02T03:04:05.000Z");
        assert_eq!(key, thumb_key(r"D:\films\a.mkv", 12, "2026-01-02T03:04:05.000Z"));
        assert_ne!(key, thumb_key(r"D:\films\a.mkv", 13, "2026-01-02T03:04:05.000Z"));
        assert_eq!(key.len(), 40);
    }

    #[test]
    fn video_extensions_match_the_shell() {
        assert!(is_video_ext("MKV"));
        assert!(is_video_ext("m2ts"));
        assert!(!is_video_ext("jpg"));
    }

    #[test]
    fn prune_drops_the_oldest_past_the_count() {
        let entries: Vec<_> = (0..5)
            .map(|i| CacheEntry {
                name: format!("{i}.jpg"),
                mtime_ms: i,
                size: 10,
            })
            .collect();
        let gone = prune_names_limited(&entries, 3, 10_000);
        assert_eq!(gone, vec!["1.jpg".to_string(), "0.jpg".to_string()]);
    }

    #[test]
    fn prune_drops_the_entry_that_crosses_the_byte_cap() {
        let entries = vec![
            CacheEntry { name: "new.jpg".into(), mtime_ms: 2, size: 80 },
            CacheEntry { name: "old.jpg".into(), mtime_ms: 1, size: 30 },
        ];
        let gone = prune_names_limited(&entries, 10, 100);
        assert_eq!(gone, vec!["old.jpg".to_string()]);
    }

    #[test]
    fn inside_rejects_a_parent_escape() {
        let root = std::env::temp_dir().join("mythical-inside");
        let _ = std::fs::create_dir_all(&root);
        assert!(inside(&root, &root.join("a.mkv")));
        assert!(!inside(&root, &root.join("..").join("other.mkv")));
    }
}
