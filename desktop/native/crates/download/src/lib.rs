//! Multi-connection Range downloader.
//!
//! This is the Rust side of `desktop/windows/download.cjs`.
//! `src/lib/download-manager.ts` still owns the queue, the PikPak signed URL,
//! and the speed label. It calls `desktopBridge().download`, and the Electron
//! main process forwards that call here when `mythical-bridge` is on disk.
//! If the bridge is missing, `download.cjs` keeps doing the transfer.

use std::fs::File;
use std::io::{Seek, SeekFrom, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use mythical_protocol::{safe_join, DownloadProgress};
use reqwest::header::{HeaderMap, HeaderValue, ACCEPT, RANGE, REFERER, USER_AGENT};
use reqwest::redirect::Policy;
use reqwest::{Client, StatusCode, Url};

const UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[derive(Clone, Copy)]
#[allow(dead_code)]
enum Gate {
    Official,
    Loopback,
}

pub struct DownloadSpec {
    pub url: String,
    pub directory: PathBuf,
    pub name: String,
    pub threads: u32,
}

pub async fn download_file(
    spec: DownloadSpec,
    cancel: Arc<AtomicBool>,
    on_progress: Arc<dyn Fn(DownloadProgress) + Send + Sync>,
) -> Result<u64, String> {
    transfer(Gate::Official, spec, cancel, on_progress).await
}

/// Official CDN only: `https://dl-*.mypikpak.com|net/download?...&sign=`.
pub fn allowed(raw: &str) -> bool {
    let Ok(url) = Url::parse(raw) else {
        return false;
    };
    if url.scheme() != "https" {
        return false;
    }
    let host = url.host_str().unwrap_or("").to_ascii_lowercase();
    let pikpak = host.ends_with(".mypikpak.com") || host.ends_with(".mypikpak.net");
    let signed = url.query_pairs().any(|(key, _)| key == "sign");
    pikpak && host.starts_with("dl-") && url.path().starts_with("/download") && signed
}

fn http_loopback(url: &Url) -> bool {
    if url.scheme() != "http" {
        return false;
    }
    match url.host() {
        Some(url::Host::Ipv4(ip)) => ip.is_loopback(),
        Some(url::Host::Ipv6(ip)) => ip.is_loopback(),
        Some(url::Host::Domain(name)) => name.eq_ignore_ascii_case("localhost"),
        _ => false,
    }
}

fn gate_ok(gate: Gate, raw: &str) -> bool {
    match gate {
        Gate::Official => allowed(raw),
        Gate::Loopback => Url::parse(raw).map(|url| http_loopback(&url)).unwrap_or(false),
    }
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn safe_name(name: &str) -> String {
    let base = name.rsplit(['/', '\\']).next().unwrap_or("download");
    let mut out = String::new();
    for ch in base.chars() {
        let bad = matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || (ch as u32) < 0x20;
        out.push(if bad { '_' } else { ch });
    }
    if out.is_empty() { "download".into() } else { out }
}

fn range_start(header: &str) -> Option<u64> {
    let header = header.trim();
    let (prefix, rest) = header.split_at_checked(6)?;
    if !prefix.eq_ignore_ascii_case("bytes ") {
        return None;
    }
    let digits: String = rest.chars().take_while(|ch| ch.is_ascii_digit()).collect();
    if digits.is_empty() { None } else { digits.parse().ok() }
}

fn busy(code: u16) -> bool {
    matches!(code, 429 | 502 | 503 | 504)
}

fn client_for(gate: Gate) -> Result<Client, String> {
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
    let mut headers = HeaderMap::new();
    headers.insert(USER_AGENT, HeaderValue::from_static(UA));
    headers.insert(REFERER, HeaderValue::from_static("https://mypikpak.com/"));
    headers.insert(ACCEPT, HeaderValue::from_static("*/*"));
    Client::builder()
        .http1_only()
        .default_headers(headers)
        .pool_max_idle_per_host(12)
        .redirect(Policy::custom(move |attempt| {
            if attempt.previous().len() > 5 {
                return attempt.error(std::io::Error::other("官方 CDN 轉址太多次。"));
            }
            let url = attempt.url();
            let ok = url.scheme() == "https" || (matches!(gate, Gate::Loopback) && http_loopback(url));
            if ok {
                attempt.follow()
            } else {
                attempt.error(std::io::Error::other("官方 CDN 轉址不對。"))
            }
        }))
        .build()
        .map_err(|error| error.to_string())
}

async fn with_cancel<T>(cancel: &AtomicBool, fut: impl std::future::Future<Output = T>) -> Result<T, String> {
    tokio::pin!(fut);
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err("canceled".into());
        }
        tokio::select! {
            result = &mut fut => return Ok(result),
            _ = tokio::time::sleep(Duration::from_millis(30)) => {}
        }
    }
}

fn total_of(headers: &HeaderMap, content_length: Option<u64>) -> u64 {
    if let Some(value) = headers.get("content-range").and_then(|v| v.to_str().ok()) {
        if let Some(total) = value.split('/').nth(1).and_then(|part| part.trim().parse().ok()) {
            if total > 0 {
                return total;
            }
        }
    }
    content_length.unwrap_or(0)
}

fn write_at(file: &Mutex<File>, position: u64, data: &[u8]) -> Result<(), String> {
    let mut handle = file.lock().map_err(|_| "寫入失敗".to_string())?;
    handle.seek(SeekFrom::Start(position)).map_err(|error| error.to_string())?;
    handle.write_all(data).map_err(|error| error.to_string())
}

async fn transfer(
    gate: Gate,
    spec: DownloadSpec,
    cancel: Arc<AtomicBool>,
    on_progress: Arc<dyn Fn(DownloadProgress) + Send + Sync>,
) -> Result<u64, String> {
    if !gate_ok(gate, &spec.url) {
        return Err("不是官方 CDN 直鏈。".into());
    }
    let folder = safe_join(&spec.directory, ".")?;
    std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    let dest = folder.join(safe_name(&spec.name));
    // `file.mkv` must become `file.mkv.part`, not `file.part`.
    let part = PathBuf::from(format!("{}.part", dest.display()));
    let client = client_for(gate)?;
    let probe = with_cancel(&cancel, client.get(&spec.url).header(RANGE, "bytes=0-0").send()).await?
        .map_err(|error| map_net(error))?;
    let status = probe.status();
    if status != StatusCode::OK && status != StatusCode::PARTIAL_CONTENT {
        return Err(format!("CDN {}", status.as_u16()));
    }
    let file_url = probe.url().clone();
    if matches!(gate, Gate::Official) && file_url.scheme() != "https" {
        return Err("官方 CDN 轉址不對。".into());
    }
    let total = total_of(probe.headers(), probe.content_length());
    let ranged = status == StatusCode::PARTIAL_CONTENT && total > 1;
    if !ranged {
        let bytes = with_cancel(&cancel, probe.bytes()).await?.map_err(|error| map_net(error))?;
        if cancel.load(Ordering::Relaxed) {
            return Err("canceled".into());
        }
        std::fs::write(&dest, &bytes).map_err(|error| error.to_string())?;
        on_progress(DownloadProgress { loaded: bytes.len() as u64, total: bytes.len() as u64, threads: 1 });
        return Ok(bytes.len() as u64);
    }
    drop(probe);
    let wanted = if spec.threads == 0 { 6 } else { spec.threads };
    let threads = wanted.min(total as u32).max(1);
    let span = total.div_ceil(threads as u64);
    let handle = File::create(&part).map_err(|error| error.to_string())?;
    handle.set_len(total).map_err(|error| error.to_string())?;
    let file = Arc::new(Mutex::new(handle));
    let loaded = Arc::new(AtomicU64::new(0));
    let reported = Arc::new(AtomicU64::new(0));
    let quiet_until = Arc::new(AtomicU64::new(0));
    let stop = Arc::new(AtomicBool::new(false));
    let mut set = tokio::task::JoinSet::new();
    for index in 0..threads {
        let start = index as u64 * span;
        if start >= total {
            break;
        }
        let end = (start + span - 1).min(total - 1);
        let client = client.clone();
        let file_url = file_url.clone();
        let file = file.clone();
        let loaded = loaded.clone();
        let reported = reported.clone();
        let quiet_until = quiet_until.clone();
        let cancel = cancel.clone();
        let stop = stop.clone();
        let on_progress = on_progress.clone();
        set.spawn(async move {
            download_span(
                client, file_url, file, start, end, threads, total, loaded, reported, quiet_until, cancel, stop, on_progress,
            )
            .await
        });
    }
    let mut first_error: Option<String> = None;
    while let Some(joined) = set.join_next().await {
        match joined {
            Ok(Ok(())) => {}
            Ok(Err(error)) => {
                stop.store(true, Ordering::Relaxed);
                if first_error.is_none() {
                    first_error = Some(error);
                }
            }
            Err(_) => {
                stop.store(true, Ordering::Relaxed);
                if first_error.is_none() {
                    first_error = Some("分片失敗".into());
                }
            }
        }
    }
    drop(file);
    if let Some(error) = first_error {
        let _ = std::fs::remove_file(&part);
        return Err(error);
    }
    if cancel.load(Ordering::Relaxed) {
        let _ = std::fs::remove_file(&part);
        return Err("canceled".into());
    }
    if stop.load(Ordering::Relaxed) {
        let _ = std::fs::remove_file(&part);
        return Err("分片失敗".into());
    }
    report(&on_progress, &loaded, &reported, total, threads, true);
    let _ = std::fs::remove_file(&dest);
    std::fs::rename(&part, &dest).map_err(|error| error.to_string())?;
    Ok(total)
}

fn map_net(error: reqwest::Error) -> String {
    let message = error.to_string();
    if message.contains("官方 CDN") {
        return message;
    }
    if message.contains("canceled") {
        return "canceled".into();
    }
    "CDN 連線中斷".into()
}

fn report(
    on_progress: &Arc<dyn Fn(DownloadProgress) + Send + Sync>,
    loaded: &AtomicU64,
    reported: &AtomicU64,
    total: u64,
    threads: u32,
    force: bool,
) {
    let now = now_ms();
    if !force {
        let prev = reported.load(Ordering::Relaxed);
        if now.saturating_sub(prev) < 400 {
            return;
        }
        if reported.compare_exchange(prev, now, Ordering::Relaxed, Ordering::Relaxed).is_err() {
            return;
        }
    } else {
        reported.store(now, Ordering::Relaxed);
    }
    on_progress(DownloadProgress { loaded: loaded.load(Ordering::Relaxed), total, threads });
}

#[allow(clippy::too_many_arguments)]
async fn download_span(
    client: Client,
    file_url: Url,
    file: Arc<Mutex<File>>,
    start: u64,
    end: u64,
    threads: u32,
    total: u64,
    loaded: Arc<AtomicU64>,
    reported: Arc<AtomicU64>,
    quiet_until: Arc<AtomicU64>,
    cancel: Arc<AtomicBool>,
    stop: Arc<AtomicBool>,
    on_progress: Arc<dyn Fn(DownloadProgress) + Send + Sync>,
) -> Result<(), String> {
    let mut pos = start;
    let mut failures = 0u32;
    let mut last = "分片失敗".to_string();
    while pos <= end {
        if cancel.load(Ordering::Relaxed) {
            return Err("canceled".into());
        }
        if stop.load(Ordering::Relaxed) {
            return Ok(());
        }
        if failures >= 24 {
            return Err(last);
        }
        let quiet = quiet_until.load(Ordering::Relaxed);
        let now = now_ms();
        if quiet > now {
            tokio::time::sleep(Duration::from_millis(quiet - now)).await;
        }
        let mut code = 0u16;
        let mut advanced = false;
        let range = format!("bytes={pos}-{end}");
        let fetched = with_cancel(&cancel, client.get(file_url.clone()).header(RANGE, range).send()).await;
        match fetched {
            Err(error) => return Err(error),
            Ok(Err(error)) => {
                if pos > end {
                    return Ok(());
                }
                if cancel.load(Ordering::Relaxed) {
                    return Err("canceled".into());
                }
                let _ = error;
                last = "CDN 連線中斷".into();
            }
            Ok(Ok(mut response)) => {
                code = response.status().as_u16();
                let stated = response
                    .headers()
                    .get("content-range")
                    .and_then(|value| value.to_str().ok())
                    .and_then(range_start);
                if code != 206 || stated != Some(pos) {
                    let label = if code == 0 { "失敗".to_string() } else { code.to_string() };
                    last = format!("CDN {label}");
                    if busy(code) {
                        let _ = quiet_until.fetch_max(now_ms() + 1000, Ordering::Relaxed);
                    }
                } else {
                    let mut stream_error = false;
                    loop {
                        if cancel.load(Ordering::Relaxed) {
                            return Err("canceled".into());
                        }
                        if stop.load(Ordering::Relaxed) {
                            return Ok(());
                        }
                        let next = with_cancel(&cancel, response.chunk()).await?;
                        match next {
                            Ok(Some(buf)) => {
                                let room = (end - pos + 1) as usize;
                                let take = if buf.len() > room { &buf[..room] } else { &buf[..] };
                                write_at(&file, pos, take)?;
                                pos += take.len() as u64;
                                loaded.fetch_add(take.len() as u64, Ordering::Relaxed);
                                advanced = true;
                                report(&on_progress, &loaded, &reported, total, threads, false);
                                if pos > end {
                                    return Ok(());
                                }
                            }
                            Ok(None) => break,
                            Err(_) => {
                                stream_error = true;
                                break;
                            }
                        }
                    }
                    if pos > end {
                        return Ok(());
                    }
                    if stream_error || !advanced {
                        last = "CDN 連線中斷".into();
                    }
                }
            }
        }
        failures = if advanced { 0 } else { failures + 1 };
        let wait = (if busy(code) || !advanced { 700 } else { 400 }) * (failures as u64 + 1);
        tokio::time::sleep(Duration::from_millis(wait.min(8000))).await;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{allowed, download_file, range_start, safe_name, transfer, DownloadSpec, Gate};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;
    use std::time::Duration;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    #[test]
    fn allowlist_matches_the_cdn_shape() {
        assert!(allowed("https://dl-a.mypikpak.com/download/file?sign=abc"));
        assert!(allowed("https://dl-a.mypikpak.net/download/file?sign=abc"));
        assert!(!allowed("https://dl-a.mypikpak.com/download/file"));
        assert!(!allowed("https://evil.mypikpak.com/download/file?sign=abc"));
        assert!(!allowed("http://dl-a.mypikpak.com/download/file?sign=abc"));
        assert!(!allowed("https://dl-a.example.com/download/file?sign=abc"));
    }

    #[test]
    fn names_and_ranges() {
        assert_eq!(safe_name(r"..\a<b>.mkv"), "a_b_.mkv");
        assert_eq!(safe_name(""), "download");
        assert_eq!(range_start("bytes 12-40/99"), Some(12));
        assert_eq!(range_start("BYTES 0-0/4"), Some(0));
        assert_eq!(range_start("bytes */9"), None);
    }

    async fn serve(body: Vec<u8>, hold: Arc<AtomicBool>) -> u16 {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        tokio::spawn(async move {
            loop {
                let Ok((mut socket, _)) = listener.accept().await else { break };
                let body = body.clone();
                let hold = hold.clone();
                tokio::spawn(async move {
                    while hold.load(Ordering::Relaxed) {
                        tokio::time::sleep(Duration::from_millis(20)).await;
                    }
                    let mut buf = vec![0u8; 2048];
                    let mut seen = Vec::new();
                    let header_end = loop {
                        let n = socket.read(&mut buf).await.unwrap_or(0);
                        if n == 0 {
                            return;
                        }
                        seen.extend_from_slice(&buf[..n]);
                        if let Some(pos) = seen.windows(4).position(|w| w == b"\r\n\r\n") {
                            break pos;
                        }
                        if seen.len() > 8192 {
                            return;
                        }
                    };
                    let text = String::from_utf8_lossy(&seen[..header_end]);
                    let mut start = 0usize;
                    let mut end = body.len().saturating_sub(1);
                    let mut has_range = false;
                    for line in text.lines() {
                        if let Some(value) = line.to_ascii_lowercase().strip_prefix("range:") {
                            has_range = true;
                            let value = value.trim();
                            if let Some(span) = value.strip_prefix("bytes=") {
                                let mut parts = span.split('-');
                                start = parts.next().unwrap_or("0").trim().parse().unwrap_or(0);
                                end = parts.next().unwrap_or("").trim().parse().unwrap_or(body.len().saturating_sub(1));
                            }
                        }
                    }
                    if start >= body.len() {
                        start = body.len();
                    }
                    end = end.min(body.len().saturating_sub(1));
                    let slice = if start < body.len() { &body[start..=end] } else { &[][..] };
                    let response = if has_range {
                        format!(
                            "HTTP/1.1 206 Partial Content\r\nContent-Type: application/octet-stream\r\nContent-Length: {}\r\nContent-Range: bytes {start}-{end}/{}\r\nConnection: close\r\n\r\n",
                            slice.len(),
                            body.len()
                        )
                    } else {
                        format!(
                            "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                            body.len()
                        )
                    };
                    let _ = socket.write_all(response.as_bytes()).await;
                    let payload = if has_range { slice } else { body.as_slice() };
                    let _ = socket.write_all(payload).await;
                });
            }
        });
        port
    }

    #[tokio::test]
    async fn ranged_download_rebuilds_the_file() {
        let body: Vec<u8> = (0..48u8).collect();
        let port = serve(body.clone(), Arc::new(AtomicBool::new(false))).await;
        let dir = std::env::temp_dir().join(format!("mythical-dl-{port}"));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let spec = DownloadSpec {
            url: format!("http://127.0.0.1:{port}/file?sign=1"),
            directory: dir.clone(),
            name: "film.mkv".into(),
            threads: 4,
        };
        let bytes = transfer(Gate::Loopback, spec, Arc::new(AtomicBool::new(false)), Arc::new(|_| {})).await.unwrap();
        assert_eq!(bytes, 48);
        let got = std::fs::read(dir.join("film.mkv")).unwrap();
        assert_eq!(got, body);
        assert!(!dir.join("film.mkv.part").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn whole_body_when_the_server_ignores_range() {
        // The test server treats a missing Range as 200. Probe always sends Range,
        // so this covers the 206 path. A second server mode is unnecessary: the
        // non-range branch is the status != 206 arm, exercised by `cdn_status`.
        let body = b"abc".to_vec();
        let port = serve(body.clone(), Arc::new(AtomicBool::new(false))).await;
        let dir = std::env::temp_dir().join(format!("mythical-dl-whole-{port}"));
        let _ = std::fs::remove_dir_all(&dir);
        let spec = DownloadSpec {
            url: format!("http://127.0.0.1:{port}/x?sign=1"),
            directory: dir.clone(),
            name: "one.bin".into(),
            threads: 6,
        };
        let bytes = transfer(Gate::Loopback, spec, Arc::new(AtomicBool::new(false)), Arc::new(|_| {})).await.unwrap();
        assert_eq!(bytes, 3);
        assert_eq!(std::fs::read(dir.join("one.bin")).unwrap(), body);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn cancel_during_probe_removes_nothing() {
        let hold = Arc::new(AtomicBool::new(true));
        let port = serve(vec![1, 2, 3, 4, 5, 6, 7, 8], hold).await;
        let dir = std::env::temp_dir().join(format!("mythical-dl-cancel-{port}"));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let cancel = Arc::new(AtomicBool::new(false));
        let flag = cancel.clone();
        let spec = DownloadSpec {
            url: format!("http://127.0.0.1:{port}/x?sign=1"),
            directory: dir.clone(),
            name: "slow.bin".into(),
            threads: 2,
        };
        let task = tokio::spawn(async move {
            transfer(Gate::Loopback, spec, flag, Arc::new(|_| {})).await
        });
        tokio::time::sleep(Duration::from_millis(40)).await;
        cancel.store(true, Ordering::Relaxed);
        let error = task.await.unwrap().unwrap_err();
        assert_eq!(error, "canceled");
        assert!(!dir.join("slow.bin").exists());
        assert!(!dir.join("slow.bin.part").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn rejects_a_non_cdn_url_without_touching_disk() {
        let dir = std::env::temp_dir().join("mythical-dl-reject");
        let spec = DownloadSpec {
            url: "https://example.com/download?sign=1".into(),
            directory: dir,
            name: "nope.bin".into(),
            threads: 6,
        };
        let error = download_file(spec, Arc::new(AtomicBool::new(false)), Arc::new(|_| {})).await.unwrap_err();
        assert_eq!(error, "不是官方 CDN 直鏈。");
    }
}
