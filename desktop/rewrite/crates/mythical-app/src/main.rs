//! Phoenix playback shell.
//!
//! GPUI draws the shelf and the timeline. SVP's mpv.exe paints into a child
//! window. Chimera is intentionally absent.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::{
    App, Bounds, ClickEvent, Context, FocusHandle, IntoElement, KeyDownEvent, MouseButton, MouseDownEvent,
    MouseMoveEvent, MouseUpEvent, ParentElement, Pixels, Point, Render, ScrollDelta, ScrollEvent, SharedString,
    Size, Styled, TitlebarOptions, Window, WindowBounds, WindowOptions, canvas, div, fill, px, prelude::*, rgb,
};
use mythical_mpv::{Command, Engine, Event, IPC_SERVER, resolve_mpv};
use mythical_platform_win::{VideoHost, client_origin, iconic, place};
use mythical_player::{Seek, SeekThrottle, TimelineView, Transport, clock, list_videos};

const INK: u32 = 0x110e0b;
const IVORY: u32 = 0xf6f1e8;
const BRASS: u32 = 0xd4a15a;
const PANEL: u32 = 0x1b1713;
const LINE: u32 = 0x3a3228;
const ON: u32 = 0x2a241c;

struct Shell {
    focus: FocusHandle,
    armed: bool,
    status: SharedString,
    osd: String,
    osd_until: Instant,
    transport: Transport,
    view: TimelineView,
    throttle: SeekThrottle,
    timeline: Arc<Mutex<Bounds<Pixels>>>,
    host: Option<VideoHost>,
    owner: isize,
    tried_host: bool,
    engine: Option<Engine>,
    events: Option<std::sync::mpsc::Receiver<Event>>,
    shelf: Vec<PathBuf>,
    selected: Option<usize>,
    folder: Option<PathBuf>,
    volume: f64,
    svp: bool,
}

impl Shell {
    fn new(cx: &mut Context<Self>) -> Self {
        let folder = remembered_folder();
        let shelf = folder.as_deref().map(list_videos).unwrap_or_default();
        let volume = remembered_volume();
        let svp = remembered_svp();
        let shell = Self {
            focus: cx.focus_handle(),
            armed: false,
            status: "開啟檔案或資料夾。播放使用 SVP 4 的 mpv.exe。".into(),
            osd: String::new(),
            osd_until: Instant::now(),
            transport: Transport::default(),
            view: TimelineView::default(),
            throttle: SeekThrottle::at_30hz(),
            timeline: Arc::new(Mutex::new(Bounds::default())),
            host: None,
            owner: 0,
            tried_host: false,
            engine: None,
            events: None,
            shelf,
            selected: None,
            folder,
            volume,
            svp,
        };
        cx.spawn(async move |this, cx| {
            loop {
                cx.background_executor().timer(Duration::from_millis(40)).await;
                let alive = this
                    .update(cx, |shell, cx| {
                        if shell.pump() {
                            cx.notify();
                        }
                    })
                    .is_ok();
                if !alive {
                    break;
                }
            }
        })
        .detach();
        shell
    }

    fn pump(&mut self) -> bool {
        let mut changed = false;
        let mut incoming = Vec::new();
        if let Some(events) = self.events.as_ref() {
            while let Ok(event) = events.try_recv() {
                incoming.push(event);
            }
        }
        for event in incoming {
            changed = true;
            self.apply(event);
        }
        if self.osd_alive() {
            changed = true;
        }
        changed
    }

    fn apply(&mut self, event: Event) {
        match event {
            Event::FileLoaded => self.show_osd("已開啟"),
            Event::Ended { natural } => {
                self.transport.paused = true;
                if natural {
                    self.play_relative(1);
                }
            }
            Event::TimePos(secs) => self.transport.apply_time_pos(secs),
            Event::Duration(secs) => self.transport.apply_duration(secs),
            Event::Pause(paused) => {
                if matches!(self.transport.scrub, mythical_player::Scrub::Follow) {
                    self.transport.paused = paused;
                }
            }
            Event::Health(health) => self.status = health.summary().into(),
            Event::Died(message) => {
                if !message.is_empty() {
                    self.status = message.into();
                    self.engine = None;
                    self.events = None;
                }
            }
        }
    }

    fn ensure_host(&mut self, window: &mut Window) {
        if self.tried_host {
            return;
        }
        self.tried_host = true;
        let parent = match parent_hwnd(window) {
            Ok(parent) => parent,
            Err(error) => {
                self.status = error.into();
                return;
            }
        };
        let host = match VideoHost::attach(parent) {
            Ok(host) => host,
            Err(error) => {
                self.status = error.into();
                return;
            }
        };
        let wid = host.hwnd();
        self.owner = parent;
        self.host = Some(host);
        self.start_engine(wid);
    }

    fn start_engine(&mut self, wid: isize) {
        let exe = match resolve_mpv() {
            Ok(exe) => exe,
            Err(error) => {
                self.status = error.into();
                return;
            }
        };
        let pipe = if self.svp { IPC_SERVER } else { "phoenix-mpv" };
        match Engine::start(&exe, wid, pipe) {
            Ok((engine, events)) => {
                let _ = engine.send(Command::Volume(self.volume));
                self.engine = Some(engine);
                self.events = Some(events);
                self.status = format!("播放器已接上 {}。", exe.display()).into();
            }
            Err(error) => self.status = error.into(),
        }
    }

    fn send(&mut self, command: Command) {
        let failed = self.engine.as_ref().and_then(|engine| engine.send(command).err());
        if let Some(error) = failed {
            self.engine = None;
            self.events = None;
            self.status = error.into();
        }
    }

    fn show_osd(&mut self, text: impl Into<String>) {
        self.osd = text.into();
        self.osd_until = Instant::now() + Duration::from_millis(1600);
    }

    fn osd_alive(&self) -> bool {
        Instant::now() < self.osd_until
    }

    fn osd_opacity(&self) -> f32 {
        let left = self.osd_until.saturating_duration_since(Instant::now());
        (left.as_secs_f32() / 1.6).clamp(0.0, 1.0)
    }

    fn play_at(&mut self, index: usize) {
        if self.engine.is_none() {
            self.status = "播放器還沒接上。先確認 SVP 4 的 mpv.exe 存在。".into();
            return;
        }
        let Some(path) = self.shelf.get(index).cloned() else {
            return;
        };
        self.selected = Some(index);
        self.transport.position = 0.0;
        self.transport.paused = false;
        self.view = TimelineView::default();
        let name = file_label(&path);
        self.show_osd(name.clone());
        self.status = name.into();
        self.send(Command::Load(path.display().to_string()));
        self.send(Command::Pause(false));
    }

    fn play_relative(&mut self, delta: isize) {
        let Some(current) = self.selected else {
            return;
        };
        let next = current as isize + delta;
        if next >= 0 && (next as usize) < self.shelf.len() {
            self.play_at(next as usize);
        }
    }

    fn toggle_pause(&mut self) {
        self.transport.paused = !self.transport.paused;
        self.send(Command::Pause(self.transport.paused));
        self.show_osd(if self.transport.paused { "暫停" } else { "播放" });
    }

    fn stop(&mut self) {
        self.transport.paused = true;
        self.transport.position = 0.0;
        self.send(Command::Stop);
        self.show_osd("停止");
    }

    fn reconnect(&mut self) {
        self.engine = None;
        self.events = None;
        if let Some(wid) = self.host.as_ref().map(|host| host.hwnd()) {
            self.start_engine(wid);
        } else {
            self.tried_host = false;
            self.status = "下一幀會再接一次播放器。".into();
        }
    }

    fn nudge(&mut self, seconds: f64) {
        let target = self.transport.nudge(seconds);
        self.send(Command::SeekExact(target));
        self.show_osd(clock(target));
    }

    fn set_volume(&mut self, volume: f64) {
        self.volume = volume.clamp(0.0, 100.0);
        remember_volume(self.volume);
        self.send(Command::Volume(self.volume));
        self.show_osd(format!("音量 {}", self.volume.round()));
    }

    fn toggle_svp(&mut self) {
        self.svp = !self.svp;
        remember_svp(self.svp);
        self.reconnect();
        self.show_osd(if self.svp { "SVP 管線" } else { "不走 SVP" });
    }

    fn open_file(&mut self) {
        let Some(path) = pick_file() else {
            return;
        };
        if let Some(folder) = path.parent() {
            self.use_folder(folder.to_path_buf());
        }
        if let Some(index) = self.shelf.iter().position(|item| item == &path) {
            self.play_at(index);
        }
    }

    fn open_folder(&mut self) {
        let Some(folder) = pick_folder() else {
            return;
        };
        self.use_folder(folder);
        self.status = format!("書架 {} 部", self.shelf.len()).into();
    }

    fn use_folder(&mut self, folder: PathBuf) {
        remember_folder(&folder);
        self.shelf = list_videos(&folder);
        self.folder = Some(folder);
        self.selected = None;
    }

    fn screen_ratio(&self, x: Pixels) -> f64 {
        let bounds = *self.timeline.lock().expect("timeline");
        let width = bounds.size.width.as_f32();
        if width <= 1.0 {
            return 0.0;
        }
        f64::from(((x.as_f32() - bounds.origin.x.as_f32()) / width).clamp(0.0, 1.0))
    }

    fn seek_screen(&mut self, ratio: f64, exact: bool) {
        let full = self.view.full_ratio(self.transport.duration, ratio);
        let seek = if exact {
            self.transport.pointer_down(full);
            self.transport.pointer_up()
        } else {
            Some(self.transport.pointer_down(full))
        };
        if let Some(seek) = seek {
            self.dispatch_seek(seek);
        }
    }

    fn dispatch_seek(&mut self, seek: Seek) {
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
        match seek {
            Seek::Keyframe(secs) => {
                self.show_osd(clock(secs));
                if self.throttle.allow(now) {
                    self.send(Command::SeekKeyframe(secs));
                }
            }
            Seek::Exact(secs) => {
                self.show_osd(clock(secs));
                self.send(Command::SeekExact(secs));
            }
        }
    }

    fn on_key(&mut self, event: &KeyDownEvent, window: &mut Window, cx: &mut Context<Self>) {
        let key = event.keystroke.key.as_ref();
        let shift = event.keystroke.modifiers.shift;
        let step = if shift { 30.0 } else { 5.0 };
        match key {
            "space" => self.toggle_pause(),
            "left" => self.nudge(-step),
            "right" => self.nudge(step),
            "up" => self.set_volume(self.volume + 5.0),
            "down" => self.set_volume(self.volume - 5.0),
            "-" => {
                self.view = self.view.zoom_by(self.transport.duration, 0.5, 1.0 / 1.25);
                self.show_osd(format!("時間軸 {:.1}×", self.view.zoom));
            }
            "=" | "+" => {
                self.view = self.view.zoom_by(self.transport.duration, 0.5, 1.25);
                self.show_osd(format!("時間軸 {:.1}×", self.view.zoom));
            }
            "n" => self.play_relative(1),
            "p" => self.play_relative(-1),
            "s" => self.stop(),
            "f" => window.toggle_fullscreen(),
            _ => return,
        }
        cx.notify();
    }
}

impl Render for Shell {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.ensure_host(window);
        if !self.armed {
            self.armed = true;
            self.focus.focus(window, cx);
        }
        if self.osd_alive() || self.host.is_some() {
            window.request_animation_frame();
        }
        let focus = self.focus.clone();
        let timeline = self.timeline.clone();
        let hwnd = self.host.as_ref().map(|host| host.hwnd()).unwrap_or(0);
        let owner = self.owner;
        let screen = self.view.screen_ratio(self.transport.duration, self.transport.position) as f32;
        let paused = self.transport.paused;
        let svp = self.svp;
        let status = self.status.clone();
        let osd = self.osd.clone();
        let osd_opacity = self.osd_opacity();
        let clock_line = format!("{} / {}", clock(self.transport.position), clock(self.transport.duration));
        let selected = self.selected;
        let rows: Vec<_> = self
            .shelf
            .iter()
            .take(400)
            .enumerate()
            .map(|(index, path)| (index, file_label(path)))
            .collect();

        div()
            .id("phoenix")
            .track_focus(&focus)
            .on_key_down(cx.listener(|this, event: &KeyDownEvent, window, cx| this.on_key(event, window, cx)))
            .size_full()
            .flex()
            .flex_col()
            .bg(rgb(INK))
            .text_color(rgb(IVORY))
            .child(
                div().flex().flex_1().child(shelf(rows, selected, cx)).child(
                    div().flex().flex_col().flex_1().child(
                        div().flex_1().m_3().bg(rgb(PANEL)).child(
                            canvas(
                                move |bounds, window, _| {
                                    let scale = window.scale_factor().max(1.0);
                                    let width = (bounds.size.width.as_f32() * scale).round() as i32;
                                    let height = (bounds.size.height.as_f32() * scale).round() as i32;
                                    if iconic(owner) {
                                        place(hwnd, 0, 0, 0, 0);
                                        return;
                                    }
                                    let (origin_x, origin_y) = client_origin(owner);
                                    place(
                                        hwnd,
                                        origin_x + (bounds.origin.x.as_f32() * scale) as i32,
                                        origin_y + (bounds.origin.y.as_f32() * scale) as i32,
                                        width,
                                        height,
                                    );
                                },
                                |_, _, _, _| {},
                            )
                            .size_full(),
                        ),
                    )
                    .child(
                        div()
                            .px_3()
                            .text_color(rgb(BRASS))
                            .opacity(osd_opacity)
                            .child(osd),
                    )
                    .child(
                        div()
                            .px_3()
                            .pb_3()
                            .child(clock_line)
                            .child(timeline_bar(timeline, screen, cx)),
                    )
                    .child(transport_bar(paused, svp, cx)),
                ),
            )
            .child(div().px_3().pb_2().text_color(rgb(0xa3988c)).child(status))
    }
}

fn shelf(rows: Vec<(usize, String)>, selected: Option<usize>, cx: &mut Context<Shell>) -> impl IntoElement {
    let mut list = div().id("shelf").flex().flex_col().flex_1().overflow_y_scroll().gap_1();
    for (index, name) in rows {
        let on = selected == Some(index);
        list = list.child(
            div()
                .id(("row", index as u64))
                .px_2()
                .py_1()
                .bg(rgb(if on { ON } else { PANEL }))
                .hover(|style| style.bg(rgb(ON)))
                .text_color(rgb(if on { BRASS } else { IVORY }))
                .when(on, |row| row.border_l_2().border_color(rgb(BRASS)))
                .child(name)
                .on_mouse_down(
                    MouseButton::Left,
                    cx.listener(move |this, _: &MouseDownEvent, _, cx| {
                        this.play_at(index);
                        cx.notify();
                    }),
                ),
        );
    }
    div()
        .w(px(280.))
        .h_full()
        .flex()
        .flex_col()
        .border_r_1()
        .border_color(rgb(LINE))
        .p_2()
        .gap_2()
        .child(Button::new("file").primary().label("開啟檔案").on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.open_file();
            cx.notify();
        })))
        .child(Button::new("folder").label("開啟資料夾").on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.open_folder();
            cx.notify();
        })))
        .child(list)
}

fn timeline_bar(bounds: Arc<Mutex<Bounds<Pixels>>>, played: f32, cx: &mut Context<Shell>) -> impl IntoElement {
    div()
        .id("timeline")
        .mt_2()
        .h(px(28.))
        .bg(rgb(PANEL))
        .border_1()
        .border_color(rgb(LINE))
        .on_mouse_down(MouseButton::Left, cx.listener(|this, event: &MouseDownEvent, _, cx| {
            this.seek_screen(this.screen_ratio(event.position.x), false);
            cx.notify();
        }))
        .on_mouse_move(cx.listener(|this, event: &MouseMoveEvent, _, cx| {
            let ratio = this.screen_ratio(event.position.x);
            let full = this.view.full_ratio(this.transport.duration, ratio);
            if let Some(seek) = this.transport.pointer_move(full) {
                this.dispatch_seek(seek);
                cx.notify();
            }
        }))
        .on_mouse_up(MouseButton::Left, cx.listener(|this, _: &MouseUpEvent, _, cx| {
            if let Some(seek) = this.transport.pointer_up() {
                this.dispatch_seek(seek);
                cx.notify();
            }
        }))
        .on_scroll(cx.listener(|this, event: &ScrollEvent, _, cx| {
            let delta = match event.delta {
                ScrollDelta::Pixels(point) => point.y.as_f32(),
                ScrollDelta::Lines(point) => point.y * 20.0,
            };
            if delta.abs() < 0.01 {
                return;
            }
            let factor = if delta > 0.0 { 1.15 } else { 1.0 / 1.15 };
            this.view = this.view.zoom_by(this.transport.duration, this.screen_ratio(event.position.x), factor);
            cx.notify();
        }))
        .child(
            canvas(
                move |area, _, _| {
                    *bounds.lock().expect("timeline") = area;
                },
                move |area, _, window, _| {
                    let width = area.size.width * played;
                    window.paint_quad(fill(area, rgb(LINE)));
                    window.paint_quad(fill(
                        Bounds {
                            origin: area.origin,
                            size: Size { width, height: area.size.height },
                        },
                        rgb(BRASS),
                    ));
                    let head = px(2.);
                    if width.as_f32() > 2.0 {
                        window.paint_quad(fill(
                            Bounds {
                                origin: Point { x: area.origin.x + width - head, y: area.origin.y },
                                size: Size { width: head, height: area.size.height },
                            },
                            rgb(IVORY),
                        ));
                    }
                },
            )
            .size_full(),
        )
}

fn transport_bar(paused: bool, svp: bool, cx: &mut Context<Shell>) -> impl IntoElement {
    div()
        .flex()
        .gap_2()
        .px_3()
        .pb_3()
        .child(Button::new("prev").label("上一則").on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.play_relative(-1);
            cx.notify();
        })))
        .child(Button::new("pause").primary().label(if paused { "播放" } else { "暫停" }).on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.toggle_pause();
            cx.notify();
        })))
        .child(Button::new("stop").label("停止").on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.stop();
            cx.notify();
        })))
        .child(Button::new("reconnect").label("重接").on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.reconnect();
            cx.notify();
        })))
        .child(Button::new("next").label("下一則").on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.play_relative(1);
            cx.notify();
        })))
        .child(Button::new("vol-down").label("音量－").on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.set_volume(this.volume - 5.0);
            cx.notify();
        })))
        .child(Button::new("vol-up").label("音量＋").on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.set_volume(this.volume + 5.0);
            cx.notify();
        })))
        .child(Button::new("svp").label(if svp { "SVP 開" } else { "SVP 關" }).on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
            this.toggle_svp();
            cx.notify();
        })))
        .child(Button::new("full").label("全螢幕").on_click(cx.listener(|this, _: &ClickEvent, window, cx| {
            window.toggle_fullscreen();
            this.show_osd("全螢幕");
            cx.notify();
        })))
}

fn file_label(path: &Path) -> String {
    path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_else(|| path.display().to_string())
}

fn data_dir() -> Option<PathBuf> {
    let local = std::env::var_os("LOCALAPPDATA")?;
    Some(PathBuf::from(local).join("Mythical"))
}

fn remembered_folder() -> Option<PathBuf> {
    let path = data_dir()?.join("folder.txt");
    let text = std::fs::read_to_string(path).ok()?;
    let folder = PathBuf::from(text.trim());
    folder.is_dir().then_some(folder)
}

fn remember_folder(folder: &Path) {
    let Some(dir) = data_dir() else {
        return;
    };
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(dir.join("folder.txt"), folder.display().to_string());
}

fn remembered_volume() -> f64 {
    let Some(dir) = data_dir() else {
        return 100.0;
    };
    std::fs::read_to_string(dir.join("volume.txt"))
        .ok()
        .and_then(|text| text.trim().parse::<f64>().ok())
        .map(|volume| volume.clamp(0.0, 100.0))
        .unwrap_or(100.0)
}

fn remember_volume(volume: f64) {
    let Some(dir) = data_dir() else {
        return;
    };
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(dir.join("volume.txt"), format!("{}", volume.round()));
}

fn remembered_svp() -> bool {
    let Some(dir) = data_dir() else {
        return true;
    };
    match std::fs::read_to_string(dir.join("svp.txt")) {
        Ok(text) => text.trim() != "0",
        Err(_) => true,
    }
}

fn remember_svp(enabled: bool) {
    let Some(dir) = data_dir() else {
        return;
    };
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(dir.join("svp.txt"), if enabled { "1" } else { "0" });
}

#[cfg(windows)]
fn pick_file() -> Option<PathBuf> {
    rfd::FileDialog::new()
        .set_title("開啟影片")
        .add_filter("影片", &["mkv", "mp4", "mov", "m4v", "avi", "webm", "m2ts", "ts", "flv", "wmv"])
        .pick_file()
}

#[cfg(windows)]
fn pick_folder() -> Option<PathBuf> {
    rfd::FileDialog::new().set_title("開啟資料夾").pick_folder()
}

#[cfg(not(windows))]
fn pick_file() -> Option<PathBuf> {
    None
}

#[cfg(not(windows))]
fn pick_folder() -> Option<PathBuf> {
    None
}

#[cfg(windows)]
fn parent_hwnd(window: &mut Window) -> Result<isize, String> {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    let handle = HasWindowHandle::window_handle(window).map_err(|error| error.to_string())?;
    match handle.as_raw() {
        RawWindowHandle::Win32(win) => Ok(win.hwnd.get()),
        _ => Err("GPUI 視窗不是 Win32。".into()),
    }
}

#[cfg(not(windows))]
fn parent_hwnd(_window: &mut Window) -> Result<isize, String> {
    Err("這個環境沒有 Win32 HWND。".into())
}

fn main() {
    gpui_kit::application().with_assets(gpui_kit::assets::Assets).run(|cx: &mut App| {
        gpui_kit::init(cx);
        let mut options = WindowOptions::default();
        options.titlebar = Some(TitlebarOptions {
            title: Some("Mythical".into()),
            ..TitlebarOptions::default()
        });
        options.window_bounds = Some(WindowBounds::Windowed(Bounds {
            origin: Point { x: px(40.), y: px(40.) },
            size: Size { width: px(1280.), height: px(800.) },
        }));
        gpui_kit::open_window(options, cx, |_window, cx| cx.new(Shell::new)).detach_and_log_err(cx);
    });
}
