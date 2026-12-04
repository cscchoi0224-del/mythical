//! Background session for the GPUI window.
//!
//! PikPak and Telegram both block on the network. The window only sends a job
//! and paints whatever comes back. Credentials stay in the user data directory.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, mpsc};
use std::time::{SystemTime, UNIX_EPOCH};

use mythical_download::{DownloadSpec, download_file};
use mythical_pikpak::{self, Call, CloudFile, Creds};
use mythical_protocol::DownloadProgress;
use mythical_telegram::{DialogRow, Link, Step};
use serde::{Deserialize, Serialize};

#[derive(Clone)]
pub enum Job {
    Login { username: String, password: String, resume_captcha: bool },
    List { parent: String },
    Play { id: String, name: String },
    Download { id: String, name: String },
    Code { api_id: i32, api_hash: String, phone: String },
    Sign { code: String },
    Password { password: String },
    Dialogs,
    Open { id: i64 },
    Send { id: i64, text: String },
    LogoutCloud,
    LogoutTelegram,
}

pub enum Update {
    Status(String),
    Cloud(bool),
    Files(Vec<CloudFile>),
    Captcha(String),
    Dialogs(Vec<DialogRow>),
    Lines(Vec<String>),
    NeedCode,
    NeedPassword(String),
    Telegram(bool),
}

pub struct Bridge {
    tx: tokio::sync::mpsc::Sender<Job>,
    rx: mpsc::Receiver<Update>,
}

impl Bridge {
    pub fn start() -> Self {
        let (tx, mut incoming) = tokio::sync::mpsc::channel(32);
        let (out_tx, rx) = mpsc::channel();
        std::thread::spawn(move || {
            let runtime = tokio::runtime::Builder::new_current_thread().enable_all().build().expect("runtime");
            runtime.block_on(async move {
                let mut worker = Worker::boot(&out_tx).await;
                while let Some(job) = incoming.recv().await {
                    worker.handle(job, &out_tx).await;
                }
            });
        });
        Self { tx, rx }
    }

    pub fn send(&self, job: Job) {
        let _ = self.tx.try_send(job);
    }

    pub fn poll(&self) -> Option<Update> {
        self.rx.try_recv().ok()
    }
}

struct Worker {
    dir: PathBuf,
    device_id: String,
    creds: Option<Creds>,
    captcha: String,
    link: Option<Link>,
    api_id: i32,
    api_hash: String,
}

#[derive(Serialize, Deserialize)]
struct TgFile {
    api_id: i32,
    api_hash: String,
}

impl Worker {
    async fn boot(out: &mpsc::Sender<Update>) -> Self {
        let dir = data_dir();
        let _ = std::fs::create_dir_all(&dir);
        let device_id = load_device(&dir);
        let creds = std::fs::read_to_string(dir.join("pikpak.json")).ok().and_then(|text| serde_json::from_str(&text).ok());
        let tg: Option<TgFile> = std::fs::read_to_string(dir.join("telegram.json")).ok().and_then(|text| serde_json::from_str(&text).ok());
        let mut worker = Self {
            dir,
            device_id,
            creds,
            captcha: String::new(),
            link: None,
            api_id: tg.as_ref().map(|row| row.api_id).unwrap_or(0),
            api_hash: tg.map(|row| row.api_hash).unwrap_or_default(),
        };
        let signed = worker.creds.is_some();
        let _ = out.send(Update::Cloud(signed));
        if signed {
            worker.list("", out).await;
        }
        if worker.api_id != 0 {
            worker.attach(out).await;
        }
        worker
    }

    async fn handle(&mut self, job: Job, out: &mpsc::Sender<Update>) {
        match job {
            Job::Login { username, password, resume_captcha } => {
                let token = if resume_captcha { self.captcha.clone() } else { String::new() };
                match mythical_pikpak::login(&username, &password, &self.device_id, &token).await {
                    Call::Ready(creds) => {
                        self.captcha.clear();
                        self.store_creds(creds);
                        let _ = out.send(Update::Cloud(true));
                        let _ = out.send(Update::Status("已登入 PikPak。".into()));
                        self.list("", out).await;
                    }
                    Call::Captcha { url, token, .. } => {
                        self.captcha = token;
                        let _ = out.send(Update::Captcha(url));
                    }
                    Call::Failed(message) => {
                        let _ = out.send(Update::Status(message));
                    }
                }
            }
            Job::List { parent } => self.list(&parent, out).await,
            Job::Play { id, name } => self.play(id, name, out).await,
            Job::Download { id, name } => self.download(id, name, out).await,
            Job::Code { api_id, api_hash, phone } => {
                self.api_id = api_id;
                self.api_hash = api_hash;
                self.save_tg();
                self.link = None;
                if self.attach(out).await {
                    if let Some(link) = self.link.as_mut() {
                        match link.send_code(&phone).await {
                            Ok(()) => {
                                let _ = out.send(Update::NeedCode);
                                let _ = out.send(Update::Status("驗證碼已寄出。".into()));
                            }
                            Err(message) => {
                                let _ = out.send(Update::Status(message));
                            }
                        }
                    }
                }
            }
            Job::Sign { code } => {
                let step = {
                    let Some(link) = self.link.as_mut() else {
                        let _ = out.send(Update::Status("Telegram 還沒連上。".into()));
                        return;
                    };
                    link.sign_in(&code).await
                };
                match step {
                    Ok(Step::In) => {
                        let _ = out.send(Update::Telegram(true));
                        let _ = out.send(Update::Status("已登入 Telegram。".into()));
                        self.dialogs(out).await;
                    }
                    Ok(Step::Password { hint }) => {
                        let _ = out.send(Update::NeedPassword(hint));
                    }
                    Err(message) => {
                        let _ = out.send(Update::Status(message));
                    }
                }
            }
            Job::Password { password } => {
                let result = {
                    let Some(link) = self.link.as_mut() else {
                        return;
                    };
                    link.password(&password).await
                };
                match result {
                    Ok(()) => {
                        let _ = out.send(Update::Telegram(true));
                        self.dialogs(out).await;
                    }
                    Err(message) => {
                        let _ = out.send(Update::Status(message));
                    }
                }
            }
            Job::Dialogs => self.dialogs(out).await,
            Job::Open { id } => {
                let Some(link) = self.link.as_ref() else {
                    return;
                };
                match link.messages(id).await {
                    Ok(lines) => {
                        let _ = out.send(Update::Lines(lines));
                    }
                    Err(message) => {
                        let _ = out.send(Update::Status(message));
                    }
                }
            }
            Job::Send { id, text } => {
                let sent = {
                    let Some(link) = self.link.as_ref() else {
                        return;
                    };
                    link.send(id, &text).await
                };
                match sent {
                    Ok(()) => {
                        let _ = out.send(Update::Status("已送出。".into()));
                        if let Some(link) = self.link.as_ref() {
                            if let Ok(lines) = link.messages(id).await {
                                let _ = out.send(Update::Lines(lines));
                            }
                        }
                    }
                    Err(message) => {
                        let _ = out.send(Update::Status(message));
                    }
                }
            }
            Job::LogoutCloud => {
                self.creds = None;
                let _ = std::fs::remove_file(self.dir.join("pikpak.json"));
                let _ = out.send(Update::Cloud(false));
                let _ = out.send(Update::Files(Vec::new()));
                let _ = out.send(Update::Status("已登出 PikPak。".into()));
            }
            Job::LogoutTelegram => {
                self.link = None;
                let _ = std::fs::remove_file(self.dir.join("telegram.session"));
                let _ = out.send(Update::Telegram(false));
                let _ = out.send(Update::Dialogs(Vec::new()));
                let _ = out.send(Update::Status("已登出 Telegram。".into()));
            }
        }
    }

    fn store_creds(&mut self, creds: Creds) {
        if let Ok(text) = serde_json::to_string(&creds) {
            let _ = std::fs::write(self.dir.join("pikpak.json"), text);
        }
        self.creds = Some(creds);
    }

    fn save_tg(&self) {
        let text = serde_json::to_string(&TgFile { api_id: self.api_id, api_hash: self.api_hash.clone() }).unwrap_or_default();
        let _ = std::fs::write(self.dir.join("telegram.json"), text);
    }

    async fn list(&mut self, parent: &str, out: &mpsc::Sender<Update>) {
        let Some(creds) = self.creds.clone() else {
            let _ = out.send(Update::Status("請先登入 PikPak。".into()));
            return;
        };
        match mythical_pikpak::list_folder(creds, parent).await {
            Call::Ready((files, creds)) => {
                self.store_creds(creds);
                let _ = out.send(Update::Files(files));
            }
            Call::Captcha { url, token, creds } => {
                self.captcha = token;
                if let Some(creds) = creds {
                    self.store_creds(creds);
                }
                let _ = out.send(Update::Captcha(url));
            }
            Call::Failed(message) => {
                let _ = out.send(Update::Status(message));
            }
        }
    }

    async fn url_for(&mut self, id: &str, out: &mpsc::Sender<Update>) -> Option<String> {
        let creds = self.creds.clone()?;
        match mythical_pikpak::play_url(creds, id).await {
            Call::Ready((url, creds)) => {
                self.store_creds(creds);
                Some(url)
            }
            Call::Captcha { url, token, creds } => {
                self.captcha = token;
                if let Some(creds) = creds {
                    self.store_creds(creds);
                }
                let _ = out.send(Update::Captcha(url));
                None
            }
            Call::Failed(message) => {
                let _ = out.send(Update::Status(message));
                None
            }
        }
    }

    async fn play(&mut self, id: String, name: String, out: &mpsc::Sender<Update>) {
        let Some(url) = self.url_for(&id, out).await else {
            return;
        };
        let _ = out.send(Update::Status(crate::mpv::play_url(&url, &name)));
    }

    async fn download(&mut self, id: String, name: String, out: &mpsc::Sender<Update>) {
        let Some(url) = self.url_for(&id, out).await else {
            return;
        };
        let directory = self.dir.join("downloads");
        let _ = std::fs::create_dir_all(&directory);
        let name = safe_name(&name);
        let _ = out.send(Update::Status(format!("開始下載 {name}")));
        let stamp = Arc::new(AtomicU64::new(0));
        let progress_out = out.clone();
        let label = name.clone();
        let on_progress = Arc::new(move |progress: DownloadProgress| {
            let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
            let previous = stamp.load(Ordering::Relaxed);
            if progress.total == 0 || now.saturating_sub(previous) < 400 && progress.loaded != progress.total {
                return;
            }
            stamp.store(now, Ordering::Relaxed);
            let _ = progress_out.send(Update::Status(format!("下載 {label} {} / {}", progress.loaded, progress.total)));
        });
        match download_file(DownloadSpec { url, directory: directory.clone(), name: name.clone(), threads: 6 }, Arc::new(AtomicBool::new(false)), on_progress).await {
            Ok(_) => {
                let _ = out.send(Update::Status(format!("已存到 {}", directory.join(name).display())));
            }
            Err(message) => {
                let _ = out.send(Update::Status(message));
            }
        }
    }

    async fn attach(&mut self, out: &mpsc::Sender<Update>) -> bool {
        if self.link.is_some() {
            return true;
        }
        match Link::open(&self.dir.join("telegram.session"), self.api_id, &self.api_hash).await {
            Ok(link) => {
                let authorized = link.authorized().await.unwrap_or(false);
                self.link = Some(link);
                let _ = out.send(Update::Telegram(authorized));
                if authorized {
                    self.dialogs(out).await;
                }
                true
            }
            Err(message) => {
                let _ = out.send(Update::Status(message));
                false
            }
        }
    }

    async fn dialogs(&mut self, out: &mpsc::Sender<Update>) {
        let Some(link) = self.link.as_mut() else {
            let _ = out.send(Update::Status("請先登入 Telegram。".into()));
            return;
        };
        match link.dialogs().await {
            Ok(rows) => {
                let _ = out.send(Update::Dialogs(rows));
            }
            Err(message) => {
                let _ = out.send(Update::Status(message));
            }
        }
    }
}

fn data_dir() -> PathBuf {
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        return PathBuf::from(local).join("Mythical");
    }
    if let Ok(home) = std::env::var("HOME") {
        return PathBuf::from(home).join(".local").join("share").join("Mythical");
    }
    PathBuf::from("Mythical")
}

fn load_device(dir: &PathBuf) -> String {
    let path = dir.join("device-id.txt");
    if let Ok(text) = std::fs::read_to_string(&path) {
        let text = text.trim().to_string();
        if text.len() == 32 && text.chars().all(|ch| ch.is_ascii_hexdigit()) {
            return text;
        }
    }
    let id = mythical_pikpak::device_id();
    let _ = std::fs::write(path, &id);
    id
}

fn safe_name(name: &str) -> String {
    let cleaned: String = name.chars().map(|ch| if ch == '/' || ch == '\\' || ch == ':' { '_' } else { ch }).collect();
    let cleaned = cleaned.trim();
    if cleaned.is_empty() { "download".into() } else { cleaned.to_string() }
}
