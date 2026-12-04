use std::path::{Path, PathBuf};
use std::process::Command;

fn exists(path: &str) -> bool {
    !path.is_empty() && Path::new(path).is_file()
}

pub fn windows_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("MYTHICAL_WINDOWS_DIR") {
        return PathBuf::from(dir);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            if dir.join("phoenix-osc.lua").is_file() {
                return dir.to_path_buf();
            }
            let sibling = dir.join("..").join("windows");
            if sibling.join("phoenix-osc.lua").is_file() {
                return sibling;
            }
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..").join("windows")
}

pub fn find_mpv() -> String {
    if let Ok(path) = std::env::var("PIANXIA_MPV") {
        if exists(&path) {
            return path;
        }
    }
    let candidates = [
        r"C:\Program Files (x86)\SVP 4\mpv64\mpv.exe",
        r"C:\Program Files\SVP 4\mpv64\mpv.exe",
    ];
    for path in candidates {
        if exists(path) {
            return path.to_string();
        }
    }
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        let bundled = PathBuf::from(local).join("mpv").join("mpv.exe");
        if bundled.is_file() {
            return bundled.display().to_string();
        }
    }
    let roots = [
        std::env::var("PROGRAMFILES").unwrap_or_else(|_| r"C:\Program Files".into()),
        std::env::var("PROGRAMFILES(X86)").unwrap_or_else(|_| r"C:\Program Files (x86)".into()),
    ];
    for root in roots {
        let file = PathBuf::from(root).join("mpv").join("mpv.exe");
        if file.is_file() {
            return file.display().to_string();
        }
    }
    if cfg!(windows) { "mpv.exe".into() } else { "mpv".into() }
}

pub fn play(file: &Path) -> String {
    let mpv = find_mpv();
    let mut command = Command::new(&mpv);
    command.arg("--force-window=yes");
    command.arg("--keep-open=yes");
    command.arg("--no-terminal");
    if cfg!(windows) {
        command.arg("--hwdec=d3d11va");
        command.arg("--gpu-api=d3d11");
        command.arg("--gpu-context=d3d11");
        command.arg("--vo=gpu-next");
    }
    let dir = windows_dir();
    for script in ["phoenix-osc.lua", "phoenix-cmd.lua", "phoenix-sr.lua"] {
        let path = dir.join(script);
        if path.is_file() {
            command.arg(format!("--script={}", path.display()));
        }
    }
    command.arg(file);
    match command.spawn() {
        Ok(_) => format!("已交給 MPV：{}", file.display()),
        Err(error) => format!("沒有叫起 MPV（{mpv}）。{error}。可設 PIANXIA_MPV。"),
    }
}
