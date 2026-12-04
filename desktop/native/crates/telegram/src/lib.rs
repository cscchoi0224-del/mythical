//! Telegram user session for the GPUI window.
//!
//! Chimera used to keep a `teleproto` client inside the page. This crate talks
//! MTProto directly. The window asks for api id, api hash, the phone, the
//! login code, and the cloud password when Telegram asks for one.

use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;

use grammers_client::types::{LoginToken, PasswordToken, Peer};
use grammers_client::{Client, SignInError};
use grammers_mtsender::SenderPool;
use grammers_session::storages::SqliteSession;

pub struct Link {
    client: Client,
    api_hash: String,
    token: Option<LoginToken>,
    password: Option<PasswordToken>,
    peers: HashMap<i64, Peer>,
}

#[derive(Clone, Debug)]
pub struct DialogRow {
    pub id: i64,
    pub title: String,
    pub preview: String,
}

pub enum Step {
    In,
    Password { hint: String },
}

impl Link {
    pub async fn open(session_path: &Path, api_id: i32, api_hash: &str) -> Result<Self, String> {
        if api_id == 0 || api_hash.trim().is_empty() {
            return Err("先填 my.telegram.org 的 api_id 和 api_hash。".into());
        }
        if let Some(parent) = session_path.parent() {
            std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        let session = Arc::new(SqliteSession::open(session_path).map_err(|error| error.to_string())?);
        let pool = SenderPool::new(Arc::clone(&session), api_id);
        let client = Client::new(&pool);
        let SenderPool { runner, .. } = pool;
        tokio::spawn(runner.run());
        Ok(Self { client, api_hash: api_hash.trim().to_string(), token: None, password: None, peers: HashMap::new() })
    }

    pub async fn authorized(&self) -> Result<bool, String> {
        self.client.is_authorized().await.map_err(|error| error.to_string())
    }

    pub async fn send_code(&mut self, phone: &str) -> Result<(), String> {
        let phone = phone.trim();
        if phone.is_empty() {
            return Err("電話要含國碼。".into());
        }
        let token = self.client.request_login_code(phone, &self.api_hash).await.map_err(|error| error.to_string())?;
        self.token = Some(token);
        Ok(())
    }

    pub async fn sign_in(&mut self, code: &str) -> Result<Step, String> {
        let Some(token) = self.token.take() else {
            return Err("先索取驗證碼。".into());
        };
        match self.client.sign_in(&token, code.trim()).await {
            Ok(_) => Ok(Step::In),
            Err(SignInError::PasswordRequired(password)) => {
                let hint = password.hint().unwrap_or("").to_string();
                self.password = Some(password);
                Ok(Step::Password { hint })
            }
            Err(error) => {
                self.token = Some(token);
                Err(error.to_string())
            }
        }
    }

    pub async fn password(&mut self, password: &str) -> Result<(), String> {
        let Some(token) = self.password.take() else {
            return Err("現在不用雲端密碼。".into());
        };
        self.client.check_password(token, password.trim()).await.map_err(|error| error.to_string())?;
        self.token = None;
        Ok(())
    }

    pub async fn dialogs(&mut self) -> Result<Vec<DialogRow>, String> {
        let mut iter = self.client.iter_dialogs();
        let mut rows = Vec::new();
        self.peers.clear();
        while let Some(dialog) = iter.next().await.map_err(|error| error.to_string())? {
            if rows.len() >= 80 {
                break;
            }
            let peer = dialog.peer().clone();
            let id = peer.id().bot_api_dialog_id();
            let title = peer.name().unwrap_or("未命名").to_string();
            let preview = dialog.last_message.as_ref().map(|message| clip(message.text(), 80)).unwrap_or_default();
            self.peers.insert(id, peer);
            rows.push(DialogRow { id, title, preview });
        }
        Ok(rows)
    }

    pub async fn messages(&self, id: i64) -> Result<Vec<String>, String> {
        let Some(peer) = self.peers.get(&id) else {
            return Err("這個對話不在清單裡。先重新整理。".into());
        };
        let mut iter = self.client.iter_messages(peer);
        let mut lines = Vec::new();
        while let Some(message) = iter.next().await.map_err(|error| error.to_string())? {
            if lines.len() >= 40 {
                break;
            }
            let text = message.text().trim();
            if text.is_empty() {
                lines.push("（沒有文字）".into());
            } else {
                lines.push(text.to_string());
            }
        }
        lines.reverse();
        Ok(lines)
    }

    pub async fn send(&self, id: i64, text: &str) -> Result<(), String> {
        let text = text.trim();
        if text.is_empty() {
            return Err("沒有文字。".into());
        }
        let Some(peer) = self.peers.get(&id) else {
            return Err("這個對話不在清單裡。先重新整理。".into());
        };
        self.client.send_message(peer, text).await.map_err(|error| error.to_string())?;
        Ok(())
    }
}

fn clip(text: &str, max: usize) -> String {
    let mut out = String::new();
    for ch in text.chars() {
        if out.chars().count() >= max {
            out.push('…');
            break;
        }
        if ch == '\n' {
            out.push(' ');
        } else {
            out.push(ch);
        }
    }
    out
}
