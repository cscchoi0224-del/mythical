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

/// PikPak block size. Same ladder as `src/lib/gcid.ts`.
pub fn gcid_block_size(size: u64) -> u64 {
    let mut block = 0x40000u64;
    while size / block > 0x200 && block < 0x200000 {
        block <<= 1;
    }
    block
}

/// GCID of an in-memory file. Empty input is SHA-1 of an empty buffer.
pub fn gcid_bytes(bytes: &[u8]) -> String {
    use sha1::{Digest, Sha1};
    if bytes.is_empty() {
        return format!("{:x}", Sha1::digest(b""));
    }
    let block = gcid_block_size(bytes.len() as u64) as usize;
    let mut parts = Vec::new();
    let mut offset = 0;
    while offset < bytes.len() {
        let end = (offset + block).min(bytes.len());
        parts.push(Sha1::digest(&bytes[offset..end]));
        offset = end;
    }
    let mut joined = Vec::with_capacity(parts.len() * 20);
    for part in &parts {
        joined.extend_from_slice(part);
    }
    format!("{:x}", Sha1::digest(&joined))
}

/// Stream a local file. `on_progress` receives 0..=1. Cancel returns an error.
pub fn gcid_file(path: &Path, cancel: &std::sync::atomic::AtomicBool, mut on_progress: impl FnMut(f64)) -> Result<String, String> {
    use sha1::{Digest, Sha1};
    use std::io::Read;
    use std::sync::atomic::Ordering;
    let file = std::fs::File::open(path).map_err(|_| "找不到檔案。".to_string())?;
    let size = file.metadata().map_err(|_| "找不到檔案。".to_string())?.len();
    if size == 0 {
        on_progress(1.0);
        return Ok(format!("{:x}", Sha1::digest(b"")));
    }
    let block = gcid_block_size(size) as usize;
    let mut reader = std::io::BufReader::new(file);
    let mut buf = vec![0u8; block];
    let mut parts = Vec::new();
    let mut read_total = 0u64;
    let mut last = 0.0;
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err("canceled".to_string());
        }
        let mut filled = 0;
        while filled < block && read_total < size {
            let n = reader.read(&mut buf[filled..]).map_err(|_| "讀不到檔案。".to_string())?;
            if n == 0 {
                break;
            }
            filled += n;
            read_total += n as u64;
        }
        if filled == 0 {
            break;
        }
        parts.push(Sha1::digest(&buf[..filled]));
        let ratio = (read_total as f64 / size as f64).min(1.0);
        if ratio - last >= 0.02 || ratio == 1.0 {
            last = ratio;
            on_progress(ratio);
        }
        if read_total >= size {
            break;
        }
    }
    let mut joined = Vec::with_capacity(parts.len() * 20);
    for part in &parts {
        joined.extend_from_slice(part);
    }
    Ok(format!("{:x}", Sha1::digest(&joined)))
}

#[derive(Clone, Debug)]
pub struct DirItem {
    pub name: String,
    pub path: String,
    pub kind: &'static str,
    pub size: u64,
    pub modified_ms: u128,
}

/// One page of a local folder. Skips `*.part`. Folders stay above files.
pub fn list_page(root: &Path, relative: &str, offset: usize, limit: usize, sort: &str) -> Result<(Vec<DirItem>, usize), String> {
    let folder = mythical_protocol::safe_join(root, relative).map_err(|err| err.to_string())?;
    let mut rows = Vec::new();
    for entry in std::fs::read_dir(&folder).map_err(|_| "讀不到資料夾。".to_string())? {
        let entry = entry.map_err(|_| "讀不到資料夾。".to_string())?;
        let name = entry.file_name().to_string_lossy().to_string();
        if name.ends_with(".part") {
            continue;
        }
        let meta = entry.metadata().ok();
        let is_dir = meta.as_ref().map(|item| item.is_dir()).unwrap_or(false);
        let modified_ms = meta
            .as_ref()
            .and_then(|item| item.modified().ok())
            .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|time| time.as_millis())
            .unwrap_or(0);
        rows.push(DirItem {
            path: folder.join(&name).to_string_lossy().to_string(),
            kind: if is_dir { "drive#folder" } else { "drive#file" },
            size: meta.map(|item| item.len()).unwrap_or(0),
            modified_ms,
            name,
        });
    }
    rows.sort_by(|a, b| {
        let folder = (a.kind != "drive#folder") as u8;
        let other = (b.kind != "drive#folder") as u8;
        folder.cmp(&other).then_with(|| match sort {
            "name" => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
            "size" => b.size.cmp(&a.size).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())),
            _ => b.modified_ms.cmp(&a.modified_ms).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())),
        })
    });
    let total = rows.len();
    let end = (offset + limit).min(total);
    let items = if offset >= total { Vec::new() } else { rows[offset..end].to_vec() };
    Ok((items, total))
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

    #[test]
    fn gcid_matches_the_page_for_a_short_file() {
        // SHA-1("hello") then SHA-1 of that digest. One block, under 256 KiB.
        assert_eq!(gcid_bytes(b"hello"), "6b4f89a54e2d27ecd7e8da05b4ab8fd9d1d8b119");
        assert_eq!(gcid_bytes(b""), "da39a3ee5e6b4b0d3255bfef95601890afd80709");
        assert_eq!(gcid_block_size(1), 0x40000);
    }

    #[test]
    fn list_page_skips_partial_downloads() {
        let root = std::env::temp_dir().join("mythical-list-page");
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("films")).unwrap();
        std::fs::write(root.join("b.mkv"), b"bb").unwrap();
        std::fs::write(root.join("a.part"), b"nope").unwrap();
        let (items, total) = list_page(&root, ".", 0, 10, "name").unwrap();
        assert_eq!(total, 2);
        assert_eq!(items[0].name, "films");
        assert_eq!(items[0].kind, "drive#folder");
        assert_eq!(items[1].name, "b.mkv");
        let _ = std::fs::remove_dir_all(&root);
    }
}
