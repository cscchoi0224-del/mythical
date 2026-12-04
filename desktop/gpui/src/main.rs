//! Mythical window.
//!
//! Phoenix lists the PikPak drive. Chimera lists Telegram dialogs.
//! Neither view is a web page. Playback still hands the signed URL to MPV.

#![windows_subsystem = "windows"]

mod bridge;
mod mpv;

use std::time::Duration;

use bridge::{Bridge, Job, Update};
use gpui::{
    AnyElement, App, Bounds, Context, FocusHandle, KeyDownEvent, SharedString, Window, WindowBounds, WindowOptions, div, prelude::*, px, rgb, size,
};
use gpui_platform::application;
use mythical_pikpak::CloudFile;
use mythical_telegram::DialogRow;

const INK: u32 = 0x110e0b;
const IVORY: u32 = 0xf6f1e8;
const BRASS: u32 = 0xd4a15a;
const PANEL: u32 = 0x1b1713;
const LINE: u32 = 0x3a3228;
const DIM: u32 = 0xa3988c;
const ON: u32 = 0x2a241c;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Realm {
    Phoenix,
    Chimera,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Field {
    User,
    Pass,
    ApiId,
    ApiHash,
    Phone,
    Code,
    Password,
    Compose,
}

struct Mythical {
    realm: Realm,
    focus: Field,
    focus_handle: FocusHandle,
    status: SharedString,
    bridge: Bridge,
    cloud: bool,
    user: String,
    pass: String,
    captcha: String,
    files: Vec<CloudFile>,
    stack: Vec<(String, String)>,
    selected: Option<usize>,
    telegram: bool,
    need_code: bool,
    need_password: bool,
    api_id: String,
    api_hash: String,
    phone: String,
    code: String,
    password: String,
    dialogs: Vec<DialogRow>,
    open_id: Option<i64>,
    lines: Vec<String>,
    compose: String,
}

impl Mythical {
    fn new(cx: &mut Context<Self>) -> Self {
        let focus_handle = cx.focus_handle();
        let app = Self {
            realm: Realm::Phoenix,
            focus: Field::User,
            focus_handle,
            status: "片庫接 PikPak，奇美拉接 Telegram。".into(),
            bridge: Bridge::start(),
            cloud: false,
            user: String::new(),
            pass: String::new(),
            captcha: String::new(),
            files: Vec::new(),
            stack: Vec::new(),
            selected: None,
            telegram: false,
            need_code: false,
            need_password: false,
            api_id: String::new(),
            api_hash: String::new(),
            phone: String::new(),
            code: String::new(),
            password: String::new(),
            dialogs: Vec::new(),
            open_id: None,
            lines: Vec::new(),
            compose: String::new(),
        };
        cx.spawn(async move |this, cx| {
            loop {
                cx.background_executor().timer(Duration::from_millis(200)).await;
                if this.update(cx, |this, cx| {
                    if this.pump() {
                        cx.notify();
                    }
                }).is_err() {
                    break;
                }
            }
        }).detach();
        app
    }

    fn pump(&mut self) -> bool {
        let mut changed = false;
        while let Some(update) = self.bridge.poll() {
            changed = true;
            match update {
                Update::Status(text) => self.status = text.into(),
                Update::Cloud(on) => {
                    self.cloud = on;
                    if !on {
                        self.files.clear();
                        self.stack.clear();
                        self.selected = None;
                    }
                }
                Update::Files(files) => {
                    self.files = files;
                    self.selected = None;
                    self.status = format!("這個資料夾有 {} 項。", self.files.len()).into();
                }
                Update::Captcha(url) => {
                    self.captcha = url.clone();
                    self.status = "PikPak 要先完成驗證。已嘗試打開瀏覽器。".into();
                    open_url(&url);
                }
                Update::Dialogs(rows) => {
                    self.dialogs = rows;
                    self.telegram = true;
                    self.need_code = false;
                    self.need_password = false;
                    self.status = format!("奇美拉 {} 個對話。", self.dialogs.len()).into();
                }
                Update::Lines(lines) => self.lines = lines,
                Update::NeedCode => self.need_code = true,
                Update::NeedPassword(hint) => {
                    self.need_password = true;
                    self.status = if hint.is_empty() { "Telegram 要雲端密碼。".into() } else { format!("雲端密碼。提示：{hint}").into() };
                }
                Update::Telegram(on) => {
                    self.telegram = on;
                    if on {
                        self.need_code = false;
                        self.need_password = false;
                    } else {
                        self.dialogs.clear();
                        self.lines.clear();
                        self.open_id = None;
                    }
                }
            }
        }
        changed
    }

    fn type_key(&mut self, event: &KeyDownEvent, _: &mut Window, cx: &mut Context<Self>) {
        let key: &str = event.keystroke.key.as_ref();
        if key == "backspace" {
            self.buffer().pop();
            cx.notify();
            return;
        }
        if key == "enter" {
            self.submit(cx);
            return;
        }
        if key == "tab" {
            self.focus = match self.focus {
                Field::User => Field::Pass,
                Field::Pass => Field::User,
                Field::ApiId => Field::ApiHash,
                Field::ApiHash => Field::Phone,
                Field::Phone => Field::ApiId,
                Field::Code => Field::Code,
                Field::Password => Field::Password,
                Field::Compose => Field::Compose,
            };
            cx.notify();
            return;
        }
        let written = event.keystroke.key_char.as_ref().map(|text| text.to_string()).filter(|text| text.chars().count() == 1);
        let written = written.or_else(|| (key.len() == 1).then(|| key.to_string()));
        if let Some(text) = written {
            if self.focus != Field::Pass && self.focus != Field::Password {
                self.buffer().push_str(&text);
            } else {
                self.buffer().push_str(&text);
            }
            cx.notify();
        }
    }

    fn buffer(&mut self) -> &mut String {
        match self.focus {
            Field::User => &mut self.user,
            Field::Pass => &mut self.pass,
            Field::ApiId => &mut self.api_id,
            Field::ApiHash => &mut self.api_hash,
            Field::Phone => &mut self.phone,
            Field::Code => &mut self.code,
            Field::Password => &mut self.password,
            Field::Compose => &mut self.compose,
        }
    }

    fn submit(&mut self, cx: &mut Context<Self>) {
        match self.focus {
            Field::User | Field::Pass => self.login(false, cx),
            Field::ApiId | Field::ApiHash | Field::Phone => self.request_code(cx),
            Field::Code => self.sign(cx),
            Field::Password => self.cloud_password(cx),
            Field::Compose => self.send(cx),
        }
    }

    fn login(&mut self, resume: bool, cx: &mut Context<Self>) {
        self.status = "正在登入 PikPak…".into();
        self.bridge.send(Job::Login { username: self.user.clone(), password: self.pass.clone(), resume_captcha: resume });
        cx.notify();
    }

    fn list_here(&mut self, cx: &mut Context<Self>) {
        let parent = self.stack.last().map(|(id, _)| id.clone()).unwrap_or_default();
        self.bridge.send(Job::List { parent });
        cx.notify();
    }

    fn request_code(&mut self, cx: &mut Context<Self>) {
        let Ok(api_id) = self.api_id.trim().parse::<i32>() else {
            self.status = "api_id 要是數字。".into();
            cx.notify();
            return;
        };
        self.status = "正在向 Telegram 索取驗證碼…".into();
        self.bridge.send(Job::Code { api_id, api_hash: self.api_hash.clone(), phone: self.phone.clone() });
        cx.notify();
    }

    fn sign(&mut self, cx: &mut Context<Self>) {
        self.bridge.send(Job::Sign { code: self.code.clone() });
        self.status = "正在登入 Telegram…".into();
        cx.notify();
    }

    fn cloud_password(&mut self, cx: &mut Context<Self>) {
        self.bridge.send(Job::Password { password: self.password.clone() });
        cx.notify();
    }

    fn send(&mut self, cx: &mut Context<Self>) {
        let Some(id) = self.open_id else {
            self.status = "先選一個對話。".into();
            cx.notify();
            return;
        };
        let text = self.compose.clone();
        self.compose.clear();
        self.bridge.send(Job::Send { id, text });
        cx.notify();
    }

    fn open_selected(&mut self, index: usize, cx: &mut Context<Self>) {
        let Some(file) = self.files.get(index).cloned() else {
            return;
        };
        if file.folder {
            self.stack.push((file.id, file.name));
            self.list_here(cx);
            return;
        }
        if self.selected == Some(index) {
            self.bridge.send(Job::Play { id: file.id, name: file.name });
            self.status = "正在取播放直鏈…".into();
        } else {
            self.selected = Some(index);
        }
        cx.notify();
    }
}

impl Render for Mythical {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.focus_handle.focus(window, cx);
        let realm = self.realm;
        div()
            .id("mythical")
            .track_focus(&self.focus_handle)
            .on_key_down(cx.listener(Self::type_key))
            .size_full()
            .flex()
            .flex_col()
            .bg(rgb(INK))
            .text_color(rgb(IVORY))
            .font_family("Microsoft JhengHei")
            .child(self.bar(cx))
            .child(div().flex_1().min_h_0().child(if realm == Realm::Phoenix { self.phoenix(cx) } else { self.chimera(cx) }))
            .child(self.footer())
    }
}

impl Mythical {
    fn bar(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let phoenix = self.realm == Realm::Phoenix;
        div()
            .h(px(56.))
            .flex()
            .items_center()
            .gap_3()
            .px_4()
            .bg(rgb(PANEL))
            .border_b_1()
            .border_color(rgb(LINE))
            .child(div().text_color(rgb(BRASS)).child("Mythical"))
            .child(tab(cx, "phoenix-tab", "Phoenix", phoenix, Realm::Phoenix))
            .child(tab(cx, "chimera-tab", "Chimera", !phoenix, Realm::Chimera))
    }

    fn footer(&self) -> impl IntoElement {
        div()
            .h(px(36.))
            .flex()
            .items_center()
            .px_4()
            .text_sm()
            .text_color(rgb(DIM))
            .border_t_1()
            .border_color(rgb(LINE))
            .child(self.status.clone())
    }

    fn phoenix(&mut self, cx: &mut Context<Self>) -> AnyElement {
        if !self.cloud {
            return self.cloud_form(cx).into_any_element();
        }
        let crumb = if self.stack.is_empty() {
            "雲端根目錄".to_string()
        } else {
            self.stack.iter().map(|(_, name)| name.as_str()).collect::<Vec<_>>().join(" / ")
        };
        let files = self.files.clone();
        let selected = self.selected;
        div()
            .size_full()
            .flex()
            .flex_col()
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_3()
                    .px_4()
                    .h(px(48.))
                    .child(div().flex_1().text_sm().text_color(rgb(DIM)).child(crumb))
                    .child(button(cx, "up", "上一層", |this, cx| {
                        this.stack.pop();
                        this.list_here(cx);
                    }))
                    .child(button(cx, "reload", "重新整理", |this, cx| this.list_here(cx)))
                    .child(button(cx, "download", "下載", |this, cx| {
                        let Some(index) = this.selected else {
                            this.status = "先選一個檔案。".into();
                            cx.notify();
                            return;
                        };
                        let Some(file) = this.files.get(index).cloned() else { return };
                        if file.folder {
                            this.status = "資料夾不能這樣下載。".into();
                            cx.notify();
                            return;
                        }
                        this.bridge.send(Job::Download { id: file.id, name: file.name });
                        this.status = "正在取下載直鏈…".into();
                        cx.notify();
                    }))
                    .child(button(cx, "logout-cloud", "登出", |this, cx| {
                        this.bridge.send(Job::LogoutCloud);
                        cx.notify();
                    })),
            )
            .child(
                div()
                    .id("phoenix-files")
                    .flex_1()
                    .overflow_scroll()
                    .p_4()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .children(files.into_iter().enumerate().map(move |(index, file)| {
                        let on = selected == Some(index);
                        let label = if file.folder { format!("資料夾  {}", file.name) } else { format!("{}  {}", bytes(file.size), file.name) };
                        div()
                            .id(("file", index))
                            .h(px(44.))
                            .px_3()
                            .flex()
                            .items_center()
                            .rounded_md()
                            .bg(rgb(if on { ON } else { PANEL }))
                            .border_1()
                            .border_color(rgb(if on { BRASS } else { LINE }))
                            .cursor_pointer()
                            .child(label)
                            .on_click(cx.listener(move |this, _, _, cx| this.open_selected(index, cx)))
                    })),
            )
            .into_any_element()
    }

    fn cloud_form(&mut self, cx: &mut Context<Self>) -> impl IntoElement {
        div()
            .size_full()
            .flex()
            .flex_col()
            .gap_3()
            .p_8()
            .child(div().text_color(rgb(BRASS)).child("登入 PikPak"))
            .child(field_row("帳號", &self.user, self.focus == Field::User))
            .child(field_row("密碼", &mask(&self.pass), self.focus == Field::Pass))
            .child(
                div()
                    .flex()
                    .gap_3()
                    .child(button(cx, "focus-user", "填帳號", |this, cx| {
                        this.focus = Field::User;
                        cx.notify();
                    }))
                    .child(button(cx, "focus-pass", "填密碼", |this, cx| {
                        this.focus = Field::Pass;
                        cx.notify();
                    }))
                    .child(button(cx, "do-login", "登入", |this, cx| this.login(false, cx)))
                    .when(!self.captcha.is_empty(), |row| {
                        row.child(button(cx, "retry-captcha", "我已完成驗證", |this, cx| this.login(true, cx)))
                    }),
            )
            .when(!self.captcha.is_empty(), |col| col.child(div().text_sm().text_color(rgb(DIM)).child(self.captcha.clone())))
    }

    fn chimera(&mut self, cx: &mut Context<Self>) -> AnyElement {
        if !self.telegram {
            return self.telegram_form(cx).into_any_element();
        }
        let dialogs = self.dialogs.clone();
        let open_id = self.open_id;
        let lines = self.lines.clone();
        let compose = if self.focus == Field::Compose { format!("{}▌", self.compose) } else { self.compose.clone() };
        div()
            .size_full()
            .flex()
            .child(
                div()
                    .w(px(280.))
                    .h_full()
                    .border_r_1()
                    .border_color(rgb(LINE))
                    .flex()
                    .flex_col()
                    .child(
                        div()
                            .px_4()
                            .h(px(48.))
                            .flex()
                            .items_center()
                            .justify_between()
                            .child(div().text_color(rgb(BRASS)).child("對話"))
                            .child(button(cx, "reload-tg", "重新整理", |this, cx| {
                                this.bridge.send(Job::Dialogs);
                                cx.notify();
                            })),
                    )
                    .child(
                        div().id("threads").flex_1().overflow_scroll().children(dialogs.into_iter().enumerate().map(|(index, row)| {
                            let on = open_id == Some(row.id);
                            let id = row.id;
                            div()
                                .id(("thread", index))
                                .px_4()
                                .py_3()
                                .cursor_pointer()
                                .bg(rgb(if on { ON } else { INK }))
                                .border_b_1()
                                .border_color(rgb(LINE))
                                .child(div().child(row.title))
                                .child(div().text_sm().text_color(rgb(DIM)).child(row.preview))
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.open_id = Some(id);
                                    this.focus = Field::Compose;
                                    this.bridge.send(Job::Open { id });
                                    cx.notify();
                                }))
                        })),
                    ),
            )
            .child(
                div()
                    .flex_1()
                    .h_full()
                    .flex()
                    .flex_col()
                    .child(div().id("chimera-lines").flex_1().overflow_scroll().p_4().flex().flex_col().gap_2().children(lines.into_iter().enumerate().map(|(index, line)| {
                        div().id(("line", index)).max_w(px(560.)).px_3().py_2().rounded_md().bg(rgb(PANEL)).child(line)
                    })))
                    .child(
                        div()
                            .h(px(56.))
                            .px_4()
                            .flex()
                            .items_center()
                            .gap_3()
                            .border_t_1()
                            .border_color(rgb(LINE))
                            .child(div().flex_1().child(if compose.is_empty() { "輸入訊息，Enter 送出".into() } else { compose }))
                            .child(button(cx, "compose", "輸入", |this, cx| {
                                this.focus = Field::Compose;
                                cx.notify();
                            }))
                            .child(button(cx, "send", "送出", |this, cx| this.send(cx)))
                            .child(button(cx, "logout-tg", "登出", |this, cx| {
                                this.bridge.send(Job::LogoutTelegram);
                                cx.notify();
                            })),
                    ),
            )
            .into_any_element()
    }

    fn telegram_form(&mut self, cx: &mut Context<Self>) -> impl IntoElement {
        div()
            .size_full()
            .flex()
            .flex_col()
            .gap_3()
            .p_8()
            .child(div().text_color(rgb(BRASS)).child("登入 Telegram"))
            .child(div().text_sm().text_color(rgb(DIM)).child("api_id 和 api_hash 來自 my.telegram.org。"))
            .child(field_row("api_id", &self.api_id, self.focus == Field::ApiId))
            .child(field_row("api_hash", &self.api_hash, self.focus == Field::ApiHash))
            .child(field_row("電話", &self.phone, self.focus == Field::Phone))
            .when(self.need_code, |col| col.child(field_row("驗證碼", &self.code, self.focus == Field::Code)))
            .when(self.need_password, |col| col.child(field_row("雲端密碼", &mask(&self.password), self.focus == Field::Password)))
            .child(
                div()
                    .flex()
                    .gap_3()
                    .flex_wrap()
                    .child(button(cx, "f-id", "api_id", |this, cx| {
                        this.focus = Field::ApiId;
                        cx.notify();
                    }))
                    .child(button(cx, "f-hash", "api_hash", |this, cx| {
                        this.focus = Field::ApiHash;
                        cx.notify();
                    }))
                    .child(button(cx, "f-phone", "電話", |this, cx| {
                        this.focus = Field::Phone;
                        cx.notify();
                    }))
                    .child(button(cx, "f-code", "索取驗證碼", |this, cx| this.request_code(cx)))
                    .when(self.need_code, |row| {
                        row.child(button(cx, "f-sign", "提交驗證碼", |this, cx| {
                            this.focus = Field::Code;
                            this.sign(cx);
                        }))
                    })
                    .when(self.need_password, |row| {
                        row.child(button(cx, "f-pass", "提交密碼", |this, cx| {
                            this.focus = Field::Password;
                            this.cloud_password(cx);
                        }))
                    }),
            )
    }
}

fn field_row(label: &'static str, value: &str, on: bool) -> impl IntoElement {
    div()
        .h(px(40.))
        .px_3()
        .flex()
        .items_center()
        .gap_3()
        .rounded_md()
        .bg(rgb(PANEL))
        .border_1()
        .border_color(rgb(if on { BRASS } else { LINE }))
        .child(div().w(px(88.)).text_color(rgb(DIM)).child(label))
        .child(if value.is_empty() { " ".into() } else { value.to_string() })
}

fn tab(cx: &mut Context<Mythical>, id: &'static str, label: &'static str, on: bool, realm: Realm) -> impl IntoElement {
    div()
        .id(id)
        .px_3()
        .h(px(32.))
        .flex()
        .items_center()
        .rounded_md()
        .cursor_pointer()
        .bg(rgb(if on { ON } else { PANEL }))
        .border_1()
        .border_color(rgb(if on { BRASS } else { LINE }))
        .text_color(rgb(if on { BRASS } else { IVORY }))
        .child(label)
        .on_click(cx.listener(move |this, _, _, cx| {
            this.realm = realm;
            cx.notify();
        }))
}

fn button(cx: &mut Context<Mythical>, id: &'static str, label: &'static str, action: impl Fn(&mut Mythical, &mut Context<Mythical>) + 'static) -> impl IntoElement {
    div()
        .id(id)
        .px_3()
        .h(px(32.))
        .flex()
        .items_center()
        .rounded_md()
        .cursor_pointer()
        .bg(rgb(ON))
        .border_1()
        .border_color(rgb(BRASS))
        .text_color(rgb(BRASS))
        .child(label)
        .on_click(cx.listener(move |this, _, _, cx| action(this, cx)))
}

fn mask(value: &str) -> String {
    "•".repeat(value.chars().count())
}

fn bytes(size: u64) -> String {
    if size >= 1024 * 1024 * 1024 {
        format!("{:.1} GB", size as f64 / (1024.0 * 1024.0 * 1024.0))
    } else if size >= 1024 * 1024 {
        format!("{:.0} MB", size as f64 / (1024.0 * 1024.0))
    } else if size >= 1024 {
        format!("{:.0} KB", size as f64 / 1024.0)
    } else {
        format!("{size} B")
    }
}

fn open_url(url: &str) {
    if !url.starts_with("https://") {
        return;
    }
    let mut command = if cfg!(windows) {
        let mut command = std::process::Command::new("cmd");
        command.args(["/C", "start", "", url]);
        command
    } else {
        let mut command = std::process::Command::new("xdg-open");
        command.arg(url);
        command
    };
    let _ = command.spawn();
}

fn install_panic_log() {
    let path = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|dir| dir.join("mythical-error.log")));
    std::panic::set_hook(Box::new(move |info| {
        let message = format!("{info}\n{:?}", std::backtrace::Backtrace::force_capture());
        if let Some(path) = &path {
            let _ = std::fs::write(path, &message);
        }
    }));
}

fn main() {
    install_panic_log();
    application().run(|cx: &mut App| {
        let bounds = Bounds::centered(None, size(px(1280.), px(800.)), cx);
        cx.open_window(
            WindowOptions {
                window_bounds: Some(WindowBounds::Windowed(bounds)),
                window_min_size: Some(size(px(960.), px(640.))),
                ..Default::default()
            },
            |_, cx| cx.new(Mythical::new),
        )
        .unwrap();
        cx.on_window_closed(|cx, _| {
            if cx.windows().is_empty() {
                cx.quit();
            }
        })
        .detach();
        cx.activate(true);
    });
}
