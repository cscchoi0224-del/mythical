//! Mythical 3.4 native bridge.
//!
//! Electron stays the window so the existing React UI keeps working.
//! `desktop/windows/rust-bridge.cjs` spawns this process and speaks one JSON
//! object per line. The page never opens the CDN socket and never builds mpv
//! arguments. PikPak signing stays in `download-manager.ts`; this process only
//! accepts a URL that already matches the official CDN allowlist.
//!
//! The 3.3 GPUI binary drew a second shelf and never loaded the real app, so it
//! is gone. A GPU shell comes back only when it can host that same UI.

use std::collections::HashMap;
use std::io::{Stdout, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use mythical_download::{download_file, DownloadSpec};
use mythical_media::thumb_key;
use mythical_mpv::{build_args, PlayerHost};
use mythical_protocol::{DownloadProgress, PlayBody};
use serde::Deserialize;
use serde_json::{json, Value};
use tokio::io::{AsyncBufReadExt, BufReader};

#[derive(Deserialize)]
struct Rpc {
    id: String,
    method: String,
    #[serde(default)]
    params: Value,
}

#[tokio::main]
async fn main() {
    let stdout = Arc::new(Mutex::new(std::io::stdout()));
    let jobs: Arc<Mutex<HashMap<String, Arc<AtomicBool>>>> = Arc::new(Mutex::new(HashMap::new()));
    let mut lines = BufReader::new(tokio::io::stdin()).lines();
    while let Ok(Some(line)) = lines.next_line().await {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let rpc: Rpc = match serde_json::from_str(line) {
            Ok(rpc) => rpc,
            Err(error) => {
                emit(&stdout, &json!({"ok": false, "message": error.to_string()}));
                continue;
            }
        };
        match rpc.method.as_str() {
            "ping" => emit(&stdout, &json!({"id": rpc.id, "ok": true, "version": "3.4.0"})),
            "cancel" => {
                let file_id = rpc.params.get("id").and_then(|value| value.as_str()).unwrap_or("");
                if let Some(flag) = jobs.lock().ok().and_then(|map| map.get(file_id).cloned()) {
                    flag.store(true, Ordering::Relaxed);
                }
                emit(&stdout, &json!({"id": rpc.id, "ok": true}));
            }
            "download" => spawn_download(rpc, stdout.clone(), jobs.clone()),
            "mpv-args" => emit(&stdout, &mpv_args(&rpc.id, &rpc.params)),
            "thumb-key" => emit(&stdout, &thumb(&rpc.id, &rpc.params)),
            other => emit(
                &stdout,
                &json!({"id": rpc.id, "ok": false, "message": format!("不認識的方法 {other}")}),
            ),
        }
    }
}

fn spawn_download(rpc: Rpc, stdout: Arc<Mutex<Stdout>>, jobs: Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>) {
    let rpc_id = rpc.id.clone();
    let file_id = rpc.params.get("id").and_then(|value| value.as_str()).unwrap_or("").to_string();
    let spec = DownloadSpec {
        url: rpc.params.get("url").and_then(|value| value.as_str()).unwrap_or("").to_string(),
        directory: PathBuf::from(rpc.params.get("directory").and_then(|value| value.as_str()).unwrap_or("")),
        name: rpc.params.get("name").and_then(|value| value.as_str()).unwrap_or("download").to_string(),
        threads: rpc.params.get("threads").and_then(|value| value.as_u64()).unwrap_or(6) as u32,
    };
    let cancel = Arc::new(AtomicBool::new(false));
    if !file_id.is_empty() {
        if let Ok(mut map) = jobs.lock() {
            map.insert(file_id.clone(), cancel.clone());
        }
    }
    tokio::spawn(async move {
        let progress_out = stdout.clone();
        let progress_rpc = rpc_id.clone();
        let progress_file = file_id.clone();
        let on_progress = Arc::new(move |info: DownloadProgress| {
            emit(
                &progress_out,
                &json!({
                    "event": "progress",
                    "rpc": progress_rpc,
                    "id": progress_file,
                    "loaded": info.loaded,
                    "total": info.total,
                    "threads": info.threads,
                }),
            );
        });
        let result = download_file(spec, cancel, on_progress).await;
        if !file_id.is_empty() {
            if let Ok(mut map) = jobs.lock() {
                map.remove(&file_id);
            }
        }
        match result {
            Ok(bytes) => emit(&stdout, &json!({"id": rpc_id, "ok": true, "bytes": bytes})),
            Err(message) => emit(&stdout, &json!({"id": rpc_id, "ok": false, "message": message})),
        }
    });
}

fn emit(stdout: &Mutex<Stdout>, value: &Value) {
    if let Ok(mut out) = stdout.lock() {
        let _ = writeln!(out, "{value}");
        let _ = out.flush();
    }
}

fn host_from(value: &Value) -> PlayerHost {
    let present = value
        .get("present")
        .and_then(|item| item.as_array())
        .map(|items| items.iter().filter_map(|item| item.as_str().map(|text| text.to_string())).collect())
        .unwrap_or_default();
    PlayerHost {
        windows_dir: value.get("windowsDir").and_then(|item| item.as_str()).unwrap_or("").into(),
        tmp_dir: value.get("tmpDir").and_then(|item| item.as_str()).unwrap_or("").into(),
        svp_mpv: value.get("svpMpv").and_then(|item| item.as_str()).unwrap_or("").into(),
        bundled_mpv: value.get("bundledMpv").and_then(|item| item.as_str()).unwrap_or("").into(),
        env_mpv: value.get("envMpv").and_then(|item| item.as_str()).unwrap_or("").into(),
        candidates: Vec::new(),
        present,
    }
}

fn mpv_args(id: &str, params: &Value) -> Value {
    let body: PlayBody = match serde_json::from_value(params.get("body").cloned().unwrap_or(Value::Null)) {
        Ok(body) => body,
        Err(error) => return json!({"id": id, "ok": false, "message": error.to_string()}),
    };
    let playlist = params.get("playlist").and_then(|item| item.as_str()).unwrap_or("");
    let safe = params.get("safe").and_then(|item| item.as_bool()).unwrap_or(false);
    let host = host_from(params.get("host").unwrap_or(&Value::Null));
    json!({"id": id, "ok": true, "args": build_args(&body, playlist, safe, &host)})
}

fn thumb(id: &str, params: &Value) -> Value {
    let path = params.get("path").and_then(|item| item.as_str()).unwrap_or("");
    let size = params.get("size").and_then(|item| item.as_u64()).unwrap_or(0);
    let modified = params.get("modifiedTime").and_then(|item| item.as_str()).unwrap_or("");
    json!({"id": id, "ok": true, "key": thumb_key(path, size, modified)})
}
