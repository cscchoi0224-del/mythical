//! Runtime binding to SVP's libmpv.
//!
//! The DLL is loaded with `libloading`. Do not build mpv from source for this
//! path: that build usually has no Vapoursynth, so SVP never attaches.
//!
//! `wid` and `input-ipc-server` are applied with `mpv_set_option_string`
//! before `mpv_initialize`. The pipe name stays `mpvpipe` because SVP Manager
//! auto-connects only to `\\.\pipe\mpvpipe`.

mod loader;

use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread::JoinHandle;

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
            (_, false) => "SVP 未掛上。管線必須是 mpvpipe，且這份 libmpv 要有 Vapoursynth。".into(),
            (HwdecClass::GpuOnly, true) => "SVP 已掛上，但硬解不是 copy-back，畫面可能是黑的。".into(),
            _ => "SVP 已掛上，硬解狀態不明。".into(),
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
    Quit,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Event {
    FileLoaded,
    EndFile,
    TimePos(f64),
    Duration(f64),
    Pause(bool),
    Health(Health),
    Died(String),
}

pub struct Session {
    commands: Sender<Command>,
    _thread: Option<JoinHandle<()>>,
}

impl Session {
    pub fn spawn(dll: &Path, wid: isize) -> Result<(Self, Receiver<Event>), String> {
        let (commands, command_rx) = mpsc::channel();
        let (event_tx, events) = mpsc::channel();
        let dll = dll.to_path_buf();
        let thread = std::thread::Builder::new()
            .name("mythical-mpv".into())
            .spawn(move || {
                if let Err(error) = loader::drive(dll, wid, command_rx, &event_tx) {
                    let _ = event_tx.send(Event::Died(error));
                }
            })
            .map_err(|error| format!("無法建立 mpv 執行緒：{error}"))?;
        Ok((
            Self {
                commands,
                _thread: Some(thread),
            },
            events,
        ))
    }

    pub fn send(&self, command: Command) -> Result<(), String> {
        self.commands
            .send(command)
            .map_err(|_| "mpv 執行緒已結束".into())
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        let _ = self.commands.send(Command::Quit);
    }
}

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
    }

    #[test]
    fn explicit_dll_is_searched_first() {
        let paths = candidate_dlls_from(Some(r"D:\svp\libmpv-2.dll"), Some(r"C:\Users\a\AppData\Local"));
        assert_eq!(paths[0], PathBuf::from(r"D:\svp\libmpv-2.dll"));
        assert!(paths.iter().any(|path| path.ends_with("libmpv-2.dll")));
    }
}
