//! Bridge types. Field names match `window.pianxia` and `src/lib/desktop.ts`.
//! PikPak login and link signing stay in TypeScript. This crate only describes
//! the JSON that crosses the process boundary.

use std::path::{Component, Path, PathBuf};

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize)]
pub struct DownloadProgress {
    pub loaded: u64,
    pub total: u64,
    pub threads: u32,
}

/// Playback body. Same camelCase object the React shelf already sends.
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayBody {
    #[serde(default)]
    pub urls: Vec<String>,
    #[serde(default)]
    pub titles: Vec<String>,
    pub theme: Option<String>,
    pub super_resolution: Option<bool>,
    pub hdr: Option<bool>,
    pub open_hdr: Option<bool>,
    pub fullscreen: Option<bool>,
    pub sharpen: Option<String>,
    pub sharpen_level: Option<String>,
    pub denoise: Option<String>,
    pub denoise_level: Option<String>,
    pub deband: Option<String>,
    pub close_on_end: Option<bool>,
    pub autoplay: Option<bool>,
    pub renderer: Option<String>,
    pub gpu_api: Option<String>,
    pub scale: Option<String>,
    pub shader: Option<String>,
    pub dlss5: Option<bool>,
    pub dlaa: Option<bool>,
    pub dlss_neural: Option<bool>,
    pub dlss_scale: Option<String>,
    pub dlss_passes: Option<String>,
    pub dlss_strength: Option<String>,
    pub dlss_network: Option<String>,
    pub dlss_mask: Option<bool>,
    pub picture_rev: Option<u32>,
    pub interpolate: Option<bool>,
}

pub fn lexical_absolute(path: &Path) -> Result<PathBuf, &'static str> {
    let absolute = std::path::absolute(path).map_err(|_| "路徑不對。")?;
    Ok(normalize(&absolute))
}

/// `path.resolve` + the prefix check in `download.cjs` `safeJoin`.
/// The target does not have to exist yet.
pub fn safe_join(root: &Path, relative: &str) -> Result<PathBuf, &'static str> {
    if root.as_os_str().is_empty() {
        return Err("路徑不對。");
    }
    let base = lexical_absolute(root)?;
    let rel = if relative.is_empty() { "." } else { relative };
    let next = lexical_absolute(&base.join(rel))?;
    if next != base && !next.starts_with(&base) {
        return Err("路徑不對。");
    }
    Ok(next)
}

fn normalize(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            other => out.push(other),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn play_body_uses_the_renderer_names() {
        let body: PlayBody = serde_json::from_str(
            r#"{"hdr":true,"dlss5":true,"dlssScale":"75","gpuApi":"vulkan","pictureRev":2,"interpolate":false}"#,
        )
        .unwrap();
        assert_eq!(body.hdr, Some(true));
        assert_eq!(body.dlss_scale.as_deref(), Some("75"));
        assert_eq!(body.gpu_api.as_deref(), Some("vulkan"));
        assert_eq!(body.picture_rev, Some(2));
        assert_eq!(body.interpolate, Some(false));
    }

    #[test]
    fn safe_join_blocks_escape() {
        let root = std::env::temp_dir().join("mythical-safe-join");
        let _ = std::fs::create_dir_all(&root);
        assert!(safe_join(&root, ".").is_ok());
        assert!(safe_join(&root, "films/a.mkv").is_ok());
        assert_eq!(safe_join(&root, "..").unwrap_err(), "路徑不對。");
        assert_eq!(safe_join(Path::new(""), "a").unwrap_err(), "路徑不對。");
    }
}
