//! Phase-1 shell.
//!
//! GPUI draws the chrome. On Windows the video rectangle is a child HWND
//! created under the GPUI window (`HasWindowHandle`) and handed to libmpv as
//! `wid`. GPUI 0.3's `NativeView` only composites on macOS, so it is not used.

use std::sync::{Arc, Mutex};

use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::{
    App, Bounds, ClickEvent, Context, IntoElement, MouseButton, MouseDownEvent, MouseMoveEvent,
    MouseUpEvent, ParentElement, Pixels, Render, SharedString, Size, Styled, Window, WindowOptions,
    canvas, div, fill, px, prelude::*, rgb,
};
use mythical_platform_win::{VideoHost, place};
use mythical_player::{SeekThrottle, Transport};

const INK: u32 = 0x110e0b;
const IVORY: u32 = 0xf6f1e8;
const BRASS: u32 = 0xd4a15a;
const PANEL: u32 = 0x1b1713;
const LINE: u32 = 0x3a3228;

struct Shell {
    status: SharedString,
    transport: Transport,
    throttle: SeekThrottle,
    timeline: Arc<Mutex<Bounds<Pixels>>>,
    host: Option<VideoHost>,
    tried_host: bool,
}

impl Shell {
    fn new() -> Self {
        Self {
            status: "階段 1。正在接影片子視窗。".into(),
            transport: Transport {
                duration: 100.0,
                paused: true,
                ..Transport::default()
            },
            throttle: SeekThrottle::at_30hz(),
            timeline: Arc::new(Mutex::new(Bounds::default())),
            host: None,
            tried_host: false,
        }
    }

    fn toggle_pause(&mut self, cx: &mut Context<Self>) {
        self.transport.paused = !self.transport.paused;
        self.status = if self.transport.paused {
            "暫停。".into()
        } else {
            "播放。".into()
        };
        cx.notify();
    }

    fn ensure_host(&mut self, window: &mut Window) {
        if self.tried_host {
            return;
        }
        self.tried_host = true;
        match parent_hwnd(window) {
            Ok(parent) => match VideoHost::attach(parent) {
                Ok(host) => {
                    self.host = Some(host);
                    self.status = "已建立影片子視窗。下一步才把 libmpv 的 wid 指過來。".into();
                }
                Err(error) => self.status = error.into(),
            },
            Err(error) => self.status = error.into(),
        }
    }

    fn ratio_of(&self, x: Pixels) -> f64 {
        let bounds = *self.timeline.lock().expect("timeline");
        let width = bounds.size.width.as_f32();
        if width <= 1.0 {
            return 0.0;
        }
        f64::from((x.as_f32() - bounds.origin.x.as_f32()) / width).clamp(0.0, 1.0)
    }
}

impl Render for Shell {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.ensure_host(window);
        let timeline = self.timeline.clone();
        let hwnd = self.host.as_ref().map(|host| host.hwnd()).unwrap_or(0);
        let ratio = self.transport.ratio() as f32;
        let paused = self.transport.paused;
        let status = self.status.clone();

        div()
            .size_full()
            .flex()
            .flex_col()
            .bg(rgb(INK))
            .text_color(rgb(IVORY))
            .child(
                div()
                    .flex()
                    .gap_2()
                    .p_3()
                    .border_b_1()
                    .border_color(rgb(LINE))
                    .child(
                        Button::new("pause")
                            .primary()
                            .label(if paused { "播放" } else { "暫停" })
                            .on_click(cx.listener(|this, _: &ClickEvent, _, cx| this.toggle_pause(cx))),
                    )
                    .child(
                        Button::new("stop").label("停止").on_click(cx.listener(|this, _: &ClickEvent, _, cx| {
                            this.transport.position = 0.0;
                            this.transport.paused = true;
                            this.status = "停止。".into();
                            cx.notify();
                        })),
                    ),
            )
            .child(
                div().flex_1().m_3().bg(rgb(PANEL)).child(
                    canvas(
                        move |bounds, _, _| {
                            place(
                                hwnd,
                                bounds.origin.x.as_f32() as i32,
                                bounds.origin.y.as_f32() as i32,
                                bounds.size.width.as_f32() as i32,
                                bounds.size.height.as_f32() as i32,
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
                    .pb_3()
                    .child(status)
                    .child(
                        div()
                            .id("timeline")
                            .mt_2()
                            .h(px(28.))
                            .bg(rgb(PANEL))
                            .border_1()
                            .border_color(rgb(LINE))
                            .on_mouse_down(
                                MouseButton::Left,
                                cx.listener(|this, event: &MouseDownEvent, _, cx| {
                                    let _ = this.transport.pointer_down(this.ratio_of(event.position.x));
                                    cx.notify();
                                }),
                            )
                            .on_mouse_move(cx.listener(|this, event: &MouseMoveEvent, _, cx| {
                                if this.transport.pointer_move(this.ratio_of(event.position.x)).is_some() {
                                    let now = std::time::SystemTime::now()
                                        .duration_since(std::time::UNIX_EPOCH)
                                        .map(|elapsed| elapsed.as_millis() as u64)
                                        .unwrap_or(0);
                                    let _ = this.throttle.allow(now);
                                    cx.notify();
                                }
                            }))
                            .on_mouse_up(
                                MouseButton::Left,
                                cx.listener(|this, _: &MouseUpEvent, _, cx| {
                                    if this.transport.pointer_up().is_some() {
                                        this.status = format!("精確跳到 {:.1}s", this.transport.position).into();
                                        cx.notify();
                                    }
                                }),
                            )
                            .child(
                                canvas(
                                    move |bounds, _, _| {
                                        *timeline.lock().expect("timeline") = bounds;
                                    },
                                    move |bounds, _, window, _| {
                                        let played = bounds.size.width * ratio;
                                        window.paint_quad(fill(bounds, rgb(LINE)));
                                        window.paint_quad(fill(
                                            Bounds {
                                                origin: bounds.origin,
                                                size: Size {
                                                    width: played,
                                                    height: bounds.size.height,
                                                },
                                            },
                                            rgb(BRASS),
                                        ));
                                    },
                                )
                                .size_full(),
                            ),
                    ),
            )
    }
}

#[cfg(windows)]
fn parent_hwnd(window: &mut Window) -> Result<isize, String> {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    let handle = window.window_handle().map_err(|error| error.to_string())?;
    match handle.as_raw() {
        RawWindowHandle::Win32(win) => Ok(win.hwnd.get()),
        _ => Err("GPUI 視窗不是 Win32。".into()),
    }
}

#[cfg(not(windows))]
fn parent_hwnd(_window: &mut Window) -> Result<isize, String> {
    Err("這個環境沒有 Win32 HWND。階段 1 的出畫只在 Windows。".into())
}

fn main() {
    gpui_kit::application().run(|cx: &mut App| {
        gpui_kit::init(cx);
        gpui_kit::open_window(WindowOptions::default(), cx, |_window, cx| cx.new(|_cx| Shell::new()))
            .detach_and_log_err(cx);
    });
}
