use std::path::{Path, PathBuf};
use std::process::Command;

fn exists(path: &str) -> bool {
    !path.is_empty() && Path::new(path).is_file()
}

pub fn find_mpv() -> String {
    if let Ok(path) = std::env::var("PIANXIA_MPV") {
        if exists(&path) {
            return path;
        }
    }
    for path in [r"C:\Program Files (x86)\SVP 4\mpv64\mpv.exe", r"C:\Program Files\SVP 4\mpv64\mpv.exe"] {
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
    if cfg!(windows) { "mpv.exe".into() } else { "mpv".into() }
}

pub fn play_url(url: &str, title: &str) -> String {
    let mpv = find_mpv();
    let mut command = Command::new(&mpv);
    command.arg("--force-window=yes");
    command.arg("--keep-open=yes");
    command.arg("--no-terminal");
    command.arg(format!("--title={title}"));
    if cfg!(windows) {
        command.arg("--hwdec=d3d11va");
        command.arg("--gpu-api=d3d11");
        command.arg("--gpu-context=d3d11");
        command.arg("--vo=gpu-next");
    }
    command.arg(url);
    match command.spawn() {
        Ok(_) => format!("已交給 MPV：{title}"),
        Err(error) => format!("沒有叫起 MPV（{mpv}）。{error}。可設 PIANXIA_MPV。"),
    }
}
