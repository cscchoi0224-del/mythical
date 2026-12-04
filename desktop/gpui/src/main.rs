mod mpv;

use std::fs;
use std::path::{Path, PathBuf};

use gpui::{
    AnyElement, App, Bounds, Context, ScrollDelta, ScrollEvent, ScrollHandle, SharedString, Window,
    WindowBounds, WindowOptions, div, prelude::*, px, rgb, size,
};
use gpui_platform::application;
use serde::{Deserialize, Serialize};

const INK: u32 = 0x110e0b;
const IVORY: u32 = 0xf6f1e8;
const BRASS: u32 = 0xd4a15a;
const PANEL: u32 = 0x1b1713;
const LINE: u32 = 0x3a3228;
const DIM: u32 = 0xa3988c;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Realm {
    Phoenix,
    Chimera,
}

#[derive(Clone, Serialize, Deserialize)]
struct Thread {
    name: String,
    preview: String,
    lines: Vec<String>,
}

struct Mythical {
    realm: Realm,
    folder: Option<PathBuf>,
    files: Vec<PathBuf>,
    selected: Option<usize>,
    threads: Vec<Thread>,
    open_thread: Option<usize>,
    status: SharedString,
    left_top: bool,
    scroll_y: f32,
    chimera_scroll: ScrollHandle,
}

impl Mythical {
    fn open() -> Self {
        let mut app = Self {
            realm: Realm::Phoenix,
            folder: None,
            files: Vec::new(),
            selected: None,
            threads: Vec::new(),
            open_thread: None,
            status: "介面由 GPUI 直接交給 GPU。沒有 Electron，也沒有瀏覽器引擎。".into(),
            left_top: false,
            scroll_y: 0.0,
            chimera_scroll: ScrollHandle::new(),
        };
        app.folder = read_folder();
        app.reload_shelf();
        app.threads = read_threads();
        if !app.threads.is_empty() {
            app.open_thread = Some(0);
        }
        app
    }

    fn reload_shelf(&mut self) {
        self.files.clear();
        self.selected = None;
        let Some(folder) = self.folder.clone() else {
            return;
        };
        let mut files = match fs::read_dir(&folder) {
            Ok(entries) => entries
                .filter_map(|entry| entry.ok())
                .map(|entry| entry.path())
                .filter(|path| path.is_file() && is_video(path))
                .collect::<Vec<_>>(),
            Err(error) => {
                self.status = format!("讀不了資料夾。{error}").into();
                return;
            }
        };
        files.sort();
        self.files = files;
    }

    fn choose_folder(&mut self, cx: &mut Context<Self>) {
        let Some(folder) = pick_folder() else {
            return;
        };
        let _ = write_folder(&folder);
        self.folder = Some(folder);
        self.reload_shelf();
        self.status = format!("片庫 {} 部。", self.files.len()).into();
        cx.notify();
    }

    fn play_selected(&mut self, cx: &mut Context<Self>) {
        let Some(index) = self.selected else {
            self.status = "先選一部。".into();
            cx.notify();
            return;
        };
        let Some(file) = self.files.get(index).cloned() else {
            return;
        };
        self.status = mpv::play(&file).into();
        cx.notify();
    }

    fn refresh_chimera(&mut self, cx: &mut Context<Self>) {
        let open_name = self.open_thread.and_then(|index| self.threads.get(index).map(|thread| thread.name.clone()));
        self.threads = read_threads();
        self.open_thread = open_name.and_then(|name| self.threads.iter().position(|thread| thread.name == name));
        self.status = "奇美拉已重新整理對話。".into();
        cx.notify();
    }

    fn on_chimera_wheel(&mut self, event: &ScrollEvent, cx: &mut Context<Self>) {
        let dy = match event.delta {
            ScrollDelta::Pixels(delta) => delta.y.as_f32(),
            ScrollDelta::Lines(delta) => delta.y * 16.0,
        };
        self.scroll_y = (self.scroll_y - dy).max(0.0);
        if self.scroll_y > 48.0 {
            self.left_top = true;
        }
        if self.left_top && self.scroll_y < 8.0 && dy > 0.0 {
            self.left_top = false;
            self.refresh_chimera(cx);
        }
    }
}

impl Render for Mythical {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let realm = self.realm;
        div()
            .size_full()
            .flex()
            .flex_col()
            .bg(rgb(INK))
            .text_color(rgb(IVORY))
            .font_family("Microsoft JhengHei")
            .child(self.bar(cx))
            .child(
                div()
                    .flex_1()
                    .min_h_0()
                    .child(if realm == Realm::Phoenix {
                        self.phoenix(cx)
                    } else {
                        self.chimera(cx)
                    }),
            )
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

    fn phoenix(&self, cx: &mut Context<Self>) -> AnyElement {
        let folder = self
            .folder
            .as_ref()
            .map(|path| path.display().to_string())
            .unwrap_or_else(|| "還沒選資料夾".into());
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
                    .child(div().flex_1().text_sm().text_color(rgb(DIM)).child(folder))
                    .child(button(cx, "pick-folder", "選擇資料夾", |this, cx| this.choose_folder(cx)))
                    .child(button(cx, "reload-shelf", "重新整理", |this, cx| {
                        this.reload_shelf();
                        this.status = format!("片庫 {} 部。", this.files.len()).into();
                        cx.notify();
                    }))
                    .child(button(cx, "play-film", "用 MPV 打開", |this, cx| this.play_selected(cx))),
            )
            .child(
                div()
                    .id("phoenix-shelf")
                    .flex_1()
                    .overflow_scroll()
                    .p_4()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .children(self.files.iter().enumerate().map(|(index, file)| {
                        let on = self.selected == Some(index);
                        let name = file.file_name().and_then(|name| name.to_str()).unwrap_or("影片").to_string();
                        div()
                            .id(("film", index))
                            .h(px(44.))
                            .px_3()
                            .flex()
                            .items_center()
                            .rounded_md()
                            .bg(rgb(if on { 0x2a241c } else { PANEL }))
                            .border_1()
                            .border_color(rgb(if on { BRASS } else { LINE }))
                            .cursor_pointer()
                            .child(name)
                            .on_click(cx.listener(move |this, _, _, cx| {
                                if this.selected == Some(index) {
                                    this.play_selected(cx);
                                } else {
                                    this.selected = Some(index);
                                    cx.notify();
                                }
                            }))
                    })),
            )
            .into_any_element()
    }

    fn chimera(&self, cx: &mut Context<Self>) -> AnyElement {
        let open = self.open_thread.and_then(|index| self.threads.get(index).cloned());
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
                            .text_color(rgb(BRASS))
                            .child("對話"),
                    )
                    .child(
                        div()
                            .id("chimera-threads")
                            .flex_1()
                            .overflow_scroll()
                            .children(self.threads.iter().enumerate().map(|(index, thread)| {
                                let on = self.open_thread == Some(index);
                                div()
                                    .id(("thread", index))
                                    .px_4()
                                    .py_3()
                                    .cursor_pointer()
                                    .bg(rgb(if on { 0x2a241c } else { INK }))
                                    .border_b_1()
                                    .border_color(rgb(LINE))
                                    .child(div().child(thread.name.clone()))
                                    .child(div().text_sm().text_color(rgb(DIM)).child(thread.preview.clone()))
                                    .on_click(cx.listener(move |this, _, _, cx| {
                                        this.open_thread = Some(index);
                                        this.scroll_y = 0.0;
                                        this.left_top = false;
                                        cx.notify();
                                    }))
                            })),
                    ),
            )
            .child(self.conversation(cx, open))
            .into_any_element()
    }

    fn conversation(&self, cx: &mut Context<Self>, open: Option<Thread>) -> impl IntoElement {
        let lines = open.as_ref().map(|thread| thread.lines.clone()).unwrap_or_default();
        let title = open.as_ref().map(|thread| thread.name.clone()).unwrap_or_else(|| "奇美拉".into());
        div()
            .flex_1()
            .h_full()
            .flex()
            .flex_col()
            .child(
                div()
                    .h(px(48.))
                    .px_4()
                    .flex()
                    .items_center()
                    .border_b_1()
                    .border_color(rgb(LINE))
                    .child(title),
            )
            .child(
                div()
                    .id("chimera-lines")
                    .track_scroll(&self.chimera_scroll)
                    .flex_1()
                    .overflow_scroll()
                    .p_4()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .on_scroll(cx.listener(|this, event: &ScrollEvent, _, cx| {
                        this.on_chimera_wheel(event, cx);
                    }))
                    .when(lines.is_empty(), |row| {
                        row.child(div().text_color(rgb(DIM)).child("捲回頂端會重新整理對話。"))
                    })
                    .children(lines.into_iter().enumerate().map(|(index, line)| {
                        div()
                            .id(("line", index))
                            .max_w(px(560.))
                            .px_3()
                            .py_2()
                            .rounded_md()
                            .bg(rgb(PANEL))
                            .child(line)
                    })),
            )
    }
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
        .bg(rgb(if on { 0x2a241c } else { PANEL }))
        .border_1()
        .border_color(rgb(if on { BRASS } else { LINE }))
        .text_color(rgb(if on { BRASS } else { IVORY }))
        .child(label)
        .on_click(cx.listener(move |this, _, _, cx| {
            this.realm = realm;
            cx.notify();
        }))
}

fn button(
    cx: &mut Context<Mythical>,
    id: &'static str,
    label: &'static str,
    action: impl Fn(&mut Mythical, &mut Context<Mythical>) + 'static,
) -> impl IntoElement {
    div()
        .id(id)
        .px_3()
        .h(px(32.))
        .flex()
        .items_center()
        .rounded_md()
        .cursor_pointer()
        .bg(rgb(0x2a241c))
        .border_1()
        .border_color(rgb(BRASS))
        .text_color(rgb(BRASS))
        .child(label)
        .on_click(cx.listener(move |this, _, _, cx| action(this, cx)))
}

fn is_video(path: &Path) -> bool {
    matches!(
        path.extension().and_then(|ext| ext.to_str()).map(|ext| ext.to_ascii_lowercase()).as_deref(),
        Some("mp4" | "mkv" | "avi" | "mov" | "webm" | "m4v" | "flv" | "wmv" | "ts" | "m2ts")
    )
}

fn user_data() -> PathBuf {
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        return PathBuf::from(local).join("Mythical");
    }
    if let Ok(home) = std::env::var("HOME") {
        return PathBuf::from(home).join(".local").join("share").join("Mythical");
    }
    PathBuf::from("Mythical")
}

fn folder_file() -> PathBuf {
    user_data().join("gpui-folder.txt")
}

fn threads_file() -> PathBuf {
    user_data().join("gpui-chimera.json")
}

fn read_folder() -> Option<PathBuf> {
    let text = fs::read_to_string(folder_file()).ok()?;
    let path = PathBuf::from(text.trim());
    path.is_dir().then_some(path)
}

fn write_folder(path: &Path) -> std::io::Result<()> {
    let file = folder_file();
    if let Some(parent) = file.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(file, path.display().to_string())
}

fn read_threads() -> Vec<Thread> {
    let Ok(text) = fs::read_to_string(threads_file()) else {
        return Vec::new();
    };
    serde_json::from_str(&text).unwrap_or_default()
}

#[cfg(windows)]
fn pick_folder() -> Option<PathBuf> {
    rfd::FileDialog::new().set_title("選擇片庫資料夾").pick_folder()
}

#[cfg(not(windows))]
fn pick_folder() -> Option<PathBuf> {
    std::env::var("PIANXIA_FOLDER").ok().map(PathBuf::from).filter(|path| path.is_dir())
}

fn main() {
    application().run(|cx: &mut App| {
        let bounds = Bounds::centered(None, size(px(1280.), px(800.)), cx);
        cx.open_window(
            WindowOptions {
                window_bounds: Some(WindowBounds::Windowed(bounds)),
                window_min_size: Some(size(px(960.), px(640.))),
                ..Default::default()
            },
            |_, cx| cx.new(|_cx| Mythical::open()),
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
