//! A child window for libmpv's `wid` option.
//!
//! The HWND must not be the GPUI top-level window. mpv paints the entire
//! client area of whatever handle it is given, which would cover the shell.
//! GPUI reports the video rectangle; this crate only moves the child.

use std::sync::atomic::{AtomicIsize, Ordering};

#[derive(Debug)]
pub struct VideoHost {
    hwnd: AtomicIsize,
}

impl VideoHost {
    pub fn attach(parent: isize) -> Result<Self, String> {
        attach_child(parent).map(|hwnd| Self {
            hwnd: AtomicIsize::new(hwnd),
        })
    }

    pub fn hwnd(&self) -> isize {
        self.hwnd.load(Ordering::SeqCst)
    }

    pub fn sync(&self, x: i32, y: i32, width: i32, height: i32) {
        place(self.hwnd(), x, y, width, height);
    }
}

pub fn place(hwnd: isize, x: i32, y: i32, width: i32, height: i32) {
    if hwnd != 0 {
        move_child(hwnd, x, y, width.max(1), height.max(1));
    }
}

#[cfg(windows)]
fn attach_child(parent: isize) -> Result<isize, String> {
    use std::ffi::c_void;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, WS_CHILD, WS_CLIPSIBLINGS, WS_VISIBLE,
    };

    if parent == 0 {
        return Err("GPUI 還沒給出父視窗 HWND".into());
    }
    let class = wide("STATIC");
    let title = wide("mythical-video");
    let hwnd = unsafe {
        CreateWindowExW(
            0,
            class.as_ptr(),
            title.as_ptr(),
            WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS,
            0,
            0,
            1,
            1,
            parent as *mut c_void,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null(),
        )
    };
    if hwnd.is_null() {
        Err("CreateWindowExW 沒有建立影片子視窗".into())
    } else {
        Ok(hwnd as isize)
    }
}

#[cfg(windows)]
fn move_child(hwnd: isize, x: i32, y: i32, width: i32, height: i32) {
    use std::ffi::c_void;
    use windows_sys::Win32::UI::WindowsAndMessaging::MoveWindow;
    unsafe {
        MoveWindow(hwnd as *mut c_void, x, y, width, height, 1);
    }
}

#[cfg(windows)]
fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(not(windows))]
fn attach_child(_parent: isize) -> Result<isize, String> {
    Err("影片子視窗只在 Windows 建立。這個環境沒有 HWND。".into())
}

#[cfg(not(windows))]
fn move_child(_hwnd: isize, _x: i32, _y: i32, _width: i32, _height: i32) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn non_windows_host_fails_closed() {
        if cfg!(windows) {
            return;
        }
        let error = VideoHost::attach(1).err().expect("linux must refuse");
        assert!(error.contains("Windows"));
    }
}
