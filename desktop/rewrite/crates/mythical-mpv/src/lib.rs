//! Runtime binding to SVP's libmpv.
//!
//! The DLL is loaded with `libloading`. Do not build mpv from source for this
//! path: that build usually has no Vapoursynth, so SVP never attaches.
//!
//! `wid` and `input-ipc-server` are applied with `mpv_set_option_string`
//! before `mpv_initialize`. The pipe name stays `mpvpipe` because SVP Manager
//! auto-connects only to `\\.\pipe\mpvpipe`.

mod loader;
mod process;

use std::path::PathBuf;

pub use loader::PlayerHandle;

pub const IPC_SERVER: &str = "mpvpipe";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PreInitOption {
    pub name: &'static str,
    pub value: String,
}

/// Options that must be set before `mpv_initialize`.
pub fn pre_init_options(wid: isize) -> Vec<PreInitOption> {
    vec![
        PreInitOption { name: "wid", value: wid.to_string() },
        PreInitOption { name: "input-ipc-server", value: IPC_SERVER.into() },
        PreInitOption { name: "hwdec", value: "auto-copy".into() },
        PreInitOption { name: "hwdec-codecs", value: "all".into() },
        PreInitOption { name: "hr-seek-framedrop", value: "no".into() },
        PreInitOption { name: "vo", value: "gpu-next".into() },
        PreInitOption { name: "gpu-api", value: "d3d11".into() },
        PreInitOption { name: "keep-open", value: "yes".into() },
        PreInitOption { name: "osc", value: "no".into() },
        PreInitOption { name: "force-window", value: "no".into() },
        PreInitOption { name: "idle", value: "yes".into() },
        PreInitOption { name: "resume-playback", value: "no".into() },
    ]
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HwdecClass {
    /// Copy-back decoder. Required before a Vapoursynth filter.
    CopyBack,
    /// Frames stay on the GPU. SVP's filter will not see them.
    GpuOnly,
    Software,
    Unknown,
}

pub fn classify_hwdec(current: &str) -> HwdecClass {
    let value = current.trim().to_ascii_lowercase();
    if value.is_empty() || value == "no" || value == "unknown" {
        return HwdecClass::Software;
    }
    if value == "auto-copy" || value.ends_with("-copy") {
        return HwdecClass::CopyBack;
    }
    if value.contains("d3d11")
        || value.contains("nvdec")
        || value.contains("cuda")
        || value.contains("vaapi")
        || value.contains("videotoolbox")
        || value.contains("vulkan")
    {
        return HwdecClass::GpuOnly;
    }
    HwdecClass::Unknown
}

pub fn vapoursynth_attached(vf: &str) -> bool {
    vf.to_ascii_lowercase().contains("vapoursynth")
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Health {
    pub hwdec: HwdecClass,
    pub vapoursynth: bool,
}

impl Health {
    pub fn from_properties(hwdec_current: &str, vf: &str) -> Self {
        Self {
            hwdec: classify_hwdec(hwdec_current),
            vapoursynth: vapoursynth_attached(vf),
        }
    }

    pub fn summary(&self) -> String {
        match (self.hwdec, self.vapoursynth) {
            (HwdecClass::CopyBack, true) => "硬解 copy-back，SVP 已掛上。".into(),
            (HwdecClass::GpuOnly, true) => "SVP 已掛上，硬解與現有 Mythical 一樣是 d3d11va。".into(),
            (_, false) => "SVP 未掛上。確認 SVP 4 正在跑，且沒有另一個 mpv 佔用這條管線。".into(),
            _ => "SVP 已掛上。".into(),
        }
    }
}

/// `explicit` is `MYTHICAL_LIBMPV`. SVP's own DLL wins over anything we ship.
pub fn candidate_dlls_from(explicit: Option<&str>, local_app_data: Option<&str>) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(path) = explicit.map(str::trim).filter(|path| !path.is_empty()) {
        out.push(PathBuf::from(path));
    }
    out.push(PathBuf::from(r"C:\Program Files (x86)\SVP 4\mpv64\libmpv-2.dll"));
    out.push(PathBuf::from(r"C:\Program Files\SVP 4\mpv64\libmpv-2.dll"));
    if let Some(local) = local_app_data {
        out.push(PathBuf::from(local).join("Mythical").join("libmpv-2.dll"));
    }
    out.push(PathBuf::from("libmpv-2.dll"));
    out
}

pub fn resolve_dll() -> Result<PathBuf, String> {
    let explicit = std::env::var("MYTHICAL_LIBMPV").ok();
    let local = std::env::var("LOCALAPPDATA").ok();
    let found = candidate_dlls_from(explicit.as_deref(), local.as_deref())
        .into_iter()
        .find(|path| path.is_file());
    found.ok_or_else(|| {
        "找不到 SVP 的 libmpv-2.dll。不要改載自行編譯、沒有 Vapoursynth 的 libmpv。".into()
    })
}

#[derive(Debug)]
pub enum Command {
    Load(String),
    Pause(bool),
    Stop,
    SeekKeyframe(f64),
    SeekExact(f64),
    Volume(f64),
    Quit,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Event {
    FileLoaded,
    Ended { natural: bool },
    TimePos(f64),
    Duration(f64),
    Pause(bool),
    Health(Health),
    Died(String),
}

/// Arguments for SVP's own `mpv.exe`, matching the Electron player:
/// `hwdec=d3d11va` (not copy-back) and the pipe name SVP already watches.
pub fn embedded_args(wid: isize, pipe: &str) -> Vec<String> {
    vec![
        format!("--wid={wid}"),
        "--idle=yes".into(),
        "--keep-open=yes".into(),
        "--pause=yes".into(),
        "--force-window=no".into(),
        format!("--input-ipc-server={pipe}"),
        "--hwdec=d3d11va".into(),
        "--hwdec-codecs=all".into(),
        "--vd-lavc-dr=yes".into(),
        "--hr-seek-framedrop=no".into(),
        "--no-resume-playback".into(),
        "--vo=gpu-next".into(),
        "--gpu-api=d3d11".into(),
        "--gpu-context=d3d11".into(),
        "--deband=no".into(),
        "--osc=no".into(),
        "--osd-bar=no".into(),
        "--no-terminal".into(),
        "--input-default-bindings=no".into(),
        "--input-vo-keyboard=no".into(),
        "--cache=yes".into(),
        "--demuxer-max-bytes=512MiB".into(),
        "--demuxer-readahead-secs=30".into(),
        "--framedrop=no".into(),
        "--video-sync=audio".into(),
    ]
}

pub fn mpv_candidates(
    explicit: Option<&str>,
    local_app_data: Option<&str>,
    program_files: Option<&str>,
    program_files_x86: Option<&str>,
) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(path) = explicit.map(str::trim).filter(|path| !path.is_empty()) {
        out.push(PathBuf::from(path));
    }
    if let Some(root) = program_files_x86 {
        out.push(PathBuf::from(root).join("SVP 4").join("mpv64").join("mpv.exe"));
    }
    if let Some(root) = program_files {
        out.push(PathBuf::from(root).join("SVP 4").join("mpv64").join("mpv.exe"));
    }
    out.push(PathBuf::from(r"C:\Program Files (x86)\SVP 4\mpv64\mpv.exe"));
    out.push(PathBuf::from(r"C:\Program Files\SVP 4\mpv64\mpv.exe"));
    if let Some(local) = local_app_data {
        out.push(PathBuf::from(local).join("mpv").join("mpv.exe"));
    }
    out.push(PathBuf::from("mpv.exe"));
    out
}

pub fn resolve_mpv() -> Result<PathBuf, String> {
    let explicit = std::env::var("MYTHICAL_MPV")
        .ok()
        .or_else(|| std::env::var("PIANXIA_MPV").ok());
    let local = std::env::var("LOCALAPPDATA").ok();
    let program = std::env::var("PROGRAMFILES").ok();
    let program_x86 = std::env::var("PROGRAMFILES(X86)").ok();
    mpv_candidates(explicit.as_deref(), local.as_deref(), program.as_deref(), program_x86.as_deref())
        .into_iter()
        .find(|path| path.is_file())
        .ok_or_else(|| "找不到 SVP 的 mpv.exe。可設 MYTHICAL_MPV 指到它。".into())
}

pub fn command_line(command: &Command) -> String {
    let value = match command {
        Command::Load(path) => serde_json::json!({"command": ["loadfile", path, "replace"]}),
        Command::Pause(paused) => serde_json::json!({"command": ["set_property", "pause", paused]}),
        Command::Stop => serde_json::json!({"command": ["stop"]}),
        Command::SeekKeyframe(secs) => serde_json::json!({"command": ["seek", secs, "absolute+keyframes"]}),
        Command::SeekExact(secs) => serde_json::json!({"command": ["seek", secs, "absolute+exact"]}),
        Command::Volume(volume) => serde_json::json!({"command": ["set_property", "volume", volume]}),
        Command::Quit => serde_json::json!({"command": ["quit"]}),
    };
    value.to_string()
}

pub fn parse_ipc_line(line: &str) -> Option<IpcNote> {
    let value: serde_json::Value = serde_json::from_str(line.trim()).ok()?;
    let event = value.get("event").and_then(|item| item.as_str()).unwrap_or("");
    match event {
        "file-loaded" => Some(IpcNote::FileLoaded),
        "end-file" => {
            let reason = value.get("reason").and_then(|item| item.as_str()).unwrap_or("");
            Some(IpcNote::Ended { natural: reason == "eof" })
        }
        "property-change" => {
            let name = value.get("name").and_then(|item| item.as_str()).unwrap_or("");
            let data = value.get("data");
            match name {
                "time-pos" => data.and_then(|item| item.as_f64()).map(IpcNote::TimePos),
                "duration" => data.and_then(|item| item.as_f64()).map(IpcNote::Duration),
                "pause" => Some(IpcNote::Pause(data.and_then(|item| item.as_bool()).unwrap_or(false))),
                "vf" => data.and_then(|item| item.as_str()).map(|text| IpcNote::Vf(text.to_string())),
                "hwdec-current" => data.and_then(|item| item.as_str()).map(|text| IpcNote::Hwdec(text.to_string())),
                _ => None,
            }
        }
        _ => None,
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum IpcNote {
    FileLoaded,
    Ended { natural: bool },
    TimePos(f64),
    Duration(f64),
    Pause(bool),
    Vf(String),
    Hwdec(String),
}

pub use process::Engine;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn svp_options_are_pre_init_and_copy_back() {
        let options = pre_init_options(42);
        assert_eq!(options[0].name, "wid");
        assert_eq!(options[0].value, "42");
        assert_eq!(options[1].name, "input-ipc-server");
        assert_eq!(options[1].value, "mpvpipe");
        assert!(options.iter().any(|option| option.name == "hwdec" && option.value == "auto-copy"));
        assert!(options.iter().any(|option| option.value == "gpu-next"));
    }

    #[test]
    fn hwdec_classifier_rejects_gpu_only() {
        assert_eq!(classify_hwdec("d3d11va-copy"), HwdecClass::CopyBack);
        assert_eq!(classify_hwdec("nvdec-copy"), HwdecClass::CopyBack);
        assert_eq!(classify_hwdec("cuda-copy"), HwdecClass::CopyBack);
        assert_eq!(classify_hwdec("d3d11va"), HwdecClass::GpuOnly);
        assert_eq!(classify_hwdec("nvdec"), HwdecClass::GpuOnly);
        assert_eq!(classify_hwdec("no"), HwdecClass::Software);
    }

    #[test]
    fn health_does_not_pretend_svp_attached() {
        let missing = Health::from_properties("d3d11va-copy", "");
        assert!(!missing.vapoursynth);
        assert!(missing.summary().contains("未掛上"));
        let ready = Health::from_properties("nvdec-copy", "vapoursynth=[svp]");
        assert!(ready.vapoursynth);
        assert_eq!(ready.hwdec, HwdecClass::CopyBack);
        let shipping = Health::from_properties("d3d11va", "vapoursynth=[svp]");
        assert!(shipping.summary().contains("已掛上"));
        assert!(!shipping.summary().contains("未掛上"));
    }

    #[test]
    fn explicit_dll_is_searched_first() {
        let paths = candidate_dlls_from(Some(r"D:\svp\libmpv-2.dll"), Some(r"C:\Users\a\AppData\Local"));
        assert_eq!(paths[0], PathBuf::from(r"D:\svp\libmpv-2.dll"));
        assert!(paths.iter().any(|path| path.ends_with("libmpv-2.dll")));
    }

    #[test]
    fn embedded_args_match_the_working_player() {
        let args = embedded_args(42, "mpvpipe");
        assert!(args.iter().any(|arg| arg == "--wid=42"));
        assert!(args.iter().any(|arg| arg == "--input-ipc-server=mpvpipe"));
        assert!(args.iter().any(|arg| arg == "--hwdec=d3d11va"));
        assert!(args.iter().any(|arg| arg == "--vo=gpu-next"));
    }

    #[test]
    fn ipc_lines_become_notes() {
        assert_eq!(
            parse_ipc_line(r#"{"event":"property-change","name":"time-pos","data":12.5}"#),
            Some(IpcNote::TimePos(12.5))
        );
        assert_eq!(parse_ipc_line(r#"{"event":"end-file","reason":"eof"}"#), Some(IpcNote::Ended { natural: true }));
        assert_eq!(parse_ipc_line(r#"{"event":"end-file","reason":"stop"}"#), Some(IpcNote::Ended { natural: false }));
    }

    #[test]
    fn svp_mpv_is_preferred() {
        let paths = mpv_candidates(Some(r"D:\mpv.exe"), None, Some(r"C:\Program Files"), Some(r"C:\Program Files (x86)"));
        assert_eq!(paths[0], PathBuf::from(r"D:\mpv.exe"));
        assert!(paths.iter().any(|path| path.ends_with("mpv.exe")));
    }
}
