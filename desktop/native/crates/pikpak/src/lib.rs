//! PikPak user and drive calls used by the GPUI window.
//!
//! The salts, client id, and request shape match `src/lib/pikpak/wire.server.ts`.
//! The React page is not on this path. Captcha still returns a URL; the window
//! opens it in the system browser because that page is PikPak's, not ours.

use std::time::{SystemTime, UNIX_EPOCH};

use md5::{Digest, Md5};
use reqwest::header::{ACCEPT, AUTHORIZATION, CONTENT_TYPE, HeaderMap, HeaderValue, REFERER, USER_AGENT};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const CLIENT_ID: &str = "YNxT9w7GMdWvEOKa";
const CLIENT_SECRET: &str = "dbw2OtmVEeuUvIptb1Coyg";
const CLIENT_VERSION: &str = "1.53.2";
const PACKAGE_NAME: &str = "com.pikcloud.pikpak";
const WEB_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36";
const USER_HOST: &str = "https://user.mypikpak.com";
const DRIVE_HOST: &str = "https://api-drive.mypikpak.com";
const SALTS: [&str; 8] = [
    "SOP04dGzk0TNO7t7t9ekDbAmx+eq0OI1ovEx",
    "nVBjhYiND4hZ2NCGyV5beamIr7k6ifAsAbl",
    "Ddjpt5B/Cit6EDq2a6cXgxY9lkEIOw4yC1GDF28KrA",
    "VVCogcmSNIVvgV6U+AochorydiSymi68YVNGiz",
    "u5ujk5sM62gpJOsB/1Gu/zsfgfZO",
    "dXYIiBOAHZgzSruaQ2Nhrqc2im",
    "z5jUTBSIpBN9g4qSJGlidNAutX6",
    "KJE2oveZ34du/g1tiimm",
];

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Creds {
    pub device_id: String,
    pub user_id: String,
    pub access_token: String,
    pub refresh_token: String,
    pub access_expires_at: u64,
    pub captcha_token: String,
    pub captcha_expires_at: u64,
    pub captcha_action: String,
}

#[derive(Clone, Debug)]
pub struct CloudFile {
    pub id: String,
    pub name: String,
    pub folder: bool,
    pub size: u64,
}

#[derive(Clone, Debug)]
pub enum Call<T> {
    Ready(T),
    Captcha { url: String, token: String, creds: Option<Creds> },
    Failed(String),
}

pub fn device_id() -> String {
    let mut n = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(1);
    let mut out = String::new();
    while out.len() < 32 {
        n = n.wrapping_mul(6364136223846793005).wrapping_add(1);
        out.push_str(&format!("{n:016x}"));
    }
    out.truncate(32);
    out
}

pub async fn login(username: &str, password: &str, device_id: &str, captcha_token: &str) -> Call<Creds> {
    let username = username.trim();
    if username.is_empty() || password.is_empty() {
        return Call::Failed("帳號和密碼都要填。".into());
    }
    let client = http();
    let (token, expires_at) = if captcha_token.is_empty() {
        match init_captcha(&client, device_id, "POST:/v1/auth/signin", username, "", "").await {
            Call::Ready(cap) => {
                if !cap.url.is_empty() {
                    return Call::Captcha { url: cap.url, token: cap.token, creds: None };
                }
                (cap.token, cap.expires_at)
            }
            Call::Captcha { url, token, .. } => return Call::Captcha { url, token, creds: None },
            Call::Failed(message) => return Call::Failed(message),
        }
    } else {
        (captcha_token.to_string(), now_ms() + 300_000)
    };
    let url = format!("{USER_HOST}/v1/auth/signin?client_id={CLIENT_ID}");
    let response = client
        .post(url)
        .headers(auth_headers(device_id, &token))
        .json(&json!({
            "captcha_token": token,
            "client_id": CLIENT_ID,
            "client_secret": CLIENT_SECRET,
            "username": username,
            "password": password,
        }))
        .send()
        .await;
    let Ok(response) = response else {
        return Call::Failed("連不到 PikPak，請稍後再試。".into());
    };
    let status = response.status().as_u16();
    let body = response.json::<Value>().await.unwrap_or(Value::Null);
    if !(200..300).contains(&status) || body.get("access_token").and_then(|v| v.as_str()).unwrap_or("").is_empty() {
        if captcha_problem(status, &body) {
            if let Call::Ready(cap) = init_captcha(&client, device_id, "POST:/v1/auth/signin", username, "", &token).await {
                if !cap.url.is_empty() {
                    return Call::Captcha { url: cap.url, token: cap.token, creds: None };
                }
            }
        }
        return Call::Failed(humanize(str_of(&body, "error"), str_of(&body, "error_description")));
    }
    let Some(mut creds) = token_to_creds(device_id, &body, None) else {
        return Call::Failed("登入成功但沒有取得使用者編號。".into());
    };
    creds.captcha_token = token;
    creds.captcha_expires_at = expires_at;
    creds.captcha_action = "POST:/v1/auth/signin".into();
    Call::Ready(creds)
}

pub async fn list_folder(creds: Creds, parent_id: &str) -> Call<(Vec<CloudFile>, Creds)> {
    let filters = json!({
        "phase": { "eq": "PHASE_TYPE_COMPLETE" },
        "trashed": { "eq": false },
    });
    let mut params = vec![
        ("thumbnail_size".into(), "SIZE_MEDIUM".into()),
        ("limit".into(), "100".into()),
        ("with_audit".into(), "true".into()),
        ("filters".into(), filters.to_string()),
    ];
    if !parent_id.is_empty() {
        params.push(("parent_id".into(), parent_id.into()));
    }
    match drive_get(creds, "/drive/v1/files", "GET:/drive/v1/files", &params).await {
        Call::Ready((body, creds)) => {
            let files = body
                .get("files")
                .and_then(|v| v.as_array())
                .map(|rows| rows.iter().filter_map(map_file).collect())
                .unwrap_or_default();
            Call::Ready((files, creds))
        }
        Call::Captcha { url, token, creds } => Call::Captcha { url, token, creds },
        Call::Failed(message) => Call::Failed(message),
    }
}

pub async fn play_url(creds: Creds, file_id: &str) -> Call<(String, Creds)> {
    let path = format!("/drive/v1/files/{file_id}");
    let action = format!("GET:/drive/v1/files/{file_id}");
    let played = drive_get(creds, &path, &action, &[("thumbnail_size".into(), "SIZE_LARGE".into()), ("usage".into(), "PLAY".into())]).await;
    let (body, mut creds) = match played {
        Call::Ready(pair) => pair,
        Call::Captcha { url, token, creds } => return Call::Captcha { url, token, creds },
        Call::Failed(message) => return Call::Failed(message),
    };
    if let Some(url) = pick_original_url(&body) {
        return Call::Ready((url, creds));
    }
    match drive_get(creds, &path, &action, &[("thumbnail_size".into(), "SIZE_LARGE".into()), ("usage".into(), "FETCH".into())]).await {
        Call::Ready((fetched, next)) => {
            creds = next;
            match pick_download_url(&fetched).or_else(|| pick_original_url(&fetched)) {
                Some(url) => Call::Ready((url, creds)),
                None => Call::Failed("沒有拿到播放直鏈。".into()),
            }
        }
        Call::Captcha { url, token, creds } => Call::Captcha { url, token, creds },
        Call::Failed(message) => Call::Failed(message),
    }
}

struct Cap {
    token: String,
    expires_at: u64,
    url: String,
}

fn http() -> Client {
    let _ = rustls::crypto::ring::default_provider().install_default();
    Client::builder().timeout(std::time::Duration::from_secs(25)).build().expect("http client")
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn md5_hex(text: &str) -> String {
    let mut hasher = Md5::new();
    hasher.update(text.as_bytes());
    format!("{:x}", hasher.finalize())
}

fn captcha_sign(device_id: &str, timestamp: &str) -> String {
    let mut mixed = format!("{CLIENT_ID}{CLIENT_VERSION}{PACKAGE_NAME}{device_id}{timestamp}");
    for salt in SALTS {
        mixed = md5_hex(&format!("{mixed}{salt}"));
    }
    format!("1.{mixed}")
}

async fn init_captcha(client: &Client, device_id: &str, action: &str, username: &str, user_id: &str, old_token: &str) -> Call<Cap> {
    let timestamp = now_ms().to_string();
    let mut meta = json!({
        "captcha_sign": captcha_sign(device_id, &timestamp),
        "timestamp": timestamp,
        "client_version": CLIENT_VERSION,
        "package_name": PACKAGE_NAME,
        "user_id": user_id,
    });
    if username.contains('@') {
        meta["email"] = json!(username);
    } else if !username.is_empty() {
        meta["username"] = json!(username);
    }
    let signed_action = if action == "POST:/v1/auth/signin" {
        format!("POST:{USER_HOST}/v1/auth/signin")
    } else {
        action.to_string()
    };
    let url = format!("{USER_HOST}/v1/shield/captcha/init?client_id={CLIENT_ID}");
    let response = client
        .post(url)
        .headers(base_headers(device_id, ""))
        .json(&json!({
            "action": signed_action,
            "captcha_token": old_token,
            "client_id": CLIENT_ID,
            "device_id": device_id,
            "redirect_uri": "xlaccsdk01://xbase.cloud/callback?state=harbor",
            "meta": meta,
        }))
        .send()
        .await;
    let Ok(response) = response else {
        return Call::Failed("連不到 PikPak，請稍後再試。".into());
    };
    let ok = response.status().is_success();
    let body = response.json::<Value>().await.unwrap_or(Value::Null);
    let token = str_of(&body, "captcha_token");
    if !ok || token.is_empty() {
        return Call::Failed(humanize(str_of(&body, "error"), str_of(&body, "error_description")));
    }
    let expires_in = body.get("expires_in").and_then(|v| v.as_u64()).unwrap_or(300);
    Call::Ready(Cap { token, expires_at: now_ms() + expires_in * 1000, url: str_of(&body, "url") })
}

fn token_to_creds(device_id: &str, body: &Value, previous: Option<&Creds>) -> Option<Creds> {
    let access = str_of(body, "access_token");
    let refresh = {
        let fresh = str_of(body, "refresh_token");
        if fresh.is_empty() { previous.map(|c| c.refresh_token.clone()).unwrap_or_default() } else { fresh }
    };
    if access.is_empty() || refresh.is_empty() {
        return None;
    }
    let expires_in = body.get("expires_in").and_then(|v| v.as_u64()).unwrap_or(3600);
    Some(Creds {
        device_id: device_id.into(),
        user_id: {
            let id = str_of(body, "sub");
            if id.is_empty() { previous.map(|c| c.user_id.clone()).unwrap_or_default() } else { id }
        },
        access_token: access,
        refresh_token: refresh,
        access_expires_at: now_ms() + expires_in * 1000,
        captcha_token: previous.map(|c| c.captcha_token.clone()).unwrap_or_default(),
        captcha_expires_at: previous.map(|c| c.captcha_expires_at).unwrap_or(0),
        captcha_action: previous.map(|c| c.captcha_action.clone()).unwrap_or_default(),
    })
}

async fn refresh_access(client: &Client, creds: Creds) -> Call<Creds> {
    let current = match ensure_captcha(client, creds, "POST:/v1/auth/token").await {
        Call::Ready(creds) => creds,
        other => return other,
    };
    let response = client
        .post(format!("{USER_HOST}/v1/auth/token"))
        .headers(auth_headers(&current.device_id, &current.captcha_token))
        .json(&json!({
            "client_id": CLIENT_ID,
            "client_secret": CLIENT_SECRET,
            "grant_type": "refresh_token",
            "refresh_token": current.refresh_token,
        }))
        .send()
        .await;
    let Ok(response) = response else {
        return Call::Failed("更新登入狀態失敗，請稍後再試。".into());
    };
    let status = response.status().as_u16();
    let body = response.json::<Value>().await.unwrap_or(Value::Null);
    if !(200..300).contains(&status) || str_of(&body, "access_token").is_empty() {
        let message = if auth_problem(status, &body) {
            "登入已過期，請重新登入。".into()
        } else {
            humanize(str_of(&body, "error"), str_of(&body, "error_description"))
        };
        return Call::Failed(message);
    }
    token_to_creds(&current.device_id, &body, Some(&current)).map(Call::Ready).unwrap_or_else(|| Call::Failed("登入已過期，請重新登入。".into()))
}

async fn ensure_captcha(client: &Client, mut creds: Creds, action: &str) -> Call<Creds> {
    let fresh = !creds.captcha_token.is_empty() && creds.captcha_expires_at > now_ms() + 15_000 && creds.captcha_action == action;
    if fresh {
        return Call::Ready(creds);
    }
    match init_captcha(client, &creds.device_id, action, "", &creds.user_id, &creds.captcha_token).await {
        Call::Ready(cap) => {
            creds.captcha_token = cap.token;
            creds.captcha_expires_at = cap.expires_at;
            creds.captcha_action = action.into();
            if !cap.url.is_empty() {
                Call::Captcha { url: cap.url, token: creds.captcha_token.clone(), creds: Some(creds) }
            } else {
                Call::Ready(creds)
            }
        }
        Call::Captcha { url, token, .. } => Call::Captcha { url, token, creds: Some(creds) },
        Call::Failed(message) => Call::Failed(message),
    }
}

async fn ensure_access(client: &Client, creds: Creds) -> Call<Creds> {
    if !creds.access_token.is_empty() && creds.access_expires_at > now_ms() + 60_000 {
        return Call::Ready(creds);
    }
    refresh_access(client, creds).await
}

async fn drive_get(creds: Creds, path: &str, action: &str, params: &[(String, String)]) -> Call<(Value, Creds)> {
    let client = http();
    let mut current = match ensure_access(&client, creds).await {
        Call::Ready(creds) => creds,
        Call::Captcha { url, token, creds } => return Call::Captcha { url, token, creds },
        Call::Failed(message) => return Call::Failed(message),
    };
    current = match ensure_captcha(&client, current, action).await {
        Call::Ready(creds) => creds,
        Call::Captcha { url, token, creds } => return Call::Captcha { url, token, creds },
        Call::Failed(message) => return Call::Failed(message),
    };
    let mut round = match get_drive(&client, &current, path, params).await {
        Ok(pair) => pair,
        Err(message) => return Call::Failed(message),
    };
    if captcha_problem(round.0, &round.1) {
        match init_captcha(&client, &current.device_id, action, "", &current.user_id, &current.captcha_token).await {
            Call::Ready(cap) => {
                current.captcha_token = cap.token;
                current.captcha_expires_at = cap.expires_at;
                current.captcha_action = action.into();
                if !cap.url.is_empty() {
                    return Call::Captcha { url: cap.url, token: current.captcha_token.clone(), creds: Some(current) };
                }
            }
            Call::Failed(message) => return Call::Failed(message),
            Call::Captcha { url, token, .. } => return Call::Captcha { url, token, creds: Some(current) },
        }
        round = match get_drive(&client, &current, path, params).await {
            Ok(pair) => pair,
            Err(message) => return Call::Failed(message),
        };
    }
    if auth_problem(round.0, &round.1) {
        current.access_expires_at = 0;
        current = match refresh_access(&client, current).await {
            Call::Ready(creds) => creds,
            Call::Captcha { url, token, creds } => return Call::Captcha { url, token, creds },
            Call::Failed(message) => return Call::Failed(message),
        };
        round = match get_drive(&client, &current, path, params).await {
            Ok(pair) => pair,
            Err(message) => return Call::Failed(message),
        };
    }
    if !(200..300).contains(&round.0) || round.1.is_null() || round.1.get("error").is_some() {
        return Call::Failed(humanize(str_of(&round.1, "error"), str_of(&round.1, "error_description")));
    }
    Call::Ready((round.1, current))
}

async fn get_drive(client: &Client, creds: &Creds, path: &str, params: &[(String, String)]) -> Result<(u16, Value), String> {
    let response = client
        .get(format!("{DRIVE_HOST}{path}"))
        .query(params)
        .headers(base_headers(&creds.device_id, &creds.captcha_token))
        .header(AUTHORIZATION, format!("Bearer {}", creds.access_token))
        .send()
        .await
        .map_err(|_| "讀取雲端檔案失敗，請稍後再試。".to_string())?;
    let status = response.status().as_u16();
    let body = response.json::<Value>().await.unwrap_or(Value::Null);
    Ok((status, body))
}

fn map_file(value: &Value) -> Option<CloudFile> {
    let kind = str_of(value, "kind");
    if kind != "drive#file" && kind != "drive#folder" {
        return None;
    }
    let id = str_of(value, "id");
    let name = str_of(value, "name");
    if id.is_empty() || name.is_empty() {
        return None;
    }
    let size = value.get("size").and_then(|v| v.as_u64().or_else(|| v.as_str().and_then(|s| s.parse().ok()))).unwrap_or(0);
    Some(CloudFile { id, name, folder: kind == "drive#folder", size })
}

fn str_of(value: &Value, key: &str) -> String {
    value.get(key).and_then(|v| v.as_str()).unwrap_or("").to_string()
}

fn humanize(reason: String, message: String) -> String {
    let blob = format!("{reason} {message}").to_lowercase();
    if blob.contains("invalid_account_or_password") || blob.contains("password") || blob.contains("invalid_grant") {
        return "帳號或密碼不正確，或登入已失效。".into();
    }
    if blob.contains("captcha") {
        return "PikPak 要求先完成驗證。".into();
    }
    if message.is_empty() { reason } else { message }
}

fn auth_problem(status: u16, body: &Value) -> bool {
    if status == 401 {
        return true;
    }
    let reason = format!("{} {}", str_of(body, "error"), str_of(body, "error_description")).to_lowercase();
    body.get("error_code").and_then(|v| v.as_i64()) == Some(16) || reason.contains("unauthenticated") || reason.contains("invalid_grant") || reason.contains("token")
}

fn captcha_problem(status: u16, body: &Value) -> bool {
    let code = body.get("error_code").and_then(|v| v.as_i64()).unwrap_or(0);
    let reason = format!("{} {} {}", str_of(body, "error"), str_of(body, "error_description"), str_of(body, "error_message")).to_lowercase();
    code == 4002 || code == 9 || reason.contains("captcha") || (status == 400 && reason.contains("verify"))
}

fn base_headers(device_id: &str, captcha_token: &str) -> HeaderMap {
    let mut headers = HeaderMap::new();
    headers.insert(USER_AGENT, HeaderValue::from_static(WEB_UA));
    headers.insert(REFERER, HeaderValue::from_static("https://mypikpak.com/"));
    headers.insert("x-client-id", HeaderValue::from_static(CLIENT_ID));
    headers.insert("x-client-version", HeaderValue::from_static(CLIENT_VERSION));
    headers.insert("x-device-id", HeaderValue::from_str(device_id).unwrap_or(HeaderValue::from_static("mythical")));
    headers.insert(ACCEPT, HeaderValue::from_static("application/json"));
    headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json; charset=utf-8"));
    if !captcha_token.is_empty() {
        if let Ok(value) = HeaderValue::from_str(captcha_token) {
            headers.insert("x-captcha-token", value);
        }
    }
    headers
}

fn auth_headers(device_id: &str, captcha_token: &str) -> HeaderMap {
    let mut headers = HeaderMap::new();
    headers.insert(USER_AGENT, HeaderValue::from_str(&format!("ANDROID-{PACKAGE_NAME}/{CLIENT_VERSION}")).unwrap());
    headers.insert("x-client-id", HeaderValue::from_static(CLIENT_ID));
    headers.insert("x-client-version", HeaderValue::from_static(CLIENT_VERSION));
    headers.insert("x-device-id", HeaderValue::from_str(device_id).unwrap_or(HeaderValue::from_static("mythical")));
    headers.insert("x-device-model", HeaderValue::from_static("Pixel 7"));
    headers.insert("x-os-version", HeaderValue::from_static("13"));
    headers.insert(ACCEPT, HeaderValue::from_static("application/json"));
    headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json; charset=utf-8"));
    if !captcha_token.is_empty() {
        if let Ok(value) = HeaderValue::from_str(captcha_token) {
            headers.insert("x-captcha-token", value);
        }
    }
    headers
}

pub fn pick_original_url(body: &Value) -> Option<String> {
    let loose = loose_original(body);
    let medias = body.get("medias").and_then(|v| v.as_array());
    let mut origin_fast = String::new();
    let mut origin_any = String::new();
    let mut fast = String::new();
    let mut fast_height = -1i64;
    let mut any = String::new();
    if let Some(medias) = medias {
        for item in medias {
            let url = https_file_url(&media_url(item));
            if url.is_empty() {
                continue;
            }
            if any.is_empty() {
                any = url.clone();
            }
            let height = item.get("video").and_then(|v| v.get("height")).and_then(|v| v.as_i64()).unwrap_or(0);
            if is_fast_download(&url) && height >= fast_height {
                fast = url.clone();
                fast_height = height;
            }
            if !is_origin_media(item) {
                continue;
            }
            if is_fast_download(&url) && origin_fast.is_empty() {
                origin_fast = url;
            } else if origin_any.is_empty() {
                origin_any = url;
            }
        }
    }
    if !origin_fast.is_empty() {
        return Some(origin_fast);
    }
    if !loose.is_empty() && is_fast_download(&loose) {
        return Some(loose);
    }
    if !origin_any.is_empty() {
        return Some(origin_any);
    }
    if !loose.is_empty() {
        return Some(loose);
    }
    if !fast.is_empty() { Some(fast) } else if !any.is_empty() { Some(any) } else { None }
}

pub fn pick_download_url(body: &Value) -> Option<String> {
    let size = str_of(body, "size");
    let octet = body.get("links").and_then(|v| v.get("application/octet-stream")).map(|v| str_of(v, "url")).unwrap_or_default();
    let mut ranked = vec![https_file_url(&octet), https_file_url(&str_of(body, "web_content_link"))];
    ranked.retain(|url| !url.is_empty());
    ranked.sort_by_key(|url| {
        let fast = if is_fast_download(url) { 8 } else { 0 };
        let raw = if is_transcoded(url) { 0 } else { 4 };
        let sized = if !size.is_empty() && link_query(url, "f") == size { 2 } else { 0 };
        std::cmp::Reverse(fast + raw + sized)
    });
    ranked.into_iter().find(|url| !is_transcoded(url))
}

fn media_url(item: &Value) -> String {
    let linked = item.get("link").map(|v| str_of(v, "url")).unwrap_or_default();
    if linked.is_empty() { str_of(item, "redirect_link") } else { linked }
}

fn loose_original(body: &Value) -> String {
    let octet = body.get("links").and_then(|v| v.get("application/octet-stream")).map(|v| str_of(v, "url")).unwrap_or_default();
    let web = https_file_url(&str_of(body, "web_content_link"));
    if !web.is_empty() { web } else { https_file_url(&octet) }
}

fn https_file_url(url: &str) -> String {
    if url.starts_with("https://") && !is_dav_link(url) { url.to_string() } else { String::new() }
}

fn is_dav_link(url: &str) -> bool {
    let Ok(parsed) = url::Url::parse(url) else { return true };
    let host = parsed.host_str().unwrap_or("").to_ascii_lowercase();
    host == "dav.mypikpak.com" || host.ends_with(".dav.mypikpak.com")
}

fn is_fast_download(url: &str) -> bool {
    let Ok(parsed) = url::Url::parse(url) else { return false };
    let host = parsed.host_str().unwrap_or("").to_ascii_lowercase();
    let pikpak = host.ends_with(".mypikpak.com") || host.ends_with(".mypikpak.net");
    let signed = parsed.query_pairs().any(|(key, _)| key == "sign");
    parsed.scheme() == "https" && pikpak && host.starts_with("dl-") && parsed.path().starts_with("/download") && signed
}

fn is_origin_media(media: &Value) -> bool {
    if media.get("is_origin").and_then(|v| v.as_bool()) == Some(true) {
        return true;
    }
    let name = format!("{} {}", str_of(media, "media_name"), str_of(media, "resolution_name")).to_lowercase();
    name.contains("origin") || name.contains("原始") || name.contains("原檔")
}

fn is_transcoded(url: &str) -> bool {
    link_query(url, "category").eq_ignore_ascii_case("transcoded")
}

fn link_query(url: &str, key: &str) -> String {
    url::Url::parse(url).ok().and_then(|parsed| parsed.query_pairs().find(|(name, _)| name == key).map(|(_, value)| value.into_owned())).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn captcha_sign_is_stable() {
        let sign = captcha_sign("00112233445566778899aabbccddeeff", "1700000000000");
        assert!(sign.starts_with("1."));
        assert_eq!(sign.len(), 34);
        assert_eq!(sign, captcha_sign("00112233445566778899aabbccddeeff", "1700000000000"));
    }

    #[test]
    fn prefers_raw_signed_link() {
        let body = json!({
            "size": "10",
            "links": { "application/octet-stream": { "url": "https://dl-a.mypikpak.com/download/raw?sign=1&f=10" } },
            "web_content_link": "https://dl-a.mypikpak.com/download/trans?sign=1&category=transcoded"
        });
        assert_eq!(pick_download_url(&body).as_deref(), Some("https://dl-a.mypikpak.com/download/raw?sign=1&f=10"));
    }

    #[test]
    fn skips_webdav() {
        let body = json!({
            "medias": [{ "is_origin": true, "link": { "url": "https://dav.mypikpak.com/file" }, "media_name": "原始" }],
            "web_content_link": "https://dl-b.mypikpak.com/download/ok?sign=abc"
        });
        assert_eq!(pick_original_url(&body).as_deref(), Some("https://dl-b.mypikpak.com/download/ok?sign=abc"));
    }
}
